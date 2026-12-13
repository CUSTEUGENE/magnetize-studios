// Setup check: returns yes/no answers only (no data), so the owner can confirm Supabase is ready.
// Signed out (or not HQ): only {ok:true}, so the public can't see how the site is set up.
module.exports = async (req, res) => {
  const L = require('./_lib/common'), e = L.env();
  let hq = false;
  try {
    const who = await L.whoIs(e, req);
    if (who && who.id && e.service) hq = (await L.sbGet(e, `staff?user_id=eq.${encodeURIComponent(who.id)}&role=eq.hq&select=user_id`)).length > 0 && L.aal(req) === 'aal2';
  } catch { hq = false }
  if (!hq) { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify({ ok: true })) }
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const out = { connected: !!(url && anon), invitesReady: !!service, stripePayments: !!process.env.STRIPE_SECRET_KEY, stripeWebhook: !!process.env.STRIPE_WEBHOOK_SECRET, orderEmails: !!process.env.RESEND_API_KEY };
  const A = { apikey: anon, Authorization: `Bearer ${anon}` };
  const S = service ? { apikey: service, Authorization: `Bearer ${service}` } : null;
  const ok = async p => { try { return await p } catch { return null } };
  if (out.connected) {
    const t = await ok(fetch(`${url}/rest/v1/app_config?select=id&limit=1`, { headers: A }));
    out.databaseTables = !!(t && t.ok);
    const st = await ok(fetch(`${url}/auth/v1/settings`, { headers: A }));
    const sj = st && st.ok ? await st.json() : null;
    out.customerSignup = sj ? !sj.disable_signup : null;
    out.emailVerification = sj ? !sj.mailer_autoconfirm : null;
    if (S) {
      const b = await ok(fetch(`${url}/storage/v1/bucket/photos`, { headers: S }));
      out.photoStorage = !!(b && b.ok);
      const h = await ok(fetch(`${url}/rest/v1/staff?select=user_id&role=eq.hq&limit=1`, { headers: S }));
      out.hqAdminExists = h && h.ok ? (await h.json()).length > 0 : false;
      const pr = await ok(fetch(`${url}/rest/v1/profiles?select=id&limit=1`, { headers: S }));
      out.customerProfiles = !!(pr && pr.ok);
      const bp = await ok(fetch(`${url}/rest/v1/business_plans?select=outlet_id&limit=1`, { headers: S }));
      out.businessPlans = !!(bp && bp.ok);
      out.autoDelete = !!process.env.CRON_SECRET;
    }
  }
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(out));
};
