// Event photo clean-up. Deletes the photos (and mobile number) of event orders
// 7 days after the event ends (walk-in orders: 7 days after the order).
// Online Shop order photos are never touched here; only the dispatch (parcel) photo is removed, 90 days after shipping.
//
// Runs every night from Vercel Cron (Authorization: Bearer CRON_SECRET), or on demand
// by a signed-in HQ admin from Settings ("Run clean-up now").
// An HQ admin can also delete photos by hand (see "Manual deletes" below), only after typing DELETE.
// Needs SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET in Vercel (server only).
const KEEP_DAYS = 7;
// Retention periods (PDPA). Keep in step with PRIVACY in src/site.js, which shows them on /privacy.
const RETAIN = { shopPhotoDays: 90, enquiryMonths: 12, quoteMonths: 12, recordYears: 5, inactiveYears: 3, warnDays: 30, guestSessionDays: 365, auditYears: 2 };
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
  const tb = Buffer.from(token), cb = Buffer.from(cron || '');
  const isCron = !!(cron && token && tb.length === cb.length && require('crypto').timingSafeEqual(tb, cb));
  let allowed = isCron, callerId = null, callerEmail = null, callerSuper = false;
  if (!allowed && token && token !== 'undefined') {
    try {
      const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
      if (who.ok) {
        const u = await who.json(); callerId = u.id || null; callerEmail = u.email || null;
        const me = await (await fetch(`${url}/rest/v1/staff?user_id=eq.${encodeURIComponent(u.id)}&select=role,super_admin`, { headers: H })).json();
        allowed = Array.isArray(me) && !!me[0] && me[0].role === 'hq' && require('./_lib/common').aal(req) === 'aal2';
        callerSuper = allowed && me[0].super_admin === true;
      }
    } catch { allowed = false }
  }
  if (!allowed) return send(401, { error: 'Only HQ admins with two-step sign-in can run the clean-up.' });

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

  // Retention clean-up (PDPA): deletes what Snavvo no longer needs, on the periods in RETAIN. Each step is capped per run
  // and repeats nightly, so a large backlog clears over a few nights. Returns counts for the response and the log.
  async function retain(now) {
    const out = {}, iso = ms => new Date(ms).toISOString(), DAY = 864e5, YEAR = 365 * DAY, MONTH = 30 * DAY;
    const del = async path => { const r = await fetch(`${url}/rest/v1/${path}`, { method: 'DELETE', headers: { ...H, Prefer: 'return=representation' } }); return r.ok ? (await r.json()).length : 0 };
    const get = async path => { const r = await fetch(`${url}/rest/v1/${path}`, { headers: H }); return r.ok ? r.json() : [] };
    // Shop order photos: 90 days after delivery (shipping time; otherwise the order time).
    const cfg2 = await get('app_config?id=eq.main&select=data');
    const evs = (cfg2 && cfg2[0] && cfg2[0].data && cfg2[0].data.events) || [];
    const isShop = o => !!(o.data && o.data.fulfil) || evs.some(e => e.id === o.event && e.type === 'online');
    const shop = (await get('orders?select=id,outlet,event,created_at,data&status=eq.collected&data->>purged=is.null&order=created_at.asc&limit=500'))
      .filter(o => isShop(o) && ((o.data.ship && o.data.ship.at) || o.data.collectedAt || Date.parse(o.created_at)) + RETAIN.shopPhotoDays * DAY <= now).slice(0, 200);
    out.shopPhotos = 0; for (const o of shop) if (await purgeOrder(o, now)) out.shopPhotos++;
    // Enquiries (including data requests) after 12 months; quotes not accepted after 12 months; paid bookings after 5 years.
    out.enquiries = await del(`enquiries?created_at=lt.${iso(now - RETAIN.enquiryMonths * MONTH)}&select=id`);
    out.quotesNotAccepted = await del(`quotes?status=in.(sent,cancelled)&created_at=lt.${iso(now - RETAIN.quoteMonths * MONTH)}&select=id`);
    out.quotesOld = await del(`quotes?created_at=lt.${iso(now - RETAIN.recordYears * YEAR)}&select=id`);
    // Order records after 5 years (tax and accounting): photos first, then the record.
    const old = await get(`orders?select=id,outlet,data&created_at=lt.${iso(now - RETAIN.recordYears * YEAR)}&limit=200`);
    for (const o of old) if (!(o.data && o.data.purged)) await purgeOrder(o, now);
    out.ordersOld = old.length ? await del(`orders?id=in.(${old.map(o => encodeURIComponent(o.id)).join(',')})&select=id`) : 0;
    out.auditOld = await del(`audit_log?at=lt.${iso(now - RETAIN.auditYears * YEAR)}&select=id`);
    // Accounts: customers inactive for 3 years get an email, then are deleted 30 days later if they still haven't signed in.
    // Guest checkout sessions (anonymous) are removed after a year. Staff logins are never touched here.
    out.accountsWarned = 0; out.accountsDeleted = 0; out.guestSessionsDeleted = 0;
    const staffIds = new Set((await get('staff?select=user_id')).map(x => x.user_id));
    const users = [];
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=500`, { headers: H }); if (!r.ok) break;
      const list = ((await r.json()) || {}).users || []; users.push(...list); if (list.length < 500) break;
    }
    const setMeta = (id, meta) => fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'PUT', headers: H, body: JSON.stringify({ app_metadata: meta }) });
    const remove = id => fetch(`${url}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: H }).then(r => r.ok);
    const L = require('./_lib/common'), e = L.env();
    for (const u of users) {
      if (!u || !u.id || staffIds.has(u.id)) continue;
      const last = Date.parse(u.last_sign_in_at || u.created_at) || now, warned = u.app_metadata && u.app_metadata.retention_warned_at;
      if (u.is_anonymous) { if (last < now - RETAIN.guestSessionDays * DAY && out.guestSessionsDeleted < 200 && await remove(u.id)) out.guestSessionsDeleted++; continue }
      if (last >= now - RETAIN.inactiveYears * YEAR) { if (warned) await setMeta(u.id, { retention_warned_at: null }); continue }
      if (!warned) {
        if (out.accountsWarned >= 50) continue;
        // Only start the 30 days once the notice has actually been emailed.
        if (!u.email || !e.resendKey) { out.accountsNotEmailable = (out.accountsNotEmailable || 0) + 1; continue }
        try { await L.sendEmail(e, u.email, 'Your Snavvo account will be deleted in 30 days', L.inactiveHtml()) } catch { continue }
        await setMeta(u.id, { retention_warned_at: now }); out.accountsWarned++;
      } else if (now - (+warned || 0) >= RETAIN.warnDays * DAY && out.accountsDeleted < 50 && await remove(u.id)) out.accountsDeleted++;
    }
    const total = Object.values(out).reduce((a, n) => a + (+n || 0), 0);
    if (total) { try { await fetch(`${url}/rest/v1/audit_log`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ action: 'auto_retention', count: total, detail: out }) }) } catch { } }
    return out;
  }

  // Manual deletes by an HQ admin. Both need the word DELETE typed in the confirmation window (sent as confirm).
  //  {"ids": [...], "confirm": "DELETE"}        event orders marked Picked up at least 12 hours ago, now; for super admins
  //                                              also Shop orders marked Shipped at least 12 hours ago.
  //  {"shopDays": N, "confirm": "DELETE"}       shipped Shop orders placed more than N days ago (1-365); super admins only.
  // Shop orders are never deleted by "ids", and event orders are never deleted by "shopDays".
  if (req.method === 'POST' && !isCron) {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body) } catch { body = null } }
    if (body && typeof body === 'object' && ('ids' in body || 'shopDays' in body)) {
      if (body.confirm !== 'DELETE') return send(400, { error: 'Type DELETE to confirm.' });
      const WAIT = 12 * 36e5, now = Date.now();
      try {
        const cfg = await (await fetch(`${url}/rest/v1/app_config?id=eq.main&select=data`, { headers: H })).json();
        const events = (cfg && cfg[0] && cfg[0].data && cfg[0].data.events) || [];
        const isShop = o => !!(o.data && o.data.fulfil) || events.some(e => e.id === o.event && e.type === 'online');
        const placed = o => +(o.data && o.data.t) || Date.parse(o.created_at) || now;
        // Pickup time is stamped by the database (supabase/migrations/20261221000000_photo_delete_guard.sql).
        // Older orders picked up before it was recorded count from when they were placed.
        const pickedUp = o => +(o.data && o.data.collectedAt) || +(o.data && o.data.ship && o.data.ship.at) || placed(o);
        let rows, ok;
        if ('ids' in body) {
          const want = Array.isArray(body.ids) ? [...new Set(body.ids.filter(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(x)))] : [];
          if (!want.length) return send(400, { error: 'Pick at least one order.' });
          if (want.length > 200) return send(400, { error: 'Delete at most 200 orders at a time.' });
          const r = await fetch(`${url}/rest/v1/orders?select=id,outlet,event,status,created_at,data&id=in.(${want.map(encodeURIComponent).join(',')})`, { headers: H });
          if (!r.ok) return send(500, { error: 'Could not read orders.' });
          rows = await r.json();
          // Event orders: any HQ admin. Shop orders: super admins only (photos only; the record stays). Both need status
          // collected (Picked up / Shipped) and 12 hours since then.
          ok = o => o.status === 'collected' && (!isShop(o) || callerSuper) && now >= pickedUp(o) + WAIT;
        } else {
          if (!callerSuper) return send(403, { error: 'Only super admins can delete Shop order photos.' });
          const days = Math.floor(Number(body.shopDays));
          if (!(days >= 1 && days <= 365)) return send(400, { error: 'Days must be between 1 and 365.' });
          const r = await fetch(`${url}/rest/v1/orders?select=id,outlet,event,status,created_at,data&status=eq.collected&data->>purged=is.null&order=created_at.asc&limit=1000`, { headers: H });
          if (!r.ok) return send(500, { error: 'Could not read orders.' });
          rows = await r.json();
          ok = o => isShop(o) && now - placed(o) > days * 864e5 && now >= pickedUp(o) + WAIT;
          rows = rows.filter(ok).slice(0, 300);
        }
        const ids = []; let skipped = 0, failed = 0;
        for (const o of rows) {
          if (o.data && o.data.purged) { ids.push(o.id); continue }
          if (!ok(o)) { skipped++; continue }
          if (await purgeOrder(o, now)) ids.push(o.id); else failed++;
        }
        if (callerId && ids.length) {
          try { await fetch(`${url}/rest/v1/audit_log`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: callerId, email: callerEmail, action: 'ids' in body ? 'delete_photos' : 'delete_shop_photos', count: ids.length, detail: 'ids' in body ? { orders: ids.slice(0, 50) } : { olderThanDays: Math.floor(Number(body.shopDays)) } }) }) } catch { }
        }
        return send(200, { purged: ids.length, ids, skipped, failed });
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
    const retention = await retain(now).catch(e => ({ error: String(e && e.message || e) }));
    return send(200, { checked: rows.length, purged: ids.length, ids, dispatchPhotosRemoved: dispatched.length, orphanPhotosRemoved: orphans, retention });
  } catch (e) {
    return send(500, { error: 'Clean-up failed. It will try again tonight.' });
  }
};
