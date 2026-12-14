// Invites a team member by email.
//   HQ admins: anyone, any outlet, any role.
//   Outlet owners (subscribers): basic staff ("helpers") for their own outlet only, up to 25, and never someone who is
//   already on another team (so nobody can be pulled away from HQ or another business).
// Both need two-step sign-in. Needs SUPABASE_SERVICE_ROLE_KEY in Vercel (server only, never sent to the browser).
// Flow: check the caller -> send a Supabase invite email (or find the existing account) -> link them to the outlet.
const ROLES = new Set(['hq', 'owner', 'staff']);
const HELPER_LIMIT = 25;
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
  let role = String(body.role || 'staff');
  let outlet = body.outlet ? String(body.outlet).slice(0, 64) : null;
  if (!EMAIL.test(email) || email.length > 200) return send(400, { error: 'Enter a valid email address.' });
  if (!ROLES.has(role)) return send(400, { error: 'Unknown role.' });

  try {
    // 1. who is asking?
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
    if (!who.ok) return send(401, { error: 'Please sign in again.' });
    const caller = await who.json();

    const H = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };
    const me = await (await fetch(`${url}/rest/v1/staff?user_id=eq.${encodeURIComponent(caller.id)}&select=role,outlet_id`, { headers: H })).json();
    const mine = Array.isArray(me) && me[0];
    if (!mine || (mine.role !== 'hq' && mine.role !== 'owner')) return send(403, { error: 'Only HQ admins and outlet owners can add team members.' });
    if (require('./_lib/common').aal(req) !== 'aal2') return send(403, { error: 'Two-step sign-in needed. Sign out and in again.' });
    const isOwner = mine.role === 'owner';
    const lookup = async () => {
      const look = await fetch(`${url}/rest/v1/rpc/user_id_by_email`, { method: 'POST', headers: H, body: JSON.stringify({ p_email: email }) });
      return look.ok ? await look.json() : null;
    };
    if (isOwner) {
      // Owners add helpers to their own outlet, nothing else.
      if (role !== 'staff') return send(403, { error: 'You can add helpers (staff) only. Ask Snavvo HQ to add another owner.' });
      if (!mine.outlet_id) return send(403, { error: 'Your login has no outlet. Ask Snavvo HQ.' });
      outlet = mine.outlet_id;
      const team = await (await fetch(`${url}/rest/v1/staff?outlet_id=eq.${encodeURIComponent(outlet)}&role=eq.staff&select=user_id`, { headers: H })).json();
      if (Array.isArray(team) && team.length >= HELPER_LIMIT) return send(400, { error: `You already have ${HELPER_LIMIT} helpers. Remove one first.` });
      const existingId = await lookup();
      if (existingId) {
        const cur = await (await fetch(`${url}/rest/v1/staff?user_id=eq.${encodeURIComponent(existingId)}&select=role,outlet_id`, { headers: H })).json();
        if (Array.isArray(cur) && cur[0] && !(cur[0].role === 'staff' && cur[0].outlet_id === outlet))
          return send(409, { error: 'This person is already on another team, so they can\'t be added here. Use a different email.' });
      }
    }

    if (!isOwner && role !== 'hq' && !outlet) return send(400, { error: 'Pick an outlet.' });

    // 2. invite (or find the existing account)
    const redirect = `${require('./_lib/common').origin()}/admin`;
    let userId = null, invited = false;
    const inv = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(redirect)}`, { method: 'POST', headers: H, body: JSON.stringify({ email }) });
    if (inv.ok) { userId = (await inv.json()).id; invited = true }
    else {
      userId = await lookup();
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
