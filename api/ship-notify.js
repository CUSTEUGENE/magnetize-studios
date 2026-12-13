// Emails a Shop customer that their order is completed and dispatched, with a private link to their dispatch photo and tracking details.
// Called from the portal after staff save the shipping details on an order.
// Who may call: a signed-in HQ admin, or staff of the order's outlet.
// Needs SUPABASE_SERVICE_ROLE_KEY (server only) and RESEND_API_KEY; without Resend it answers {status:'off'}.
const L = require('./_lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.url || !e.anon || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
  const id = String(body.orderId || '').slice(0, 80);
  if (!/^[\w-]+$/.test(id)) return L.send(res, 400, { error: 'Bad order id.' });
  try {
    const who = await L.whoIs(e, req);
    if (!who || !who.id) return L.send(res, 401, { error: 'Please sign in again.' });
    const [o] = await L.sbGet(e, `orders?id=eq.${encodeURIComponent(id)}&select=id,outlet,ref,data,created_at`);
    if (!o) return L.send(res, 404, { error: 'Order not found.' });
    const staff = await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(who.id)}&select=role,outlet_id`);
    const mfa = L.aal(req) === 'aal2';
    if (!staff.some(s => (s.role === 'hq' || s.outlet_id === o.outlet) && (mfa || !L.needsMfa(s.role)))) return L.send(res, 403, { error: 'Not your outlet, or two-step sign-in needed.' });
    const d = o.data || {}, sh = d.ship || {};
    if (!d.fulfil || d.fulfil.method !== 'delivery') return L.send(res, 400, { error: 'Only Shop delivery orders are shipped.' });
    const untracked = d.fulfil.ship === 'mail';
    if (!sh.courier || (!sh.no && !untracked)) return L.send(res, 400, { error: 'Add the courier and tracking number first.' });
    if (!sh.photo) return L.send(res, 400, { error: 'Add the dispatch photo first.' });
    if (!/^[a-f0-9]{32,64}$/.test(sh.token || '')) return L.send(res, 400, { error: 'This order has no tracking page yet. Save the shipping details again.' });
    if (!d.email) return L.send(res, 200, { status: 'no-email' });
    if (!e.resendKey) return L.send(res, 200, { status: 'off' });
    const cfg = await L.config(e);
    const link = `${L.origin(req)}/track?t=${sh.token}`;
    await L.sendEmail(e, d.email, `Your Snavvo order ${o.ref} is completed and dispatched`, L.shippedHtml(o, cfg.shopRules || {}, link));
    // Re-read before writing so a change made in the meantime is kept; only the email time is added.
    const [cur] = await L.sbGet(e, `orders?id=eq.${encodeURIComponent(id)}&select=data`);
    const cd = (cur && cur.data) || d;
    await L.sbPatch(e, `orders?id=eq.${encodeURIComponent(id)}`, { data: { ...cd, ship: { ...(cd.ship || {}), emailedAt: Date.now() } } });
    return L.send(res, 200, { status: 'sent' });
  } catch (err) {
    console.error('ship-notify', err && err.message);
    return L.send(res, 502, { error: 'Could not send the email.' });
  }
};
