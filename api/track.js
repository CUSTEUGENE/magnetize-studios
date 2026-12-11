// Private dispatch page data: GET /api/track?t=<token>
// Returns the courier, tracking number, tracking link and a short-lived link to the dispatch photo for ONE order,
// found by the long random token in the customer's email. No address, phone or email is returned.
// Needs SUPABASE_SERVICE_ROLE_KEY (server only).
const L = require('./_lib/common');

module.exports = async (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET') return L.send(res, 405, { error: 'Use GET.' });
  const e = L.env();
  if (!e.url || !e.anon || !e.service) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  const t = String((req.query && req.query.t) || new URL(req.url, 'http://x').searchParams.get('t') || '');
  if (!/^[a-f0-9]{32,64}$/.test(t)) return L.send(res, 404, { error: 'NOT_FOUND' });
  try {
    const rows = await L.sbGet(e, `orders?data->ship->>token=eq.${t}&select=id,outlet,ref,status,data&limit=1`);
    const o = rows && rows[0];
    if (!o) return L.send(res, 404, { error: 'NOT_FOUND' });
    const d = o.data || {}, sh = d.ship || {};
    const n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
    const ti = L.trackInfo(sh);
    let photo = '';
    if (sh.photo && !sh.photoPurged && String(sh.photo).startsWith(`dispatch/${o.outlet}/${o.id}/`)) {
      const r = await fetch(`${e.url}/storage/v1/object/sign/photos/${sh.photo.split('/').map(encodeURIComponent).join('/')}`, { method: 'POST', headers: { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) });
      if (r.ok) { const j = await r.json(); if (j && j.signedURL) photo = `${e.url}/storage/v1${j.signedURL}` }
    }
    return L.send(res, 200, { ref: o.ref, keepsakes: n, courier: sh.courier || '', no: sh.no || '', untracked: !sh.no, url: ti.url, filled: ti.filled, shippedAt: sh.at || 0, photo, photoPurged: !!sh.photoPurged, gift: !!d.gift });
  } catch (err) {
    console.error('track', err && err.message);
    return L.send(res, 502, { error: 'Could not load this page.' });
  }
};
