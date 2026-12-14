// Invisible bot check for booth orders (guests order without logging in).
// The guest's phone gets a Cloudflare Turnstile token in the background while they build the order. Just before the
// order is placed, the app sends that token here with the new order id. We confirm it with Cloudflare and record a
// one-time pass for that order id (booth_passes, readable only by the server and place_order). place_order then marks
// the order verified. Without a pass the order is still accepted, marked unverified, and only a burst of unverified
// orders at one event is refused (see 20261224020000_booth_bot_check.sql).
// Needs TURNSTILE_SECRET_KEY (server only) and SUPABASE_SERVICE_ROLE_KEY in Vercel.
const L = require('./_lib/common');

const ALLOWED_HOSTS = new Set(['snavvo.com', 'www.snavvo.com']);
const PASS_MINUTES = 15;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST.' });
  const e = L.env(), secret = process.env.TURNSTILE_SECRET_KEY;
  if (!e.url || !e.service || !secret) return L.send(res, 501, { error: 'NOT_CONFIGURED' });
  let body; try { body = await L.readJson(req) } catch { return L.send(res, 400, { error: 'Bad request.' }) }
  const token = String(body.token || ''), orderId = String(body.orderId || '');
  if (!token || token.length > 2048) return L.send(res, 400, { error: 'Missing check.' });
  if (!/^[a-z0-9]{4,32}$/.test(orderId)) return L.send(res, 400, { error: 'Bad order id.' });
  try {
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
    });
    const v = await r.json().catch(() => ({}));
    // Each token works once, expires after 5 minutes and must come from our own site.
    if (!v.success || !ALLOWED_HOSTS.has(String(v.hostname || '').toLowerCase())) return L.send(res, 403, { error: 'NOT_VERIFIED' });
    await L.sbUpsert(e, 'booth_passes', { order_id: orderId, expires_at: new Date(Date.now() + PASS_MINUTES * 6e4).toISOString() }, 'order_id');
    return L.send(res, 200, { ok: true });
  } catch (err) {
    console.error('booth-pass', err && err.message);
    return L.send(res, 502, { error: 'Check unavailable.' });
  }
};
