/* Botanica analytics (v8): Cohorts & retention tab + the shared client/visit data used by Team insights.
   Client history = the CRM visit log (localStorage "botanica.crm.v1", fictional sample) when it has enough visits; otherwise a deterministic
   SAMPLE client history is generated here (about 340 fictional clients over 13 months), clearly labelled. Channel and first-visit offer are not stored by
   the CRM yet, so they are assigned per client from a stable hash (sample). Live, they come from the booking's UTM/ref and the voucher or offer code used. */
(function(){
  'use strict';
  const B = window.BAN; if (!B) return;
  const { D, S, esc, nf, eur, pc, cap, COL, tip, median, addD, diffD, today, pdate, dstr } = B;
  let DATA = null;
  function rng(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
  const pickW = (r, w) => { let s = w.reduce((a, b) => a + b, 0), x = r() * s; for (let i = 0; i < w.length; i++){ x -= w[i]; if (x < 0) return i; } return w.length - 1; };
  const FIRST = ['Aoife', 'Ciara', 'Niamh', 'Sinead', 'Orla', 'Siobhan', 'Grainne', 'Roisin', 'Aisling', 'Eimear', 'Maeve', 'Clodagh', 'Deirdre', 'Fiona', 'Laura', 'Sarah', 'Emma', 'Katie', 'Megan', 'Lucy', 'Hannah', 'Chloe', 'Amy', 'Rachel', 'Caoimhe', 'Saoirse', 'Muireann', 'Tara', 'Nora', 'Jess'];
  const LAST = ['Murphy', 'Kelly', 'Byrne', 'Ryan', 'Walsh', "O'Brien", 'Doyle', 'McCarthy', 'Gallagher', 'Kavanagh', 'Brennan', 'Quinn', 'Lynch', 'Nolan', 'Daly', 'Farrell', 'Healy', 'Moran', 'Burke', 'Kearney'];
  const CATS = ['colour', 'balayage', 'cutting', 'styling', 'treatments'], CAT_L = { colour: 'Colour', balayage: 'Highlights & balayage', cutting: 'Cutting', styling: 'Styling', treatments: 'Treatments' };
  const PRICE = { colour: 75, balayage: 165, cutting: 52, styling: 38, treatments: 34 }, CADENCE = { colour: 6, balayage: 11, cutting: 7, styling: 9, treatments: 8 };
  const monthKey = d => d.slice(0, 7);
  const mIdx = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

  function generate(snap){
    const r = rng(77123), t = today(), staff = (snap.staff || []).filter(s => s.active !== false), visits = [], cl = [];
    const bias = {}; staff.forEach((s, i) => bias[s.id] = [.06, .02, .0, -.04, .03, -.02, .04, -.01, -.07][i % 9]);   // stable per-stylist retention differences (sample)
    for (let i = 0; i < 340; i++){
      const id = 'g' + (i + 1), start = addD(t, -Math.floor(Math.pow(r(), .8) * 395));
      const src = pickW(r, [14, 26, 24, 7, 6, 10, 5, 8]), disc = r() < (src === 2 || src === 3 ? .34 : .2);
      const cat = CATS[pickW(r, [30, 24, 26, 8, 12])], able = staff.filter(s => (s.cats || []).includes(cat)), st = able[Math.floor(r() * able.length)] || staff[0] || { id: 'x' };
      const loyal = r() < .78;
      let p = .62 + (src === 1 || src === 5 ? .06 : 0) + (src === 7 ? .09 : 0) + (src === 2 ? -.03 : 0) + (src === 3 ? -.09 : 0) + (disc ? -.12 : 0) + (bias[st.id] || 0);
      let d = start, k = 0;
      for (;;){
        const c = k && r() < .25 ? CATS[pickW(r, [30, 24, 26, 8, 12])] : cat, who = k && !loyal && r() < .5 ? (staff[Math.floor(r() * staff.length)] || st).id : st.id;
        visits.push({ c: id, date: d, st: who, cat: c, price: Math.round(PRICE[c] * (.85 + r() * .4) * (k === 0 && disc ? .9 : 1)), svc: '' });
        k++; if (r() > Math.pow(p, 1 + k * .08)) break;
        d = addD(d, Math.round(CADENCE[cat] * 7 * (.8 + r() * .5))); if (d > t) { visits.pop(); k--; break; }
      }
      if (!visits.some(v => v.c === id)) { visits.push({ c: id, date: start, st: st.id, cat, price: PRICE[cat], svc: '' }); }
      cl.push({ id, name: FIRST[Math.floor(r() * FIRST.length)] + ' ' + LAST[Math.floor(r() * LAST.length)], src, disc });
    }
    return { visits, clients: cl };
  }
  B.loadData = async () => {
    const api = window.SBAPI; let snap = { staff: [], services: [], clients: [], bookings: [], courses: [], sessions: [] };
    try { if (api) snap = Object.assign(snap, await api.snapshot()); } catch (e) {}
    let crm = null; try { crm = JSON.parse(localStorage.getItem('botanica.crm.v1') || 'null'); } catch (e) {}
    const svc = id => snap.services.find(s => s.id === id), t = today();
    let visits, clients, source;
    const done = crm && crm.visits ? crm.visits.filter(v => v.status === 'done' && v.date <= t) : [];
    if (done.length >= 120){
      source = 'CRM visit log';
      visits = done.map(v => ({ c: v.clientId, date: v.date, st: v.staffId, cat: (svc(v.serviceId) || {}).cat || 'cutting', price: +v.price || 0, svc: v.serviceId }));
      const seen = new Set(visits.map(v => v.c)); clients = snap.clients.filter(c => seen.has(c.id)).map(c => ({ id: c.id, name: c.name, src: pickW(rng(hash(c.id) * 1e6), [14, 26, 24, 7, 6, 10, 5, 8]), disc: hash(c.id + 'o') < .22 }));
    } else { source = 'generated sample'; const g = generate(snap); visits = g.visits; clients = g.clients; }
    const sb = id => snap.staff.find(s => s.id === id), by = {};
    visits.sort((a, b) => a.date < b.date ? -1 : 1).forEach(v => (by[v.c] = by[v.c] || []).push(v));
    const C = clients.filter(c => by[c.id]).map(c => {
      const vs = by[c.id], first = vs[0].date, last = vs[vs.length - 1].date, gaps = []; for (let i = 1; i < vs.length; i++) gaps.push(diffD(vs[i - 1].date, vs[i].date));
      const cnt = {}; vs.forEach(v => cnt[v.st] = (cnt[v.st] || 0) + 1); const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      const spend = vs.reduce((x, v) => x + v.price, 0), y12 = vs.filter(v => v.date >= addD(t, -365));
      return Object.assign(c, { vs, first, last, n: vs.length, spend, gaps, medGap: median(gaps), top, stylist: (sb(vs[0].st) || { name: vs[0].st }).name, topName: (sb(top) || { name: top }).name, cohort: monthKey(first), since: diffD(last, t), n12: y12.length, sp12: y12.reduce((x, v) => x + v.price, 0), onlyOne: vs.length >= 3 && Object.keys(cnt).length === 1 });
    });
    DATA = { snap, staff: snap.staff.slice().sort((a, b) => (a.order || 0) - (b.order || 0)), visits, clients: C, source, crm, t, sb };
    seg(DATA); return DATA;
  };
  B.data = () => DATA;
  function seg(d){ // RFM
    const sp = d.clients.map(c => c.sp12).filter(x => x > 0).sort((a, b) => a - b), q = p => sp[Math.floor(p * (sp.length - 1))] || 0, q1 = q(.33), q2 = q(.66);
    d.clients.forEach(c => {
      c.R = c.since <= 35 ? 5 : c.since <= 70 ? 4 : c.since <= 110 ? 3 : c.since <= 180 ? 2 : 1; c.Fq = c.n12 >= 6 ? 5 : c.n12 >= 4 ? 4 : c.n12 >= 3 ? 3 : c.n12 >= 2 ? 2 : 1; c.M = c.sp12 > q2 ? 3 : c.sp12 > q1 ? 2 : 1;
      c.seg = c.n === 1 && c.since <= 70 ? 'New' : c.R >= 4 && c.Fq >= 4 ? 'Champions' : c.R >= 3 && c.Fq >= 3 ? 'Loyal' : c.R >= 4 ? 'Promising' : c.R <= 2 && c.n >= 3 && c.since <= 365 ? 'At risk' : c.since > 365 || (c.R === 1 && c.n < 3) ? 'Lost' : 'Needs attention';
    });
  }
  const SEGS = ['Champions', 'Loyal', 'Promising', 'New', 'Needs attention', 'At risk', 'Lost'];
  const SEG_NOTE = { Champions: 'Came in the last 10 weeks and 4+ times this year', Loyal: 'Came in the last 16 weeks and 3+ times this year', Promising: 'Came recently, fewer visits so far', New: 'First visit within 10 weeks, one visit', 'Needs attention': 'Between visits, slipping', 'At risk': 'Used to come 3+ times, not seen for 16+ weeks', Lost: 'Not seen for a year, or one visit long ago' };

  /* client filter (shared chips) */
  const F = () => S.filters;
  function clients(skip){ const d = DATA; return d.clients.filter(c => (skip === 'src' || F().src == null || c.src === F().src) && (skip === 'stylist' || F().stylist == null || c.stylist === F().stylist) && (skip === 'seg' || F().seg == null || c.seg === F().seg) && (skip === 'cohort' || F().cohort == null || c.cohort === F().cohort) && (skip === 'disc' || F().disc == null || c.disc === !!F().disc)); }
  B.clientsF = clients;

  function cohortRows(list, mode){
    const t = today(), nowM = monthKey(t), months = []; for (let i = 11; i >= 0; i--){ const x = pdate(t); x.setDate(1); x.setMonth(x.getMonth() - i); months.push(dstr(x).slice(0, 7)); }
    return months.map(m => { const cs = list.filter(c => c.cohort === m), out = { m, n: cs.length, cells: [] };
      for (let k = 0; k <= 12; k++){
        if (mIdx(m, nowM) < k || !cs.length){ out.cells.push(null); continue; }
        let v; if (mode === 'active') v = cs.filter(c => k === 0 || c.vs.some(x => mIdx(m, monthKey(x.date)) === k)).length / cs.length * 100;
        else if (mode === 'rebooked') v = cs.filter(c => k === 0 || c.vs.some(x => mIdx(m, monthKey(x.date)) >= 1 && mIdx(m, monthKey(x.date)) <= k)).length / cs.length * 100;
        else v = cs.reduce((a, c) => a + c.vs.filter(x => mIdx(m, monthKey(x.date)) <= k).reduce((q, x) => q + x.price, 0), 0) / cs.length;
        out.cells.push({ v, k, cs: cs.filter(c => mode === 'revenue' ? true : k === 0 || (mode === 'active' ? c.vs.some(x => mIdx(m, monthKey(x.date)) === k) : c.vs.some(x => mIdx(m, monthKey(x.date)) >= 1 && mIdx(m, monthKey(x.date)) <= k))).length });
      } return out; });
  }
  const heatCol = (f) => { const a = Math.max(0, Math.min(1, f)); return `rgb(${Math.round(60 + a * 150)},${Math.round(90 + a * 76)},${Math.round(70 + a * 20)})`; };
  const mLabel = m => pdate(m + '-01').toLocaleDateString('en-IE', { month: 'short', year: '2-digit' });

  function view(){
    const d = DATA, t = d.t, list = clients(), U = S.ui; U.cm = U.cm || 'active'; U.cat = U.cat || 'colour';
    const rows = cohortRows(list, U.cm), maxRev = Math.max(1, ...rows.flatMap(r => r.cells.filter(Boolean).map(c => c.v)));
    const fmtC = v => U.cm === 'revenue' ? '€' + Math.round(v) : Math.round(v) + '%';
    const grid = `<div class="an-scroll"><table class="an-coh" aria-label="Cohort grid"><thead><tr><th class="rl">First visit</th><th>Clients</th>${[...Array(13)].map((_, k) => `<th>M${k}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th class="rl">${mLabel(r.m)}</th><th>${r.n}</th>${r.cells.map((c, k) => c ? `<td><button type="button" data-cell="${r.m}:${k}" style="background:${heatCol(U.cm === 'revenue' ? c.v / maxRev : c.v / 100)}"${tip(`<b>${mLabel(r.m)} cohort, month ${k}</b><br>${U.cm === 'revenue' ? eur(c.v) + ' per client so far' : Math.round(c.v) + '% of ' + r.n + ' clients (' + c.cs + ')'}<br>Click for the client list`)}>${fmtC(c.v)}</button></td>` : '<td class="na"></td>').join('')}</tr>`).join('')}</tbody></table></div>`;
    // LTV curves by first-visit quarter
    const qs = [[0, 2], [3, 5], [6, 8], [9, 11]].map(([a, b]) => ({ l: mLabel(rows[a].m) + ' to ' + mLabel(rows[b].m), ms: rows.slice(a, b + 1).map(r => r.m) }));
    const ltv = qs.map((q, i) => { const cs = list.filter(c => q.ms.includes(c.cohort)), v = []; for (let k = 0; k <= 12; k++){ const ok = cs.filter(c => mIdx(c.cohort, monthKey(t)) >= k); if (ok.length < 6) break; v.push(ok.reduce((a, c) => a + c.vs.filter(x => mIdx(c.cohort, monthKey(x.date)) <= k).reduce((p, x) => p + x.price, 0), 0) / ok.length); } return { v, c: COL[i], l: q.l, n: cs.length }; }).filter(s => s.v.length > 1);
    const ltvChart = B.lineChart('ltv', [...Array(13)].map((_, k) => 'M' + k), ltv.map(s => ({ v: s.v, c: s.c, w: 2.2 })), { h: 200, fmt: v => eur(v) + ' per client', axis: v => '€' + nf(v), label: 'Cumulative revenue per client by months since first visit' });
    // RFM
    const sv = SEGS.map(s => { const cs = clients('seg').filter(c => c.seg === s); return { s, n: cs.length, v: cs.reduce((a, c) => a + c.sp12, 0), avg: cs.length ? cs.reduce((a, c) => a + c.sp12, 0) / cs.length : 0 }; });
    const rfm = `<div class="an-scroll"><table class="tbl"><thead><tr><th>Segment</th><th class="n">Clients</th><th class="n">12-month spend</th><th class="n">Avg</th></tr></thead><tbody>${sv.map(x => `<tr data-f="seg:${esc(x.s)}" class="${F().seg === x.s ? 'on' : ''}" tabindex="0"${tip(`<b>${x.s}</b><br>${SEG_NOTE[x.s]}`)}><td>${x.s}</td><td class="n">${nf(x.n)}</td><td class="n">${eur(x.v)}</td><td class="n">${eur(x.avg)}</td></tr>`).join('')}</tbody></table></div><p class="an-note">R = days since last visit (35 / 70 / 110 / 180), F = visits in 12 months (2 / 3 / 4 / 6), M = spend in thirds. Rules are on the segment names; change them in <b>mod-cohorts.js</b>.</p>`;
    // interval per category
    const bins = [[0, 28, '≤4w'], [29, 42, '5-6w'], [43, 56, '7-8w'], [57, 70, '9-10w'], [71, 84, '11-12w'], [85, 112, '13-16w'], [113, 9999, '17w+']];
    const gaps = []; clients().forEach(c => { for (let i = 1; i < c.vs.length; i++) if (c.vs[i].cat === U.cat) gaps.push(diffD(c.vs[i - 1].date, c.vs[i].date)); });
    const hist = bins.map(b => gaps.filter(g => g >= b[0] && g <= b[1]).length), hm = Math.max(1, ...hist), med = median(gaps);
    const interval = `<div class="an-pills" role="group" aria-label="Service category">${CATS.map(c => `<button type="button" data-cat="${c}" aria-pressed="${U.cat === c}">${CAT_L[c]}</button>`).join('')}</div>${bins.map((b, i) => `<div class="an-row" style="cursor:default;grid-template-columns:54px 1fr auto"><span>${b[2]}</span><span class="tr"><i style="width:${hist[i] / hm * 100}%;background:${COL[3]}"></i></span><span class="nn">${pc(hist[i], gaps.length, 0)}</span></div>`).join('')}<p class="an-note">${gaps.length >= 15 ? `Typical wait between ${CAT_L[U.cat].toLowerCase()} visits: <b>${(med / 7).toFixed(1)} weeks</b> (median of ${nf(gaps.length)} gaps).` : 'Not enough repeat visits in this selection yet to say.'}</p>`;
    // churn / at-risk
    const risk = clients().filter(c => c.n >= 2 && c.since <= 365 && c.since > Math.max(c.medGap * 1.5, c.medGap + 21)).map(c => ({ c, ratio: c.since / c.medGap, val: Math.round(c.spend / c.n * Math.min(6, Math.max(1, 365 / c.medGap))) })).sort((a, b) => b.val - a.val);
    const riskHtml = `<div class="an-ok" style="border-color:var(--an-mid)"><b style="color:var(--bone)">The rule:</b> a client with 2+ visits is "at risk" when it has been more than 1.5 times her own usual gap (and at least 3 weeks beyond it) since her last visit, and less than a year. Value = average visit x visits she would normally make in a year (max 6). It is a nudge list, not a prediction.</div><p class="an-note"><b>${risk.length}</b> clients · about <b>${eur(risk.reduce((a, x) => a + x.val, 0))}</b> a year at stake</p><ul class="an-list">${risk.slice(0, 6).map(x => `<li><span><b>${esc(x.c.name)}</b><small>last seen ${x.c.since} days ago · usually every ${Math.round(x.c.medGap)} (${x.ratio.toFixed(1)}x) · ${esc(x.c.topName)}</small></span><b>${eur(x.val)}</b></li>`).join('') || '<li><span>Nobody is overdue in this selection</span><b>0</b></li>'}</ul><button type="button" class="an-btn sm" data-act2="risk-csv">Download the full at-risk list</button>`;
    // stylist cohorts
    const stl = d.staff.map(s => { const cs = clients('stylist').filter(c => c.vs[0].st === s.id), a90 = cs.filter(c => diffD(c.first, t) >= 90), a180 = cs.filter(c => diffD(c.first, t) >= 180); const r90 = a90.filter(c => c.vs.some(v => v !== c.vs[0] && diffD(c.first, v.date) <= 90)).length, r180 = a180.filter(c => c.vs.some(v => v !== c.vs[0] && diffD(c.first, v.date) <= 180)).length; return { s, n: cs.length, a90: a90.length, r90, a180: a180.length, r180, avg: cs.length ? cs.reduce((a, c) => a + c.n, 0) / cs.length : 0 }; });
    const stlHtml = `<div class="an-scroll"><table class="tbl"><thead><tr><th>Stylist</th><th class="n">New clients</th><th class="n">Back in 90 days</th><th class="n">Back in 180 days</th><th class="n">Visits each</th></tr></thead><tbody>${stl.map(x => `<tr data-f="stylist:${esc(x.s.name)}" class="${F().stylist === x.s.name ? 'on' : ''}" tabindex="0"><td>${esc(x.s.name)}</td><td class="n">${x.n}</td><td class="n">${x.a90 >= 12 ? pc(x.r90, x.a90, 0) : '<span style="color:var(--dk-sage)">not enough data</span>'}</td><td class="n">${x.a180 >= 12 ? pc(x.r180, x.a180, 0) : '<span style="color:var(--dk-sage)">not enough data</span>'}</td><td class="n">${x.n >= 8 ? x.avg.toFixed(1) : '–'}</td></tr>`).join('')}</tbody></table></div><p class="an-note">Share of each stylist's first-time clients who came back. Under 12 clients with enough history is shown as "not enough data".</p>`;
    // new vs returning revenue
    const nm = rows.map(r => r.m), nr = nm.map(m => { let a = 0, b = 0; d.visits.forEach(v => { if (monthKey(v.date) !== m) return; const c = d.clients.find(x => x.id === v.c); if (!c || !list.includes(c)) return; if (v === c.vs[0]) a += v.price; else b += v.price; }); return { m, a, b }; });
    const mx = Math.max(1, ...nr.map(x => x.a + x.b)), W = 720, H = 200;
    const nrSvg = `<svg class="an-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="New versus returning revenue by month">${nr.map((x, i) => { const bw = W / nr.length, ha = x.a / mx * (H - 40), hb = x.b / mx * (H - 40); return `<g${tip(`<b>${mLabel(x.m)}</b><br>New clients ${eur(x.a)}<br>Returning ${eur(x.b)}<br>${pc(x.b, x.a + x.b, 0)} from returning`)}><rect x="${i * bw + 8}" y="${H - 22 - hb - ha}" width="${bw - 16}" height="${ha}" fill="${COL[2]}" rx="3"/><rect x="${i * bw + 8}" y="${H - 22 - hb}" width="${bw - 16}" height="${hb}" fill="${COL[1]}" rx="3"/><text x="${i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${mLabel(x.m).slice(0, 3)}</text></g>`; }).join('')}</svg><div class="an-flex" style="gap:14px;font-size:12px;color:var(--dk-soft)"><span><i style="display:inline-block;width:10px;height:10px;background:${COL[1]};border-radius:2px"></i> Returning clients</span><span><i style="display:inline-block;width:10px;height:10px;background:${COL[2]};border-radius:2px"></i> New clients</span></div>`;
    // channel -> LTV
    const ch = D.src.map((_, i) => { const cs = clients('src').filter(c => c.src === i); return { i, l: D.srcLabel[i], n: cs.length, rep: cs.filter(c => c.n >= 2).length, avg: cs.length ? cs.reduce((a, c) => a + c.spend, 0) / cs.length : 0, vis: cs.length ? cs.reduce((a, c) => a + c.n, 0) / cs.length : 0 }; }).filter(x => x.n >= 5).sort((a, b) => b.avg - a.avg);
    const chHtml = B.bars(ch.map(x => ({ i: x.i, l: x.l, v: x.avg, n: eur(x.avg), t: `${x.n} clients · ${pc(x.rep, x.n, 0)} came back · ${x.vis.toFixed(1)} visits each · ${eur(x.avg)} lifetime so far` })), 'src', eur) + '<p class="an-note">Average spend per client since the first visit, by where they first came from. Click a channel to filter the cohort grid and every other panel.</p>';
    // offer cohort
    const od = [false, true].map(o => { const cs = clients('disc').filter(c => c.disc === o), a = cs.filter(c => diffD(c.first, t) >= 90); return { o, n: cs.length, rep: cs.filter(c => c.n >= 2).length, r90: a.filter(c => c.vs.some(v => v !== c.vs[0] && diffD(c.first, v.date) <= 90)).length, a: a.length, spend: cs.length ? cs.reduce((x, c) => x + c.spend, 0) / cs.length : 0, vis: cs.length ? cs.reduce((x, c) => x + c.n, 0) / cs.length : 0 }; });
    const gap = od[1].a >= 20 && od[0].a >= 20 ? (od[1].r90 / od[1].a - od[0].r90 / od[0].a) * 100 : null;
    const offHtml = `<div class="an-scroll"><table class="tbl"><thead><tr><th>First visit</th><th class="n">Clients</th><th class="n">Came back</th><th class="n">Back in 90 days</th><th class="n">Avg spend</th></tr></thead><tbody>${od.map(x => `<tr data-f="disc:${x.o ? 1 : 0}" class="${F().disc === x.o ? 'on' : ''}" tabindex="0"><td>${x.o ? 'Came with an offer' : 'Full price'}</td><td class="n">${x.n}</td><td class="n">${pc(x.rep, x.n, 0)}</td><td class="n">${x.a >= 12 ? pc(x.r90, x.a, 0) : '–'}</td><td class="n">${eur(x.spend)}</td></tr>`).join('')}</tbody></table></div><div class="${gap != null && gap < -8 ? 'an-warn' : 'an-ok'}">${gap == null ? 'Not enough clients with 90 days of history in this selection to compare.' : `Offer clients came back within 90 days ${Math.abs(gap).toFixed(0)} points ${gap < 0 ? 'less' : 'more'} often than full-price clients. ${Math.abs(gap) < 8 ? 'A gap this small can be chance with this many clients.' : gap < 0 ? 'Worth testing a second-visit nudge for offer clients.' : 'The offer is not buying one-off visits.'}`}</div>`;
    // funnel by segment (tracker sessions)
    const C = B.cur(), seg = [['New visitors', s => s.nw === 1, null], ['Returning visitors', s => s.nw === 0, null], ['Phone', s => s.dev === 0, ['dev', 0]], ['Desktop', s => s.dev === 1, ['dev', 1]], ...[1, 2, 5].map(i => [D.srcLabel[i], s => s.src === i, ['src', i]])];
    const fsHtml = `<div class="an-scroll"><table class="tbl"><thead><tr><th>Segment</th><th class="n">Started</th>${D.stepLabel.slice(1).map(s => `<th class="n">${s}</th>`).join('')}</tr></thead><tbody>${seg.map(([l, f, fl]) => { const L = C.filter(s => f(s) && s.fun >= 1), r = D.step.map((_, k) => L.filter(s => s.fun >= k + 1).length); return `<tr ${fl ? `data-f="${fl[0]}:${fl[1]}"` : ''} class="${fl && S.filters[fl[0]] === fl[1] ? 'on' : ''}" ${fl ? 'tabindex="0"' : ''}><td>${l}</td><td class="n">${nf(r[0])}</td>${r.slice(1).map(x => `<td class="n">${pc(x, r[0], 0)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
    const lab = d.source === 'CRM visit log' ? 'CRM visit log (fictional sample clients)' : 'generated sample clients';
    return `${B.barHtml({ range: false })}${B.chipsHtml()}
    <div class="an-ok" style="margin-top:0">Client history: <b>${lab}</b>, ${nf(d.clients.length)} clients, ${nf(d.visits.length)} visits. ${d.source === 'CRM visit log' ? '' : 'Open <a href="crm.html" style="color:var(--brass-hi)">Clients &amp; AI</a> once and this tab switches to the CRM visit log. '}Acquisition channel and first-visit offer are assigned per client as sample data until the booking form stores them.</div>
    <div class="an-grid">
      <section class="an-card w12"><h2>Retention cohorts <span class="an-sample">sample</span></h2><p class="an-sub">Clients grouped by the month of their first visit. Each cell: month 0 = first visit month. Click a cell for the clients in it. ${nf(list.length)} clients in this selection.</p>
        <div class="an-pills" role="group" aria-label="Grid measure">${[['active', 'Visited in month'], ['rebooked', 'Rebooked by month'], ['revenue', 'Revenue per client (cumulative)']].map(([k, l]) => `<button type="button" data-cm="${k}" aria-pressed="${U.cm === k}">${l}</button>`).join('')}</div>${grid}</section>
      <section class="an-card w6"><h2>Lifetime value curves</h2><p class="an-sub">Cumulative € per client by months since the first visit, grouped by quarter of first visit. Lines stop where fewer than 6 clients have that much history.</p>${ltv.length ? ltvChart : '<p class="an-note">Not enough history yet.</p>'}<div class="an-flex" style="gap:12px;font-size:12px;color:var(--dk-soft)">${ltv.map(s => `<span><i style="display:inline-block;width:10px;height:10px;background:${s.c};border-radius:2px"></i> ${esc(s.l)} (${s.n})</span>`).join('')}</div></section>
      <section class="an-card w6"><h2>New vs returning revenue</h2><p class="an-sub">What each month's takings came from.</p>${nrSvg}</section>
      <section class="an-card w6"><h2>Client segments (RFM)</h2><p class="an-sub">Recency, frequency, monetary. Click a segment to filter.</p>${rfm}</section>
      <section class="an-card w6"><h2>Who may be drifting away</h2>${riskHtml}</section>
      <section class="an-card w6"><h2>How often clients rebook</h2><p class="an-sub">Weeks between visits for the same kind of service.</p>${interval}</section>
      <section class="an-card w6"><h2>Which channels bring clients who come back</h2>${chHtml}</section>
      <section class="an-card w6"><h2>Stylist cohorts</h2>${stlHtml}</section>
      <section class="an-card w6"><h2>Do offer clients come back?</h2><p class="an-sub">First-visit offer or popup vs full price.</p>${offHtml}</section>
      <section class="an-card w12"><h2>Booking funnel by segment <span class="an-sample">sample</span></h2><p class="an-sub">Of the people who started a booking in the date range chosen on Overview (${B.range().n} days), how many reached each step.</p>${fsHtml}</section>
    </div>`;
  }
  function openCell(m, k){
    const U = S.ui, list = clients().filter(c => c.cohort === m && (U.cm === 'revenue' || k === 0 || (U.cm === 'active' ? c.vs.some(x => mIdx(m, monthKey(x.date)) === k) : c.vs.some(x => mIdx(m, monthKey(x.date)) >= 1 && mIdx(m, monthKey(x.date)) <= k))));
    const dlg = document.getElementById('anDlg');
    dlg.innerHTML = `<h2 id="anDlgT">${mLabel(m)} cohort, month ${k}</h2><p class="an-note">${list.length} clients ${U.cm === 'active' ? 'visited in this month' : U.cm === 'rebooked' ? 'had rebooked by this month' : 'in the cohort'} (sample names).</p><div class="an-scroll"><table class="tbl"><thead><tr><th>Client</th><th>First visit</th><th>Visits</th><th>Spent</th><th>Last seen</th><th>Stylist</th><th>Source</th></tr></thead><tbody>${list.sort((a, b) => b.spend - a.spend).map(c => `<tr><td>${esc(c.name)}</td><td>${c.first}</td><td>${c.n}</td><td>${eur(c.spend)}</td><td>${c.last}</td><td>${esc(c.stylist)}</td><td>${esc(D.srcLabel[c.src])}</td></tr>`).join('')}</tbody></table></div><p style="display:flex;gap:10px;margin:14px 0 0"><button type="button" class="an-btn pri sm" id="anDlgCsv">Download CSV</button><button type="button" class="an-btn sm" id="anDlgX">Close</button></p>`;
    dlg.showModal(); dlg.querySelector('#anDlgX').onclick = () => dlg.close();
    dlg.querySelector('#anDlgCsv').onclick = () => B.download(`botanica-cohort-${m}-m${k}.csv`, [['name', 'first_visit', 'visits', 'spent_eur', 'last_seen', 'stylist', 'source', 'sample'], ...list.map(c => [c.name, c.first, c.n, c.spend, c.last, c.stylist, D.srcLabel[c.src], 'sample'])]);
  }
  B.views.cohorts = view;
  B.nw = true; B.FD.nw = { l: v => v ? 'New visitors' : 'Returning visitors', t: (s, v) => s.nw === v };
  B.exports.cohorts = [['grid', 'Cohort grid (active)'], ['grid-rebooked', 'Cohort grid (rebooked)'], ['grid-revenue', 'Cohort grid (revenue)'], ['rfm', 'RFM segments'], ['clients', 'All clients (filtered)'], ['risk', 'At-risk clients']];
  B.exportRows2 = (tab, kind) => {
    if (tab !== 'cohorts') return null; const list = clients();
    if (kind.startsWith('grid')){ const m = kind === 'grid' ? 'active' : kind.slice(5); const rows = [['cohort', 'clients', ...[...Array(13)].map((_, k) => 'M' + k)]]; cohortRows(list, m).forEach(r => rows.push([r.m, r.n, ...r.cells.map(c => c ? Math.round(c.v * 10) / 10 : '')])); return rows; }
    if (kind === 'rfm') return [['segment', 'clients', 'spend_12m_eur'], ...SEGS.map(s => { const cs = clients('seg').filter(c => c.seg === s); return [s, cs.length, cs.reduce((a, c) => a + c.sp12, 0)]; })];
    if (kind === 'risk') return [['name', 'days_since_last', 'usual_gap_days', 'stylist'], ...list.filter(c => c.n >= 2 && c.since <= 365 && c.since > Math.max(c.medGap * 1.5, c.medGap + 21)).map(c => [c.name, c.since, Math.round(c.medGap), c.topName])];
    return [['name', 'first_visit', 'visits', 'spend_eur', 'last_seen', 'segment', 'stylist', 'source', 'first_visit_offer'], ...list.map(c => [c.name, c.first, c.n, c.spend, c.last, c.seg, c.stylist, D.srcLabel[c.src], c.disc ? 'yes' : 'no'])];
  };
  B.binders.cohorts = h => {
    h.onclick = h.onclick; // delegated handlers below
  };
  document.addEventListener('click', e => {
    if (S.tab !== 'cohorts') return;
    const c = e.target.closest('[data-cell]'); if (c){ const [m, k] = c.dataset.cell.split(':'); openCell(m, +k); return; }
    const cm = e.target.closest('[data-cm]'); if (cm){ S.ui.cm = cm.dataset.cm; B.soft(); return; }
    const ct = e.target.closest('[data-cat]'); if (ct){ S.ui.cat = ct.dataset.cat; B.soft(); return; }
    if (e.target.closest('[data-act2="risk-csv"]')) B.download('botanica-at-risk-clients.csv', B.exportRows2('cohorts', 'risk'));
  });
})();
