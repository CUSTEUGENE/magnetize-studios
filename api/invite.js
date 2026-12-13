// Lets an HQ admin invite a staff member by email.
// Needs SUPABASE_SERVICE_ROLE_KEY in Vercel (server only, never sent to the browser).
// Flow: check the caller is signed in and is HQ -> send a Supabase invite email -> link them to an outlet.
const ROLES = new Set(['hq', 'owner', 'staff']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  let raw = ''; for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}

module.exports = async (req, res) => {
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)) };
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });

  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return send(501, { error: 'NOT_CONFIGURED' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || token === 'undefined') return send(401, { error: 'Please sign in again.' });

  let body;
  try { body = await readJson(req) } catch { return send(400, { error: 'Bad request.' }) }
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || 'staff');
  const outlet = body.outlet ? String(body.outlet).slice(0, 64) : null;
  if (!EMAIL.test(email) || email.length > 200) return send(400, { error: 'Enter a valid email address.' });
  if (!ROLES.has(role)) return send(400, { error: 'Unknown role.' });
  if (role !== 'hq' && !outlet) return send(400, { error: 'Pick an outlet.' });

  try {
    // 1. who is asking?
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
    if (!who.ok) return send(401, { error: 'Please sign in again.' });
    const caller = await who.json();

    const H = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };
    const me = await (await fetch(`${url}/rest/v1/staff?user_id=eq.${encodeURIComponent(caller.id)}&select=role`, { headers: H })).json();
    if (!Array.isArray(me) || !me[0] || me[0].role !== 'hq') return send(403, { error: 'Only HQ admins can add team members.' });
    if (require('./_lib/common').aal(req) !== 'aal2') return send(403, { error: 'Two-step sign-in needed. Sign out and in again.' });

    // 2. invite (or find the existing account)
    const redirect = `${require('./_lib/common').origin()}/admin`;
    let userId = null, invited = false;
    const inv = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(redirect)}`, { method: 'POST', headers: H, body: JSON.stringify({ email }) });
    if (inv.ok) { userId = (await inv.json()).id; invited = true }
    else {
      const look = await fetch(`${url}/rest/v1/rpc/user_id_by_email`, { method: 'POST', headers: H, body: JSON.stringify({ p_email: email }) });
      userId = look.ok ? await look.json() : null;
      if (!userId) { const t = await inv.json().catch(() => ({})); return send(400, { error: t.msg || t.message || 'Could not send the invite.' }) }
    }

    // 3. give access
    const up = await fetch(`${url}/rest/v1/staff?on_conflict=user_id`, {
      method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: userId, outlet_id: role === 'hq' ? null : outlet, role }),
    });
    if (!up.ok) return send(500, { error: 'Invite sent, but access could not be saved. Try adding them again.' });
    return send(200, { ok: true, invited });
  } catch (e) {
    return send(500, { error: 'Something went wrong. Please try again.' });
  }
};
