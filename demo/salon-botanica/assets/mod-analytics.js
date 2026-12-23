/* Botanica analytics (v8), core + Overview. Shared helpers live on window.BAN for the other tabs (mod-cohorts.js, mod-team.js, mod-connect.js).
   Data: BotanicaTrack.sessions() = a 90-day SAMPLE history (generated in this browser) + whatever this browser recorded itself with consent.
   Cross-filtering: click a slice, bar, row or step and every panel recomputes. Chips above the panels clear the filters. */
(function(){
  'use strict';
  const T = window.BotanicaTrack; if (!T) return;
  const D = T.DIM, RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => Math.round(n).toLocaleString('en-IE'), eur = n => '€' + Math.round(n).toLocaleString('en-IE');
  const pc = (a, b, d) => b ? (a / b * 100).toFixed(d == null ? 1 : d) + '%' : '0%';
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const COL = ['#D2A65A', '#8FB39A', '#C8774E', '#86A0C4', '#CF93A6', '#D9D4C5', '#A68FC9', '#6FB5B0'];
  const pad = n => (n < 10 ? '0' : '') + n;
  const dstr = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  const pdate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addD = (s, n) => { const x = pdate(s); x.setDate(x.getDate() + n); return dstr(x); };
  const diffD = (a, b) => Math.round((pdate(b) - pdate(a)) / 864e5);
  const today = () => dstr(new Date());
  const fmtD = s => pdate(s).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });
  const tip = t => ` data-tip="${esc(t)}"`;
  const median = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const pctile = (a, p) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };

  /* ---------------- state ---------------- */
  const S = { tab: 'overview', preset: '30', from: '', to: '', compare: true, metric: 'sessions', step: null, filters: {}, ui: {} };
  const FD = {
    src: { l: v => 'Source: ' + D.srcLabel[v], t: (s, v) => s.src === v },
    dev: { l: v => 'Device: ' + cap(D.dev[v]), t: (s, v) => s.dev === v },
    cty: { l: v => 'Location: ' + D.county[v], t: (s, v) => s.cty === v },
    page: { l: v => 'Visited: ' + D.pageLabel[v], t: (s, v) => (s.pages >> v & 1) === 1 },
    offer: { l: v => 'Offer: ' + D.offerLabel[v], t: (s, v) => s.pop === v },
    signup: { l: v => 'Sign-up: ' + cap(D.method[v]), t: (s, v) => s.signup === v },
    camp: { l: v => 'Campaign: ' + (D.camp[v] || 'none'), t: (s, v) => s.camp === v },
    drop: { l: v => 'Left after: ' + D.stepLabel[v], t: (s, v) => s.fun === v + 1 },
    // client-level (cohorts and team tabs)
    stylist: { l: v => 'Stylist: ' + v }, seg: { l: v => 'Segment: ' + v }, cohort: { l: v => 'First visit: ' + v }, disc: { l: v => v ? 'First visit had an offer' : 'No first-visit offer' }
  };
  function range(){
    const t = today(); let from, to = t;
    if (S.preset === 'today') from = t; else if (S.preset === 'custom' && S.from && S.to){ from = S.from; to = S.to; if (from > to) [from, to] = [to, from]; } else from = addD(t, -((+S.preset || 30) - 1));
    const n = diffD(from, to) + 1, days = [...Array(n)].map((_, i) => addD(from, i)), pt = addD(from, -1), pf = addD(from, -n);
    return { from, to, n, days, pf, pt, pdays: [...Array(n)].map((_, i) => addD(pf, i)) };
  }
  let ALL = null;
  const all = () => ALL || (ALL = T.sessions());
  const sessIn = (from, to, skip) => all().filter(s => s.d >= from && s.d <= to && Object.keys(S.filters).every(k => k === skip || !FD[k].t || FD[k].t(s, S.filters[k])));
  const cur = skip => { const r = range(); return sessIn(r.from, r.to, skip); };
  const prev = skip => { const r = range(); return sessIn(r.pf, r.pt, skip); };
  function agg(list){
    const v = new Set(); let views = 0, dur = 0, book = 0, rev = 0, sign = 0, vou = 0;
    list.forEach(s => { v.add(s.vid || 'l' + s.t); views += s.pv; dur += s.dur; if (s.fun === 6) book++; rev += s.rev; if (s.signup >= 0) sign++; if (s.vou) vou++; });
    return { sessions: list.length, visitors: v.size, views, avgDur: list.length ? dur / list.length : 0, bookings: book, rev, signups: sign, vouchers: vou, conv: list.length ? book / list.length * 100 : 0 };
  }
  const bucket = (list, key, n) => { const a = Array(n).fill(0); list.forEach(s => { const k = typeof key === 'function' ? key(s) : s[key]; if (k >= 0 && k < n) a[k]++; }); return a; };

  /* ---------------- tooltip + csv ---------------- */
  const tipEl = () => $('#anTip');
  function showTip(html, x, y){ const t = tipEl(); if (!t) return; t.innerHTML = html; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px'; t.style.top = Math.max(6, Math.min(innerHeight - h - 6, y + 14)) + 'px'; }
  const hideTip = () => { const t = tipEl(); if (t) t.hidden = true; };
  function csvText(rows){ return rows.map(r => r.map(c => { const s = c == null ? '' : String(c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n'); }
  function download(name, rows){
    const txt = csvText(rows); BAN.lastCsv = { name, txt };
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (e) {}
    toast('Downloaded ' + name);
  }
  function toast(msg){ const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }

  /* ---------------- chart helpers ---------------- */
  const charts = {};
  function lineChart(id, labels, series, o){
    o = o || {}; const W = 720, H = o.h || 230, L = 46, R = 10, Tp = 12, B = 26, n = labels.length;
    const max = Math.max(1, ...series.flatMap(s => s.v)) * 1.08, X = i => L + (n < 2 ? 0 : i / (n - 1) * (W - L - R)), Y = v => Tp + (1 - v / max) * (H - Tp - B);
    charts[id] = { labels, series, fmt: o.fmt || nf, X, W, L, R };
    let g = '';
    for (let k = 0; k <= 4; k++){ const v = max / 1.08 * k / 4, y = Y(v); g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${y}" y2="${y}"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${esc((o.axis || nf)(v))}</text>`; }
    const step = Math.max(1, Math.ceil(n / 7)); for (let i = 0; i < n; i += step) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(labels[i])}</text>`;
    series.forEach((s, si) => {
      const pts = s.v.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
      if (s.area) g += `<polygon points="${X(0)},${H - B} ${pts} ${X(n - 1)},${H - B}" fill="${s.c}" opacity=".13"/>`;
      g += `<polyline points="${pts}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2.2}" ${s.dash ? 'stroke-dasharray="5 4"' : ''} stroke-linejoin="round" stroke-linecap="round" opacity="${s.dash ? .7 : 1}"/>`;
    });
    return `<svg class="an-svg an-line" data-chart="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Line chart')}">${g}<line class="xh" x1="0" x2="0" y1="${Tp}" y2="${H - B}" stroke="#F1EEE6" stroke-opacity=".45" visibility="hidden"/><rect x="${L}" y="${Tp}" width="${W - L - R}" height="${H - Tp - B}" fill="transparent" data-hover="1"/></svg>`;
  }
  function spark(vals, c){ const W = 90, H = 24, m = Math.max(1, ...vals), n = vals.length; const pts = vals.map((v, i) => (n < 2 ? 0 : i / (n - 1) * W).toFixed(1) + ',' + (H - 2 - v / m * (H - 5)).toFixed(1)).join(' '); return `<svg viewBox="0 0 ${W} ${H}" width="90" height="24" role="img" aria-label="trend" style="display:block"><polyline points="${pts}" fill="none" stroke="${c || COL[1]}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`; }
  function donut(items, key, total, centre){
    const R = 62, C = 2 * Math.PI * R; let off = 0, g = '';
    const sel = S.filters[key];
    items.forEach(it => { if (!it.v) return; const len = it.v / total * C; g += `<circle class="sl${sel != null && sel !== it.i ? ' dim' : ''}" data-f="${key}:${it.i}" tabindex="0" role="button" aria-label="${esc(it.l)} ${nf(it.v)}"${tip(`<b>${esc(it.l)}</b><br>${nf(it.v)} sessions (${pc(it.v, total)})`)} cx="90" cy="90" r="${R}" fill="none" stroke="${it.c}" stroke-width="${sel === it.i ? 34 : 26}" stroke-dasharray="${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)"/>`; off += len; });
    return `<svg class="an-svg" viewBox="0 0 180 180" width="180" height="180" style="width:180px;height:180px;flex:none" role="img" aria-label="Share chart">${g}<text x="90" y="88" text-anchor="middle" style="font:italic 30px 'Instrument Serif',serif;fill:#F1EEE6">${esc(centre)}</text><text x="90" y="106" text-anchor="middle">sessions</text></svg>`;
  }
  function bars(items, key, fmt, color){ // items [{i,l,v,sub}]
    const max = Math.max(1, ...items.map(x => x.v)), sel = S.filters[key];
    return items.map(it => `<button type="button" class="an-row${sel === it.i ? ' on' : ''}${sel != null && sel !== it.i ? ' dim' : ''}" data-f="${key}:${it.i}"${tip(`<b>${esc(it.l)}</b><br>${esc(it.t || (fmt || nf)(it.v))}`)}><span>${esc(it.l)}</span><span class="tr"><i style="width:${(it.v / max * 100).toFixed(1)}%;background:${it.c || color || COL[0]}"></i></span><span class="nn">${esc(it.n || (fmt || nf)(it.v))}</span></button>`).join('');
  }

  /* ---------------- live "right now" (sample) ---------------- */
  const live = { n: 0, seed: 7 };
  function liveTick(){
    const h = new Date().getHours(), w = [1, .5, .3, .2, .2, .4, 1, 2, 3.2, 4, 4.6, 5, 5.8, 6.2, 5.4, 4.6, 4.4, 4.8, 5.6, 6.6, 7.2, 6.4, 4, 2][h];
    live.seed = (live.seed * 9301 + 49297) % 233280; const jit = live.seed / 233280 - .5;
    live.n = Math.max(1, Math.round(3 + w * 1.5 + jit * 4 + (live.n ? (live.n - (3 + w * 1.5)) * .5 : 0)));
    const real = new Set(T.liveEvents().filter(e => Date.now() - e.t < 300000).map(e => e.s)).size;
    const el = $('#anLiveN'); if (!el) return;
    el.textContent = live.n + real;
    const pg = $('#anLivePg'); if (pg){ const a = Math.max(1, Math.round((live.n + real) * .46)), b = Math.max(0, Math.round((live.n + real) * .24)), c = Math.max(0, live.n + real - a - b); pg.textContent = `${a} on Home · ${b} booking · ${c} elsewhere` + (real ? ` · ${real} real (this browser)` : ''); }
  }
  setInterval(() => { if (!document.hidden) liveTick(); }, 3000);

  /* ---------------- bar + chips ---------------- */
  function barHtml(opt){
    const r = range(), seg = (id, a, labs) => `<div class="an-seg" role="group" aria-label="${id}">${a.map((v, i) => `<button type="button" data-preset="${v}" aria-pressed="${S.preset === v}">${labs[i]}</button>`).join('')}</div>`;
    return `<div class="an-bar" role="toolbar" aria-label="Analytics controls">
      <span class="an-live" title="Sample visitors on the site right now"><span class="an-dot" aria-hidden="true"></span><b id="anLiveN">${live.n || '…'}</b><span><span style="color:var(--bone)">on the site now</span><br><small id="anLivePg" style="color:var(--dk-sage)">sample</small></span></span>
      <span class="an-sp"></span>
      ${opt.range === false ? '' : `${seg('Date range', ['today', '7', '30', '90', 'custom'], ['Today', '7 days', '30 days', '90 days', 'Custom'])}
      <span class="lab" style="display:${S.preset === 'custom' ? 'inline-flex' : 'none'};gap:6px;align-items:center"><label for="anFrom" class="lab">From</label><input id="anFrom" class="an-in" type="date" value="${esc(r.from)}" max="${today()}"><label for="anTo" class="lab">To</label><input id="anTo" class="an-in" type="date" value="${esc(r.to)}" max="${today()}"></span>
      <label class="an-chk"><input type="checkbox" id="anCmp" ${S.compare ? 'checked' : ''}> Compare to previous period</label>`}
      <label class="lab" for="anExp" style="margin-left:auto">Export</label>
      <select id="anExp" class="an-in" aria-label="Choose a CSV export">${(BAN.exports[S.tab] || []).map(e => `<option value="${e[0]}">${esc(e[1])}</option>`).join('')}</select><button type="button" class="an-btn pri sm" data-act="export">CSV</button>
    </div>`;
  }
  function chipsHtml(){
    const ks = Object.keys(S.filters); if (!ks.length) return '<div class="an-chips" id="anChips"></div>';
    return `<div class="an-chips" id="anChips" aria-label="Active filters">${ks.map(k => `<span class="an-chip">${esc(FD[k].l(S.filters[k]))}<button type="button" data-unf="${k}" aria-label="Remove filter ${esc(FD[k].l(S.filters[k]))}">×</button></span>`).join('')}<button type="button" class="an-btn sm" data-act="clearf">Clear all</button></div>`;
  }

  /* ---------------- overview view ---------------- */
  function overview(){
    const r = range(), C = cur(), P = prev(), a = agg(C), b = agg(P);
    const byDay = list => { const m = {}; list.forEach(s => { (m[s.d] = m[s.d] || []).push(s); }); return m; };
    const cd = byDay(C), pd = byDay(P);
    const val = { sessions: l => l.length, visitors: l => agg(l).visitors, bookings: l => l.filter(s => s.fun === 6).length, revenue: l => l.reduce((x, s) => x + s.rev, 0), signups: l => l.filter(s => s.signup >= 0).length };
    const fn = val[S.metric] || val.sessions, fmt = S.metric === 'revenue' ? eur : nf;
    const labels = r.days.map(fmtD);
    const series = [{ v: r.days.map(d => fn(cd[d] || [])), c: COL[0], area: true }];
    if (S.compare) series.push({ v: r.pdays.map(d => fn(pd[d] || [])), c: COL[5], dash: true, w: 1.6 });
    const delta = (x, y, pts) => { if (!S.compare || !y) return '<span class="d">vs previous: n/a</span>'; const dl = pts ? x - y : (x - y) / y * 100; return `<span class="d ${dl >= 0 ? 'up' : 'dn'}">${dl >= 0 ? '▲' : '▼'} ${Math.abs(dl).toFixed(1)}${pts ? ' pts' : '%'} vs previous</span>`; };
    const K = [['visitors', 'Visitors', a.visitors, b.visitors, nf], ['sessions', 'Sessions', a.sessions, b.sessions, nf], ['bookings', 'Bookings', a.bookings, b.bookings, nf], ['conv', 'Booking rate', a.conv, b.conv, v => v.toFixed(1) + '%'], ['revenue', 'Revenue (sample)', a.rev, b.rev, eur], ['signups', 'Sign-ups', a.signups, b.signups, nf]];
    S.kfmt = {}; const kp = K.map(k => { S.kfmt[k[0]] = k[4]; return `<button type="button" class="an-kpi" data-metric="${k[0]}" aria-pressed="${S.metric === k[0]}"${tip(`Click to chart ${k[1].toLowerCase()} by day`)}><span class="k">${k[1]}</span><span class="v" data-kpi="${k[0]}" data-val="${k[2]}">${k[4](k[2])}</span>${delta(k[2], k[3], k[0] === 'conv')}</button>`; }).join('');
    // sources
    const srcN = bucket(C, 'src', 8), srcItems = D.src.map((_, i) => ({ i, l: D.srcLabel[i], v: srcN[i], c: COL[i % COL.length] })).filter(x => x.v).sort((x, y) => y.v - x.v);
    const donutHtml = donut(srcItems, 'src', Math.max(1, C.length), nf(C.length));
    const legend = `<div class="an-leg">${srcItems.map(it => `<button type="button" data-f="src:${it.i}" class="${S.filters.src === it.i ? 'on' : S.filters.src != null ? 'dim' : ''}"><i style="background:${it.c}"></i><span>${esc(it.l)}</span><b>${pc(it.v, C.length)}</b></button>`).join('')}</div>`;
    // pages
    const nb = Math.min(24, r.n), per = Math.ceil(r.n / nb);
    const pages = D.pages.map((p, i) => { const L = C.filter(s => s.pages >> i & 1); const sp = Array(nb).fill(0); L.forEach(s => { sp[Math.min(nb - 1, Math.floor(diffD(r.from, s.d) / per))]++; }); const dur = L.length ? L.reduce((x, s) => x + s.dur, 0) / L.length : 0; return { i, p, l: D.pageLabel[i], n: L.length, sp, ent: C.filter(s => s.entry === i).length, dur }; }).filter(x => x.n || S.filters.page === x.i).sort((x, y) => y.n - x.n);
    const pgTbl = `<div class="an-scroll"><table class="tbl"><thead><tr><th>Page</th><th class="n">Visits</th><th class="n">Entry</th><th class="n">Avg time</th><th>Trend</th></tr></thead><tbody>${pages.map(x => `<tr data-f="page:${x.i}" class="${S.filters.page === x.i ? 'on' : ''}" tabindex="0"${tip(`<b>${esc(x.l)}</b> (${esc(x.p)})<br>${nf(x.n)} sessions viewed it<br>${nf(x.ent)} started here`)}><td>${esc(x.l)}<br><small style="color:var(--dk-sage);font:11px var(--mono)">${esc(x.p)}</small></td><td class="n">${nf(x.n)}</td><td class="n">${pc(x.ent, C.length, 0)}</td><td class="n">${Math.round(x.dur)}s</td><td>${spark(x.sp, COL[1])}</td></tr>`).join('')}</tbody></table></div>`;
    // funnel
    const F = C.filter(s => s.fun >= 1), reach = D.step.map((_, k) => F.filter(s => s.fun >= k + 1).length);
    const fun = D.step.map((_, k) => { const n = reach[k], pr = k ? reach[k - 1] : n, dp = k && pr ? (1 - n / pr) * 100 : 0; return `<button type="button" class="an-fs${S.step === k ? ' on' : ''}" data-step="${k}"${tip(`<b>${D.stepLabel[k]}</b><br>${nf(n)} sessions (${pc(n, reach[0], 0)} of starters)${k ? '<br>' + dp.toFixed(1) + '% dropped from the previous step' : ''}<br>Click to see where the leavers went`)}><span>${D.stepLabel[k]}</span><span class="bar"><i style="width:${reach[0] ? n / reach[0] * 100 : 0}%"></i><span>${nf(n)}</span></span><span class="dr ${dp > 25 ? 'bad' : ''}">${k ? '−' + dp.toFixed(0) + '%' : '100%'}</span></button>`; }).join('');
    const reachedDetails = F.filter(s => s.fun >= 4).length, aband = F.filter(s => s.fun >= 4 && s.fun < 6).length;
    let det = '';
    if (S.step != null){ const k = S.step;
      if (k < 5){ const lv = F.filter(s => s.fun === k + 1), ex = D.exit.map((e, i) => ({ l: e, v: lv.filter(s => s.exit === i).length })).filter(x => x.v).sort((x, y) => y.v - x.v), mob = lv.filter(s => s.dev === 0).length;
        det = `<div class="an-detail"><h3>Where ${nf(lv.length)} people went after "${D.stepLabel[k]}"</h3>${ex.length ? ex.map(x => `<div class="an-row" style="cursor:default;grid-template-columns:150px 1fr auto"><span>${esc(x.l)}</span><span class="tr"><i style="width:${x.v / lv.length * 100}%;background:${COL[2]}"></i></span><span class="nn">${pc(x.v, lv.length, 0)}</span></div>`).join('') : '<p class="an-note">No leavers at this step in this range.</p>'}<p class="an-note">${pc(mob, lv.length, 0)} of them were on a phone. Destinations are sample data.</p><button type="button" class="an-btn sm" data-f="drop:${k}">${S.filters.drop === k ? 'Remove the filter' : 'Filter every panel to these sessions'}</button></div>`;
      } else { const cf = F.filter(s => s.fun === 6); det = `<div class="an-detail"><h3>${nf(cf.length)} confirmed bookings</h3><p class="an-note">Average booking value ${eur(cf.length ? cf.reduce((x, s) => x + s.rev, 0) / cf.length : 0)} (sample prices). ${pc(cf.filter(s => s.dev === 0).length, cf.length, 0)} booked on a phone. ${pc(cf.filter(s => s.colour).length, cf.length, 0)} attached a colour idea.</p></div>`; } }
    // popups
    const offers = D.offer.map((o, i) => { const L = C.filter(s => s.pop === i), sh = L.length, cl = L.filter(s => s.popOut === 1).length, cv = L.filter(s => s.popOut === 2).length; return { i, l: D.offerLabel[i], sh, cl, cv, ig: sh - cl - cv }; }).filter(o => o.sh || S.filters.offer === o.i);
    const popTbl = `<div class="an-scroll"><table class="tbl"><thead><tr><th>Offer</th><th class="n">Shown</th><th class="n">Closed</th><th class="n">Ignored</th><th class="n">Converted</th></tr></thead><tbody>${offers.map(o => `<tr data-f="offer:${o.i}" class="${S.filters.offer === o.i ? 'on' : ''}" tabindex="0"${tip(`<b>${esc(o.l)}</b><br>Shown ${nf(o.sh)}, converted ${nf(o.cv)} (${pc(o.cv, o.sh)})`)}><td>${esc(o.l)}</td><td class="n">${nf(o.sh)}</td><td class="n">${pc(o.cl, o.sh, 0)}</td><td class="n">${pc(o.ig, o.sh, 0)}</td><td class="n"><b style="color:var(--brass-hi)">${pc(o.cv, o.sh)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="an-note">No pop-ups shown in this selection.</td></tr>'}</tbody></table></div><p class="an-note">The popup events are <b>botanica:popup</b> {action: shown | closed | converted, id}. Until member.js emits them, the numbers here are sample.</p>`;
    // signups, devices, locations
    const sg = bucket(C, s => s.signup, 3), sgItems = D.method.map((m, i) => ({ i, l: cap(m), v: sg[i], c: COL[i] }));
    const dv = bucket(C, 'dev', 3), dvItems = D.dev.map((m, i) => { const L = C.filter(s => s.dev === i); return { i, l: cap(m), v: dv[i], c: COL[i + 1], n: pc(dv[i], C.length, 0), t: `${nf(dv[i])} sessions, booking rate ${pc(L.filter(s => s.fun === 6).length, L.length)}` }; });
    const ct = bucket(C, 'cty', D.county.length), ctItems = D.county.map((m, i) => ({ i, l: m, v: ct[i], c: COL[3], n: pc(ct[i], C.length, 0) })).filter(x => x.v).sort((x, y) => y.v - x.v);
    // scroll + intro
    const home = C.filter(s => s.pages & 1), sc = Array.from({ length: 20 }, (_, k) => home.filter(s => s.scroll >= k * 5 + 5 || (k === 0 && s.scroll > 0)).length);
    const heat = `<div class="an-heat" role="img" aria-label="Share of home visitors reaching each scroll depth">${sc.map((v, k) => { const f = home.length ? v / home.length : 0; return `<i tabindex="0" style="opacity:${(.18 + f * .82).toFixed(2)};background:${f > .5 ? COL[0] : f > .25 ? COL[2] : '#8a5a45'}"${tip(`<b>${k * 5}–${k * 5 + 5}% down the page</b><br>${pc(v, home.length, 0)} of home visitors get here`)}></i>`; }).join('')}</div><div class="an-axis"><span>Top</span><span>25%</span><span>50%</span><span>75%</span><span>Bottom</span></div>`;
    const walk = C.filter(s => s.intro >= 0), entH = C.filter(s => s.entry === 0).length, done = walk.filter(s => s.intro === 100).length;
    const curve = lineChart('intro', Array.from({ length: 21 }, (_, k) => k * 5 + '%'), [{ v: Array.from({ length: 21 }, (_, k) => walk.length ? walk.filter(s => s.intro >= k * 5).length / walk.length * 100 : 0), c: COL[1], area: true }], { h: 170, fmt: v => v.toFixed(0) + '% still watching', axis: v => v.toFixed(0) + '%', label: 'Intro walk-in completion curve' });
    // revenue
    const rv = D.src.map((_, i) => ({ i, l: D.srcLabel[i], v: C.filter(s => s.src === i).reduce((x, s) => x + s.rev, 0), c: COL[i % 8] })).filter(x => x.v).sort((x, y) => y.v - x.v);
    const campRows = D.camp.map((c, i) => { const L = C.filter(s => s.camp === i); return { i, c: c || 'No campaign', s: L.length, b: L.filter(s => s.fun === 6).length, r: L.reduce((x, s) => x + s.rev, 0) }; }).filter(x => x.i && (x.s || S.filters.camp === x.i)).sort((x, y) => y.r - x.r);
    const att = T.attribution(), posts = T.posts(), pLabel = c => { const p = posts.find(p => p.campaign === c || (p.utm && p.utm === c)); return p ? (p.title || p.caption || p.topic || '').slice(0, 40) : ''; };
    const ab = {}; att.forEach(x => { const k = x.campaign || x.ref || '(ref code)'; (ab[k] = ab[k] || { n: 0, e: 0 }); ab[k].n++; ab[k].e += +x.price || 0; });
    const attRows = Object.keys(ab).sort((x, y) => ab[y].e - ab[x].e).slice(0, 8);
    // vitals
    const vit = (f, good, poor, unit) => { const v = C.map(s => s[f]).filter(x => x > 0), p75 = pctile(v, .75), g = v.filter(x => x <= good).length, pr = v.filter(x => x > poor).length; return { p75, g, pr, m: v.length - g - pr, n: v.length, good, poor, unit }; };
    const V = [['LCP', 'Largest Contentful Paint', vit('lcp', 2500, 4000), v => (v / 1000).toFixed(2) + ' s', 'how fast the main picture or headline appears'], ['CLS', 'Layout shift', vit('cls', 100, 250), v => (v / 1000).toFixed(3), 'how much the page jumps while loading'], ['INP', 'Interaction to Next Paint', vit('inp', 200, 500), v => Math.round(v) + ' ms', 'how quickly a tap or click responds']];
    const vitHtml = V.map(([k, name, o, f, d]) => { const rt = !o.n ? '' : o.p75 <= o.good ? 'good' : o.p75 <= o.poor ? 'mid' : 'poor'; return `<div${tip(`<b>${esc(name)}</b>: ${esc(d)}.<br>Good ≤ ${k === 'LCP' ? '2.5 s' : k === 'CLS' ? '0.1' : '200 ms'}, poor > ${k === 'LCP' ? '4 s' : k === 'CLS' ? '0.25' : '500 ms'}. 75th percentile of ${nf(o.n)} visits.`)}><div class="k">${k} · 75th percentile</div><div class="v">${o.n ? f(o.p75) : '–'}</div><div class="r ${rt}">${rt === 'good' ? 'Good' : rt === 'mid' ? 'Needs work' : rt === 'poor' ? 'Poor' : 'no data'}</div><div class="an-stack" aria-hidden="true"><i style="width:${o.n ? o.g / o.n * 100 : 0}%;background:var(--an-ok)"></i><i style="width:${o.n ? o.m / o.n * 100 : 0}%;background:var(--an-mid)"></i><i style="width:${o.n ? o.pr / o.n * 100 : 0}%;background:var(--an-bad)"></i></div></div>`; }).join('');
    const dsk = (() => { const v = C.filter(s => s.dev === 1 && s.lcp > 0).map(s => s.lcp / 1000); return pctile(v, .75); })(), mob = (() => { const v = C.filter(s => s.dev === 0 && s.lcp > 0).map(s => s.lcp / 1000); return pctile(v, .75); })();
    const devVit = `<div class="an-scroll" style="margin-top:14px"><table class="tbl"><thead><tr><th>75th percentile</th><th class="n">LCP</th><th class="n">CLS</th><th class="n">INP</th><th class="n">Visits</th></tr></thead><tbody>${[0, 1, 2].map(dv => { const L = C.filter(s => s.dev === dv), q = f => pctile(L.map(s => s[f]).filter(x => x > 0), .75); return L.length ? `<tr data-f="dev:${dv}" class="${S.filters.dev === dv ? 'on' : ''}" tabindex="0"><td>${cap(D.dev[dv])}</td><td class="n">${(q('lcp') / 1000).toFixed(2)} s</td><td class="n">${(q('cls') / 1000).toFixed(3)}</td><td class="n">${Math.round(q('inp'))} ms</td><td class="n">${nf(L.length)}</td></tr>` : ''; }).join('')}</tbody></table></div><p class="an-note">Good: LCP under 2.5 s, CLS under 0.1, INP under 200 ms. The bars show the share of visits that were good (green), needs work (amber) and poor (red).</p>`;
    // errors + rage
    const eg = D.err.map((m, i) => { const L = C.filter(s => s.err === i); return { m, w: D.errWhere[i], n: L.length, last: L.length ? L.reduce((x, s) => s.d > x ? s.d : x, '') : '' }; }).filter(x => x.n).sort((x, y) => y.n - x.n);
    const liveErr = C.filter(s => s.live).flatMap(s => s.errs || []);
    const rg = D.rage.map((m, i) => ({ m, n: C.filter(s => s.rage === i).length })).filter(x => x.n).sort((x, y) => y.n - x.n);
    const cons = T.consent();
    return `${barHtml({})}${chipsHtml()}
    ${C.length ? '' : '<div class="an-warn">No sessions match these filters in this date range. Clear a filter or widen the range.</div>'}
    <div class="an-kpis">${kp}</div>
    <div class="an-grid">
      <section class="an-card w12"><h2>${esc({ sessions: 'Sessions', visitors: 'Visitors', bookings: 'Bookings', revenue: 'Revenue (sample)', signups: 'Sign-ups', conv: 'Sessions' }[S.metric] || 'Sessions')} by day <span class="an-sample">sample</span></h2><p class="an-sub">${fmtD(r.from)} to ${fmtD(r.to)}${S.compare ? ' · dotted line = previous ' + r.n + ' days' : ''}. Hover for the day; click a tile above to change the measure. Today is a part day.</p>${lineChart('trend', labels, series, { fmt, axis: S.metric === 'revenue' ? v => '€' + nf(v) : nf, label: 'Daily trend' })}</section>
      <section class="an-card w8"><h2>Where visitors come from</h2><p class="an-sub">Click a slice or a name to filter everything. UTM and referrer host only; no cookies.</p><div class="an-flex">${donutHtml}${legend}</div></section>
      <section class="an-card w4"><h2>Device</h2><p class="an-sub">Share of sessions · click to filter</p>${bars(dvItems, 'dev', nf)}<h2 style="margin-top:14px">Sign-ups</h2><p class="an-sub">${nf(a.signups)} in range · by method</p>${bars(sgItems, 'signup', nf)}</section>
      <section class="an-card w8"><h2>Pages</h2><p class="an-sub">Sessions that viewed each page, with the trend across the range. Click a row to filter.</p>${pgTbl}</section>
      <section class="an-card w4"><h2>Top locations <span class="an-sample">sample</span></h2><p class="an-sub">County level. Live, this needs the host's coarse location header, never the IP.</p>${bars(ctItems, 'cty', nf)}</section>
      <section class="an-card w8"><h2>Booking funnel</h2><p class="an-sub">${nf(reach[0])} sessions started a booking · ${pc(reach[5], reach[0])} confirmed · checkout abandonment after the details step ${pc(aband, reachedDetails)}. Click a step.</p><div class="an-funnel">${fun}</div>${det}</section>
      <section class="an-card w4"><h2>Pop-ups &amp; offers</h2><p class="an-sub">Shown, closed, ignored, converted.</p>${popTbl}</section>
      <section class="an-card w6"><h2>Home page: how far people scroll</h2><p class="an-sub">Share of ${nf(home.length)} home visits reaching each 5% slice. Brighter = more people.</p>${heat}</section>
      <section class="an-card w6"><h2>Intro walk-in</h2><p class="an-sub">${pc(walk.length, entH, 0)} of home arrivals start the walk-in · <b style="color:var(--bone)">${pc(done, walk.length, 0)}</b> of those finish it. The line shows how many are still watching at each point.</p>${curve}</section>
      <section class="an-card w6"><h2>Revenue by channel <span class="an-sample">sample</span></h2><p class="an-sub">Bookings and gift vouchers attributed to the visit's first source. Click to filter.</p>${bars(rv.map(x => Object.assign(x, { n: eur(x.v) })), 'src', eur)}</section>
      <section class="an-card w6"><h2>Revenue by campaign and post</h2><p class="an-sub">From UTM campaigns on caption links${att.length ? ' + ' + att.length + ' bookings in the Inbox attribution' : ' (Inbox attribution not found in this browser)'}.</p><div class="an-scroll"><table class="tbl"><thead><tr><th>Campaign</th><th class="n">Visits</th><th class="n">Bookings</th><th class="n">Revenue</th></tr></thead><tbody>${campRows.map(x => `<tr data-f="camp:${x.i}" class="${S.filters.camp === x.i ? 'on' : ''}" tabindex="0"><td>${esc(x.c)}</td><td class="n">${nf(x.s)}</td><td class="n">${nf(x.b)}</td><td class="n">${eur(x.r)}</td></tr>`).join('') || '<tr><td colspan="4" class="an-note">No campaign visits.</td></tr>'}</tbody></table></div>${attRows.length ? `<h2 style="margin:14px 0 4px;font-size:19px">Inbox attribution</h2><ul class="an-list">${attRows.map(k => `<li><span><b>${esc(k)}</b><small>${esc(pLabel(k) || 'post label not found')}</small></span><span><b>${nf(ab[k].n)}</b> bookings · ${eur(ab[k].e)}</span></li>`).join('')}</ul>` : ''}</section>
      <section class="an-card w8"><h2>Web Vitals</h2><p class="an-sub">What visitors feel, measured with PerformanceObserver. Phones 75th percentile LCP ${mob ? mob.toFixed(2) + ' s' : '–'}, desktop ${dsk ? dsk.toFixed(2) + ' s' : '–'}.</p><div class="an-vit">${vitHtml}</div>${devVit}</section>
      <section class="an-card w4"><h2>Errors &amp; rage clicks</h2><p class="an-sub">JavaScript errors and frantic clicking, newest problems first.</p><ul class="an-list">${eg.slice(0, 5).map(x => `<li><span><b>${esc(x.m.length > 70 ? x.m.slice(0, 68) + '…' : x.m)}</b><small>${esc(x.w)} · last ${x.last ? fmtD(x.last) : '-'}</small></span><b>${nf(x.n)}</b></li>`).join('') || '<li><span>No errors in this selection</span><b>0</b></li>'}${liveErr.slice(0, 3).map(e => `<li><span><b>${esc(e.m || 'error')}</b><small>${esc(e.f || '')} · recorded in this browser</small></span><b>1</b></li>`).join('')}${rg.slice(0, 3).map(x => `<li><span><b>Rage clicks</b><small>${esc(x.m)}</small></span><b>${nf(x.n)}</b></li>`).join('')}</ul></section>
    </div>
    <p class="an-note">Tracker: ${cons ? 'analytics consent is ON in this browser, so real events are recorded below the sample line' : 'analytics consent is OFF in this browser: only anonymous counters are kept'}. Change it in <a href="#pixels" style="color:var(--brass-hi)">Connections &amp; pixels</a>. ${T.liveSessions().length} real sessions in this browser.</p>`;
  }

  /* ---------------- exports ---------------- */
  const BAN = window.BAN = { T, D, S, FD, esc, nf, eur, pc, cap, COL, $, $$, tip, median, pctile, pad, dstr, pdate, addD, diffD, today, fmtD, range, cur, prev, agg, bucket, lineChart, spark, donut, bars, barHtml, chipsHtml, csvText, download, toast, showTip, hideTip, views: {}, exports: {}, binders: {}, lastCsv: null, liveTick,
    rerender(){ ALL = null; render(); }, soft(){ render(); } };
  BAN.views.overview = overview;
  BAN.exports.overview = [['daily', 'Daily summary'], ['sources', 'Traffic sources'], ['pages', 'Pages'], ['funnel', 'Booking funnel'], ['offers', 'Pop-ups & offers'], ['campaigns', 'Revenue by campaign'], ['vitals', 'Web Vitals'], ['sessions', 'Sessions (filtered)']];
  BAN.exportRows = kind => {
    const r = range(), C = cur();
    if (kind === 'daily'){ const rows = [['date', 'sessions', 'visitors', 'bookings', 'revenue_eur', 'signups', 'sample']]; r.days.forEach(d => { const a = agg(C.filter(s => s.d === d)); rows.push([d, a.sessions, a.visitors, a.bookings, a.rev, a.signups, 'sample+live']); }); return rows; }
    if (kind === 'sources'){ const rows = [['source', 'sessions', 'bookings', 'revenue_eur']]; D.src.forEach((s, i) => { const L = C.filter(x => x.src === i); rows.push([D.srcLabel[i], L.length, L.filter(x => x.fun === 6).length, L.reduce((x, y) => x + y.rev, 0)]); }); return rows; }
    if (kind === 'pages'){ const rows = [['page', 'sessions_viewed', 'entry_sessions']]; D.pages.forEach((p, i) => rows.push([p, C.filter(s => s.pages >> i & 1).length, C.filter(s => s.entry === i).length])); return rows; }
    if (kind === 'funnel'){ const F = C.filter(s => s.fun >= 1), rows = [['step', 'sessions', 'dropoff_pct_from_previous']]; D.step.forEach((s, k) => { const n = F.filter(x => x.fun >= k + 1).length, p = k ? F.filter(x => x.fun >= k).length : n; rows.push([s, n, k && p ? ((1 - n / p) * 100).toFixed(1) : 0]); }); return rows; }
    if (kind === 'offers'){ const rows = [['offer', 'shown', 'closed', 'converted']]; D.offer.forEach((o, i) => { const L = C.filter(s => s.pop === i); rows.push([o, L.length, L.filter(s => s.popOut === 1).length, L.filter(s => s.popOut === 2).length]); }); return rows; }
    if (kind === 'campaigns'){ const rows = [['campaign', 'sessions', 'bookings', 'revenue_eur']]; D.camp.forEach((c, i) => { if (!i) return; const L = C.filter(s => s.camp === i); rows.push([c, L.length, L.filter(s => s.fun === 6).length, L.reduce((x, y) => x + y.rev, 0)]); }); return rows; }
    if (kind === 'vitals'){ const rows = [['metric', 'p75', 'good_share_pct', 'sessions']]; [['lcp_ms', 'lcp', 2500, 1], ['cls_x1000', 'cls', 100, 1], ['inp_ms', 'inp', 200, 1]].forEach(([n, f, g]) => { const v = C.map(s => s[f]).filter(x => x > 0); rows.push([n, pctile(v, .75), v.length ? (v.filter(x => x <= g).length / v.length * 100).toFixed(1) : 0, v.length]); }); return rows; }
    const rows = [['date', 'source', 'campaign', 'device', 'county', 'entry_page', 'pages', 'seconds', 'funnel_step', 'revenue_eur', 'signup', 'live']]; C.forEach(s => rows.push([s.d, D.srcLabel[s.src], D.camp[s.camp], D.dev[s.dev], D.county[s.cty] || '', D.pages[s.entry], s.pv, s.dur, s.fun, s.rev, s.signup >= 0 ? D.method[s.signup] : '', s.live ? 'live' : 'sample'])); return rows;
  };

  /* ---------------- render + events ---------------- */
  const host = () => $('#view');
  function animateKpis(){
    $$('[data-kpi]').forEach(el => { const to = +el.dataset.val, k = el.dataset.kpi, f = S.kfmt[k], from = (S.lastK && S.lastK[k]) || 0; (S.lastK = S.lastK || {})[k] = to;
      if (RM || from === to){ el.textContent = f(to); return; }
      const t0 = performance.now(); (function step(t){ const p = Math.min(1, (t - t0) / 650), e = 1 - Math.pow(1 - p, 3); el.textContent = f(from + (to - from) * e); if (p < 1) requestAnimationFrame(step); else el.textContent = f(to); })(t0); });
  }
  function render(){
    const h = host(); if (!h) return; const v = BAN.views[S.tab] || overview;
    const sy = scrollY; h.innerHTML = v(); if (BAN.binders[S.tab]) BAN.binders[S.tab](h);
    $('#viewTitle').textContent = { overview: 'Overview', cohorts: 'Cohorts & retention', team: 'Team insights', pixels: 'Connections & pixels' }[S.tab] || 'Analytics';
    document.title = $('#viewTitle').textContent + ' | Botanica analytics (Demo)';
    if (S.tab === 'overview') animateKpis();
    liveTick(); scrollTo(0, sy);
  }
  function toggleFilter(k, v){ if (S.filters[k] === v) delete S.filters[k]; else S.filters[k] = v; S.step = S.step; render(); }
  document.addEventListener('click', e => {
    const view = e.target.closest('#view'); if (!view) return;
    const f = e.target.closest('[data-f]'); if (f){ const [k, v] = f.dataset.f.split(':'); const val = isNaN(+v) ? v : +v; toggleFilter(k, val); return; }
    const u = e.target.closest('[data-unf]'); if (u){ delete S.filters[u.dataset.unf]; render(); return; }
    const p = e.target.closest('[data-preset]'); if (p){ S.preset = p.dataset.preset; if (S.preset === 'custom' && !S.from){ const r = range(); S.from = r.from; S.to = r.to; } render(); return; }
    const m = e.target.closest('[data-metric]'); if (m){ S.metric = m.dataset.metric === 'conv' ? 'sessions' : m.dataset.metric; render(); return; }
    const st = e.target.closest('[data-step]'); if (st){ const k = +st.dataset.step; S.step = S.step === k ? null : k; render(); return; }
    const a = e.target.closest('[data-act]'); if (a){ const act = a.dataset.act;
      if (act === 'clearf'){ S.filters = {}; render(); }
      else if (act === 'export'){ const kind = $('#anExp').value; download(`botanica-${S.tab}-${kind}-${today()}.csv`, (BAN.exportRows2 && BAN.exportRows2(S.tab, kind)) || BAN.exportRows(kind)); }
    }
  });
  document.addEventListener('change', e => {
    if (!e.target.closest('#view')) return;
    if (e.target.id === 'anCmp'){ S.compare = e.target.checked; render(); }
    else if (e.target.id === 'anFrom' || e.target.id === 'anTo'){ S[e.target.id === 'anFrom' ? 'from' : 'to'] = e.target.value; if (S.from && S.to) render(); }
  });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-f][tabindex]')){ e.preventDefault(); e.target.click(); } });
  // tooltips (data-tip) and line-chart crosshair
  document.addEventListener('mousemove', e => {
    const t = e.target.closest && e.target.closest('[data-hover]');
    if (t){ const svg = t.closest('svg'), c = charts[svg.dataset.chart]; if (c){ const b = svg.getBoundingClientRect(), sx = (e.clientX - b.left) / b.width * c.W, n = c.labels.length, i = Math.max(0, Math.min(n - 1, Math.round((sx - c.L) / (c.W - c.L - c.R) * (n - 1)))); const xh = svg.querySelector('.xh'); xh.setAttribute('x1', c.X(i)); xh.setAttribute('x2', c.X(i)); xh.setAttribute('visibility', 'visible');
        showTip(`<b>${esc(c.labels[i])}</b>` + c.series.map((s, k) => (s.v[i] == null ? '' : `<br>${s.dash ? 'Previous' : (c.series.length > 1 ? 'This period' : 'Value')}: ${esc(c.fmt(s.v[i]))}`)).join(''), e.clientX, e.clientY); return; } }
    const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el.dataset.tip, e.clientX, e.clientY); else hideTip();
  });
  document.addEventListener('mouseout', e => { if (!e.relatedTarget || !e.relatedTarget.closest) { hideTip(); return; } if (!e.relatedTarget.closest('[data-tip],[data-hover]')) hideTip(); const x = e.target.closest && e.target.closest('svg[data-chart]'); if (x && !(e.relatedTarget.closest && e.relatedTarget.closest('svg[data-chart]'))){ const xh = x.querySelector('.xh'); xh && xh.setAttribute('visibility', 'hidden'); } });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el){ const b = el.getBoundingClientRect(); showTip(el.dataset.tip, b.left + b.width / 2, b.top); } });
  document.addEventListener('focusout', hideTip);
  addEventListener('botanica:pixel-log', () => { if (S.tab === 'pixels' && BAN.pixelRefresh) BAN.pixelRefresh(); });
})();
