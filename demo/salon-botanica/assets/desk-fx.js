/* Botanica desk polish (v10), additive, no library. Loaded by desk-icons.js on every owner page.
   1. Transitions: View Transitions API for dashboard views (hash routes) and owner pages (cross-document, CSS in desk.css),
      a shared-element expand from an "Arriving next" card into its booking; plain fade-up fallback; nothing with reduced motion.
   2. Sharper charts: gradient bars that grow, lines that draw, gradient areas, styled tooltips. Works on the SVG the finance
      and analytics modules already draw (their data code is untouched), and adds a daily area chart + radial ring to "This month".
   3. "Today at the salon" widget on the Overview: Swords weather (Open-Meteo, free, no key; cached 30 min; offline fallback),
      bookings today, the busiest stylist and the next free 30-minute slot.
   Everything is skipped quietly when its target is not on the page. */
(function(){
  'use strict';
  if (window.DeskFX) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VT = typeof document.startViewTransition === 'function' && !RM;
  const page = document.body.dataset.page || (location.pathname.split('/').pop() || '').replace('.html', '');
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view');
  const K = () => window.DESK || {};
  const RL = () => window.BotanicaRoles;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const waitUntil = async (fn, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms){ if (fn()) return true; await sleep(30); } return !!fn(); };
  let gid = 0;

  /* ---------- 1. transitions ---------- */
  document.documentElement.classList.add(VT ? 'fx-vt' : 'fx-novt');
  let routing = false;
  // dashboard: views are hash routes, re-rendered into #view
  if (view){
    document.addEventListener('click', e => {
      if (!VT || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || a.hasAttribute('data-native')) return;
      const h = a.getAttribute('href'); if (h.length < 2 || h === location.hash || (!location.hash && h === '#overview')) return;
      if (!a.closest(page === 'dashboard' ? '.dash-side, .dash-mob, .desk-area, .desk-tabs, #viewTools, #view' : '.dash-side, .dash-mob, .desk-area, #viewTools')) return;
      if (document.getElementById(h.slice(1))) return; // an in-page anchor, not a view
      e.preventDefault();
      const done = new Promise(res => { const mo = new MutationObserver(() => { mo.disconnect(); res(); }); mo.observe(view, { childList: true }); setTimeout(() => { mo.disconnect(); res(); }, 600); });
      document.documentElement.classList.add('fx-route');
      try { const t = document.startViewTransition(() => { location.hash = h; return done; }); t.finished.finally(() => document.documentElement.classList.remove('fx-route')); }
      catch (err) { location.hash = h; document.documentElement.classList.remove('fx-route'); }
    }, false);
    // fallback: a short fade-up when the view changes after a route change
    addEventListener('hashchange', () => { routing = true; });
    if (!VT && !RM) new MutationObserver(() => { if (!routing) return; routing = false; view.classList.remove('fx-in'); void view.offsetWidth; view.classList.add('fx-in'); }).observe(view, { childList: true });
  }
  // shared element: an "Arriving next" card grows into its booking
  document.addEventListener('click', e => {
    if (!VT) return;
    const card = e.target.closest && e.target.closest('.ov-pc[data-act="edit-booking"]'); if (!card || card.__fxPass) return;
    const modal = $('#modal'); if (!modal || modal.open) return;
    e.stopPropagation(); e.preventDefault();
    card.style.viewTransitionName = 'sb-card';
    try {
      const t = document.startViewTransition(async () => {
        card.style.viewTransitionName = '';
        card.__fxPass = true; card.click(); card.__fxPass = false;
        await waitUntil(() => modal.open, 700);
        if (modal.open) modal.style.viewTransitionName = 'sb-card';
      });
      t.finished.finally(() => { modal.style.viewTransitionName = ''; card.style.viewTransitionName = ''; });
    } catch (err) { card.style.viewTransitionName = ''; card.__fxPass = true; card.click(); card.__fxPass = false; }
  }, true);

  /* ---------- 2. charts ---------- */
  const seen = new Set(); // animate a chart the first time only (live re-renders keep still)
  const once = k => { if (seen.has(k)) return false; seen.add(k); return !RM; };
  function defs(svg){ let d = svg.querySelector(':scope > defs'); if (!d){ d = document.createElementNS('http://www.w3.org/2000/svg', 'defs'); svg.insertBefore(d, svg.firstChild); } return d; }
  function grad(svg, color, a0, a1){
    const id = 'fxg' + (++gid);
    defs(svg).insertAdjacentHTML('beforeend', `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="${a0}"/><stop offset="1" stop-color="${color}" stop-opacity="${a1}"/></linearGradient>`);
    return `url(#${id})`;
  }
  const tipEl = () => { let t = $('.fx-tip'); if (!t){ t = document.createElement('div'); t.className = 'fx-tip'; t.setAttribute('role', 'tooltip'); t.hidden = true; document.body.appendChild(t); } return t; };
  function showTip(html, x, y){ const t = tipEl(); t.innerHTML = html; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; t.style.top = Math.max(8, y - h - 12) + 'px'; }
  const hideTip = () => { const t = $('.fx-tip'); if (t) t.hidden = true; };
  // finance: svg.chart (bars + lines), drawn by mod-finance.js barChart()
  function fxFinance(svg){
    const key = 'fin:' + (svg.getAttribute('aria-label') || '').slice(0, 60), anim = once(key);
    const cache = {}, ax = svg.querySelector('line.ax'), zeroY = ax ? +ax.getAttribute('y1') : Infinity;
    $$('rect[fill]', svg).forEach((r, i) => {
      const c = r.getAttribute('fill'); if (!c || c === 'transparent' || c.startsWith('url')) return;
      r.setAttribute('fill', cache[c] || (cache[c] = grad(svg, c, 1, .62)));
      r.setAttribute('rx', '3'); r.classList.add('fx-bar'); r.style.transformOrigin = +r.getAttribute('y') >= zeroY - 0.5 ? '50% 0' : '50% 100%';
      if (anim){ r.style.animationDelay = Math.min(i * 18, 500) + 'ms'; r.classList.add('fx-grow'); }
      const t = r.querySelector('title'); if (t){ r.dataset.fxTip = t.textContent; t.remove(); }
    });
    $$('polyline', svg).forEach(p => { p.classList.add('fx-line'); if (anim){ p.setAttribute('pathLength', '1'); p.classList.add('fx-draw'); } });
    $$('circle', svg).forEach(c => { const t = c.querySelector('title'); if (t){ c.dataset.fxTip = t.textContent; t.remove(); } });
  }
  // analytics: svg.an-line (drawn by mod-analytics.js lineChart(), which keeps its own hover tooltip)
  function fxAnalytics(svg){
    const anim = once('an:' + (svg.dataset.chart || ''));
    $$('polygon', svg).forEach(p => { const c = p.getAttribute('fill'); if (c && !c.startsWith('url')){ p.setAttribute('fill', grad(svg, c, .42, 0)); p.setAttribute('opacity', '1'); if (anim) p.classList.add('fx-fade'); } });
    $$('polyline', svg).forEach(p => { p.classList.add('fx-line'); if (anim && !p.getAttribute('stroke-dasharray')){ p.setAttribute('pathLength', '1'); p.classList.add('fx-draw'); } });
  }
  function fxSpark(svg){
    if (svg.querySelector('polygon')) return;
    const pl = svg.querySelector('polyline'); if (!pl) return;
    const pts = pl.getAttribute('points'), vb = (svg.getAttribute('viewBox') || '0 0 90 24').split(/\s+/).map(Number), c = pl.getAttribute('stroke') || '#D2A65A';
    const xs = pts.trim().split(/\s+/).map(p => p.split(',')[0]);
    pl.insertAdjacentHTML('beforebegin', `<polygon points="${xs[0]},${vb[3]} ${pts} ${xs[xs.length - 1]},${vb[3]}" fill="${grad(svg, c, .35, 0)}"/>`);
  }
  function charts(root){
    $$('svg.chart:not([data-fx])', root).forEach(s => { s.dataset.fx = 1; try { fxFinance(s); } catch (e) {} });
    $$('svg.an-line:not([data-fx])', root).forEach(s => { s.dataset.fx = 1; try { fxAnalytics(s); } catch (e) {} });
    $$('.an-kpi svg:not([data-fx]), .an-card td svg:not([data-fx])', root).forEach(s => { s.dataset.fx = 1; try { fxSpark(s); } catch (e) {} });
    $$('.an-row .tr i:not([data-fx])', root).forEach((i, k) => { i.dataset.fx = 1; if (once('row:' + (i.closest('[data-f]') || {}).dataset?.f)) { i.classList.add('fx-wipe'); i.style.animationDelay = Math.min(k * 30, 400) + 'ms'; } });
  }
  document.addEventListener('mouseover', e => {
    const t = e.target.closest && e.target.closest('[data-fx-tip]'); if (!t) return;
    const r = t.getBoundingClientRect(), s = t.dataset.fxTip, m = /^(.*?): (.*)$/.exec(s);
    showTip(m ? `<span>${esc(m[1])}</span><b>${esc(m[2])}</b>` : esc(s), r.left + r.width / 2, r.top);
    t.closest('svg') && t.closest('svg').classList.add('fx-hovering'); t.classList.add('fx-hot');
  });
  document.addEventListener('mouseout', e => { const t = e.target.closest && e.target.closest('[data-fx-tip]'); if (!t) return; hideTip(); t.classList.remove('fx-hot'); const s = t.closest('svg'); s && s.classList.remove('fx-hovering'); });
  addEventListener('scroll', hideTip, true);

  /* ---------- overview: "This month" chart + ring ---------- */
  const U = () => window.SBAPI && window.SBAPI.util;
  async function snap(){
    const api = window.SBAPI; if (!api) return null;
    const D = await api.snapshot(), me = RL() && RL().scopeStaffId ? RL().scopeStaffId() : null;
    if (me) D.bookings = D.bookings.filter(b => b.staffId === me);
    return D;
  }
  const live = b => !['cancelled', 'no-show'].includes(b.status);
  const eur = v => '€' + Math.round(v).toLocaleString('en-IE');
  let monthBusy = false;
  async function monthChart(){
    const box = $('#ovMonth'), pick = box && $('#ovMonthPick', box), stats = box && $('.ov-mstats', box);
    if (!stats || $('.fx-mchart', box) || monthBusy) return;
    monthBusy = true;
    try {
      const D = await snap(); if (!D || !box.isConnected || $('.fx-mchart', box)) return;
      const mk = pick ? pick.value : new Date().toISOString().slice(0, 7), [y, m] = mk.split('-').map(Number), n = new Date(y, m, 0).getDate();
      const days = Array.from({ length: n }, (_, i) => mk + '-' + String(i + 1).padStart(2, '0'));
      const inM = D.bookings.filter(b => live(b) && b.date.slice(0, 7) === mk);
      const cnt = days.map(d => inM.filter(b => b.date === d).length), rev = days.map(d => inM.filter(b => b.date === d).reduce((s, b) => s + (b.price || 0), 0));
      const noMoney = !!$('#view.rl-nomoney');
      const W = 720, H = 150, L = 8, R = 8, T = 14, B = 22, mx = Math.max(1, ...cnt), X = i => L + i / Math.max(1, n - 1) * (W - L - R), Yc = v => T + (1 - v / mx) * (H - T - B);
      const pts = cnt.map((v, i) => [X(i), Yc(v)]);
      // smooth path (monotone-ish Catmull-Rom)
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 0; i < pts.length - 1; i++){ const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(H - B, p1[1] + (p2[1] - p0[1]) / 6)], c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(H - B, p2[1] - (p3[1] - p1[1]) / 6)];
        d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; }
      const today = U() ? U().today() : '', ti = days.indexOf(today);
      const ticks = [0, 7, 14, 21, n - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => `<text x="${X(i)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${i + 1}</text>`).join('');
      const peak = cnt.indexOf(mx), anim = !RM;
      const wrap = document.createElement('div'); wrap.className = 'fx-mchart';
      wrap.innerHTML = `<div class="fx-mc-head"><span>Bookings per day</span><span class="fx-mc-peak">Busiest: <b>${esc(U() ? U().fmtDate(days[peak]) : days[peak])}</b>, ${mx} booking${mx === 1 ? '' : 's'}</span></div>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Bookings per day in the month, busiest ${esc(days[peak])} with ${mx}">
          <defs><linearGradient id="fxMA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".5"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
          ${[.25, .5, .75].map(k => `<line class="gl" x1="${L}" x2="${W - R}" y1="${T + k * (H - T - B)}" y2="${T + k * (H - T - B)}"/>`).join('')}
          <path class="fx-ma${anim ? ' fx-fade' : ''}" d="${d}L${X(n - 1)} ${H - B}L${X(0)} ${H - B}Z" fill="url(#fxMA)"/>
          <path class="fx-ml${anim ? ' fx-draw' : ''}" d="${d}" fill="none" pathLength="1"/>
          ${ti >= 0 ? `<line class="fx-today-l" x1="${X(ti)}" x2="${X(ti)}" y1="${T - 6}" y2="${H - B}"/><text class="fx-today-t" x="${X(ti) + 5}" y="${T + 2}">today</text>` : ''}
          ${ticks}
          <line class="fx-xh" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/><circle class="fx-dot" r="4.5" cx="0" cy="0" visibility="hidden"/>
          <rect x="${L}" y="0" width="${W - L - R}" height="${H - B}" fill="transparent" class="fx-hit"/>
        </svg>`;
      stats.after(wrap);
      const svg = $('svg', wrap), hit = $('.fx-hit', svg), xh = $('.fx-xh', svg), dot = $('.fx-dot', svg);
      const move = ev => { const b = svg.getBoundingClientRect(), sx = (ev.clientX - b.left) / b.width * W, i = Math.max(0, Math.min(n - 1, Math.round((sx - L) / (W - L - R) * (n - 1))));
        xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('visibility', 'visible'); dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Yc(cnt[i])); dot.setAttribute('visibility', 'visible');
        showTip(`<span>${esc(U() ? U().fmtDate(days[i]) : days[i])}</span><b>${cnt[i]} booking${cnt[i] === 1 ? '' : 's'}</b>${noMoney ? '' : `<span>${eur(rev[i])} estimate</span>`}`, b.left + X(i) / W * b.width, b.top + Yc(cnt[i]) / H * b.height); };
      hit.addEventListener('pointermove', move); hit.addEventListener('pointerleave', () => { hideTip(); xh.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
      // radial ring: new vs returning, in the Clients card
      const cl = $('.ov-ms', stats), sp = cl && $('.ov-split', cl);
      if (cl && sp && !$('.fx-ring', cl)){
        const i0 = sp.querySelector('i'), pct = Math.max(0, Math.min(100, parseFloat(i0 && i0.style.width) || 0)), Rr = 22, C = 2 * Math.PI * Rr;
        cl.classList.add('fx-has-ring');
        cl.insertAdjacentHTML('beforeend', `<svg class="fx-ring" viewBox="0 0 56 56" role="img" aria-label="${Math.round(pct)}% new clients"><circle cx="28" cy="28" r="${Rr}" class="bg"/><circle cx="28" cy="28" r="${Rr}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${anim ? C : C * (1 - pct / 100)}" data-to="${C * (1 - pct / 100)}" transform="rotate(-90 28 28)"/><text x="28" y="29" text-anchor="middle">${Math.round(pct)}%</text><text x="28" y="39" text-anchor="middle" class="sm">new</text></svg>`);
        if (anim) requestAnimationFrame(() => requestAnimationFrame(() => { const f = $('.fx-ring .fg', cl); f && (f.style.strokeDashoffset = f.dataset.to); }));
      }
    } catch (e) {} finally { monthBusy = false; }
  }

  /* ---------- 3. "Today at the salon" ---------- */
  const SWORDS = { lat: 53.4597, lon: -6.2181 };
  const WX = 'https://api.open-meteo.com/v1/forecast?latitude=' + SWORDS.lat + '&longitude=' + SWORDS.lon +
    '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FDublin&forecast_days=1';
  let wxP = null;
  function weather(){
    if (wxP) return wxP;
    wxP = (async () => {
      try { const c = JSON.parse(sessionStorage.getItem('botanica.wx') || 'null'); if (c && Date.now() - c.t < 30 * 60 * 1000) return c.d; } catch (e) {}
      if (navigator.onLine === false) return null;
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 5000);
      try { const r = await fetch(WX, { signal: ac.signal, cache: 'no-store' }); if (!r.ok) return null; const d = await r.json(); if (!d.current) return null;
        try { sessionStorage.setItem('botanica.wx', JSON.stringify({ t: Date.now(), d })); } catch (e) {} return d;
      } catch (e) { return null; } finally { clearTimeout(to); }
    })();
    return wxP;
  }
  const WCODE = c => c === 0 ? ['clear', 'Clear'] : c <= 2 ? ['part', c === 1 ? 'Mostly clear' : 'Partly cloudy'] : c === 3 ? ['cloud', 'Cloudy'] : c <= 48 ? ['fog', 'Fog'] : c <= 57 ? ['rain', 'Drizzle'] : c <= 67 ? ['rain', 'Rain'] : c <= 77 ? ['snow', 'Snow'] : c <= 82 ? ['rain', 'Showers'] : c <= 86 ? ['snow', 'Snow showers'] : ['storm', 'Thunder'];
  function wxIcon(kind, day){
    const sun = day ? `<g class="wx-sun"><circle cx="30" cy="26" r="10"/><g class="wx-rays">${[...Array(8)].map((_, i) => `<path d="M30 9v-4" transform="rotate(${i * 45} 30 26)"/>`).join('')}</g></g>` : `<path class="wx-moon" d="M36 14a12 12 0 1 0 6 21 10 10 0 0 1-6-21z"/>`;
    const cloud = (x, y, s, cls) => `<path class="wx-cloud ${cls || ''}" transform="translate(${x} ${y}) scale(${s})" d="M10 30h30a9 9 0 0 0 0-18 13 13 0 0 0-25-2A10 10 0 0 0 10 30z"/>`;
    const drops = `<g class="wx-drops">${[16, 26, 36, 46].map((x, i) => `<path d="M${x} 46l-3 7" style="animation-delay:${i * .22}s"/>`).join('')}</g>`;
    const flakes = `<g class="wx-flakes">${[18, 30, 42].map((x, i) => `<circle cx="${x}" cy="48" r="1.8" style="animation-delay:${i * .35}s"/>`).join('')}</g>`;
    const body = kind === 'clear' ? sun : kind === 'part' ? sun + cloud(14, 10, .9, 'c1') : kind === 'cloud' ? cloud(4, 4, .8, 'c2') + cloud(14, 12, .95, 'c1') : kind === 'fog' ? cloud(10, 6, .9, 'c1') + '<g class="wx-fog"><path d="M8 48h44"/><path d="M14 54h36"/></g>' :
      kind === 'snow' ? cloud(10, 4, .95, 'c1') + flakes : kind === 'storm' ? cloud(10, 4, .95, 'c1') + '<path class="wx-bolt" d="M30 40l-6 10h6l-4 10 10-13h-6l4-7z"/>' : cloud(10, 4, .95, 'c1') + drops;
    return `<svg class="wx-ic wx-${kind}" viewBox="0 0 60 64" aria-hidden="true">${body}</svg>`;
  }
  let todayBusy = false;
  async function todayCard(){
    const hello = $('#view .ov-hello'); if (!hello || $('#view .fx-today') || todayBusy) return;
    todayBusy = true;
    try {
      const D = await snap(), u = U(); if (!D || !u || !hello.isConnected || $('#view .fx-today')) return;
      const at = (/^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(location.search).get('at') || '') || null);
      const t = u.today(); let day = t; for (let i = 0; i < 22; i++){ const d = u.addDays(t, i); if (D.settings.salonHours[u.dayKey(d)] && !window.SBAPI.closureFor(D.settings, d)){ day = d; break; } }
      const now = new Date(), nowMin = day !== t ? -1 : at ? +at[1] * 60 + +at[2] : now.getHours() * 60 + now.getMinutes();
      const me = RL() && RL().scopeStaffId ? RL().scopeStaffId() : null;
      const staff = D.staff.filter(s => s.active !== false && (!me || s.id === me));
      const dayB = D.bookings.filter(b => b.date === day && live(b));
      const done = dayB.filter(b => u.toMin(b.start) + b.duration <= nowMin).length;
      // hourly load for a tiny bar strip
      const sh = D.settings.salonHours[u.dayKey(day)] || ['09:00', '18:00'], o0 = u.toMin(sh[0]), o1 = u.toMin(sh[1]);
      const hours = []; for (let m = Math.floor(o0 / 60) * 60; m < o1; m += 60) hours.push({ m, n: dayB.filter(b => u.toMin(b.start) < m + 60 && u.toMin(b.start) + b.duration > m).length });
      const hMax = Math.max(1, ...hours.map(h => h.n));
      // busiest stylist: most booked minutes that day
      const load = staff.map(s => ({ s, mins: dayB.filter(b => b.staffId === s.id).reduce((a, b) => a + b.duration, 0), n: dayB.filter(b => b.staffId === s.id).length })).sort((a, b) => b.mins - a.mins);
      const top = load[0] && load[0].mins ? load[0] : null;
      // next free 30-minute slot for anyone working, from now (rounded up to 15) or opening
      let free = null;
      staff.forEach(s => { const h = window.SBAPI.staffDayHours(s, D.settings, day, D.timeOff); if (!h) return;
        const mine = dayB.filter(b => b.staffId === s.id).map(b => [u.toMin(b.start), u.toMin(b.start) + b.duration]);
        for (let m = Math.max(h[0], Math.ceil(Math.max(nowMin, 0) / 15) * 15); m + 30 <= h[1]; m += 15){
          if (!mine.some(([a, b]) => a < m + 30 && b > m)){ if (!free || m < free.m) free = { m, s }; break; } } });
      const face = K().face || (() => '');
      const isToday = day === t, dayName = isToday ? 'Today' : u.fmtDate(day, { weekday: 'long' });
      const el = document.createElement('section'); el.className = 'fx-today sky-load'; el.setAttribute('aria-labelledby', 'fxTodayH');
      el.innerHTML = `<div class="fx-sky" aria-hidden="true"><i class="o1"></i><i class="o2"></i></div>
        <div class="fx-wx"><h2 class="sr" id="fxTodayH">${esc(dayName)} at the salon</h2>
          <div class="fx-place">${isToday ? 'Today at the salon' : 'Outside today'} · Swords</div>
          <div class="fx-wx-main"><span class="fx-wx-ic"></span><div><div class="fx-temp">–</div><div class="fx-cond">Checking the sky…</div></div></div>
          <div class="fx-wx-sub"></div></div>
        <div class="fx-stats">
          <div class="fx-st"><span class="k">Bookings ${isToday ? 'today' : esc(dayName)}</span><b class="v">${dayB.length}</b><span class="s">${isToday && nowMin >= 0 ? `${done} done · ${dayB.length - done} to go` : `opens ${esc(sh[0])}`}</span>
            <span class="fx-hours" aria-hidden="true">${hours.map(h => `<i style="--h:${(h.n / hMax * 100).toFixed(0)}%" class="${nowMin >= h.m && nowMin < h.m + 60 ? 'now' : ''}" title="${u.toTime(h.m)}: ${h.n}"></i>`).join('')}</span></div>
          <div class="fx-st"><span class="k">${me ? 'Your day' : 'Busiest stylist'}</span>${top ? `<span class="fx-who">${face(top.s, 'sm')}<b>${esc(top.s.name)}</b></span><span class="s">${top.n} booking${top.n === 1 ? '' : 's'} · ${(Math.round(top.mins / 6) / 10).toLocaleString('en-IE')} h in the chair</span>` : '<b class="v sm">Quiet</b><span class="s">No bookings yet</span>'}</div>
          <div class="fx-st"><span class="k">Next free slot</span>${free ? `<b class="v">${u.toTime(free.m)}</b><span class="s">30 min with ${esc(free.s.name)} · <a href="#calendar">Book it</a></span>` : `<b class="v sm">Fully booked</b><span class="s">No 30-minute gap left${isToday ? ' today' : ''}</span>`}</div>
        </div>`;
      hello.after(el);
      requestAnimationFrame(() => el.classList.remove('sky-load'));
      const d = await weather(); if (!el.isConnected) return;
      const ic = $('.fx-wx-ic', el), tp = $('.fx-temp', el), cd = $('.fx-cond', el), sub = $('.fx-wx-sub', el);
      if (!d){ el.classList.add('wx-off'); ic.innerHTML = wxIcon('cloud', true); tp.textContent = '–'; cd.textContent = 'Weather offline'; sub.textContent = 'Shows the Swords forecast when the desk is online.'; return; }
      const c = d.current, [kind, label] = WCODE(c.weather_code), dayLight = !!c.is_day, dd = d.daily || {};
      el.classList.add('wx-' + kind, dayLight ? 'wx-day' : 'wx-night');
      ic.innerHTML = wxIcon(kind, dayLight); tp.textContent = Math.round(c.temperature_2m) + '°';
      cd.textContent = label + ' · feels ' + Math.round(c.apparent_temperature) + '°';
      const rain = dd.precipitation_probability_max ? dd.precipitation_probability_max[0] : null;
      const hi = dd.temperature_2m_max ? Math.round(dd.temperature_2m_max[0]) : null, lo = dd.temperature_2m_min ? Math.round(dd.temperature_2m_min[0]) : null;
      sub.innerHTML = `${hi != null ? `H ${hi}° · L ${lo}°` : ''}${rain != null ? ` · rain ${rain}%` : ''} · wind ${Math.round(c.wind_speed_10m)} km/h${rain != null && rain >= 60 ? '<br><span class="fx-tipline">Rain likely: umbrella stand by the door, a few clients may run late.</span>' : ''}`;
      el.dataset.wx = kind;
    } catch (e) {} finally { todayBusy = false; }
  }

  /* ---------- 4. hero touch: the greeting ---------- */
  function hero(){ const h = $('#view .ov-hello h2'); if (h && !h.dataset.fx){ h.dataset.fx = 1; h.classList.add('fx-hero'); } }

  /* ---------- 5. staff clips: "Welcome" and "How I can help you" (uses assets/staff-media.js when it is on the site) ---------- */
  // window.BotanicaStaffMedia: get(id, kind), set(id, kind, file), remove(id, kind), render(el, id, kind). Checked at call time;
  // the script is only requested when assets/desk-pages.json says "staff-media": true, so there is never a 404.
  let smAsked = false;
  function smLoad(){
    if (window.BotanicaStaffMedia || smAsked) return; smAsked = true;
    const base = new URL('.', (document.querySelector('script[src$="desk-fx.js"]') || {}).src || location.href.replace(/[^/]*$/, 'assets/')).href;
    fetch(base + 'desk-pages.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).then(on => {
      if (on['staff-media'] !== true || document.querySelector('script[src$="staff-media.js"]')) return;
      const sc = document.createElement('script'); sc.src = base + 'staff-media.js'; sc.onload = () => { $$('.sm-media').forEach(x => x.remove()); tick(); }; document.head.appendChild(sc);
    }).catch(() => {});
  }
  const SM_KINDS = [['welcome', 'Welcome', 'Film 5 to 10 seconds: smile, say your name and the work you love doing. Natural light, phone held upright.'],
    ['explain', 'How I can help you', 'Up to 20 seconds, in your own words: how you look after a new client, from the consultation to the finish.']];
  const SM_MAX_MB = 20, SM_MAX_S = 20;
  const capKey = 'botanica.staffmedia.captions';
  const caps = () => { try { return JSON.parse(localStorage.getItem(capKey)) || {}; } catch (e) { return {}; } };
  const say = m => { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 2600); };
  function videoSeconds(file){ return new Promise(res => { if (!/^video\//.test(file.type)) return res(0); const v = document.createElement('video'); v.preload = 'metadata'; const u = URL.createObjectURL(file);
    v.onloadedmetadata = () => { URL.revokeObjectURL(u); res(v.duration || 0); }; v.onerror = () => { URL.revokeObjectURL(u); res(0); }; v.src = u; }); }
  async function smSlot(box, id, kind){
    const M = window.BotanicaStaffMedia; if (!M) return;
    const pv = $('.sm-pv', box), has = await Promise.resolve(M.get(id, kind)).catch(() => null);
    pv.innerHTML = ''; if (has){ try { M.render(pv, id, kind); } catch (e) {} } else pv.innerHTML = '<span class="sm-empty">No clip yet</span>';
    const up = $('.sm-up span', box), rm = $('.sm-rm', box); if (up) up.textContent = has ? 'Replace' : 'Upload'; if (rm) rm.hidden = !has;
    const cap = $('[data-sm-cap]', box); if (cap && has && has.caption && !cap.value) cap.value = has.caption;
  }
  function staffClips(){
    const grid = $('#view .staff-grid'); if (!grid) return;
    const M = window.BotanicaStaffMedia; if (!M){ smLoad(); return; }
    const R = RL(), me = R && R.scopeStaffId ? R.scopeStaffId() : null, all = !R || R.can('staff', 'edit');
    $$('.staff-card', grid).forEach(card => {
      if ($('.sm-media', card)) return;
      const ed = $('[data-act="edit-staff"]', card); const id = ed && ed.dataset.id; if (!id) return;
      const mine = all || me === id;
      const c = caps()[id] || {};
      const d = document.createElement('details'); d.className = 'sm-media';
      d.innerHTML = `<summary>Clips <small>Welcome · How I can help you</small></summary>` + SM_KINDS.map(([k, label, tip]) => `
        <div class="sm-slot" data-kind="${k}"><div class="sm-pv" aria-live="polite"></div>
          <div class="sm-body"><b>${label}</b><p class="sm-tip">${esc(tip)}</p>
          ${mine ? `<div class="sm-row"><label class="dbtn sm sm-up"><span>Upload</span><input class="sr" type="file" accept="image/gif,video/mp4,video/webm" data-sm="${k}"></label>
            <button type="button" class="dbtn sm warn sm-rm" data-sm-rm="${k}" hidden>Remove</button></div>
          <label class="sm-cap"><span>Caption</span><input type="text" maxlength="90" data-sm-cap="${k}" value="${esc(c[k] || '')}" placeholder="${k === 'welcome' ? 'e.g. Hi, welcome to Botanica!' : 'e.g. Lived-in colour, no harsh lines'}"></label>
          <small class="sm-rule">GIF, MP4 or WebM · up to ${SM_MAX_MB} MB and ${SM_MAX_S} seconds</small>` : '<small class="sm-rule">Only this person or a manager can change it.</small>'}</div></div>`).join('');
      card.appendChild(d);
      $$('.sm-slot', d).forEach(sl => smSlot(sl, id, sl.dataset.kind));
      d.addEventListener('change', async e => {
        const inp = e.target.closest('[data-sm]'); if (!inp || !inp.files[0]) return;
        const f = inp.files[0], k = inp.dataset.sm, sl = inp.closest('.sm-slot'); inp.value = '';
        if (!/^(image\/gif|video\/mp4|video\/webm)$/.test(f.type)) return say('Please use a GIF, MP4 or WebM file.');
        if (f.size > SM_MAX_MB * 1024 * 1024) return say(`That clip is over ${SM_MAX_MB} MB. Trim it or export it smaller.`);
        const sec = await videoSeconds(f); if (sec > SM_MAX_S + .5) return say(`That clip is ${Math.round(sec)} seconds. Keep it to ${SM_MAX_S} seconds or less.`);
        try { await M.set(id, k, f, { caption: (caps()[id] || {})[k] || '' }); say((k === 'welcome' ? 'Welcome' : 'Help') + ' clip saved.'); R && R.log && R.log('Staff clip saved', id + ' ' + k); }
        catch (err) { say('Could not save the clip: ' + (err && err.message || 'try a smaller file')); }
        smSlot(sl, id, k); window.BotanicaTour && window.BotanicaTour.checklist && window.BotanicaTour.checklist();
      });
      d.addEventListener('input', e => { const t = e.target.closest('[data-sm-cap]'); if (!t) return; const all2 = caps(); all2[id] = Object.assign(all2[id] || {}, { [t.dataset.smCap]: t.value.trim() }); try { localStorage.setItem(capKey, JSON.stringify(all2)); } catch (er) {} });
      d.addEventListener('change', async e => { const t = e.target.closest('[data-sm-cap]'); if (!t) return; // caption only: saved with the clip once there is one
        try { if (await M.get(id, t.dataset.smCap)){ await M.set(id, t.dataset.smCap, null, { caption: t.value.trim() }); say('Caption saved.'); } } catch (er) {} });
      d.addEventListener('click', async e => { const b = e.target.closest('[data-sm-rm]'); if (!b) return; const k = b.dataset.smRm;
        try { await M.remove(id, k); say('Clip removed.'); } catch (er) {} smSlot(b.closest('.sm-slot'), id, k); });
    });
  }

  /* ---------- run ---------- */
  let q = 0;
  const tick = () => { if (q) return; q = setTimeout(() => { q = 0; charts(document); if (page === 'dashboard'){ hero(); todayCard(); monthChart(); staffClips(); } }, 120); };
  if (view) new MutationObserver(tick).observe(view, { childList: true, subtree: true });
  tick();
  // v14 photos: portrait treatment, cropper, real salon photos (assets/desk-photos.js)
  if (!window.DeskPhotos && !document.querySelector('script[src$="desk-photos.js"]')){ const me = document.querySelector('script[src$="desk-fx.js"]'); const sc = document.createElement('script'); sc.src = new URL('desk-photos.js', me ? me.src : location.href.replace(/[^/]*$/, 'assets/')).href; sc.defer = true; document.head.appendChild(sc); }
  // stylist recommendations and "Change stylist" (assets/desk-recommend.js)
  if (!window.DeskRecommend && !document.querySelector('script[src$="desk-recommend.js"]')){ const me = document.querySelector('script[src$="desk-fx.js"]'); const sc = document.createElement('script'); sc.src = new URL('desk-recommend.js', me ? me.src : location.href.replace(/[^/]*$/, 'assets/')).href; sc.defer = true; document.head.appendChild(sc); }
  window.DeskFX = { weather, wxIcon, charts, todayCard, monthChart, staffClips, VT };
})();
