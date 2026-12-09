// ===== cloud: Supabase backend =====
// Active only when /api/config.js supplies a Supabase URL and anon key (see README).
// Without them the app runs exactly as the prototype: everything stays in this browser.
var CLOUD = (() => {
  const cfg = window.MZ_CONFIG || {};
  const C = { on: false, me: null, user: null, pieces: {}, img: {} };
  if (!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && window.supabase.createClient)) return C;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  C.on = true; C.sb = sb;

  // ---------- local identity for guests (lets a phone see only its own orders)
  C.token = () => {
    let t = null; try { t = localStorage.getItem('mz_gtoken') } catch (e) {}
    if (!t) {
      if (crypto.randomUUID) t = crypto.randomUUID();
      else { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); t = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` }
      try { localStorage.setItem('mz_gtoken', t) } catch (e) {}
    }
    return t;
  };

  // ---------- a clean start (no sample data) for a live site
  C.cleanStart = () => {
    S.outlets = [{ id: 'hq', code: 'MZ', name: 'Magnetize Studios', domain: location.host, royalty: 0, staff: 1, prices: {} }];
    S.events = []; S.orders = []; S.sheets = []; S.enquiries = []; S.cur = 'hq'; S.ev = { hq: 'auto' };
    ensureWalkins();
  };
  C.cleanStart();

  // ---------- config: public part (outlets, events, prices) and staff-only part
  const EV_PRIV = ['client', 'contact', 'claim'], OUT_PRIV = ['royalty', 'staff'];
  const sig = { pub: null, priv: null };
  function split() {
    const evPrivate = {}, outPrivate = {};
    const events = S.events.map(e => { const o = { ...e }; EV_PRIV.forEach(k => { if (k in o) { (evPrivate[e.id] = evPrivate[e.id] || {})[k] = o[k]; delete o[k] } }); return o });
    const outlets = S.outlets.map(x => { const o = { ...x }; OUT_PRIV.forEach(k => { if (k in o) { (outPrivate[x.id] = outPrivate[x.id] || {})[k] = o[k]; delete o[k] } }); return o });
    return { pub: { outlets, events, retention: S.retention || 30 }, priv: { pin: S.pin, evPrivate, outPrivate } };
  }
  function applyPub(p) {
    if (!p || !Array.isArray(p.outlets) || !p.outlets.length) return;
    const keep = (arr, keys) => Object.fromEntries(arr.map(x => [x.id, Object.fromEntries(keys.filter(k => x[k] !== undefined).map(k => [k, x[k]]))]));
    const ke = keep(S.events, EV_PRIV), ko = keep(S.outlets, OUT_PRIV);
    S.outlets = p.outlets.map(o => ({ ...o, ...(ko[o.id] || {}) }));
    S.events = (p.events || []).map(e => ({ ...e, ...(ke[e.id] || {}) }));
    S.retention = p.retention || 30;
    ensureWalkins();
    if (C.me && C.me.outlet_id && S.outlets.find(o => o.id === C.me.outlet_id)) S.cur = C.me.outlet_id;
    if (!S.outlets.find(o => o.id === S.cur)) S.cur = S.outlets[0].id;
    if (!S.ev[S.cur]) S.ev[S.cur] = 'auto';
  }
  function applyPriv(p) {
    if (!p) return;
    if (p.pin) S.pin = p.pin;
    S.events.forEach(e => Object.assign(e, (p.evPrivate || {})[e.id] || {}));
    S.outlets.forEach(o => Object.assign(o, (p.outPrivate || {})[o.id] || {}));
  }

  // ---------- orders: photos go to Storage, everything else to the orders table
  const snap = new Map(), sheetIds = new Set();
  const stripItems = o => ({ ...o, items: (o.items || []).map(({ img, ...r }) => r) });
  const row = o => ({ id: o.id, outlet: o.outlet, event: o.event || null, no: o.no, ref: o.ref, status: o.status, data: stripItems(o) });
  const rsig = o => JSON.stringify(row(o));
  const skey = s => `${s.outlet}:${s.id}:${s.t}`;
  function fromRow(r) {
    const prev = S.orders.find(x => x.id === r.id);
    const o = { ...r.data, id: r.id, outlet: r.outlet, event: r.event, no: r.no, ref: r.ref, status: r.status, printed: (r.data && r.data.printed) || {} };
    o.items = (o.items || []).map((it, i) => ({ ...it, img: (prev && prev.items[i] && prev.items[i].imgPath === it.imgPath && prev.items[i].img) || C.img[it.imgPath] || (it.imgPath ? BLANK : null) }));
    return o;
  }
  const toDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b) });
  const pending = new Map();
  function getImg(path) {
    if (C.img[path]) return Promise.resolve(C.img[path]);
    if (!pending.has(path)) pending.set(path, (async () => {
      try {
        const { data, error } = await sb.storage.from('photos').download(path);
        if (error) throw error;
        C.img[path] = await toDataURL(data);
        S.orders.forEach(o => o.items.forEach(it => { if (it.imgPath === path) it.img = C.img[path] }));
        rerender();
      } catch (e) { console.warn('photo', path, e) } finally { pending.delete(path) }
    })());
    return pending.get(path);
  }
  // Loads photos for the given orders, four at a time. Awaited before proof packs.
  C.ensureImgs = async (orders) => {
    const paths = [...new Set(orders.flatMap(o => o.items.map(it => it.imgPath).filter(p => p && !C.img[p])))];
    let i = 0; const work = async () => { while (i < paths.length) await getImg(paths[i++]) };
    await Promise.all([work(), work(), work(), work()]);
  };
  const recent = () => S.orders.filter(o => o.status !== 'collected' || Date.now() - o.t < 2 * 864e5);
  let rr; function rerender() { clearTimeout(rr); rr = setTimeout(refresh, 250) }
  function refresh() {
    try {
      if (view !== 'guest') renderAll();
      else { renderCtx(); if (g.step === 'item') renderGuest() }
    } catch (e) { console.warn(e) }
  }

  async function fetchAll(table, order = 'created_at') {
    const out = []; for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('*').order(order).range(from, from + 999);
      if (error) throw error; out.push(...data); if (data.length < 1000) return out;
    }
  }

  // Guest or staff places an order. The server assigns the order number.
  C.placeOrder = async (od, refPrefix, claim) => {
    for (let i = 0; i < od.items.length; i++) {
      const it = od.items[i]; if (!it.img) continue;
      const path = `orders/${od.outlet}/${od.id}/${i + 1}.jpg`;
      const blob = await (await fetch(it.img)).blob();
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (error && !/exists|duplicate/i.test(error.message || '')) throw new Error('UPLOAD:' + error.message);
      it.imgPath = path; C.img[path] = it.img;
    }
    const { data, error } = await sb.rpc('place_order', { p_order: { ...stripItems(od), refPrefix, claim: claim || '' }, p_token: C.token() });
    if (error) throw new Error(error.message || 'ORDER_FAILED');
    Object.assign(od, { no: data.no, ref: data.ref, pay: data.pay, paid: data.pay !== 'booth', printed: {} });
    snap.set(od.id, rsig(od));
    if (C.me) C.pieces = {};
    return od;
  };
  C.errMsg = e => {
    const m = String((e && e.message) || e || '');
    if (m.includes('COMP_LIMIT')) { const n = +(m.split('COMP_LIMIT:')[1] || 0) || 0; return n ? `Only ${n} complimentary keepsake${n > 1 ? 's are' : ' is'} left. Please remove some.` : 'All complimentary keepsakes for this event have been made. Thank you!' }
    if (m.includes('CLAIM_INVALID')) return 'That claim code is not valid for this event.';
    if (m.includes('QUOTA')) return 'Your claim code covers fewer pieces. Remove some or pay at the booth.';
    if (m.includes('UPLOAD')) return 'Your photo could not be uploaded. Check your connection and try again.';
    if (m.includes('BAD_OUTLET') || m.includes('BAD_EVENT')) return 'This shop is not set up yet. Please ask our staff.';
    return 'Your order could not be sent. Check your connection and try again.';
  };
  C.enquiry = async v => { const { error } = await sb.from('enquiries').insert({ data: v }); if (error) throw error };

  // ---------- staff: push local changes (called from save())
  let pushing = false, again = false, retry;
  C.push = async () => {
    if (!C.me) return;
    if (pushing) { again = true; return }
    pushing = true; clearTimeout(retry);
    try {
      const { pub, priv } = split(), ps = JSON.stringify(pub), qs = JSON.stringify(priv);
      if (ps !== sig.pub) { const { error } = await sb.from('app_config').upsert({ id: 'main', data: pub }); if (error) throw error; sig.pub = ps }
      if (qs !== sig.priv) { const { error } = await sb.from('app_private').upsert({ id: 'main', data: priv }); if (error) throw error; sig.priv = qs }
      const ids = new Set(), ups = [];
      for (const o of S.orders) {
        ids.add(o.id);
        if (o.purged) {
          const paths = o.items.map(i => i.imgPath).filter(Boolean);
          if (paths.length) { await sb.storage.from('photos').remove(paths); o.items.forEach(i => { i.imgPath = null; i.img = null }) }
        }
        const s = rsig(o); if (snap.get(o.id) !== s) ups.push([o, s]);
      }
      for (let k = 0; k < ups.length; k += 200) {
        const part = ups.slice(k, k + 200);
        const { error } = await sb.from('orders').upsert(part.map(([o]) => row(o)));
        if (error) throw error; part.forEach(([o, s]) => snap.set(o.id, s));
      }
      const dels = [...snap.keys()].filter(id => !ids.has(id));
      if (dels.length) { const { error } = await sb.from('orders').delete().in('id', dels); if (error) throw error; dels.forEach(id => snap.delete(id)) }
      const ns = (S.sheets || []).filter(s => !sheetIds.has(skey(s)));
      if (ns.length) { const { error } = await sb.from('sheets').upsert(ns.map(s => ({ id: skey(s), outlet: s.outlet, data: s }))); if (error) throw error; ns.forEach(s => sheetIds.add(skey(s))) }
      setSync('');
    } catch (e) {
      console.error('cloud save', e); setSync('Not saved yet. Retrying…');
      retry = setTimeout(C.push, 5000);
    } finally { pushing = false; if (again) { again = false; C.push() } }
  };
  function setSync(msg) { const el = $('#syncMsg'); if (el) { el.textContent = msg; el.hidden = !msg } }

  // ---------- staff: load everything for the outlets this login can see
  async function loadMe() {
    C.me = null; if (!C.user) return;
    let { data } = await sb.from('staff').select('*').eq('user_id', C.user.id).maybeSingle();
    if (!data) { const r = await sb.rpc('claim_first_admin'); if (r.data === true) ({ data } = await sb.from('staff').select('*').eq('user_id', C.user.id).maybeSingle()) }
    C.me = data || null;
  }
  async function loadStaff() {
    const [pv, od, sh, eq] = await Promise.all([
      sb.from('app_private').select('data').eq('id', 'main').maybeSingle(),
      fetchAll('orders'), fetchAll('sheets'), fetchAll('enquiries'),
    ]);
    if (pv.data && pv.data.data) { applyPriv(pv.data.data); sig.priv = JSON.stringify(pv.data.data) }
    S.orders = od.map(fromRow); snap.clear(); S.orders.forEach(o => snap.set(o.id, rsig(o)));
    S.sheets = sh.map(r => r.data); sheetIds.clear(); sh.forEach(r => sheetIds.add(r.id));
    S.enquiries = eq.map(r => ({ ...r.data, t: Date.parse(r.created_at) }));
    if (C.me.outlet_id && S.outlets.find(o => o.id === C.me.outlet_id)) S.cur = C.me.outlet_id;
    C.ensureImgs(recent());
  }

  // ---------- live updates
  let ch;
  function subscribe() {
    if (ch) sb.removeChannel(ch);
    ch = sb.channel('mz-' + Math.random().toString(36).slice(2));
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, p => {
      if (!p.new || !p.new.data) return; const s = JSON.stringify(p.new.data);
      if (s === sig.pub) return; sig.pub = s; applyPub(p.new.data); refresh();
    });
    if (C.me) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'app_private' }, p => {
        if (!p.new || !p.new.data) return; const s = JSON.stringify(p.new.data);
        if (s === sig.priv) return; sig.priv = s; applyPriv(p.new.data); refresh();
      });
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; S.orders = S.orders.filter(o => o.id !== id); snap.delete(id); return rerender() }
        const o = fromRow(p.new), s = rsig(o);
        if (snap.get(o.id) === s) return;
        const i = S.orders.findIndex(x => x.id === o.id);
        if (i < 0) { S.orders.push(o); if (view === 'booth' && o.status === 'new') toast(`New order #${pad(o.no)} from ${o.name}`, 'cart') } else S.orders[i] = o;
        snap.set(o.id, s); C.ensureImgs([o]); rerender();
      });
    }
    ch.subscribe();
  }

  // ---------- guests: status of their own orders, and complimentary pieces left
  async function pollGuest() {
    if (C.me) return;
    const ids = MINE.get().filter(id => { const o = S.orders.find(x => x.id === id); return o && o.status !== 'collected' });
    let changed = false;
    if (ids.length) {
      const { data } = await sb.rpc('guest_orders', { p_token: C.token(), p_ids: ids });
      (data || []).forEach(r => { const o = S.orders.find(x => x.id === r.id); if (o && (o.status !== r.status || o.paid !== r.paid)) { o.status = r.status; o.paid = r.paid; changed = true } });
    }
    const ev = curEv();
    if (ev && ev.type === 'station') {
      const { data } = await sb.rpc('event_pieces', { p_event: ev.id });
      if (typeof data === 'number' && C.pieces[ev.id] !== data) { C.pieces[ev.id] = data; renderCtx() }
    }
    if (changed) DB.put(S).catch(() => {});
  }
  C.evPieces = ev => C.pieces[ev.id] || 0;

  // ---------- sign in
  function loginUI() {
    if ($('#mzLogin')) return $('#mzLogin');
    const d = document.createElement('div'); d.id = 'mzLogin';
    d.innerHTML = `<div class="mzl-card"><img src="${LOGO}" alt="Magnetize Studios"><h2>Staff sign in</h2>
      <p class="mut" id="mzlMsg">Sign in to open the booth, orders and franchise dashboard.</p>
      <form id="mzlForm" class="form"><label class="fld">Email<input id="mzlEmail" type="email" autocomplete="username" required></label>
      <label class="fld">Password<input id="mzlPass" type="password" autocomplete="current-password" minlength="8" required></label>
      <button class="btn p" id="mzlGo">Sign in</button><button type="button" class="btn" id="mzlUp">Create a staff account</button></form>
      <a class="mzl-back" href="#home">Back to the website</a></div>`;
    document.body.appendChild(d);
    const msg = t => { $('#mzlMsg').textContent = t };
    const done = async () => {
      C.user = (await sb.auth.getUser()).data.user; await loadMe();
      if (!C.me) { msg('Signed in, but this login is not linked to an outlet yet. Ask HQ to add your email under Franchise HQ → Team logins.'); return }
      msg('Loading…'); await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push(); subscribe(); updFoot(); d.classList.remove('on'); renderAll(); route();
    };
    $('#mzlForm').onsubmit = async e => {
      e.preventDefault(); msg('Signing in…');
      const { error } = await sb.auth.signInWithPassword({ email: $('#mzlEmail').value.trim(), password: $('#mzlPass').value });
      if (error) return msg(error.message.includes('Invalid') ? 'Wrong email or password.' : error.message);
      done().catch(err => msg('Could not load your data: ' + err.message));
    };
    $('#mzlUp').onclick = async () => {
      const email = $('#mzlEmail').value.trim(), password = $('#mzlPass').value;
      if (!email || password.length < 8) return msg('Enter your email and a password of at least 8 characters, then tap Create.');
      msg('Creating your account…');
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) return msg(error.message);
      if (!data.session) return msg('Check your email to confirm your account, then come back and sign in.');
      done().catch(err => msg('Could not load your data: ' + err.message));
    };
    return d;
  }
  C.showLogin = () => { const d = loginUI(); d.classList.add('on'); hideSite(); setTimeout(() => $('#mzlEmail') && $('#mzlEmail').focus(), 50) };
  C.hideLogin = () => { const d = $('#mzLogin'); if (d) d.classList.remove('on') };
  C.signOut = async () => { await sb.auth.signOut(); location.hash = 'home'; location.reload() };
  function updFoot() {
    const f = $('#sideFoot'); if (!f) return;
    if (!C.me) { f.textContent = 'Live. Sign in to see orders.'; return }
    const role = { hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[C.me.role] || C.me.role;
    f.innerHTML = `<span>${esc(C.user.email)} · ${role}</span><span id="syncMsg" hidden></span><button class="btn sm" id="soBtn" style="margin-top:8px">Sign out</button>`;
    $('#soBtn').onclick = C.signOut;
  }

  // ---------- team logins (HQ only)
  C.renderTeam = async () => {
    const p = $('#teamPanel'); if (!p) return;
    p.hidden = !(C.me && C.me.role === 'hq'); if (p.hidden) return;
    $('#tmOutlet').innerHTML = S.outlets.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');
    const { data, error } = await sb.rpc('list_staff');
    if (error) { $('#teamt').innerHTML = `<tr><td colspan="4">${esc(error.message)}</td></tr>`; return }
    const oname = id => (S.outlets.find(o => o.id === id) || {}).name || (id ? id : 'All outlets');
    $('#teamt').innerHTML = data.map(s => `<tr><td>${esc(s.email)}</td><td>${esc(s.role === 'hq' ? 'All outlets' : oname(s.outlet_id))}</td><td>${esc({ hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[s.role])}</td>
      <td class="n">${s.user_id === C.user.id ? '<span class="mut">You</span>' : `<button class="btn sm" data-rm="${esc(s.user_id)}">Remove</button>`}</td></tr>`).join('');
    $$('[data-rm]').forEach(b => b.onclick = async () => { const { error } = await sb.rpc('remove_staff', { p_user: b.dataset.rm }); if (error) toast(error.message, 'x'); C.renderTeam() });
    $('#teamAdd').onsubmit = async e => {
      e.preventDefault();
      const { error } = await sb.rpc('add_staff', { p_email: $('#tmEmail').value, p_outlet: $('#tmOutlet').value, p_role: $('#tmRole').value });
      if (error) return toast(error.message.includes('NO_SUCH_USER') ? 'No account with that email yet. Ask them to tap “Create a staff account” on the Staff page first.' : error.message, 'x');
      e.target.reset(); toast('Added to the team.', 'check'); C.renderTeam();
    };
  };

  // ---------- start up (called once local data has loaded)
  C.boot = async () => {
    try {
      const [{ data: cfgRow }, { data: { session } }] = await Promise.all([
        sb.from('app_config').select('data').eq('id', 'main').maybeSingle(),
        sb.auth.getSession(),
      ]);
      C.user = session && session.user;
      if (C.user) await loadMe();
      if (cfgRow && cfgRow.data) { applyPub(cfgRow.data); sig.pub = JSON.stringify(cfgRow.data) }
      else { const mine = new Set(MINE.get()), keep = S.orders.filter(o => mine.has(o.id)); C.cleanStart(); S.orders = keep }
      if (C.me) { await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push() }
    } catch (e) { console.error('cloud boot', e); toast('Could not reach the server. Check your connection.', 'x') }
    subscribe(); updFoot();
    setInterval(() => pollGuest().catch(() => {}), 4000); pollGuest().catch(() => {});
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && C.me) location.reload() });
  };
  return C;
})();
