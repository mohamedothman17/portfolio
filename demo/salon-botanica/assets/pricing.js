/* Salon Botanica: automatic discounts and the ONE price function (demo).
   window.BotanicaPricing
     .ready                                   Promise, resolves when services, bookings and discounts are loaded
     .quote(serviceId, {staffId, date, time, clientId, code}) -> { base, final, saving, label, discountId, showBefore, before, shownSaving, ... }
        Synchronous. Call it after .ready. A member code counts once checkCode() (or BotanicaMember.validateCode) has accepted it.
     .quoteAsync(serviceId, ctx)              waits for .ready, checks ctx.code, then quotes
     .discounts() .save(d) .setStatus(id, s) .remove(id) .settings() .saveSettings(p) .history(id) .stats(id) .explain(serviceId, d)
   Data: localStorage "botanica.pricing.v1" (discounts, settings, price history) and "botanica.pricing.views".
   Offers (offers.html, assets/offers.js) are rows in the same list with extra fields: { offerId, slug, code, alias, clientIds, key, perClient, priv,
     bundle:{ items, reward, value, extraMin, gift, credit } }. A bundle counts only when the visitor came for it: quote(id, { offer: slug, offerKey }).
   Attaches by hooks, additively (load after api.js):
     - SBAPI.insert('bookings')   stores the quoted price, so the deposit (pay.js) and the till (mod-finance.js) read the same number
     - SBAPI.update('services')   writes the price history whenever a base price changes
     - BotanicaMember.validateCode / redeemCode   a code that loses to a better discount is not used up
     - every [data-price-service="<id>"] (optional data-price-staff / -date / -time) and [data-price-from="<category>"] on the page
   LIVE: supabase/cms.sql recomputes every price in the database; the browser number is for display only. */
(function(){
  'use strict';
  if (window.BotanicaPricing) return;
  const KEY = 'botanica.pricing.v1', VKEY = 'botanica.pricing.views', DAY = 864e5, SLIP = 6e5; // a price that stood for under 10 minutes is a typing slip, not a price
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], DN = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const eur = v => '€' + Number(v).toFixed(2);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const at0 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
  const dkey = s => DAYS[(new Date(at0(s)).getDay() + 6) % 7];
  const fmt = s => new Date(at0(s)).toLocaleDateString('en-IE', { day: 'numeric', month: 'short' });
  const J = v => JSON.stringify(v == null ? null : v), clone = v => JSON.parse(JSON.stringify(v));
  const uid = () => 'd_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const DEF = { showBefore: true, rule: 'best', codes: 'best' };

  /* ---------------- store ---------------- */
  let S = null;
  const fresh = () => ({ v: 1, settings: Object.assign({}, DEF), discounts: [], history: {} });
  function load(){ try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.v === 1){ v.settings = Object.assign({}, DEF, v.settings); return v; } } catch (e) {} return fresh(); }
  function persist(){ try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { console.warn('pricing storage full', e); return false; } }
  S = load();
  const X = { extra: [], services: [], cats: [], staff: [], bookings: [] };   // cached rows, refreshed by the hooks
  let api = null, isReady = false, lastBooking = null, formCode = '';
  const svcOf = id => X.services.find(s => s.id === id) || X.extra.find(s => s.id === id) || null;
  const alive = b => b.status !== 'cancelled' && b.status !== 'no-show';
  const usedBy = id => X.bookings.filter(b => alive(b) && (b.discountIds || (b.discountId ? [b.discountId] : [])).includes(id));

  /* ---------------- discounts: state and matching ---------------- */
  function state(d){
    const t = today();
    if (d.status === 'deleted') return 'deleted';
    if (d.end && t > d.end) return 'ended';
    if (d.cap && Math.max(usedBy(d.id).length, d.usesCount || 0) >= d.cap) return 'used up';
    if (d.status !== 'active') return 'paused';
    if (d.start && t < d.start) return 'scheduled';
    return 'live';
  }
  const covers = (d, svc) => d.scope === 'all' || (d.scope === 'cats' && (d.cats || []).includes(svc.cat)) || (d.scope === 'services' && (d.services || []).includes(svc.id));
  const timed = d => !!((d.days || []).length || d.from || d.to);
  const cut = (d, price) => Math.min(price, Math.max(0, r2(d.kind === 'percent' ? price * d.value / 100 : +d.value)));
  function clientKind(id, exceptBooking){ return X.bookings.some(b => b.clientId === id && alive(b) && b.id !== exceptBooking) ? 'returning' : 'new'; }
  const norm = v => String(v || '').trim().toUpperCase();
  const lsRead = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) || f; } catch (e) { return f; } };
  const memberOf = id => lsRead('botanica.member.members', []).find(m => m.clientId === id) || null;
  const lastVisit = id => X.bookings.filter(b => b.clientId === id && b.status === 'done').map(b => b.date).sort().pop() || '';
  function inGroup(d, id, day){
    if (d.clients === 'members') return !!memberOf(id);
    if (d.clients === 'lapsed'){ const l = lastVisit(id); return !!l && at0(today()) - at0(l) >= 56 * DAY; }
    if (d.clients === 'birthday'){ const b = String((memberOf(id) || {}).birthday || ''), m = /(\d\d)-\d\d$/.exec(b); return !!m && m[1] === day.slice(5, 7); }
    return (d.clientIds || []).includes(id);
  }
  // 'yes' | 'no' | array of facts still missing ('date', 'time', 'staff', 'client')
  function fits(d, svc, c){
    if (!covers(d, svc)) return 'no';
    if (d.bundle && c.offer !== d.slug) return 'no';
    if (d.code && norm(c.code) !== d.code) return 'no';
    const s = state(d); if (!['live', 'scheduled'].includes(s)) return 'no';
    const t = today(), miss = [];
    if (d.basis === 'booking'){ if (s !== 'live') return 'no'; }
    else { const day = c.date || t; if ((d.start && day < d.start) || (d.end && day > d.end)) return 'no'; }
    if ((d.staff || []).length){ if (!c.staffId || c.staffId === 'any') miss.push('staff'); else if (!d.staff.includes(c.staffId)) return 'no'; }
    if ((d.days || []).length){ if (!c.date) miss.push('date'); else if (!d.days.includes(dkey(c.date))) return 'no'; }
    if (d.from || d.to){ if (!c.time) miss.push('time'); else if ((d.from && c.time < d.from) || (d.to && c.time >= d.to)) return 'no'; }
    if (['new', 'returning'].includes(d.clients)){ const k = c.clientKind || (c.clientId ? clientKind(c.clientId) : ''); if (!k) miss.push('client'); else if (k !== d.clients) return 'no'; }
    else if (d.clients && d.clients !== 'all'){ // members, lapsed, birthday, list (named clients, or everyone who had a label when the offer was last checked)
      if (c.clientId){ if (!inGroup(d, c.clientId, c.date || t)) return 'no'; } else if (c.clientKind === 'new') return 'no'; else if (!(d.key && c.offerKey === d.key)) miss.push('client'); }
    if (d.perClient && c.clientId && usedBy(d.id).filter(b => b.clientId === c.clientId && b.id !== c.bookingId).length >= d.perClient) return 'no';
    return miss.length ? miss : 'yes';
  }
  function when(d){
    const o = [], ds = (d.days || []).slice().sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
    if (ds.length){ const ix = ds.map(x => DAYS.indexOf(x)), run = ix.length > 2 && ix.every((v, i) => !i || v === ix[i - 1] + 1); o.push(run ? DN[ds[0]] + ' to ' + DN[ds[ds.length - 1]] : ds.map(x => DN[x]).join(', ')); }
    if (d.from && d.to) o.push(d.from + ' to ' + d.to); else if (d.to) o.push('before ' + d.to); else if (d.from) o.push('from ' + d.from);
    if ((d.staff || []).length) o.push('with ' + d.staff.map(id => (X.staff.find(s => s.id === id) || {}).name || id).join(' or '));
    if (d.clients === 'new') o.push('first visit'); const g = { returning: 'returning clients', members: 'Botanica members', lapsed: 'clients we have not seen for 8 weeks', birthday: 'in your birthday month', list: 'invited clients' }[d.clients]; if (g) o.push(g);
    return o.join(', ');
  }

  /* ---------------- honest "before" price ----------------
     The lowest price the salon charged in the 30 days before the reduction started: base prices from the history, plus any earlier
     reduction that was open to everyone. Never higher than today's base price. */
  function priceSegments(id){
    const h = (S.history[id] || []).slice().sort((a, b) => a.from - b.from);
    return h.map((x, i) => ({ price: x.price, a: i ? x.from : -Infinity, z: h[i + 1] ? h[i + 1].from : Infinity }));
  }
  function runsOf(d){ // merged runs: a pause of a day or less counts as the same promotion
    const lo = d.start ? at0(d.start) : -Infinity, hi = d.end ? at0(d.end) + DAY : Infinity, out = [];
    (d.runs || []).forEach(r => { const a = Math.max(r.from, lo), z = Math.min(r.to || Infinity, hi); if (z <= a || (r.to && z - a < SLIP)) return; const p = out[out.length - 1]; if (p && !r.fresh && a - p.z <= DAY) Object.assign(p, { z, kind: r.kind, value: r.value }); else out.push({ a, z, kind: r.kind || d.kind, value: r.value || d.value }); });
    return out;
  }
  function beforeOf(svc, d){
    const base = +svc.price, now = Date.now();
    let start = now;
    if (d){ const rs = runsOf(d).filter(r => r.a <= now); if (rs.length) start = rs[rs.length - 1].a; }
    const lo = start - 30 * DAY;
    let low = base;
    const segs = priceSegments(svc.id);
    segs.forEach(s => { if (s.price != null && s.a < start && s.z > lo && s.z - s.a >= SLIP) low = Math.min(low, s.price); });
    S.discounts.forEach(o => {
      if (!covers(o, svc) || (o.staff || []).length || timed(o) || (o.clients && o.clients !== 'all') || o.bundle || o.code) return;
      runsOf(o).forEach(r => { if (d && o.id === d.id && r.a >= start) return; if (r.a < start && r.z > lo) segs.forEach(s => { if (s.price != null && s.a < Math.min(r.z, start) && s.z > Math.max(r.a, lo)) low = Math.min(low, r2(s.price - cut(r, s.price))); }); });
    });
    return { before: r2(low), start };
  }
  // One plain line for the owner when the crossed-out price is lower than the menu price.
  function explain(serviceId, d){
    const svc = svcOf(serviceId); if (!svc || svc.price == null) return '';
    const b = beforeOf(svc, d), base = +svc.price; if (b.before >= base - 0.004) return '';
    const h = (S.history[serviceId] || []).slice().sort((a, z) => a.from - z.from), last = h[h.length - 1], fin = r2(base - cut(d, base));
    const raised = last && h.length > 1 && last.price === base && h.slice(0, -1).some(x => x.price != null && x.price <= b.before + 0.004);
    return svc.name + ': ' + (raised ? 'you raised the price to ' + eur(base) + ' on ' + fmt(iso(new Date(last.from))) : 'it sold for less in the last 30 days')
      + ', so ' + (b.before > fin ? 'visitors see "Was ' + eur(b.before) + '", the lowest price of the 30 days before the discount.' : 'no old price is shown: ' + eur(fin) + ' is not lower than the ' + eur(b.before) + ' you charged in those 30 days.');
  }

  /* ---------------- the quote ---------------- */
  const codeKey = (code, id) => String(code || '').trim().toUpperCase() + '|' + id;
  const CODES = new Map();
  function quote(serviceId, ctx){
    const c = Object.assign({}, ctx), svc = svcOf(serviceId);
    if (!svc || svc.price == null) return { serviceId, base: null, final: null, saving: 0, label: '', discountId: null, discountIds: [], showBefore: false, before: null, shownSaving: 0, hints: [], codeStatus: '', codeApplied: false };
    if (!c.clientId && !c.clientKind){ const m = me(); if (m) c.clientId = m; }
    if (c.offer){ const d = S.discounts.find(x => x.bundle && x.slug === c.offer); if (d && covers(d, svc) && fits(d, svc, c) === 'yes') return bundleQuote(d, svc, c); }
    const SP = window.BotanicaSmartPrice, menu = SP ? SP.held(svc.id, r2(svc.price)) : r2(svc.price), sm = SP ? SP.priceForSlot(svc.id, { date: c.date, time: c.time, staffId: c.staffId }, menu) : null;
    const base = sm && sm.delta > 0 ? sm.price : menu, yes = [], hints = [];
    S.discounts.forEach(d => {
      if (d.bundle) return;
      const f = fits(d, svc, c); if (f === 'no') return;
      if (f === 'yes') yes.push(d);
      else if (!d.priv) hints.push({ discountId: d.id, label: when(d), name: d.name, final: r2(base - cut(d, base)), needs: f });
    });
    yes.sort((a, b) => (a.priority || 5) - (b.priority || 5) || cut(b, base) - cut(a, base));
    let list = [], price = base;
    if (yes.length){
      const best = yes.slice().sort((a, b) => cut(b, base) - cut(a, base))[0];
      list = [S.settings.rule === 'priority' ? yes[0] : best]; price = r2(base - cut(list[0], base));
      if (S.settings.rule === 'stack'){
        const st = yes.filter(d => d.stack); let p = base; st.forEach(d => { p = r2(p - cut(d, p)); });
        if (st.length > 1 && p < price){ list = st; price = p; }
      }
    }
    // member codes (member.js)
    let codeApplied = false, codeStatus = '', codeNote = '', label = list.map(d => d.name).join(' + ');
    if (c.code){
      const v = CODES.get(codeKey(c.code, serviceId)), cd = v && v.ok ? { kind: v.kind === 'percent' ? 'percent' : 'amount', value: v.kind === 'freebie' ? 0 : +v.value } : null;
      codeStatus = !v ? 'unchecked' : v.ok ? 'ok' : 'refused';
      if (v && v.ok && v.own){ codeApplied = !v.discountId || list.some(d => d.id === v.discountId); if (!codeApplied) codeNote = 'Another price is better for you here, so your code is still unused.'; }
      else if (v && v.ok){
        if (v.kind === 'freebie'){ codeApplied = true; codeNote = v.label || ''; }
        else if (!list.length || (S.settings.codes === 'best' && cut(cd, base) > base - price)){ price = r2(base - cut(cd, base)); list = []; label = v.title || 'Code ' + v.code; codeApplied = true; }
        else if (S.settings.codes === 'stack' && list.every(d => d.stack)){ price = r2(price - cut(cd, price)); label += ' + ' + (v.title || v.code); codeApplied = true; }
        else codeNote = S.settings.codes === 'off' ? 'Codes cannot be combined with the current discount. Your code is still unused.' : 'The current discount is the better price, so your code is still unused.';
      }
    }
    const quiet = !!(sm && sm.delta < 0 && sm.price < price - 0.004);
    if (quiet){ price = sm.price; list = []; label = sm.name; if (codeApplied && (CODES.get(codeKey(c.code, serviceId)) || {}).kind !== 'freebie'){ codeApplied = false; codeNote = 'The price at this time is already lower, so your code is still unused.'; } }
    const saving = r2(base - price), lead = list[0] || null, before = saving > 0 ? beforeOf(svc, lead).before : base;
    const showBefore = !quiet && saving > 0 && S.settings.showBefore !== false && list.every(d => d.showBefore !== false) && before > price + 0.004;
    return { serviceId, base, smart: sm && sm.delta && (sm.delta > 0 || quiet) ? sm : null, final: price, saving, label: saving > 0 || codeApplied ? label : '', discountId: lead ? lead.id : null, discountIds: list.map(d => d.id), showBefore,
      before: saving > 0 ? before : null, shownSaving: showBefore ? r2(before - price) : 0, code: c.code || '', codeApplied, codeStatus, codeNote, hints: hints.filter(h => h.final < price - 0.004).sort((a, b) => a.final - b.final) };
  }
  // An offer of several things together. Prices come from the same menu and shop; the "before" price is the sum of the honest before prices.
  function lines(d, svc){ const its = d.bundle.items || []; return (d.bundle.any && svc ? [{ id: svc.id }].concat(its) : its).map(i => { const s = i.id && svcOf(i.id), p = s && s.price != null ? r2(s.price) : r2(i.value || 0), q = Math.max(1, i.qty || 1); return Object.assign({}, i, { name: s ? s.name : i.name, unit: p, price: r2(p * q), qty: q, min: s && !/^shop-/.test(s.id) ? s.duration || 0 : 0, before: s && s.price != null ? r2(beforeOf(s, d).before * q) : r2(p * q) }); }); }
  function bundlePrice(d, svc){ const l = lines(d, svc), base = r2(l.reduce((t, x) => t + x.price, 0)), B = d.bundle, v = +B.value || 0;
    const final = Math.max(0, r2({ percent: base * (1 - v / 100), amount: base - v, fixed: v, free: base - l.filter(x => x.free).reduce((t, x) => t + x.price, 0) }[B.reward] ?? base)), before = r2(l.reduce((t, x) => t + x.before, 0));
    return { lines: l, base, final: Math.min(final, base), before, min: l.reduce((t, x) => t + x.min * x.qty, 0) }; }
  function bundleQuote(d, svc, c){ const b = bundlePrice(d, svc), saving = r2(b.base - b.final), show = saving > 0 && S.settings.showBefore !== false && d.showBefore !== false && b.before > b.final + .004;
    return { serviceId: svc.id, base: b.base, final: b.final, saving, label: d.name, discountId: d.id, discountIds: [d.id], showBefore: show, before: saving > 0 ? b.before : null, shownSaving: show ? r2(b.before - b.final) : 0, code: c.code || '', codeApplied: !!d.code, codeStatus: d.code ? 'ok' : '', codeNote: '', hints: [],
      offer: { id: d.offerId, slug: d.slug, lines: b.lines, extraMin: Math.max(0, b.min - (svc.duration || 0)), gift: d.bundle.gift || '', credit: +d.bundle.credit || 0 } }; }
  function ownCode(code, ctx){ // codes made in Offers; everything else goes to member.js
    const k = norm(code), d = k && S.discounts.find(x => x.status !== 'deleted' && (x.code === k || x.alias === k)); if (!d) return null;
    const no = reason => ({ ok: false, own: true, code: k, reason }), st = state(d), svc = svcOf(ctx.serviceId); if (st === 'paused' || st === 'deleted') return no('This offer is paused at the moment. You can still book at the usual price.');
    if (st === 'scheduled') return no('This offer starts on ' + fmt(d.start) + '.'); if (st === 'ended') return no('This offer ended on ' + fmt(d.end) + '.'); if (st === 'used up') return no('This offer has been fully used. You can still book at the usual price.');
    if (svc && !covers(d, svc)) return no('This code is not for this service. It covers: ' + reach(d) + '.');
    if (svc && d.bundle) bk.offer = d.slug;
    let cid = ctx.clientId || ''; const f = svc ? fits(d, svc, Object.assign({}, bk, ctx, { code: d.code || k, offer: d.slug, clientId: cid || bk.clientId || me() })) : 'yes'; if (f === 'no') return no('This code does not fit this booking' + (when(d) ? '. It is for: ' + when(d) + '.' : '.'));
    return { ok: true, own: true, code: k, discountId: d.code ? d.id : '', title: d.name, label: d.name, kind: 'own', value: 0, price: svc ? svc.price : null };
  }
  function me(){ try { const m = window.BotanicaMember && window.BotanicaMember.current && window.BotanicaMember.current(); return (m && m.clientId) || ''; } catch (e) { return ''; } }
  async function checkCode(code, ctx){
    const M = window.BotanicaMember || (window.SB && SB.memberReady ? await SB.memberReady : null); if (!M) return null;
    return M.validateCode(code, ctx); // the wrapped version below caches the answer
  }
  async function quoteAsync(serviceId, ctx){ await ready; if (ctx && ctx.code && !CODES.has(codeKey(ctx.code, serviceId))) await checkCode(ctx.code, Object.assign({ serviceId }, ctx)); return quote(serviceId, ctx); }

  /* ---------------- owner actions (roles.js: Members & offers > edit) ---------------- */
  const RL = () => window.BotanicaRoles;
  const canEdit = () => !!(RL() && RL().can('members', 'edit'));
  const guard = () => { if (!canEdit()) throw new Error('Your role can look at discounts but not change them. Ask the owner or a manager.'); };
  const log = (w, d) => { try { RL() && RL().log(w, d); } catch (e) {} };
  const changed = () => { document.dispatchEvent(new CustomEvent('botanica:pricing')); decorate(); };
  function clean(d){
    const pick = (a, ok) => (Array.isArray(a) ? a : []).filter(ok), hhmm = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : '', day = v => /^\d{4}-\d\d-\d\d$/.test(v || '') ? v : '';
    const o = { id: d.id || uid(), name: String(d.name || '').replace(/\s+/g, ' ').trim().slice(0, 60), kind: d.kind === 'amount' ? 'amount' : 'percent', value: r2(d.value), scope: ['all', 'cats', 'services'].includes(d.scope) ? d.scope : 'all',
      cats: pick(d.cats, x => X.cats.some(c => c.id === x)), services: pick(d.services, x => !!svcOf(x)), staff: pick(d.staff, x => X.staff.some(s => s.id === x)), days: pick(d.days, x => DAYS.includes(x)), from: hhmm(d.from), to: hhmm(d.to),
      clients: ['new', 'returning', 'members', 'lapsed', 'birthday', 'list'].includes(d.clients) ? d.clients : 'all', start: day(d.start), end: day(d.end), basis: d.basis === 'booking' ? 'booking' : 'visit', cap: Math.max(0, Math.round(+d.cap || 0)), priority: Math.min(9, Math.max(1, Math.round(+d.priority || 5))),
      stack: !!d.stack, showBefore: d.showBefore !== false, status: d.status === 'active' ? 'active' : 'paused' };
    if (d.offerId){ Object.assign(o, { offerId: String(d.offerId), slug: String(d.slug || '').replace(/[^a-z0-9-]/g, ''), code: norm(d.code).replace(/[^A-Z0-9-]/g, '').slice(0, 20), alias: norm(d.alias).replace(/[^A-Z0-9-]/g, '').slice(0, 20), clientIds: (d.clientIds || []).map(String), key: String(d.key || ''), perClient: Math.max(0, Math.round(+d.perClient || 0)), priv: !!d.priv, bundle: d.bundle ? clone(d.bundle) : null }); if (o.bundle) o.value = o.value || 1; }
    if (!o.name) throw new Error('Give the discount a name. Clients see it in the booking summary.');
    if (!(o.value > 0)) throw new Error('Enter how much to take off.');
    if (o.kind === 'percent' && o.value > 100) throw new Error('A percentage can be 100 at most.');
    if (o.scope === 'cats' && !o.cats.length) throw new Error('Pick at least one category.');
    if (o.scope === 'services' && !o.services.length) throw new Error('Pick at least one service.');
    if (o.start && o.end && o.end < o.start) throw new Error('The end date is before the start date.');
    if (o.from && o.to && o.to <= o.from) throw new Error('The end time must be after the start time.');
    return o;
  }
  function runs(d, on, isNew){ d.runs = d.runs || []; const last = d.runs[d.runs.length - 1], open = last && !last.to; if (on && !open) d.runs.push({ from: Date.now(), kind: d.kind, value: d.value, fresh: !!isNew }); if (on && open) Object.assign(last, { kind: d.kind, value: d.value }); if (!on && open) last.to = Date.now(); }
  async function push(d){ if (api && api.mode === 'supabase'){ const { error } = await api.client.from('discounts').upsert({ id: d.id, status: d.status, body: Object.assign({}, d, { by: undefined }) }); if (error) throw error; } }
  async function save(d){
    guard(); await ready;
    const o = clean(d), i = S.discounts.findIndex(x => x.id === o.id), old = i >= 0 ? S.discounts[i] : null;
    let smaller = false;
    const row = Object.assign({ runs: [], created: today(), by: RL().me().name }, old || {}, o);
    // a changed amount or reach is a new promotion for the 30-day rule unless it is the same discount going further down
    if (old && old.status === 'active' && row.status === 'active' && (row.kind !== old.kind || row.value < old.value || J(row.bundle) !== J(old.bundle))){ row.runs = clone(old.runs || []); runs(row, false); smaller = true; }
    runs(row, row.status === 'active', smaller);
    if (i >= 0) S.discounts[i] = row; else S.discounts.unshift(row);
    if (!persist()) throw new Error('The browser storage is full. Remove a photo in the website editor and try again.');
    await push(row); log((old ? 'Changed discount ' : 'Created discount ') + row.name, summary(row)); changed(); return clone(row);
  }
  async function setStatus(id, st){ guard(); const d = S.discounts.find(x => x.id === id); if (!d) return; d.status = st === 'active' ? 'active' : 'paused'; runs(d, st === 'active'); persist(); await push(d); log((st === 'active' ? 'Turned on' : 'Paused') + ' discount ' + d.name); changed(); }
  // Deleting hides the discount; the row stays so the 30-day price check and old bookings still make sense.
  async function remove(id){ guard(); const d = S.discounts.find(x => x.id === id); if (!d) return; runs(d, false); d.status = 'deleted'; persist(); await push(d); log('Deleted discount ' + d.name); changed(); }
  async function saveSettings(p){ guard(); const o = {}; if ('showBefore' in p) o.showBefore = !!p.showBefore; if (['best', 'priority', 'stack'].includes(p.rule)) o.rule = p.rule; if (['best', 'stack', 'off'].includes(p.codes)) o.codes = p.codes;
    Object.assign(S.settings, o); persist(); if (api && api.mode === 'supabase'){ const { error } = await api.client.from('pricing_settings').upsert({ id: 1, body: S.settings }); if (error) throw error; } log('Changed discount settings', JSON.stringify(o)); changed(); }
  const reach = d => d.scope === 'all' ? 'Every service' : d.scope === 'cats' ? d.cats.map(id => (X.cats.find(c => c.id === id) || {}).name || id).join(', ') : d.services.map(id => (svcOf(id) || {}).name || id).join(', ');
  const summary = d => d.bundle ? 'Several things together' : (d.kind === 'percent' ? d.value + '% off' : eur(d.value) + ' off') + ' · ' + reach(d) + (when(d) ? ' · ' + when(d) : '');
  function stats(id){
    let v = {}; try { v = JSON.parse(localStorage.getItem(VKEY)) || {}; } catch (e) {}
    const b = usedBy(id), sum = f => r2(b.reduce((t, x) => t + (+f(x) || 0), 0)), d = S.discounts.find(x => x.id === id) || {};
    return { views: v[id] || d.viewsCount || 0, bookings: b.length, revenue: sum(x => x.price), given: sum(x => x.saving) };
  }

  /* ---------------- hooks on SBAPI ---------------- */
  function noteHistory(id, price){ const h = S.history[id] = S.history[id] || []; const l = h[h.length - 1]; const p = price == null ? null : r2(price); if (l && l.price === p) return; h.push({ price: p, from: Date.now() }); if (h.length > 60) h.splice(0, h.length - 60); return true; }
  function hook(){
    const ins = api.insert, upd = api.update, cb = api.createBooking, rs = api.reset;
    api.insert = async function(t, row){
      if (t === 'services'){ const r = await ins.apply(api, arguments); X.services.push(r); if (noteHistory(r.id, r.price)) persist(); return r; }
      if (t !== 'bookings') return ins.apply(api, arguments);
      await ready;
      const code = pendCode; pendCode = '';
      if (api.mode === 'supabase'){ // the database sets the price (cms.sql); visitors go through create_booking_priced()
        if ((await api.client.auth.getSession()).data.session) return ins.call(api, t, Object.assign({}, row, code ? { code } : {}));
        const p = {}; Object.keys(row).forEach(k => { p[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = row[k]; }); p.code = code; const of = pendOffer; pendOffer = ''; if (of) p.offer = of; const { data, error } = await api.client.rpc(of ? 'create_booking_offer' : 'create_booking_priced', { p }); if (error) throw error;
        const r = {}; Object.keys(data).forEach(k => { r[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = data[k]; }); lastBooking = r; return r;
      }
      const svc = svcOf(row.serviceId);
      if (svc && svc.price != null && row.price != null && row.basePrice == null && r2(row.price) === r2(svc.price)){
        const q = quote(row.serviceId, { staffId: row.anyStylist ? 'any' : row.staffId, date: row.date, time: row.start, clientId: row.clientId, code, offer: pendOffer, offerKey: bk.offerKey }), O = q.offer; pendOffer = '';
        if (O) row = Object.assign({}, row, { duration: (row.duration || svc.duration) + O.extraMin, offerId: O.id, offerItems: O.lines.map(l => ({ id: l.id || '', name: l.name, qty: l.qty })), offerGift: O.gift, offerCredit: O.credit, notes: ['Offer: ' + q.label + '. Includes ' + O.lines.map(l => (l.qty > 1 ? l.qty + ' x ' : '') + l.name).join(', ') + (O.gift ? '. Gift: ' + O.gift : '') + (O.credit ? '. Credit after the visit: ' + eur(O.credit) : '') + '.', row.notes].filter(Boolean).join(' ') });
        else { const d = S.discounts.find(x => x.id === q.discountId); if (d && d.offerId) row = Object.assign({}, row, { offerId: d.offerId }); }
        if (q.saving > 0 || q.codeApplied || O || q.final !== r2(row.price)) row = Object.assign({}, row, { smartLabel: q.smart ? q.smart.name + ', ' + q.smart.label : '', price: q.final, basePrice: q.base, wasPrice: q.showBefore ? q.before : null, saving: q.saving, discountId: q.discountId, discountIds: q.discountIds, discountLabel: q.label, code: q.codeApplied ? code : '' });
      }
      const r = await ins.call(api, t, row); X.bookings.push(r); lastBooking = r; return r;
    };
    api.update = async function(t, id, patch){
      await ready;
      if (t === 'bookings' && patch && patch.price != null && patch.serviceId){
        const old = X.bookings.find(b => b.id === id), svc = svcOf(patch.serviceId);
        if (old && svc && r2(patch.price) === r2(svc.price)){
          patch = Object.assign({}, patch);
          if (old.serviceId === patch.serviceId) delete patch.price; // same service: keep the price the client agreed to
          else { const q = quote(patch.serviceId, { staffId: patch.staffId || old.staffId, date: patch.date || old.date, time: patch.start || old.start, clientId: patch.clientId || old.clientId, clientKind: clientKind(patch.clientId || old.clientId, id) });
            Object.assign(patch, { price: q.final, basePrice: q.base, wasPrice: q.showBefore ? q.before : null, saving: q.saving, discountId: q.discountId, discountIds: q.discountIds, discountLabel: q.label, code: '' }); }
        }
      }
      const r = await upd.call(api, t, id, patch);
      const put = (a) => { const i = a.findIndex(x => x.id === id); if (i >= 0) a[i] = r; };
      if (t === 'bookings') put(X.bookings);
      if (t === 'services'){ put(X.services); if (noteHistory(id, r.price)){ persist(); log('Changed the price of ' + r.name, r.price == null ? 'Ask the salon' : eur(r.price)); } changed(); }
      return r;
    };
    api.createBooking = function(b){
      const f = document.querySelector('#dVoucher'), typed = f ? f.value.trim().toUpperCase() : '';
      const c = String(b.code || (!b.voucher && typed) || '').toUpperCase();
      pendCode = c && CODES.has(codeKey(c, b.serviceId)) ? c : '';
      pendOffer = bk.offer && quoteOffer(b.serviceId, b) ? bk.offer : '';
      return pendOffer ? roomFor(b).then(ok => { if (!ok) throw new Error('This offer needs a little more time than is free then. Pick another time.'); return cb.apply(api, arguments); }) : cb.apply(api, arguments);
    };
    const av = api.availability; // an offer with extras needs a longer gap in the diary
    api.availability = async function(sid, staffId, date, o){ const l = await av.apply(api, arguments); await ready; const x = bk.offer && quoteOffer(sid, {}); if (!x || !x.offer.extraMin) return l; const out = []; for (const s of l){ const st = []; for (const id of s.staff) if (await gap(id, date, s.time, x.offer.lines.reduce((t, i) => t + i.min * i.qty, 0), o && o.ignoreId)) st.push(id); if (st.length) out.push({ time: s.time, staff: st }); } return out; };
    if (rs) api.reset = async function(){ const r = await rs.apply(api, arguments); await fetchAll(); return r; };
  }
  let pendCode = '', pendOffer = '';
  // the bundle that applies to this service for the visitor on this page, ignoring what they have not picked yet
  function quoteOffer(sid, b){ const d = S.discounts.find(x => x.bundle && x.slug === bk.offer), s = svcOf(sid); if (!d || !s || !covers(d, s) || !['live', 'scheduled'].includes(state(d))) return null; return bundleQuote(d, s, {}); }
  async function gap(staffId, date, start, mins, ignore){ const U = api.util, [set, off] = await Promise.all([api.settings(), api.list('timeOff')]), st = X.staff.find(s => s.id === staffId), h = st && api.staffDayHours(st, set, date, off), a = U.toMin(start), rows = api.busy ? await api.busy(date, date) : X.bookings; return !!h && a + mins <= h[1] && !rows.some(b => b.date === date && b.staffId === staffId && alive(b) && b.id !== ignore && a < U.toMin(b.start) + b.duration && U.toMin(b.start) < a + mins); }
  async function roomFor(b){ const x = quoteOffer(b.serviceId, b); if (!x || !x.offer.extraMin) return true; const l = await api.availability(b.serviceId, b.staffId, b.date); return l.some(s => s.time === b.start); }
  function hookMember(M){
    if (!M || M._bpWrapped) return; M._bpWrapped = true;
    const vc = M.validateCode, rc = M.redeemCode;
    M.validateCode = async function(code, ctx){
      await ready; const own = ownCode(code, ctx || {}), v = own || await vc.apply(M, arguments);
      if (ctx && ctx.serviceId){
        CODES.set(codeKey(code, ctx.serviceId), v);
        if (v && v.ok && v.price != null){ const q = quote(ctx.serviceId, Object.assign({}, bk, ctx, { code })); return Object.assign({}, v, { quote: q, applied: q.codeApplied, note: q.codeNote || v.note }); }
      }
      return v;
    };
    M.redeemCode = async function(code, ctx){
      const b = ctx && ctx.bookingId && X.bookings.find(x => x.id === ctx.bookingId), v = ctx && CODES.get(codeKey(code, ctx.serviceId));
      if (b && b.discountId && !b.code && v && v.kind !== 'freebie') return null; // the discount was the better price: the code stays unused
      if (v && v.own) return { own: true, code: v.code, bookingId: ctx.bookingId || '', discount: b ? b.saving || 0 : 0 };
      const red = await rc.apply(M, arguments);
      if (red && b && b.basePrice != null){ // the redemption record carries the same numbers as the booking
        const auto = (b.discountIds || []).reduce((p, id) => { const d = S.discounts.find(x => x.id === id); return d ? r2(p - cut(d, p)) : p; }, b.basePrice);
        red.discount = r2(auto - b.price); red.revenue = b.price;
        try { const k = 'botanica.member.redemptions', a = JSON.parse(localStorage.getItem(k)) || [], i = a.findIndex(x => x.id === red.id); if (i >= 0){ Object.assign(a[i], { discount: red.discount, revenue: red.revenue }); localStorage.setItem(k, JSON.stringify(a)); } } catch (e) {}
      }
      return red;
    };
  }

  /* ---------------- page decoration ---------------- */
  const CSS = `.bp{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:.1em .45em;white-space:nowrap}.bp-c{justify-content:flex-end}
.bp-was{text-decoration:line-through;text-decoration-thickness:1px;opacity:.78;font-weight:400;font-size:.9em}.bp-now{font-weight:600}
.bp-badge{font:600 11px/1 var(--tight,system-ui),sans-serif;letter-spacing:.01em;background:#2F4A3A;color:#F7F4ED;border-radius:3px;padding:4px 6px;align-self:center}
.bp-c .bp-badge{font-size:10.5px;padding:3px 5px}.receipt .bp-badge{background:none;color:inherit;padding:0;border:0}
.bp-note{margin:8px 0 0;font-size:13px;line-height:1.45;color:var(--ink2,#4B564E)}.bp-note b{color:var(--sage-deep,#2F4A3A);font-weight:600}
.opt .bp-hint{display:block;font-family:var(--sans,system-ui),sans-serif;font-size:12px;color:var(--ink2,#4B564E);margin-top:3px}
.slots button .bp-slot{display:block;font-size:11px;line-height:1.2;opacity:.85}.bp-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.menu td.p{width:auto;padding-left:14px}.menu .bp-c{flex-wrap:nowrap}@media (max-width:767px){.menu .bp-c{flex-wrap:wrap;max-width:150px;row-gap:4px}}`;
  const RX = /€\s?\d[\d,]*(?:\.\d+)?/;
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const pct = q => { const p = q.shownSaving / q.before * 100, n = Math.round(p); return Math.abs(p - n) < 0.06 ? n + '%' : ''; };
  function fill(span, q, o){
    const sig = [q.final, q.showBefore ? q.before : '', o.compact].join('|');
    if (span._sig === sig) return false; span._sig = sig;
    span.className = 'bp' + (o.compact ? ' bp-c' : ''); span.textContent = '';
    if (q.showBefore){
      const was = el('s', 'bp-was', eur(q.before)), now = el('span', 'bp-now', eur(q.final)), bd = el('span', 'bp-badge', 'Save ' + (pct(q) || eur(q.shownSaving)));
      [was, now, bd].forEach(x => x.setAttribute('aria-hidden', 'true'));
      span.append(el('span', 'bp-sr', 'Was ' + eur(q.before) + ', now ' + eur(q.final)), was, now, bd);
    } else span.append(el('span', q.saving > 0 ? 'bp-now' : '', eur(q.final)));
    return true;
  }
  // Swap only the "€149.99" inside the element; words around it ("from", a service name) stay as they are.
  function put(host, q, o){
    if (q.final == null) return false;
    let sp = host._bp;
    if (!sp || !host.contains(sp)){
      sp = document.createElement('span'); host._bp = sp;
      const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let n, hit = null;
      while ((n = w.nextNode())) if (RX.test(n.data)){ hit = n; break; }
      if (hit){ const m = RX.exec(hit.data), tail = hit.splitText(m.index); tail.data = tail.data.slice(m[0].length); tail.before(sp); }
      else if (!host.textContent.trim() || /^ask\b/i.test(host.textContent.trim()) || /^[—-]$/.test(host.textContent.trim())){ host.textContent = ''; host.appendChild(sp); }
      else { host._bp = null; return false; }
    }
    const ch = fill(sp, q, Object.assign({ compact: !!host.closest('td,.receipt,.opt,.bk-sum,[data-price-compact]') }, o));
    if (q.saving > 0 && q.discountId) see(sp, q.discountId);
    return ch;
  }
  const euroIn = (host, amount) => { const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (RX.test(n.data)){ const v = n.data.replace(RX, eur(amount)); if (v !== n.data) n.data = v; return; } };

  // booking page: follow the visitor's choices so the summary quotes the exact service, stylist, day and time
  const bk = { serviceId: '', staffId: '', date: '', time: '', clientId: '', clientKind: '', offer: '', offerKey: '' };
  (function(){ const q = new URLSearchParams(location.search), o = (q.get('offer') || '').replace(/[^a-z0-9-]/g, ''); if (o && document.getElementById('bk')){ bk.offer = o; try { bk.offerKey = q.get('k') || sessionStorage.getItem('botanica.offer.key.' + o) || ''; } catch (e) {} formCode = norm(q.get('code')); } })();
  function readBooking(root){
    const r = (n) => root.querySelectorAll(`input[name="${n}"]`), sv = r('svc'), st = r('sty'), qs = new URLSearchParams(location.search);
    if (sv.length){ const c = [...sv].find(x => x.checked); if (c) bk.serviceId = c.value; }
    else if (!bk.serviceId && svcOf(qs.get('service'))) bk.serviceId = qs.get('service');
    const own = root.querySelector('.bk-sum [data-price-service]'); if (own && svcOf(own.dataset.priceService)) bk.serviceId = own.dataset.priceService;   // with "Add a cut" the booking is another service than the ticked row
    if (st.length){ const c = [...st].find(x => x.checked); bk.staffId = c ? c.value : ''; } else if (qs.get('stylist')) bk.staffId = qs.get('stylist');
    const d = root.querySelector('[data-date][aria-pressed="true"]'), t = root.querySelector('[data-time][aria-pressed="true"]');
    if (d){ bk.date = d.dataset.date; if (root.querySelector('#slots [data-time]')) bk.time = t ? t.dataset.time : ''; }
  }
  const depositOf = (svc, price) => { const P = window.BotanicaPay; if (P && P.depositFor) return P.depositFor(svc, price); return null; };
  function booking(root){
    readBooking(root);
    root.querySelectorAll('.opt input[name="svc"]').forEach(i => {
      const o = i.closest('.opt'), b = o.querySelector('.mt b'), q = quote(i.value, { staffId: bk.staffId, clientId: bk.clientId, clientKind: bk.clientKind }); if (!b) return;
      put(b, q); const h = q.hints[0]; let n = o.querySelector('.bp-hint');
      if (!h){ if (n) n.remove(); return; }
      if (!n){ n = el('small', 'bp-hint'); o.querySelector('.nm').appendChild(n); } const tx = h.label + ': ' + eur(h.final); if (n.textContent !== tx) n.textContent = tx;
    });
    const svc = svcOf(bk.serviceId), sum = root.querySelector('.bk-sum'), ctx = { staffId: bk.staffId, clientId: bk.clientId, clientKind: bk.clientKind, code: formCode, offer: bk.offer, offerKey: bk.offerKey };
    if (bk.time) Object.assign(ctx, { date: bk.date, time: bk.time });
    if (svc && svc.price != null && sum){
      const q = quote(svc.id, ctx), tot = sum.querySelector('.tot b'); if (tot) put(tot, q);
      let n = sum.querySelector('.bp-note'); const parts = [];
      if (q.offer){ const ex = q.offer.lines.filter(l => l.id !== svc.id).map(l => l.name); if (ex.length) parts.push(['Also included', ex.join(', ') + (q.offer.extraMin ? ' (' + q.offer.extraMin + ' min more)' : '')]); if (q.offer.gift) parts.push(['Gift', q.offer.gift]); if (q.offer.credit) parts.push(['After your visit', eur(q.offer.credit) + ' credit for next time']); if (!q.saving) parts.push([q.label, 'at the usual price']); }
      if (q.smart) parts.push([q.smart.name, q.smart.label + ' than usual']); if (q.saving > 0 && !(q.smart && q.smart.delta < 0)) parts.push([q.label, q.showBefore ? 'you save ' + eur(q.shownSaving) : 'discount price']); if (q.codeNote) parts.push(['Your code', q.codeNote]);
      if (!q.saving && q.hints[0]) parts.push([q.hints[0].label, eur(q.hints[0].final)]);
      if (bk.offer && !q.offer){ const w = quoteOffer(svc.id, {}), d = w && S.discounts.find(x => x.id === w.discountId); if (d) parts.push([d.name, eur(w.final) + (when(d) ? ', ' + when(d) : '')]); }
      if (!parts.length && bk.time && !q.saving){ const g = quote(svc.id, { staffId: bk.staffId }); if (g.saving > 0) parts.push([g.label, 'does not run at this time, so this is the usual price.']); }
      const key = JSON.stringify(parts);
      if (!parts.length){ if (n) n.remove(); } else if (!n || n._k !== key){ if (!n){ n = el('p', 'bp-note'); n.setAttribute('role', 'status'); sum.querySelector('.tot').after(n); } n._k = key; n.textContent = ''; parts.forEach((p, i) => { if (i) n.append(document.createElement('br')); n.append(el('b', '', p[0] + ': '), p[1]); }); }
      [...sum.querySelectorAll('.note'), ...root.querySelectorAll('#detForm .demo-banner')].forEach(x => { if (!/deposit/i.test(x.textContent)) return; const p = /(\d+)%/.exec(x.textContent), a = depositOf(svc, q.final); euroIn(x, a || r2(q.final * (p ? +p[1] : 20) / 100)); });
      const head = quote(svc.id, { staffId: bk.staffId, clientId: bk.clientId, clientKind: bk.clientKind }).final;
      root.querySelectorAll('#slots [data-time]').forEach(b => { const s = quote(svc.id, { staffId: bk.staffId, clientId: bk.clientId, clientKind: bk.clientKind, date: bk.date, time: b.dataset.time }); let m = b.querySelector('.bp-slot'); const tx = s.smart && Math.abs(s.final - head) > 0.004 ? s.smart.label : s.final < head - 0.004 ? eur(s.final) : ''; if (tx){ if (!m){ m = el('small', 'bp-slot'); b.appendChild(m); } if (m.textContent !== tx) m.textContent = tx; } else if (m) m.remove(); });
    }
    const done = root.querySelector('.bk-done'), lb = lastBooking;
    if (done && lb && lb.price != null){ const dd = done.querySelector('dl dd'); if (dd) put(dd, { final: lb.price, saving: lb.saving || 0, showBefore: lb.wasPrice != null, before: lb.wasPrice, shownSaving: lb.wasPrice != null ? r2(lb.wasPrice - lb.price) : 0, discountId: null }, { compact: true }); }
  }
  function decorate(){
    if (!isReady || !document.body) return;
    let moved = false;
    document.querySelectorAll('[data-price-service]').forEach(h => {
      if (h.closest('.bk-sum,.bk-done,.opt')) return; // handled with the full booking context
      const q = quote(h.dataset.priceService, { staffId: h.dataset.priceStaff, date: h.dataset.priceDate, time: h.dataset.priceTime });
      if (put(h, q)) moved = true;
      const ln = h.closest('.ln[data-p]'); if (ln && q.final != null && ln.dataset.p !== q.final.toFixed(2)){ ln.dataset.p = q.final.toFixed(2); moved = true; } // the receipt's calculator display
    });
    document.querySelectorAll('[data-price-from]').forEach(h => { const l = X.services.filter(s => s.cat === h.dataset.priceFrom && s.active !== false && s.bookable && s.price != null).map(s => quote(s.id)).sort((a, b) => a.final - b.final)[0]; if (l && put(h, l)) moved = true; });
    const root = document.getElementById('bk'); if (root) booking(root);
    if (moved && document.querySelector('.calc-col')) requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); // home.js measures the receipts again
  }
  // views: once per page load per discount, when a reduced price is really on screen (never in the owner area or the editor preview)
  const seen = new Set(), quiet = () => document.body.classList.contains('dash') || /[?&]cms=/.test(location.search);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); const id = e.target._did; if (seen.has(id)) return; seen.add(id); try { const v = JSON.parse(localStorage.getItem(VKEY)) || {}; v[id] = (v[id] || 0) + 1; localStorage.setItem(VKEY, JSON.stringify(v)); } catch (x) {} if (api.mode === 'supabase') api.client.rpc('discount_seen', { p_id: id }).then(() => {}, () => {}); })) : null;
  function see(n, id){ if (!io || quiet() || seen.has(id) || n._did === id) return; n._did = id; io.observe(n); }

  function wire(){
    const st = document.createElement('style'); st.id = 'bp-css'; st.textContent = CSS; document.head.appendChild(st);
    new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    document.addEventListener('change', async e => {
      const t = e.target; if (!t || !t.closest) return;
      if (t.name === 'svc'){ bk.time = ''; } if (t.name === 'sty') bk.time = '';
      if (t.closest('#bk')) setTimeout(decorate, 0);
      if (t.id === 'dVoucher'){ const c = t.value.trim().toUpperCase(); formCode = ''; if (c && bk.serviceId){ const f = t.form, v = await checkCode(c, { serviceId: bk.serviceId, email: f && f.email ? f.email.value : '', phone: f && f.phone ? f.phone.value : '' }); if (v && v.ok) formCode = c; } decorate(); }
      if (t.id === 'dEmail' || t.id === 'dPhone'){ const f = t.form, em = f.email.value.trim(), ph = f.phone.value.trim(); if ((em || ph) && api.mode !== 'supabase'){ const c = await api.findClient('', em, ph); bk.clientId = c ? c.id : ''; bk.clientKind = c ? '' : 'new'; decorate(); } }
    });
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#bk button'); if (!b) return; if (b.hasAttribute('data-again')){ Object.assign(bk, { serviceId: '', staffId: '', date: '', time: '', clientId: '', clientKind: '', offer: '' }); formCode = ''; lastBooking = null; } if (b.hasAttribute('data-clear-stylist')) bk.staffId = ''; if (b.dataset.date) bk.time = ''; setTimeout(decorate, 0); }, true);
    // till: a walk-in service picked from the list gets today's price (mod-finance.js adds the base price, we correct that line)
    document.addEventListener('change', e => { if (e.target.id !== 'addSvc' || !e.target.value) return; const id = e.target.value, s = svcOf(id), stf = (document.getElementById('posSt') || {}).value, cn = ((document.getElementById('posCl') || {}).value || '').trim(); setTimeout(async () => {
      const cl = cn ? (await api.list('clients')).find(c => c.name === cn) : null, d = new Date(), q = quote(id, { staffId: stf || '', date: today(), time: pad(d.getHours()) + ':' + pad(d.getMinutes()), clientId: cl ? cl.id : '' });
      const u = [...document.querySelectorAll('[data-chg="pos-unit"]')].pop(); if (u && s && (q.saving > 0 || q.smart) && r2(u.value) === r2(s.price)){ u.value = q.final; u.dispatchEvent(new Event('change', { bubbles: true })); } }, 0); }, true);
    window.addEventListener('storage', e => { if (e.key === KEY || e.key === null){ S = load(); changed(); } else if (e.key === 'sb-demo-v1') fetchAll().then(changed); });
  }

  /* ---------------- boot ---------------- */
  function shopRows(){ const v = lsRead('botanica.shop.v1', null); X.extra = X.services.some(s => s.cat === 'shop') || !v ? [] : (v.products || []).filter(p => p.status !== 'deleted').flatMap(p => (p.variants || []).map(x => ({ id: 'shop-' + x.id, cat: 'shop', name: p.name + (x.size ? ' ' + x.size : ''), price: x.price, duration: 0, bookable: false, active: p.status === 'live' }))); }
  async function fetchAll(){
    const safe = t => api.list(t).catch(() => []);
    [X.services, X.cats, X.staff, X.bookings] = await Promise.all([safe('services'), safe('categories'), safe('staff'), safe('bookings')]);
    if (api.mode === 'supabase'){
      const { data } = await api.client.rpc('pricing_state'); // live discounts, settings and what the 30-day check needs; no client data
      if (data){ S.settings = Object.assign({}, DEF, data.settings); S.discounts = (data.discounts || []).map(r => Object.assign({}, r.body, { status: r.status, usesCount: r.uses, viewsCount: r.views }));
        S.history = {}; (data.history || []).forEach(r => (S.history[r.service_id] = S.history[r.service_id] || []).push({ price: r.price == null ? null : +r.price, from: Date.parse(r.valid_from) })); }
    } else { shopRows(); let ch = false; X.services.forEach(s => { if (noteHistory(s.id, s.price)) ch = true; }); if (ch) persist(); } // also catches a price changed on a page without this file
  }
  function smartToo(){ if (window.BotanicaSmartPrice) return window.BotanicaSmartPrice.ready; if (!document.body.classList.contains('dash') && api.mode !== 'supabase' && !lsRead('botanica.smart.v1', null)) return; return new Promise(r => { const n = document.createElement('script'); n.src = 'assets/smart-pricing.js'; n.onload = () => r(window.BotanicaSmartPrice && window.BotanicaSmartPrice.ready); n.onerror = () => r(); document.head.appendChild(n); }); }
  const ready = (async () => {
    for (let i = 0; !window.SBAPI && i < 200; i++) await new Promise(r => setTimeout(r, 25));
    api = window.SBAPI; if (!api) return false;
    await fetchAll(); await smartToo(); isReady = true;
    return true;
  })();
  const hookNow = () => { if (window.SBAPI && !window.SBAPI._bpHooked){ api = window.SBAPI; api._bpHooked = true; hook(); return true; } return !!window.SBAPI; };
  if (!hookNow()){ const t = setInterval(() => { if (hookNow()) clearInterval(t); }, 25); }
  const mt = setInterval(() => { if (window.BotanicaMember){ hookMember(window.BotanicaMember); clearInterval(mt); decorate(); } }, 60); setTimeout(() => clearInterval(mt), 20000);
  // the public side of Offers comes along only when there is something to show
  function offersToo(){ if (window.BotanicaOffers || document.body.classList.contains('dash') || document.querySelector('script[src$="assets/offers.js"]')) return; const on = /[?&]ofprev=/.test(location.search) || (api && api.mode === 'supabase') || (lsRead('botanica.offers.v1', {}).offers || []).some(o => o.status === 'active'); if (!on) return; const n = document.createElement('script'); n.src = 'assets/offers.js'; document.head.appendChild(n); }
  const go = () => { wire(); ready.then(ok => { if (ok){ decorate(); offersToo(); } }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();

  window.BotanicaPricing = { ready, quote, quoteAsync, checkCode, decorate, canEdit, DAYS, eur, state, when, reach, summary, explain, stats,
    discounts: o => clone(S.discounts.filter(d => d.status !== 'deleted' && (o && o.all || !d.bundle && !d.code))), bundle: (d, id) => clone(bundlePrice(d, id && svcOf(id))), bookings: () => clone(X.bookings), usedBy: id => clone(usedBy(id)), lastVisit, inGroup, get: id => { const d = S.discounts.find(x => x.id === id); return d ? clone(d) : null; }, save, setStatus, remove,
    settings: () => clone(S.settings), saveSettings, history: id => clone(S.history[id] || []), before: (id, d) => { const s = svcOf(id); return s && s.price != null ? beforeOf(s, d).before : null; },
    covered: d => X.services.filter(s => s.price != null && s.active !== false && covers(d, s)).map(s => s.id), service: id => { const s = svcOf(id); return s ? clone(s) : null; }, lists: () => clone({ services: X.services.concat(X.extra), cats: X.cats, staff: X.staff }) };
})();
