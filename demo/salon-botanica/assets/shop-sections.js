/* Botanica shop: the product page as sections. Loaded before shop.js on shop.html, product.html and products.html.
   window.BotanicaSections = { LIST, order, isOn, filled, state, view, abApply, media, loop, wireLoops, trustFor, reviews, tests, ... }

   A product keeps its section choices in p.sec = { order: [], off: {}, draft: {} } and its clips in p.media = { id: { kind, key|src, poster, pkey, alt, ... } }.
   A section shows when it is on, has something in it, and has no unread draft. Nobody has to remember to hide an empty one.
   Reviews: botanica.shop.reviews. "Bought here" is worked out from a paid order each time it is shown; nothing in the data can set it.
   Tests: botanica.shop.tests, one running per product. The visitor's version is kept in botanica.shop.seen. Counts are per browser in this demo.
   LIVE: supabase/shop.sql, section 7. */
(function(){
  'use strict';
  const K = 'botanica.shop.', $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const S = () => window.BotanicaShop, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = (k, d) => { try { const v = localStorage.getItem(K + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, write = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const clone = v => JSON.parse(JSON.stringify(v)), dig = p => p.kind === 'digital', has = a => Array.isArray(a) && a.length > 0, desk = () => sessionStorage.getItem('sb-dash') === '1', words = s => (String(s || '').trim().match(/\S+/g) || []).length;
  const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- the sections ----------------
     why/ask/eg/len are for the person writing the page (products.html). */
  const LIST = [
    { k: 'trust', n: 'Trust icons', why: 'Answers “is this safe, and can I send it back?” before anyone has to look for it.', ask: 'What would make a stranger hesitate at the card page?', eg: 'Posted in 2 to 3 working days. Send it back within 14.', len: 'Three to six icons.' },
    { k: 'why', n: 'Why this one', why: 'One true reason, set large. It’s the line people remember.', ask: 'If you could only say one thing at the basin, what would it be?', eg: 'Toner washes out a little every time. The yellow that shows was always underneath.', w: [8, 26] },
    { k: 'solves', n: 'What it solves', why: 'People look for their problem before they look for a product.', ask: 'What does a client say when they sit down with this problem?', eg: 'It was the right blonde for about three weeks.', w: [20, 65] },
    { k: 'compare', n: 'Compare', why: 'Seeing the change beats reading about it.', ask: 'Do you have the same hair, in the same light, before and after?', eg: 'Same client, same window, four washes apart.', w: [4, 30] },
    { k: 'does', n: 'What it does', why: 'Plain facts for the person who reads everything.', ask: 'What happens on the hair, in words a client would use?', eg: 'Puts a little purple back. Purple sits opposite yellow, so a trace of it cancels what you see.', w: [15, 75] },
    { k: 'who', n: 'Who it’s for, and who should skip it', why: 'Saying who shouldn’t buy it means fewer returns, and people trust the rest of the page more.', ask: 'Who have you talked out of buying this?', eg: 'Leave it if it’s gone orange. Purple won’t shift orange, so come in and we’ll tone it.', w: [20, 80] },
    { k: 'steps', n: 'How to use it', why: 'Most bad results are bad timing. A short loop shows it faster than a paragraph.', ask: 'What do people get wrong the first time?', eg: 'Two minutes. Five at most. Dry ends grab it quickest.', w: [12, 60] },
    { k: 'benefits', n: 'Benefits, and when you’ll notice them', why: 'Sets a fair expectation, so nobody is let down after one wash.', ask: 'What would a client notice, and after how many washes?', eg: 'First wash. The yellow drops back. You’ll see it in daylight.', w: [15, 70] },
    { k: 'inside', n: 'What’s in it', why: 'For the label readers, and for anyone buying a bundle or a download.', ask: 'What’s on the back of the bottle, or on the contents page?', eg: 'Week one. What to wash with, and what to leave alone.', w: [10, 90] },
    { k: 'cost', n: 'What it costs a wash', auto: 'Worked out from the size, the price and the amount per use.', why: 'A dear bottle that lasts 31 weeks isn’t dear. Let them work it out.', ask: 'When is this the wrong way to spend the money?', eg: 'If you’re reaching for it every wash, what you need is a toner.', w: [15, 60] },
    { k: 'pair', n: 'What we’d put with it', auto: 'Comes from “Goes with these products” and your bundles.', why: 'One sensible pairing is a help. Ten is a wall.', ask: 'What would you hand them next?', eg: 'Purple shampoo is drying, so we’d send the conditioner home with it.' },
    { k: 'reviews', n: 'Reviews', auto: 'Fills itself from Reviews. With none yet, it says so and offers the form.', why: 'Someone else saying it is worth more than you saying it.', ask: 'Who bought this last month and would tell you the truth?', eg: 'A review with one small complaint in it is believed more than five perfect ones.' },
    { k: 'faq', n: 'Questions', why: 'Every question answered here is a phone call you don’t have to take.', ask: 'What do people ring up to ask?', eg: 'Does it stain? Rinse the shower, and use a dark towel.', w: [20, 120] },
    { k: 'get', n: 'Getting it, and sending it back', fixed: true, auto: 'Comes from Delivery and returns. It has to stay: people are owed this before they buy.', why: 'Delivery, collection and returns, always up to date.', ask: '', eg: '' }
  ];
  const KEYS = LIST.map(x => x.k), sec = k => LIST.find(x => x.k === k);
  const HEAD = p => ({ trust: '', why: '', solves: '', does: 'What it does', compare: 'Side by side', who: '', steps: dig(p) ? 'How it works' : 'How to use it', benefits: 'What you’ll notice, and when', inside: dig(p) && p.dtype !== 'bundle' ? 'What’s inside' : 'What’s in it', cost: '', pair: 'What we’d put with it', reviews: 'What people say', faq: 'Questions', get: dig(p) ? 'Getting it, and if it goes wrong' : 'Getting it, and sending it back' });
  const order = p => { const o = ((p.sec || {}).order || []).filter(k => KEYS.includes(k)); KEYS.forEach((k, i) => { if (!o.includes(k)) { const b = KEYS.slice(0, i).reverse().find(x => o.includes(x)); o.splice(b ? o.indexOf(b) + 1 : 0, 0, k); } }); return o; };
  const isOn = (p, k) => (sec(k) || {}).fixed || !(((p.sec || {}).off || {})[k]);
  const head = (p, k) => ((p.c || {}).titles || {})[k] || HEAD(p)[k];
  const med = (p, id) => id && (p.media || {})[id] || null;

  /* ---------------- before and after ---------------- */
  // Real hair needs the client's yes. A drawing or a render has to say so. Without one of the two it stays off the page.
  function compareOk(p){ const c = p.compare || {}, a = med(p, c.a), b = med(p, c.b); if (!a || !b) return 'Add both sides'; if (c.kind !== 'real' && c.kind !== 'illus') return 'Say whether this is real hair or an illustration'; if (c.kind === 'real' && !c.consent) return 'Tick that the client said yes to this photo'; return ''; }
  function filled(p, k){
    const c = p.c || {}, d = p.dig || {};
    return { trust: () => trustFor(p).length > 0, why: () => !!c.why, solves: () => !!(c.problem && c.problem.t), does: () => has(c.does), compare: () => !compareOk(p), who: () => has(c.yes) || has(c.no), steps: () => has(c.steps), benefits: () => has(c.notice) || !!c.wont, inside: () => has(c.inside) || has(d.sample) || has(d.bundle) || !!d.course,
      cost: () => !!c.honest || !!(S() && p.variants && p.variants[0] && S().lasts(p, p.variants[0])), pair: () => has(p.pairs) || !!(S() && (S().store().routines || []).some(r => r.on && r.items.includes(p.id))), reviews: () => true, faq: () => has(c.faq), get: () => true }[k]();
  }
  // what the card in the dashboard says, and whether the public page shows it
  function state(p, k){ if (!isOn(p, k)) return { s: 'off', t: 'Off' }; if (!filled(p, k)) return { s: 'empty', t: k === 'compare' && (p.compare || {}).a ? 'Not on the page yet. ' + compareOk(p) : 'On, but empty, so it’s not on the page' }; if (((p.sec || {}).draft || {})[k]) return { s: 'draft', t: 'Draft. Read it, then approve it' }; return { s: 'on', t: 'On the page' }; }
  const shown = p => order(p).filter(k => state(p, k).s === 'on');

  /* ---------------- clips ---------------- */
  // m = { kind: 'video'|'gif'|'photo', src|key, poster|pkey, alt, w, h }
  const at = m => m.src ? `src="${esc(m.src)}"` : `data-shop-img="${esc(m.key)}"`;
  function still(m, cls){ const k = m.kind === 'photo' ? m : { src: m.poster, key: m.pkey }; return `<img class="${cls || ''}" ${at(k)} alt="${esc(m.alt || '')}" width="${m.w || 640}" height="${m.h || 800}" loading="lazy" decoding="async">`; }
  function loop(m, o){
    o = o || {}; if (!m) return ''; if (m.kind === 'photo') return `<div class="sx-loop still">${still(m)}</div>`;
    return `<div class="sx-loop" data-loop="${m.kind}" data-media="${esc(m.src || '')}" data-key="${esc(m.key || '')}" ${o.hover ? 'data-hover' : ''}>${still(o.quiet ? Object.assign({}, m, { alt: '' }) : m)}${o.hover ? '' : `<button type="button" class="sx-pp" data-pp aria-pressed="false" aria-label="Pause the clip${m.alt ? ': ' + esc(m.alt) : ''}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="pa" d="M8.500 6v12M15.500 6v12"/><path class="pl" d="M8.500 5.800l9 6.200-9 6.200z"/></svg></button>`}</div>`;
  }
  let io = null; const urlOf = async n => n.dataset.media || (n.dataset.key && S() ? S().imgUrl({ key: n.dataset.key }) : '');
  async function start(n){ // the file is only asked for when it's near the screen
    if (n._stop || n.classList.contains('off')) return; const tok = n._t = (n._t || 0) + 1; let v = $('video,.gif', n);
    if (!v){ const u = await urlOf(n); if (!u || tok !== n._t || $('video,.gif', n)) return; if (n.dataset.loop === 'gif'){ v = new Image(); v.className = 'gif'; v.alt = ''; } else { v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' }); v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.disablePictureInPicture = true; v.addEventListener('playing', () => n.classList.add('play')); v.addEventListener('error', () => { v.remove(); n.classList.remove('play'); n.classList.add('broke'); }); } n._u = u; v.src = u; $('img', n).after(v); }
    if (v.tagName === 'VIDEO') v.play().catch(() => {}); else { if (!v.getAttribute('src')) v.src = n._u; n.classList.add('play'); }
  }
  function stop(n){ n._t = (n._t || 0) + 1; const v = $('video,.gif', n); if (!v) return; if (v.tagName === 'VIDEO') v.pause(); else { v.removeAttribute('src'); n.classList.remove('play'); } }
  function wireLoops(root){
    if (!io) io = new IntersectionObserver(es => es.forEach(e => { const n = e.target; n._in = e.isIntersecting; e.isIntersecting ? start(n) : stop(n); }), { rootMargin: '80px 0px', threshold: .15 });
    $$('[data-loop]', root || document).forEach(n => { if (n._w) return; n._w = 1; const b = $('[data-pp]', n), set = off => { n.classList.toggle('off', off); if (b){ b.setAttribute('aria-pressed', String(off)); b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^(Pause|Play)/, off ? 'Play' : 'Pause')); } };
      if (n.hasAttribute('data-hover')){ const c = n.closest('.sh-card') || n; if (REDUCED() || !matchMedia('(hover:hover)').matches) return; const on = () => { n._stop = 0; start(n); }, out = () => { stop(n); n.classList.remove('play'); }; c.addEventListener('pointerenter', on); c.addEventListener('pointerleave', out); return; }
      if (REDUCED()) set(true); io.observe(n); if (b) b.addEventListener('click', () => { const off = !n.classList.contains('off'); set(off); off ? (stop(n), REDUCED() && n.classList.remove('play')) : start(n); }); });
  }
  document.addEventListener('visibilitychange', () => $$('[data-loop]').forEach(n => document.hidden ? stop(n) : n._in && start(n)));

  /* ---------------- trust icons ----------------
     Drawn for the salon: one 1.3 line, square ends, and a leaf where the detail would go. */
  const LEAF = 'M12 15.500V11.500M12 12.600c-1.700 0-2.600-1.200-2.600-2.900 1.700 0 2.600 1.200 2.600 2.900zM12 11.700c0-1.700.9-2.900 2.600-2.900 0 1.700-.9 2.900-2.600 2.900z';
  const ICO = {
    secure: '<path d="M4.500 10.500h15v10h-15z"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/><path d="M12 18.500v-3.200M12 16c-1.300 0-2-.9-2-2.200 1.300 0 2 .9 2 2.200zM12 15.400c0-1.300.7-2.200 2-2.200 0 1.300-.7 2.200-2 2.200z"/>',
    collect: '<path d="M3 9.500L5 4h14l2 5.500"/><path d="M3 9.500c0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0 0 3 4.500 3 4.500 0"/><path d="M5 12v8.500h14V12M9.500 20.500V15h5v5.500"/>',
    post: '<path d="M3.500 7.500L12 3.500l8.500 4v9L12 20.500l-8.500-4z"/><path d="M3.500 7.500L12 11.500l8.500-4M12 11.500v9M7.700 5.500l8.600 4v3.600"/>',
    returns: '<path d="M4 12a8 8 0 1 0 2.600-5.900"/><path d="M4 3.800v3.700h3.700"/><path d="' + LEAF + '"/>',
    ask: '<path d="M3.500 4.500h17v12h-9.500l-4.500 4v-4h-3z"/><path d="M7.500 8.500h9M9 8.500v4M12 8.500v4M15 8.500v4"/>',
    finalist: '<path d="M8.500 20.500C4.800 18.700 3 15.600 3 11.500c0-2.700.8-5 2.200-7M15.500 20.500c3.700-1.800 5.500-4.900 5.500-9 0-2.700-.8-5-2.200-7"/><path d="M3.300 9.500c1.700.1 2.700 1 3 2.600M3.500 14.300c1.700-.2 3 .5 3.600 2M20.700 9.500c-1.700.1-2.700 1-3 2.600M20.500 14.300c-1.700-.2-3 .5-3.600 2"/><path d="M12 7.200l1.300 2.700 2.900.4-2.100 2 .5 2.900-2.600-1.400-2.600 1.400.5-2.900-2.100-2 2.900-.4z"/>',
    download: '<path d="M5.500 3.500h9l4 4v13h-13z"/><path d="M14.500 3.500v4h4M12 10v6.500M9.300 14l2.700 2.700 2.700-2.700"/>',
    vegan: '<path d="M12 21V10.500"/><path d="M12 14.500c-5 0-7.500-3.300-7.500-8.500 5 0 7.500 3.300 7.500 8.500z"/><path d="M12 11.500C12 7 14.300 4 19.500 4c0 5-2.500 7.500-7.500 7.500z"/>',
    cruelty: '<path d="M9.500 11C7 8.500 6.500 5.500 7.500 3c2 1 3.300 3.500 3.500 7M14.500 11c2.500-2.500 3-5.500 2-8-2 1-3.300 3.500-3.500 7"/><path d="M12 10c-3.700 0-6 2.300-6 5.500S8.300 21 12 21s6-2.300 6-5.500S15.700 10 12 10z"/><path d="M12 17v1.500M9.600 14.500v.1M14.400 14.500v.1M11 16.500h2"/>',
    derm: '<path d="M12 3c4 5 6 8 6 11.200A6 6 0 0 1 12 20.500a6 6 0 0 1-6-6.300C6 11 8 8 12 3z"/><path d="M9.300 14l2 2 3.500-3.800"/>',
    organic: '<path d="M4 20.500h16M12 20.500V12"/><path d="M12 15c-3.700 0-5.500-2-5.500-5.500C10.200 9.500 12 11.500 12 15zM12 12c0-3.700 2-5.500 5.500-5.500C17.500 10.200 15.700 12 12 12z"/><path d="M12 5.500v-2M7 6L5.700 4.500M17 3.800l.8-1.300"/>'
  };
  const svg = (k, n) => `<svg viewBox="0 0 24 24" width="${n || 34}" height="${n || 34}" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${ICO[k] || ICO.vegan}</svg>`;
  const TRUST = [
    { id: 'secure', n: 'Secure payment', t: () => 'Card details go to the payment company, not to us', to: '#shGet' },
    { id: 'collect', n: 'Collect in Swords', t: () => 'Free, from North Street', to: '#shGet', when: p => !dig(p) && set().collect },
    { id: 'post', n: 'Posted', t: () => 'Takes ' + set().postEta, to: '#shGet', when: p => !dig(p) && set().post },
    { id: 'returns', n: () => set().returnDays + ' days to send it back', t: () => 'Unopened. You pay the postage', to: '#shGet', when: p => !dig(p) },
    { id: 'download', n: 'Yours straight away', t: () => 'Download it once you’ve paid', to: '#shGet', when: dig },
    { id: 'ask', n: 'Ask a stylist', t: () => 'Ring 01 559 0783', to: 'tel:+35315590783' },
    { id: 'finalist', n: 'Finalist, 2024', t: () => 'Hair Salon Team of the Year', to: 'index.html#proofTitle' },
    { id: 'vegan', n: 'Vegan', cert: 'No animal ingredients, from the maker or a certifier' }, { id: 'cruelty', n: 'Cruelty free', cert: 'Not tested on animals, from the maker or a certifier' }, { id: 'derm', n: 'Dermatologically tested', cert: 'The test report, or the maker’s page that names it' }, { id: 'organic', n: 'Organic', cert: 'The certificate, with its number' }
  ];
  const set = () => S() ? S().store().settings : {}, val = (x, p) => typeof x === 'function' ? x(p) : x;
  const custom = () => S() ? S().store().trust || [] : [], isUrl = s => /^https:\/\/\S+\.\S+$/i.test(s || '');
  const certOk = (p, id) => String(((p.certs || {})[id] || {}).source || '').trim().length >= 8;
  const trustIds = p => Array.isArray(p.trust) ? p.trust : dig(p) ? ['download', 'secure', 'ask', 'finalist'] : ['secure', 'collect', 'post', 'returns', 'ask', 'finalist'];
  function trustFor(p){ return trustIds(p).map(id => { const c = custom().find(x => x.id === id); if (c) return { id, n: c.name, t: c.text, to: c.link, key: c.key }; const t = TRUST.find(x => x.id === id); if (!t || (t.when && !t.when(p))) return null; if (t.cert){ if (!certOk(p, id)) return null; const s = p.certs[id].source.trim(); return { id, n: t.n, t: isUrl(s) ? 'See the proof' : s, to: isUrl(s) ? s : '' }; } return { id, n: val(t.n, p), t: val(t.t, p), to: t.to }; }).filter(Boolean); }
  const trustLi = x => { const b = `${x.key ? `<img data-shop-img="${esc(x.key)}" alt="" width="34" height="34">` : svg(x.id)}<span><b>${esc(x.n)}</b><small>${esc(x.t || '')}</small></span>`; return `<li>${x.to ? `<a href="${esc(x.to)}" ${/^https:/.test(x.to) ? 'target="_blank" rel="noopener"' : ''}>${b}</a>` : `<div>${b}</div>`}</li>`; };

  /* ---------------- reviews ---------------- */
  const SRC = { site: 'Written on this page', shop: 'Bought here', google: 'From Google', instagram: 'From Instagram', message: 'Sent to us in a message', salon: 'Said in the salon' };
  const reviews = {
    SRC, all: () => read('reviews', []), save(a){ if (!write('reviews', a)) throw new Error('The browser storage is full, so that wasn’t saved.'); window.dispatchEvent(new Event('botanica:reviews')); },
    get: id => reviews.all().find(r => r.id === id), put(r){ const a = reviews.all(), i = a.findIndex(x => x.id === r.id); i >= 0 ? a[i] = r : a.unshift(r); reviews.save(a); return r; }, del(id){ reviews.save(reviews.all().filter(r => r.id !== id)); },
    // The only way to "Bought here": a paid order, not refunded, with this product on it, under the same email address.
    bought(r){ const s = S(); if (!s || !r.email) return null; const m = String(r.email).trim().toLowerCase(); return s.orders().find(o => o.paid && !['refunded', 'cancelled'].includes(o.status) && String(o.email || '').toLowerCase() === m && (!r.orderNo || o.no === r.orderNo) && o.lines.some(l => l.p === r.p)) || null; },
    from: r => reviews.bought(r) ? 'Bought here' : SRC[r.source === 'shop' ? 'site' : r.source] || SRC.message,
    pub: pid => reviews.all().filter(r => r.p === pid && r.status === 'ok' && r.permit && r.text).sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (a.date < b.date ? 1 : -1)),
    sum(l){ const r = l.filter(x => x.stars > 0), n = r.length; return { n, avg: n ? Math.round(r.reduce((t, x) => t + x.stars, 0) / n * 10) / 10 : 0, by: [5, 4, 3, 2, 1].map(s => [s, r.filter(x => x.stars === s).length]) }; },
    // Google only allows stars collected here, not ones copied from another site
    ld(p){ const l = reviews.pub(p.id).filter(r => r.stars > 0 && (reviews.bought(r) || r.source === 'site')), s = reviews.sum(l); if (!s.n) return null; return { aggregateRating: { '@type': 'AggregateRating', ratingValue: s.avg, reviewCount: s.n }, review: l.slice(0, 10).map(r => ({ '@type': 'Review', author: { '@type': 'Person', name: r.name }, datePublished: r.date, reviewBody: r.text, reviewRating: { '@type': 'Rating', ratingValue: r.stars, bestRating: 5 } })) }; }
  };
  const STAR = 'M12 3.200l2.600 5.700 6.200.7-4.600 4.200 1.300 6.100L12 16.800l-5.500 3.100 1.300-6.100-4.600-4.200 6.200-.7z', stars = (n, big) => `<span class="sx-stars ${big ? 'big' : ''}" role="img" aria-label="${n} out of 5">${[1, 2, 3, 4, 5].map(i => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/><path class="f" d="${STAR}" style="clip-path:inset(0 ${100 - Math.max(0, Math.min(1, n - i + 1)) * 100}% 0 0)"/></svg>`).join('')}</span>`;
  const day = d => new Date(d + 'T12:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' }), RF = { stars: 0, src: '', pics: false }; let rfOpen = false, rfDone = '';
  const revLi = r => { const m = r.media, shop = reviews.bought(r); return `<li class="sx-rev ${m ? 'pic' : ''}">${m ? `<div class="ph">${loop(m)}</div>` : ''}<div class="tx">${r.stars ? stars(r.stars) : ''}<blockquote>${esc(r.text)}</blockquote><p class="by"><b>${esc(r.name || 'A client')}</b><span>${esc(day(r.date))}</span><span class="src ${shop ? 'ok' : ''}">${shop ? '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>' : ''}${esc(reviews.from(r))}</span></p>${r.reply ? `<div class="re"><b>The salon</b><p>${esc(r.reply)}</p></div>` : ''}</div></li>`; };
  function revForm(p){ return `<details class="sx-rform" ${rfOpen ? 'open' : ''}><summary>Write a review</summary>${rfDone ? `<p class="done" role="status">${esc(rfDone)}</p>` : `<form id="sxRev" novalidate><fieldset class="st"><legend>How many stars?</legend>${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="stars" value="${n}"><span>${n}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></span></label>`).join('')}</fieldset><label for="rvT">What happened when you used it?</label><textarea id="rvT" rows="4" maxlength="800"></textarea><div class="two"><div><label for="rvN">Name to show</label><input id="rvN" maxlength="40" autocomplete="given-name"></div><div><label for="rvE">Email on your order. We don’t show it</label><input id="rvE" type="email" maxlength="120" autocomplete="email"></div></div><label class="ck"><input type="checkbox" id="rvP"><span>You can put this on the website with the name above.</span></label><p class="err" role="alert"></p><button class="btn btn-ink" type="submit">Send it to the salon</button></form>`}</details>`; }
  function revHtml(p, example){
    const l = example || reviews.pub(p.id), s = reviews.sum(l), f = l.filter(r => (!RF.stars || r.stars === RF.stars) && (!RF.src || (RF.src === 'shop' ? reviews.bought(r) : !reviews.bought(r) && r.source === RF.src)) && (!RF.pics || r.media)), srcs = [...new Set(l.map(r => reviews.bought(r) ? 'shop' : r.source))];
    if (!l.length) return `<div class="sx-none"><div class="lg" aria-hidden="true">${[1, 2, 3].map(() => svg('vegan', 60)).join('')}</div><h2>${esc(head(p, 'reviews') === HEAD(p).reviews ? 'Nobody has reviewed this one yet' : head(p, 'reviews'))}</h2><p>So there are no stars here. If you’ve used it, tell us how it went. We’d want to know if it didn’t work, too.</p>${revForm(p)}</div>`;
    return `<div class="sx-rsum"><h2>${esc(head(p, 'reviews'))}</h2>${s.n ? `<p class="avg"><b>${s.avg.toFixed(1)}</b>${stars(s.avg, 1)}<span>from ${s.n} ${s.n === 1 ? 'rating' : 'ratings'}</span></p><ul class="bars">${s.by.map(([n, c]) => `<li><button type="button" data-rf="stars" data-v="${n}" aria-pressed="${RF.stars === n}" ${c ? '' : 'disabled'} aria-label="${n} stars, ${c}"><span>${n}</span><i><u style="transform:scaleX(${s.n ? c / s.n : 0})"></u></i><span>${c}</span></button></li>`).join('')}</ul>` : ''}${revForm(p)}<details class="how"><summary>How we check these</summary><p>“Bought here” is added by the system when the review’s email matches a paid order for this product. We can’t check the others, so each one says where it came from. We don’t pay for reviews.</p></details></div>
      <div class="sx-rlist">${example ? '<p class="sx-exm" role="note">Example layout. These are not real reviews.</p>' : ''}${srcs.length > 1 || l.some(r => r.media) ? `<div class="fl" role="group" aria-label="Show">${srcs.length > 1 ? srcs.map(k => `<button type="button" data-rf="src" data-v="${k}" aria-pressed="${RF.src === k}">${esc(SRC[k])}</button>`).join('') : ''}${l.some(r => r.media) ? `<button type="button" data-rf="pics" data-v="1" aria-pressed="${RF.pics}">With a photo</button>` : ''}</div>` : ''}<ul>${f.map(revLi).join('') || '<li class="nil">None like that.</li>'}</ul></div>`;
  }
  const hydr = r => { if (S() && S().hydrate) S().hydrate(r); wireLoops(r); };
  function redrawRev(p){ const b = $('#shReviews'); if (!b) return; b.innerHTML = revHtml(p, p._ex); b.classList.toggle('none', !(p._ex || reviews.pub(p.id)).length); hydr(b); }

  /* ---------------- A/B tests ----------------
     One running test per product. Prices are never tested on people: that is what Offers is for, one period after another. */
  const WHAT = { title: 'Page title', media: 'First photo or loop', note: 'Line under the price', order: 'Section order', section: 'One section on or off', button: 'Button text' };
  const NEED = { days: 7, each: 250, conv: 25 };
  const tests = {
    WHAT, NEED, all: () => read('tests', []), save(a){ if (!write('tests', a)) throw new Error('The browser storage is full.'); }, put(t){ const a = tests.all(), i = a.findIndex(x => x.id === t.id); i >= 0 ? a[i] = t : a.unshift(t); tests.save(a); return t; }, on: pid => tests.all().find(t => t.p === pid && t.status === 'on') || null,
    // the visitor keeps the version they first saw
    mine(t){ const s = read('seen', {}); if (!s[t.id]){ const r = new Uint32Array(1); crypto.getRandomValues(r); s[t.id] = { v: r[0] % 2 ? 'b' : 'a' }; write('seen', s); } return s[t.id].v; },
    count(t, k){ if (desk()) return; const s = read('seen', {}), m = s[t.id]; if (!m || m['did_' + k]) return; m['did_' + k] = 1; write('seen', s); const x = tests.all().find(y => y.id === t.id); if (!x || x.status !== 'on' || x.sample) return; x.n[m.v][k]++; tests.put(x); if (window.BotanicaTrack) window.BotanicaTrack.event('shop_test', { test: t.id, version: m.v, step: k }); }, // k: v = saw it, bag, buy
    hit(pid, k){ const t = tests.on(pid); if (t && read('seen', {})[t.id]) tests.count(t, k); },
    read(t){ // two-proportion z test, and only once there is enough to read
      const g = t.goal === 'buy' ? 'buy' : 'bag', a = t.n.a, b = t.n.b, ra = a.v ? a[g] / a.v : 0, rb = b.v ? b[g] / b.v : 0, days = Math.floor((Date.parse(t.ended || new Date().toISOString()) - Date.parse(t.started)) / 864e5), out = { ra, rb, a: a[g], b: b[g], diff: rb - ra, days, enough: days >= NEED.days && a.v >= NEED.each && b.v >= NEED.each && a[g] + b[g] >= NEED.conv, win: '', lo: 0, hi: 0 };
      const se = Math.sqrt((ra * (1 - ra)) / (a.v || 1) + (rb * (1 - rb)) / (b.v || 1)); out.lo = out.diff - 1.96 * se; out.hi = out.diff + 1.96 * se; const q = (a[g] + b[g]) / ((a.v + b.v) || 1), z = q > 0 && q < 1 ? out.diff / Math.sqrt(q * (1 - q) * (1 / (a.v || 1) + 1 / (b.v || 1))) : 0; if (out.enough && Math.abs(z) >= 1.96) out.win = z > 0 ? 'b' : 'a';
      if (!out.enough){ const m = []; if (days < NEED.days) m.push(`${NEED.days - days} more ${NEED.days - days === 1 ? 'day' : 'days'}`); const v = Math.max(0, NEED.each - Math.min(a.v, b.v)); if (v) m.push(`${v} more visitors on the quieter version`); if (a[g] + b[g] < NEED.conv) m.push(`${NEED.conv - a[g] - b[g]} more ${g === 'buy' ? 'orders' : 'adds to bag'}`); out.say = 'Not enough data yet. It needs ' + m.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.'; }
      else out.say = out.win ? `Version ${out.win.toUpperCase()} did better. A gap this size would be unusual if the two were really the same.` : 'Too close to call. Keep whichever you like better.';
      return out; }
  };
  // puts one version's change on a copy of the product; also how the winner is applied
  function abApply(p, what, v){ const q = clone(p); v = v || {}; q.sec = q.sec || {}; if (what === 'title') q.h1 = v.text || ''; if (what === 'note') q.note = v.text || ''; if (what === 'button') q.btn = v.text || ''; if (what === 'media') q.first = v.id || ''; if (what === 'order' && has(v.order)) q.sec.order = v.order; if (what === 'section' && v.k){ q.sec.off = Object.assign({}, q.sec.off); if (v.on) delete q.sec.off[v.k]; else q.sec.off[v.k] = 1; } return q; }
  let cur = null; // the product and version on this page
  function forVisitor(p, live){ const q = new URLSearchParams(location.search), t = tests.on(p.id), f = q.get('ab'); cur = null; if (live) return p; if (f && desk()){ const x = tests.all().find(y => y.id === q.get('test')); return x && x.p === p.id ? abApply(p, x.what, x[f]) : p; } if (!t || desk()) return p; const v = tests.mine(t); cur = { t, v }; tests.count(t, 'v'); return abApply(p, t.what, t[v]); }

  /* ---------------- drawing ---------------- */
  // h = pieces shop.js still owns: { pic, dl, li, alt, second, cost, pair, get, lookInside, live }
  const lines = s => esc(s).replace(/\n/g, '<br>');
  const DRAW = {
    trust: (p) => `<section class="sx-trust" data-sec="trust" aria-label="Good to know"><ul>${trustFor(p).map(trustLi).join('')}</ul></section>`,
    why(p, h){ const c = p.c, who = c.who && c.who.name && c.who.text ? c.who : null; return `<section class="sh-why" data-sec="why"><div><p>${esc(c.why)}</p>${who ? `<footer>${esc(who.name)} ${esc(who.text)}</footer>` : ''}</div></section>`; },
    solves: (p, h) => { const c = p.c; return `<section class="sh-prob ${h.second ? '' : 'solo'} ${dig(p) && h.second ? 'page' : ''}" data-sec="solves"><div class="tx"><h2>${esc(c.problem.t)}</h2><p>${esc(c.problem.p)}</p></div>${h.second ? `<div class="ph" style="background:${esc(p.tint)}">${h.pic(p, h.second)}</div>` : ''}</section>`; },
    does(p, h){ const m = med(p, p.motion); return `<section class="sh-does ${m ? 'with' : ''}" data-sec="does">${m ? `<div class="mo">${loop(m)}</div><div class="tx">` : ''}<h2>${esc(head(p, 'does'))}</h2><dl>${h.dl(p.c.does)}</dl>${m ? '</div>' : ''}</section>`; },
    compare(p){ const c = p.compare, a = med(p, c.a), b = med(p, c.b), la = c.la || 'Before', lb = c.lb || 'After', il = c.kind === 'illus', both = a.kind === 'photo' && b.kind === 'photo' && c.mode !== 'side';
      return `<section class="sx-cmp" data-sec="compare"><div class="hd"><h2>${esc(head(p, 'compare'))}</h2>${c.text ? `<p>${esc(c.text)}</p>` : ''}${il ? '<p class="il">Illustration. This isn’t a client’s hair.</p>' : ''}</div>
      ${both ? `<div class="sl" style="--x:50%"><div class="b">${still(b)}</div><div class="a">${still(a)}</div><span class="l la">${esc(la)}</span><span class="l lb">${esc(lb)}</span><i class="bar" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg></i><input type="range" min="0" max="100" value="50" data-cmp aria-label="Slide between ${esc(la.toLowerCase())} and ${esc(lb.toLowerCase())}" aria-valuetext="Half and half"></div>` : `<div class="sd">${[[a, la], [b, lb]].map(([m, l]) => `<figure>${loop(m)}<figcaption>${esc(l)}</figcaption></figure>`).join('')}</div>`}</section>`; },
    who(p, h){ const c = p.c; return `<section class="sh-fit" data-sec="who"><h2 class="sr">Who it’s for</h2>${has(c.yes) ? `<div><h3>It’s for you if</h3><ul>${h.li(c.yes)}</ul></div>` : ''}${has(c.no) ? `<div class="no"><h3>Leave it if</h3><ul>${h.li(c.no)}</ul>${h.alt || ''}</div>` : ''}</section>`; },
    steps(p){ const l = p.c.steps, any = l.some(x => med(p, x.loop)); return `<section class="sh-steps ${any ? 'loops' : ''}" data-sec="steps"><h2>${esc(head(p, 'steps'))}</h2><ol style="--n:${Math.min(4, l.length)}">${l.map(x => { const m = med(p, x.loop); return `<li>${any ? `<div class="ph" style="background:${esc(p.tint || '#d9d4c6')}">${m ? loop(m) : ''}</div>` : ''}<b>${esc(x.t)}</b><span>${esc(x.p)}</span></li>`; }).join('')}</ol></section>`; },
    benefits(p){ const c = p.c, l = c.notice || []; return `<section class="sx-ben" data-sec="benefits">${l.length ? `<h2>${esc(head(p, 'benefits'))}</h2><ol>${l.map(x => `<li><h3>${esc(x.t)}</h3><p>${esc(x.p)}</p></li>`).join('')}</ol>` : ''}${c.wont ? `<div class="wont"><h2>What it won’t do</h2><p>${esc(c.wont)}</p></div>` : ''}${p.sample ? '<p class="smp">Sample text. The salon checks it against the bottle before this shop opens.</p>' : ''}</section>`; },
    inside: (p, h) => `${has(p.c.inside) ? `<section class="sh-does" data-sec="inside"><h2>${esc(head(p, 'inside'))}</h2><dl>${h.dl(p.c.inside)}</dl></section>` : ''}${dig(p) ? h.lookInside(p) : ''}`,
    cost: (p, h) => h.cost, pair: (p, h) => h.pair, get: (p, h) => h.get,
    reviews(p){ const l = p._ex || reviews.pub(p.id); return `<section class="sx-revs ${l.length ? '' : 'none'}" id="shReviews" data-sec="reviews">${revHtml(p, p._ex)}</section>`; },
    faq: p => `<section class="sh-faq" data-sec="faq"><h2>${esc(head(p, 'faq'))}</h2><div>${p.c.faq.map(f => `<details><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('')}</div></section>`
  };
  function body(p, h){ p.c = p.c || {}; return order(p).filter(k => { const s = state(p, k).s; return s === 'on' || (h.live && s === 'draft'); }).map(k => DRAW[k](p, h)).join('\n'); }
  function after(p, root){ cur = cur || null; root._p = p; wireLoops(root); }

  document.addEventListener('input', e => { const r = e.target.closest && e.target.closest('[data-cmp]'); if (!r) return; r.parentElement.style.setProperty('--x', r.value + '%'); r.setAttribute('aria-valuetext', r.value + '% before'); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-rf]'); if (!b) return; const k = b.dataset.rf, v = k === 'stars' ? +b.dataset.v : k === 'pics' ? !RF.pics : b.dataset.v; RF[k] = k === 'pics' ? v : RF[k] === v ? (k === 'stars' ? 0 : '') : v; const p = $('#shProduct') && $('#shProduct')._p; if (p){ redrawRev(p); const n = $(`[data-rf="${k}"][data-v="${b.dataset.v}"]`); n && n.focus(); } });
  document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('sx-rform')) rfOpen = e.target.open; }, true);
  document.addEventListener('submit', e => { if (e.target.id !== 'sxRev') return; e.preventDefault(); const f = e.target, p = $('#shProduct')._p, st = $('[name=stars]:checked', f), t = $('#rvT').value.trim(), n = $('#rvN').value.trim(), m = $('#rvE').value.trim(), bad = !st ? ['Pick how many stars.', $('[name=stars]', f)] : t.length < 12 ? ['Say a bit more about it.', $('#rvT')] : !n ? ['Add the name to show.', $('#rvN')] : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m) ? ['Check that email.', $('#rvE')] : !$('#rvP').checked ? ['Tick the box, or we can’t show it.', $('#rvP')] : null;
    if (bad){ $('.err', f).textContent = bad[0]; bad[1].focus(); return; } reviews.put({ id: S().uid('rv'), p: p.id, name: n, email: m, stars: +st.value, text: t, date: S().today(), source: 'site', permit: true, status: 'new', added: new Date().toISOString() }); rfDone = 'Thanks. Somebody at the salon reads it first, then it goes up.'; redrawRev(p); });
  // "add to bag" and orders, for the test
  document.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (!b || !S()) return; const f = S().variant(b.dataset.add); if (f) tests.hit(f.p.id, 'bag'); });
  window.addEventListener('botanica:shoporder', e => { const o = S() && S().order((e.detail || {}).no); if (o) [...new Set(o.lines.map(l => l.p))].forEach(id => tests.hit(id, 'buy')); });

  window.BotanicaSections = { LIST, KEYS, sec, HEAD, order, isOn, filled, state, shown, med, compareOk, loop, still, wireLoops, svg, ICO, TRUST, trustIds, trustFor, trustLi, custom, certOk, reviews, stars, day, tests, abApply, forVisitor, body, after, redrawRev, revHtml, words, REDUCED };
})();
