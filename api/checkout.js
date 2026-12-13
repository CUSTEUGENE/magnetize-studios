// Starts a Stripe Checkout session.
//   { kind: 'order', orderId }            a customer (signed in, or a guest session) pays for their own Shop order
//   { kind: 'plan', plan, outlet }         an event business buys Pro: 'pass24' | 'pass48' | 'monthly' | 'yearly'
//   { kind: 'fees', outlet }               a business on the Free plan pays its keepsake fees (S$0.40 a keepsake)
//   { kind: 'quote', token }               a customer pays an accepted private booking quote in full (no sign-in: the private link is the key)
// Amounts always come from the database and config, never from the browser.
// Needs STRIPE_SECRET_KEY (and SUPABASE_SERVICE_ROLE_KEY) in Vercel.
const L = require('./_lib/common');

const PLANS = {
  pass24: { name: 'Snavvo Event Pass · 24 hours', hours: 24 },
  pass48: { name: 'Snavvo Event Pass · 48 hours', hours: 48 },
  monthly: { name: 'Snavvo Pro · monthly', every: 'month' },
  yearly: { name: 'Snavvo Pro · yearly', every: 'year' },
};

// ---------- Private booking quote: only once accepted, for the amount on the accepted version.
async function quoteCheckout(e, req, res, token) {
  if (!/^[a-f0-9]{48}$/.test(token)) return L.send(res, 400, { error: 'Bad link.' });
  const q = (await L.sbGet(e, `quotes?token=eq.${token}&select=id,status,version,accepted,data`))[0];
  if (!q) return L.send(res, 404, { error: 'Quote not found.' });
  if (q.status === 'paid') return L.send(res, 409, { error: 'This booking is already paid.' });
  if (q.status !== 'accepted' || !q.accepted || q.accepted.version !== q.version) return L.send(res, 409, { error: 'Please accept the quote first.' });
  const d = q.data || {}, amount = L.cents(d.total);
  if (amount < 50) return L.send(res, 400, { error: 'This quote has no amount to pay.' });
  const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  if (d.date && d.date < today) return L.send(res, 409, { error: 'The event date has passed. Please contact us.' });
  const site = L.origin(req), meta = { kind: 'quote', quote_id: q.id, ref: d.ref || '' };
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.email || '')) ? String(d.email) : undefined;
  const s = await L.stripe(e, 'POST', 'checkout/sessions', {
    mode: 'payment', ...(email ? { customer_email: email } : {}), client_reference_id: q.id,
    line_items: [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: amount, product_data: { name: `Snavvo live keepsake station · ${d.date || ''}`.trim(), description: `Quote ${d.ref || ''}${d.blocks ? ` · includes ${d.blocks} extra block${d.blocks === 1 ? '' : 's'} of magnets` : ''} · price includes GST` } } }],
    success_url: `${site}/quote?t=${token}&paid=1`, cancel_url: `${site}/quote?t=${token}`,
    metadata: meta, payment_intent_data: { metadata: meta, description: `Snavvo booking ${d.ref || ''}` },
  });
  return L.send(res, 200, { url: s.url });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.url || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  if (!e.stripeKey) return L.send(res, 501, { error: 'STRIPE_NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
  if (body.kind === 'quote') {
    try { return await quoteCheckout(e, req, res, String(body.token || '')) }
    catch (err) { console.error('checkout quote', err && err.message); return L.send(res, 502, { error: 'Payment could not start. Please try again.' }) }
  }
  const user = await L.whoIs(e, req);
  if (!user) return L.send(res, 401, { error: 'Please sign in again.' });
  const site = L.origin(req);

  try {
    // ---------- Shop order
    if (body.kind === 'order') {
      const id = String(body.orderId || '');
      if (!/^[a-z0-9]{4,32}$/.test(id)) return L.send(res, 400, { error: 'Bad order.' });
      const rows = await L.sbGet(e, `orders?id=eq.${id}&select=id,ref,event,user_id,data`);
      const o = rows[0];
      if (!o || o.user_id !== user.id) return L.send(res, 404, { error: 'Order not found.' });
      const d = o.data || {};
      if (o.event !== 'online' || !d.fulfil || d.fulfil.method !== 'delivery') return L.send(res, 400, { error: 'This order is not a Shop order.' });
      if (d.paid) return L.send(res, 409, { error: 'This order is already paid.' });
      // Rewards and codes were worked out by the database when the order was placed (data.discount); Stripe charges what is left.
      const disc = Math.max(0, L.cents(d.discount || 0)), sub = L.cents(d.sub) - disc, fee = L.cents(d.delivery_fee);
      if (sub + fee < 50) return L.send(res, 400, { error: 'Order total is too small.' });
      const b = d.bundle || {}, n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
      const line_items = [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: sub, product_data: { name: `${b.name || 'Keepsakes'}${b.extra ? ` + ${b.extra} extra` : ''}`, description: `Order ${o.ref} · ${n} keepsake${n === 1 ? '' : 's'}${disc ? ` · after S$${(disc / 100).toFixed(2)} rewards and codes` : ''} · prices include GST` } } }];
      if (fee > 0) line_items.push({ quantity: 1, price_data: { currency: 'sgd', unit_amount: fee, product_data: { name: 'Delivery' } } });
      // Guests (anonymous sessions) have no account email: use the receipt email they typed at checkout.
      const email = user.email || (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.email || '')) ? String(d.email) : undefined);
      const s = await L.stripe(e, 'POST', 'checkout/sessions', {
        mode: 'payment', line_items, ...(email ? { customer_email: email } : {}), client_reference_id: o.id,
        success_url: `${site}/#paid-${o.id}`, cancel_url: `${site}/#unpaid-${o.id}`,
        metadata: { kind: 'order', order_id: o.id, ref: o.ref },
        payment_intent_data: { metadata: { kind: 'order', order_id: o.id, ref: o.ref }, description: `Snavvo order ${o.ref}` },
      });
      await L.sbPatch(e, `orders?id=eq.${o.id}`, { data: { ...d, stripe: { session: s.id, created: Date.now() } } });
      return L.send(res, 200, { url: s.url });
    }

    // ---------- Pro plan for an event business
    if (body.kind === 'plan') {
      const plan = PLANS[body.plan] ? body.plan : null, outlet = String(body.outlet || '').slice(0, 64);
      if (!plan || !outlet) return L.send(res, 400, { error: 'Pick a plan.' });
      const me = (await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(user.id)}&select=role,outlet_id`))[0];
      if (!me || !(me.role === 'hq' || (me.role === 'owner' && me.outlet_id === outlet))) return L.send(res, 403, { error: 'Only the business owner can buy a plan.' });
      if (L.aal(req) !== 'aal2') return L.send(res, 403, { error: 'Two-step sign-in needed. Sign out and in again.' });
      const cfg = await L.config(e), rules = { monthlyOn: true, passesOn: true, yearlyOn: true, monthly: 99, yearly: 990, pass24: 29, pass48: 49, ...(cfg.planRules || {}) };
      if (!(cfg.outlets || []).some(x => x.id === outlet)) return L.send(res, 404, { error: 'Business not found.' });
      const subPlan = !!PLANS[plan].every;
      if (plan === 'monthly' ? !rules.monthlyOn : plan === 'yearly' ? !rules.yearlyOn : !rules.passesOn) return L.send(res, 400, { error: 'That option is not on sale right now.' });
      const amount = L.cents(rules[plan]);
      if (amount < 50) return L.send(res, 400, { error: 'That plan has no price yet.' });
      const cur = (await L.sbGet(e, `business_plans?outlet_id=eq.${encodeURIComponent(outlet)}&select=stripe_customer,source,expires_at`))[0] || {};
      if (subPlan && cur.source === 'subscription' && !cur.expires_at) return L.send(res, 409, { error: 'This business already has Pro. Manage it under Billing.' });
      const meta = { kind: 'plan', plan, outlet, user: user.id };
      const params = {
        mode: subPlan ? 'subscription' : 'payment',
        line_items: [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: amount, product_data: { name: PLANS[plan].name, description: 'Borders, templates, custom machine sizes and photo downloads for your events. Price includes GST.' }, ...(subPlan ? { recurring: { interval: PLANS[plan].every } } : {}) } }],
        success_url: `${site}/admin#plan-ok`, cancel_url: `${site}/admin#plan-cancel`,
        client_reference_id: outlet, metadata: meta,
      };
      if (cur.stripe_customer) params.customer = cur.stripe_customer; else params.customer_email = user.email;
      if (subPlan) params.subscription_data = { metadata: meta };
      else { params.payment_intent_data = { metadata: meta }; if (!cur.stripe_customer) params.customer_creation = 'always' }
      const s = await L.stripe(e, 'POST', 'checkout/sessions', params);
      return L.send(res, 200, { url: s.url });
    }
    // ---------- Keepsake fees for a business on the Free plan (worked out by the database, never the browser)
    if (body.kind === 'fees') {
      const outlet = String(body.outlet || '').slice(0, 64);
      if (!/^[\w-]+$/.test(outlet)) return L.send(res, 400, { error: 'Pick a business.' });
      const me = (await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(user.id)}&select=role,outlet_id`))[0];
      if (!me || !(me.role === 'hq' || (me.role === 'owner' && me.outlet_id === outlet))) return L.send(res, 403, { error: 'Only the business owner can pay fees.' });
      if (L.aal(req) !== 'aal2') return L.send(res, 403, { error: 'Two-step sign-in needed. Sign out and in again.' });
      const upto = new Date().toISOString();
      const rows = await L.sbGet(e, `orders?outlet=eq.${encodeURIComponent(outlet)}&created_at=lte.${encodeURIComponent(upto)}&data->>plan_fee_paid=eq.false&select=id,fee:data->plan_fee,items:data->items`);
      const amount = rows.reduce((a, r) => a + L.cents(r.fee), 0), pcs = rows.reduce((a, r) => a + (r.items || []).reduce((b, i) => b + (+i.qty || 0), 0), 0);
      if (amount < 50) return L.send(res, 400, { error: amount ? 'Fees under S$0.50 are carried to your next payment.' : 'Nothing to pay right now.' });
      const cur = (await L.sbGet(e, `business_plans?outlet_id=eq.${encodeURIComponent(outlet)}&select=stripe_customer`))[0] || {};
      const meta = { kind: 'fees', outlet, upto, user: user.id };
      const params = {
        mode: 'payment',
        line_items: [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: amount, product_data: { name: 'Snavvo Free plan · keepsake fees', description: `${pcs} keepsake${pcs === 1 ? '' : 's'} made at your events. Price includes GST.` } } }],
        success_url: `${site}/admin#fees-ok`, cancel_url: `${site}/admin#fees-cancel`, client_reference_id: outlet, metadata: meta,
        payment_intent_data: { metadata: meta, description: `Snavvo keepsake fees · ${outlet}` },
      };
      if (cur.stripe_customer) params.customer = cur.stripe_customer; else { params.customer_email = user.email; params.customer_creation = 'always' }
      const s = await L.stripe(e, 'POST', 'checkout/sessions', params);
      return L.send(res, 200, { url: s.url });
    }
    return L.send(res, 400, { error: 'Unknown checkout.' });
  } catch (err) {
    console.error('checkout', err && err.message);
    return L.send(res, 502, { error: 'Payment could not start. Please try again.' });
  }
};
