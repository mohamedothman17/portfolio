/* Salon Botanica: offers (demo). Data and the public side: offer.html, the home section, the top bar, price list tags and stylist pages.
   Loaded by pricing.js on public pages when an offer is running, and by offer.html and offers.html directly. The owner screens are in offers-admin.js.
   window.BotanicaOffers = { ready, list, get, save, remove, engineOf, price, state, stats, url, cardHTML, pageHTML, ... }
   Prices: an offer never has its own price maths. engineOf(offer) turns it into a row for BotanicaPricing (assets/pricing.js), which prices the booking, the
   deposit, the till and the shop. Offers that came from Members & offers keep their old codes and stay on member.js.
   Data: localStorage "botanica.offers.v1" and ".ev" (views and clicks). LIVE: supabase/offers.sql. Private offers are never listed on a page. */
(function(){
  'use strict';
  if (window.BotanicaOffers) return;
  const KEY = 'botanica.offers.v1', EV = 'botanica.offers.ev', PV = 'botanica.offers.preview';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = v => JSON.parse(JSON.stringify(v)), r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const eur = v => '€' + (Number.isInteger(+v) ? String(+v) : Number(v).toFixed(2));
  const day = (s, y) => new Date(s + 'T12:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: y ? 'numeric' : undefined });
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const slugify = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'offer';
  const P = () => window.BotanicaPricing, SRC = v => /^(assets\/[\w\-/.]+\.(jpe?g|png|webp)|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"'<>]+)$/i.test(v || '') ? v : 'assets/media/interior-real.jpg';
  /* Pictures: the salon's own photos (assets/media/demo-content), only those its manifest marks as having no client face in them. */
  const DC = 'assets/media/demo-content/', hr = n => DC + 'hair-result-' + n + '.jpg', inn = n => DC + 'interior-' + n + '.jpg', PHOTO = inn('02');
  const BYWORD = [[/copper|\bred\b/i, [hr('11')]], [/gloss|toner|shine/i, [hr('35'), hr('07')]], [/blonde|babylight|highlight|foil/i, [hr('34'), hr('15'), hr('09')]], [/olaplex|keratin|bond|treat|mask|smooth/i, [hr('07'), hr('35')]], [/up.?style|bridal|wedding|debs/i, [hr('23'), inn('roses')]], [/blow|ghd|curl|wave/i, [hr('13'), hr('01'), hr('23')]], [/fringe|bob|cut|trim|restyle/i, [hr('36'), hr('27'), hr('16')]]];
  const BYCAT = { colour: [hr('35'), hr('11'), hr('01')], balayage: [hr('20'), hr('05'), hr('18'), hr('28')], cutting: [hr('36'), hr('27'), hr('16')], styling: [hr('13'), hr('23'), hr('01')], treatments: [hr('07'), hr('35')], shop: [DC + 'products-metal-detox.jpg'] };
  const ROOMS = [inn('mirrors-sun'), inn('stations-plants'), inn('03'), inn('window-seating'), inn('roses'), inn('02')];
  function photosFor(o){ const i = o.items[0], c = i && (i.t === 'cat' ? i.id : (svc(i.id) || {}).cat), n = i && i.t !== 'cat' ? (svc(i.id) || {}).name || i.name || '' : '', w = c === 'balayage' || c === 'shop' ? [] : (BYWORD.find(x => x[0].test(n)) || [0, []])[1]; return [...new Set([].concat(i && i.t === 'course' ? [inn('stations-plants')] : i && i.t === 'voucher' ? [inn('roses')] : [], w, BYCAT[c] || [], ROOMS))]; }
  const photoFor = o => { const used = S.offers.filter(x => x.id !== o.id && x.status !== 'deleted').map(x => x.photo), l = photosFor(o); return l.find(p => !used.includes(p)) || l[0]; }; // the first fitting one no other offer uses
  const OLDPIC = /assets\/media\/svc-\w+\.jpg$/; // the drawn pictures this area used before
  let S = read(KEY, { v: 1, offers: [] });
  const persist = () => { if (!write(KEY, S)) throw new Error('The browser storage is full. Use a smaller picture.'); };

  const blank = () => ({ id: 'o_' + Math.random().toString(36).slice(2, 9), slug: '', title: '', line: '', photo: PHOTO, focus: 50, idea: '', together: false, items: [], reward: { kind: 'percent', value: 10, free: '', gift: '', credit: 10 },
    who: { kind: 'all', label: '', clients: [], key: '' }, when: { start: '', end: '', days: [], from: '', to: '', basis: 'visit' }, staff: [], cap: 0, perClient: 1, mode: 'auto', code: '', stack: false, showBefore: true, terms: '', where: { home: true, banner: false, popup: false, tag: true, staff: false }, status: 'draft', engine: '', created: today() });
  const get = k => { const o = S.offers.find(x => x.id === k || (k && x.slug === k)); return o ? clone(o) : null; };
  const list = () => clone(S.offers.filter(o => o.status !== 'deleted'));
  const did = o => o.discountId || 'd_' + o.id; // an offer made from a discount keeps that row, so its price history carries on
  const isPriv = o => ['label', 'list', 'one'].includes(o.who.kind);
  const svc = id => P() && P().service(id);
  const mains = o => o.items.filter(i => i.t === 'service' && (svc(i.id) || {}).bookable !== false);

  /* ---------------- offer -> pricing row ---------------- */
  function expand(o){ const L = P().lists(); return o.items.flatMap(i => i.t === 'cat' ? L.services.filter(s => s.cat === i.id && s.active !== false && s.price != null && s.bookable !== false).map(s => ({ t: 'service', id: s.id })) : [i]); }
  // 'price' = a plain lower price that applies by itself; 'together' = counts when the visitor comes for the offer; 'hand' = nothing bookable in it; 'member' = old member codes
  function engineKind(o){ if (o.engine === 'member') return 'member'; const it = expand(o).filter(i => ['service', 'product'].includes(i.t)); if (!it.length || (o.together && !mains(o).length)) return 'hand'; return !o.together && ['percent', 'amount'].includes(o.reward.kind) ? 'price' : 'together'; }
  function engineOf(o, status){
    const k = engineKind(o); if (k === 'hand' || k === 'member') return null;
    const it = expand(o), W = o.when, who = { all: 'all', new: 'new', returning: 'returning', members: 'members', lapsed: 'lapsed', birthday: 'birthday' }[o.who.kind] || 'list', R = o.reward;
    const d = { id: did(o), name: o.title || 'Offer', kind: R.kind === 'amount' ? 'amount' : 'percent', value: ['percent', 'amount'].includes(R.kind) ? +R.value : 1, scope: 'services', services: it.filter(i => ['service', 'product'].includes(i.t)).map(i => i.id), staff: o.staff || [], days: W.days, from: W.from, to: W.to, clients: who, clientIds: o.who.clients || [], start: W.start, end: W.end, basis: W.basis,
      cap: +o.cap || 0, perClient: +o.perClient || 0, priority: 5, stack: !!o.stack, showBefore: o.showBefore !== false, status: status || (o.status === 'active' ? 'active' : 'paused'), offerId: o.id, slug: o.slug || slugify(o.title), code: o.mode === 'code' ? o.code : '', alias: o.mode === 'code' ? '' : o.alias || '', key: o.who.key || '', priv: isPriv(o), bundle: null };
    if (k === 'together'){
      const ex = i => ({ id: i.id && ['service', 'addon', 'product'].includes(i.t) ? i.id : '', name: i.name || '', value: +i.value || 0, qty: i.qty || 1, free: !!i.free });
      const free = R.kind === 'free' && R.free ? [{ id: R.free, name: '', value: 0, qty: 1, free: true }] : [];
      const all = it.map(ex), m = o.together ? [mains(o)[0].id] : d.services.filter(id => !/^shop-/.test(id));
      d.services = m; d.bundle = { any: !o.together, items: o.together ? all.sort((a, b) => (b.id === m[0]) - (a.id === m[0])).concat(free) : it.filter(i => i.t === 'addon').map(ex).concat(free), reward: R.kind, value: +R.value || 0, gift: R.kind === 'gift' ? R.gift : '', credit: R.kind === 'credit' ? +R.credit || 0 : 0 };
    }
    return d;
  }
  // What one line of the offer costs: { base, final, before, show, min, lines }
  function price(o, id){
    const p = P(), k = engineKind(o), d = engineOf(o), R = o.reward;
    if (k === 'member'){ const s = svc(id); if (!s || s.price == null) return null; const f = r2(s.price - Math.min(s.price, R.kind === 'percent' ? s.price * R.value / 100 : R.kind === 'amount' ? +R.value : 0)), ex = R.kind === 'gift' ? [{ name: R.gift, price: 0 }] : []; return { base: s.price, final: f, before: s.price, show: f < s.price, min: s.duration || 0, lines: [{ id, name: s.name, price: s.price }].concat(ex) }; }
    if (k === 'hand'){ const l = o.items.map(i => ({ name: i.name || 'Included', price: (+i.value || 0) * (i.qty || 1), qty: i.qty || 1 })), base = r2(l.reduce((t, x) => t + x.price, 0)), f = r2(Math.max(0, { percent: base * (1 - R.value / 100), amount: base - R.value, fixed: +R.value }[R.kind] ?? base)); return { base, final: Math.min(base, f), before: base, show: f < base, min: 0, lines: l }; }
    if (k === 'together'){ const m = id || d.services[0]; if (!m) return null; const b = p.bundle(d, m); return { base: b.base, final: b.final, before: b.before, show: o.showBefore !== false && p.settings().showBefore !== false && b.before > b.final + .004, min: b.min, lines: b.lines }; }
    const s = svc(id || d.services[0]); if (!s || s.price == null) return null;
    let f = r2(s.price - Math.min(s.price, d.kind === 'percent' ? s.price * d.value / 100 : d.value)); if (o.status === 'active' && !isPriv(o)){ const q = p.quote(s.id, { code: d.code }); if (q.final != null && q.final < f) f = q.final; } // a better discount wins in the booking, so say so here too
    const b = p.before(s.id, p.get(d.id) || d); return { base: s.price, final: f, before: b, show: o.showBefore !== false && p.settings().showBefore !== false && b > f + .004, min: s.duration || 0, lines: [{ id: s.id, name: s.name, price: s.price }] };
  }
  const serviceIds = o => { const k = engineKind(o); if (k === 'member'){ const c = o.items.filter(i => i.t === 'cat').map(i => i.id); return P().lists().services.filter(s => s.cat !== 'shop' && s.bookable && s.active !== false && s.price != null && (!c.length || c.includes(s.cat))).map(s => s.id); } const d = engineOf(o); return d ? d.services : []; };
  function memberRow(o){ return read('botanica.member.offers', []).find(x => x.id === (o.memberId || 'of_' + o.id)) || null; }
  function state(o){
    if (['draft', 'deleted'].includes(o.status)) return o.status;
    const t = today(), d = P() && P().get(did(o)), W = o.when;
    if (o.endedOn) return 'ended';
    if (o.status === 'paused') return W.end && t > W.end ? 'ended' : 'paused';
    if (d) return P().state(d);
    if (W.end && t > W.end) return 'ended'; if (W.start && t < W.start) return 'scheduled';
    if (o.engine === 'member' && o.cap && read('botanica.member.redemptions', []).filter(r => r.offerId === o.memberId).length >= o.cap) return 'used up';
    return 'live';
  }
  const used = o => o.engine === 'member' ? read('botanica.member.redemptions', []).filter(r => r.offerId === o.memberId).length : P().usedBy(did(o)).length;
  const left = o => o.cap ? Math.max(0, o.cap - used(o)) : null;

  /* ---------------- words ---------------- */
  function headline(o, id){ // the price in one breath
    const R = o.reward, k = engineKind(o), ids = serviceIds(o), one = o.together || ids.length === 1 || id, p = one ? price(o, id || ids[0]) : null;
    if (R.kind === 'none') return { now: '' };
    if (R.kind === 'gift') return { now: 'With ' + (R.gift || 'a gift') };
    if (R.kind === 'credit') return { now: eur(R.credit) + ' back', sub: 'to spend next time' };
    if (R.kind === 'free' && !one) return { now: 'Free ' + ((svc(R.free) || {}).name || 'extra').replace(/\s*\(.*\)/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) };
    if (p && p.final != null && p.base) return { now: eur(p.final), was: p.show ? eur(p.before) : '', sub: p.show ? '' : k === 'hand' ? '' : '' };
    return { now: R.kind === 'percent' ? R.value + '% off' : R.kind === 'amount' ? eur(R.value) + ' off' : R.kind === 'fixed' ? eur(R.value) : '' };
  }
  const DN = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }, join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function facts(o){ // only true ones: a date the owner set, a number that is counted
    const W = o.when, f = [], n = left(o); if (W.end) f.push((W.basis === 'booking' ? 'Book by ' : 'For visits until ') + day(W.end)); if (W.days.length) f.push(join(W.days.map(x => DN[x] + 's'))); if (W.from && W.to) f.push(W.from + ' to ' + W.to); else if (W.to) f.push('Before ' + W.to); else if (W.from) f.push('From ' + W.from);
    if (o.staff.length && P()) f.push('With ' + join(P().lists().staff.filter(s => o.staff.includes(s.id)).map(s => s.name))); if (n != null) f.push(n === o.cap ? 'Limited to ' + o.cap : n + ' of ' + o.cap + ' left'); return f; }
  const WHO = { all: '', new: 'For your first visit', returning: 'For clients who have been before', members: 'For Botanica members', lapsed: 'For clients we have not seen for 8 weeks', birthday: 'For your birthday month', label: 'For the people we invited', list: 'For the people we invited', one: 'Just for you' };
  const url = (o, abs) => { const u = 'offer.html?id=' + encodeURIComponent(o.slug || slugify(o.title)) + (isPriv(o) && o.who.key ? '&k=' + o.who.key : ''); return abs ? new URL(u, location.href).href : u; };
  function bookUrl(o, id){
    const q = new URLSearchParams(), t = o.items[0] || {}, k = engineKind(o), ids = serviceIds(o).filter(x => !/^shop-/.test(x)), s = id || (ids.length === 1 || o.together ? ids[0] : '');
    if (!ids.length) return t.t === 'course' ? 'course.html?id=' + encodeURIComponent(t.id) : t.t === 'voucher' ? 'vouchers.html' : t.t === 'product' ? 'shop.html' : 'book.html';
    if (s) q.set('service', s); else { const c = o.items.find(i => i.t === 'cat'); if (c) q.set('service', c.id); } if ((o.staff || []).length === 1) q.set('stylist', o.staff[0]); if (k === 'together') q.set('offer', o.slug); if (o.code && (o.mode === 'code' || k === 'member')) q.set('code', o.code); if (isPriv(o) && o.who.key){ q.set('offer', o.slug); q.set('k', o.who.key); }
    return 'book.html?' + q + '#book';
  }
  const autoLine = o => { const ids = serviceIds(o), n = id => (svc(id) || {}).name || ''; return o.line || (o.together ? join(price(o) ? price(o).lines.map(l => l.name) : []) : ids.length === 1 ? n(ids[0]) : ids.length ? 'On ' + ids.length + ' services' : ''); };

  /* ---------------- pieces ---------------- */
  const pic = (o, a) => `<img src="${esc(SRC(o.photo))}" alt="${esc(a || '')}" style="object-position:50% ${+o.focus || 50}%" loading="lazy" decoding="async">`;
  const priceHTML = h => !h.now ? '' : `<span class="of-price">${h.was ? `<span class="sr">Was ${h.was}, now ${h.now}</span><s aria-hidden="true">${h.was}</s> ` : ''}<b${h.was ? ' aria-hidden="true"' : ''}>${esc(h.now)}</b>${h.sub ? ' <small>' + esc(h.sub) + '</small>' : ''}</span>`;
  function cardHTML(o, opt){ opt = opt || {}; const f = facts(o); const tag = opt.tag || 'a'; return `<${tag} class="of-card" ${tag === 'a' ? `href="${esc(url(o))}"` : ''} data-of="${esc(o.id)}" data-ofp="${esc(opt.place || '')}"><span class="of-ph">${pic(o)}</span><span class="of-lab"><span class="of-t">${esc(o.title || 'Untitled offer')}</span><span class="of-l">${esc(autoLine(o))}</span>${priceHTML(headline(o))}${f.length ? `<span class="of-f">${esc(f[0])}</span>` : ''}</span></${tag}>`; }
  function pageHTML(o){
    const st = state(o), over = ['ended', 'used up'].includes(st), ids = serviceIds(o), one = o.together || ids.length === 1 || engineKind(o) === 'hand', p = one ? price(o, ids[0]) : null, h = headline(o), f = facts(o), hand = engineKind(o) === 'hand', R = o.reward;
    const cta = hand ? ({ course: 'See the course', voucher: 'See gift vouchers', product: 'Go to the shop' }[(o.items[0] || {}).t] || 'Book') : one ? 'Book this' : 'Choose your service';
    const rows = p && (p.lines.length > 1 || p.base > p.final) ? `<table class="of-rows"><caption>What you get</caption>${p.lines.map(l => `<tr><td>${esc((l.qty > 1 ? l.qty + ' × ' : '') + l.name)}</td><td>${l.free && R.kind === 'free' ? '<s>' + eur(l.price) + '</s> Free' : l.price ? eur(l.price) : 'Included'}</td></tr>`).join('')}${p.base > p.final + .004 ? `<tr class="sum"><td>${p.lines.length > 1 ? 'Bought one by one' : 'Usual price'}</td><td>${eur(p.base)}</td></tr><tr class="now"><td>With this offer</td><td>${eur(p.final)}</td></tr>` : ''}</table>${p.show && Math.abs(p.before - p.base) > .004 ? `<p class="of-fine">The crossed-out price is the lowest we charged in the 30 days before this offer.</p>` : ''}` : '';
    const many = !one ? `<h2 class="of-h2">Pick one</h2><ul class="of-many">${ids.map(id => { const q = price(o, id), s = svc(id); return q && s ? `<li><a href="${esc(bookUrl(o, id))}" data-ofgo="${esc(o.id)}"><span>${esc(s.name)}</span>${priceHTML(q.show ? { now: eur(q.final), was: eur(q.before) } : { now: eur(q.final) })}</a></li>` : ''; }).join('')}</ul>` : '';
    return `<article class="of-page" data-of="${esc(o.id)}" data-ofp="page"><div class="of-side">${pic(o).replace('loading="lazy"', 'fetchpriority="high"')}</div><div class="of-main">
      <h1>${esc(o.title || 'Untitled offer')}</h1><p class="of-lede">${esc(autoLine(o))}</p>
      ${over ? `<p class="of-over"><b>This offer has ${st === 'ended' ? 'ended' : 'been fully booked'}.</b> The usual prices are on the price list.</p><p><a class="btn btn-ink" href="prices.html">See prices</a></p>` : `
      <div class="of-buy">${priceHTML(h)}<a class="btn btn-ink" href="${esc(one || hand ? bookUrl(o) : '#pick')}" data-ofgo="${esc(o.id)}">${cta}</a></div>
      ${[WHO[o.who.kind], ...f].filter(Boolean).length ? `<ul class="of-facts">${[WHO[o.who.kind], ...f].filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${o.mode === 'code' && o.code ? `<p class="of-code">Your code is <b>${esc(o.code)}</b>. It is filled in for you when you book from here.</p>` : ''}${R.kind === 'gift' && R.gift ? `<p>We hand you ${esc(R.gift)} at your visit.</p>` : ''}${R.kind === 'credit' ? `<p>After your visit you get ${eur(R.credit)} to use the next time you come in.</p>` : ''}
      ${rows}<div id="pick">${many}</div>
      <h2 class="of-h2">Good to know</h2><p>${esc(o.terms || autoTerms(o))}</p><p>Prices are “from” prices: long or thick hair can cost more, and we tell you before we start. Not sure it suits your hair? Ring us on <a href="tel:+35315590783">01 559 0783</a>.</p>`}</div></article>
      ${over ? '' : `<div class="of-stick">${priceHTML(h)}<a class="btn btn-ink" href="${esc(one || hand ? bookUrl(o) : '#pick')}" data-ofgo="${esc(o.id)}">${cta}</a></div>`}`;
  }
  function autoTerms(o){ const t = []; if (o.perClient === 1) t.push('Once per person'); else if (o.perClient) t.push(o.perClient + ' times per person'); if (!o.stack) t.push('Not together with other offers or codes'); if (o.together) t.push('Everything is done in the same visit'); t.push('Subject to a patch test for colour'); return t.join('. ') + '.'; }

  /* ---------------- views and clicks ---------------- */
  const PREV = (/[?&]ofprev=(\w+)/.exec(location.search) || [])[1] || '', quiet = () => PREV || document.body.classList.contains('dash') || /[?&]cms=/.test(location.search);
  function track(id, place, what){ if (quiet()) return; const e = read(EV, {}), o = e[id] = e[id] || {}, p = o[place] = o[place] || { v: 0, c: 0 }; p[what]++; write(EV, e); const A = window.SBAPI; if (A && A.mode === 'supabase') A.client.rpc('offer_event', { p_id: id, p_place: place, p_what: what }).then(() => {}, () => {}); }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ io.unobserve(e.target); track(e.target.dataset.of, e.target.dataset.ofp || 'page', 'v'); } }), { threshold: .3 }) : null;
  const watch = root => { if (io) root.querySelectorAll('[data-of]').forEach(n => io.observe(n)); };
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-ofgo],a[data-of]'); if (a) track(a.dataset.ofgo || a.dataset.of, a.closest('[data-ofp]') ? a.closest('[data-ofp]').dataset.ofp || 'page' : 'page', 'c'); }, true);
  function stats(o){
    const e = read(EV, {})[o.id] || {}, pl = Object.entries(e), sum = k => pl.reduce((t, x) => t + (x[1][k] || 0), 0), all = P().bookings().filter(b => !['cancelled', 'no-show'].includes(b.status));
    const mine = o.engine === 'member' ? read('botanica.member.redemptions', []).filter(r => r.offerId === o.memberId).map(r => Object.assign({}, all.find(b => b.id === r.bookingId) || {}, { price: r.revenue, saving: r.discount, clientId: r.clientId })) : P().usedBy(did(o));
    const by = [...new Set(mine.map(b => b.clientId).filter(Boolean))], key = b => (b.date || '') + (b.start || ''), firstOf = c => mine.filter(b => b.clientId === c).sort((a, b) => key(a) < key(b) ? -1 : 1)[0];
    return { views: sum('v'), clicks: sum('c'), places: e, bookings: mine.length, revenue: r2(mine.reduce((t, b) => t + (+b.price || 0), 0)), given: r2(mine.reduce((t, b) => t + (+b.saving || 0), 0)), fresh: by.filter(c => !all.some(b => b.clientId === c && key(b) < key(firstOf(c)))).length, back: by.filter(c => all.some(b => b.clientId === c && key(b) > key(firstOf(c)) && !mine.some(m => m.id === b.id))).length, credits: mine.filter(b => b.offerCredit && b.status === 'done' && !b.offerCreditDone) };
  }

  /* ---------------- on the public pages ---------------- */
  const css = () => { if (document.querySelector('link[href$="offers.css"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/offers.css'; document.head.appendChild(l); };
  const own = (t, c, h) => { const e = document.createElement(t); e.className = c; e.setAttribute('data-cms-own', ''); e.dataset.ofOwn = ''; e.innerHTML = h; return e; };
  function place(){
    document.querySelectorAll('[data-of-own]').forEach(n => n.remove()); document.body.classList.remove('of-has-bar');
    const pv = PREV && read(PV, null), pg = document.body.dataset.page || '', live = pv ? [Object.assign(pv, { slug: pv.slug || slugify(pv.title) })] : S.offers.filter(o => o.status === 'active' && !isPriv(o) && state(o) === 'live'), on = k => live.filter(o => pv ? PREV === k : o.where[k]);
    if (pg === 'offer') return page(pv);
    const sheet = document.querySelector('.sheet'), H = on('home').slice(0, 3);
    if (sheet && H.length){ css(); const s = own('section', 'of-home n' + H.length, `<h2>On at the moment</h2><div class="of-row">${H.map(o => cardHTML(o, { place: 'home' })).join('')}</div>`); s.setAttribute('aria-label', 'Offers'); const at = sheet.querySelector('.services') || sheet.querySelector('.ourstory'); at ? at.before(s) : sheet.append(s); watch(s); }
    const B = on('banner')[0]; let shut = false; try { shut = !pv && sessionStorage.getItem('botanica.offers.bar') === (B || {}).id; } catch (e) {}
    if (B && !shut && !document.querySelector('.cms-bar')){ css(); const h = headline(B), b = own('div', 'of-bar', `<a href="${esc(url(B))}" data-of="${esc(B.id)}" data-ofp="banner"><b>${esc(B.title)}</b>${h.now ? ' <span>' + esc(h.now) + '</span>' : ''}${B.when.end ? ' <span>until ' + esc(day(B.when.end)) + '</span>' : ''}</a><button type="button" aria-label="Close">×</button>`); b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Offer'); (document.querySelector('body > .skip') || document.body.firstChild).after(b); document.body.classList.add('of-has-bar');
      const fit = () => { if (b.isConnected) document.documentElement.style.setProperty('--of-bar', Math.max(0, b.offsetHeight - scrollY) + 'px'); }; fit(); addEventListener('scroll', fit, { passive: true }); addEventListener('resize', fit); new ResizeObserver(fit).observe(b); b.querySelector('button').onclick = () => { try { sessionStorage.setItem('botanica.offers.bar', B.id); } catch (e) {} b.remove(); document.body.classList.remove('of-has-bar'); dispatchEvent(new Event('resize')); }; watch(b); }
    on('tag').filter(o => engineKind(o) === 'together' || pv).forEach(o => { css(); serviceIds(o).slice(0, 12).forEach(id => document.querySelectorAll(`#menu [data-price-service="${CSS.escape(id)}"], .pl [data-price-service="${CSS.escape(id)}"]`).forEach(n => { const r = n.closest('tr'), td = r ? r.cells[0] : n.closest('.pl'); if (!td || td.querySelector('.of-tag')) return; const q = price(o, id), a = own('a', 'of-tag', esc(o.reward.kind === 'free' || o.together ? (q && q.lines.length > 1 ? 'With ' + q.lines.filter(l => l.id !== id).map(l => l.name).join(', ') + ' for ' + eur(q.final) : o.title) : o.title)); a.href = url(o); a.dataset.of = o.id; a.dataset.ofp = 'tag'; td.append(a); if (pv){ const d = n.closest('details'); if (d) d.open = true; } })); watch(document); });
    if (pg === 'stylist'){ const id = new URLSearchParams(location.search).get('id') || 'emma-sophie', m = on('staff').filter(o => pv || !o.staff.length || o.staff.includes(id))[0], go = () => { const at = document.querySelector('#stylist .row'); if (!at || !m || document.querySelector('.of-staff')) return !!at; css(); const c = own('div', 'of-staff', cardHTML(m, { place: 'staff' })); at.after(c); watch(c); return true; }; if (m && !go()){ const mo = new MutationObserver(() => { if (go()) mo.disconnect(); }); mo.observe(document.body, { childList: true, subtree: true }); } }
    if (PREV === 'popup' && pv && window.SB && SB.memberReady) SB.memberReady.then(M => { document.querySelectorAll('.mb-layer').forEach(n => n.remove()); if (M && M.showOffer) M.showOffer(toMember(pv)); });
    if (PREV) setTimeout(() => { const n = document.querySelector({ home: '.of-home', tag: '.of-tag', staff: '.of-staff' }[PREV] || 'nope'); if (n) n.scrollIntoView({ block: 'center' }); }, PREV === 'staff' ? 500 : 60);
    if (H.length || B) dispatchEvent(new Event('resize'));
  }
  function page(pv){
    css(); const root = document.getElementById('ofPage'), q = new URLSearchParams(location.search), o = pv || S.offers.find(x => x.slug === q.get('id') && !['draft', 'deleted'].includes(x.status)), k = q.get('k') || ''; if (!root) return;
    const none = (t, x) => { root.innerHTML = `<div class="of-none"><h1>${t}</h1><p>${x}</p><p><a class="btn btn-ink" href="prices.html">See prices</a></p></div>`; };
    if (!o || (state(o) === 'paused' && !pv)){ // every offer that is on, when the address has none
      const live = S.offers.filter(x => x.status === 'active' && !isPriv(x) && state(x) === 'live'); if (!q.get('id') && live.length){ root.innerHTML = `<div class="of-all"><h1>On at the moment</h1><div class="of-row">${live.map(x => cardHTML(x, { place: 'page' })).join('')}</div></div>`; watch(root); return; }
      return none('This offer isn’t on.', 'It may have finished, or the link is not complete.'); }
    if (isPriv(o) && !pv && k !== o.who.key) return none('This one was made for someone.', 'Open it from the link we sent you.');
    if (isPriv(o)){ try { sessionStorage.setItem('botanica.offer.key.' + o.slug, k); } catch (e) {} } if (isPriv(o) || pv){ const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.append(m); }
    document.title = o.title + ' | Salon Botanica, Swords'; const m = document.querySelector('meta[name=description]'); if (m) m.content = autoLine(o); root.innerHTML = pageHTML(o); watch(root);
  }

  /* ---------------- saving (owner pages) ---------------- */
  const RL = () => window.BotanicaRoles, canEdit = () => !!(RL() && RL().can('members', 'edit')), log = (w, d) => { try { RL() && RL().log(w, d); } catch (e) {} };
  const T = { new: 'new', lapsed: 'lapsed', members: 'signed' };
  function toMember(o){ const R = o.reward, d = R.kind === 'percent' || R.kind === 'amount', h = headline(o); return { id: o.memberId || 'of_' + o.id, title: o.title, text: o.engine === 'member' ? o.line : autoLine(o).replace(/[.]$/, '') + (h.now ? (h.was ? '. ' + h.now + ' instead of ' + h.was : '. ' + h.now) : '') + '.', kind: d ? R.kind : 'freebie', value: d ? +R.value : 0, freebie: R.kind === 'gift' ? R.gift : R.kind === 'free' ? (svc(R.free) || {}).name || 'A free extra' : R.kind === 'credit' ? eur(R.credit) + ' credit after your visit' : h.now ? h.now + ' together' : '', cats: [...new Set(o.engine === 'member' ? o.items.filter(i => i.t === 'cat').map(i => i.id) : serviceIds(o).map(id => (svc(id) || {}).cat).filter(c => c && c !== 'shop'))], target: T[o.who.kind] || 'everyone', start: o.when.start, end: o.when.end, codeMode: o.single ? 'single' : 'shared', code: o.code || o.alias || '', cap: +o.cap || 0, status: o.status === 'active' && (o.where.popup || o.engine === 'member') ? 'active' : 'paused', mobileDelay: o.mobileDelay || 20, created: o.created, offerId: o.id, popup: !!o.where.popup }; }
  function mirror(o){ const a = read('botanica.member.offers', []), id = o.memberId || 'of_' + o.id, i = a.findIndex(x => x.id === id), want = o.status !== 'deleted' && (o.engine === 'member' || (o.where.popup && !isPriv(o))); if (want){ const r = Object.assign({}, a[i] || {}, toMember(o)); if (i >= 0) a[i] = r; else a.unshift(r); } else if (i >= 0){ if (o.engine === 'member') a[i].status = 'paused'; else a.splice(i, 1); } else return; write('botanica.member.offers', a); }
  function check(o){
    if (!o.title.trim()) return ['title', 'Give the offer a name.']; if (!o.items.length && o.engine !== 'member' && o.reward.kind !== 'none') return ['items', 'Pick what is in it.'];
    const R = o.reward, v = +R.value; if (R.kind === 'percent' && !(v > 0 && v <= 100)) return ['value', 'Enter a percentage from 1 to 100.']; if (['amount', 'fixed'].includes(R.kind) && !(v > 0)) return ['value', 'Enter an amount in euro.']; if (R.kind === 'free' && !R.free) return ['free', 'Pick the free extra.']; if (R.kind === 'gift' && !R.gift.trim()) return ['gift', 'Say what the gift is.']; if (R.kind === 'credit' && !(+R.credit > 0)) return ['credit', 'Enter the credit in euro.'];
    if (o.when.start && o.when.end && o.when.end < o.when.start) return ['end', 'The last day is before the first day.']; if (o.when.from && o.when.to && o.when.to <= o.when.from) return ['to', 'The end time must be after the start time.']; if (['label', 'list', 'one'].includes(o.who.kind) && !(o.who.clients || []).length) return ['who', o.who.kind === 'label' ? 'Nobody has that label yet.' : 'Pick who it is for.'];
    if (o.mode === 'code' && !/^[A-Z0-9-]{3,20}$/.test(o.code) && !o.single) return ['code', 'Use 3 to 20 letters, numbers or dashes.']; if (o.mode === 'code' && S.offers.some(x => x.id !== o.id && x.status !== 'deleted' && x.code && x.code === o.code)) return ['code', 'Another offer already uses this code.'];
    if (engineKind(o) === 'together' && !o.together && R.kind === 'fixed' && !serviceIds(o).length) return ['items', 'A set price needs a service.']; const p = price(o); if (R.kind === 'fixed' && p && p.base <= v) return ['value', 'That is not lower than the usual ' + eur(p.base) + '.']; return null; }
  async function save(o, status){
    if (!canEdit()) throw new Error('Your role can look at offers but not change them. Ask the owner or a manager.'); await P().ready; o = clone(o); if (status) o.status = status;
    if (o.status === 'active'){ const c = check(o); if (c){ const e = new Error(c[1]); e.field = c[0]; throw e; } }
    let s = o.slug || slugify(o.title), n = 2; while (S.offers.some(x => x.id !== o.id && x.slug === s)) s = slugify(o.title) + '-' + n++; if (!o.slug || (o.status === 'draft' && !o.published)) o.slug = s; if (isPriv(o) && !o.who.key) o.who.key = [...crypto.getRandomValues(new Uint8Array(9))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
    if (o.mode !== 'code' && !o.alias && !isPriv(o)) o.alias = (o.title.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 6) || 'BOTANI') + Math.floor(10 + Math.random() * 90); if (o.status === 'active') o.published = o.published || today();
    const i = S.offers.findIndex(x => x.id === o.id); if (i >= 0) S.offers[i] = o; else S.offers.unshift(o); persist();
    const d = engineOf(o), had = P().get(did(o)); if (o.status !== 'draft' || had){ if (d) await P().save(d); else if (had) await P().remove(had.id); } mirror(o);
    const A = window.SBAPI; if (A && A.mode === 'supabase'){ const { error } = await A.client.from('salon_offers').upsert({ id: o.id, slug: o.slug, status: o.status, private: isPriv(o), body: o }); if (error) throw error; }
    log({ active: 'Published offer ', paused: 'Paused offer ', draft: 'Saved offer draft ', deleted: 'Deleted offer ' }[o.status] + o.title, headline(o).now); dispatchEvent(new CustomEvent('botanica:offers')); return clone(o);
  }
  async function remove(id){ const o = get(id); if (!o) return; if (!canEdit()) throw new Error('Your role cannot delete offers.'); o.status = 'deleted'; const j = S.offers.findIndex(x => x.id === id); S.offers[j] = o; persist(); if (P().get(did(o))) await P().remove(did(o)); mirror(o); log('Deleted offer ' + o.title); dispatchEvent(new CustomEvent('botanica:offers')); }

  // Bring offers made in Members & offers into this list, once each. Their ids, codes, limits and redemptions stay as they are.
  function samples(){ // a new demo opens with something to look at; one runs, one waits as a draft
    const mk = x => { const o = Object.assign(blank(), x, { sample: true }); o.reward = Object.assign(blank().reward, x.reward); o.when = Object.assign(blank().when, x.when); o.slug = slugify(o.title); o.photo = photoFor(o); S.offers.push(o); return o; };
    mk({ id: 'o_sample_quiet', title: 'Slow Tuesday mornings', items: [{ t: 'cat', id: 'styling' }], reward: { kind: 'percent', value: 15 }, when: { days: ['tue'], to: '13:00' } });
    return mk({ id: 'o_sample_care', title: 'Balayage and a bond treatment', together: true, items: [{ t: 'service', id: 'bal-bot-full-bd' }, { t: 'service', id: 'tr-olaplex' }], reward: { kind: 'fixed', value: 195 } });
  }
  function adopt(){ if (!canEdit()) return 0; let old = 0; S.offers.forEach(o => { if (!o.picked && OLDPIC.test(o.photo)){ o.photo = photoFor(o); old++; } }); if (old) persist(); const a = read('botanica.member.offers', null); if (!a) return 0; let n = 0; a.forEach(m => { if (m.offerId || S.offers.some(o => o.memberId === m.id)) return; const o = blank(); Object.assign(o, { id: 'm_' + m.id, memberId: m.id, engine: 'member', slug: slugify(m.title), title: m.title, line: m.text || '', items: (m.cats || []).map(c => ({ t: 'cat', id: c })), reward: m.kind === 'freebie' ? { kind: 'gift', value: 0, gift: m.freebie || 'a free extra', credit: 0, free: '' } : { kind: m.kind, value: +m.value, gift: '', credit: 0, free: '' }, who: { kind: { new: 'new', signed: 'members', lapsed: 'lapsed' }[m.target] || 'all', label: '', clients: [], key: '' }, mode: 'code', single: m.codeMode === 'single', code: m.codeMode === 'single' ? '' : m.code, cap: +m.cap || 0, status: m.status === 'active' ? 'active' : 'paused', published: m.created, created: m.created, sample: !!m.sample, mobileDelay: m.mobileDelay, photo: '' }); o.photo = photoFor(o); o.when.start = m.start || ''; o.when.end = m.end || ''; o.when.basis = 'booking'; o.where = { home: false, banner: false, popup: m.status === 'active' || !!m.popup, tag: false, staff: false }; while (S.offers.some(x => x.slug === o.slug)) o.slug += '-2'; S.offers.push(o); m.offerId = o.id; n++; }); if (n){ persist(); write('botanica.member.offers', a); } if (!S.seeded){ const fresh = !S.offers.some(o => o.engine !== 'member'); S.seeded = true; if (fresh && svc('bal-bot-full-bd') && svc('tr-olaplex')) save(samples(), 'active').catch(e => console.warn('sample offer', e)); else persist(); } return n; }

  const ready = (async () => { for (let i = 0; !P() && i < 200; i++) await new Promise(r => setTimeout(r, 25)); if (!P()) return false; await P().ready; const A = window.SBAPI; if (A && A.mode === 'supabase'){ try { const q = new URLSearchParams(location.search), { data } = await A.client.rpc('offers_for', { p_slug: q.get('id'), p_key: q.get('k') }); if (data) S = { v: 1, offers: data }; } catch (e) {} } return true; })();
  window.BotanicaOffers = { photosFor, photoFor, DC, ready, blank, list, get, save, remove, check, adopt, engineOf, engineKind, price, serviceIds, state, stats, left, used, headline, facts, url, bookUrl, autoLine, autoTerms, isPriv, cardHTML, pageHTML, priceHTML, slugify, canEdit, did, engineRow: o => P().get(did(o)), eur, esc, day, today, KEY, PV, WHO, SRC, memberRow };
  ready.then(ok => { if (!ok || document.body.classList.contains('dash')) return; if (PREV){ const st = document.createElement('style'); st.textContent = '.mb-cookie,.mb-ck-link,.tr-layer,.tr-help' + (PREV === 'popup' ? '' : ',.mb-layer') + '{display:none!important}'; document.head.append(st); } place(); addEventListener('storage', e => { if (PREV ? e.key === PV : e.key === KEY){ S = read(KEY, S); place(); } }); });
})();
