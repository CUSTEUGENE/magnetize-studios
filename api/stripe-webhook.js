// Stripe webhook. Point a Stripe webhook endpoint at https://www.snavvo.com/api/stripe-webhook with:
//   checkout.session.completed, checkout.session.async_payment_succeeded,
//   customer.subscription.updated, customer.subscription.deleted
// Needs STRIPE_WEBHOOK_SECRET (the endpoint's signing secret) and SUPABASE_SERVICE_ROLE_KEY.
// Optional: RESEND_API_KEY + MAIL_FROM to send the order confirmation email.
const L = require('./_lib/common');

const HOURS = { pass24: 24, pass48: 48 };

async function orderPaid(e, s) {
  const id = s.metadata && s.metadata.order_id; if (!id) return 'no order';
  const o = (await L.sbGet(e, `orders?id=eq.${encodeURIComponent(id)}&select=id,ref,created_at,data`))[0];
  if (!o) return 'order missing';
  const d = o.data || {};
  const expected = L.cents(d.total), got = +s.amount_total || 0;
  const upd = { ...d, paid: true, pay: 'stripe', paidAt: Date.now(),
    stripe: { ...(d.stripe || {}), session: s.id, payment_intent: s.payment_intent || null, amount_total: got, currency: s.currency },
    ...(got !== expected ? { payMismatch: { expected, got } } : {}) };
  // For the profit report: how they paid (card, international card or PayNow) and Stripe's actual fee, when Stripe has it.
  if (s.payment_intent && e.stripeKey) {
    try {
      const pi = await L.stripe(e, 'GET', `payment_intents/${encodeURIComponent(s.payment_intent)}?expand[]=latest_charge.balance_transaction`);
      const ch = (pi && pi.latest_charge) || {}, pm = ch.payment_method_details || {};
      if (pm.type) upd.payMethod = pm.type === 'card' ? (pm.card && pm.card.country && pm.card.country !== 'SG' ? 'card_intl' : 'card') : pm.type;
      const bt = ch.balance_transaction;
      if (bt && typeof bt === 'object' && Number.isFinite(+bt.fee)) upd.stripeFee = Math.round(+bt.fee) / 100;
    } catch { /* not needed to record the payment */ }
  }
  await L.sbPatch(e, `orders?id=eq.${encodeURIComponent(id)}`, { data: upd });
  if (!d.emailedAt) {
    const cfg = await L.config(e).catch(() => ({}));
    const to = d.email || (s.customer_details && s.customer_details.email) || s.customer_email;
    try {
      const r = await L.sendEmail(e, to, `Your Snavvo order ${o.ref} is confirmed`, L.receiptHtml({ ...o, data: upd }, cfg.shopRules || {}));
      if (!r.skipped) await L.sbPatch(e, `orders?id=eq.${encodeURIComponent(id)}`, { data: { ...upd, emailedAt: Date.now() } });
    } catch { /* payment is recorded; the email can be resent later */ }
  }
  return 'order paid';
}

async function planBought(e, s) {
  const m = s.metadata || {}, outlet = m.outlet; if (!outlet) return 'no outlet';
  const cur = (await L.sbGet(e, `business_plans?outlet_id=eq.${encodeURIComponent(outlet)}&select=tier,expires_at,source`))[0] || {};
  const customer = typeof s.customer === 'string' ? s.customer : (s.customer && s.customer.id) || null;
  if (s.mode === 'subscription') {
    await L.sbUpsert(e, 'business_plans', { outlet_id: outlet, tier: 'pro', expires_at: null, source: 'subscription', plan_kind: m.plan === 'yearly' ? 'yearly' : 'monthly', stripe_customer: customer, stripe_subscription: typeof s.subscription === 'string' ? s.subscription : (s.subscription && s.subscription.id) || null, updated_at: new Date().toISOString() }, 'outlet_id');
    return 'subscription on';
  }
  const hours = HOURS[m.plan]; if (!hours) return 'unknown plan';
  // A pass bought while another pass is running adds on to the end of it.
  const now = Date.now(), running = cur.source === 'pass' && cur.expires_at && Date.parse(cur.expires_at) > now ? Date.parse(cur.expires_at) : now;
  if (cur.source === 'subscription' && !cur.expires_at) return 'already subscribed';
  const row = { outlet_id: outlet, tier: 'pro', expires_at: new Date(running + hours * 36e5).toISOString(), source: 'pass', plan_kind: m.plan, updated_at: new Date().toISOString() };
  if (customer) row.stripe_customer = customer;
  await L.sbUpsert(e, 'business_plans', row, 'outlet_id');
  return 'pass on';
}

// Keepsake fees (Free plan): marks every unpaid fee up to the time the payment was started.
async function feesPaid(e, s) {
  const m = s.metadata || {}; if (!m.outlet || !m.upto) return 'no outlet';
  const r = await fetch(`${e.url}/rest/v1/rpc/mark_fees_paid`, { method: 'POST', headers: { apikey: e.service, Authorization: `Bearer ${e.service}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_outlet: m.outlet, p_upto: m.upto, p_session: s.id }) });
  if (!r.ok) throw new Error('mark_fees_paid ' + r.status);
  return 'fees paid: ' + (await r.json());
}

async function subscriptionChanged(e, sub, deleted) {
  const outlet = sub.metadata && sub.metadata.outlet; if (!outlet) return 'no outlet';
  const live = !deleted && ['active', 'trialing', 'past_due'].includes(sub.status);
  const ends = sub.cancel_at_period_end && sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null;
  await L.sbUpsert(e, 'business_plans', { outlet_id: outlet, tier: live ? 'pro' : 'free', expires_at: live ? ends : new Date().toISOString(), source: 'subscription', plan_kind: (sub.metadata && sub.metadata.plan) === 'yearly' ? 'yearly' : 'monthly', stripe_subscription: sub.id, updated_at: new Date().toISOString() }, 'outlet_id');
  return live ? (ends ? 'ends at period end' : 'active') : 'ended';
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.stripeWebhook || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  const raw = await L.readRaw(req);
  if (!L.verifyStripe(raw, req.headers['stripe-signature'], e.stripeWebhook)) return L.send(res, 400, { error: 'Bad signature.' });
  let ev; try { ev = JSON.parse(raw) } catch { return L.send(res, 400, { error: 'Bad payload.' }) }
  try {
    if (!(await L.sbFirstTime(e, 'stripe_events', { id: ev.id, type: ev.type }))) return L.send(res, 200, { received: true, duplicate: true });
    const o = ev.data && ev.data.object || {};
    let result = 'ignored';
    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      const paid = o.payment_status === 'paid' || o.payment_status === 'no_payment_required' || o.mode === 'subscription';
      if (paid) { const k = o.metadata && o.metadata.kind; result = k === 'plan' ? await planBought(e, o) : k === 'fees' ? await feesPaid(e, o) : await orderPaid(e, o) }
      else result = 'waiting for payment';
    } else if (ev.type === 'customer.subscription.updated') result = await subscriptionChanged(e, o, false);
    else if (ev.type === 'customer.subscription.deleted') result = await subscriptionChanged(e, o, true);
    return L.send(res, 200, { received: true, result });
  } catch (err) {
    // Let Stripe retry: forget the event id so the retry is processed.
    try { await fetch(`${e.url}/rest/v1/stripe_events?id=eq.${encodeURIComponent(ev.id)}`, { method: 'DELETE', headers: { apikey: e.service, Authorization: `Bearer ${e.service}` } }) } catch { }
    return L.send(res, 500, { error: 'Could not process the event.' });
  }
};

// Keep the raw body intact for the signature check.
module.exports.config = { api: { bodyParser: false } };
