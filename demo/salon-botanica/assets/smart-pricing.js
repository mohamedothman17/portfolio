/* Salon Botanica: smart pricing. Works out what a price leaves, suggests changes with the reason, and changes prices only inside the owner's limits.
   window.BotanicaSmartPrice = {
     ready                                  Promise
     priceForSlot(id, {date,time,staffId}, menu)   { price, menu, delta, label, name, ruleId } for one slot. There is no client in this call, on purpose.
     held(id, menu)                         the menu price clients see: a rise counts one hour after it was made, so nobody sees a price go up during a visit
     suggest(id?)                           list of { id, kind, item, title, why, numbers, sure, effect, action }  (after .load())
     explain(id, slot?)                     the price of an item in plain words
     history(id?)                           every change, newest first: who or what made it
     cost(id, price?) floorOf(id) fullness(id) note() load() setPrice() undo() autoRun() pause() ...
   }
   BotanicaPricing.quote() stays the one place a price comes from. It asks priceForSlot() and held(); see _build/smartprice_hook.mjs.
   Elements this file fills by itself: [data-smart-price="<service id or shop-<variant id>>"], [data-smart-card], [data-smart-note].
   Data (this browser): localStorage botanica.smart.v1. LIVE: supabase/smart-pricing.sql, where the database works out the slot price again. */
(function(){
  'use strict';
  if (window.BotanicaSmartPrice) return;
  const KEY = 'botanica.smart.v1', DAY = 864e5, GRACE = 36e5, page = document.body.dataset.page || '';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const clone = o => o === undefined ? o : JSON.parse(JSON.stringify(o)), r2 = n => Math.round(+n * 100) / 100;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = n => (n < 0 ? '-' : '') + '€' + (Number.isInteger(r2(Math.abs(n))) ? r2(Math.abs(n)).toLocaleString('en-IE') : Math.abs(n).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
  const PARTS = [['am', 'Before 12', 0, 720], ['mid', '12 to 3', 720, 900], ['pm', 'After 3', 900, 1440]];
  const api = () => window.SBAPI, RL = () => window.BotanicaRoles, SH = () => window.BotanicaShop, live = () => !!(api() && api().mode === 'supabase');
  const dow = d => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(d + 'T12:00').getDay()];
  const mins = t => { const p = String(t).split(':'); return +p[0] * 60 + +p[1]; };
  const isShop = id => /^shop-/.test(id);

  /* ---------------- state ----------------
     Costs start as sample figures, each marked. Two are left open on purpose (card fees, treatments): the page asks for them instead of guessing. */
  const NOTE = 'Some of our prices depend on the time you pick, because some times are quieter than others. The price is the same for everyone who looks at that time, and it does not change after you book.';
  const fresh = () => ({ v: 1, paused: false, practice: false,
    cost: { vat: 9, vatShop: 23, pay: { kind: 'pct', senior: 40, junior: 30 }, month: 3258, chairs: 4, cardPct: null, cardFix: null, hour: null,
      prod: { colour: 9.5, balayage: 16, cutting: 1.5, styling: 1.5, treatments: null, addons: 4 } },
    sample: ['pay', 'rent', 'prod', 'vat'], items: {}, rules: [], levels: {}, old: [], raises: [], log: [], comps: [], hidden: {}, note: { text: NOTE, on: true }, loss: 5, own: {} });
  let S = fresh(), rev = 0;
  function pull(){ const v = read(KEY, null), f = fresh(); S = v && v.v === 1 ? Object.assign(f, v, { cost: Object.assign(f.cost, v.cost), note: Object.assign(f.note, v.note) }) : f; rev++; }
  pull();
  let X = { services: [], cats: [], staff: [], bookings: [], settings: null, timeOff: [], full: false };
  const svcOf = id => { if (!isShop(id)) return X.services.find(s => s.id === id) || null; const r = shopOf(id); return r && { id, name: r.p.name + (r.v.size ? ', ' + r.v.size : ''), cat: 'shop', price: r.v.price, cost: r.v.cost, duration: 0, shop: r }; };
  function shopOf(id){ const vid = id.slice(5); if (SH()) return SH().variant(vid); for (const p of (read('botanica.shop.v1', {}).products || [])) for (const v of p.variants || []) if (v.id === vid) return { p, v }; return null; }
  const items = () => X.services.filter(s => s.price != null && s.active !== false).concat(SH() ? SH().products('live').flatMap(p => p.variants.map(v => svcOf('shop-' + v.id))) : []);

  /* ---------------- who may change what ---------------- */
  // Owner and Manager. A role the owner made herself counts when it may edit both finance and members.
  function allowed(){ if (!RL()) return false; const r = RL().me().role; return ['owner', 'manager'].includes(r) || (!RL().BUILTIN[r] && RL().can('finance', 'edit') && RL().can('members', 'edit')); }
  const guard = () => { if (!allowed()) throw new Error('Only the owner or a manager can change prices here.'); };
  const who = () => RL() ? RL().me().name : 'Owner';

  function persist(){
    S.old = S.old.filter(o => o.until > Date.now()); S.raises = S.raises.filter(r => r.at + GRACE > Date.now()); S.log = S.log.slice(0, 500);
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { throw new Error('The browser storage is full. Remove a photo in the website editor and try again.'); }
    rev++; window.dispatchEvent(new CustomEvent('botanica:smart')); if (window.BotanicaPricing) window.BotanicaPricing.decorate();
  }
  // Before anything that shapes a slot price changes, keep the old rules for an hour. Clients get the lower of old and new, so a rise never lands in the middle of a visit.
  const keepOld = () => { S.old.push(clone({ until: Date.now() + GRACE, rules: S.rules, levels: S.levels, items: Object.fromEntries(Object.entries(S.items).map(([k, v]) => [k, { mode: v.mode, floor: v.floor, ceil: v.ceil }])), paused: S.paused })); };
  function record(e){ const row = Object.assign({ id: uid('sp'), at: Date.now(), who: who(), how: 'By hand' }, e); S.log.unshift(row); if (RL()) RL().log('Smart pricing: ' + row.what, [row.name, row.from != null && row.to != null && typeof row.to === 'number' ? eur(row.from) + ' to ' + eur(row.to) : ''].filter(Boolean).join(', ')); pushLive(row); return row; }

  /* ---------------- live database (not run yet) ---------------- */
  async function pullLive(){ const { data } = await api().client.rpc('smart_state'); if (data){ Object.assign(S, { paused: !!data.paused, rules: data.rules || [], levels: data.levels || {}, raises: data.raises || [], old: data.old || [], items: data.items || {} }); Object.assign(S.note, data.note); rev++; }
    if (allowed()){ const { data: d } = await api().client.rpc('smart_owner_state'); if (d){ Object.assign(S.cost, d.cost); ['sample', 'log', 'comps', 'hidden', 'loss', 'items'].forEach(k => { if (d[k] != null) S[k] = d[k]; }); rev++; } } }
  function pushLive(row){ if (!live() || !allowed()) return; const b = clone(S); delete b.log; delete b.comps; b.items = Object.fromEntries(Object.entries(b.items).map(([k, v]) => [k, Object.assign({}, v, { floor: floorOf(k) })])); api().client.rpc('smart_save', { p_state: b, p_log: row, p_comps: S.comps }).then(({ error }) => { if (error) console.warn('Smart pricing was not saved: ' + error.message); }); }

  /* ---------------- what a price leaves ---------------- */
  const wk = () => { const h = (X.settings || {}).salonHours || {}; return Object.values(h).reduce((t, x) => t + (x ? (mins(x[1]) - mins(x[0])) / 60 : 0), 0); };
  const chairHour = () => S.cost.month != null && S.cost.chairs > 0 && wk() ? S.cost.month / (wk() * 4.33 * S.cost.chairs) : null;
  const item = id => S.items[id] || {};
  // one VAT figure: once Finance has its settings, its rates are used here too (services and products)
  let fvAt = 0, fv = null; const finVat = () => { if (Date.now() - fvAt > 400){ fvAt = Date.now(); fv = null; const s = read('botanica.fin.set', null); if (s && s.vatV >= 2 && Array.isArray(s.vat)){ const r = id => { const v = s.vat.find(x => x.id === id); return v ? +v.rate : null; }; fv = { vat: r(s.svcVat), vatShop: r(s.retailVat) }; } } return fv; };
  const vatRates = () => { const f = finVat() || {}; return { vat: f.vat != null ? f.vat : S.cost.vat, vatShop: f.vatShop != null ? f.vatShop : S.cost.vatShop, fin: !!finVat() }; };
  const prodCost = s => item(s.id).prod != null ? item(s.id).prod : s.cat === 'shop' ? (SH() && SH().isDig(s.shop.p) ? 0 : s.cost > 0 ? +s.cost : null) : S.cost.prod[s.cat] != null ? S.cost.prod[s.cat] : null;
  function isSample(s){ const o = item(s.id); if (s.cat === 'shop') return !!(s.shop && s.shop.p.sample) && o.prod == null; return S.sample.some(k => k === 'pay' || k === 'rent' || (k === 'prod' && o.prod == null)); }
  function cost(id, price){
    const s = svcOf(id); if (!s || (price == null && s.price == null)) return null;
    const c = S.cost, p = price == null ? +s.price : +price, shop = s.cat === 'shop', vr = vatRates()[shop ? 'vatShop' : 'vat'], miss = [];
    if (vr == null) miss.push('VAT rate'); const net = p / (1 + (vr || 0) / 100), prod = prodCost(s); if (prod == null) miss.push(shop ? 'what you pay for it' : 'product used');
    const hr = s.duration / 60, ch = chairHour(); if (!shop && ch == null) miss.push('rent and bills');
    let pay = 0; if (!shop){ if (c.pay.senior == null) miss.push('stylist pay'); else pay = c.pay.kind === 'pct' ? net * c.pay.senior / 100 : hr * c.pay.senior; }
    if (c.cardPct == null) miss.push('card fee'); const card = p * (c.cardPct || 0) / 100 + (c.cardPct == null ? 0 : c.cardFix || 0), chair = shop ? 0 : hr * (ch || 0), out = (prod || 0) + chair + pay + card, left = net - out;
    return { id, name: s.name, price: r2(p), vat: r2(p - net), product: prod == null ? null : r2(prod), chair: r2(chair), pay: r2(pay), card: r2(card), total: r2(out + p - net), left: r2(left), margin: net ? Math.round(left / net * 100) : 0, perHour: hr > 0 ? r2(left / hr) : null, missing: miss, complete: !miss.length, sample: isSample(s), minutes: s.duration };
  }
  // the lowest price that still leaves `want` per chair hour. Everything in cost() is a straight line in the price, so two points give the answer.
  function priceLeaving(id, want){ const a = cost(id, 0), b = cost(id, 100); if (!a || !a.complete) return null; const k = (b.left - a.left) / 100; return k > 0 ? (want - a.left) / k : null; }
  function floorOf(id){ const o = item(id); if (o.floor != null) return o.floor; const s = svcOf(id); if (!s) return null; const h = S.cost.hour; if (h == null) return null; const p = priceLeaving(id, s.cat === 'shop' ? 0 : h * s.duration / 60); return p == null ? null : Math.ceil(p * 100 - .001) / 100; }
  const even = id => { const p = priceLeaving(id, 0); return p == null ? null : Math.ceil(p); }; // nothing left over at this price

  /* ---------------- the price of one slot ---------------- */
  const inScope = (r, s) => s.cat !== 'shop' && (r.scope === 'all' ? s.cat !== 'addons' : r.scope === 'cats' ? (r.cats || []).includes(s.cat) : (r.ids || []).includes(s.id));
  const ruleOn = (r, s, slot) => r.on && inScope(r, s) && r.days.includes(dow(slot.date)) && mins(slot.time) >= mins(r.from) && mins(slot.time) < mins(r.to);
  const moved = (menu, r) => r.unit === 'eur' ? +r.value : Math.round(menu * r.value / 100);
  function slotPrice(cfg, s, slot, menu){
    const none = { price: menu, delta: 0 }, o = (cfg.items || {})[s.id] || {}; if (cfg.paused || o.mode === 'off') return none;
    const low = o.floor != null ? o.floor : floorOf(s.id) != null ? floorOf(s.id) : even(s.id);   // without a floor a cut stops where nothing is left; without costs there is no cut
    const cut = by => low == null || menu <= low ? menu : Math.max(low, r2(menu - by)), up = by => o.ceil != null ? Math.max(menu, Math.min(o.ceil, r2(menu + by))) : r2(menu + by);
    let best = none; const L = slot.staffId && slot.staffId !== 'any' && (cfg.levels || {})[slot.staffId], from = menu;
    if (L && s.cat !== 'addons'){ const p = cut(moved(menu, L)); if (p < menu) best = { price: p, name: L.name, ruleId: 'level-' + slot.staffId }; }
    if (slot.date && slot.time){ const hit = (cfg.rules || []).filter(r => ruleOn(r, s, slot)).map(r => ({ price: r.kind === 'less' ? cut(moved(from, r)) : up(moved(from, r)), name: r.name, ruleId: r.id })).filter(x => x.price !== menu).sort((a, b) => a.price - b.price)[0];
      if (hit && (best === none || hit.price < best.price)) best = hit; }
    return Object.assign({ delta: 0 }, best, { delta: r2(best.price - menu) });
  }
  function priceForSlot(id, slot, menu){
    const s = svcOf(id), m = menu != null ? r2(menu) : s && s.price != null ? held(id, s.price) : null, z = { price: m, menu: m, delta: 0, label: '', name: '', ruleId: '' };
    if (!s || m == null || isShop(id)) return z;
    let p = slotPrice(S, s, slot || {}, m); S.old.forEach(o => { if (o.until > Date.now()){ const q = slotPrice(o, s, slot || {}, m); if (q.price < p.price - .004) p = q; } });
    return Object.assign(z, p, { menu: m, label: p.delta ? eur(Math.abs(p.delta)) + (p.delta < 0 ? ' less' : ' more') : '' });
  }
  function held(id, menu){ const l = S.raises.filter(r => r.id === id && r.at + GRACE > Date.now() && r.from > 0 && r.from < menu); return l.length ? Math.min(menu, ...l.map(r => r.from)) : menu; }
  function note(){ const any = !S.paused && (S.rules.some(r => r.on) || Object.keys(S.levels).length), auto = !S.paused && Object.values(S.items).some(i => i.mode === 'auto'); return S.note.on && S.note.text && (any || auto) ? S.note.text : ''; }

  /* ---------------- how full ---------------- */
  // Practice bookings: made up, the same every time, only so the owner can see how the page behaves. Never used by automatic changes.
  let PR = null; function practice(){
    if (PR) return PR; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = [], by = id => X.services.find(s => s.id === id), pop = { q: ['cut-wcb', 'sty-bd-long', 'col-tint-bd', 'tr-gloss', 'sty-ghd'], b: ['bal-bot-full-cut', 'cut-wcb', 'bal-face-bd', 'bal-hh-cut', 'cut-wcb'] };
    for (let i = 56; i >= 1; i--){ const d = api().util.addDays(api().util.today(), -i), w = dow(d); X.staff.filter(s => s.active !== false).forEach(st => { const h = api().staffDayHours(st, X.settings, d, []); if (!h) return; let m = h[0]; while (m < h[1] - 15){ const busy = w === 'sat' || (w === 'fri' && m >= 720), slow = (w === 'tue' || w === 'wed') && m >= 720 && m < 900, s = by((busy ? pop.b : pop.q)[Math.floor(rnd() * 5)]) || X.services[0]; if (rnd() < (busy ? .97 : slow ? .22 : .6) && m + s.duration <= h[1]){ out.push({ date: d, start: api().util.toTime(m), duration: s.duration, staffId: st.id, serviceId: s.id, status: 'done', price: s.price }); m += s.duration; } else m += busy ? 15 : 45; } }); }
    return PR = { bookings: out, sold: Object.fromEntries((SH() ? SH().products('live') : []).flatMap((p, i) => p.variants.map(v => ['shop-' + v.id, i % 4 === 0 ? 1 : 9]))) };
  }
  let D = null, DR = '';
  function data(real){
    const on = S.practice && !real && !live(), k = [on, X.bookings.length, rev, real].join(); if (D && DR === k) return D; DR = k;
    const T = api().util.today(), from = api().util.addDays(T, -56), all = (on ? practice().bookings : X.bookings).filter(b => b.status !== 'cancelled' && b.status !== 'no-show' && b.date < T && b.date >= from), first = all.reduce((a, b) => b.date < a ? b.date : a, T), weeks = Math.max(0, Math.round((new Date(T) - new Date(first)) / DAY) / 7);
    const cell = {}; DAYS.forEach(([d]) => PARTS.forEach(([p]) => { cell[d + p] = { open: 0, busy: 0 }; }));
    for (let d = first; d < T; d = api().util.addDays(d, 1)) X.staff.forEach(st => { const h = api().staffDayHours(st, X.settings, d, X.timeOff); if (h) PARTS.forEach(([p, , a, z]) => { cell[dow(d) + p].open += Math.max(0, Math.min(z, h[1]) - Math.max(a, h[0])); }); });
    all.forEach(b => PARTS.forEach(([p, , a, z]) => { const m = mins(b.start); cell[dow(b.date) + p].busy += Math.max(0, Math.min(z, m + b.duration) - Math.max(a, m)); }));
    Object.values(cell).forEach(c => { c.full = c.open ? Math.min(1, c.busy / c.open) : null; });
    return D = { on, all, weeks, n: all.length, cell, enough: weeks >= 4 && all.length >= 40 };
  }
  const partOf = t => PARTS.find(p => mins(t) >= p[2] && mins(t) < p[3])[0];
  function fullness(id, real){
    if (isShop(id)){ const o = sales(id); return o; }
    const d = data(real), l = d.all.filter(b => b.serviceId === id), n = l.length, enough = d.weeks >= 4 && n >= 12;
    return { n, weeks: d.weeks, enough, practice: d.on, month: d.weeks ? r2(n / d.weeks * 4.33) : 0, full: enough ? l.reduce((t, b) => t + (d.cell[dow(b.date) + partOf(b.start)].full || 0), 0) / n : null };
  }
  function sales(id){
    const r = shopOf(id), stock = r ? (SH() ? SH().stockOf(r.v) : r.v.stock) : 0; if (S.practice && !live()){ const n = practice().sold[id] || 0; return { n, weeks: 8, enough: true, practice: true, month: r2(n / 8 * 4.33), stock, lasts: n ? stock / (n / 8) : 99 }; }
    const os = SH() ? SH().orders().filter(o => o.paid) : [], first = os.reduce((a, o) => Math.min(a, Date.parse(o.d) || a), Date.now()), weeks = Math.min(8, (Date.now() - first) / DAY / 7);
    const n = os.filter(o => Date.now() - Date.parse(o.d) < 56 * DAY).reduce((t, o) => t + (o.lines || []).filter(l => 'shop-' + l.v === id).reduce((a, l) => a + (+l.q || 1), 0), 0);
    return { n, weeks, enough: weeks >= 8 && os.length >= 20, practice: false, month: weeks ? r2(n / weeks * 4.33) : 0, stock, lasts: n ? stock / (n / weeks) : 99 };
  }

  /* ---------------- suggestions ---------------- */
  const pc = n => Math.round(n * 100) + '%';
  function sureOf(n, exact, smp){ return exact ? smp ? { level: 'Low', why: 'The arithmetic is exact, but some costs are still sample figures. Put yours in first.' } : { level: 'High', why: 'This is arithmetic from your own costs.' } : n >= 40 ? { level: 'Medium', why: n + ' bookings to go on. How clients react to a new price is still a guess.' } : { level: 'Low', why: 'Only ' + n + ' bookings to go on.' }; }
  function suggest(only, o){
    const real = !!(o && o.real), d = data(real), out = [], list = items().filter(s => (!only || s.id === only) && item(s.id).mode !== 'off'), tag = d.on;
    const add = x => out.push(Object.assign({ practice: false }, x));
    list.forEach(s => {
      const c = cost(s.id), f = fullness(s.id, real), fl = floorOf(s.id), p = +s.price;
      if (fl != null && c.complete && p < fl - .004) add({ id: 'floor:' + s.id, kind: 'floor', item: s.id, title: `Raise ${s.name} from ${eur(p)} to ${eur(Math.ceil(fl))}`, why: `At ${eur(p)} it is below the lowest price you said you would take.`, numbers: [['Price now', eur(p)], ['Your floor', eur(fl)], ['Left after costs now', eur(c.left)]], sure: sureOf(0, true, c.sample), effect: { lo: r2(cost(s.id, Math.ceil(fl)).left - c.left), hi: r2(cost(s.id, Math.ceil(fl)).left - c.left), per: s.cat === 'shop' ? 'more on each one sold' : 'more on each booking', note: 'If clients keep booking it.' }, action: { type: 'price', to: Math.ceil(fl) } });
      else if (c.complete && c.left < 0 && fl == null) add({ id: 'loss:' + s.id, kind: 'floor', item: s.id, title: `${s.name} costs more than it brings in`, why: `After VAT, product, pay, chair time and card fees, each one leaves ${eur(c.left)}.`, numbers: [['Price now', eur(p)], ['Price where nothing is lost', eur(even(s.id))]], sure: sureOf(0, true, c.sample), effect: { lo: -c.left, hi: -c.left, per: 'more on each booking', note: 'If clients keep booking it.' }, action: { type: 'price', to: even(s.id) } });
      if (s.cat === 'shop'){
        if (f.enough && f.stock >= 6 && f.lasts > 26 && c.complete){ const to = Math.max(Math.round(p * .9), fl != null ? fl : even(s.id)); if (to < p - .5) add({ id: 'stock:' + s.id, kind: 'stock', item: s.id, practice: f.practice, title: `Lower ${s.name} to ${eur(to)}`, why: `${f.n} sold in 8 weeks and ${f.stock} on the shelf. At that pace the shelf lasts ${f.lasts > 98 ? 'more than two years' : Math.round(f.lasts / 4.33) + ' months'}.`, numbers: [['Sold in 8 weeks', f.n], ['On the shelf', f.stock], ['Left on each one', eur(c.left) + ' now, ' + eur(cost(s.id, to).left) + ' after']], sure: { level: 'Low', why: 'A lower price does not always sell more. A mention at the basin may do more.' }, effect: { lo: r2(f.month * (cost(s.id, to).left - c.left)), hi: r2(f.month * 2 * cost(s.id, to).left - f.month * c.left), per: 'a month', note: 'From no extra sales to twice as many.' }, action: { type: 'price', to } }); }
        return;
      }
      if (!f.enough || !c.complete) return;
      if (f.full >= .85){ const to = Math.min(Math.round(p * 1.05), item(s.id).ceil != null ? item(s.id).ceil : 1e9); if (to > p + .5){ const c2 = cost(s.id, to), lo = r2(f.month * .9 * c2.left - f.month * c.left), hi = r2(f.month * (c2.left - c.left)); add({ id: 'raise:' + s.id, kind: 'raise', item: s.id, practice: tag, title: `Raise ${s.name} from ${eur(p)} to ${eur(to)}`, why: `When people book it, ${pc(f.full)} of the chair time is taken. There is little room to do more of it.`, numbers: [['Bookings in 8 weeks', f.n], ['Chair time taken then', pc(f.full)], ['Left after costs', eur(c.left) + ' now, ' + eur(c2.left) + ' after']], sure: sureOf(f.n), effect: { lo, hi, per: 'a month', note: 'From one in ten clients not booking it any more, to all of them staying.' }, action: { type: 'price', to } }); } }
      else if (f.full <= .4){ const lowest = fl != null ? fl : even(s.id), to = Math.max(Math.round(p * .95), lowest); if (to < p - .5){ const c2 = cost(s.id, to); add({ id: 'lower:' + s.id, kind: 'lower', item: s.id, practice: tag, title: `Try ${s.name} at ${eur(to)}`, why: `When people book it, only ${pc(f.full)} of the chair time is taken.`, numbers: [['Bookings in 8 weeks', f.n], ['Chair time taken then', pc(f.full)], ['Left after costs', eur(c.left) + ' now, ' + eur(c2.left) + ' after']], sure: { level: 'Low', why: 'A small cut often changes nothing. A quiet-time price is usually safer.' }, effect: { lo: r2(f.month * (c2.left - c.left)), hi: r2(f.month * 1.2 * c2.left - f.month * c.left), per: 'a month', note: 'From no extra bookings to one in five more.' }, action: { type: 'price', to } }); } }
    });
    if (only) return out;
    // quiet times
    if (d.enough){ const q = []; DAYS.forEach(([k, nm]) => PARTS.forEach(([p, pn, a, z]) => { const c = d.cell[k + p]; if (c.open > 0 && c.full <= .4 && !S.rules.some(r => r.kind === 'less' && r.days.includes(k) && mins(r.from) < z && mins(r.to) > a)) q.push({ k, nm, p, pn, a, z, full: c.full }); }));
      const P = {}; q.forEach(x => (P[x.p] = P[x.p] || []).push(x)); Object.values(P).forEach(l => { const a = l[0], hrs = [a.a || 540, Math.min(a.z, 1140)], avg = l.reduce((t, x) => t + x.full, 0) / l.length, here = d.all.filter(b => l.some(x => x.k === dow(b.date) && partOf(b.start) === x.p)), price = here.length ? here.reduce((t, b) => t + (b.price || 0), 0) / here.length : 60, by = Math.max(5, Math.round(price / 10 / 5) * 5), had = here.length / d.weeks * 4.33, lefts = here.map(b => cost(b.serviceId)).filter(c => c && c.complete), left = lefts.length ? lefts.reduce((t, c) => t + c.left, 0) / lefts.length : null; if (left == null) return;
        add({ id: 'quiet:' + a.p + l.map(x => x.k).join(''), kind: 'quiet', practice: tag, title: `Take ${eur(by)} off on ${l.map(x => x.nm).join(' and ')}, ${a.pn.toLowerCase()}`, why: `Only ${pc(avg)} of the chair time is taken then. The rest of the week stays at the normal price.`, numbers: [['Chair time taken', pc(avg)], ['Bookings there each month', Math.round(had)], ['Average price there', eur(Math.round(price))]], sure: sureOf(here.length), effect: { lo: r2(-had * by), hi: r2(4.33 * 2 * l.length * (left - by) - had * by), per: 'a month', note: `From no extra bookings (you only give the ${eur(by)} away) to two more bookings on each of those days every week.` }, action: { type: 'rule', rule: { name: 'Quieter times', kind: 'less', unit: 'eur', value: by, days: l.map(x => x.k), from: api().util.toTime(hrs[0]), to: api().util.toTime(hrs[1]), scope: 'all' } } }); }); }
    // stylist level
    X.staff.filter(s => s.active !== false && /junior/i.test(s.role) && !S.levels[s.id]).forEach(st => { const n = d.all.filter(b => b.staffId === st.id).length; add({ id: 'level:' + st.id, kind: 'level', title: `Give ${st.name} a lower price`, why: `${st.name} is a ${st.role.toLowerCase()} and costs the same to book as a senior. A step between them gives clients a cheaper way in and leaves the seniors for those who want one.`, numbers: [['Working days a week', Object.values(st.hours || {}).filter(Boolean).length], ['Step', '15% less'], ['Bookings in the last weeks', n]], sure: { level: 'Low', why: 'It depends on how you see that level. You decide the step.' }, effect: null, effectNote: 'Not worked out. It depends on who moves from a senior to ' + st.name + '.', action: { type: 'level', staffId: st.id, level: { name: st.name + '’s price', unit: 'pct', value: 15 } } }); });
    // long or thick hair
    if (!X.services.some(s => /long|thick/i.test(s.name) && s.cat === 'addons')){ const ch = chairHour(), c = cost('bal-bot-full-bd') || cost((X.services.find(s => s.cat === 'balayage' && s.price) || {}).id); if (c && c.complete && c.perHour != null && ch != null){ const amt = Math.max(5, Math.ceil((ch * .5 + (c.pay / (c.minutes / 60)) * .5 + (c.product || 0) * .5) * (1 + S.cost.vat / 100) / 5) * 5); add({ id: 'long:add', kind: 'long', title: `Add "Long or thick hair" at about ${eur(amt)}`, why: 'Colour on long or thick hair takes more product and more time, and the price is the same today.', numbers: [['Half an hour more of chair and stylist', eur(Math.round(ch * .5 + c.pay / (c.minutes / 60) * .5))], ['Half as much product again', eur(r2((c.product || 0) * .5))]], sure: { level: 'Low', why: 'Half an hour and half the product again are assumptions. Time a few appointments first.' }, effect: null, effectNote: 'It covers cost. It is not extra profit.', action: { type: 'link', href: 'dashboard.html#services', label: 'Open Services & prices' } }); } }
    // bundle: two services the same client has on one day, or the most booked pair of a colour and a treatment
    if (d.enough){ const top = c => X.services.filter(s => s.cat === c && s.price).map(s => [s, d.all.filter(b => b.serviceId === s.id).length]).sort((a, b) => b[1] - a[1])[0], a = top('balayage'), t = X.services.find(s => s.id === 'tr-gloss') || (top('treatments') || [])[0]; if (a && a[1] >= 12 && t){ const ca = cost(a[0].id), ct = cost(t.id), sum = r2(a[0].price + t.price), b = Math.round(sum - t.price * .25); if (ca.complete && ct.complete){ const both = r2(ca.left + ct.left - (sum - b) / (1 + S.cost.vat / 100) * (S.cost.pay.kind === 'pct' ? 1 - S.cost.pay.senior / 100 : 1)); add({ id: 'bundle:' + a[0].id, kind: 'bundle', practice: tag, title: `Offer ${a[0].name} with ${t.name} for ${eur(b)}`, why: `${a[0].name} is one of your most booked services, and ${t.name.toLowerCase()} needs only ${t.duration} minutes more.`, numbers: [['Separately', eur(sum)], ['Together', eur(b)], ['Left after costs', eur(both)]], sure: sureOf(a[1]), effect: { lo: 0, hi: r2(a[1] / d.weeks * 4.33 * .2 * Math.max(0, both - ca.left)), per: 'a month', note: 'From nobody to one in five of those clients taking it.' }, action: { type: 'link', href: 'offers.html#new', label: 'Make it in Offers' } }); } } }
    // tidy up
    const odd = list.filter(s => s.cat !== 'shop' && Math.abs(s.price * 100 % 100 - 99) < .5); if (odd.length > 2) add({ id: 'round:all', kind: 'round', title: `Round ${odd.length} prices to whole euros`, why: 'Whole euros are easier to say at the desk and to read on the list.', numbers: [['Example', odd[0].name + ', ' + eur(odd[0].price) + ' to ' + eur(Math.round(odd[0].price))], ['Change on each', '1 cent']], sure: { level: 'High', why: 'It is a matter of taste, not of money.' }, effect: null, effectNote: 'Next to nothing. It is only tidier.', action: { type: 'prices', list: odd.map(s => ({ id: s.id, to: Math.round(s.price) })) } });
    const rank = { floor: 0, raise: 1, quiet: 2, stock: 3, lower: 4, bundle: 5, level: 6, long: 7, round: 8 };
    return out.filter(x => !(S.hidden[x.id] > Date.now())).sort((a, b) => rank[a.kind] - rank[b.kind]);
  }

  /* ---------------- changing prices ---------------- */
  let mine = 0;
  // a rise waits its hour only if clients could see the old price: the item was on sale, and the price was above zero (a new item starts at 0 or blank)
  const onSale = s => !!s && (s.shop ? s.shop.p.status === 'live' : s.active !== false), raise = (id, from, to, seen) => { if (seen && from > 0 && to > from) S.raises.push({ id, from: r2(from), at: Date.now() }); };
  async function setPrice(id, to, o){
    o = o || {}; if (!o.auto) guard(); const s = svcOf(id); if (!s) throw new Error('That item is no longer on the list.'); to = r2(to); const from = r2(s.price), fl = floorOf(id);
    if (!(to > 0)) throw new Error('Enter a price above zero.');
    if (fl != null && to < fl - .004 && to < from) throw new Error(`${eur(to)} is below your floor of ${eur(fl)}. Lower the floor first if you mean it.`);
    if (to === from) return null;
    mine++; try {
      if (isShop(id)){ const p = clone(s.shop.p); p.variants.find(v => 'shop-' + v.id === id).price = to; await SH().save(p); }
      else { const r = await api().update('services', id, { price: to }), i = X.services.findIndex(x => x.id === id); if (i >= 0) X.services[i] = r || Object.assign({}, s, { price: to }); }
    } finally { mine--; }
    raise(id, from, to, onSale(s));
    const row = record({ kind: 'price', item: id, name: s.name, from, to, what: to > from ? 'raised a price' : 'lowered a price', why: o.why || '', how: o.auto ? 'Automatic' : o.how || 'By hand', who: o.auto ? 'Smart pricing' : who(), batch: o.batch || '', undoes: o.undoes || '' });
    if (!o.quiet) persist(); return row;
  }
  // A price changed somewhere else (Services & prices, the product editor) is written in the same history.
  function watch(){
    const A = api(), u = A.update; A.update = async function(t, id, patch){ const old = t === 'services' ? X.services.find(s => s.id === id) : null, was = old ? old.price : null, seen = onSale(old), r = await u.apply(A, arguments);
      if (t === 'services'){ const i = X.services.findIndex(s => s.id === id); if (i >= 0) X.services[i] = Object.assign({}, r); if (!mine) elsewhere(id, r.name, was, r.price, 'Services & prices', seen); } return r; };
    if (SH()){ const sv = SH().save; SH().save = function(p){ const was = {}; const o = SH().product(p.id), seen = !!o && o.status === 'live'; (o && o !== p ? o.variants : []).forEach(v => { was[v.id] = v.price; }); const r = sv.apply(SH(), arguments); if (!mine && seen) p.variants.forEach(v => { if (was[v.id] != null) elsewhere('shop-' + v.id, p.name + (v.size ? ', ' + v.size : ''), was[v.id], v.price, 'Products', true); }); return r; }; }
  }
  function elsewhere(id, name, from, to, where, seen){ if (from == null || to == null || r2(from) === r2(to)) return; raise(id, from, to, seen); S.log.unshift({ id: uid('sp'), at: Date.now(), who: who(), how: where, kind: 'price', item: id, name, from: r2(from), to: r2(to), what: to > from ? 'raised a price' : 'lowered a price', why: '' }); persist(); }

  async function apply(sg){
    guard(); const a = sg.action, why = sg.title;
    if (a.type === 'price') return setPrice(sg.item, a.to, { why: sg.why, how: 'From a suggestion' });
    if (a.type === 'prices'){ const b = uid('b'); for (const x of a.list) await setPrice(x.id, x.to, { why, how: 'From a suggestion', batch: b, quiet: true }); persist(); return S.log.find(l => l.batch === b); }
    if (a.type === 'rule') return saveRule(Object.assign({ on: true }, a.rule), 'From a suggestion');
    if (a.type === 'level') return setLevel(a.staffId, a.level, 'From a suggestion');
  }
  const hide = id => { guard(); S.hidden[id] = Date.now() + 30 * DAY; persist(); };
  const RKEY = ['id', 'name', 'kind', 'unit', 'value', 'days', 'from', 'to', 'scope', 'cats', 'ids', 'on'];
  function saveRule(r, how){
    guard(); r = Object.fromEntries(RKEY.filter(k => r[k] != null).map(k => [k, r[k]])); r.value = +r.value; if (!String(r.name || '').trim()) throw new Error('Give it a name clients will understand.'); if (!(r.value > 0)) throw new Error('Enter how much, above zero.'); if (r.unit === 'pct' && r.value > 50) throw new Error('Keep it at 50% or less.');
    if (!r.days || !r.days.length) throw new Error('Pick at least one day.'); if (!(mins(r.to) > mins(r.from))) throw new Error('The end time must be after the start time.'); if (r.scope === 'cats' && !(r.cats || []).length) throw new Error('Pick at least one group of services.');
    keepOld(); const i = S.rules.findIndex(x => x.id === r.id), was = i >= 0 ? clone(S.rules[i]) : null; if (i >= 0) S.rules[i] = r; else { r.id = uid('r'); S.rules.push(r); }
    const row = record({ kind: 'rule', item: r.id, name: r.name, was, now: clone(r), what: !was ? 'added a time price' : was.on !== r.on ? (r.on ? 'turned on a time price' : 'turned off a time price') : 'changed a time price', how: how || 'By hand', detail: ruleText(r) }); persist(); return row;
  }
  function dropRule(id){ guard(); const was = S.rules.find(r => r.id === id); if (!was) return; keepOld(); S.rules = S.rules.filter(r => r.id !== id); const row = record({ kind: 'rule', item: id, name: was.name, was: clone(was), now: null, what: 'deleted a time price', detail: ruleText(was) }); persist(); return row; }
  function setLevel(sid, L, how){ guard(); const st = X.staff.find(s => s.id === sid) || {}, was = S.levels[sid] || null; if (L && !(L.value > 0 && L.value <= (L.unit === 'pct' ? 50 : 200))) throw new Error('Enter how much less, up to 50%.'); keepOld(); if (L) S.levels[sid] = L; else delete S.levels[sid]; const row = record({ kind: 'level', item: sid, name: st.name || sid, was: clone(was), now: clone(L || null), what: L ? 'set a stylist price' : 'removed a stylist price', how: how || 'By hand', detail: L ? (L.unit === 'pct' ? L.value + '%' : eur(L.value)) + ' less with ' + st.name : '' }); persist(); return row; }
  function setItem(id, p){
    guard(); const s = svcOf(id), was = clone(item(id)), n = Object.assign({}, was, p), num = k => { if (n[k] === '' || n[k] == null) delete n[k]; else { n[k] = +n[k]; if (!(n[k] >= 0)) throw new Error('Prices and costs are numbers, zero or more.'); } }; ['floor', 'ceil', 'step', 'every', 'prod'].forEach(num);
    if (n.floor != null && n.ceil != null && n.ceil < n.floor) throw new Error('The highest price must be above the floor.');
    if (n.mode === 'auto'){ const m = [['floor', 'a floor'], ['ceil', 'a highest price'], ['step', 'a largest step'], ['every', 'how often']].filter(([k]) => !(n[k] > 0)).map(x => x[1]); if (m.length) throw new Error('Automatic needs ' + m.join(', ') + '.'); const c = cost(id), left = c.missing.filter(x => !(n.prod != null && x === 'product used')); if (left.length) throw new Error('Automatic needs every cost first. Missing: ' + left.join(', ') + '.'); }
    keepOld(); S.items[id] = n; const md = { off: 'Off', auto: 'Automatic within limits' }; const row = record({ kind: 'item', item: id, name: s.name, was, now: clone(n), what: (was.mode || 'suggest') !== (n.mode || 'suggest') ? 'set to ' + (md[n.mode] || 'Suggest only') : 'changed limits or costs' }); persist(); return row;
  }
  function setCost(p, answered){ guard(); const was = clone({ cost: S.cost, sample: S.sample }); keepOld(); Object.entries(p).forEach(([k, v]) => { S.cost[k] = v; }); S.sample = S.sample.filter(x => x !== answered); record({ kind: 'cost', item: answered || '', name: 'Costs', was, now: clone({ cost: S.cost, sample: S.sample }), what: 'changed the costs' }); persist(); }
  function pause(on){ guard(); if (S.paused === on) return; keepOld(); S.paused = on; const row = record({ kind: 'pause', item: '', name: 'Everything', was: !on, now: on, what: on ? 'paused smart pricing' : 'started smart pricing again' }); persist(); return row; }
  async function undo(logId){
    guard(); const e = S.log.find(l => l.id === logId); if (!e || e.undone) throw new Error('This change was already undone.');
    const one = async x => { const s = svcOf(x.item); if (!s) throw new Error(x.name + ' is no longer on the list.'); if (r2(s.price) !== x.to) throw new Error(`${x.name} was changed again since then, to ${eur(s.price)}. Undo the newest change first.`); };
    if (e.kind === 'price'){ const l = e.batch ? S.log.filter(x => x.batch === e.batch && !x.undone) : [e]; for (const x of l) await one(x); for (const x of l){ const fl = floorOf(x.item); if (fl != null && x.from < fl - .004) throw new Error(`The old price of ${x.name}, ${eur(x.from)}, is below your floor of ${eur(fl)}.`); } const nb = l.length > 1 ? uid('b') : ''; for (const x of l){ await setPrice(x.item, x.from, { how: 'Undo', why: 'Put back', undoes: x.id, batch: nb, quiet: true }); x.undone = who(); } persist(); return; }
    const again = S.log.find(l => l.kind === e.kind && l.item === e.item && l.at >= e.at && l.id !== e.id && !l.undone && S.log.indexOf(l) < S.log.indexOf(e)); if (again && again.how !== 'Undo') throw new Error('There is a newer change to the same thing. Undo that one first.');
    keepOld(); if (e.kind === 'rule'){ S.rules = S.rules.filter(r => r.id !== e.item); if (e.was) S.rules.push(e.was); } if (e.kind === 'level'){ if (e.was) S.levels[e.item] = e.was; else delete S.levels[e.item]; } if (e.kind === 'item') S.items[e.item] = e.was; if (e.kind === 'cost'){ S.cost = clone(e.was.cost); S.sample = clone(e.was.sample); } if (e.kind === 'pause') S.paused = e.was;
    e.undone = who(); record({ kind: e.kind, item: e.item, name: e.name, was: e.now, now: e.was, how: 'Undo', what: 'undid: ' + e.what, undoes: e.id, undone: 'x' }); persist();
  }

  /* ---------------- automatic, inside the limits ---------------- */
  // Real bookings only. One step at a time, never under the floor or over the highest price, and not again before the owner's interval is over.
  function autoPlan(now){
    now = now || Date.now(); if (S.paused) return [];
    return Object.entries(S.items).filter(([, i]) => i.mode === 'auto').map(([id, i]) => { const s = svcOf(id), last = S.log.find(l => l.kind === 'price' && l.item === id), x = { id, name: s && s.name, from: s && r2(s.price), to: null, why: '' };
      if (!s) return null; if (last && now - last.at < i.every * DAY){ x.why = 'Changed less than ' + i.every + ' days ago.'; return x; }
      const sg = suggest(id, { real: true }).find(g => g.action.type === 'price'); if (!sg){ const f = fullness(id, true), c = cost(id); x.why = !c.complete ? 'Costs are missing.' : f.enough ? 'No reason to change it.' : 'Not enough ' + (isShop(id) ? 'sales' : 'bookings') + ' yet.'; return x; }
      const want = sg.action.to - x.from, to = r2(Math.max(i.floor, Math.min(i.ceil, x.from + Math.sign(want) * Math.min(Math.abs(want), i.step)))); if (to === x.from || Math.sign(to - x.from) !== Math.sign(want)) { x.why = 'It is already at your limit.'; return x; } x.to = to; x.why = sg.why; return x; }).filter(Boolean);
  }
  async function autoRun(now){ const done = []; for (const x of autoPlan(now)) if (x.to != null) done.push(await setPrice(x.id, x.to, { auto: true, why: x.why, quiet: true })); if (done.length) persist(); return done; }

  /* ---------------- words ---------------- */
  const dayText = l => { const n = DAYS.filter(d => l.includes(d[0])).map(d => d[1]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || ''; };
  const scopeText = r => r.scope === 'all' ? 'every service' : r.scope === 'cats' ? (r.cats || []).map(c => (X.cats.find(x => x.id === c) || {}).name || c).join(', ') : (r.ids || []).map(i => (svcOf(i) || {}).name || i).join(', ');
  const ruleText = r => `${r.unit === 'eur' ? eur(r.value) : r.value + '%'} ${r.kind}, ${dayText(r.days)}, ${r.from} to ${r.to}, on ${scopeText(r)}`;
  function explain(id, slot){
    const s = svcOf(id); if (!s || s.price == null) return 'This item has no price yet.'; const out = [], h = held(id, s.price); if (h < s.price) out.push(`The new price of ${eur(s.price)} shows to clients one hour after the change. Until then they pay ${eur(h)}.`);
    if (slot){ const p = priceForSlot(id, slot); out.push(p.delta ? `${eur(p.price)} at this time: ${eur(p.menu)} on the menu, ${p.label} because of "${p.name}". Everyone who looks at this time sees the same price.` : `${eur(p.menu)}, the menu price.`); return out.join(' '); }
    const c = cost(id); if (c.product == null || !c.complete) out.push('Still missing: ' + c.missing.join(', ') + '.'); if (c.product != null) out.push(`At ${eur(c.price)}, ${eur(c.left)} is left after costs${c.perHour != null ? ', or ' + eur(c.perHour) + ' for each chair hour' : ''}.${c.sample ? ' Some of the costs are sample figures.' : ''}`); const f = floorOf(id); if (f != null) out.push(s.price < f ? `This is below your floor of ${eur(f)}.` : `Your floor is ${eur(f)}.`); return out.join(' ');
  }

  /* ---------------- small pieces for other pages ---------------- */
  function css(){ if (document.querySelector('link[href$="smart-pricing.css"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/smart-pricing.css'; document.head.appendChild(l); }
  function hint(id){
    const s = svcOf(id); if (!s || s.price == null) return null; const c = cost(id), f = floorOf(id), g = suggest(id)[0];
    if (item(id).mode === 'off') return { tone: '', text: 'Smart pricing is off here' };
    if (c.product == null) return { tone: '', text: 'Add its product cost to see what is left' };
    if (f != null && s.price < f - .004) return { tone: 'bad', text: `Below your floor of ${eur(f)}` };
    const t = `${eur(c.left)} left after costs${c.complete ? '' : ', before ' + c.missing.join(' and ')}${c.sample ? ', sample figures' : ''}`; if (g && !g.practice && g.action.to != null) return { tone: 'tip', text: t + '. Suggested: ' + eur(g.action.to) }; return { tone: '', text: t };
  }
  function card(){
    const l = suggest().filter(g => !g.practice), pl = Object.values(S.items).filter(i => i.mode === 'auto').length, on = S.rules.filter(r => r.on).length, need = missing().length;
    return `<div class="spc"><h3>Smart pricing</h3><p class="spc-n">${S.paused ? 'Everything is paused.' : l.length ? `<b>${l.length}</b> ${l.length === 1 ? 'suggestion' : 'suggestions'} to look at` : 'Nothing to suggest today'}</p>${l[0] && !S.paused ? `<p>${esc(l[0].title)}.${S.sample.some(k => k !== 'vat') ? ' Worked out with sample costs.' : ''}</p>` : ''}<p class="spc-s">${[on ? on + (on === 1 ? ' time price is on' : ' time prices are on') : 'No time prices', pl ? pl + (pl === 1 ? ' item changes by itself' : ' items change by themselves') : 'nothing changes by itself'].join(', ')}.${need ? ` ${need} ${need === 1 ? 'cost is' : 'costs are'} still missing.` : ''}</p><a class="dbtn" href="smart-pricing.html${l.length ? '#suggestions' : ''}">${need ? 'Add the missing costs' : l.length ? 'See the suggestions' : 'Open smart pricing'}</a></div>`;
  }
  const missing = () => { const c = S.cost, m = []; if (c.cardPct == null) m.push(['card', 'Card fees']); if (c.month == null || !(c.chairs > 0)) m.push(['rent', 'Rent and bills']); if (c.pay.senior == null) m.push(['pay', 'Stylist pay']); if (c.vat == null) m.push(['vat', 'VAT']); X.cats.filter(k => c.prod[k.id] == null && X.services.some(s => s.cat === k.id && s.price != null && s.active !== false && item(s.id).prod == null)).forEach(k => m.push(['prod', 'Product used for ' + k.name.toLowerCase()])); return m; };
  let paintT = 0; function paint(){
    clearTimeout(paintT); paintT = setTimeout(async () => {
      const el = document.querySelectorAll('[data-smart-price],[data-smart-card]'); if (el.length && allowed()){ css(); await load(); el.forEach(n => { const k = rev + '|' + X.bookings.length + (n.dataset.smartPrice || ''); if (n._sp === k) return; n._sp = k; if (n.hasAttribute('data-smart-card')) n.innerHTML = card(); else { const h = hint(n.dataset.smartPrice); n.className = 'sph' + (h && h.tone ? ' sph-' + h.tone : ''); n.innerHTML = h ? `<a href="smart-pricing.html#item/${encodeURIComponent(n.dataset.smartPrice)}">${esc(h.text)}</a>` : ''; } }); }
      // the public note: in booking it stands under the times, before she picks
      const box = document.querySelector('#bk #slots'), t = note(); if (box){ let n = box.parentElement.querySelector(':scope > .sp-note'); if (!t || !box.querySelector('[data-time]')){ if (n) n.remove(); } else { if (!n){ n = document.createElement('p'); n.className = 'sp-note'; n.style.cssText = 'margin:14px 0 0;font-size:14px;line-height:1.5;max-width:60ch;opacity:.86'; box.after(n); } if (n.textContent !== t) n.textContent = t; } }
      document.querySelectorAll('[data-smart-note]').forEach(n => { if (n.textContent !== t) n.textContent = t; n.hidden = !t; });
    }, 60); }

  /* ---------------- boot ---------------- */
  let loading = null;
  async function lists(){ const A = api(), safe = t => A.list(t).catch(() => []); [X.services, X.cats, X.staff, X.settings] = await Promise.all([safe('services'), safe('categories'), safe('staff'), A.settings()]); X.services = clone(X.services); }
  function load(force){ if (force) loading = null; return loading = loading || (async () => { await ready; if (force) await lists(); [X.bookings, X.timeOff] = await Promise.all([api().list('bookings').catch(() => []), api().list('timeOff').catch(() => [])]); X.full = true; })(); } // bookings are read for the owner only
  const ready = (async () => { for (let i = 0; !window.SBAPI && i < 200; i++) await new Promise(r => setTimeout(r, 25)); if (!api()) return false; await lists(); if (live()) await pullLive().catch(e => console.warn('Smart pricing: ' + e.message)); watch(); return true; })();
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === null){ pull(); if (window.BotanicaPricing) window.BotanicaPricing.decorate(); paint(); } else if (e.key === 'sb-demo-v1') ready.then(() => load(true)).then(paint); });
  window.addEventListener('botanica:smart', paint);
  ready.then(() => { new MutationObserver(paint).observe(document.body, { childList: true, subtree: true }); paint(); });

  window.BotanicaSmartPrice = { vatRates, ready, load, suggest, priceForSlot, held, explain, history: id => clone(S.log.filter(l => !id || l.item === id)), cost, floorOf, even, fullness, note, hint, card, missing, allowed,
    setPrice, apply, undo, hide, saveRule, dropRule, setLevel, setItem, setCost, pause, autoPlan, autoRun, ruleText, dayText, scopeText, eur, esc, DAYS, PARTS, NOTE, GRACE,
    data: () => data(), items, item: id => clone(item(id)), get: id => clone(svcOf(id)), chairHour, weekHours: wk, state: () => S, lists: () => X, isSample, prodCost: id => { const s = svcOf(id); return s && prodCost(s); },
    save(fn){ guard(); fn(S); persist(); pushLive(null); }, record, reset(){ guard(); localStorage.removeItem(KEY); pull(); D = null; persist(); } };
})();
