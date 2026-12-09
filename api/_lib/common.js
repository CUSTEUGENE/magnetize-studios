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

function origin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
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

// ---- Order confirmation email (Resend). Skipped quietly when RESEND_API_KEY is not set.
function receiptHtml(order, rules) {
  const d = order.data || {}, f = d.fulfil || {}, b = d.bundle || {}, n = (d.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
  const rate = d.gst_rate ?? rules.gstRate ?? 9, total = +d.total || 0, gst = d.gst ?? Math.round(total * rate / (100 + rate) * 100) / 100;
  const counts = {}; (d.items || []).forEach(i => { counts[i.pname] = (counts[i.pname] || 0) + (+i.qty || 0) });
  const row = (l, r, strong) => `<tr><td style="padding:6px 0;color:#5E6080">${l}</td><td style="padding:6px 0;text-align:right;${strong ? 'font-weight:800;color:#1C1B3A;font-size:18px' : 'color:#1C1B3A'}">${r}</td></tr>`;
  return `<!doctype html><html><body style="margin:0;background:#FFFBF5;font-family:Arial,Helvetica,sans-serif;color:#1C1B3A">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<div style="font-size:26px;font-weight:800;color:#5B3DF5;letter-spacing:-.02em">Snavvo</div>
<h1 style="font-size:22px;margin:18px 0 6px">Thank you${f.name ? ', ' + escH(f.name.split(' ')[0]) : ''}! Your order is confirmed.</h1>
<p style="margin:0 0 18px;color:#5E6080">We've received your payment and will start printing. We'll let you know when it's on its way.</p>
<div style="background:#fff;border-radius:18px;padding:18px 20px;border:1px solid #ECE6F4">
<div style="font-size:13px;color:#5E6080">Order</div><div style="font-size:22px;font-weight:800">${escH(order.ref)}</div>
<div style="font-size:13px;color:#5E6080;margin-top:2px">${new Date(d.paidAt || order.created_at || Date.now()).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
<table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:15px">
${row(`${escH(b.name || 'Keepsakes')}${b.extra ? ` + ${b.extra} extra` : ''} · ${n} keepsake${n === 1 ? '' : 's'}`, money(d.sub))}
${Object.entries(counts).map(([k, v]) => `<tr><td colspan="2" style="padding:0 0 2px 12px;color:#8A879E;font-size:13px">${v} × ${escH(k)}</td></tr>`).join('')}
${row('Delivery', +d.delivery_fee ? money(d.delivery_fee) : 'Free')}
${row('Total paid', money(total), true)}
${row(`Includes GST (${rate}%)`, money(gst))}
${row('Amount before GST', money(total - gst))}
</table></div>
<div style="background:#fff;border-radius:18px;padding:16px 20px;border:1px solid #ECE6F4;margin-top:14px;font-size:14px;line-height:1.5">
<b>Delivering to</b><br>${escH(f.name || '')}${f.phone ? ' · ' + escH(f.phone) : ''}<br>${escH(f.address || '')}${f.unit ? ' ' + escH(f.unit) : ''}<br>Singapore ${escH(f.postal || '')}${f.notes ? `<br><span style="color:#5E6080">Note: ${escH(f.notes)}</span>` : ''}</div>
<p style="font-size:12px;color:#8A879E;margin:18px 0 0">${escH(rules.seller || 'Custominations Pte. Ltd.')}${rules.gstNo ? ` · GST Reg. No. ${escH(rules.gstNo)}` : ''}<br>Track your order any time in My account on snavvo.com.<br>Powered by Custominations</p>
</div></body></html>`;
}
async function sendEmail(e, to, subject, html) {
  if (!e.resendKey || !to) return { skipped: true };
  const r = await fetch(`${e.resendBase}/emails`, { method: 'POST', headers: { Authorization: `Bearer ${e.resendKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: e.mailFrom, to: [to], subject, html }) });
  if (!r.ok) throw new Error(`Email ${r.status}`);
  return r.json();
}

module.exports = { env, send, readRaw, readJson, origin, sbGet, sbPatch, sbUpsert, sbFirstTime, whoIs, config, stripe, formEncode, verifyStripe, cents, money, receiptHtml, sendEmail };
