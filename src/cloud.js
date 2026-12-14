// ===== cloud: Supabase backend =====
// Active only when /api/config.js supplies a Supabase URL and anon key (see README).
// Without them the app runs exactly as the prototype: everything stays in this browser.
var CLOUD = (() => {
  const cfg = window.MZ_CONFIG || {};
  const C = { on: false, me: null, user: null, pieces: {}, img: {}, authFlow: null };
  // Without Supabase the staff area only opens on this computer during development (localhost).
  const devHost = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  C.staffOK = () => C.on ? !!C.me : devHost;
  C.lockUI = () => { document.body.classList.toggle('locked', !C.staffOK()); document.body.classList.toggle('basicstaff', !!(C.me && C.me.role === 'staff')) };

  // ---------- staff sign-in screen (also shown, locked, when Supabase is not set up)
  function card(mode, note) {
    let d = $('#mzLogin');
    if (!d) { d = document.createElement('div'); d.id = 'mzLogin'; document.body.appendChild(d) }
    const head = `<img src="${LOGO}" alt="Snavvo">`;
    const back = `<a class="mzl-back" href="/">Back to the website</a>`;
    const forms = {
      off: `<h2>Staff area locked</h2><p class="mut">Staff sign-in isn't switched on for this site yet. Ask the site owner to connect the database.</p>`,
      signin: `<h2>Operator sign in</h2><p class="mut" id="mzlMsg">${note || 'For Snavvo operators only. Customers can sign in from the website.'}</p>
        <form id="mzlForm" class="form"><label class="fld">Email<input id="mzlEmail" type="email" autocomplete="username" required></label>
        <label class="fld">Password<input id="mzlPass" type="password" autocomplete="current-password" required></label>
        <button class="btn p">Sign in</button><button type="button" class="btn ghost" id="mzlForgot">Forgot password?</button></form>`,
      forgot: `<h2>Reset your password</h2><p class="mut" id="mzlMsg">Enter your staff email and we'll send you a link to set a new password.</p>
        <form id="mzlForm" class="form"><label class="fld">Email<input id="mzlEmail" type="email" autocomplete="username" required></label>
        <button class="btn p">Send reset link</button><button type="button" class="btn ghost" id="mzlBack">Back to sign in</button></form>`,
      mfa: `<h2>Two-step sign-in</h2><div id="mzlMfa"><p class="mut">Loading…</p></div>`,
      setpw: `<h2>${C.authFlow === 'invite' ? 'Welcome to Snavvo' : 'Set a new password'}</h2><p class="mut" id="mzlMsg">${C.authFlow === 'invite' ? 'Choose a password for your staff account.' : 'Choose a new password for your staff account.'}</p>
        <form id="mzlForm" class="form"><label class="fld">New password<input id="mzlPass" type="password" autocomplete="new-password" minlength="8" required></label>
        <label class="fld">Type it again<input id="mzlPass2" type="password" autocomplete="new-password" minlength="8" required></label>
        <button class="btn p">Save password</button></form>`,
    };
    d.innerHTML = `<div class="mzl-card">${head}${forms[mode]}${back}<p class="pby">Powered by Custominations</p></div>`;
    d.classList.add('on'); document.body.classList.add('locked');
    if (typeof hideSite === 'function') hideSite();
    return d;
  }
  C.showLogin = mode => { if (!mode && C.pendingMe && typeof showMfa === 'function') return showMfa(); const m = C.on ? (mode || (C.authFlow ? 'setpw' : 'signin')) : 'off'; card(m, m === 'signin' && C.user && !C.me ? `You're signed in as ${C.user.email}, which is a customer account. This page is for Snavvo operators.` : undefined); if (C.on) wire(); const f = $('#mzLogin input'); if (f) setTimeout(() => f.focus(), 50) };
  C.hideLogin = () => { const d = $('#mzLogin'); if (d) d.classList.remove('on') };
  let wire = () => {};
  // ---------- plans: tier lives on profiles.tier; can('feature') checks PLAN_FEATURES
  C.profile = null;
  C.tier = () => (C.profile && C.profile.tier) || 'free';
  C.can = feature => TIER_RANK[C.tier()] >= TIER_RANK[PLAN_FEATURES[feature] || 'free'];
  C.isOperator = () => !!C.me || !!(C.profile && C.profile.role === 'operator');
  const authEvent = () => { try { window.dispatchEvent(new Event('snv-auth')) } catch (e) {} };
  if (!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && window.supabase.createClient)) return C;

  // Invite and password-reset emails land here with a token in the address.
  const authHash = /access_token=|error_description=/.test(location.hash) ? Object.fromEntries(new URLSearchParams(location.hash.slice(1))) : null;
  if (authHash && /^(invite|recovery)$/.test(authHash.type || '')) C.authFlow = authHash.type;
  if (authHash && /^(signup|email|magiclink)$/.test(authHash.type || '')) C.verified = true;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  C.on = true; C.sb = sb;
  // Bot protection (Cloudflare Turnstile). Off until TURNSTILE_SITE_KEY is set in Vercel; then switch on Captcha in
  // Supabase → Authentication → Attack Protection with the matching secret key. Every sign-in call below carries a token.
  const TS_KEY = cfg.turnstileSiteKey || '';
  let tsLoad = null;
  const loadTs = () => (tsLoad = tsLoad || new Promise((ok, no) => { if (window.turnstile) return ok(); const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = ok; sc.onerror = () => { tsLoad = null; no(new Error('Bot check could not load. Check your connection.')) }; document.head.appendChild(sc) }));
  const captcha = async () => {
    if (!TS_KEY) return undefined;
    await loadTs();
    let box = document.getElementById('tsBox');
    if (!box) { box = document.createElement('div'); box.id = 'tsBox'; box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:300'; document.body.appendChild(box) }
    return new Promise((ok, no) => {
      const id = window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', callback: t => { setTimeout(() => { try { window.turnstile.remove(id) } catch (e) {} }, 0); ok(t) }, 'error-callback': () => { try { window.turnstile.remove(id) } catch (e) {} no(new Error('Bot check failed. Please try again.')) } });
    });
  };
  const withCaptcha = async (opts = {}) => { const t = await captcha(); return t ? { ...opts, captchaToken: t } : opts };

  // Invisible bot check for booth orders. Guests order without logging in, so the check runs quietly in the background
  // from the moment the order page opens; by the time they tap Place order a pass is usually ready. If not (weak Wi-Fi),
  // the order still goes through and the booth sees it marked Unverified. Only shows a tick box to suspicious traffic.
  const bp = { id: null, token: null, at: 0, waiting: [] };
  C.boothCheckStart = async () => {
    if (!TS_KEY || bp.id !== null) return;
    bp.id = 'starting';
    try {
      await loadTs();
      let box = document.getElementById('tsBooth');
      if (!box) { box = document.createElement('div'); box.id = 'tsBooth'; box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:300'; document.body.appendChild(box) }
      const done = t => { bp.token = t; bp.at = Date.now(); bp.waiting.splice(0).forEach(f => f(t)) };
      bp.id = window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', 'refresh-expired': 'auto', callback: done,
        'expired-callback': () => { bp.token = null }, 'error-callback': () => { done(null); return true } });
    } catch (e) { bp.id = null }
  };
  const boothToken = () => new Promise(ok => {
    if (bp.token && Date.now() - bp.at < 280e3) return ok(bp.token);
    if (bp.id === null) return ok(null);
    bp.waiting.push(ok); setTimeout(() => ok(null), 4000);
  });
  const boothTokenUsed = () => { bp.token = null; try { if (bp.id && bp.id !== 'starting') window.turnstile.reset(bp.id) } catch (e) {} };

  // ---------- local identity for guests (lets a phone see only its own orders)
  // Kiosk iPads: each guest gets a fresh token, so one guest never sees another's order.
  C.newGuest = () => { try { localStorage.removeItem('mz_gtoken'); localStorage.removeItem('clk_mine') } catch (e) {} };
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
    S.outlets = [{ id: 'hq', code: 'SNV', name: 'Snavvo', domain: location.host, royalty: 0, staff: 1, prices: {} }];
    S.events = []; S.orders = []; S.sheets = []; S.enquiries = []; S.quotes = []; S.cur = 'hq'; S.ev = { hq: 'auto' };
    ensureWalkins();
  };
  C.cleanStart();

  // ---------- config: public part (outlets, events, prices) and staff-only part
  // Private fields: kept out of the public settings. Each outlet's go to its own outlet_private row (that outlet's staff + HQ only).
  const EV_PRIV = ['client', 'contact', 'claim'], OUT_PRIV = ['royalty', 'staff', 'pin', 'vendorTerms'];
  const sig = { pub: null, priv: null, hq: null, op: {} };
  function split() {
    const evPrivate = {}, outPrivate = {};
    const events = S.events.map(e => { const o = { ...e }; EV_PRIV.forEach(k => { if (k in o) { (evPrivate[e.id] = evPrivate[e.id] || {})[k] = o[k]; delete o[k] } }); return o });
    const outlets = S.outlets.map(x => { const o = { ...x }; OUT_PRIV.forEach(k => { if (k in o) { (outPrivate[x.id] = outPrivate[x.id] || {})[k] = o[k]; delete o[k] } }); return o });
    return { pub: { outlets, events, bundles: S.bundles || [], shopRules: S.shopRules || { cap: true }, planRules: S.planRules || {}, machines: S.machines || { std: {}, custom: [] }, retention: S.retention || 30 }, opriv: outletPriv(evPrivate, outPrivate), hq: { coupons: S.coupons || [], costs: S.costs || {}, crmOptOut: S.crmOptOut || [] } };
  }
  // { <outlet id>: { out: {...}, ev: { <event id>: {...} } } } for every outlet, from the split-off private fields.
  function outletPriv(evPrivate, outPrivate) {
    const rows = {};
    S.outlets.forEach(o => { rows[o.id] = { out: { ...(outPrivate[o.id] || {}) }, ev: {} } });
    S.events.forEach(e => { if (e.outlet && rows[e.outlet] && evPrivate[e.id]) rows[e.outlet].ev[e.id] = evPrivate[e.id] });
    return rows;
  }
  function applyOutletPriv(id, d) {
    if (!d) return;
    const o = S.outlets.find(x => x.id === id); if (o) Object.assign(o, d.out || {});
    S.events.forEach(e => { if (e.outlet === id && d.ev && d.ev[e.id]) Object.assign(e, d.ev[e.id]) });
  }
  const myOutlets = () => C.me && C.me.role === 'hq' ? S.outlets.map(o => o.id) : (C.me && C.me.outlet_id ? [C.me.outlet_id] : []);
  function applyPub(p) {
    if (!p || !Array.isArray(p.outlets) || !p.outlets.length) return;
    const keep = (arr, keys) => Object.fromEntries(arr.map(x => [x.id, Object.fromEntries(keys.filter(k => x[k] !== undefined).map(k => [k, x[k]]))]));
    const ke = keep(S.events, EV_PRIV), ko = keep(S.outlets, OUT_PRIV);
    S.outlets = p.outlets.map(o => ({ ...o, ...(ko[o.id] || {}) }));
    S.events = (p.events || []).map(e => ({ ...e, ...(ke[e.id] || {}) }));
    S.retention = p.retention || 30;
    if (Array.isArray(p.bundles)) S.bundles = p.bundles;
    S.shopRules = p.shopRules && typeof p.shopRules === 'object' ? p.shopRules : { cap: true };
    S.planRules = p.planRules && typeof p.planRules === 'object' ? p.planRules : {};
    if (p.machines && typeof p.machines === 'object') S.machines = p.machines;
    syncMachines();
    ensureWalkins();
    if (C.me && C.me.outlet_id && S.outlets.find(o => o.id === C.me.outlet_id)) S.cur = C.me.outlet_id;
    if (!S.outlets.find(o => o.id === S.cur)) S.cur = S.outlets[0].id;
    if (!S.ev[S.cur]) S.ev[S.cur] = 'auto';
  }
  // HQ-only settings (hq_private): coupons, costs, marketing opt-outs. Other staff never receive these.
  function applyHq(p) {
    if (!p) return;
    if (Array.isArray(p.coupons)) S.coupons = p.coupons;
    if (p.costs && typeof p.costs === 'object') S.costs = p.costs;
    if (Array.isArray(p.crmOptOut)) S.crmOptOut = p.crmOptOut;
  }
  const isHqMe = () => !!(C.me && C.me.role === 'hq');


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
    const ev = (S.events || []).find(x => x.id === od.event);
    if (TS_KEY && !C.me && ev && ev.type !== 'online') {
      // Booth guest: hand the background check to the server, which records a one-time pass for this order.
      const t = await boothToken();
      if (t) { try { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
        await fetch('/api/booth-pass', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, orderId: od.id }), signal: ctl.signal });
        clearTimeout(tm) } catch (e) { } }
      boothTokenUsed();
    }
    const { data, error } = await sb.rpc('place_order', { p_order: { ...stripItems(od), refPrefix, claim: claim || '' }, p_token: C.token() });
    if (error) throw new Error(error.message || 'ORDER_FAILED');
    Object.assign(od, { no: data.no, ref: data.ref, pay: data.pay, paid: data.pay === 'prepaid' || data.pay === 'comp', printed: {} });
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
    if (m.includes('EVENT_CLOSED')) return 'Ordering is closed right now. Please check the event times at the booth.';
    if (m.includes('GUEST_LIMIT')) { const n = +(m.split('GUEST_LIMIT:')[1] || 0) || 0; return `Each guest can order up to ${n || 'a few'} keepsake${n === 1 ? '' : 's'}. Friends can order on their own phone or at the iPad.` }
    if (m.includes('ONE_ORDER')) return 'You already have an order being made. You can order again once it is ready.';
    if (m.includes('NAME_REQUIRED')) return 'Please enter your name so we can call you.';
    if (m.includes('BAD_BUNDLE')) return 'That bundle is no longer available. Please go back to the Shop and choose another.';
    if (m.includes('BUNDLE_SIZE')) { const n = +(m.split('BUNDLE_SIZE:')[1] || 0) || 0; return `This bundle needs ${n || 'more'} photos. Please fill every slot.` }
    if (m.includes('BUNDLE_ITEM')) return 'One of your keepsakes is not part of this bundle. Please remove it and try again.';
    if (m.includes('LOGIN_REQUIRED')) return 'Please sign in to place your order.';
    if (m.includes('VERIFY_FAILED')) return "We couldn't confirm this order automatically. Please ask the booth staff to place it for you.";
    { const k = (m.match(/(CODE_INVALID|COUPON_[A-Z_]+(?::[\d.]+)?|REF_[A-Z_]+(?::[\d.]+)?)/) || [])[1]; if (k && typeof RW_ERR === 'function' && RW_ERR(k)) return RW_ERR(k) + ' Remove or change the code to continue.' }
    if (m.includes('BAD_OUTLET') || m.includes('BAD_EVENT')) return 'This shop is not set up yet. Please ask our staff.';
    return 'Your order could not be sent. Check your connection and try again.';
  };
  // Snavvo Rewards: what the checkout shows before the order (the order itself is priced again in place_order).
  C.previewRewards = async (sub, items, code, contact) => { const { data, error } = await sb.rpc('preview_rewards', { p_sub: sub, p_items: items, p_code: code || '', p_contact: contact || {} }); if (error) throw error; return data };
  C.myRewards = async () => { const { data, error } = await sb.rpc('my_rewards'); if (error) throw error; return data };
  C.enquiry = async v => { const { error } = await sb.from('enquiries').insert({ data: v }); if (error) throw error };
  // Private booking quotes. Customers read and accept by the private link only; HQ creates and manages them.
  C.getQuote = async t => { const { data, error } = await sb.rpc('get_quote', { p_token: t }); if (error) throw error; return data };
  C.acceptQuote = async (t, name, agree, version) => { const { data, error } = await sb.rpc('accept_quote', { p_token: t, p_name: name, p_agree: agree, p_version: version }); if (error) throw error; return data };
  const quoteRow = r => ({ id: r.id, token: r.token, enquiry: r.enquiry_id, status: r.status, version: r.version, accepted: r.accepted, payment: r.payment, paidAt: r.paid_at ? Date.parse(r.paid_at) : 0, t: Date.parse(r.created_at), ...r.data });
  const QFIELDS = ['ref', 'name', 'email', 'mobile', 'date', 'start', 'hours', 'venue', 'pkg', 'desc', 'price', 'comp', 'blocks', 'blockPrice', 'blockSize', 'total', 'gstRate', 'expires', 'includes', 'client', 'note', 'terms', 'termsVersion', 'seller', 'internal'];
  C.saveQuote = async q => {
    const data = {}; QFIELDS.forEach(k => { if (q[k] !== undefined) data[k] = q[k] });
    const ex = (S.quotes || []).find(x => x.id === q.id);
    const { error } = ex ? await sb.from('quotes').update({ data }).eq('id', q.id)
      : await sb.from('quotes').insert({ id: q.id, token: q.token, enquiry_id: q.enquiry || null, data });
    if (error) throw error; await C.loadQuotes();
  };
  C.setQuoteStatus = async (id, status) => { const { error } = await sb.from('quotes').update({ status, ...(status === 'paid' ? { payment: { method: 'manual', at: new Date().toISOString(), by: C.user && C.user.email } } : {}) }).eq('id', id); if (error) throw error; await C.loadQuotes() };
  C.loadQuotes = async () => { if (!isHqMe()) { S.quotes = []; return } const { data, error } = await sb.from('quotes').select('*').order('created_at'); if (!error) S.quotes = (data || []).map(quoteRow) };

  // ---------- staff: push local changes (called from save())
  let pushing = false, again = false, retry;
  C.push = async () => {
    if (!C.me) return;
    if (pushing) { again = true; return }
    pushing = true; clearTimeout(retry);
    try {
      const { pub, opriv, hq } = split(), ps = JSON.stringify(pub), hs = JSON.stringify(hq);
      const basic = C.me.role === 'staff';   // basic staff run the booth; event setup is for owners and HQ
      if (ps !== sig.pub && !basic) { const { error } = await sb.from('app_config').upsert({ id: 'main', data: pub }); if (error) throw error; sig.pub = ps }
      if (!basic) for (const id of myOutlets()) {
        const row = opriv[id]; if (!row || !(id in sig.op)) continue;   // only rows we have loaded, so we never overwrite blindly
        const s = JSON.stringify(row); if (s === sig.op[id]) continue;
        const { error } = await sb.from('outlet_private').upsert({ outlet_id: id, data: row, updated_at: new Date().toISOString() }); if (error) throw error; sig.op[id] = s;
      }
      if (isHqMe() && sig.hq !== null && hs !== sig.hq) { const { error } = await sb.from('hq_private').upsert({ id: 'main', data: hq, updated_at: new Date().toISOString() }); if (error) throw error; sig.hq = hs }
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
  async function loadProfile() {
    C.profile = null; if (!C.user) return;
    const { data } = await sb.from('profiles').select('*').eq('id', C.user.id).maybeSingle();
    C.profile = data || { id: C.user.id, email: C.user.email, role: 'customer', tier: 'free' };
  }
  // Two-step sign-in (PDPA protection): HQ admins and business owners can see or export customer data, so their login
  // needs an authenticator-app code. Until the session is verified (aal2), C.me stays empty and the portal stays locked;
  // the database and the server functions check the same thing (supabase/migrations/20261222000000_privacy_security.sql).
  const NEEDS_MFA = r => !!r && (r.role === 'hq' || r.role === 'owner');
  async function loadMe() {
    C.me = null; C.pendingMe = null; if (!C.user) return;
    let { data } = await sb.from('staff').select('*').eq('user_id', C.user.id).maybeSingle();
    if (data && NEEDS_MFA(data)) {
      const { data: a } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!a || a.currentLevel !== 'aal2') { C.pendingMe = data; return }
    }
    C.me = data || null;
  }
  async function showMfa() {
    card('mfa'); const box = $('#mzlMfa'); if (!box) return;
    let factorId = null, enroll = null;
    try {
      const { data: lf, error: le } = await sb.auth.mfa.listFactors(); if (le) throw le;
      const ok = ((lf && lf.totp) || []).filter(f => f.status === 'verified');
      if (ok.length) factorId = ok[0].id;
      else {
        for (const f of ((lf && lf.all) || []).filter(f => f.status !== 'verified')) { try { await sb.auth.mfa.unenroll({ factorId: f.id }) } catch (e) {} }
        const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Snavvo ' + new Date().toISOString().slice(0, 16).replace('T', ' ') });
        if (error) throw error; factorId = data.id; enroll = data.totp;
      }
    } catch (e) { box.innerHTML = `<p class="mut">Two-step sign-in could not start: ${esc(e.message || String(e))}. Please try again.</p><button type="button" class="btn ghost" id="mzlOut">Sign out</button>`; $('#mzlOut').onclick = C.signOut; return }
    box.innerHTML = `${enroll ? `<p class="mut">Your role can see customer data, so your login needs two-step sign-in. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator or 1Password), then enter the 6-digit code it shows.</p>
      <img class="mzl-qr" id="mzlQr" alt="QR code for your authenticator app" width="180" height="180">
      <p class="mut" style="font-size:13px">Can't scan? Enter this key in the app: <code style="word-break:break-all">${esc(enroll.secret)}</code></p>` : `<p class="mut">Enter the 6-digit code from your authenticator app.</p>`}
      <form id="mzlMfaForm" class="form"><label class="fld">6-digit code<input id="mzlCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <p class="mut" id="mzlMsg" role="alert"></p><button class="btn p">Verify</button><button type="button" class="btn ghost" id="mzlOut">Sign out</button></form>`;
    // Supabase returns the QR as raw SVG markup after a data: prefix; encode it so it can't break the page.
    const qr = $('#mzlQr');
    if (qr && enroll) { const q = String(enroll.qr_code || ''), i = q.indexOf('<svg'); qr.src = i >= 0 ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.slice(i)) : q }
    $('#mzlOut').onclick = C.signOut; const inp = $('#mzlCode'); setTimeout(() => inp.focus(), 50);
    $('#mzlMfaForm').onsubmit = async e => {
      e.preventDefault(); const b = e.target.querySelector('.btn.p'), m = $('#mzlMsg'), code = inp.value.replace(/\D/g, '');
      if (code.length !== 6) { m.textContent = 'Enter the 6 digits from your app.'; return }
      b.disabled = true; b.textContent = 'Checking…';
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) { b.disabled = false; b.textContent = 'Verify'; m.textContent = /invalid|expired/i.test(error.message) ? "That code didn't work. Check the time on your phone and try the newest code." : error.message; inp.select(); return }
      openDashboard().catch(err => { b.disabled = false; b.textContent = 'Verify'; m.textContent = 'Could not load your data: ' + err.message });
    };
  }
  // Data access log: best effort, never blocks the export itself.
  C.log = (action, outlet, count, detail) => { if (!C.me) return; sb.rpc('log_action', { p_action: action, p_outlet: outlet || null, p_count: count == null ? null : count, p_detail: detail || {} }).then(() => {}, () => {}) };
  C.auditLog = async () => { const { data, error } = await sb.from('audit_log').select('at,email,action,outlet,count,detail').order('at', { ascending: false }).limit(200); if (error) throw error; return data || [] };
  C.mfaFactors = async () => { const { data } = await sb.auth.mfa.listFactors(); return ((data && data.totp) || []).filter(f => f.status === 'verified') };
  async function loadStaff() {
    const [pv, od, sh, eq, , hp] = await Promise.all([
      sb.from('outlet_private').select('outlet_id,data'),
      fetchAll('orders'), fetchAll('sheets'), fetchAll('enquiries'), C.loadQuotes(),
      isHqMe() ? sb.from('hq_private').select('data').eq('id', 'main').maybeSingle() : Promise.resolve({ data: null }),
    ]);
    // Each outlet row we may see (RLS: our own outlet; HQ: all). An outlet with no row yet can be created by saving.
    if (!pv.error) {
      const got = new Map((pv.data || []).map(r => [r.outlet_id, r.data]));
      got.forEach((d, id) => applyOutletPriv(id, d));
      const rows = split().opriv;
      myOutlets().forEach(id => { sig.op[id] = got.has(id) ? JSON.stringify(rows[id]) : '' });
    }
    // HQ: hq_private loaded (or empty). sig.hq stays null if it could not be read, so we never overwrite it blindly.
    if (isHqMe()) { if (hp && !hp.error) { applyHq(hp.data && hp.data.data); sig.hq = JSON.stringify(split().hq) } }
    S.orders = od.map(fromRow); snap.clear(); S.orders.forEach(o => snap.set(o.id, rsig(o)));
    S.sheets = sh.map(r => r.data); sheetIds.clear(); sh.forEach(r => sheetIds.add(r.id));
    S.enquiries = eq.map(r => ({ ...r.data, id: r.id, t: Date.parse(r.created_at) }));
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
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'outlet_private' }, p => {
        if (!p.new || !p.new.data || !p.new.outlet_id) return; const id = p.new.outlet_id;
        applyOutletPriv(id, p.new.data); const s = JSON.stringify(split().opriv[id]);
        if (s === sig.op[id]) return; sig.op[id] = s; refresh();
      });
      if (isHqMe()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'hq_private' }, p => {
        if (!p.new || !p.new.data) return; applyHq(p.new.data); const s = JSON.stringify(split().hq);
        if (s === sig.hq) return; sig.hq = s; refresh();
      });
      if (isHqMe()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, p => {
        if (!p.new || !p.new.id) return; const q = quoteRow(p.new), i = (S.quotes || []).findIndex(x => x.id === q.id);
        const was = i >= 0 ? S.quotes[i].status : '';
        if (i < 0) (S.quotes = S.quotes || []).push(q); else S.quotes[i] = q;
        if (was && was !== q.status && (q.status === 'accepted' || q.status === 'paid')) toast(`Quote ${q.ref} ${q.status === 'paid' ? 'paid' : 'accepted by ' + ((q.accepted && q.accepted.name) || 'the customer')}`, 'check');
        rerender();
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

  // ---------- sign in, password reset, invite acceptance
  const openDashboard = async () => {
    C.user = (await sb.auth.getUser()).data.user; await loadMe();
    if (C.pendingMe) return showMfa();
    if (!C.me) { await loadProfile(); authEvent(); card('signin', 'This is the Snavvo operator portal. Your account is a customer account. You can find your orders under My account on the website.'); wire(); return }
    await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push();
    subscribe(); updFoot(); C.hideLogin(); C.lockUI();
    if (!/^#?(staff)?$/.test(location.hash)) location.hash = 'staff'; else route();
    if (typeof vendorTermsGate === 'function') setTimeout(vendorTermsGate, 300);
  };
  wire = () => {
    const f = $('#mzlForm'); if (!f) return;
    const msg = t => { const m = $('#mzlMsg'); if (m) m.textContent = t };
    const btn = f.querySelector('.btn.p');
    const busy = (on, label) => { btn.disabled = on; if (label) btn.textContent = label };
    if ($('#mzlForgot')) $('#mzlForgot').onclick = () => { card('forgot'); wire() };
    if ($('#mzlBack')) $('#mzlBack').onclick = () => { card('signin'); wire() };
    f.onsubmit = async e => {
      e.preventDefault();
      if ($('#mzlPass2')) {                               // set password (invite or reset)
        const p1 = $('#mzlPass').value, p2 = $('#mzlPass2').value;
        if (p1.length < 8) return msg('Use at least 8 characters.');
        if (p1 !== p2) return msg('The two passwords do not match.');
        busy(true, 'Saving…');
        const { error } = await sb.auth.updateUser({ password: p1 });
        if (error) { busy(false, 'Save password'); return msg(error.message) }
        C.authFlow = null; msg('Password saved.');
        C.user = (await sb.auth.getUser()).data.user; await loadMe(); await loadProfile(); authEvent();
        if (!C.me) { C.hideLogin(); C.lockUI(); location.hash = 'account'; return }
        return openDashboard().catch(err => msg('Could not load your data: ' + err.message));
      }
      const email = $('#mzlEmail').value.trim();
      if (!$('#mzlPass')) {                               // forgot password
        busy(true, 'Sending…');
        await sb.auth.resetPasswordForEmail(email, await withCaptcha({ redirectTo: location.origin + '/admin' }));
        busy(false, 'Send reset link');
        return msg('If that email belongs to a staff account, a reset link is on its way. Check your inbox.');
      }
      busy(true, 'Signing in…');                            // sign in
      const { error } = await sb.auth.signInWithPassword({ email, password: $('#mzlPass').value, options: await withCaptcha() });
      if (error) { busy(false, 'Sign in'); return msg(/invalid/i.test(error.message) ? 'Wrong email or password.' : error.message) }
      openDashboard().catch(err => { busy(false, 'Sign in'); msg('Could not load your data: ' + err.message) });
    };
  };
  C.signOut = async () => { await sb.auth.signOut(); location.href = '/' };

  // ---------- customer accounts (website Login / My account)
  const authMsg = e => {
    const m = String((e && e.message) || e || '');
    if (/not confirmed/i.test(m)) return 'NOT_CONFIRMED';
    if (/invalid login/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered/i.test(m)) return 'An account with this email already exists. Sign in instead.';
    if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Use a password with at least 8 characters.';
    if (/signups not allowed|signup is disabled/i.test(m)) return 'New accounts are not open yet. Please try again later.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
    return m || 'Something went wrong. Please try again.';
  };
  C.customer = {
    // PDPA access: everything linked to this login, as a JSON file the customer downloads.
    async exportData() {
      const uid = C.user.id;
      const [pr, od, rc] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
        sb.from('orders').select('id,ref,status,created_at,data').eq('user_id', uid).order('created_at'),
        sb.from('reward_credits').select('*').eq('user_id', uid)]);
      const strip = d => { const x = { ...(d || {}) }; delete x.stripe; delete x.plan_fee; delete x.plan_fee_paid; x.items = (x.items || []).map(({ img, imgPath, ...r }) => r); return x };
      return { exported_at: new Date().toISOString(), from: 'Snavvo (Custominations Pte Ltd), snavvo.com',
        account: { id: uid, email: C.user.email || null, created_at: C.user.created_at, last_sign_in_at: C.user.last_sign_in_at },
        profile: pr.data || null, orders: (od.data || []).map(o => ({ ref: o.ref, status: o.status, placed_at: o.created_at, ...strip(o.data) })), reward_credits: rc.data || [] };
    },
    async deleteAccount(typed) {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ action: 'delete', confirm: typed }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not delete your account. Please try again.');
      return true;
    },
    async signUp(name, email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: await withCaptcha({ data: { full_name: name }, emailRedirectTo: location.origin + '/' }) });
      if (error) throw new Error(authMsg(error));
      if (data.session) { C.user = data.user; await loadMe(); await loadProfile(); authEvent(); return 'signed-in' }
      return 'check-email';
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password, options: await withCaptcha() });
      if (error) throw new Error(authMsg(error));
      C.user = data.user; await loadMe(); await loadProfile();
      if (C.me) { await loadStaff(); subscribe(); updFoot(); C.lockUI() }
      authEvent(); return true;
    },
    // Guest checkout: a Supabase anonymous session, so Shop shoppers can pay without making an account first.
    // Returns false when anonymous sign-ins are switched off in Supabase (the shopper is asked to sign in instead).
    async guest() { if (C.user) return true; try { const { data, error } = await sb.auth.signInAnonymously({ options: await withCaptcha() }); if (error || !data || !data.user) return false; C.user = data.user; await loadProfile(); authEvent(); return true } catch (e) { return false } },
    isGuest() { return !!(C.user && (C.user.is_anonymous || !C.user.email)) },
    // Turn a guest into a full account: Supabase emails a confirmation link; afterwards they sign in by email link or set a password.
    async linkEmail(email) { const { data, error } = await sb.auth.updateUser({ email }, { emailRedirectTo: location.origin + '/#account' }); if (error) throw new Error(authMsg(error)); return data },
    async magicLink(email) { const { error } = await sb.auth.signInWithOtp({ email, options: await withCaptcha({ shouldCreateUser: false, emailRedirectTo: location.origin + '/#account' }) }); if (error) throw new Error(authMsg(error)) },
    async resend(email) { const { error } = await sb.auth.resend({ type: 'signup', email, options: await withCaptcha({ emailRedirectTo: location.origin + '/' }) }); if (error) throw new Error(authMsg(error)) },
    async reset(email) { await sb.auth.resetPasswordForEmail(email, await withCaptcha({ redirectTo: location.origin + '/' })) },
    async save(fields) {
      const { error } = await sb.from('profiles').update({ full_name: fields.full_name, phone: fields.phone }).eq('id', C.user.id);
      if (error) throw new Error(authMsg(error)); await loadProfile(); authEvent();
    },
    async saveDelivery(f) {
      if (!C.user) return;
      const delivery = { name: f.name, phone: f.phone, address: f.address, unit: f.unit || '', ...(f.noUnit ? { noUnit: true } : {}), postal: f.postal };
      const { error } = await sb.from('profiles').update({ delivery }).eq('id', C.user.id);
      if (!error && C.profile) C.profile.delivery = delivery;
    },
    async orders() {
      if (!C.user) return [];
      const { data, error } = await sb.from('orders').select('id,ref,status,data,created_at').eq('user_id', C.user.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw error; return data;
    },
    async photo(path) { await getImg(path); return C.img[path] },
    async planInterest(plan) {
      const { error } = await sb.from('enquiries').insert({ data: { kind: 'plan', plan, email: C.user ? C.user.email : '', name: (C.profile && C.profile.full_name) || '', t: Date.now() } });
      if (error) throw error;
    },
  };

  // ---------- customers and plans (operator portal)
  C.renderCustomers = async () => {
    const p = $('#custPanel'); if (!p) return;
    p.hidden = !C.me; if (p.hidden) return;
    const { data, error } = await sb.from('profiles').select('id,email,full_name,role,tier,created_at').order('created_at', { ascending: false }).limit(500);
    if (error) { $('#custt').innerHTML = `<tr><td colspan="4">${esc(error.message)}</td></tr>`; return }
    const hq = C.me.role === 'hq';
    $('#custt').innerHTML = data.length ? data.map(u => `<tr><td><b>${esc(u.full_name || (u.email ? '—' : 'Guest'))}</b><div class="mut">${u.email ? esc(u.email) : 'Guest checkout, no account yet'}</div></td><td>${new Date(u.created_at).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${u.role === 'operator' ? 'Operator' : 'Customer'}</td>
      <td>${hq ? `<select data-tier="${esc(u.id)}" aria-label="Tier for ${esc(u.email||u.name||'customer')}">${['free', 'basic', 'pro'].map(t => `<option value="${t}"${u.tier === t ? ' selected' : ''}>${{ free: 'Free', basic: 'Basic', pro: 'Pro' }[t]}</option>`).join('')}</select>` : `<span class="tierb ${esc(u.tier)}">${esc(u.tier)}</span>`}</td></tr>`).join('') : '<tr><td colspan="4" class="mut">No customer accounts yet.</td></tr>';
    if (typeof labelStacks === 'function') labelStacks();
    $$('[data-tier]').forEach(sel => sel.onchange = async () => {
      const { error } = await sb.from('profiles').update({ tier: sel.value }).eq('id', sel.dataset.tier);
      toast(error ? error.message : 'Plan updated.', error ? 'x' : 'check');
    });
  };
  function updFoot() {
    const f = $('#sideFoot'); if (!f) return;
    if (!C.me) { f.textContent = 'Live. Sign in to see orders.'; return }
    const role = { hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[C.me.role] || C.me.role;
    f.innerHTML = `<span>${esc(C.user.email)} · ${role}</span><span id="syncMsg" hidden></span><button class="btn sm" id="soBtn" style="margin-top:8px">Sign out</button>`;
    $('#soBtn').onclick = C.signOut;
  }

  // ---------- team logins (HQ: everyone; outlet owners: their own helpers)
  C.renderTeam = async () => {
    const p = $('#teamPanel'); if (!p) return;
    const hq = !!(C.me && C.me.role === 'hq'), owner = !!(C.me && C.me.role === 'owner' && C.me.outlet_id);
    p.hidden = !(hq || owner); if (p.hidden) return;
    $('#tmTitle').textContent = hq ? 'Team logins' : 'Your helpers';
    $('#tmIntro').textContent = hq
      ? "Enter someone's email, outlet and role. They get an email invite to set a password, then sign in at /admin. HQ admins see every outlet. Outlet owners and staff see only their own outlet's orders and photos."
      : "Add the people who help at your events. They get an email invite, then sign in at /admin. Helpers can take, print and hand out orders at your booth. They can't change your prices, events or settings. Up to 25 helpers.";
    $('#tmOutletL').hidden = !hq; $('#tmRoleL').hidden = !hq;
    if (hq) $('#tmOutlet').innerHTML = S.outlets.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');
    else { $('#tmOutlet').innerHTML = `<option value="${esc(C.me.outlet_id)}"></option>`; $('#tmRole').value = 'staff' }
    const { data, error } = await sb.rpc('list_staff');
    if (error) { $('#teamt').innerHTML = `<tr><td colspan="4">${esc(error.message)}</td></tr>`; return }
    const oname = id => (S.outlets.find(o => o.id === id) || {}).name || (id ? id : 'All outlets');
    $('#teamt').innerHTML = data.map(s => `<tr><td>${esc(s.email)}</td><td>${esc(s.role === 'hq' ? 'All outlets' : oname(s.outlet_id))}</td><td>${esc({ hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[s.role])}</td>
      <td class="n">${s.user_id === C.user.id ? '<span class="mut">You</span>' : (hq || s.role === 'staff') ? `<button class="btn sm" data-rm="${esc(s.user_id)}" data-rme="${esc(s.email)}">Remove</button>` : ''}</td></tr>`).join('');
    if (typeof labelStacks === 'function') labelStacks();
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      if (!confirm(`Remove ${b.dataset.rme || 'this person'} from the team? They can no longer sign in to your dashboard.`)) return;
      const { error } = await sb.rpc('remove_staff', { p_user: b.dataset.rm });
      if (error) toast(/NOT_YOUR_HELPER|NOT_ALLOWED/.test(error.message) ? 'You can remove only your own helpers.' : error.message, 'x'); else toast('Removed from the team.', 'check');
      C.renderTeam() });
    $('#teamAdd').onsubmit = async e => {
      e.preventDefault();
      const email = $('#tmEmail').value.trim(), outlet = hq ? $('#tmOutlet').value : C.me.outlet_id, role = hq ? $('#tmRole').value : 'staff';
      const btn = e.target.querySelector('button'); btn.disabled = true;
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch('/api/invite', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ email, outlet, role }) });
        if (r.ok) { const j = await r.json(); toast(j.invited ? `Invite sent to ${email}.` : `${email} now has access.`, 'check') }
        else if (r.status === 501 || r.status === 404) {
          const { error } = await sb.rpc('add_staff', { p_email: email, p_outlet: outlet, p_role: role });
          if (error) throw new Error(error.message.includes('NO_SUCH_USER') ? (hq ? 'Email invites are not set up yet. Create this person in Supabase (Authentication → Users → Add user) first, then add them here.' : 'Email invites are not set up yet. Ask Snavvo HQ to add this helper.')
            : error.message.includes('ALREADY_ON_A_TEAM') ? "This person is already on another team, so they can't be added here. Use a different email."
            : error.message.includes('HELPER_LIMIT') ? 'You already have 25 helpers. Remove one first.' : error.message);
          toast(`${email} now has access.`, 'check');
        } else { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Could not add this person.') }
        e.target.reset(); C.renderTeam();
      } catch (err) { toast(err.message, 'x') } finally { btn.disabled = false }
    };
  };

  // ---------- event plan per business (public read, HQ write) and photo clean-up
  async function loadPlans() {
    try {
      let { data, error } = await sb.from('business_plans').select('outlet_id,tier,expires_at,source,plan_kind,updated_at');
      if (error) ({ data, error } = await sb.from('business_plans').select('outlet_id,tier'));
      if (!error && data) { S.plans = {}; S.planInfo = {}; data.forEach(r => { S.plans[r.outlet_id] = r.tier; S.planInfo[r.outlet_id] = r }) }
    } catch (e) { }
  }
  C.loadPlans = loadPlans;
  // HQ: shop funnel and site errors (first-party, see supabase/migrations/20261213000000_site_events.sql).
  // Staff: store the parcel photo for a shipped Shop order. Returns the storage path (dispatch/<outlet>/<order id>/<time>.jpg).
  C.uploadDispatch = async (o, blob) => {
    const path = `dispatch/${o.outlet}/${o.id}/${Date.now()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error('UPLOAD:' + error.message);
    return path;
  };
  C.photoUrl = async path => { try { await getImg(path); return C.img[path] || '' } catch (e) { return '' } };
  // Staff: email the customer their tracking details (api/ship-notify). Saves pending changes first.
  // Returns 'sent', 'off' (email not set up), 'no-email' or 'error'.
  C.shipNotify = async id => {
    try {
      await C.push(); for (let k = 0; k < 50 && pushing; k++) await new Promise(r => setTimeout(r, 100));
      const { data } = await sb.auth.getSession(); const tok = data && data.session && data.session.access_token;
      const r = await fetch('/api/ship-notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ orderId: id }) });
      if (r.status === 501) return 'off';
      const j = await r.json().catch(() => ({})); return r.ok ? (j.status || 'sent') : 'error';
    } catch (e) { return 'error' }
  };
  // Free plan keepsake fees owed by a business (supabase/migrations/20261214000000_addons_and_billing.sql).
  C.planFees = async oid => { const { data, error } = await sb.rpc('plan_fees', { p_outlet: oid }); if (error) throw error; return data };
  C.siteStats = async days => { const { data, error } = await sb.rpc('site_stats', { p_days: days }); if (error) throw error; return data };
  // TV pickup board: order numbers and status only (no names), readable without signing in.
  C.board = async ev => { const { data, error } = await sb.rpc('event_board', { p_event: ev }); if (error) throw error; return data || [] };
  async function bearer() { const { data: { session } } = await sb.auth.getSession(); return 'Bearer ' + (session && session.access_token) }
  // Stripe: returns the Checkout page URL. err.code 'NOT_CONFIGURED' when Stripe keys are not set yet.
  C.checkout = async body => {
    const r = await fetch('/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) { const err = new Error(r.status === 501 ? 'Card payments are not switched on yet.' : (j.error || 'Payment could not start.')); err.code = r.status === 501 ? 'NOT_CONFIGURED' : r.status; throw err }
    return j.url;
  };
  C.billingPortal = async outlet => {
    const r = await fetch('/api/billing-portal', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify({ outlet }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'Billing could not open.');
    return j.url;
  };
  C.setPlan = async (oid, tier) => {
    const { error } = await sb.from('business_plans').upsert({ outlet_id: oid, tier, updated_at: new Date().toISOString(), expires_at: null, source: 'hq', plan_kind: null });
    if (error) throw new Error(/permission|policy/i.test(error.message) ? 'Only HQ admins can change plans.' : error.message);
    S.plans = S.plans || {}; S.plans[oid] = tier; S.planInfo = S.planInfo || {}; S.planInfo[oid] = { outlet_id: oid, tier, expires_at: null, source: 'hq' };
  };
  C.runCleanup = async () => {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch('/api/cleanup', { method: 'POST', headers: { authorization: 'Bearer ' + (session && session.access_token) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The clean-up service is not set up yet.');
    if (j.purged) { const ids = new Set(j.ids || []); S.orders.forEach(o => { if (ids.has(o.id)) { o.purged = true; o.purgedAt = Date.now(); o.phone = ''; o.items.forEach(i => { i.img = null }) } }) }
    return j.purged || 0;
  };

  // HQ: delete photos by hand through the server, which checks every rule again (api/cleanup.js).
  // body: { ids } for picked-up event orders, or { shopDays } for old shipped Shop orders. typed must be the word DELETE.
  async function manualDelete(body, typed) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch('/api/cleanup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ ...body, confirm: typed }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The delete service is not set up yet.');
    const done = new Set(j.ids || []), now = Date.now();
    S.orders.forEach(o => { if (done.has(o.id)) { o.purged = true; o.purgedAt = o.purgedAt || now; o.phone = ''; o.items.forEach(i => { i.img = null; i.imgPath = null }) } });
    done.forEach(id => { const o = S.orders.find(x => x.id === id); if (o) snap.set(id, rsig(o)) }); // the server already saved these
    return { purged: done.size, failed: (j.failed || 0) + (j.skipped || 0) };
  }
  C.deletePhotos = (ids, typed) => manualDelete({ ids }, typed);
  C.deleteShopPhotos = (days, typed) => manualDelete({ shopDays: days }, typed);

  // ---------- start up (called once local data has loaded)
  C.boot = async () => {
    try {
      const [{ data: cfgRow }, { data: { session } }] = await Promise.all([
        sb.from('app_config').select('data').eq('id', 'main').maybeSingle(),
        sb.auth.getSession(),
      ]);
      C.user = session && session.user;
      if (authHash) {
        history.replaceState(null, '', location.pathname + (C.authFlow ? '#staff' : C.verified ? '#account' : location.search));
        if (authHash.error_description) { C.authFlow = null; C.authError = authHash.error_description.replace(/\+/g, ' ') }
        if (C.authFlow && !C.user) { C.authFlow = null; C.authError = 'This link has expired. Ask your HQ admin to send a new invite, or use “Forgot password?”.' }
      }
      if (C.user && !C.authFlow) { await loadMe(); await loadProfile() }
      await loadPlans();
      if (cfgRow && cfgRow.data) { applyPub(cfgRow.data); sig.pub = JSON.stringify(cfgRow.data) }
      else { const mine = new Set(MINE.get()), keep = S.orders.filter(o => mine.has(o.id)); C.cleanStart(); S.orders = keep }
      if (C.me) { await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push(); if (typeof vendorTermsGate === 'function') setTimeout(vendorTermsGate, 600) }
    } catch (e) { console.error('cloud boot', e); toast('Could not reach the server. Check your connection.', 'x') }
    subscribe(); updFoot(); C.lockUI();
    if (C.authError) { location.hash = 'staff'; setTimeout(() => { card('signin', C.authError); wire() }, 0) }
    if (C.verified && C.user) { history.replaceState(null, '', location.pathname + '#account'); setTimeout(() => toast('Email verified. Welcome to Snavvo!', 'check'), 300) }
    authEvent();
    setInterval(() => pollGuest().catch(() => {}), 4000); pollGuest().catch(() => {});
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && C.me) location.reload(); if (ev === 'SIGNED_OUT') { C.user = null; C.profile = null; authEvent() } });
  };
  return C;
})();
