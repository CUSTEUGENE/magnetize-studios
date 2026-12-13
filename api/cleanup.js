// Event photo clean-up. Deletes the photos (and mobile number) of event orders
// 7 days after the event ends (walk-in orders: 7 days after the order).
// Online Shop order photos are never touched here; only the dispatch (parcel) photo is removed, 90 days after shipping.
//
// Runs every night from Vercel Cron (Authorization: Bearer CRON_SECRET), or on demand
// by a signed-in HQ admin from Settings ("Run clean-up now").
// POST {"ids": [...]} from an HQ admin deletes those orders' photos straight away ("Delete photos now"),
// only for event orders marked Picked up at least 12 hours ago. Shop orders are never deleted this way.
// Needs SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET in Vercel (server only).
const KEEP_DAYS = 7;
const DISPATCH_DAYS = 90;
const DAY = 864e5;

function expiry(order, events) {
  const d = order.data || {};
  const ev = events.find(e => e.id === order.event);
  if (ev && ev.type === 'online') return null;        // Shop order: not part of this clean-up
  if (!ev && d.fulfil) return null;
  const placed = d.t || Date.parse(order.created_at) || 0;
  let end = 0;
  if (ev && !ev.walkin && ev.date) {
    const last = ev.dateTo && ev.dateTo >= ev.date ? ev.dateTo : ev.date;
    const t = Date.parse(`${last}T${ev.end || '23:59'}:00+08:00`);
    if (!isNaN(t)) end = t;
  }
  return Math.max(end, placed) + KEEP_DAYS * DAY;
}

module.exports = async (req, res) => {
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)) };
  if (req.method !== 'GET' && req.method !== 'POST') return send(405, { error: 'Use GET or POST.' });

  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
  const anon = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return send(501, { error: 'NOT_CONFIGURED' });
  const H = { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' };

  // Who is asking: the nightly cron, or a signed-in HQ admin.
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const cron = process.env.CRON_SECRET;
  let allowed = !!(cron && token && token === cron);
  if (!allowed && token && token !== 'undefined') {
    try {
      const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
      if (who.ok) {
        const u = await who.json();
        const me = await (await fetch(`${url}/rest/v1/staff?user_id=eq.${encodeURIComponent(u.id)}&select=role`, { headers: H })).json();
        allowed = Array.isArray(me) && !!me[0] && me[0].role === 'hq';
      }
    } catch { allowed = false }
  }
  if (!allowed) return send(401, { error: 'Only HQ admins can run the clean-up.' });

  // Deletes one order's photos (listed items plus anything else in its folder) and clears the mobile number.
  async function purgeOrder(o, now) {
    const d = o.data || {};
    const folder = `orders/${o.outlet}/${o.id}`;
    const paths = new Set((d.items || []).map(i => i && i.imgPath).filter(Boolean));
    const ls = await fetch(`${url}/storage/v1/object/list/photos`, { method: 'POST', headers: H, body: JSON.stringify({ prefix: folder, limit: 100, offset: 0 }) });
    if (ls.ok) (await ls.json()).forEach(f => { if (f && f.name) paths.add(`${folder}/${f.name}`) });
    if (paths.size) {
      const del = await fetch(`${url}/storage/v1/object/photos`, { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: [...paths] }) });
      if (!del.ok) return false;
    }
    const data = { ...d, phone: '', purged: true, purgedAt: now, items: (d.items || []).map(({ imgPath, img, ...rest }) => rest) };
    const up = await fetch(`${url}/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ data }) });
    return up.ok;
  }

  // Manual delete: an HQ admin picks orders in the dashboard and deletes their photos now, without waiting 7 days.
  if (req.method === 'POST' && !(cron && token === cron)) {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = null } }
    const want = body && Array.isArray(body.ids) ? [...new Set(body.ids.filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(x)))] : null;
    if (want) {
      if (!want.length) return send(400, { error: 'Pick at least one order.' });
      if (want.length > 200) return send(400, { error: 'Delete at most 200 orders at a time.' });
      try {
        const r = await fetch(`${url}/rest/v1/orders?select=id,outlet,event,status,created_at,data&id=in.(${want.map(encodeURIComponent).join(',')})`, { headers: H });
        if (!r.ok) return send(500, { error: 'Could not read orders.' });
        const cfg = await (await fetch(`${url}/rest/v1/app_config?id=eq.main&select=data`, { headers: H })).json();
        const events = (cfg && cfg[0] && cfg[0].data && cfg[0].data.events) || [];
        // Only event orders that are marked Picked up. Shop orders and unfinished orders keep their photos.
        // ...and only 12 hours after pickup (older orders without a pickup time: 12 hours after the order).
        const WAIT = 12 * 36e5;
        const since = o => { const d = o.data || {}; return +d.collectedAt || +d.t || Date.parse(o.created_at) || Date.now() };
        const ok = o => o.status === 'collected' && !(o.data && o.data.fulfil) && !events.some(e => e.id === o.event && e.type === 'online') && Date.now() >= since(o) + WAIT;
        const now = Date.now(), ids = [];
        let skipped = 0;
        for (const o of await r.json()) {
          if (o.data && o.data.purged) { ids.push(o.id); continue }
          if (!ok(o)) { skipped++; continue }
          if (await purgeOrder(o, now)) ids.push(o.id);
        }
        return send(200, { purged: ids.length, ids, skipped, failed: want.length - ids.length - skipped });
      } catch (e) { return send(500, { error: 'Delete failed. Try again.' }) }
    }
  }

  try {
    const cfg = await (await fetch(`${url}/rest/v1/app_config?id=eq.main&select=data`, { headers: H })).json();
    const events = (cfg && cfg[0] && cfg[0].data && cfg[0].data.events) || [];
    const r = await fetch(`${url}/rest/v1/orders?select=id,outlet,event,created_at,data&data->>purged=is.null&order=created_at.asc&limit=1000`, { headers: H });
    if (!r.ok) return send(500, { error: 'Could not read orders.' });
    const rows = await r.json();
    const now = Date.now();
    const due = rows.filter(o => { const x = expiry(o, events); return x !== null && x <= now }).slice(0, 300);

    const ids = [];
    for (const o of due) { if (await purgeOrder(o, now)) ids.push(o.id) } // a failed one is tried again next night
    // Dispatch photos of shipped Shop orders: removed 90 days after shipping. The tracking details stay.
    const dispatched = [];
    const dr = await fetch(`${url}/rest/v1/orders?select=id,outlet,data&data->ship->>photo=not.is.null&data->ship->>photoPurged=is.null&order=created_at.asc&limit=500`, { headers: H });
    if (dr.ok) {
      for (const o of (await dr.json()).slice(0, 300)) {
        const sh = (o.data || {}).ship || {};
        if (!sh.photo || !String(sh.photo).startsWith(`dispatch/${o.outlet}/${o.id}/`)) continue;
        if ((sh.at || 0) + DISPATCH_DAYS * DAY > now) continue;
        const del = await fetch(`${url}/storage/v1/object/photos`, { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: [sh.photo] }) });
        if (!del.ok) continue; // try again next night
        const cur = await (await fetch(`${url}/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}&select=data`, { headers: H })).json();
        const cd = (cur && cur[0] && cur[0].data) || o.data;
        const up = await fetch(`${url}/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ data: { ...cd, ship: { ...(cd.ship || {}), photoPurged: true, photoPurgedAt: now } } }) });
        if (up.ok) dispatched.push(o.id);
      }
    }
    // Photos uploaded for an order that was never placed (checkout abandoned, or junk uploads): removed after a day.
    let orphans = 0;
    const orr = await fetch(`${url}/rest/v1/rpc/orphan_order_photos`, { method: 'POST', headers: H, body: JSON.stringify({ p_limit: 500 }) });
    if (orr.ok) {
      const names = ((await orr.json()) || []).map(x => typeof x === 'string' ? x : x && x.orphan_order_photos).filter(n => typeof n === 'string' && n.startsWith('orders/'));
      for (let i = 0; i < names.length; i += 100) {
        const part = names.slice(i, i + 100);
        const del = await fetch(`${url}/storage/v1/object/photos`, { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: part }) });
        if (del.ok) orphans += part.length;
      }
    }
    return send(200, { checked: rows.length, purged: ids.length, ids, dispatchPhotosRemoved: dispatched.length, orphanPhotosRemoved: orphans });
  } catch (e) {
    return send(500, { error: 'Clean-up failed. It will try again tonight.' });
  }
};
