// Starts a Stripe Checkout session.
//   { kind: 'order', orderId }            a customer (signed in, or a guest session) pays for their own Shop order
//   { kind: 'plan', plan, outlet }         an event business buys Pro: 'pass24' | 'pass48' | 'monthly'
// Amounts always come from the database and config, never from the browser.
// Needs STRIPE_SECRET_KEY (and SUPABASE_SERVICE_ROLE_KEY) in Vercel.
const L = require('./_lib/common');

const PLANS = {
  pass24: { name: 'Snavvo Pro · 24-hour event pass', hours: 24 },
  pass48: { name: 'Snavvo Pro · 48-hour event pass', hours: 48 },
  monthly: { name: 'Snavvo Pro · monthly' },
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.url || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  if (!e.stripeKey) return L.send(res, 501, { error: 'STRIPE_NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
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
      const sub = L.cents(d.sub), fee = L.cents(d.delivery_fee);
      if (sub + fee < 50) return L.send(res, 400, { error: 'Order total is too small.' });
      const b = d.bundle || {}, n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
      const line_items = [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: sub, product_data: { name: `${b.name || 'Keepsakes'}${b.extra ? ` + ${b.extra} extra` : ''}`, description: `Order ${o.ref} · ${n} keepsake${n === 1 ? '' : 's'} · prices include GST` } } }];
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
      const cfg = await L.config(e), rules = { monthlyOn: true, passesOn: true, monthly: 99, pass24: 29, pass48: 49, ...(cfg.planRules || {}) };
      if (!(cfg.outlets || []).some(x => x.id === outlet)) return L.send(res, 404, { error: 'Business not found.' });
      if (plan === 'monthly' ? !rules.monthlyOn : !rules.passesOn) return L.send(res, 400, { error: 'That option is not on sale right now.' });
      const amount = L.cents(rules[plan]);
      if (amount < 50) return L.send(res, 400, { error: 'That plan has no price yet.' });
      const cur = (await L.sbGet(e, `business_plans?outlet_id=eq.${encodeURIComponent(outlet)}&select=stripe_customer,source,expires_at`))[0] || {};
      if (plan === 'monthly' && cur.source === 'subscription' && !cur.expires_at) return L.send(res, 409, { error: 'This business already has a monthly plan.' });
      const meta = { kind: 'plan', plan, outlet, user: user.id };
      const params = {
        mode: plan === 'monthly' ? 'subscription' : 'payment',
        line_items: [{ quantity: 1, price_data: { currency: 'sgd', unit_amount: amount, product_data: { name: PLANS[plan].name, description: 'Borders, templates, custom machine sizes and photo downloads for your events. Price includes GST.' }, ...(plan === 'monthly' ? { recurring: { interval: 'month' } } : {}) } }],
        success_url: `${site}/admin#plan-ok`, cancel_url: `${site}/admin#plan-cancel`,
        client_reference_id: outlet, metadata: meta,
      };
      if (cur.stripe_customer) params.customer = cur.stripe_customer; else params.customer_email = user.email;
      if (plan === 'monthly') params.subscription_data = { metadata: meta };
      else { params.payment_intent_data = { metadata: meta }; if (!cur.stripe_customer) params.customer_creation = 'always' }
      const s = await L.stripe(e, 'POST', 'checkout/sessions', params);
      return L.send(res, 200, { url: s.url });
    }
    return L.send(res, 400, { error: 'Unknown checkout.' });
  } catch (err) {
    return L.send(res, 502, { error: 'Payment could not start: ' + (err.message || 'try again') });
  }
};
