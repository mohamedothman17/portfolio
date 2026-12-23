/* Botanica tracker (v8): light, first-party, privacy-friendly analytics for the salon site. No third-party requests, no cookies.
   Add to public pages with one line:  <script src="assets/track.js" defer></script>   (see README v8)

   CONSENT
   - Before the visitor accepts analytics (or when Do Not Track / Global Privacy Control is on) it keeps ONLY anonymous daily counters
     (page views per page per day). No session id, no referrer, no UTM, no device, no events.
   - After consent it records events with a random per-tab session id (sessionStorage, never a cookie) and no personal data
     (no names, emails, phone numbers, free text, IPs; referrer is host only).
   - Consent source: localStorage "botanica.consent" = {"analytics":true} (site banner) or BotanicaTrack.setConsent(true|false).

   DEMO STORAGE (localStorage "botanica.track.*")
     events    live events captured in this browser (capped at 1500)       anon   anonymous daily counters
     consent   {analytics, ts}                                              seed   meta of the 90 day SAMPLE history
     sessions  compact cache of the sample history (regenerated if missing)
   Live, the same events are sent with navigator.sendBeacon to the Supabase RPC track_event (supabase/analytics.sql).

   EVENTS IT LISTENS FOR (other scripts may dispatch these on window; all optional):
     botanica:popup     {action:'shown'|'closed'|'converted', id:'gloss-club'|'first-visit'|'voucher'|...}
     botanica:signup    {method:'google'|'email'|'phone'}
     botanica:booking   {step:'service'|'stylist'|'time'|'details'|'deposit'|'confirmed', value?:euro}   (steps 1-4 and confirmed are also auto-detected on book.html)
     botanica:checkout  {state:'start'|'abandon'|'done', step?}
     botanica:voucher   {amount?:euro}
     botanica:tryon     {}                      botanica:colour  {count?:n}              botanica:enrol  {course?:id}
     botanica:consent   {kind:'analytics'|'marketing', value:bool}   (emitted by BotanicaTrack.setConsent; pixels.js listens)
     botanica:intro     {progress:0..1 | 0..100, done?:bool}      (walk-in on the home page)
   Auto-collected: page view, referrer host, UTM source/medium/campaign, ref code, viewport/device class, scroll depth, visible time on page,
   clicks on Book / Prices / Academy links (a[href*=book.html|prices|academy] or [data-track="book|prices|academy"]), rage clicks,
   JS errors, Core Web Vitals (LCP, CLS, INP) via PerformanceObserver. */
(function(){
  'use strict';
  if (window.BotanicaTrack) return;
  const NS = 'botanica.track.', DAY = 864e5;
  const ls = {
    get(k, d){ try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v){ try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k){ try { localStorage.removeItem(NS + k); } catch (e) {} }
  };
  const pad = n => (n < 10 ? '0' : '') + n;
  const dstr = ms => { const x = new Date(ms); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
  const sod = ms => { const x = new Date(ms); x.setHours(0, 0, 0, 0); return x.getTime(); };

  /* ---------------- dimensions (shared with analytics.html) ---------------- */
  const DIM = {
    src: ['direct', 'google', 'instagram', 'tiktok', 'facebook', 'maps', 'email', 'referral'],
    srcLabel: ['Direct', 'Google search', 'Instagram', 'TikTok', 'Facebook', 'Google Maps', 'Email', 'Other sites'],
    dev: ['mobile', 'desktop', 'tablet'],
    county: ['Dublin', 'Wicklow', 'Kildare', 'Meath', 'Louth', 'Cork', 'Galway', 'Rest of Ireland', 'Outside Ireland'],
    pages: ['index.html', 'book.html', 'academy.html', 'tryon.html', 'vouchers.html', 'team.html', 'members.html', 'course.html', 'account.html'],
    pageLabel: ['Home', 'Book', 'Academy', 'Try a colour', 'Gift vouchers', 'Team', 'Gloss Club', 'Course', 'Account'],
    camp: ['', 'jan-balayage-reel', 'xmas-voucher-carousel', 'winter-gloss-post', 'academy-open-day', 'colour-ideas-reel'],
    offer: ['gloss-club', 'first-visit', 'voucher'],
    offerLabel: ['Gloss Club welcome', 'First-visit offer', 'Christmas voucher'],
    method: ['google', 'email', 'phone'],
    step: ['service', 'stylist', 'time', 'details', 'deposit', 'confirmed'],
    stepLabel: ['Service', 'Stylist', 'Time', 'Details', 'Deposit', 'Confirmed'],
    exit: ['Left the site', 'Prices on home', 'Stylist profiles', 'Try a colour', 'Academy', 'Back to home', 'Phone or WhatsApp'],
    err: ['TypeError: null is not an object (reading \'classList\')', 'ResizeObserver loop completed with undelivered notifications', 'Failed to load resource: assets/media/foam/f12.webp', 'NetworkError: slots request timed out', 'QuotaExceededError: localStorage is full', 'Script error. (cross-origin)'],
    errWhere: ['index.html', 'index.html', 'index.html', 'book.html', 'tryon.html', 'vouchers.html'],
    rage: ['book.html .bk-slot (time grid)', 'index.html intro "skip" button', 'book.html "Next" while disabled', 'vouchers.html amount chips', 'index.html menu button']
  };
  // session field order (compact arrays are stored in this order)
  const F = ['t', 'vid', 'nw', 'src', 'camp', 'dev', 'cty', 'entry', 'pages', 'pv', 'dur', 'scroll', 'intro', 'cta', 'pop', 'popOut', 'signup', 'fun', 'exit', 'rev', 'vou', 'tryon', 'colour', 'enrol', 'lcp', 'cls', 'inp', 'err', 'rage', 'live'];
  const dec = a => { const o = {}; for (let i = 0; i < F.length; i++) o[F[i]] = a[i]; o.d = dstr(o.t * 1000); return o; };

  /* ---------------- consent ---------------- */
  const dnt = () => navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
  function consent(){
    if (dnt()) return false;
    try { const c = JSON.parse(localStorage.getItem('botanica.consent') || 'null'); if (c && typeof c.analytics === 'boolean') return c.analytics; } catch (e) {}
    const m = ls.get('consent', null); return !!(m && m.analytics);
  }
  function setConsent(yes, kind){            // setConsent(true) = analytics; setConsent(true, 'marketing') = ad pixels (pixels.js)
    kind = kind || 'analytics';
    if (kind === 'analytics') ls.set('consent', { analytics: !!yes, ts: Date.now() });
    try { const c = JSON.parse(localStorage.getItem('botanica.consent') || '{}') || {}; c[kind] = !!yes; c.ts = Date.now(); localStorage.setItem('botanica.consent', JSON.stringify(c)); } catch (e) {}
    try { dispatchEvent(new CustomEvent('botanica:consent', { detail: { kind, value: !!yes } })); } catch (e) {}
    if (kind !== 'analytics') return !!yes;
    if (!yes) try { sessionStorage.removeItem(NS + 'sid'); } catch (e) {}
    return consent();
  }

  /* ---------------- live capture ---------------- */
  const page = () => { const p = location.pathname.split('/').pop() || 'index.html'; return DIM.pages.includes(p) ? p : p; };
  let sid = null;
  function getSid(){
    if (!consent()) return null;
    if (sid) return sid;
    try { sid = sessionStorage.getItem(NS + 'sid'); if (!sid){ sid = 's' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); sessionStorage.setItem(NS + 'sid', sid); } } catch (e) { sid = 's' + Math.random().toString(36).slice(2, 10); }
    return sid;
  }
  function vidOf(){ // random id in localStorage (first party, consented only); reset by clearing site data
    let v = ls.get('vid', null); if (!v){ v = 'v' + Math.random().toString(36).slice(2, 10); ls.set('vid', v); } return v;
  }
  function beacon(ev){
    const url = (window.BOTANICA_TRACK_URL || '');
    if (!url || !navigator.sendBeacon) return;
    try { navigator.sendBeacon(url, JSON.stringify(ev)); } catch (e) {}
  }
  function event(name, data){
    const s = getSid(); if (!s) return false;           // no consent: nothing but anonymous counters is kept
    const ev = { t: Date.now(), s, n: String(name).slice(0, 32), p: page() };
    if (data && typeof data === 'object'){ const d = {}; Object.keys(data).slice(0, 8).forEach(k => { const v = data[k]; if (typeof v === 'number' || typeof v === 'boolean') d[k] = v; else if (typeof v === 'string') d[k] = v.slice(0, 80); }); ev.d = d; }
    const list = ls.get('events', []); list.push(ev); if (list.length > 1500) list.splice(0, list.length - 1500);
    ls.set('events', list); beacon(ev); return true;
  }
  function countAnon(){
    const a = ls.get('anon', {}); const d = dstr(Date.now()); const row = a[d] || (a[d] = { v: 0, p: {} });
    row.v++; row.p[page()] = (row.p[page()] || 0) + 1;
    const keys = Object.keys(a).sort(); while (keys.length > 120) delete a[keys.shift()];
    ls.set('anon', a);
  }
  const sourceOf = (host, q) => {
    const u = (q.get('utm_source') || '').toLowerCase(), m = (q.get('utm_medium') || '').toLowerCase();
    const map = { instagram: 'instagram', ig: 'instagram', tiktok: 'tiktok', facebook: 'facebook', fb: 'facebook', google: 'google', email: 'email', newsletter: 'email', maps: 'maps', gbp: 'maps' };
    if (map[u]) return map[u]; if (m === 'email') return 'email';
    if (!host) return 'direct';
    if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
    if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
    if (/(^|\.)(facebook\.com|fb\.me|fb\.com)$/.test(host)) return 'facebook';
    if (/^maps\./.test(host)) return 'maps';
    if (/(^|\.)google\.[a-z.]+$/.test(host) || /(bing|duckduckgo|yahoo|ecosia)\./.test(host)) return 'google';
    return 'referral';
  };
  const deviceOf = w => (w < 700 ? 'mobile' : w < 1100 ? 'tablet' : 'desktop');

  function collect(){
    if (document.body && document.body.classList.contains('dash')) return;       // owner area is never counted
    const q = new URLSearchParams(location.search);
    countAnon();
    const full = consent();
    let host = ''; try { host = document.referrer ? new URL(document.referrer).hostname : ''; if (host === location.hostname) host = ''; } catch (e) {}
    const st = { scroll: 0, intro: -1, vis: 0, since: document.visibilityState === 'visible' ? performance.now() : 0, left: false, lcp: 0, cls: 0, inp: 0, fun: -1, done: false, clicks: [] };
    if (full){
      const first = !sessionStorage.getItem(NS + 'seen'); try { sessionStorage.setItem(NS + 'seen', '1'); } catch (e) {}
      event('pageview', { src: first ? sourceOf(host, q) : 'internal', ref: first ? host.slice(0, 60) : '', camp: (q.get('utm_campaign') || '').slice(0, 40), med: (q.get('utm_medium') || '').slice(0, 20), code: (q.get('ref') || '').slice(0, 12), w: innerWidth, dev: deviceOf(innerWidth), nw: vidOf() ? 1 : 0, first: first });
    }
    const emit = (n, d) => consent() && event(n, d);

    // scroll depth
    const sc = () => { const h = Math.max(document.documentElement.scrollHeight, 1); st.scroll = Math.max(st.scroll, Math.min(100, Math.round((scrollY + innerHeight) / h * 100))); };
    addEventListener('scroll', sc, { passive: true }); sc();

    // clicks: CTAs and rage clicks
    document.addEventListener('click', e => {
      const t = e.target.closest && e.target.closest('a,button,[data-track]'); const now = Date.now();
      if (t){
        const tag = (t.getAttribute('data-track') || '').toLowerCase(); const h = (t.getAttribute('href') || '').toLowerCase();
        const cta = tag === 'book' || /book\.html/.test(h) ? 'book' : tag === 'prices' || /prices|#menu/.test(h) ? 'prices' : tag === 'academy' || /academy\.html|#academy/.test(h) ? 'academy' : '';
        if (cta) emit('cta', { cta });
      }
      st.clicks = st.clicks.filter(c => now - c.t < 1000); st.clicks.push({ t: now, x: e.clientX, y: e.clientY });
      const near = st.clicks.filter(c => Math.abs(c.x - e.clientX) < 40 && Math.abs(c.y - e.clientY) < 40);
      if (near.length >= 3 && now - (st.rage || 0) > 3000){ st.rage = now; const el = e.target; emit('rage', { sel: (el.tagName || '').toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') }); }
    }, true);

    // JS errors (message and file:line only, no stack, no values)
    const seen = new Set();
    const err = (m, f, l) => { const k = m + f + l; if (seen.has(k) || seen.size > 8) return; seen.add(k); emit('error', { m: String(m || 'error').replace(/https?:\/\/\S+/g, '[url]').slice(0, 120), f: String(f || '').split('?')[0].split('/').pop() + (l ? ':' + l : '') }); };
    addEventListener('error', e => { if (e.target && e.target !== window && e.target.src) err('Failed to load resource', e.target.src, 0); else err(e.message, e.filename, e.lineno); }, true);
    addEventListener('unhandledrejection', e => err('Unhandled promise rejection: ' + ((e.reason && e.reason.message) || e.reason || ''), '', 0));

    // Core Web Vitals
    if (full && 'PerformanceObserver' in window){
      const po = (type, cb, opt) => { try { const o = new PerformanceObserver(l => cb(l.getEntries())); o.observe(Object.assign({ type, buffered: true }, opt || {})); } catch (e) {} };
      po('largest-contentful-paint', es => { const l = es[es.length - 1]; if (l) st.lcp = Math.round(l.startTime); });
      let win = 0, winStart = 0, last = 0;
      po('layout-shift', es => es.forEach(x => { if (x.hadRecentInput) return; if (win && x.startTime - last < 1000 && x.startTime - winStart < 5000) win += x.value; else { win = x.value; winStart = x.startTime; } last = x.startTime; st.cls = Math.max(st.cls, win); }));
      const inter = {}; po('event', es => es.forEach(x => { if (x.interactionId) inter[x.interactionId] = Math.max(inter[x.interactionId] || 0, x.duration); st.inp = Math.round(Math.max.apply(null, Object.values(inter).concat([0]))); }), { durationThreshold: 40 });
    }

    // booking funnel auto-detect on book.html (the 5-step flow; deposit/confirmed can also arrive as botanica:booking)
    const FUN = DIM.step;
    const stepTo = i => { if (i > st.fun){ st.fun = i; emit('step', { step: FUN[i], i }); if (i >= 5) st.done = true; } };
    if (/book\.html$/.test(location.pathname)){
      const read = () => { const c = document.querySelector('.bk-steps li.cur'); if (!c) return; const i = [...c.parentNode.children].indexOf(c), j = i >= 4 ? 5 : i; if (j > st.fun) dispatchEvent(new CustomEvent('botanica:booking', { detail: { step: FUN[j], auto: true } })); };
      new MutationObserver(read).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); read();
    }
    // custom events
    const on = (n, fn) => addEventListener('botanica:' + n, e => { try { fn(e.detail || {}); } catch (x) {} });
    on('popup', d => emit('popup', { action: String(d.action || ''), id: String(d.id || '') }));
    on('signup', d => emit('signup', { method: String(d.method || 'email') }));
    on('booking', d => { const i = FUN.indexOf(d.step); if (i >= 0) stepTo(i); if (d.step === 'confirmed' && d.value != null) emit('revenue', { v: +d.value || 0 }); });
    on('checkout', d => { if (d.state === 'abandon') emit('abandon', { step: d.step || '' }); });
    on('voucher', d => emit('voucher', { v: +d.amount || 0 }));
    on('tryon', () => emit('tryon')); on('colour', d => emit('colour', { n: +d.count || 1 })); on('enrol', d => emit('enrol', { course: String(d.course || '') }));
    on('intro', d => { let p = +d.progress; if (isFinite(p)){ if (p <= 1) p *= 100; st.intro = Math.max(st.intro, Math.round(p)); } if (d.done) st.intro = 100; });

    // leave: time on page, scroll, intro, vitals, abandonment (sent once)
    const visTick = () => { if (st.since){ st.vis += performance.now() - st.since; st.since = 0; } };
    const leave = () => {
      if (st.left) return; visTick(); sc(); st.left = true;
      emit('leave', { dur: Math.round(st.vis / 1000), scroll: st.scroll, intro: st.intro, lcp: st.lcp, cls: Math.round(st.cls * 1000), inp: st.inp });
      if (st.fun >= 0 && !st.done) emit('abandon', { step: FUN[st.fun] });
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { visTick(); leave(); } else { st.left = false; st.since = performance.now(); } });
    addEventListener('pagehide', leave);
  }

  /* ---------------- live events -> sessions (same shape as the sample history) ---------------- */
  function liveSessions(){
    const by = {}; ls.get('events', []).forEach(e => (by[e.s] = by[e.s] || []).push(e));
    return Object.keys(by).map(k => {
      const L = by[k].sort((a, b) => a.t - b.t); const o = F.map(() => 0);
      const set = (f, v) => { o[F.indexOf(f)] = v; };
      set('t', Math.floor(L[0].t / 1000)); set('vid', 0); set('nw', 1); set('src', 0); set('camp', 0); set('dev', 1); set('cty', -1); set('entry', DIM.pages.indexOf(L[0].p)); set('intro', -1); set('pop', -1); set('signup', -1); set('fun', 0); set('exit', -1); set('err', -1); set('rage', -1); set('live', 1);
      set('lcp', 0); set('cls', 0); set('inp', 0);
      let mask = 0, pv = 0, dur = 0, rev = 0, cta = 0;
      L.forEach(e => {
        const d = e.d || {}; const pi = DIM.pages.indexOf(e.p); if (pi >= 0) mask |= 1 << pi;
        if (e.n === 'pageview'){ pv++; if (d.first){ set('src', Math.max(0, DIM.src.indexOf(d.src))); set('camp', Math.max(0, DIM.camp.indexOf(d.camp))); set('dev', Math.max(0, DIM.dev.indexOf(d.dev))); } }
        else if (e.n === 'leave'){ dur += d.dur || 0; if (pi === 0){ set('scroll', Math.max(o[F.indexOf('scroll')], d.scroll || 0)); if (d.intro >= 0) set('intro', Math.max(o[F.indexOf('intro')], d.intro)); } if (d.lcp) set('lcp', d.lcp); if (d.cls != null && d.cls >= 0) set('cls', d.cls); if (d.inp) set('inp', d.inp); }
        else if (e.n === 'cta') cta |= d.cta === 'book' ? 1 : d.cta === 'prices' ? 2 : 4;
        else if (e.n === 'popup'){ const oi = DIM.offer.indexOf(d.id); if (oi >= 0){ set('pop', oi); const cur = o[F.indexOf('popOut')]; set('popOut', Math.max(cur, d.action === 'converted' ? 2 : d.action === 'closed' ? 1 : 0)); } }
        else if (e.n === 'signup') set('signup', Math.max(0, DIM.method.indexOf(d.method)));
        else if (e.n === 'step') set('fun', Math.max(o[F.indexOf('fun')], (d.i || 0) + 1));
        else if (e.n === 'abandon') set('exit', 0);
        else if (e.n === 'revenue') rev += d.v || 0;
        else if (e.n === 'voucher'){ set('vou', 1); rev += d.v || 0; }
        else if (e.n === 'tryon') set('tryon', 1); else if (e.n === 'colour') set('colour', 1); else if (e.n === 'enrol') set('enrol', 1);
        else if (e.n === 'error') set('err', Math.min(DIM.err.length - 1, 0)), set('errMsg', d.m);
        else if (e.n === 'rage') set('rage', 0);
      });
      set('pages', mask); set('pv', pv || 1); set('dur', dur); set('cta', cta); set('rev', rev);
      const x = dec(o); x.live = 1; x.errs = L.filter(e => e.n === 'error').map(e => e.d || {}); x.rages = L.filter(e => e.n === 'rage').map(e => e.d || {}); return x;
    });
  }

  /* ---------------- 90 day SAMPLE history (deterministic, labelled sample) ---------------- */
  function rng(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function pick(r, w){ let s = 0; for (let i = 0; i < w.length; i++) s += w[i]; let x = r() * s; for (let i = 0; i < w.length; i++){ x -= w[i]; if (x < 0) return i; } return w.length - 1; }
  function gauss(r){ return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }
  const HOUR_W = [1, .5, .3, .2, .2, .4, 1, 2, 3.2, 4, 4.6, 5, 5.8, 6.2, 5.4, 4.6, 4.4, 4.8, 5.6, 6.6, 7.2, 6.4, 4, 2];
  function generate(){
    const r = rng(20261220), now = Date.now(), t0 = sod(now), rows = [], seenV = [];
    let vcount = 0;
    const DOW = [.46, .56, .9, 1, 1.1, 1.17, 1.22];
    for (let i = 89; i >= 0; i--){
      const day = t0 - i * DAY, x = new Date(day), dow = x.getDay(), dom = x.getDate(), dec = x.getMonth() === 11;
      let k = DOW[dow] * (1 + (89 - i) * .0042) * (dec ? 1 + .4 * Math.min(dom, 24) / 24 : 1);
      let boost = null;
      if (i === 58){ k *= 2.2; boost = 3; } else if (i === 57){ k *= 1.5; boost = 3; }      // tiktok clip
      if (i === 33){ k *= 1.8; boost = 2; } else if (i === 32){ k *= 1.3; boost = 2; }      // instagram reel
      if (i === 12){ k *= 1.7; boost = 2; }                                                // christmas carousel
      let n = Math.round(46 * k * (.86 + r() * .28));
      const hoursNow = (now - t0) / 3.6e6; if (i === 0) n = Math.round(n * Math.min(1, hoursNow / 24) * 1.15);
      for (let j = 0; j < n; j++){
        let hr = pick(r, HOUR_W); if (i === 0) hr = Math.min(hr, Math.floor(hoursNow)); const t = Math.floor((day + hr * 3.6e6 + r() * 3.6e6) / 1000);
        if (i === 0 && t * 1000 > now) continue;
        const sw = [17, 27, 22, 7, 6, 8, 5, 3]; if (boost){ sw[boost] *= 5; }
        if (dec) sw[6] *= 1.6;
        const src = pick(r, sw);
        const devW = [[55, 40, 5], [66, 28, 6], [90, 6, 4], [92, 5, 3], [86, 10, 4], [88, 6, 6], [78, 18, 4], [60, 34, 6]][src];
        const dev = pick(r, devW);
        const cty = pick(r, src === 3 ? [38, 6, 7, 5, 3, 12, 8, 14, 7] : [57, 8, 7, 5, 3, 7, 4, 7, 2]);
        // visitor identity: returning visitors come back a few times
        let vid, nw = 1; if (seenV.length && r() < .27){ vid = seenV[Math.max(0, seenV.length - 1 - Math.floor(Math.pow(r(), 2) * Math.min(seenV.length, 900)))]; nw = 0; } else { vid = ++vcount; seenV.push(vid); }
        const camp = [1, 2, 3, 4, 5].includes(0) ? 0 : (src === 2 ? pick(r, [3, 4, 2, 1, 1, 3]) % 6 : src === 3 ? 1 : src === 4 ? pick(r, [5, 0, 0, 3, 0, 0]) : src === 6 ? (r() < .5 ? 2 : 4) : 0);
        const campFix = src === 2 || src === 3 || src === 4 || src === 6 ? (camp === 0 ? 3 : camp) : 0;
        const intent = [.2, .24, .27, .21, .22, .36, .33, .1][src] + (nw ? 0 : .1) + (dec ? 0 : 0);
        const ent = pick(r, src === 5 ? [14, 55, 1, 2, 1, 9, 1, 0, 0] : src === 6 ? [22, 22, 5, 3, 30, 3, 6, 0, 0] : src === 2 || src === 3 ? [58, 14, 6, 6, 4, 5, 3, 0, 0] : [60, 18, 5, 4, 3, 6, 2, 0, 1]);
        let mask = 1 << ent; if (r() < .62 && ent !== 0) mask |= 1; const toBook = r() < intent; if (toBook) mask |= 2;
        [[2, .05], [3, .06], [4, dec ? .13 : .04], [5, .1], [6, .04], [8, nw ? .02 : .09]].forEach(([b, p]) => { if (r() < p) mask |= 1 << b; });
        if (r() < .03 && (mask & 4)) mask |= 128;
        let pv = 0; for (let b = 0; b < 9; b++) if (mask >> b & 1) pv++; pv += r() < .35 ? 1 + Math.floor(r() * 2) : 0;
        // funnel
        let fun = 0, exit = -1;
        if (mask & 2){ fun = 1; const pc = [.71, .79, .74, .8, .88]; for (let s = 0; s < 5; s++){ const p = pc[s] * (dev === 0 && s === 3 ? .93 : 1) * (src === 5 ? 1.04 : 1) * (!nw ? 1.06 : 1); if (r() < Math.min(.97, p)) fun++; else break; }
          if (fun < 6) exit = pick(r, [[0, 0, 0, 0, 0, 0, 0], [46, 12, 10, 8, 6, 12, 6], [44, 8, 18, 6, 6, 12, 6], [52, 22, 4, 6, 3, 8, 5], [40, 16, 3, 3, 2, 6, 30], [58, 4, 2, 2, 2, 12, 20]][fun]); }
        // scroll, intro (home sessions)
        const home = !!(mask & 1);
        const scroll = home ? Math.min(100, Math.round(-Math.log(1 - r()) * 70)) : 0;
        let intro = -1; if (home && ent === 0 && r() < (dev === 0 ? .58 : .66)){ intro = r() < .43 ? 100 : Math.floor(97 * Math.pow(r(), 1.3)); }
        let cta = 0; if (home){ if (r() < .24 + (scroll > 70 ? .12 : 0)) cta |= 1; if (r() < .12) cta |= 2; if (r() < .045) cta |= 4; } if (fun && ent !== 1) cta |= 1;
        // popup
        let pop = -1, popOut = 0; if (home && nw && r() < (dev === 0 ? .17 : .21)){ pop = pick(r, dec ? [.4, .3, .5] : [.5, .4, 0]); popOut = pick(r, [31, 61, 8]); if (pop === 2) popOut = pick(r, [30, 58, 12]); }
        // signups
        let signup = -1; if (popOut === 2 || (fun === 6 && r() < .22) || r() < .006) signup = pick(r, [44, 39, 17]);
        // revenue
        let rev = 0, vou = 0; if (fun === 6) rev += [45, 65, 85, 120, 160, 210, 280][pick(r, [14, 18, 22, 20, 14, 8, 4])];
        if ((mask & 16) && r() < (dec ? .12 : .045)){ vou = 1; rev += [30, 50, 75, 100, 150][pick(r, [20, 30, 24, 18, 8])]; if (pop === 2 && r() < .3) popOut = 2; }
        const tryon = (mask & 8) && r() < .5 ? 1 : 0, colour = fun >= 4 && r() < .14 ? 1 : 0, enrol = (mask & 4) && r() < .1 ? 1 : 0;
        if (enrol) { mask |= 4; }
        const dur = Math.max(4, Math.round(Math.exp(Math.log(62) + .8 * gauss(r)) * (1 + fun * .22) * (pv > 3 ? 1.2 : 1)));
        const lcp = Math.max(500, Math.round(Math.exp(Math.log(dev === 0 ? 2350 : 1550) + .42 * gauss(r)))), cls = Math.min(600, Math.round(Math.exp(Math.log(dev === 0 ? 48 : 22) + .95 * gauss(r)))), inp = Math.max(40, Math.round(Math.exp(Math.log(dev === 0 ? 175 : 110) + .5 * gauss(r))));
        const err = r() < .022 ? pick(r, [30, 16, 12, 22, 6, 14]) : -1, rage = r() < .013 ? pick(r, [34, 10, 22, 16, 8]) : -1;
        rows.push([t, vid, nw, src, campFix, dev, cty, ent, mask, pv, dur, scroll, intro, cta, pop, popOut, signup, fun, exit, rev, vou, tryon, colour, enrol, lcp, cls, inp, err, rage, 0]);
      }
    }
    return rows;
  }
  let cache = null;
  function sample(){
    if (cache) return cache;
    const meta = ls.get('seed', null), key = 'v8-' + dstr(Date.now());
    let rows = null;
    if (meta && meta.key === key) rows = ls.get('sessions', null);
    if (!rows){ rows = generate(); ls.set('seed', { key, generated: Date.now(), days: 90, sample: true, n: rows.length }); if (!ls.set('sessions', rows)) ls.del('sessions'); }
    cache = rows.map(dec); return cache;
  }
  function seed(force){ if (force){ ls.del('seed'); ls.del('sessions'); cache = null; } return sample().length; }

  /* ---------------- public API ---------------- */
  window.BotanicaTrack = {
    version: 8, DIM, FIELDS: F, consent, setConsent, event, page,
    sessions(opt){ const o = Object.assign({ live: true, sample: true }, opt); return (o.sample ? sample() : []).concat(o.live ? liveSessions() : []); },
    liveEvents: () => ls.get('events', []), liveSessions, anon: () => ls.get('anon', {}),
    clearLive(){ ls.del('events'); ls.del('anon'); ls.del('vid'); },
    seed, sampleCount: () => sample().length,
    attribution(){ try { return JSON.parse(localStorage.getItem('botanica.inbox.attrib') || '[]') || []; } catch (e) { return []; } },
    posts(){ try { return JSON.parse(localStorage.getItem('botanica.inbox.posts') || '[]') || []; } catch (e) { return []; } }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', collect, { once: true }); else collect();
})();
