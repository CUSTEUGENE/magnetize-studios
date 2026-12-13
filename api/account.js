// Customer account deletion (PDPA: withdrawal of consent and deletion).
//   POST { action: 'delete', confirm: 'DELETE' }   with the customer's own sign-in token.
// Not for staff logins (HQ removes those). Refused while a paid order is still being made or shipped.
// Deletes the order photos and strips contact details from the customer's orders, keeps the order record itself
// (number, items, amounts, dates) for tax and accounting, then deletes the login. Deleting the login also removes the
// profile and reward credits (on delete cascade) and unlinks the orders (on delete set null).
// Needs SUPABASE_SERVICE_ROLE_KEY (server only).
const L = require('./_lib/common');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env();
  if (!e.url || !e.anon || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
  if (!body || body.action !== 'delete') return L.send(res, 400, { error: 'Unknown request.' });
  if (body.confirm !== 'DELETE') return L.send(res, 400, { error: 'Type DELETE to confirm.' });
  const H = { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json' };
  try {
    const user = await L.whoIs(e, req);
    if (!user || !user.id) return L.send(res, 401, { error: 'Please sign in again.' });
    const staff = await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`);
    if (staff.length) return L.send(res, 403, { error: 'Staff logins are removed by your HQ admin.' });
    const orders = await L.sbGet(e, `orders?user_id=eq.${encodeURIComponent(user.id)}&select=id,outlet,status,data`);
    const busy = orders.filter(o => o.data && o.data.paid && o.status !== 'collected');
    if (busy.length) return L.send(res, 409, { error: `You have ${busy.length === 1 ? 'an order' : busy.length + ' orders'} still being made or delivered. You can delete your account once ${busy.length === 1 ? 'it arrives' : 'they arrive'}, or email eugene@custominations.com.` });
    const now = Date.now();
    for (const o of orders) {
      const d = o.data || {}, folder = `orders/${o.outlet}/${o.id}`;
      const paths = new Set((d.items || []).map(i => i && i.imgPath).filter(Boolean));
      const ls = await fetch(`${e.url}/storage/v1/object/list/photos`, { method: 'POST', headers: H, body: JSON.stringify({ prefix: folder, limit: 100, offset: 0 }) });
      if (ls.ok) (await ls.json()).forEach(f => { if (f && f.name) paths.add(`${folder}/${f.name}`) });
      if (d.ship && d.ship.photo) paths.add(d.ship.photo);
      if (paths.size) {
        const del = await fetch(`${e.url}/storage/v1/object/photos`, { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: [...paths] }) });
        if (!del.ok) return L.send(res, 502, { error: 'Could not delete your photos. Please try again.' });
      }
      const f = d.fulfil ? { method: d.fulfil.method, ship: d.fulfil.ship } : undefined;
      const clean = { ...d, email: '', phone: '', name: 'Deleted account', fulfil: f, gift: d.gift ? true : undefined, gnote: undefined, gfrom: undefined,
        ship: d.ship ? { courier: d.ship.courier, no: d.ship.no, at: d.ship.at, photoPurged: true } : undefined,
        purged: true, purgedAt: now, accountDeletedAt: now, items: (d.items || []).map(({ imgPath, img, ...rest }) => rest) };
      await L.sbPatch(e, `orders?id=eq.${encodeURIComponent(o.id)}`, { data: JSON.parse(JSON.stringify(clean)) });
    }
    const r = await fetch(`${e.url}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE', headers: H });
    if (!r.ok) return L.send(res, 502, { error: 'Your photos and details were removed, but the login could not be deleted. Please try again.' });
    try { await fetch(`${e.url}/rest/v1/audit_log`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ action: 'account_deleted', count: orders.length, detail: { by: 'customer' } }) }) } catch { }
    return L.send(res, 200, { ok: true, ordersKept: orders.length });
  } catch (err) {
    console.error('account', err && err.message);
    return L.send(res, 500, { error: 'Could not delete your account. Please try again.' });
  }
};
