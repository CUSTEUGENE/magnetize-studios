// Shared helpers for the Stripe, email and Supabase server functions.
// Files in api/_lib are not deployed as their own endpoints.
// All keys come from Vercel environment variables and never reach the browser.
const crypto = require('crypto');

const env = () => ({
  url: (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, ''),
  anon: process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  stripeKey: process.env.STRIPE_SECRET_KEY,
  stripeWebhook: process.env.STRIPE_WEBHOOK_SECRET,
  stripeBase: (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, ''),
  resendKey: process.env.RESEND_API_KEY,
  resendBase: (process.env.RESEND_API_BASE || 'https://api.resend.com').replace(/\/$/, ''),
  mailFrom: process.env.MAIL_FROM || 'Snavvo <orders@snavvo.com>',
});

function send(res, code, obj) {
  res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

// Raw request body, read straight from the stream. Never touch req.body first: on Vercel that
// parses the body and the bytes Stripe signed are lost.
async function readRaw(req) {
  const chunks = []; for await (const chunk of req) chunks.push(Buffer.from(chunk)); return Buffer.concat(chunks).toString('utf8');
}
async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const raw = await readRaw(req); return JSON.parse(raw || '{}');
}

// The site address used in emails and payment redirects: fixed, never taken from the request's Host header.
// SITE_URL can point a preview deployment at itself; it must be an https address.
function origin() {
  const u = String(process.env.SITE_URL || '').replace(/\/$/, '');
  return /^https:\/\/[a-z0-9.-]+$/i.test(u) ? u : 'https://www.snavvo.com';
}

// ---- Supabase (service role: bypasses row-level security, server only)
function sbHeaders(e, extra) { return { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json', ...(extra || {}) } }
async function sbGet(e, path) {
  const r = await fetch(`${e.url}/rest/v1/${path}`, { headers: sbHeaders(e) });
  if (!r.ok) throw new Error(`DB ${r.status}`); return r.json();
}
async function sbPatch(e, path, body) {
  const r = await fetch(`${e.url}/rest/v1/${path}`, { method: 'PATCH', headers: sbHeaders(e, { Prefer: 'return=minimal' }), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`DB ${r.status}`);
}
async function sbUpsert(e, table, row, conflict) {
  const r = await fetch(`${e.url}/rest/v1/${table}?on_conflict=${conflict}`, { method: 'POST', headers: sbHeaders(e, { Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(row) });
  if (!r.ok) throw new Error(`DB ${r.status}`);
}
// Returns true the first time an id is seen, false if it was handled before.
async function sbFirstTime(e, table, row) {
  const r = await fetch(`${e.url}/rest/v1/${table}`, { method: 'POST', headers: sbHeaders(e, { Prefer: 'return=minimal' }), body: JSON.stringify(row) });
  if (r.status === 409) return false;
  if (!r.ok) throw new Error(`DB ${r.status}`);
  return true;
}
async function whoIs(e, req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || token === 'undefined') return null;
  const r = await fetch(`${e.url}/auth/v1/user`, { headers: { apikey: e.anon, Authorization: `Bearer ${token}` } });
  return r.ok ? r.json() : null;
}
// Assurance level of the caller's session: 'aal2' after two-step sign-in, otherwise 'aal1'.
// Read only after whoIs() has confirmed the token with Supabase (that check verifies the signature).
function aal(req) {
  try {
    const t = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const p = JSON.parse(Buffer.from(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return p.aal === 'aal2' ? 'aal2' : 'aal1';
  } catch { return 'aal1' }
}
// HQ admins and business owners must have signed in with two-step sign-in.
const needsMfa = role => role === 'hq' || role === 'owner';
async function config(e) {
  const rows = await sbGet(e, 'app_config?id=eq.main&select=data');
  return (rows[0] && rows[0].data) || {};
}

// ---- Stripe (plain REST calls with form encoding; no SDK needed)
function formEncode(obj, prefix, out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') formEncode(v, key, out);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.join('&');
}
async function stripe(e, method, path, params) {
  const r = await fetch(`${e.stripeBase}/v1/${path}`, {
    method, headers: { Authorization: `Bearer ${e.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: method === 'GET' ? undefined : formEncode(params || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `Stripe ${r.status}`);
  return j;
}
// Checks the Stripe-Signature header (HMAC-SHA256 of "timestamp.payload"), within 5 minutes.
function verifyStripe(raw, header, secret, toleranceSec = 300) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(String(header).split(',').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const sigs = String(header).split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3));
  const t = +parts.t; if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  return sigs.some(s => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

// ---- Money
const cents = n => Math.round(Number(n || 0) * 100);
const money = n => 'S$' + Number(n || 0).toFixed(2);
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Customer emails (Resend). Skipped quietly when RESEND_API_KEY is not set.
// Brand colours only: royal blue #142D78, warm ivory #FFF8EF, orange #FFA124 (never as text on ivory).
const B = { blue: '#142D78', ivory: '#FFF8EF', orange: '#FFA124', card: '#FFEBD1', mut: '#4F6096' };
function mailShell(inner, rules) {
  return `<!doctype html><html><body style="margin:0;background:${B.ivory};font-family:Arial,Helvetica,sans-serif;color:${B.blue}">
<div style="max-width:520px;margin:0 auto;padding:0 0 28px">
<div style="background:${B.blue};padding:18px 20px;border-radius:0 0 18px 18px"><span style="font-size:24px;font-weight:800;color:${B.orange};letter-spacing:-.02em">Snavvo</span><span style="color:${B.ivory};font-size:13px;margin-left:10px">Snap it. Keep it.</span></div>
<div style="padding:22px 20px 0">${inner}
<p style="font-size:12px;color:${B.mut};margin:18px 0 0">${escH(rules.seller || 'Custominations Pte. Ltd.')}${rules.gstNo ? ` · GST Reg. No. ${escH(rules.gstNo)}` : ''}<br>${rules.foot ?? 'Track your order any time in My account on snavvo.com.'}<br>Powered by Custominations</p>
</div></div></body></html>`;
}
const card = html => `<div style="background:${B.card};border-radius:16px;padding:16px 20px;margin-top:14px;font-size:14px;line-height:1.5">${html}</div>`;
function deliverTo(d) {
  const f = d.fulfil || {}, g = d.gift;
  return card(`<b>${g ? 'A gift for' : 'Delivering to'}</b><br>${escH(f.name || '')}${f.phone ? ' · ' + escH(f.phone) : ''}<br>${escH(f.address || '')}${f.unit ? ' ' + escH(f.unit) : ''}<br>Singapore ${escH(f.postal || '')}${f.notes ? `<br><span style="color:${B.mut}">Note: ${escH(f.notes)}</span>` : ''}${g && (g.note || g.from) ? `<br><br><b>Gift note</b><br>${escH(g.note || '')}${g.from ? `<br>From ${escH(g.from)}` : ''}<br><span style="color:${B.mut}">Prices are left off the packing slip.</span>` : ''}`);
}
function receiptHtml(order, rules) {
  const d = order.data || {}, f = d.fulfil || {}, b = d.bundle || {}, n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
  const rate = d.gst_rate ?? rules.gstRate ?? 9, total = +d.total || 0, gst = d.gst ?? Math.round(total * rate / (100 + rate) * 100) / 100;
  const counts = {}; (d.items || []).forEach(i => { const k = i.pname + (i.nfc ? ' with NFC chip' : ''); counts[k] = (counts[k] || 0) + (+i.qty || 0) });
  const row = (l, r, strong) => `<tr><td style="padding:6px 0;color:${B.mut}">${l}</td><td style="padding:6px 0;text-align:right;color:${B.blue};${strong ? 'font-weight:800;font-size:18px' : ''}">${r}</td></tr>`;
  const hi = d.gift ? '' : (f.name ? ', ' + escH(f.name.split(' ')[0]) : '');
  return mailShell(`<h1 style="font-size:22px;margin:0 0 6px">Thank you${hi}! Your order is confirmed.</h1>
<p style="margin:0;color:${B.mut}">We've received your payment and will start printing. We'll email you when it's on its way.</p>
${card(`<div style="font-size:13px;color:${B.mut}">Order</div><div style="font-size:22px;font-weight:800">${escH(order.ref)}</div>
<div style="font-size:13px;color:${B.mut};margin-top:2px">${new Date(d.paidAt || order.created_at || Date.now()).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
<table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:15px">
${row(`${escH(b.name || 'Keepsakes')}${b.extra ? ` + ${b.extra} extra` : ''} · ${n} keepsake${n === 1 ? '' : 's'}`, money(d.bundle_total ?? d.sub))}
${+d.addons ? row('Add-ons (keychain, opener, NFC)', money(d.addons)) : ''}
${Object.entries(counts).map(([k, v]) => `<tr><td colspan="2" style="padding:0 0 2px 12px;color:${B.mut};font-size:13px">${v} × ${escH(k)}</td></tr>`).join('')}
${rwRows(d).map(([l, a]) => row(escH(l), '−' + money(a))).join('')}
${row(f.ship === 'mail' ? 'Mail, untracked' : 'Delivery', +d.delivery_fee ? money(d.delivery_fee) : 'Free')}
${row('Total paid', money(total), true)}
${row(`Includes GST (${rate}%)`, money(gst))}
${row('Amount before GST', money(total - gst))}
</table>`)}
${deliverTo(d)}
${card(`<b>Snavvo Rewards</b><br>Give a friend S$3 off their first order and get S$3 credit when it ships. Your code is in My account on snavvo.com.<br><a href="https://www.snavvo.com/rewards" style="color:${B.blue};font-weight:700">See how rewards work</a>`)}`, rules);
}
// Discount lines from data.rewards (set by the database when the order was placed).
function rwRows(d) {
  const r = d.rewards || {}, out = [], nth = n => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
  if (r.reward) out.push([r.reward.kind === 'addon' ? `${nth(r.reward.n)}-order reward: free add-on` : `${nth(r.reward.n)}-order reward${r.reward.freeShip ? ' (+ free delivery)' : ''}`, +r.reward.amount]);
  if (r.credits) out.push(['Referral credit', +r.credits.amount]);
  if (r.referral) out.push([`Friend's code ${r.referral.code}`, +r.referral.amount]);
  if (r.coupon) out.push([`Code ${r.coupon.code} (${r.coupon.label})`, +r.coupon.amount]);
  return out.filter(x => x[1] > 0);
}
// Sent from the portal when staff add the courier and tracking number.
// Where a customer can follow the parcel. Ninja Van publishes a link format that takes the tracking ID.
// SingPost has a Track Items page but no link format that fills the number in, so we link to the page and show the number to copy.
function trackInfo(sh) {
  sh = sh || {};
  const custom = /^https:\/\/[^\s"'<>]+$/i.test(sh.url || '') ? sh.url : '';
  if (custom) return { url: custom, filled: true };
  const c = String(sh.courier || ''), no = String(sh.no || '').trim();
  if (/ninja/i.test(c) && no) return { url: `https://www.ninjavan.co/en-sg/tracking?id=${encodeURIComponent(no)}`, filled: true };
  if (/singpost|speedpost/i.test(c) && no) return { url: 'https://www.singpost.com/track-items', filled: false };
  return { url: '', filled: false };
}
function shippedHtml(order, rules, link) {
  const d = order.data || {}, sh = d.ship || {}, f = d.fulfil || {}, n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
  const untracked = !sh.no;
  const btn = link ? `<a href="${escH(link)}" style="display:inline-block;margin-top:14px;background:${B.orange};color:${B.blue};font-weight:800;text-decoration:none;padding:12px 20px;border-radius:999px">View your tracking details</a>` : '';
  return mailShell(`<h1 style="font-size:22px;margin:0 0 6px">Your order is completed and dispatched</h1>
<p style="margin:0;color:${B.mut}">Order ${escH(order.ref)} · ${n} keepsake${n === 1 ? '' : 's'}${d.gift && f.name ? ` · a gift for ${escH(f.name)}` : ''}</p>
${card(untracked
    ? `<div style="font-size:13px;color:${B.mut}">Sent by</div><div style="font-size:18px;font-weight:800">${escH(sh.courier || 'Mail')}</div><div style="margin-top:10px">This parcel went by untracked mail, so there is no tracking number. The link below shows a photo of your parcel when we posted it.</div>${btn}`
    : `<div style="font-size:13px;color:${B.mut}">Courier</div><div style="font-size:18px;font-weight:800">${escH(sh.courier || '')}</div>
<div style="font-size:13px;color:${B.mut};margin-top:10px">Tracking number</div><div style="font-size:18px;font-weight:800;letter-spacing:.02em">${escH(sh.no || '')}</div>${btn}`)}
${deliverTo(d)}`, rules);
}
// Private booking paid: confirmation with the event details and a link back to the signed quote.
function quotePaidHtml(d, link) {
  const day = d.date ? new Date(d.date + 'T12:00:00+08:00').toLocaleDateString('en-SG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const sel = d.seller || {};
  return mailShell(`<h1 style="font-size:24px;margin:0 0 6px">Your booking is confirmed</h1>
<p style="margin:0;color:${B.mut}">Quote ${escH(d.ref || '')} · paid in full</p>
${card(`<div style="font-size:13px;color:${B.mut}">Event</div><div style="font-size:18px;font-weight:800">${escH(day)}${d.start ? ' · ' + escH(d.start) : ''}</div>${d.venue ? `<div>${escH(d.venue)}</div>` : ''}
<div style="font-size:13px;color:${B.mut};margin-top:10px">Booked</div><div>${escH(d.desc || 'Live keepsake station')} · ${+d.comp || 0} complimentary magnets${d.blocks ? ` · ${+d.blocks} extra block${+d.blocks === 1 ? '' : 's'} of ${+d.blockSize || 50}` : ''}</div>
<div style="font-size:13px;color:${B.mut};margin-top:10px">Paid</div><div style="font-size:18px;font-weight:800">${money(d.total)} <span style="font-size:13px;font-weight:400;color:${B.mut}">incl. GST</span></div>`)}
<p style="margin:16px 0 0;line-height:1.5">Your signed quote and the booking terms are here any time:</p>
<p style="margin:12px 0 0"><a href="${escH(link)}" style="display:inline-block;background:${B.blue};color:${B.ivory};text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px">View your quote</a></p>
<p style="margin:16px 0 0;line-height:1.5">To cancel or change the date, email <a href="mailto:${escH(sel.email || 'eugene@custominations.com')}" style="color:${B.blue}">${escH(sel.email || 'eugene@custominations.com')}</a>. We'll be in touch before your event.</p>`,
    { seller: sel.name || 'Custominations Pte Ltd', gstNo: sel.gstNo, foot: 'Snavvo live keepsake stations, made in Singapore.' });
}
// Retention notice: a customer account unused for 3 years is deleted 30 days after this email unless they sign in.
function inactiveHtml() {
  return mailShell(`<h1 style="font-size:22px;margin:0 0 6px">We'll delete your Snavvo account in 30 days</h1>
<p style="margin:0;line-height:1.5;color:${B.mut}">You haven't signed in to your Snavvo account for 3 years. To protect your personal data, we delete accounts that are no longer used.</p>
<p style="margin:14px 0 0;line-height:1.5">If you'd like to keep it, just sign in once before then:</p>
<p style="margin:12px 0 0"><a href="https://www.snavvo.com/login" style="display:inline-block;background:${B.blue};color:${B.ivory};text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px">Sign in to keep my account</a></p>
<p style="margin:16px 0 0;line-height:1.5;color:${B.mut}">If you do nothing, your account, rewards and saved details are deleted. Order records we must keep for tax are kept without your account. Questions: eugene@custominations.com.</p>`, { foot: 'See snavvo.com/privacy for how we handle your data.' });
}
async function sendEmail(e, to, subject, html) {
  if (!e.resendKey || !to) return { skipped: true };
  const r = await fetch(`${e.resendBase}/emails`, { method: 'POST', headers: { Authorization: `Bearer ${e.resendKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: e.mailFrom, to: [to], subject, html }) });
  if (!r.ok) throw new Error(`Email ${r.status}`);
  return r.json();
}

module.exports = { inactiveHtml, aal, needsMfa, quotePaidHtml, env, send, readRaw, readJson, origin, sbGet, sbPatch, sbUpsert, sbFirstTime, whoIs, config, stripe, formEncode, verifyStripe, cents, money, receiptHtml, shippedHtml, trackInfo, rwRows, sendEmail };
