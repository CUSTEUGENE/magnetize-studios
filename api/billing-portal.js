// Opens the Stripe billing portal so a business owner can update their card or cancel the monthly plan.
// Needs STRIPE_SECRET_KEY. The portal must be saved once in Stripe (Settings → Billing → Customer portal).
const L = require('./_lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.url || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  if (!e.stripeKey) return L.send(res, 501, { error: 'STRIPE_NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
  const user = await L.whoIs(e, req);
  if (!user) return L.send(res, 401, { error: 'Please sign in again.' });
  const outlet = String(body.outlet || '').slice(0, 64);
  try {
    const me = (await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(user.id)}&select=role,outlet_id`))[0];
    if (!me || !(me.role === 'hq' || (me.role === 'owner' && me.outlet_id === outlet))) return L.send(res, 403, { error: 'Only the business owner can manage billing.' });
    if (L.aal(req) !== 'aal2') return L.send(res, 403, { error: 'Two-step sign-in needed. Sign out and in again.' });
    const plan = (await L.sbGet(e, `business_plans?outlet_id=eq.${encodeURIComponent(outlet)}&select=stripe_customer`))[0];
    if (!plan || !plan.stripe_customer) return L.send(res, 404, { error: 'No billing account yet. Buy a plan first.' });
    const s = await L.stripe(e, 'POST', 'billing_portal/sessions', { customer: plan.stripe_customer, return_url: `${L.origin(req)}/admin#staff` });
    return L.send(res, 200, { url: s.url });
  } catch (err) {
    console.error('billing-portal', err && err.message);
    return L.send(res, 502, { error: 'Billing could not open. Please try again.' });
  }
};
