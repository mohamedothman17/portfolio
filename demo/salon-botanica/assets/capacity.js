/* Salon Botanica: full days. Warns when a day is full, notices when it keeps happening, and works out what to do about it from the salon's own diary.
   window.BotanicaCapacity = {
     noteUnmet({ date, serviceId, staffId, why })   booking page: a client looked and there was no time. No name, no phone, nothing personal.
     onlineClosed(date)                             true when the owner switched online booking off for that day
     load()                                         reads the diary and returns the full picture (see analyse)
     analyse(data, state, now)                      pure sums, no page needed. The tests recompute them.
     state() save(patch) reset()                    rules, the owner's own numbers, reminders she put off
   }
   Dashboard: finds the home view by itself and adds one card. capacity.html (data-page="capacity") gets the full page.
   Public pages: only noteUnmet() and the online switch run. No styles, no interface.
   Data (this browser): botanica.capacity.v1, botanica.unmet.v1, and settings.onlineClosed in the salon settings. LIVE: supabase/capacity.sql (not run).
   Honest by design: money comes only from bookings in the diary and prices on the menu. A search is not a booking, and the page says so. */
(function(){
  'use strict';
  if (window.BotanicaCapacity) return;
  const KEY = 'botanica.capacity.v1', UKEY = 'botanica.unmet.v1', GO = 'botanica.capacity.go';
  const page = document.body.dataset.page || '', desk = document.body.classList.contains('dash');
  const api = () => window.SBAPI, RL = () => window.BotanicaRoles;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const pISO = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addD = (s, n) => { const d = pISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const mins = t => { const p = String(t).split(':'); return +p[0] * 60 + +p[1]; };
  const clock = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const DK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], DN = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' };
  const dk = s => DK[pISO(s).getDay()], monday = s => addD(s, -((pISO(s).getDay() + 6) % 7));
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0), uniq = a => [...new Set(a)];

  /* ---------------- state ----------------
     null means "not known". The page asks for it and never fills it in. */
  const LAW = { wage: 14.94, prsi: 11.4, hol: 8 };
  const fresh = () => ({ v: 1,
    rules: { nearAt: 85, fullAt: 90, same: 3, of: 4, weekPct: 85, weeks: 3, minGap: 30, ahead: 14 },
    assume: { share: 50, fill: 50, yes: 25, bd: 30, dev: {}, vat: null, step: null, rise: 5, express: null, attach: 10, product: null,
      prsi: LAW.prsi, hol: LAW.hol, aWage: LAW.wage, aHours: 8, gWage: LAW.wage, gHours: 16, sWage: null, sHours: null, rent: null, eHours: 3, ePeople: 2, eWage: null, eOther: 0 },
    later: {}, seen: {} });
  function state(){ const f = fresh(), v = read(KEY, null); return v && v.v === 1 ? Object.assign(f, v, { rules: Object.assign(f.rules, v.rules), assume: Object.assign(f.assume, v.assume) }) : f; }
  function save(patch){ const s = state(); Object.keys(patch).forEach(k => { s[k] = Object.assign({}, s[k], patch[k]); }); write(KEY, s); return s; }

  /* ---------------- searches that found nothing ---------------- */
  const live = () => !!(api() && api().mode === 'supabase');
  // Not a full diary: the stylist is off, it is too late today, the service is longer than her day, or online booking is switched off.
  const NOTFULL = ['off', 'late', 'long', 'closed', 'none', 'phone', 'free'];
  function noteUnmet(o){
    o = o || {}; const date = String(o.date || ''), serviceId = String(o.serviceId || '').slice(0, 60), staffId = String(o.staffId || 'any').slice(0, 60), t = iso(new Date());
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date < t || !serviceId || NOTFULL.includes(o.why)) return false;
    // one visit counts once, however often she taps the same day
    const k = 'cap.u.' + date + serviceId + staffId; try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, '1'); } catch (e) {}
    if (live()){ try { api().client.rpc('note_unmet', { p_date: date, p_service: serviceId, p_staff: staffId }).then(() => {}, () => {}); } catch (e) {} return true; }
    const s = read(UKEY, null), rows = s && Array.isArray(s.rows) ? s.rows : [], from = addD(t, -90);
    rows.push({ at: new Date().toISOString().slice(0, 19), date, serviceId, staffId });
    return write(UKEY, { v: 1, rows: rows.filter(r => r && r.at >= from).slice(-2000) });
  }

  /* ---------------- the online switch (public side) ----------------
     api.js reads A.availability on every booking, so wrapping it here also stops the last step. The desk itself is never blocked. */
  let shutDays = [];
  const onlineClosed = d => shutDays.includes(d);
  function guardOnline(){
    const A = api(); if (!A || A._capGuard) return; A._capGuard = true;
    const pull = async () => { try { shutDays = (await A.settings()).onlineClosed || []; } catch (e) {} };
    const av = A.availability; A.availability = async function(s, st, d, o){ await pull(); return onlineClosed(d) ? [] : av.call(A, s, st, d, o); };
    if (A.diary){ const di = A.diary; A.diary = async function(s, n){ await pull(); const r = await di.call(A, s, n), day = r.day; r.day = (st, d) => { const x = day(st, d); return onlineClosed(d) && x.state !== 'closed' ? { state: 'phone', times: [] } : x; }; return r; }; }
  }

  /* ---------------- the sums ---------------- */
  // minutes covered by bookings inside her hours, and the gaps left
  function chair(h, list, from){
    const iv = list.map(b => [Math.max(h[0], mins(b.start)), Math.min(h[1], mins(b.start) + b.duration)]).filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0]);
    let booked = 0, cur = h[0]; const gaps = [], start = from == null ? h[0] : Math.max(h[0], from);
    const gap = (a, z) => { a = Math.max(a, start); if (z > a) gaps.push([a, z]); };
    iv.forEach(([a, z]) => { if (a > cur) gap(cur, a); if (z > cur){ booked += z - Math.max(a, cur); cur = z; } });
    if (h[1] > cur) gap(cur, h[1]);
    return { booked, gaps };
  }
  const devClass = s => /gloss|semi/i.test(s.name) ? 'gloss' : s.cat === 'balayage' ? 'light' : 'root';
  const DEV = { root: 35, gloss: 20, light: 0 };

  function analyse(D, S, now){
    const R = S.rules, A = S.assume, t = iso(now), nowMin = now.getHours() * 60 + now.getMinutes(), shut = (D.settings.closures || []).map(c => c.date);
    const svc = Object.fromEntries(D.services.map(s => [s.id, s])), staff = D.staff.filter(s => s.active !== false), stOf = Object.fromEntries(D.staff.map(s => [s.id, s]));
    const isCol = s => !!s && (s.cat === 'colour' || s.cat === 'balayage'), menu = D.services.filter(s => s.active !== false && s.bookable !== false);
    const colMin = Math.min(...menu.filter(isCol).map(s => s.duration).concat(1e4)), colourGap = colMin === 1e4 ? 60 : colMin;
    const by = {}; D.bookings.forEach(b => { (by[b.date] = by[b.date] || []).push(b); });
    const first = Object.keys(by).sort()[0] || null, online = D.settings.onlineClosed || [];
    function hours(st, d){ const sh = D.settings.salonHours[dk(d)], own = st.hours && st.hours[dk(d)]; if (!sh || !own || shut.includes(d) || (D.timeOff || []).some(x => x.staffId === st.id && d >= x.from && d <= x.to)) return null; const a = Math.max(mins(sh[0]), mins(own[0])), z = Math.min(mins(sh[1]), mins(own[1])); return z > a ? [a, z] : null; }
    function day(d){
      const past = d < t, today = d === t, rows = (by[d] || []).filter(b => b.status !== 'cancelled' && (past || b.status !== 'no-show'));
      const from = today ? Math.ceil((nowMin + 60) / 15) * 15 : null;
      const ppl = staff.map(s => ({ s, h: hours(s, d) })).filter(x => x.h).map(({ s, h }) => { const c = chair(h, rows.filter(b => b.staffId === s.id), from), av = h[1] - h[0], big = Math.max(0, ...c.gaps.map(g => g[1] - g[0]));
        return { id: s.id, name: s.name, role: s.role || '', h, avail: av, booked: c.booked, gaps: c.gaps, big, pct: c.booked / av, full: big < R.minGap, open: sum(c.gaps.filter(g => g[1] - g[0] >= R.minGap), g => g[1] - g[0]) }; });
      const avail = sum(ppl, p => p.avail), booked = sum(ppl, p => p.booked), pct = avail ? booked / avail : 0, end = Math.max(0, ...ppl.map(p => p.h[1]));
      const over = today && nowMin + 60 >= end, enough = !today || pct * 100 >= R.nearAt;
      let level = !ppl.length ? 'closed' : over ? 'over' : 'room';
      if (level === 'room' && enough){ if (ppl.every(p => p.full)) level = 'full'; else if (ppl.every(p => p.big < colourGap)) level = 'colour'; else if (pct * 100 >= R.nearAt) level = 'near'; }
      return { date: d, dk: dk(d), ppl, avail, booked, pct, level, wasFull: ppl.length > 0 && (pct * 100 >= R.fullAt || ppl.every(p => p.full)), online: !online.includes(d), n: rows.length };
    }
    const next = []; for (let i = 0; i <= R.ahead; i++){ const x = day(addD(t, i)); if (x.ppl.length && x.level !== 'over') next.push(x); }
    const past = []; if (first) for (let d = addD(t, -1), k = 0; d >= first && k < 120; d = addD(d, -1), k++){ const x = day(d); if (x.ppl.length) past.push(x); } // newest first

    /* the same weekday, again and again */
    const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(k => { const occ = past.filter(x => x.dk === k).slice(0, R.of), full = occ.filter(x => x.wasFull), av = sum(occ, x => x.avail);
      return { dk: k, name: DN[k], occ, full, enough: occ.length >= R.same, hit: full.length >= R.same, pct: av ? sum(occ, x => x.booked) / av : 0, free: occ.length ? sum(occ, x => sum(x.ppl, p => p.open)) / occ.length : 0 }; }).filter(w => w.occ.length || D.settings.salonHours[w.dk]);
    /* whole weeks: only complete ones the diary covers from their first open day */
    const weeks = []; for (let w = addD(monday(t), -7), k = 0; first && k < R.weeks; w = addD(w, -7), k++){ let open = 0, seen = 0, av = 0, bk = 0; for (let i = 0; i < 7; i++){ const x = addD(w, i), p = past.find(z => z.date === x); if (p){ seen++; av += p.avail; bk += p.booked; } if (staff.some(s => hours(s, x))) open++; } if (open && seen === open) weeks.push({ from: w, pct: av ? bk / av : 0 }); }
    const weeksEnough = weeks.length >= R.weeks, weeksHit = weeksEnough && weeks.every(w => w.pct * 100 >= R.weekPct);

    /* is it the salon, or one person's diary? */
    const recent = past.filter(x => x.date >= addD(t, -28)), per = staff.map(s => { const r = recent.map(x => x.ppl.find(p => p.id === s.id)).filter(Boolean), av = sum(r, p => p.avail); return { id: s.id, name: s.name, role: s.role || '', days: r.length, avail: av, booked: sum(r, p => p.booked), pct: av ? sum(r, p => p.booked) / av : 0 }; }).filter(p => p.days);
    const hot = per.filter(p => p.days >= 5 && p.pct * 100 >= R.fullAt), rest = per.filter(p => !hot.includes(p)), restPct = sum(rest, p => p.avail) ? sum(rest, p => p.booked) / sum(rest, p => p.avail) : 0;
    const oneDiary = hot.length > 0 && hot.length <= Math.max(1, Math.floor(per.length / 3)) && rest.length > 0 && restPct < .75;

    /* the day all the ideas are worked out for */
    const cand = week.filter(w => w.occ.length), focus = cand.slice().sort((a, b) => (b.hit - a.hit) || (b.hit && a.hit ? b.full.length - a.full.length : 0) || b.pct - a.pct)[0] || null;
    const ready = !!focus && focus.enough && past.length >= 8, n = focus ? focus.occ.length : 0, fd = focus ? focus.occ.map(x => x.date) : [];
    const ok = b => b.status !== 'cancelled' && b.status !== 'no-show', fRows = fd.flatMap(d => (by[d] || [])), fLive = fRows.filter(b => ok(b) && svc[b.serviceId]);
    const priced = l => l.filter(b => b.price != null && b.duration > 0), perHour = l => { const p = priced(l), m = sum(p, b => b.duration); return m ? sum(p, b => b.price) / m * 60 : 0; };
    const allLive = recent.flatMap(x => (by[x.date] || [])).filter(b => ok(b) && svc[b.serviceId]);
    const smart = D.smart || {}, vat = A.vat != null ? A.vat : smart.vat != null ? smart.vat : 9, prod = smart.prod || {}, ap = priced(allLive);
    const cphNet = sum(ap, b => b.price) / (1 + vat / 100), cphProd = sum(ap, b => prod[svc[b.serviceId].cat] || 0), cphHours = sum(ap, b => b.duration) / 60, left = cphHours ? (cphNet - cphProd) / cphHours : 0;
    const avgP = l => { const p = priced(l); return p.length ? sum(p, b => b.price) / p.length : 0; }, avgM = l => l.length ? sum(l, b => b.duration) / l.length : 0;

    /* people we could not serve: only what was written down */
    const waiting = (D.waitlist || []).filter(w => w.status === 'waiting' && w.to >= t), catLive = c => { const l = allLive.filter(b => svc[b.serviceId].cat === c); return l.length ? l : D.services.filter(s => s.cat === c && s.price != null && s.active !== false).map(s => ({ price: s.price, duration: s.duration })); };
    const wl = waiting.map(w => { const s = w.serviceId && svc[w.serviceId], l = s ? [{ price: s.price, duration: s.duration }] : catLive(w.cat); return { cat: w.cat, staffId: w.staffId, mins: avgM(l), eur: avgP(l), sample: !!w.sample, focus: !!focus && (() => { for (let d = w.from > t ? w.from : t, i = 0; d <= w.to && i < 60; d = addD(d, 1), i++) if (dk(d) === focus.dk) return true; return false; })() }; });
    const un = (D.unmet || []).filter(u => u && u.at >= addD(t, -28) && svc[u.serviceId]), cnt = (l, f) => Object.entries(l.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]);
    const demand = { waiting: wl.length, waitSample: wl.length > 0 && wl.every(w => w.sample), waitMins: sum(wl, w => w.mins), waitEur: sum(wl, w => w.eur), waitFocus: wl.filter(w => w.focus).length,
      looks: un.length, lookMins: sum(un, u => svc[u.serviceId].duration), lookEur: sum(un, u => svc[u.serviceId].price || 0), named: un.filter(u => u.staffId && u.staffId !== 'any').length, byDay: cnt(un, u => dk(u.date)), bySvc: cnt(un, u => u.serviceId), byStaff: cnt(un.filter(u => u.staffId && u.staffId !== 'any'), u => u.staffId) };

    /* ---------------- ideas ---------------- */
    const sols = [], cash = v => ({ eur: v }), sh = A.share / 100, add = o => sols.push(Object.assign({ gain: 0, freed: 0, ok: true }, o));
    const dev = s => A.dev[s.id] != null ? +A.dev[s.id] : isCol(s) ? DEV[devClass(s)] : 0;
    const bdSvc = menu.filter(s => /blow ?-?dry/i.test(s.name) && s.cat === 'styling' && s.price != null && !/junior/i.test(s.name)).sort((a, b) => a.duration - b.duration || b.price - a.price)[0];
    const cutSvc = svc['cut-wcb'] && svc['cut-wcb'].price != null ? svc['cut-wcb'] : menu.filter(s => s.cat === 'cutting' && s.price != null && s.duration >= 30).sort((a, b) => a.duration - b.duration)[0];
    const quiet = week.filter(w => w !== focus && w.enough && w.pct < .7).sort((a, b) => a.pct - b.pct), junior = staff.filter(s => /junior|apprentice/i.test(s.role || '')).map(s => s.id);
    const cost = w => w == null ? null : w * (1 + A.hol / 100) * (1 + A.prsi / 100), aCost = cost(A.aWage);
    if (ready){
      const F = focus.name, colF = fLive.filter(b => isCol(svc[b.serviceId])), colBd = colF.filter(b => /blow ?-?dry/i.test(svc[b.serviceId].name)), dayRate = perHour(fLive);
      { const need = hot[0]; if (need) add({ id: 'share', ok: oneDiary, why: 'The others are nearly as full, so there is no diary to share into.', who: need.name, fast: 3, cost: 3, undo: 3, freed: Math.max(0, need.booked - need.avail * .8) / Math.max(1, new Set(recent.map(x => monday(x.date))).size), room: rest.slice().sort((a, b) => a.pct - b.pct)[0],
        gain: 0, math: [[`${need.name}, last ${need.days} working days`, pct(need.pct) + ' booked'], [`Everyone else, same weeks`, pct(restPct) + ' booked'], [`Hours free with the others`, hrs(sum(rest, p => p.avail - p.booked)) + ' in total']] }); }
      { // small gaps: only the ones too short to sell on their own
        const need = cutSvc ? cutSvc.duration : 45; let k = 0, scrap = 0; focus.occ.forEach(x => x.ppl.forEach(p => { const g = p.gaps.map(a => a[1] - a[0]); if (Math.max(0, ...g) >= need) return; const m = sum(g, a => a); scrap += m; k += Math.floor(m / need); }));
        add({ id: 'gaps', ok: k >= 1, why: `Your ${F} gaps are few, or long enough to sell as they are.`, fast: 3, cost: 3, undo: 3, freed: k * need / n, gain: cutSvc ? k * cutSvc.price / n : 0, k, need,
          math: [[`Gaps too short for a cut, last ${n} ${F}s`, hrs(scrap)], [`${cutSvc ? cutSvc.name : 'A cut'} needs`, need + ' min'], [`Extra visits if each stylist's gaps sat together`, `${k} in ${n} ${F}s`]].concat(cutSvc ? [[`At your menu price of ${eur2(cutSvc.price)}`, eur(k * cutSvc.price / n) + ` a ${F}`, 1]] : []) }); }
      { // cancellations and no-shows whose time was not sold again
        const lost = fRows.filter(b => (b.status === 'no-show' || b.status === 'cancelled') && !fRows.some(o => o !== b && ok(o) && o.staffId === b.staffId && o.date === b.date && mins(o.start) < mins(b.start) + b.duration && mins(b.start) < mins(o.start) + o.duration)), v = sum(lost, b => b.price || 0);
        add({ id: 'cancel', ok: lost.length > 0, why: `No empty chairs from cancellations or no-shows on your last ${n} ${F}s. Well done.`, fast: 3, cost: 3, undo: 3, freed: sum(lost, b => b.duration) * A.fill / 100 / n, gain: v * A.fill / 100 / n, lost: lost.length,
          math: [[`No-shows and cancellations not refilled, last ${n} ${F}s`, String(lost.length)], ['Chair time left empty', hrs(sum(lost, b => b.duration))], ['What was booked in those slots', eur(v), 1], ['Share the waitlist would fill', '', 0, 'fill'], [`Saved on a ${F}`, `${eur(v)} x ${A.fill}% / ${n} = ${eur(v * A.fill / 100 / n)}`, 1]] }); }
      { // colour develops, the stylist waits
        const len = bdSvc ? bdSvc.duration : 30, w = colF.filter(b => dev(svc[b.serviceId]) >= len).length, blank = colF.filter(b => dev(svc[b.serviceId]) === 0).length, x = Math.floor(w * sh);
        add({ id: 'develop', ok: x >= 1 && !!bdSvc, why: blank ? 'Type how long your highlights and balayage develop in the service table below. Without that we count nothing.' : `No colour on a ${F} develops long enough for a ${len} minute visit.`, fast: 2, cost: 3, undo: 3, freed: x * len / n, gain: bdSvc ? x * bdSvc.price / n : 0, len,
          math: [[`Colour visits on your last ${n} ${F}s`, String(colF.length)], [`Of those, develop for ${len} minutes or more`, String(w)], ['Share you could really use', '', 0, 'share'], [`Extra ${bdSvc ? bdSvc.name.split(',')[0].toLowerCase() : 'visit'}s`, `${x} in ${n} ${F}s`]].concat(bdSvc ? [[`At ${eur2(bdSvc.price)} each`, eur(x * bdSvc.price / n) + ` a ${F}`, 1]] : []).concat(blank ? [[`Left out: develop time not typed in`, `${blank} visits`]] : []) }); }
      { // the hairdryer
        const l = colBd.filter(b => !junior.includes(b.staffId)), freed = l.length * A.bd, am = avgM(l) - A.bd, x = am > 0 ? Math.floor(freed * sh / am) : 0, ap2 = avgP(l), j = focus.occ.flatMap(o => o.ppl.filter(p => junior.includes(p.id))), jFree = sum(j, p => p.open) / n, dry = (l.length + x) * A.bd / 60 / n, has = j.length > 0 && jFree >= dry * 60, wage = has ? 0 : dry * aCost;
        add({ id: 'dryer', ok: x >= 1, why: `Not enough colour with a blow-dry on a ${F} to free a whole extra colour.`, fast: 2, cost: has ? 3 : 1, undo: 3, freed: freed / n, gain: x * ap2 / n - wage, has, dry, helper: j.length ? stOf[j[0].id].name : '',
          math: [[`Colours with a blow-dry by your seniors, last ${n} ${F}s`, String(l.length)], ['Minutes of blow-dry in each', '', 0, 'bd'], ['Senior time spent holding a hairdryer', hrs(freed)], ['Share you could really use', '', 0, 'share'], [`Extra colours that fit (${Math.round(am)} min each without the blow-dry)`, `${x} in ${n} ${F}s`], ['Average price of those colours', eur2(ap2), 1]]
            .concat(has ? [[`${stOf[j[0].id].name} already has the time on a ${F}`, hrs(jFree) + ' free']] : [[`Someone to dry, ${r1(dry)} h a ${F} at ${eur2(aCost)} an hour with holiday pay and PRSI`, '- ' + eur(wage), 1]]).concat([[`Left on a ${F}`, `${eur(x * ap2 / n)} - ${eur(wage)} = ${eur(x * ap2 / n - wage)}`, 1]]) }); }
      { // the next visit goes to a quiet day
        const later = new Set(D.bookings.filter(b => b.date >= t && ok(b)).map(b => b.clientId)), c = uniq(fLive.filter(b => b.clientId && !later.has(b.clientId)).map(b => b.clientId)).length, m = avgM(fLive), q = quiet[0], x = c * A.yes / 100 / n;
        add({ id: 'steer', ok: !!q && c >= 1, why: q ? `Everyone from your last ${n} ${F}s already has a next visit booked.` : 'You have no quiet day to send anyone to. Every open day is over 70% booked, or we have not seen enough of it.', fast: 3, cost: 3, undo: 3, freed: x * m, gain: x * m / 60 * dayRate, q,
          math: q ? [[`${F} clients with no next visit booked, last ${n} ${F}s`, String(c)], ['Share who say yes to another day', '', 0, 'yes'], [`Average visit`, Math.round(m) + ' min'], [`${F} time it opens up`, `${hrs(x * m)} a ${F}`], [`Room on a ${q.name}`, `${hrs(q.free)} free, ${pct(q.pct)} booked`], [`That ${F} time, sold at your ${F} average of ${eur(dayRate)} an hour`, eur(x * m / 60 * dayRate) + ` a ${F}`, 1]] : [] }); }
      { // colour without the blow-dry
        const g = Object.entries(colBd.filter(b => svc[b.serviceId].cat === 'colour' && !/\bcut\b/i.test(svc[b.serviceId].name)).reduce((o, b) => { o[b.serviceId] = (o[b.serviceId] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1])[0], s = g && svc[g[0]], T2 = s ? s.duration - A.bd : 0;
        if (s && s.price != null && T2 > 0){ const same = s.price * T2 / s.duration, p = A.express != null ? A.express : r2(s.price - 15), c = g[1] * A.yes / 100 / n, back = c * A.bd, val = c * (p - s.price) + back / 60 * dayRate;
          add({ id: 'express', ok: p > same && back >= 10, why: p <= same ? `At ${eur2(p)} you would earn less an hour than now. It needs to be over ${eur2(same)}.` : `Too few ${F} visits for this to matter yet.`, fast: 2, cost: 3, undo: 3, freed: back, gain: val, s, p, T2, same,
            math: [[`${s.name}`, `${s.duration} min, ${eur2(s.price)} = ${eur(s.price / s.duration * 60)} an hour`, 1], [`Same colour, no blow-dry`, `${T2} min`], ['Your price for it', '', 1, 'express', p], ['What that earns', `${eur(p / T2 * 60)} an hour`, 1], ['Lowest price that still matches today', eur2(same), 1], ['Share who would take it', '', 0, 'yes'], [`Time back on a ${F}`, Math.round(back) + ' min'], [`After the lower price, if that time sells`, eur(val) + ` a ${F}`, 1]] }); } else add({ id: 'express', ok: false, why: `No colour with a blow-dry on your last ${n} ${F}s.`, fast: 2, cost: 3, undo: 3, math: [] }); }
      { // the cut inside a colour
        const pairs = D.services.filter(s => s.withCut && svc[s.withCut] && s.price != null && svc[s.withCut].price != null).map(s => ({ s, c: svc[s.withCut], d: r2(svc[s.withCut].price - s.price) })), ids = Object.fromEntries(pairs.map(p => [p.c.id, p])), l = allLive.filter(b => ids[b.serviceId]), wk = Math.max(1, new Set(recent.map(x => monday(x.date))).size), ds = l.map(b => ids[b.serviceId].d).sort((a, b) => a - b), now2 = ds.length ? ds[Math.floor(ds.length / 2)] : 0, step = A.step != null ? A.step : now2 + 10, v = sum(l, b => Math.max(0, step - ids[b.serviceId].d));
        add({ id: 'cutstep', money: 1, ok: l.length >= 2 && !!cutSvc && now2 < cutSvc.price / 2, why: 'The cut added to your colours is priced close to a cut on its own.', fast: 3, cost: 3, undo: 2, gain: v / Math.max(1, recent.length), now2, step, wk,
          math: cutSvc ? [[`${cutSvc.name}, on its own`, eur2(cutSvc.price), 1], ['The same cut added to a colour', '+ ' + eur2(now2), 1], [`Colours with a cut in the last ${recent.length} open days`, String(l.length)], ['If the cut were priced at', '', 1, 'step', step], ['Extra over those days', eur(v), 1]] : [] }); }
      { // what the busy day is spent on
        const g = {}; priced(fLive).forEach(b => { const o = g[b.serviceId] = g[b.serviceId] || { s: svc[b.serviceId], n: 0, m: 0, e: 0 }; o.n++; o.m += b.duration; o.e += b.price; }); const l = Object.values(g).map(o => Object.assign(o, { r: o.e / o.m * 60 })).sort((a, b) => a.r - b.r), low = l.filter(o => o.r < dayRate * .85), m = sum(low, o => o.m), v = sum(low, o => (dayRate - o.r) * o.m / 60) * sh / n;
        add({ id: 'peak', money: 1, ok: low.length > 0 && m / n >= 45 && quiet.length > 0, why: quiet.length ? `Everything you do on a ${F} earns about the same an hour.` : 'There is no quiet day to move the lower-earning work to.', fast: 2, cost: 3, undo: 2, freed: m * sh / n, gain: v, low, q: quiet[0],
          math: [[`Your average ${F} hour in the chair`, eur(dayRate), 1]].concat(low.slice(0, 3).map(o => [o.s.name + `, ${o.n} in ${n} ${F}s`, eur(o.r) + ' an hour', 1])).concat([['Time on work at least 15% below your average', hrs(m / n) + ` a ${F}`], ['Share you could move', '', 0, 'share'], [`Gained by selling that time at your average`, eur(v) + ` a ${F}`, 1]]) }); }
      { // price
        const hit = focus.hit || weeksHit, rev = sum(priced(fLive), b => b.price) / n, r = A.rise / 100, lose = r > 0 ? Math.floor((1 + r) / r + 1e-9) : 0;
        add({ id: 'price', money: 1, ok: hit && r > 0, why: hit ? 'Type a rise above 0% to see the sum.' : `Not yet. Raise when a day is full ${R.same} of the last ${R.of} times. ${F} was full ${focus.full.length} of ${n}.`, fast: 3, cost: 3, undo: 1, gain: rev * r, lose,
          math: [[`Booked on an average ${F}, at menu prices`, eur(rev), 1], [`Raise ${F} prices by`, '', 1, 'rise'], [`The same clients would bring`, '+ ' + eur(rev * r) + ` a ${F}`, 1]].concat(lose ? [[`You could lose 1 visit in ${lose} and still take the same`, `${r1(fLive.length / n)} visits a ${F}`, 1]] : []) }); }
      { // late evening
        const w = A.eWage != null ? A.eWage : A.aWage, c = cost(w) * A.eHours * A.ePeople + (+A.eOther || 0), cap = A.eHours * A.ePeople, be = left > 0 ? c / left : null, prev = week[(week.indexOf(focus) + week.length - 1) % week.length], known = demand.waiting + demand.looks > 0;
        add({ id: 'evening', ok: (focus.hit || weeksHit) && be != null && be < cap, why: be != null && be >= cap ? 'At these costs a late evening cannot pay for itself.' : `Not yet. Open more hours when ${F}s are full ${R.same} times in ${R.of}.`, fast: 2, cost: 1, undo: 2, freed: cap * 60, gain: be != null ? (cap * sh - be) * left : 0, be, cap, prev, known,
          math: [['Hours open', '', 0, 'eHours'], ['Stylists in', '', 0, 'ePeople'], ['Pay an hour', '', 1, 'eWage', w], ['Heat, light, reception', '', 1, 'eOther'], ['The evening costs, with holiday pay and PRSI', eur(c), 1], ['A booked hour leaves you, after VAT and product', eur2(left), 1], ['Booked hours needed to cover it', be == null ? 'not known' : `${r1(be)} of ${cap}`]] }); }
      { // when no chair is free
        const p = A.product != null ? A.product : D.shopMedian, v = fLive.length / n, x = v * A.attach / 100, seats = sum(D.sessions.filter(s => s.date >= t && s.date <= addD(t, 60)), s => Math.max(0, s.seats - D.enrolments.filter(e => e.sessionId === s.id && !['declined', 'cancelled'].includes(e.status)).length));
        add({ id: 'nochair', money: 1, ok: p != null || seats > 0, why: 'Add a product price below and we can work this out.', fast: 2, cost: 2, undo: 3, gain: p != null ? x * p : 0, seats,
          math: [[`Clients on an average ${F}`, r1(v)], ['Share who take one product home', '', 1, 'attach'], ['Price of that product', '', 1, 'product', p]].concat(p != null ? [[`Sales on a ${F}, before the cost of the product`, eur(x * p), 1]] : []).concat([['Seats still open on your courses, next 60 days', String(seats)]]) }); }
    }
    sols.forEach(s => { s.score = s.fast + s.cost + s.undo; }); sols.sort((a, b) => (b.ok - a.ok) || b.score - a.score || b.gain - a.gain || b.freed - a.freed);
    const top = sols.filter(s => s.ok && s.id !== 'share').sort((a, b) => b.gain - a.gain)[0]; if (top && top.gain > 0) top.big = true;

    /* a new pair of hands: the hours each one must fill */
    const staffWeek = (() => { const l = staff.map(s => sum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], k => { const a = D.settings.salonHours[k], b = s.hours && s.hours[k]; return a && b ? Math.max(0, Math.min(mins(a[1]), mins(b[1])) - Math.max(mins(a[0]), mins(b[0]))) / 60 : 0; })).filter(x => x > 0); return l.length ? Math.round(sum(l, x => x) / l.length) : 0; })();
    const opt = (id, h, w, floor) => { const c = cost(w) * h; return { id, h, w, floor, cost: c, be: left > 0 ? c / left : null }; }, sW = A.sWage != null ? A.sWage : LAW.wage, sH = A.sHours != null ? A.sHours : staffWeek;
    const hire = [opt('assistant', A.aHours, A.aWage), opt('graduate', A.gHours, A.gWage), opt('stylist', sH, sW, A.sWage == null), { id: 'rent', cost: A.rent, be: A.rent != null && left > 0 ? A.rent / left : null }];
    const freeWeek = recent.length ? sum(recent, x => sum(x.ppl, p => p.open)) / Math.max(1, new Set(recent.map(x => monday(x.date))).size) / 60 : 0, seenWeek = demand.waitMins / 60 + demand.lookMins / 60 / 4;
    const need = hire[2].be;
    const verdict = !ready ? 'early' : oneDiary ? 'share' : weeksHit ? (need != null && seenWeek >= need ? 'yes' : 'proof') : focus.hit ? 'day' : 'no';
    const graduates = D.enrolments.filter(e => e.status === 'confirmed').length;
    const table = D.services.filter(s => s.price != null && s.duration >= 30 && s.active !== false && s.cat !== 'addons').map(s => ({ s, r: s.price / s.duration * 60, dev: dev(s), col: isCol(s), hr: s.duration - dev(s) > 0 ? s.price / (s.duration - dev(s)) * 60 : null })).sort((a, b) => b.r - a.r);
    const alerts = next.filter(x => ['full', 'colour', 'near'].includes(x.level)), sample = D.bookings.length > 0 && D.bookings.filter(b => b.sample).length / D.bookings.length > .5;
    return { t, first, next, past, week, weeks, weeksEnough, weeksHit, per, hot, rest, restPct, oneDiary, focus, ready, n, demand, sols, hire, verdict, left, cphHours, vat, freeWeek, seenWeek, graduates, table, alerts, sample, colourGap, quiet, svc, stOf, onlineShut: online, days: past.length };
  }

  /* ---------------- words and numbers ---------------- */
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  const eur = v => (v < -.5 ? '-' : '') + '€' + Math.round(Math.abs(v)).toLocaleString('en-IE'), eur2 = v => '€' + (Math.round(v * 100) / 100).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const pct = v => Math.round(v * 100) + '%';
  function hrs(m){ m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + pad(m % 60) + ' min' : ''); }
  const dLong = d => pISO(d).toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' }), dShort = d => pISO(d).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });
  const nameDay = (d, t) => d === t ? 'Today' : d === addD(t, 1) ? 'Tomorrow' : dLong(d);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  /* ---------------- reading the diary ---------------- */
  async function load(){
    const A = api(), D = await A.snapshot();
    D.sessions = D.sessions || []; D.enrolments = D.enrolments || []; D.timeOff = D.timeOff || [];
    D.staff.sort((a, b) => (a.order || 0) - (b.order || 0));
    if (A.mode === 'supabase'){
      const g = async (tb, f) => { try { const r = await f(A.client.from(tb)); return r.error ? [] : r.data; } catch (e) { return []; } };
      D.waitlist = (await g('waitlist', q => q.select('*').eq('status', 'waiting'))).map(w => ({ cat: w.category, serviceId: w.service_id, staffId: w.staff_id || 'any', from: w.date_from, to: w.date_to, status: w.status }));
      D.unmet = (await g('unmet_searches', q => q.select('*').gte('at', addD(iso(new Date()), -28)))).map(u => ({ at: u.at, date: u.date, serviceId: u.service_id, staffId: u.staff_id }));
    } else { const c = read('botanica.crm.v1', {}), u = read(UKEY, {}); D.waitlist = Array.isArray(c.waitlist) ? c.waitlist : []; D.unmet = Array.isArray(u.rows) ? u.rows : []; }
    const sp = (read('botanica.smart.v1', {}) || {}).cost || {}; D.smart = { vat: sp.vat, prod: Object.assign({ colour: 9.5, balayage: 16, cutting: 1.5, styling: 1.5 }, sp.prod) }; // the starting figures of smart-pricing.js
    const pr = (read('botanica.shop.v1', {}).products || []).filter(p => (p.status || 'live') === 'live').flatMap(p => (p.variants || []).map(v => +v.price)).filter(v => v > 0).sort((a, b) => a - b); D.shopMedian = pr.length ? pr[Math.floor(pr.length / 2)] : null;
    return analyse(D, state(), new Date());
  }

  /* ---------------- who sees what ---------------- */
  const can = (a, w) => !RL() || RL().can(a, w || 'view');
  const role = () => ({ days: can('calendar') && !(RL() && RL().scopeStaffId()), plan: can('calendar') && can('staff', 'edit') && !(RL() && RL().scopeStaffId()), money: can('finance') || can('analytics'), book: can('calendar', 'edit'), rota: can('staff', 'edit'), shut: can('calendar', 'approve'), clients: can('clients') });

  /* ---------------- putting a reminder off ---------------- */
  function patterns(X, S){
    const out = X.week.filter(w => w.hit).map(w => ({ key: w.dk, name: w.name + 's', dates: w.full.map(x => x.date), text: `${w.name} was full ${w.full.length} of the last ${w.occ.length} times`, w }));
    if (X.weeksHit) out.unshift({ key: 'weeks', name: 'Whole weeks', dates: X.weeks.map(w => w.from), text: `The whole salon has been ${pct(Math.min(...X.weeks.map(w => w.pct)))} booked or more for ${X.weeks.length} weeks running` });
    out.forEach(p => { const l = S.later[p.key]; p.hidden = !!l && (l.until ? l.until > X.t : p.dates.filter(d => d > l.after).length < (p.key === 'weeks' ? S.rules.weeks : S.rules.same)); p.until = l && l.until > X.t ? l.until : null; });
    return out;
  }
  const RANK = { near: 1, colour: 2, full: 3 };
  const title = (x, t) => { const n = nameDay(x.date, t); return x.level === 'full' ? `${n} is full` : x.level === 'colour' ? `${n} is full for colour` : `${n} is ${pct(x.pct)} full`; };
  function says(x, X){
    const free = x.ppl.filter(p => !p.full).sort((a, b) => b.big - a.big), full = x.ppl.filter(p => p.full);
    if (x.level === 'full') return `${hrs(x.booked)} booked out of ${hrs(x.avail)}. Nobody has a gap of ${state().rules.minGap} minutes.`;
    if (x.level === 'colour') return `No gap is long enough for a colour (${X.colourGap} minutes). ${list(free.slice(0, 2).map(p => `${p.name} has ${hrs(p.big)}`))}.`;
    return `${full.length ? list(full.map(p => p.name)) + (full.length > 1 ? ' are' : ' is') + ' full. ' : ''}${list(free.slice(0, 2).map(p => `${p.name} has ${hrs(p.big)}`))} free in one go.`;
  }

  /* ---------------- shared pieces ---------------- */
  const btn = (k, label, d, cls) => `<button type="button" class="dbtn ${cls || ''}" data-cap="${k}"${Object.entries(d || {}).map(([a, v]) => ` data-${a}="${esc(v)}"`).join('')}>${esc(label)}</button>`;
  function people(x){
    return `<ul class="cap-ppl">${x.ppl.slice().sort((a, b) => b.pct - a.pct).map(p => { const L = p.h[1] - p.h[0]; return `<li><b>${esc(p.name)}</b><span class="cap-line" role="img" aria-label="${pct(p.pct)} booked">${p.gaps.length ? '' : '<i class="all"></i>'}${bars(p, L)}</span><span>${p.full ? 'full' : hrs(p.big) + ' at ' + clock(p.gaps.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0][0])}</span></li>`; }).join('')}</ul>`;
  }
  // booked time is what the gaps leave
  function bars(p, L){ let cur = p.h[0], o = ''; if (!p.gaps.length) return ''; p.gaps.concat([[p.h[1], p.h[1]]]).forEach(g => { if (g[0] > cur) o += `<i style="left:${(cur - p.h[0]) / L * 100}%;width:${(g[0] - cur) / L * 100}%"></i>`; cur = g[1]; }); return o; }
  function actions(x, X, me){
    const last = x.ppl.slice().sort((a, b) => b.booked - a.booked)[0], out = []; if (!last) return '';
    const pick = (id, label) => `<label class="cap-who"><span>${label}</span><select data-who="${id}">${X.next.length ? Object.values(X.stOf).filter(s => s.active !== false).map(s => { const p = x.ppl.find(q => q.id === s.id); return `<option value="${esc(s.id)}" ${s.id === last.id ? 'selected' : ''}>${esc(s.name)}${p ? '' : ' (off that day)'}</option>`; }).join('') : ''}</select></label>`;
    if (me.book || me.rota) out.push(pick(x.date, 'For'));
    if (me.rota) out.push(btn('hours', 'Add hours', { date: x.date }));
    if (me.book) out.push(btn('extra', 'Open an extra slot', { date: x.date }));
    if (me.clients) out.push(`<a class="dbtn" href="crm.html#waitlist">Contact the waitlist${X.demand.waiting ? ` (${X.demand.waiting})` : ''}</a>`);
    if (me.shut) out.push(x.online ? btn('shut', 'Stop online bookings', { date: x.date }) : btn('open', 'Take online bookings again', { date: x.date }));
    return `<div class="cap-acts">${out.join('')}</div>${me.rota ? `<p class="cap-note">Add hours changes her usual ${DN[x.dk]}, every week. An extra slot is for this one day.</p>` : ''}${x.online ? '' : '<p class="cap-note">Online booking is off for this day. You can still book people in yourself.</p>'}`;
  }

  /* ---------------- the home card ---------------- */
  function card(X, S, me){
    const al = X.alerts.filter(x => RANK[x.level] > (S.seen[x.date] || 0)), a = al.slice().sort((p, q) => RANK[q.level] - RANK[p.level] || (p.date < q.date ? -1 : 1))[0], pat = me.plan ? patterns(X, S).filter(p => !p.hidden)[0] : null;
    if (!X.next.length || (!a && !pat && !X.past.length && !X.next.some(x => x.n))) return '';
    if (!a && !pat){ const b = X.next.slice().sort((p, q) => q.pct - p.pct)[0]; return `<p class="capc-calm">${X.alerts.length ? 'No new full days.' : `No full days in the next ${count(S.rules.ahead, 'day')}.`} The busiest is ${esc(dLong(b.date))}, ${pct(b.pct)} booked. <a href="capacity.html">See the days ahead</a></p>`; }
    const more = a ? al.filter(x => x !== a) : [];
    return `<section class="capc" aria-labelledby="capcH"><div class="capc-top"><div><h2 id="capcH">${esc(a ? title(a, X.t) : pat.name + (pat.key === 'weeks' ? ' are full' : ' keep filling up'))}</h2>
      <p>${esc(a ? says(a, X) : pat.text + '. ' + PAT)}</p>${more.length ? `<p class="capc-more">Also: ${esc(list(more.slice(0, 3).map(x => title(x, X.t).replace(/^Tomorrow|^Today/, m => m.toLowerCase()))))}.</p>` : ''}</div>
      ${a ? `<div class="capc-n" aria-hidden="true">${pct(a.pct)}<small>booked</small></div>` : ''}</div>
      <div class="cap-acts">${a ? `<button type="button" class="dbtn pri" data-cap="tog" aria-expanded="false" aria-controls="capcD">What can I do?</button>` : ''}${!a ? ways(pat, 'pri') : `<a class="dbtn" href="capacity.html">All days ahead</a>${btn('seen', 'Hide this day', { date: a.date, level: RANK[a.level] })}`}</div>
      ${a ? `<div id="capcD" class="capc-d" hidden>${people(a)}${actions(a, X, me)}</div>` : ''}
      ${a && pat ? `<div class="capc-pat"><p>${esc(pat.text)}. ${esc(PAT)}</p><div class="cap-acts">${ways(pat, '')}</div></div>` : ''}</section>`;
  }
  const ways = (pat, c) => `<a class="dbtn ${c}" href="capacity.html#ways">See the ways out</a>${btn('later', 'Remind me in 2 weeks', { key: pat.key })}${btn('drop', 'Dismiss', { key: pat.key })}`;
  const PAT = 'You need more hands, or a better plan for the ones you have.';

  let paintN = 0;
  async function paintHome(){
    const view = document.getElementById('view'), hello = view && (view.querySelector('[data-capacity-card]') || view.querySelector('.ov-hello')); if (!hello) return;
    const me = role(); if (!me.days) return; css();
    const slot = hello.hasAttribute('data-capacity-card') ? hello : (() => { let b = view.querySelector('.capc-slot'); if (!b){ b = document.createElement('div'); b.className = 'capc-slot'; hello.after(b); } return b; })();
    const seq = ++paintN; let X; try { X = await load(); } catch (e) { console.warn('Capacity: ' + e.message); return; } if (seq !== paintN || !slot.isConnected) return;
    const open = slot.querySelector('#capcD') && !slot.querySelector('#capcD').hidden; slot.innerHTML = card(X, state(), me);
    if (open && slot.querySelector('#capcD')){ slot.querySelector('#capcD').hidden = false; slot.querySelector('[data-cap="tog"]').setAttribute('aria-expanded', 'true'); }
  }

  /* ---------------- the ideas, in words ---------------- */
  const SPEED = { 3: 'Start this week', 2: 'Start this month', 1: 'Takes months' }, COST = { 3: 'Costs nothing', 2: 'Costs a little', 1: 'Costs wages' }, UNDO = { 3: 'Easy to undo', 2: 'Can be undone', 1: 'Hard to undo' };
  function words(s, X){
    const F = X.focus.name, Fs = F + 's', q = s.q ? s.q.name : 'a quiet day';
    return ({
      share: () => ({ h: `The salon isn't full. ${s.who} is.`, p: `${s.who} has no room, and ${s.room ? s.room.name : 'someone'} does. That is a sharing problem, and hiring will not fix it.`, w: [`When someone asks for ${s.who} and she is full, offer ${s.room ? s.room.name : 'someone else'} by name, a day she has free, and the honest reason you'd trust her with that hair.`, `Have ${s.who} do the consultation for five minutes, then hand over the colour.`], r: `Some clients come for ${s.who} and nobody else. Ask, never switch them quietly.`, t: 'Five clients, two weeks.', k: `Three of the five book with the same person again.`, a: ['See the diary', 'dashboard.html#calendar'] }),
      gaps: () => ({ h: `Close the small gaps on ${Fs}`, p: `A 15 minute gap here and a 30 there is a whole visit you paid for and didn't sell.`, w: [`Open next ${F} in the diary and look for two short gaps in one column.`, 'Ask one client if 15 minutes earlier suits. Then sell the gap you made.', 'On the phone, offer the time that touches another booking first.'], r: 'Back to back all day is tiring. Leave everyone one real break.', t: `One stylist, next ${F}.`, k: `She does one more visit than on her last ${F}, and still gets lunch.`, a: ['Open the diary', '', 'diary'] }),
      cancel: () => ({ h: 'Sell every cancellation again', p: `The time was sold once already. A deposit keeps people coming, and the waitlist takes the ones who can't.`, w: ['When a full day comes up, offer every caller the waitlist and ask how soon she could be in the door.', `Switch on a deposit, for colour first. Say plainly that it comes off the bill.`, 'When a slot opens, message the first person who fits. One at a time, never a mass text.'], r: 'A deposit puts some people off. Make it small and make the refund rule clear.', t: `Four ${Fs} with the deposit on.`, k: 'Fewer no-shows, and gaps filled the same day.', a: ['Open the waitlist', 'crm.html#waitlist'], b: ['Deposit rules', 'payments.html#rules'] }),
      develop: () => ({ h: 'Use the time while colour develops', p: `A root tint sits for about 35 minutes. That's a blow-dry for somebody else, if the diary lets you book it.`, w: ['Pick one stylist who runs on time.', live() ? `Book a ${s.len} minute blow-dry inside one root tint, in the column of whoever is free. The diary won't hold two clients for one stylist.` : `Book a ${s.len} minute blow-dry inside one root tint. Save it by hand: the diary will warn you about the clash, and that is fine here.`, 'Put somebody else in charge of the timer.'], r: `If the blow-dry runs over, the first client's colour sits too long. You also need a second chair free.`, t: 'Two bookings on a quiet day before you try it on a busy one.', k: 'Both clients leave on time and neither felt rushed. Ask them.', a: ['Open the diary', '', 'diary'] }),
      dryer: () => ({ h: "Take the hairdryer out of your seniors' hands", p: `Most colours on your menu end with a blow-dry. While a senior dries, nobody is mixing the next colour.`, w: [s.has ? `${s.helper} has the time on ${Fs}. Give her the blow-dry on two colours.` : `Find a dryer for ${Fs}: a student from your own academy, paid, for a few hours.`, 'The senior checks the colour, says goodbye, and starts the next client.', `Then shorten the senior's booking by the blow-dry, or nothing changes.`], r: `Some clients want one pair of hands start to finish. Tell them when they book.`, t: `Two seniors, one ${F}.`, k: `One extra colour fits in the day, and nobody asks for the old way back.`, a: ['See the team', 'dashboard.html#staff'], b: ['Academy students', 'courses-admin.html#students'] }),
      steer: () => ({ h: `Book her next visit before she leaves the chair, on a ${q}`, p: `She likes you most when she is looking in the mirror. Offer the day you want to fill, and give her something for it.`, w: [`Say: "You'll want your roots done in about six weeks. ${Fs} go first. Will I put you in on a ${q}?"`, `If she is easy about the day, add a gloss treatment on the ${q}. It takes 15 minutes you have free.`, `Leave the price alone. Money off teaches her to wait for money off.`], r: 'Only offer it to people who can really come on that day. Anyone who works all week needs the busy day.', t: `Ask every ${F} client for two weeks.`, k: `More than one in four say yes, and your ${q}s fill a little.`, a: ['See who is due back', 'crm.html#rebook'] }),
      express: () => ({ h: 'Sell the colour without the blow-dry', p: `Somebody heading home to wash the dog doesn't need a blow-dry. She needs her roots done and to be out the door.`, w: [`Add one service: ${s.s ? s.s.name.replace(/ ?(&|and) ?blow ?-?dry/i, '').replace(/,\s*$/, '') : 'colour'}, no blow-dry, ${s.T2 || ''} minutes.`, 'Say what it is on the menu: you leave with clean, damp hair.', `Offer it first to people waiting for a ${F}.`], r: 'She leaves without the finished look. Check the colour dry at the root before she goes.', t: `One service, four ${Fs}.`, k: 'People choose it, and they come back in six weeks.', a: ['Add the service', 'dashboard.html#services'] }),
      cutstep: () => ({ h: `You're selling a cut for ${eur2(s.now2)}`, p: `On its own it costs far more. Add it to a colour and it nearly comes free, with a stylist's hands on it either way.`, w: ['Decide what a cut is worth when the hair is already washed. Less than a full cut, more than this.', 'Change it on every colour with a cut, on the same day.', 'Tell regulars before they sit down.'], r: 'Some will skip the cut. Then you have the minutes back.', t: 'Change it for one month.', k: 'Most still add the cut.', a: ['Services and prices', 'dashboard.html#services'], b: ['Smart pricing', 'smart-pricing.html'] }),
      peak: () => ({ h: `Keep ${Fs} for the work that pays for ${Fs}`, p: `Your busiest hours go to whoever rings first. Choose what they are for.`, w: [`When someone books ${s.low && s.low[0] ? s.low[0].s.name : 'the lowest earner'}, offer a ${q} first.`, `Keep ${F} for her if that is the only day she can come.`, 'Look at the length too. A service that earns little an hour may just be booked too long.'], r: 'A low earner can be the start of a loyal client. Look at who she is before you look at the price.', t: `The one lowest service, for a month.`, k: `Your ${F} takes more, with the same number of hours.`, a: ['Services and prices', 'dashboard.html#services'], b: ['Quiet and busy prices', 'smart-pricing.html'] }),
      price: () => ({ h: `If ${Fs} are always full, ${F} is too cheap`, p: `A full diary is your clients telling you the price is easy to say yes to. Move it a little and watch.`, w: ['Set the change in smart pricing, for new bookings only.', 'Keep the price anyone has already booked at.', 'Put it on the menu. The same for everyone.'], r: 'Hard to take back without looking unsure. Go small, and once.', t: `${F} only, for eight weeks.`, k: `${Fs} are still full after eight weeks.`, a: ['Open smart pricing', 'smart-pricing.html'] }),
      evening: () => ({ h: 'Open one late evening before you hire', p: `The rent is paid whether the lights are on or not. People who work all week will take a ${s.prev ? s.prev.name : 'weekday'} at seven.`, w: ['Ask the team who wants it, and what they want for it: a later start, or a morning off.', 'Offer it to the waitlist before you put it online.', `Try it on the evening before your full day, ${s.prev ? s.prev.name : ''}.`], r: 'Tired people. Swap the hours, do not pile them on. Check rest time and evening pay with your accountant.', t: 'One evening every two weeks, three times.', k: `At least ${s.be != null ? r1(s.be) : '?'} of the ${s.cap} chair hours are booked by the third.`, a: ['Opening hours', 'dashboard.html#settings'] }),
      nochair: () => ({ h: 'Earn when no chair is free', p: `You have a limited number of ${F} hours. A product, a course seat or a download doesn't need one.`, w: ['Before she pays, name the one thing that keeps her colour right at home. One, not five.', 'Offer people on the waitlist something useful while they wait, like your colour care guide.', 'Fill the open course seats from people who already follow you.'], r: `Push too many products and it's a shop. Stop at one.`, t: `One product, one month.`, k: 'It sells without anyone feeling sold to.', a: ['Products', 'products.html#products'], b: ['Course dates', 'courses-admin.html#days'] })
    })[s.id]();
  }
  const FIELD = { fill: ['%', 100], share: ['%', 100], yes: ['%', 100], attach: ['%', 100], rise: ['%', 50], bd: ['min', 90], express: ['€', 1e3], step: ['€', 500], eHours: ['h', 6], ePeople: ['', 12], eWage: ['€', 200], eOther: ['€', 5e3], product: ['€', 500] };
  const input = (k, label, v, unit, max) => `<span class="cap-in">${unit === '€' ? '<em>€</em>' : ''}<input type="number" inputmode="decimal" min="0" max="${max}" step="any" data-as="${k}" value="${v == null ? '' : v}" placeholder="type it" aria-label="${esc(label)}">${unit && unit !== '€' ? `<em>${unit}</em>` : ''}</span>`;

  /* ---------------- the page ---------------- */
  let X = null, openDay = null;
  function wayHTML(s, i, me, A){
    const w = words(s, X), rows = s.math.filter(r => me.money || !r[2]).map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${r[3] ? input(r[3], r[0], r[4] !== undefined ? r[4] : A[r[3]], FIELD[r[3]][0], FIELD[r[3]][1]) : esc(r[1])}</td></tr>`).join('');
    const go = a => a && (a[2] ? btn('diary', a[0], {}) : `<a class="dbtn" href="${a[1]}">${esc(a[0])}</a>`), F = X.focus.name;
    const gain = me.money && s.gain >= 1 ? `Up to ${eur(s.gain)} ${s.id === 'cutstep' ? 'an open day' : s.id === 'evening' ? 'an evening' : 'a ' + F}` : s.freed >= 5 ? `Up to ${hrs(s.freed)} ${s.id === 'share' ? 'a week' : s.id === 'evening' ? 'more chair time' : 'a ' + F}` : '';
    return `<details class="cap-way" data-way="${s.id}" ${i === 0 ? 'open' : ''}><summary><span class="no">${i + 1}</span><span class="t"><b>${esc(w.h)}</b><small>${SPEED[s.fast]}. ${COST[s.cost]}. ${UNDO[s.undo]}.</small></span><span class="g">${gain}${s.big && me.money ? '<small>biggest on your numbers</small>' : ''}</span></summary>
      <div class="cap-body"><p class="lead">${esc(w.p)}</p><div class="cap-cols"><div><h4>This week</h4><ol>${w.w.map(z => `<li>${esc(z)}</li>`).join('')}</ol><div class="cap-acts">${go(w.a)}${go(w.b) || ''}</div></div>
      <div><h4>The sum, from your diary</h4><table class="cap-sum">${rows}</table></div></div>
      <dl><div><dt>What could go wrong</dt><dd>${esc(w.r)}</dd></div><div><dt>First small test</dt><dd>${esc(w.t)}</dd></div><div><dt>It worked if</dt><dd>${esc(w.k)}</dd></div></dl></div></details>`;
  }
  const VERDICT = {
    early: () => ['Too early to say', 'We need a few more weeks in the diary. Hiring on a hunch is the expensive way to find out.'],
    share: x => [`No. Share ${list(x.hot.map(p => p.name))}'s clients first`, `The rest of the team is ${pct(x.restPct)} booked. A new stylist would sit beside people who already have room.`],
    no: x => ['No, not now', `You have about ${Math.round(x.freeWeek)} free hours a week in gaps people could book. Sell those first.`],
    day: x => [`Not a stylist. Hire hours for ${x.focus.name}`, `One full day doesn't pay for a person all week. ${x.focus.name} help, or a late evening, does the job for a fraction of it.`],
    proof: x => ['Nearly. Prove the queue first', `Every week is full, but we can only see ${r1(x.seenWeek)} hours of people waiting. Offer the waitlist to everyone you turn away for four weeks. If the list keeps growing, hire.`],
    yes: x => ['Yes, start looking', `Every week is full, and we can see about ${Math.round(x.seenWeek)} hours of people waiting. A new stylist needs ${r1(x.hire[2].be)} booked hours a week to cover ${x.hire[2].floor ? 'the legal minimum wage. Type the real pay below before you decide' : 'the wage'}.`]
  };
  function hireHTML(me, S){
    const A = S.assume, v = VERDICT[X.verdict](X), H = Object.fromEntries(X.hire.map(h => [h.id, h])), ev = X.sols.find(s => s.id === 'evening');
    const be = h => h.be == null ? 'type it to see' : r1(h.be) + ' h' + (h.floor ? ' or more' : '');
    const row = (n, note, hoursIn, payIn, c, b) => `<tr><th scope="row">${n}<small>${note}</small></th><td data-l="Hours a week">${hoursIn}</td><td data-l="Pay an hour">${payIn}</td><td data-l="Cost a week">${c}</td><td data-l="Booked hours to cover it"><b>${b}</b></td></tr>`;
    const m = me.money;
    return `<section class="cap-sec" id="hire"><h2>Do you need someone new?</h2><p class="cap-verdict"><b>${esc(v[0])}.</b> ${esc(m ? v[1] : v[1].replace(/ A new stylist needs[\s\S]*$/, ''))}</p>
      ${m ? `<div class="cap-scroll"><table class="cap-hire"><thead><tr><th>Who</th><th>Hours a week</th><th>Pay an hour</th><th>Cost a week</th><th>Booked hours to cover it</th></tr></thead><tbody>
      ${row('Assistant for the busy day', 'Dries, rinses, sweeps. Your seniors must sell the hours she frees.', input('aHours', 'Assistant hours', A.aHours, 'h', 48), input('aWage', 'Assistant pay', A.aWage, '€', 200), eur(H.assistant.cost), be(H.assistant))}
      ${row('Graduate of your academy', `You already know how she works. ${count(X.graduates, 'confirmed student')} now.`, input('gHours', 'Graduate hours', A.gHours, 'h', 48), input('gWage', 'Graduate pay', A.gWage, '€', 200), eur(H.graduate.cost), be(H.graduate))}
      ${row('Stylist', H.stylist.floor ? 'Shown at the legal minimum. A senior costs more, so type the real pay.' : 'Brings colour hours from day one, if there is a queue.', input('sHours', 'Stylist hours', H.stylist.h, 'h', 48), input('sWage', 'Stylist pay', A.sWage, '€', 200), (H.stylist.floor ? 'at least ' : '') + eur(H.stylist.cost), be(H.stylist))}
      ${ev ? row('Late evening, same team', 'Per evening. No new person.', `${A.eHours} h x ${A.ePeople}`, eur2(A.eWage != null ? A.eWage : A.aWage), `<a href="#ways">see the sum</a>`, ev.be == null ? 'not known' : `${r1(ev.be)} h of ${ev.cap}`) : ''}
      ${row('Chair to rent', 'She pays you. The clients are hers, and they leave with her.', 'hers', '', input('rent', 'Rent a week', A.rent, '€', 5e3) + ' rent', H.rent.be == null ? 'type the rent' : `same as ${r1(H.rent.be)} h of your own`)}
      </tbody></table></div>
      <p class="cap-note">One booked hour leaves you ${eur2(X.left)} after ${X.vat}% VAT and product, before wages and rent. That is your own average over ${Math.round(X.cphHours)} booked hours. Cost = hours x pay x holiday pay ${input('hol', 'Holiday pay', A.hol, '%', 30)} x employer PRSI ${input('prsi', 'Employer PRSI', A.prsi, '%', 30)}.</p>
      <p class="cap-note"><b>Check with your accountant.</b> Pay starts at €14.94, the adult minimum wage from 1 January 2027 (<a href="https://www.xero.com/ie/guides/minimum-wage-in-ireland-2026/" target="_blank" rel="noopener">Xero, citing S.I. 533 of 2026</a>). PRSI is 11.4% since 1 October 2026, lower for small weekly wages (<a href="https://www.saffery.com/ie/insights/articles/upcoming-prsi-rate-changes-effective-1-october-2026-what-employers-need-to-know/" target="_blank" rel="noopener">Saffery</a>). Holiday pay is 8% of hours worked (<a href="https://www.irishstatutebook.ie/1997/en/act/pub/0020/sec0019.html" target="_blank" rel="noopener">1997 Act, section 19</a>). Pension, insurance, training and apprentice rates are not in the sum.</p>
      <p class="cap-note">Renting a chair: calling someone self-employed doesn't make it so. Revenue looks at how you really work together (<a href="https://www.revenue.ie/en/tax-professionals/tdm/income-tax-capital-gains-tax-corporation-tax/part-05/05-01-30.pdf" target="_blank" rel="noopener">its five questions</a>).</p>` : '<p class="cap-note">Costs are hidden for your role.</p>'}</section>`;
  }
  function demandHTML(me){
    const d = X.demand, top = d.byDay[0], s = d.bySvc[0], who = d.byStaff[0];
    if (!d.waiting && !d.looks) return `<p>Nobody is on the waitlist, and no searches without a time have been recorded. So we have no figure, and we won't guess one.</p><p class="cap-note">Offer the waitlist to everyone you turn away on the phone. That is how you find out how big the queue is.</p>`;
    return `<div class="cap-two">${d.waiting ? `<div><b class="big">${d.waiting}</b><p>${d.waiting === 1 ? 'person' : 'people'} on the waitlist now${d.waitSample ? ' (sample names)' : ''}. About ${hrs(d.waitMins)} of work${me.money ? `, worth up to ${eur(d.waitEur)} at the prices you charge` : ''}.${X.focus ? ` ${d.waitFocus} could take a ${X.focus.name}.` : ''}</p></div>` : `<div><b class="big">0</b><p>people on the waitlist.</p></div>`}
      ${d.looks ? `<div><b class="big">${d.looks}</b><p>${d.looks === 1 ? 'search' : 'searches'} on the booking page found no time in the last 28 days${me.money ? `. If every one had booked, ${eur(d.lookEur)} at menu prices. They wouldn't all have booked` : ''}.</p><p class="cap-note">${[top && `Most wanted day: ${DN[top[0]]} (${top[1]})`, s && `most wanted service: ${X.svc[s[0]].name} (${s[1]})`, who && X.stOf[who[0]] && `asked for by name: ${X.stOf[who[0]].name} (${who[1]}). Others may have been free`].filter(Boolean).map(esc).join('; ')}.</p></div>` : `<div><b class="big">0</b><p>searches without a time recorded in the last 28 days.</p></div>`}</div>
      <p class="cap-note">The same person can be in both, so don't add them up.</p>`;
  }
  function draw(){
    const view = document.getElementById('view'), me = role(), S = state(), A = S.assume, R = S.rules;
    if (!me.days){ view.innerHTML = RL().blockedCard('calendar'); return; }
    const ps = patterns(X, S), near = X.alerts[0], F = X.focus && X.focus.name, okS = X.sols.filter(s => s.ok && (me.money || !s.money)), no = X.sols.filter(s => !s.ok && (me.money || !s.money));
    const keep = {}; view.querySelectorAll('details[data-way],details[data-k]').forEach(d => { keep[d.dataset.way || d.dataset.k] = d.open; });
    if (openDay == null) openDay = near ? near.date : ''; const od = X.next.find(x => x.date === openDay);
    const head = near ? title(near, X.t) + '.' : X.next.length ? `No full days in the next ${count(R.ahead, 'day')}.` : `The salon is closed for the next ${count(R.ahead, 'day')}.`;
    view.innerHTML = `<div class="cap">
      <section class="cap-sec first" id="days"><h2>${esc(head)}</h2><p>${near ? esc(says(near, X)) : X.next.length ? 'Tap a day to see who has room.' : 'Nothing to warn you about.'}</p>
        <div class="cap-days" role="group" aria-label="Days ahead">${X.next.map(x => `<button type="button" data-cap="day" data-date="${x.date}" aria-pressed="${x.date === openDay}" class="lv-${x.level}" aria-label="${esc(dLong(x.date))}, ${pct(x.pct)} booked${x.level === 'full' ? ', full' : x.level === 'colour' ? ', full for colour' : ''}"><span class="bar"><i style="height:${Math.max(3, Math.min(100, x.pct * 100))}%"></i></span><b>${pct(x.pct)}</b><small>${pISO(x.date).toLocaleDateString('en-IE', { weekday: 'short' })} ${pISO(x.date).getDate()}</small></button>`).join('')}</div>
        ${od ? `<div class="cap-day"><h3>${esc(dLong(od.date))}</h3><p>${hrs(od.booked)} booked of ${hrs(od.avail)}.${od.level === 'room' ? '' : ' ' + esc(says(od, X).replace(/^[^.]*booked out of[^.]*\. /, ''))}</p>${people(od)}${actions(od, X, me)}</div>` : ''}</section>
      <section class="cap-sec" id="pattern"><h2>${ps.length ? esc(ps[0].text) + '.' : X.week.some(w => w.enough) ? 'No day keeps filling up' : 'Not enough data yet'}</h2>
        ${ps.length ? '' : `<p>${X.week.some(w => w.enough) ? `We look for the same weekday full ${R.same} of the last ${R.of} times, or ${R.weekPct}% booked for ${R.weeks} weeks.` : `Your diary goes back ${count(X.days, 'open day')}. We need the same weekday at least ${R.same} times before we say anything.`}</p>`}
        <table class="cap-pat"><caption>How full each day was, newest on the right</caption>${X.week.map(w => `<tr class="${w.hit ? 'hit' : ''}"><th scope="row">${w.name}</th><td><span>${w.occ.slice().reverse().map(o => `<i class="${o.wasFull ? 'f' : ''}" title="${esc(dLong(o.date))}">${pct(o.pct)}<small>${dShort(o.date)}</small></i>`).join('') || '<em>nothing yet</em>'}</span></td><td>${!w.enough ? 'not enough data yet' : w.hit ? `<b>full ${w.full.length} of ${w.occ.length}</b>` : w.full.length ? `full ${w.full.length} of ${w.occ.length}` : 'never full'}</td></tr>`).join('')}</table>
        ${me.plan ? ps.map(p => `<div class="cap-rem"><span>${esc(p.name)}: ${p.hidden ? (p.until ? `reminder off until ${dShort(p.until)}` : 'dismissed. It comes back if it keeps happening') : 'reminder is on your home page'}</span>${p.hidden ? btn('again', 'Remind me again', { key: p.key }) : btn('later', 'Remind me in 2 weeks', { key: p.key }) + btn('drop', 'Dismiss', { key: p.key })}</div>`).join('') : ''}
        <p class="cap-note">${X.weeksEnough ? `Last ${X.weeks.length} whole weeks: ${X.weeks.slice().reverse().map(w => pct(w.pct)).join(', ')}.` : `Whole weeks: not enough data yet (${X.weeks.length} of ${R.weeks} in the diary).`} Past days use today's rota, and a no-show counts as booked because the chair was held.${X.sample ? ' These are sample bookings.' : ''}</p>
        ${me.plan ? `<details data-k="rules"><summary>Change when we warn you</summary><div class="cap-rules">${[['nearAt', 'Warn when a day is this full', '%'], ['fullAt', 'Count a past day as full from', '%'], ['same', 'Same weekday full this many times', ''], ['of', 'Out of the last', ''], ['weekPct', 'Or whole weeks above', '%'], ['weeks', 'For this many weeks', ''], ['minGap', 'Shortest gap you can sell', 'min'], ['ahead', 'Days to look ahead', '']].map(([k, l, u]) => `<label><span>${l}</span><span class="cap-in"><input type="number" min="1" step="1" data-ru="${k}" value="${R[k]}">${u ? `<em>${u}</em>` : ''}</span></label>`).join('')}</div></details>` : ''}</section>
      <section class="cap-sec" id="demand"><h2>People you couldn't fit in</h2>${demandHTML(me)}</section>
      ${me.plan ? `<section class="cap-sec" id="ways"><h2>${X.ready ? `Ways out, for your ${F}s` : 'Ways out'}</h2>${!X.ready ? `<p>Not enough data yet. We need ${R.same} of the same weekday and 8 open days in the diary. You have ${X.days}.</p>` : `<p>${okS.length ? `Worked out from your last ${X.n} ${F}s. Fast, free and easy to undo comes first.${me.money ? ' Money is "up to": it counts only if the time sells.' : ''} The ideas share the same hours, so pick one. Don't add them up.` : 'Nothing here is worth your time right now.'}</p>
        <div class="cap-ways">${okS.map((s, i) => wayHTML(s, i, me, A)).join('')}</div>
        ${no.length ? `<details data-k="no" class="cap-no"><summary>${count(no.length, 'idea')} we checked and would leave for now</summary><ul>${no.map(s => `<li><b>${esc(SHORT[s.id])}</b> ${esc(me.money ? s.why : s.why.replace(/€[\d.,]+/g, 'that price'))}</li>`).join('')}</ul></details>` : ''}
        <details data-k="out" class="cap-no"><summary>What we wouldn't do</summary><ul><li><b>Sell priority booking.</b> It moves the queue around and doesn't add one hour. If you ever do it, sell only as many as you can keep a chair for.</li><li><b>Money off for quiet days.</b> The people who come were often coming anyway, and now they wait for it.</li><li><b>Say you're full when you aren't.</b> A client who finds out won't believe you again.</li></ul></details>`}</section>
      ${hireHTML(me, S)}
      ${me.money ? `<section class="cap-sec" id="hour"><h2>What an hour in the chair earns</h2><p>Menu price for one hour, best first. Add the minutes a colour develops and you see what an hour of a stylist's hands earns.</p>
        <details data-k="tbl"><summary>Show all ${X.table.length} services</summary><div class="cap-scroll"><table class="cap-tbl"><thead><tr><th>Service</th><th>Minutes</th><th>An hour in the chair</th><th>Minutes developing</th><th>An hour of hands</th></tr></thead><tbody>${X.table.map(r => `<tr><th scope="row">${esc(r.s.name)}</th><td>${r.s.duration}</td><td>${eur(r.r)}</td><td>${r.col ? `<input type="number" min="0" max="${r.s.duration - 5}" step="5" data-dev="${esc(r.s.id)}" value="${r.dev || ''}" placeholder="type it" aria-label="Minutes developing, ${esc(r.s.name)}">` : ''}</td><td>${r.hr && r.dev ? eur(r.hr) : ''}</td></tr>`).join('')}</tbody></table></div></details>
        <p class="cap-note">Root colour starts at 35 minutes, the time L'Oréal gives for <a href="https://us.lorealprofessionnel.com/hair-color/majirel/permanent-majirel" target="_blank" rel="noopener">Majirel</a>. Gloss and semi-permanent start at 20, the most it gives for <a href="https://us.lorealprofessionnel.com/all-products/hair-color/dia-light" target="_blank" rel="noopener">Dia Light</a>. You may use another brand, so put your own times in. Highlights and balayage are blank because only you know.</p></section>` : ''}
      <p class="cap-note end">${btn('clear', 'Put my numbers back to the start', {}, 'sm')} Prices are the "from" prices in your diary, VAT included.</p>` : ''}</div>`;
    view.querySelectorAll('details[data-way],details[data-k]').forEach(d => { const k = d.dataset.way || d.dataset.k; if (k in keep) d.open = keep[k]; });
  }
  const SHORT = { share: 'Share the busy diary.', gaps: 'Close small gaps.', cancel: 'Sell cancellations again.', develop: 'Use develop time.', dryer: 'Have someone else dry.', steer: 'Rebook onto a quiet day.', express: 'Colour without the blow-dry.', cutstep: 'The cut inside a colour.', peak: 'Choose the work for the busy day.', price: 'Raise the price.', evening: 'Late evening.', nochair: 'Earn without a chair.' };
  async function refresh(){ if (page === 'capacity'){ X = await load(); draw(); } else await paintHome(); }

  /* ---------------- taps ---------------- */
  let toastT = 0;
  function toast(msg){ const t = document.getElementById('toast') || document.getElementById('cmsToast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
  const until = async (f, ms) => { for (let i = 0; i < (ms || 6000) / 50; i++){ const r = f(); if (r) return r; await new Promise(x => setTimeout(x, 50)); } return null; };
  // opens the desk's own screens. Nothing is saved until she presses Save there.
  async function go(o){
    if (page !== 'dashboard'){ try { sessionStorage.setItem(GO, JSON.stringify(o)); } catch (e) {} location.href = 'dashboard.html#' + (o.do === 'hours' ? 'staff' : 'calendar'); return; }
    const q = s => document.querySelector(s);
    if (o.do === 'hours'){ location.hash = '#staff'; const b = await until(() => [...document.querySelectorAll('[data-act="edit-staff"]')].find(x => x.dataset.id === o.staffId)); if (b){ b.click(); const d = await until(() => q('#he-' + dk(o.date))); if (d){ d.scrollIntoView({ block: 'center' }); d.focus(); } } return; }
    location.hash = '#calendar'; let c = await until(() => q('#calDate')); if (!c) return; const day = q('[data-act="cal-mode"][data-v="day"]'); if (day && day.getAttribute('aria-pressed') !== 'true'){ day.click(); c = q('#calDate'); }
    if (o.date && c.value !== o.date){ c.value = o.date; c.dispatchEvent(new Event('change', { bubbles: true })); }
    if (o.do !== 'extra') return;
    const st = (await api().list('staff')).find(s => s.id === o.staffId); if (!st) return;
    const sl = await until(() => { const l = [...document.querySelectorAll('.slotbtn')].filter(b => b.getAttribute('aria-label').startsWith('New booking, ' + st.name + ',')); return l[l.length - 1]; }, 1500), nb = sl || q('[data-act="new-booking"]'); if (!nb) return; nb.click();
    const tm = await until(() => q('#modal #mTime')); if (!tm) return; q('#mStaff').value = st.id; q('#mDate').value = o.date;
    if (sl){ const end = clock(mins(sl.dataset.t) + 15); if ([...tm.options].some(x => x.value === end || x.text === end)) tm.value = end; } tm.focus();
    toast(sl ? `${st.name} finishes at ${tm.value}. Pick the service, then press save twice to go past her hours.` : `${st.name} is off that day. Press save twice to book her anyway.`);
  }
  async function setOnline(d, off){ const A = api(); if (live()){ const r = await A.client.rpc('set_online_closed', { p_date: d, p_closed: off }); if (r.error){ toast('That did not save. Try again.'); return; } } else { const s = await A.settings(), l = (s.onlineClosed || []).filter(x => x !== d && x >= iso(new Date())); if (off) l.push(d); await A.saveSettings({ onlineClosed: l.sort() }); } if (RL()) RL().log(off ? 'Stopped online bookings' : 'Online bookings on again', d); toast(off ? `Online booking is off for ${dLong(d)}. Tap again to undo.` : `Online booking is on again for ${dLong(d)}.`); await refresh(); }
  function onClick(e){
    const b = e.target.closest('[data-cap]'); if (!b || b.disabled) return; const k = b.dataset.cap, d = b.dataset.date, box = b.closest('.capc,.cap'), me = role();
    const sel = box && box.querySelector('[data-who]'), staffId = sel ? sel.value : '', t = iso(new Date());
    if (k === 'tog'){ const p = box.querySelector('#capcD'); p.hidden = !p.hidden; b.setAttribute('aria-expanded', String(!p.hidden)); return; }
    if (k === 'day'){ openDay = openDay === d ? '' : d; draw(); const f = document.querySelector(`[data-cap="day"][data-date="${d}"]`); if (f) f.focus(); return; }
    if (k === 'seen'){ save({ seen: { [d]: +b.dataset.level } }); return refresh(); }
    if (k === 'later'){ save({ later: { [b.dataset.key]: { until: addD(t, 14) } } }); toast(`Fine. We'll bring it up again on ${dLong(addD(t, 14))}.`); return refresh(); }
    if (k === 'drop'){ save({ later: { [b.dataset.key]: { after: t } } }); toast('Gone. It comes back only if it keeps happening.'); return refresh(); }
    if (k === 'again'){ save({ later: { [b.dataset.key]: null } }); return refresh(); }
    if (k === 'clear'){ save({ assume: fresh().assume }); toast('Your numbers are back to the start.'); return refresh(); }
    if (k === 'hours' && me.rota) return go({ do: 'hours', date: d, staffId });
    if (k === 'extra' && me.book) return go({ do: 'extra', date: d, staffId });
    if (k === 'diary'){ const n = X && X.focus && X.next.find(x => x.dk === X.focus.dk); return go({ do: 'diary', date: n ? n.date : '' }); }
    if ((k === 'shut' || k === 'open') && me.shut) return setOnline(d, k === 'shut');
  }
  function onChange(e){
    const t = e.target, me = role(); if (!t.closest || !t.closest('.cap') || !me.plan) return; const v = t.value.trim(), num = v === '' ? null : +v, attr = ['as', 'ru', 'dev'].find(a => t.dataset[a]); if (!attr) return;
    const max = t.max !== '' ? +t.max : Infinity; if (num != null && !(num >= 0 && num <= max)){ t.setAttribute('aria-invalid', 'true'); toast(max < Infinity ? `Type a number from 0 to ${max}.` : 'Type a number, 0 or more.'); return; }
    if (attr === 'as') save({ assume: { [t.dataset.as]: num == null ? fresh().assume[t.dataset.as] : num } });
    else if (attr === 'dev'){ save({ assume: { dev: Object.assign({}, state().assume.dev, { [t.dataset.dev]: num == null ? 0 : num }) } }); }
    else { const r = Object.assign({}, state().rules, { [t.dataset.ru]: Math.max(1, Math.round(num || fresh().rules[t.dataset.ru])) }); ['nearAt', 'fullAt', 'weekPct'].forEach(k => { r[k] = Math.min(100, r[k]); }); r.of = Math.min(12, r.of); r.same = Math.min(r.same, r.of); r.weeks = Math.min(12, r.weeks); r.ahead = Math.min(60, r.ahead); save({ rules: r }); }
    const key = `[data-${attr}="${t.dataset[attr]}"]`, way = t.closest('[data-way]'), to = document.activeElement !== t && document.activeElement && document.activeElement.dataset ? ['as', 'ru', 'dev'].filter(a => document.activeElement.dataset[a]).map(a => `[data-${a}="${document.activeElement.dataset[a]}"]`)[0] : null;
    refresh().then(() => { const r = way && document.querySelector(`[data-way="${way.dataset.way}"] ${to || key}`) || document.querySelector(to || key); if (r) r.focus({ preventScroll: true }); });
  }

  /* ---------------- start ---------------- */
  function css(){ if (document.querySelector('link[href*="capacity.css"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/capacity.css'; document.head.appendChild(l); }
  async function boot(){
    for (let i = 0; !window.SBAPI && i < 200; i++) await new Promise(r => setTimeout(r, 25)); if (!api()) return;
    if (!desk){ guardOnline(); return; }
    if (page !== 'dashboard' && page !== 'capacity') return;
    document.addEventListener('click', onClick); document.addEventListener('change', onChange);
    addEventListener('storage', e => { if ([KEY, UKEY, 'sb-demo-v1', 'botanica.crm.v1', null].includes(e.key)) refresh().catch(() => {}); });
    if (page === 'capacity'){ await refresh(); const h = location.hash && document.querySelector(location.hash.replace(/[^#\w-]/g, '')); if (h) h.scrollIntoView(); return; }
    const view = document.getElementById('view'); if (!view) return; let q = 0;
    const paint = () => { clearTimeout(q); q = setTimeout(() => { const h = view.querySelector('.ov-hello,[data-capacity-card]'); if (h && !(view.querySelector('.capc-slot') || view.querySelector('[data-capacity-card] > *'))) paintHome(); }, 30); };
    new MutationObserver(paint).observe(view, { childList: true }); paint();
    let o = null; try { o = JSON.parse(sessionStorage.getItem(GO)); sessionStorage.removeItem(GO); } catch (e) {} if (o && o.do) until(() => view.children.length > 0, 8000).then(r => r && go(o));
  }
  window.BotanicaCapacity = { noteUnmet, onlineClosed, load, analyse, state, save, reset(){ try { localStorage.removeItem(KEY); } catch (e) {} } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
