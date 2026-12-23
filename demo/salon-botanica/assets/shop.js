/* Salon Botanica shop (demo): catalogue, bag, checkout and the public pages shop.html and product.html.
   window.BotanicaShop = { ready, products(), product(idOrSlug), save(p), quote(p, v), stockOf(v), adjust(vid, q, type, note), bag, totals(), orders(), placeOrder(o), ... }
   Load order: api.js, shop-seed.js, shop.js, pricing.js, pay.js (shop.js must sit before pricing.js so product prices join the price history).
   Data (this browser): localStorage botanica.shop.v1 (catalogue, settings, routines, back-in-stock list), .orders, .bag, .pend (stock moves finance has
   not seen yet), .undo (last import); pictures added by the owner are in IndexedDB "botanica-shop".
   One stock figure: each size is a retail row in the finance desk (botanica.fin.prod). When finance has data, that row holds the stock, price and
   cost, so the till, the stock page and the shop always agree. Paid orders become finance invoices; refunds go through BotanicaPay.
   LIVE: supabase/shop.sql. The database prices the order and takes the stock; the browser total is for display only. */
(function(){
  'use strict';
  if (window.BotanicaShop) return;
  const K = 'botanica.shop.', FK = 'botanica.fin.', FVER = 2, page = document.body.dataset.page || '';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100, eur = v => '€' + Number(v || 0).toFixed(2), eurS = v => '€' + (Number.isInteger(+v) ? +v : Number(v).toFixed(2));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const today = () => iso(new Date()), clone = v => JSON.parse(JSON.stringify(v));
  const seed = window.BotanicaShopSeed || null, P = () => window.BotanicaPay, BP = () => window.BotanicaPricing, api = () => window.SBAPI, X = () => window.BotanicaSections;
  const TYPES = ['Shampoo', 'Conditioner', 'Leave-in', 'Mask', 'Treatment', 'Oil', 'Heat protection', 'Styling', 'Kit'];
  const DEF = { collect: true, payLater: true, post: true, postFee: 5.95, postFree: 60, postEta: '2 to 3 working days', postArea: 'Ireland', returnDays: 14, returns: 'Changed your mind? Send it back unopened within 14 days and we refund it. You pay the postage back.', vat: 'std', digVat: 'std', digReturns: 'It’s yours as soon as you’ve paid, so it can’t be sent back once the download starts. If a file won’t open or isn’t what we said, we fix it or refund you.' };

  /* ---------------- store ---------------- */
  let S = null; function isDig(p){ return p.kind === 'digital'; }
  function fresh(){ return seed && { v: 1, products: clone(seed.products).map((p, i) => Object.assign({ slug: p.id, status: 'live', text: 'ok', sample: true, created: today(), order: i, seo: null }, p)), routines: clone(seed.routines), settings: Object.assign({}, DEF), wait: [], next: 1001 }; }
  function load(){ const v = read(K + 'v1', null); S = v && v.v === 1 ? v : fresh(); if (S){ S.settings = Object.assign({}, DEF, S.settings); if (v && !v.dig1 && seed){ fresh().products.filter(isDig).forEach(p => { if (!S.products.some(x => x.id === p.id)) S.products.push(Object.assign(p, { order: S.products.length })); }); } if (v && !v.sec1 && seed) seed.products.forEach(n => { const p = S.products.find(x => x.id === n.id); if (!p || !p.sample || p.sec) return; ['media', 'compare', 'motion', 'trust'].forEach(k => { if (n[k] && !p[k]) p[k] = clone(n[k]); }); if (n.c && p.c && (n.c.steps || []).some(y => y.loop) && (p.c.steps || []).length === n.c.steps.length) p.c.steps.forEach((y, i) => { if (y.t === n.c.steps[i].t && n.c.steps[i].loop) y.loop = n.c.steps[i].loop; }); }); if (!S.dig1 || !S.sec1){ S.dig1 = S.sec1 = 1; write(K + 'v1', S); } } return S; }
  function persist(){ if (!write(K + 'v1', S)) throw new Error('The browser storage is full. Remove some products or reset the demo.'); }
  load();
  const products = f => (S ? S.products : []).filter(p => !f || (f === 'live' ? p.status === 'live' : p.status !== 'deleted')).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const product = id => S && S.products.find(p => p.id === id || p.slug === id) || null;
  const variant = vid => { for (const p of (S ? S.products : [])) for (const v of p.variants) if (v.id === vid) return { p, v }; return null; };
  const finId = v => v.fin || 'sh-' + v.sku;
  /* digital products (assets/shop-digital.js): no stock row, no postage. A bundle can hold things from the shelf as well; those do count. */
  const DG = () => window.BotanicaDigital, ownerOf = v => S.products.find(p => p.variants.some(x => x.id === v.id));
  const shelfParts = p => isDig(p) ? ((p.dig || {}).bundle || []).map(product).filter(x => x && !isDig(x) && x.status !== 'deleted').map(x => x.variants[0]) : [];

  /* ---------------- finance desk: one stock figure, invoices ---------------- */
  const fget = (k, d) => read(FK + k, d), fset = (k, v) => write(FK + k, v), finOn = () => fget('v', 0) === FVER && !!fget('set', null);
  const unitOf = p => ({ Mask: 'jar', Kit: 'kit' }[p.type] || 'bottle');
  function finRow(p, v){ return { id: finId(v), type: 'retail', name: p.name + ' ' + v.size, unit: unitOf(p), cost: +v.cost || 0, price: +v.price, stock: +v.stock || 0, min: +v.min || 0, sup: 'su2', active: p.status !== 'deleted', sample: !!p.sample, shop: v.id }; }
  // Finance first, then us: rows finance does not know yet are added from the shop; known rows overwrite our copy.
  function sync(){
    if (!S || !finOn()) return false;
    const prod = fget('prod', []), mv = fget('mv', []), pend = read(K + 'pend', []); let dirty = false, own = false;
    S.products.filter(p => !isDig(p)).forEach(p => p.variants.forEach(v => {
      const i = prod.findIndex(x => x.id === finId(v)), row = i >= 0 ? prod[i] : null;
      if (!row || !row.shop){ if (p.status === 'deleted') return; const n = finRow(p, v); if (row){ n.sup = row.sup; prod[i] = Object.assign({}, row, n); } else prod.push(n); dirty = true; }
      else if (row.stock !== v.stock || row.price !== v.price || row.cost !== v.cost || row.min !== v.min){ Object.assign(v, { stock: row.stock, price: row.price, cost: row.cost, min: row.min }); own = true; }
    }));
    if (pend.length){ pend.forEach(m => mv.push(m)); write(K + 'pend', []); fset('mv', mv); }
    if (dirty) fset('prod', prod);
    if (own) persist();
    const os = orders(); let oc = false;
    os.forEach(o => { if (o.paid && !o.invId && invoice(o)) oc = true; }); if (oc) write(K + 'orders', os);
    return true;
  }
  const stockOf = v => { if (!v.dig) return Math.max(0, Math.floor(+v.stock || 0)); const p = ownerOf(v), a = p ? shelfParts(p) : []; return a.length ? Math.min(...a.map(stockOf)) : 1; };
  function adjust(vid, q, type, note){
    const f = variant(vid); if (!f || !q) return; if (f.v.dig) return shelfParts(f.p).forEach(v => adjust(v.id, q, type, note)); sync();
    f.v.stock = r2((+f.v.stock || 0) + q); persist();
    const m = { id: uid('mv'), d: today(), p: finId(f.v), q, type: type || 'adjust', note: note || '' };
    if (finOn()){ const prod = fget('prod', []), row = prod.find(x => x.id === m.p); if (row){ row.stock = f.v.stock; fset('prod', prod); } const mv = fget('mv', []); mv.push(m); fset('mv', mv); }
    else { const a = read(K + 'pend', []); a.push(m); write(K + 'pend', a); }
  }
  function pushRow(p, v){ if (!finOn() || isDig(p)) return; const prod = fget('prod', []), i = prod.findIndex(x => x.id === finId(v)), n = finRow(p, v); if (i >= 0){ n.sup = prod[i].sup; prod[i] = Object.assign({}, prod[i], n); } else prod.push(n); fset('prod', prod); }
  // An online order becomes a normal retail invoice, so VAT, reports and the accounting export pick it up.
  function invoice(o){
    if (!finOn()) return false;
    const set = fget('set', {}), inv = fget('inv', []), rate = ((set.vat || []).find(x => x.id === (set.retailVat || 'std')) || { rate: 23 }).rate, vat = set.retailVat || 'std';
    const dv = S.settings.digVat || 'std', dr = ((set.vat || []).find(x => x.id === dv) || { rate }).rate; // VAT on downloads has its own rules: the accountant confirms this rate
    const lines = o.lines.map(l => l.dig ? { type: 'custom', ref: 'download', name: l.name + ' (download)', cat: 'retail', qty: l.q, unit: l.unit, vat: dv, rate: dr } : ({ type: 'retail', ref: l.fin, name: l.name + ' ' + l.size, qty: l.q, unit: l.unit, vat, rate }));
    if (o.fee) lines.push({ type: 'custom', ref: 'post', name: 'Postage', cat: 'retail', qty: 1, unit: o.fee, vat, rate });
    const row = { id: uid('inv'), no: (set.invPrefix || 'INV-') + String(set.nextInv++).padStart(6, '0'), d: o.paidOn || o.d, t: o.t, bk: '', cl: o.clientId || '', st: '', incl: true, lines, disc: o.routineOff ? { kind: 'amt', val: o.routineOff } : null, ref: 0, tip: 0, pay: [{ m: o.payM || 'card', a: o.total, gw: o.provider || '', pid: o.payId || '', ref: o.payRef || '' }], note: 'Shop order ' + o.no };
    inv.push(row); if (!fset('inv', inv)) return false; fset('set', set); o.invId = row.id; o.invNo = row.no;
    if (P() && o.payId) P().attach(o.payId, { invoiceId: row.id, invoiceNo: row.no, clientId: o.clientId || '' });
    return true;
  }

  /* ---------------- prices (BotanicaPricing) ---------------- */
  const pid = v => 'shop-' + v.id;
  (function(){ const a = api(); if (!a || a._shopList) return; a._shopList = true; const ls = a.list; // products join the price history, so "was" prices follow the same 30-day rule
    a.list = async function(t){ const r = await ls.apply(a, arguments); if (t !== 'services' || !S || !['shop', 'product', 'products', 'discounts', 'offers'].includes(page)) return r; sync(); return r.concat(S.products.filter(p => p.status !== 'deleted').flatMap(p => p.variants.map(v => ({ id: pid(v), cat: 'shop', name: p.name + (v.size ? ' ' + v.size : ''), price: v.price, duration: 0, bookable: false, active: p.status === 'live' })))); }; })();
  const noteHistory = () => { try { window.dispatchEvent(new StorageEvent('storage', { key: 'sb-demo-v1' })); } catch (e) {} }; // pricing.js re-reads the list and records changed prices
  function discountsFor(v){ const b = BP(); return b ? b.discounts().filter(d => d.scope === 'services' && (d.services || []).includes(pid(v))) : []; }
  function quote(p, v){
    const SP = window.BotanicaSmartPrice, now = r2(v.price), shown = p && p.liveAt && Date.now() - Date.parse(p.liveAt) < 36e5 ? Math.min(now, v.first || now) : 0; // prices typed before it went on sale were never seen, so they don't hold
    const base = Math.max(shown, (SP && SP.held && SP.held('shop-' + v.id, now)) || shown || now), b = BP(); let best = null, fin = base;
    if (b) discountsFor(v).forEach(d => { if (b.state(d) !== 'live' || (d.days || []).length || d.from || d.to || (d.staff || []).length || (d.clients && d.clients !== 'all')) return; const f = r2(base - Math.min(base, d.kind === 'percent' ? base * d.value / 100 : +d.value)); if (f < fin){ fin = f; best = d; } });
    if (!best) return { base, final: base, saving: 0, showBefore: false };
    const before = b.before(pid(v), best), show = before != null && b.settings().showBefore !== false && best.showBefore !== false && before > fin + .004;
    return { base, final: fin, saving: r2(base - fin), before, showBefore: show, label: best.name, discountId: best.id };
  }
  const priceHtml = (q, from) => (from ? '<span class="sh-from">from </span>' : '') + (q.showBefore ? `<span class="sr">Was ${eur(q.before)}, now ${eur(q.final)}</span><s aria-hidden="true">${eurS(q.before)}</s> <b aria-hidden="true">${eurS(q.final)}</b>` : `<b>${eurS(q.final)}</b>`);

  /* ---------------- how long it lasts ---------------- */
  function lasts(p, v, perWeek, k){
    if (isDig(p)) return null;
    if (!(v.ml > 0) || !(p.dose > 0)) return null;
    const n = Math.floor(v.ml / (p.dose * (k || 1))), w = perWeek || p.perWeek || 3, q = quote(p, v); if (n < 1) return null;
    return { uses: n, weeks: Math.max(1, Math.round(n / w)), perUse: q.final / n, perWeek: q.final / n * w, w };
  }
  const useWord = p => p.unit === 'use' || /^(Oil|Heat protection|Styling|Leave-in|Treatment|Kit|Mask)$/.test(p.type) ? 'use' : 'wash';
  const plural = (n, w) => n + ' ' + (n === 1 ? w : w === 'wash' ? 'washes' : w + 's');

  /* ---------------- pictures ---------------- */
  let dbp = null; const urls = new Map();
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('botanica-shop', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const idb = async (mode, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('img', mode), q = f(t.objectStore('img')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  const imgPut = (key, blob) => idb('readwrite', s => s.put(blob, key)), imgDel = key => idb('readwrite', s => s.delete(key)), imgGet = key => idb('readonly', s => s.get(key));
  async function imgUrl(im){ if (!im) return ''; if (im.src) return im.src; if (urls.has(im.key)) return urls.get(im.key); const b = await imgGet(im.key).catch(() => null), u = b ? URL.createObjectURL(b) : ''; if (u) urls.set(im.key, u); return u; }
  // Plain drawn bottle for a product with no picture yet
  function drawn(p){
    if (isDig(p)) return `<svg class="sh-drawn" viewBox="0 0 300 375" role="img" aria-label="${esc(p.name)}, no cover yet"><path d="M72 74h156v218H72z" fill="none" stroke="#16201A" stroke-opacity=".45" stroke-dasharray="5 6"/><text x="150" y="188" text-anchor="middle" font-family="Instrument Serif,serif" font-style="italic" font-size="22" fill="#16201A" fill-opacity=".7">Your cover</text></svg>`;
    const s = { Mask: 'M70 190h160v110a14 14 0 0 1-14 14H84a14 14 0 0 1-14-14zM66 140h168v44H66z', Oil: 'M95 180q0-20 20-24v-18h70v18q20 4 20 24v126a10 10 0 0 1-10 10H105a10 10 0 0 1-10-10zM122 92h56v42h-56zM136 48q14-12 28 0v40h-28z' }[p.type] || 'M100 150q0-34 30-40v-10h40v10q30 6 30 40v156a12 12 0 0 1-12 12H112a12 12 0 0 1-12-12zM124 44h52v52h-52z', w = String(p.name || '').split(' ');
    const l = []; w.forEach(x => { if (l.length && (l[l.length - 1] + ' ' + x).length < 13) l[l.length - 1] += ' ' + x; else l.push(x); });
    return `<svg class="sh-drawn" viewBox="0 0 300 375" role="img" aria-label="${esc(p.name)}, drawing"><defs><linearGradient id="dg" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs><ellipse cx="165" cy="318" rx="92" ry="9" fill="#16201A" opacity=".16"/><path d="${s}" fill="#2F4A3A"/><path d="${s}" fill="url(#dg)"/><g fill="#F1EEE6" text-anchor="middle"><text x="150" y="222" font-family="Archivo,sans-serif" font-size="7" letter-spacing="2">BOTANICA</text>${l.slice(0, 3).map((t, i) => `<text x="150" y="${246 + i * 17}" font-family="Instrument Serif,serif" font-style="italic" font-size="17">${esc(t)}</text>`).join('')}</g></svg>`;
  }
  function pic(p, im, o){ o = o || {}; im = im || p.images[0]; if (!im) return drawn(p);
    return `<img class="${im.fit === 'contain' ? 'fit' : ''}" ${im.src ? `src="${esc(im.src)}"` : `data-shop-img="${esc(im.key)}"`} alt="${o.alt === '' ? '' : esc(im.alt || p.name)}" width="${im.wide ? 1200 : 1120}" height="${im.wide ? 900 : 1400}" ${o.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`; }
  async function hydrate(root){ for (const n of $$('img[data-shop-img]', root)){ const k = n.dataset.shopImg; n.removeAttribute('data-shop-img'); const u = await imgUrl({ key: k }); if (u) n.src = u; } }

  /* ---------------- search text ---------------- */
  const SITE = 'Salon Botanica, Swords';
  const slugify = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'product';
  function slugFor(name, id){ const b = slugify(name); let s = b, n = 2; while (S.products.some(p => p.id !== id && p.status !== 'deleted' && p.slug === s)) s = b + '-' + n++; return s; }
  const withBrand = p => p.brand && p.brand !== 'Botanica' && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? p.brand + ' ' + p.name : p.name;
  // Copy deck R2 patterns: "{Product} {size} | Salon Botanica, Swords" and "{Problem}? {Product}, €{price}, from the shelf at ..."
  function seoDraft(p){
    if (isDig(p) && DG()){ const t = DG().typeOf(p).name.toLowerCase(), g = (a, n) => a.find(s => s.length <= n) || a[a.length - 1].slice(0, n), w = (p.c || {}).promise || p.desc || ''; return { title: g([`${p.name}: ${t} | ${SITE}`, `${p.name} | ${SITE}`, `${p.name} | Salon Botanica`], 60), desc: g([`${w} ${p.name}, {price}. A ${t} from Salon Botanica in Swords, yours to download as soon as you’ve paid.`.trim(), `${p.name}, {price}. A ${t} from Salon Botanica in Swords, yours to download as soon as you’ve paid.`, `${p.name}, {price}. A ${t} from Salon Botanica in Swords.`], 158) }; }
    const v = p.variants[0] || {}, fit = (a, n) => a.find(s => s.length <= n) || a[a.length - 1].slice(0, n), nm = withBrand(p), c = seed && seed.C[(p.concerns || [])[0]];
    const chip = c && p.concerns[0] !== 'Everyday care' ? c.chip + '? ' : '';
    return { title: fit([`${nm} ${v.size || ''} | ${SITE}`, `${p.name} ${v.size || ''} | ${SITE}`, `${p.name} | ${SITE}`, `${p.name} | Salon Botanica`].map(s => s.replace(/\s+/g, ' ')), 60),
      desc: fit([`${chip}${nm}, {price}, from the shelf at Salon Botanica in Swords. Who it’s for, who should skip it and how to use it.`, `${chip}${p.name}, {price}, from the shelf at Salon Botanica in Swords. Who it’s for and who should skip it.`, `${p.name}, {price}, from the shelf at Salon Botanica in Swords.`], 158) };
  }
  const seoOf = p => { const d = seoDraft(p), s = p.seo || {}, q = p.variants[0] ? quote(p, p.variants[0]) : { final: 0 }; return { title: s.title || d.title, desc: (s.desc || d.desc).replace(/\{price\}/g, eurS(q.final)) }; };
  const altDraft = (p, v) => `${withBrand(p)} ${v ? v.size : ''} on the shelf at Salon Botanica`.replace(/\s+/g, ' ');
  function jsonld(p){
    const abs = u => /^https?:/.test(u || '') ? u : 'https://DOMAIN/' + (u || 'images/shop/' + p.slug + '.webp'), st = S.settings, url = 'https://DOMAIN/shop/' + p.slug, seo = seoOf(p);
    const ship = st.post ? { '@type': 'OfferShippingDetails', shippingRate: { '@type': 'MonetaryAmount', value: st.postFee, currency: 'EUR' }, shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IE' } } : undefined;
    const ret = { '@type': 'MerchantReturnPolicy', applicableCountry: 'IE', returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow', merchantReturnDays: st.returnDays, returnMethod: 'https://schema.org/ReturnByMail', returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility' };
    const offer = v => ({ '@type': 'Offer', url, sku: v.sku, price: quote(p, v).final.toFixed(2), priceCurrency: 'EUR', availability: 'https://schema.org/' + (stockOf(v) ? 'InStock' : 'OutOfStock'), itemCondition: 'https://schema.org/NewCondition', seller: { '@id': 'https://DOMAIN/#salon' }, shippingDetails: isDig(p) ? undefined : ship, hasMerchantReturnPolicy: ret });
    if (isDig(p)){ ret.returnPolicyCategory = 'https://schema.org/MerchantReturnNotPermitted'; delete ret.merchantReturnDays; delete ret.returnMethod; delete ret.returnFees; }
    const v0 = p.variants[0], out = [{ '@context': 'https://schema.org', '@type': 'Product', name: withBrand(p), url, image: p.images.map(i => abs(i.src)), description: seo.desc, sku: v0.sku, gtin: v0.gtin || undefined, category: isDig(p) ? 'Digital goods' : 'Hair care > ' + p.type, size: isDig(p) ? undefined : v0.size, brand: { '@type': 'Brand', name: p.brand }, offers: p.variants.length > 1 ? p.variants.map(offer) : offer(v0), ...(X() && X().reviews.ld(p) || {}) },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', ''], ['Shop', 'shop'], [p.name, 'shop/' + p.slug]].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x[0], item: 'https://DOMAIN/' + x[1] })) }];
    return out;
  }

  /* ---------------- first draft of the page text ---------------- 
     Uses only what the owner entered plus general salon knowledge for that type and concern. Always a draft until approved. */
  function textDraft(p){
    if (!seed) return {};
    if (isDig(p)) return { promise: '', lede: p.desc || '', inside: clone((p.c || {}).inside || []), yes: [], no: [], steps: [{ t: 'Pay', p: 'Card, on the secure page.' }, { t: 'Download it', p: 'It’s on the next page, and the same link comes by email.' }, { t: 'Keep it', p: 'Lose the file and you can download it again from your link.' }], faq: [['Will it open on my phone?', p.dtype === 'pdf' ? 'Yes. It’s a PDF.' : p.dtype === 'video' ? 'Yes, and on a laptop.' : 'Check the file types above first.'], ['What if you update it?', 'If you’ve bought it, the new version is free and on the same link.']], wont: '', honest: '' }; // no guesses about what is in the file: the owner fills those in
    const T = seed.T[p.type] || seed.T.Treatment, cs = (p.concerns || []).map(k => seed.C[k]).filter(Boolean), c = cs[0] || seed.C['Everyday care'];
    const o = { promise: c.promise, why: c.why, problem: clone(c.problem), does: [c.does, cs[1] && cs[1].does, T.does].filter(Boolean).map(clone), yes: (cs.length ? cs : [c]).map(x => x.yes), no: [T.no], steps: clone(T.steps), wont: T.wont, honest: T.honest, faq: clone(T.faq) };
    if (p.desc) o.lede = p.desc;
    if (p.hair && p.hair.length && !/^all/i.test(p.hair[0])) o.yes.push('Your hair is ' + p.hair.map(h => h.toLowerCase()).slice(0, 3).join(' or '));
    return o;
  }

  /* ---------------- saving ---------------- */
  function save(p){
    const i = S.products.findIndex(x => x.id === p.id);
    p.variants.forEach(v => { v.price = r2(v.price); v.cost = r2(v.cost || 0); v.stock = r2(v.stock || 0); v.min = r2(v.min || 0); if (!v.id) v.id = slugify(v.sku || uid('v')); });
    const was = S.products[i]; if (p.status !== 'live') delete p.liveAt; else if (!p.liveAt && !(was && was !== p && was.status === 'live')){ p.liveAt = new Date().toISOString(); p.variants.forEach(v => { v.first = v.price; }); }
    if (!p.slug) p.slug = slugFor(p.name, p.id); p.changed = new Date().toISOString();
    if (i >= 0) S.products[i] = p; else { p.order = Math.max(0, ...S.products.map(x => x.order || 0)) + 1; S.products.push(p); }
    persist(); p.variants.forEach(v => pushRow(p, v)); return p;
  }
  const canPublish = p => { const m = []; if (!p.name) m.push('a name'); if (isDig(p) && DG() && !DG().allFiles(p).length && !DG().contents(p).length && !(p.dig || {}).course) m.push('a file'); if (isDig(p) && !(p.dig || {}).licence) m.push('a line on how it may be used'); if (!p.variants.length || p.variants.some(v => !(v.price > 0))) m.push('a price'); if (!p.images.length) m.push(isDig(p) ? 'a cover' : 'a picture'); if (p.text !== 'ok') m.push('text you have approved'); return m; };

  /* ---------------- bag ---------------- */
  const bag = {
    get(){ return read(K + 'bag', []).filter(l => { const f = variant(l.v); return f && f.p.status === 'live'; }); },
    set(a){ write(K + 'bag', a.filter(l => l.q > 0)); paintCount(); },
    add(vid, q){ const f = variant(vid); if (!f) return 0; const a = this.get(), l = a.find(x => x.v === vid), have = l ? l.q : 0, n = Math.min(stockOf(f.v), have + (q || 1)); if (l) l.q = n; else if (n > 0) a.push({ v: vid, q: n }); this.set(a); return n - have; },
    qty(vid, q){ const f = variant(vid), a = this.get(), l = a.find(x => x.v === vid); if (l) l.q = Math.max(0, Math.min(stockOf(f.v), q)); this.set(a); },
    clear(){ this.set([]); }, count(){ return this.get().reduce((s, l) => s + l.q, 0); }
  };
  const routineState = r => { const ps = r.items.map(product).filter(p => p && p.status === 'live'); return ps.length === r.items.length && ps.length > 1 ? ps : null; };
  function routinePrice(r){ const ps = routineState(r); if (!ps) return null; const sum = r2(ps.reduce((s, p) => s + quote(p, p.variants[0]).final, 0)), off = r2(sum * (r.off || 0) / 100); return { ps, sum, off, total: r2(sum - off), inStock: ps.every(p => stockOf(p.variants[0]) > 0) }; }
  function totals(method){
    const lines = bag.get().map(l => { const { p, v } = variant(l.v), q = quote(p, v); return { v: v.id, p: p.id, fin: finId(v), sku: v.sku, name: p.name, size: v.size, q: l.q, unit: q.final, base: q.base, dig: isDig(p) || undefined, ships: !isDig(p) || shelfParts(p).length > 0, was: q.showBefore ? q.before : null, discountId: q.discountId || '' }; });
    const sub = r2(lines.reduce((s, l) => s + l.unit * l.q, 0)), left = {}; lines.forEach(l => { left[l.p] = (left[l.p] || 0) + l.q; });
    let routineOff = 0; const applied = []; // each product counts towards one routine only
    (S.routines || []).filter(r => r.on && r.off > 0).forEach(r => { const rp = routinePrice(r); if (!rp) return; let n = 0; while (r.items.every(i => left[i] > 0)){ r.items.forEach(i => left[i]--); n++; } if (n){ const o = r2(rp.off * n); routineOff = r2(routineOff + o); applied.push({ name: r.name, off: o }); } });
    const st = S.settings, net = r2(sub - routineOff), ships = lines.some(l => l.ships), fee = method === 'post' && ships ? (st.postFree > 0 && net >= st.postFree ? 0 : r2(st.postFee)) : 0;
    return { lines, ships, dig: lines.some(l => l.dig), sub, routineOff, applied, fee, total: r2(net + fee), net };
  }

  /* ---------------- when it can be collected ---------------- */
  let salon = null; // salon settings (hours, closed days)
  function nextOpen(){
    if (!salon) return null; const D = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], n = new Date();
    for (let i = 0; i < 30; i++){ const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + i), h = (salon.salonHours || {})[D[d.getDay()]]; if (!h || api().closureFor(salon, iso(d))) continue;
      if (!i){ const [a, b] = h[1].split(':').map(Number); if (n.getHours() * 60 + n.getMinutes() > a * 60 + b - 60) continue; }
      return { d: iso(d), day: i === 0 ? 'today' : i === 1 ? 'tomorrow' : d.toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''), from: h[0], to: h[1] }; }
    return null;
  }
  const collectLine = () => { const o = nextOpen(); return o ? (o.day === 'today' ? 'Collect it today until ' + o.to : 'Collect it from ' + o.day) : 'Collect it when we’re open'; };

  /* ---------------- orders ---------------- */
  const orders = () => read(K + 'orders', []), order = id => orders().find(o => o.id === id || o.no === id) || null;
  function putOrder(o){ const a = orders(), i = a.findIndex(x => x.id === o.id); if (i >= 0) a[i] = o; else a.unshift(o); if (!write(K + 'orders', a)) throw new Error('The order could not be saved. The browser storage is full.'); return o; }
  function step(o, st, by){ o.status = st; (o.hist = o.hist || []).push({ at: new Date().toISOString(), st, by: by || '' }); return o; }
  const short = () => { sync(); return bag.get().map(l => { const { p, v } = variant(l.v); return stockOf(v) < l.q ? { name: p.name, have: stockOf(v), v: v.id } : null; }).filter(Boolean); };
  async function placeOrder(o){ // o: { name, email, phone, method: collect|post, address, note, later }
    const t = totals(o.method); if (!t.lines.length) return { status: 'failed', reason: 'Your bag is empty.' };
    if (!t.ships) o.method = 'digital'; if (t.dig && !o.consent) return { status: 'failed', reason: 'Tick the box about starting the download first.' }; if (t.dig) o.later = false;
    const lack = short(); if (lack.length) return { status: 'failed', reason: lack.map(x => x.have ? `We only have ${x.have} of the ${x.name}.` : `The ${x.name} has just gone.`).join(' ') + ' Change your bag and try again.' };
    if (api().mode === 'supabase') return placeLive(o, t);
    const no = 'BO-' + S.next, now = new Date(); let pay = { status: 'pending', provider: 'manual' };
    if (o.later) pay = await P().checkout({ purpose: 'service', provider: 'manual', amount: t.total, clientName: o.name, email: o.email, description: 'Shop order ' + no + ', to pay on collection' });
    else { pay = await P().checkout({ purpose: 'service', provider: P().pickProvider('voucher'), amount: t.total, clientName: o.name, email: o.email, description: `Shop order ${no}: ${t.lines.length === 1 ? t.lines[0].name : t.lines.reduce((s, l) => s + l.q, 0) + ' items'}` }); if (pay.status !== 'paid') return pay; }
    S.next++; persist();
    let clientId = ''; try { let c = await api().findClient(o.name, o.email, o.phone); if (!c) c = await api().insert('clients', { name: o.name, phone: o.phone || '', email: o.email || '', notes: 'Bought from the shop', marketing: false, created: today() }); clientId = c.id; } catch (e) {}
    const row = step({ id: uid('or'), no, d: today(), t: now.toTimeString().slice(0, 5), name: o.name, email: o.email, phone: o.phone, method: o.method, address: o.method === 'post' ? o.address : null, note: o.note || '', consent: t.dig ? { text: o.consent, at: now.toISOString() } : undefined, lines: t.lines, sub: t.sub, routineOff: t.routineOff, applied: t.applied, fee: t.fee, total: t.total, paid: pay.status === 'paid', paidOn: pay.status === 'paid' ? today() : '', payId: pay.paymentId, payRef: pay.ref || '', provider: pay.provider, payM: 'card', clientId }, 'new', 'Client');
    t.lines.forEach(l => adjust(l.v, -l.q, 'sale', 'Shop order ' + no));
    if (row.paid) invoice(row);
    if (row.paid && t.dig && DG()){ row.token = DG().grantOrder(row); if (!t.ships) step(row, 'done', 'Download'); }
    putOrder(row); bag.clear();
    try { window.dispatchEvent(new CustomEvent('botanica:shoporder', { detail: { no, total: row.total } })); } catch (e) {}
    return { status: 'ok', order: row };
  }
  function markPaid(o, how){ if (o.paid) return o; o.paid = true; o.paidOn = today(); o.payM = how === 'cash' ? 'cash' : 'card'; if (o.payId && P()) P().markPaid(o.payId, how === 'cash' ? 'Cash in salon' : 'Card in salon'); if (!invoice(o)) o.invId = ''; return putOrder(o); }
  function restock(o, note){ if (o.restocked) return; o.lines.forEach(l => adjust(l.v, l.q, 'return', note)); o.restocked = true; }
  async function cancel(o, opts){ // unpaid: release the stock. Paid: refund through the gateway; finance writes the credit note from the payment event.
    opts = opts || {};
    if (o.paid && o.payM === 'card' && o.payId && o.provider !== 'manual'){ const r = await P().refund(o.payId, null, opts.reason || 'Shop order ' + o.no); if (r.status !== 'refunded') return r; o.refunded = r.amount; }
    else if (o.paid) o.refunded = o.total;
    if (opts.restock !== false) restock(o, 'Shop order ' + o.no + (o.paid ? ' refunded' : ' cancelled'));
    if (DG()) DG().stop(o.no); step(o, o.paid ? 'refunded' : 'cancelled', opts.by); putOrder(o); return { status: 'ok', order: o };
  }

  /* ---------------- live adapter (supabase/shop.sql). Not run yet: needs a project to test against. ---------------- */
  async function loadLive(){
    const c = api().client, [a, b, d] = await Promise.all([c.from('shop_products_public').select('*'), c.from('shop_routines').select('*').eq('on', true), c.from('shop_settings').select('body').eq('id', 1).maybeSingle()]);
    if (a.error) throw a.error;
    S = { v: 1, products: a.data.map(r => Object.assign({}, r.body, { id: r.id, slug: r.slug, status: r.status, variants: r.variants })), routines: (b.data || []).map(r => Object.assign({}, r.body, { id: r.id, on: r.on })), settings: Object.assign({}, DEF, (d.data || {}).body), wait: [], next: 1 };
  }
  async function placeLive(o, t){
    const { data, error } = await api().client.rpc('create_shop_order', { p: { name: o.name, email: o.email, phone: o.phone, method: o.method, address: o.address, note: o.note, later: !!o.later, lines: t.lines.map(l => ({ variant_id: l.v, qty: l.q })) } });
    if (error) return { status: 'failed', reason: error.message };
    if (o.later) { bag.clear(); return { status: 'ok', order: data }; }
    location.assign('pay.html?link=' + encodeURIComponent(data.link)); return new Promise(() => {}); // the amount is fixed by the link the database made
  }

  /* =========================================================== PUBLIC PAGES =========================================================== */
  const I = { bag: '<path d="M5.5 8.5h13l1 12h-15z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5.5v13M5.5 12h13"/>' };
  const ic = n => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
  function paintCount(){ const n = bag.count(); $$('[data-bag]').forEach(b => { b.innerHTML = ic('bag') + (n ? `<span class="n">${n}</span>` : ''); b.setAttribute('aria-label', n ? 'Bag, ' + n + (n === 1 ? ' item' : ' items') : 'Bag, empty'); }); }
  const url = p => 'product.html?id=' + encodeURIComponent(p.slug);
  const say = m => { let t = $('#shSay'); if (!t){ t = document.createElement('div'); t.id = 'shSay'; t.className = 'sr'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = ''; setTimeout(() => { t.textContent = m; }, 30); };
  let layer = null;
  function open(html, cls, label){
    close(true); const back = document.activeElement, el = document.createElement('div'); el.className = 'sh-layer ' + cls; el.innerHTML = `<div class="sh-scrim" data-close></div><div class="sh-panel" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div>`;
    document.body.appendChild(el); document.documentElement.classList.add('sh-lock'); layer = { el, back }; hydrate(el); requestAnimationFrame(() => el.classList.add('on')); $('.sh-panel', el).focus(); return el; }
  function close(now){ if (!layer) return; const { el, back } = layer; layer = null; document.documentElement.classList.remove('sh-lock'); el.classList.remove('on'); setTimeout(() => el.remove(), now ? 0 : 260); if (!now && back && back.isConnected) back.focus(); }
  document.addEventListener('keydown', e => { if (!layer || $('.bpay-sheet')) return; if (e.key === 'Escape') return close(); if (e.key !== 'Tab') return; const f = $$('a[href],button,input,select,textarea', layer.el).filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement.classList.contains('sh-panel'))){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } });

  const sizeOf = (p, v) => isDig(p) && DG() ? DG().what(p) : v.size;
  const sumHtml = t => `<dl class="sh-sum"><div><dt>${t.lines.reduce((s, l) => s + l.q, 0) === 1 ? '1 item' : t.lines.reduce((s, l) => s + l.q, 0) + ' items'}</dt><dd>${eur(t.sub)}</dd></div>${t.applied.map(a => `<div class="less"><dt>${esc(a.name)}, bought together</dt><dd>-${eur(a.off)}</dd></div>`).join('')}`;
  function drawBag(){
    const t = totals(), st = S.settings, html = `<header><h2>Your bag</h2><button type="button" class="sh-ico" data-close aria-label="Close the bag">${ic('x')}</button></header>
      ${t.lines.length ? `<ul class="sh-lines">${t.lines.map(l => { const { p, v } = variant(l.v); return `<li><a href="${url(p)}" class="ph" style="background:${esc(p.tint || '#d9d4c6')}" tabindex="-1" aria-hidden="true">${pic(p, null, { alt: '' })}</a><div><a href="${url(p)}">${esc(p.name)}</a><span>${esc(sizeOf(p, v))}</span><div class="sh-qty" role="group" aria-label="How many ${esc(p.name)}"><button type="button" data-q="${l.v}" data-n="${l.q - 1}" aria-label="${l.q === 1 ? 'Remove' : 'One less'}">&minus;</button><output>${l.q}</output><button type="button" data-q="${l.v}" data-n="${l.q + 1}" ${stockOf(v) <= l.q ? 'disabled' : ''} aria-label="One more">+</button></div>${isDig(p) ? '<small>A download</small>' : stockOf(v) <= l.q ? '<small>That’s all we have</small>' : ''}</div><b>${eur(l.unit * l.q)}</b></li>`; }).join('')}</ul>
      <footer>${sumHtml(t)}<div class="big"><dt>Total</dt><dd>${eur(t.net)}</dd></div></dl><p class="sh-fine">${!t.ships ? 'Yours to download as soon as you’ve paid.' : st.collect ? 'Collecting is free.' : ''} ${t.ships && st.post ? `Posting in ${esc(st.postArea)} is ${eur(st.postFee)}${st.postFree ? `, or free from ${eurS(st.postFree)}` : ''}.` : ''}</p><button type="button" class="btn btn-ink sh-wide" data-checkout>Go to checkout</button></footer>` : `<div class="sh-none"><p>Nothing in here. That’s allowed.</p><a class="btn btn-line" href="shop.html">See the shelf</a></div>`}`;
    if (layer && layer.el.classList.contains('bag')){ const pn = $('.sh-panel', layer.el); pn.innerHTML = html; hydrate(pn); } else open(html, 'bag', 'Your bag');
  }
  const CO = { method: '', later: false, agree: false, f: {} }, AGREE = 'Start my download as soon as I’ve paid. I know that once it starts, I can’t use the 14 day right to cancel.';
  function drawCheckout(){
    const st = S.settings, f = CO.f; if (!CO.method) CO.method = st.collect ? 'collect' : 'post'; const t = totals(CO.method); if (!t.lines.length) return drawBag(); if (CO.method !== 'collect' || !st.payLater || t.dig) CO.later = false; const ship = t.ships;
    const inp = (k, l, x) => `<div class="field"><label for="co-${k}">${l}</label><input id="co-${k}" name="${k}" value="${esc(f[k] || '')}" ${x || ''}><span class="err" id="co-${k}-err"></span></div>`, live = P().settings().mode === 'live';
    const html = `<header><h2>Checkout</h2><button type="button" class="sh-ico" data-close aria-label="Close checkout">${ic('x')}</button></header><form class="sh-co" novalidate><div class="l">
      ${ship ? `<fieldset><legend>How would you like it?</legend><div class="sh-pick">${st.collect ? `<label><input type="radio" name="method" value="collect" ${CO.method === 'collect' ? 'checked' : ''}><span><b>Collect it, free</b>${esc(collectLine().replace('Collect it ', '').replace(/^./, c => c.toUpperCase()))}, from the salon on North Street</span></label>` : ''}${st.post ? `<label><input type="radio" name="method" value="post" ${CO.method === 'post' ? 'checked' : ''}><span><b>Post it, ${totals('post').fee ? eur(totals('post').fee) : 'free'}</b>${esc(st.postEta)}, anywhere in ${esc(st.postArea)}</span></label>` : ''}</div>${t.dig ? '<p class="sh-fine">The download doesn’t wait for the rest. You get it as soon as you’ve paid.</p>' : ''}</fieldset>` : ''}
      <fieldset><legend>Your details</legend>${inp('name', 'Name', 'autocomplete="name" required')}<div class="${ship ? 'sh-2' : ''}">${inp('email', t.dig ? 'Email, for the receipt and your download link' : 'Email, for the receipt', 'type="email" autocomplete="email" required')}${!ship ? '' : inp('phone', CO.method === 'collect' ? 'Mobile, so we can say it’s ready' : 'Mobile, for the postman', 'type="tel" autocomplete="tel" required')}</div></fieldset>
      ${ship && CO.method === 'post' ? `<fieldset><legend>Where to?</legend>${inp('line1', 'Address', 'autocomplete="address-line1" required')}<div class="sh-2">${inp('town', 'Town or city', 'autocomplete="address-level2" required')}${inp('county', 'County', 'autocomplete="address-level1" required')}</div>${inp('eircode', 'Eircode', 'autocomplete="postal-code" maxlength="8" required')}</fieldset>` : ''}
      ${ship && CO.method === 'collect' && st.payLater && !t.dig ? `<fieldset><legend>Paying</legend><div class="sh-pick"><label><input type="radio" name="later" value="0" ${CO.later ? '' : 'checked'}><span><b>Pay now</b>By card, then it’s just a matter of picking it up</span></label><label><input type="radio" name="later" value="1" ${CO.later ? 'checked' : ''}><span><b>Pay when you collect</b>Card or cash at the desk</span></label></div></fieldset>` : ''}
      </div><aside class="r"><ul class="sh-mini">${t.lines.map(l => `<li><span>${l.q > 1 ? l.q + ' x ' : ''}${esc(l.name)} <small>${esc(l.size)}</small></span><span>${eur(l.unit * l.q)}</span></li>`).join('')}</ul>${sumHtml(t)}${ship ? `<div><dt>${CO.method === 'post' ? 'Postage' : 'Collection'}</dt><dd>${t.fee ? eur(t.fee) : 'Free'}</dd></div>` : ''}<div class="big"><dt>Total</dt><dd>${eur(t.total)}</dd></div></dl>
      ${ship ? `<p class="sh-fine">${esc(st.returns)}</p>` : ''}${t.dig ? `<div class="sh-agree"><label><input type="checkbox" id="co-agree" ${CO.agree ? 'checked' : ''} aria-describedby="co-agree-err"><span>${esc(AGREE)}</span></label><span class="err" id="co-agree-err" role="alert"></span><p class="sh-fine">If a file won’t open or isn’t what we said, we fix it or refund you. That doesn’t change.</p></div>` : ''}<p class="form-msg bad" id="coBad" role="alert" hidden></p><button class="btn btn-ink sh-wide" type="submit">${CO.later ? 'Keep it for me' : 'Pay ' + eur(t.total)}</button><p class="sh-fine">${live ? `You pay on ${esc(P().label(P().pickProvider('voucher')))}’s own secure page.` : 'Demo: a test checkout opens and no money moves. Use a test card.'}</p><button type="button" class="sh-link" data-back>Back to the bag</button></aside></form>`;
    if (layer && layer.el.classList.contains('checkout')) $('.sh-panel', layer.el).innerHTML = html; else open(html, 'checkout', 'Checkout');
  }
  const keep = () => { const f = $('.sh-co'); if (f) $$('input[name]', f).forEach(i => { if (i.type !== 'radio') CO.f[i.name] = i.value; }); const a = $('#co-agree', f); if (a) CO.agree = a.checked; };
  async function submit(form){
    keep(); const f = CO.f, bad = [], er = (k, m) => { const i = $('#co-' + k), e = $('#co-' + k + '-err'); if (!i) return; i.setAttribute('aria-invalid', m ? 'true' : 'false'); i.setAttribute('aria-describedby', 'co-' + k + '-err'); e.textContent = m || ''; if (m) bad.push(i); };
    er('name', (f.name || '').trim() ? '' : 'Who’s it for?'); er('email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((f.email || '').trim()) ? '' : 'Check that email. The receipt goes there.'); const tt = totals(CO.method); if (tt.ships) er('phone', (f.phone || '').replace(/\D/g, '').length >= 8 ? '' : 'Add a mobile number.');
    if (tt.ships && CO.method === 'post'){ er('line1', (f.line1 || '').trim() ? '' : 'Add your address.'); er('town', (f.town || '').trim() ? '' : 'Add your town.'); er('county', (f.county || '').trim() ? '' : 'Add your county.'); er('eircode', /^[A-Z]\d[\dW] ?[A-Z0-9]{4}$/i.test((f.eircode || '').trim()) ? '' : 'An Eircode looks like K67 FP63.'); }
    if (tt.dig){ const a = $('#co-agree'); $('#co-agree-err').textContent = CO.agree ? '' : 'Tick this so we can give you the download now. Would you rather wait? Ring us on 01 559 0783.'; a.setAttribute('aria-invalid', String(!CO.agree)); if (!CO.agree) bad.push(a); }
    if (bad.length){ bad[0].focus(); return; }
    const b = $('button[type=submit]', form), txt = b.textContent; b.disabled = true; b.textContent = CO.later ? 'Saving' : 'Opening the test checkout';
    let r; try { r = await placeOrder({ name: f.name.trim(), email: f.email.trim(), phone: (f.phone || '').trim(), consent: CO.agree && tt.dig ? AGREE : '', method: CO.method, later: CO.later, address: tt.ships && CO.method === 'post' ? { line1: f.line1.trim(), town: f.town.trim(), county: f.county.trim(), eircode: f.eircode.trim().toUpperCase() } : null }); } catch (e) { r = { status: 'failed', reason: e.message }; }
    if (r.status !== 'ok'){ b.disabled = false; b.textContent = txt; const m = $('#coBad'); if (m){ m.hidden = false; m.textContent = r.reason === 'cancelled' ? 'You closed the checkout, so nothing was paid.' : /declined|Secure/.test(r.reason || '') ? 'The payment didn’t go through: ' + r.reason + '. Nothing was taken. Try another card.' : r.reason || 'Something went wrong. Nothing was taken.'; } return; }
    done(r.order);
  }
  function done(o){
    CO.agree = false; if (o.token && !o.lines.some(l => l.ships)){ location.href = 'downloads.html?t=' + o.token + '&thanks=1'; return; }
    const n = nextOpen();
    const el = $('.sh-panel', layer.el); layer.el.classList.add('done');
    el.innerHTML = `<header><h2>${esc(o.name.split(' ')[0])}, that’s ${o.paid ? 'ordered' : 'put aside for you'}</h2><button type="button" class="sh-ico" data-close aria-label="Close">${ic('x')}</button></header><div class="sh-done"><p class="no">Order <b>${esc(o.no)}</b></p>
      <ul class="sh-mini">${o.lines.map(l => `<li><span>${l.q > 1 ? l.q + ' x ' : ''}${esc(l.name)} <small>${esc(l.size)}</small></span><span>${eur(l.unit * l.q)}</span></li>`).join('')}${o.fee ? `<li><span>Postage</span><span>${eur(o.fee)}</span></li>` : ''}${o.routineOff ? `<li><span>Bought together</span><span>-${eur(o.routineOff)}</span></li>` : ''}<li class="t"><span>${o.paid ? 'Paid' : 'To pay at the desk'}</span><span>${eur(o.total)}</span></li></ul>
      <p>${o.method === 'collect' ? `Pick it up from the salon, Unit 6, Saint Fintan’s, North Street, Swords${n ? ', ' + (n.day === 'today' ? 'today until ' + n.to : 'from ' + n.day + ', ' + n.from + ' to ' + n.to) : ''}. Give your name at the desk.` : `It goes in the post to ${esc(o.address.town)}. Allow ${esc(S.settings.postEta)}.`}</p>${o.token ? `<p>Your download is ready now. <a href="downloads.html?t=${esc(o.token)}&thanks=1">Open it</a></p>` : ''}<p class="sh-fine">Demo: no money moved and no email was sent. The order is saved in this browser and shows in the owner’s shop and finance pages.</p><button type="button" class="btn btn-ink" data-close>Done</button></div>`;
    el.focus(); say('Order ' + o.no + ' placed'); if (page === 'shop') renderGrid(); if (page === 'product') renderProduct();
  }

  /* ---------- quick view ---------- */
  function quick(p){
    const v = p.variants.find(x => stockOf(x)) || p.variants[0], q = quote(p, v), l = lasts(p, v), c = p.c || {};
    open(`<button type="button" class="sh-ico" data-close aria-label="Close">${ic('x')}</button><div class="ph" style="background:${esc(p.tint || '#d9d4c6')}">${pic(p)}</div><div class="tx"><h2>${esc(p.name)}</h2><p class="pr">${esc(c.promise || '')}</p><p class="sh-price">${priceHtml(q)} <span>${esc(sizeOf(p, v))}</span></p>${l ? `<p class="sh-fine">Lasts about ${plural(l.weeks, 'week')}, at ${plural(l.w, useWord(p))} a week.</p>` : ''}${(c.no || []).length ? `<div class="leave"><b>Leave it if</b><p>${esc(c.no[0])}.</p></div>` : ''}<div class="sh-act">${stockOf(v) ? `<button type="button" class="btn btn-ink" data-add="${v.id}">Add to bag</button>` : `<span class="sh-fine">Out at the moment.</span>`}<a class="btn btn-line" href="${url(p)}">See the full page</a></div></div>`, 'quick', p.name);
  }

  /* ---------- shop.html ---------- */
  const F = { concern: '', hair: '', brand: '', kind: '' };
  function card(p, wide){
    const v = p.variants.find(x => stockOf(x)) || p.variants[0], q = quote(p, v), out = !p.variants.some(x => stockOf(x)), im2 = p.images[1];
    wide = wide === true && im2; return `<li class="sh-card${wide ? ' span' : ''}"><a class="ph" href="${url(p)}" style="background:${esc(p.tint || '#d9d4c6')}" tabindex="-1" aria-hidden="true">${pic(p, wide ? im2 : null, { alt: '' })}${!wide && X() && X().med(p, p.motion) ? `<span class="mv">${X().loop(X().med(p, p.motion), { hover: 1, quiet: 1 })}</span>` : im2 && !wide && !p.images[0].photo ? `<span class="alt">${pic(p, im2, { alt: '' })}</span>` : ''}</a><div class="tx"><h3><a href="${url(p)}">${esc(p.name)}</a></h3><p>${esc((p.c || {}).promise || p.desc || '')}</p><div class="ft"><span class="sh-price">${priceHtml(q, p.variants.length > 1)}</span><span class="sz">${esc(isDig(p) && DG() ? DG().typeOf(p).one : v.size)}</span></div><div class="bt"><button type="button" data-quick="${esc(p.id)}">Quick look<span class="sr"> at ${esc(p.name)}</span></button>${out ? '<span class="out">Out at the moment</span>' : `<button type="button" class="add" data-add="${v.id}">Add to bag<span class="sr">, ${esc(p.name)}</span></button>`}</div></div></li>`;
  }
  function matches(p){ return (!F.concern || (p.concerns || []).includes(F.concern)) && (!F.hair || (p.hair || []).some(h => h === F.hair || /^all/i.test(h))) && (!F.brand || p.brand === F.brand) && (!F.kind || (F.kind === 'digital') === isDig(p)); }
  const uniq = a => [...new Set(a)];
  function renderFilters(){
    const ps = products('live'), box = $('#shFilters'); if (!box) return;
    const con = Object.keys(seed ? seed.C : {}).filter(k => k !== 'Everyday care' && ps.some(p => (p.concerns || []).includes(k))), hair = uniq(ps.flatMap(p => p.hair || [])).filter(h => !/^all/i.test(h)).sort(), brands = uniq(ps.map(p => p.brand)).sort();
    const cnt = k => ps.filter(p => (p.concerns || []).includes(k)).length, main = con.sort((a, b) => cnt(b) - cnt(a)).slice(0, 8);
    box.innerHTML = `<fieldset><legend>What’s your hair doing?</legend><div class="chips">${main.map(k => `<button type="button" data-f="concern" data-v="${esc(k)}" aria-pressed="${F.concern === k}">${esc(seed.C[k].chip)}</button>`).join('')}</div></fieldset>
      <div class="sels"><label>Hair <select data-fs="hair"><option value="">Any type</option>${hair.map(h => `<option ${F.hair === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>${ps.some(isDig) ? `<label>Kind <select data-fs="kind"><option value="">Everything</option><option value="shelf" ${F.kind === 'shelf' ? 'selected' : ''}>On the shelf</option><option value="digital" ${F.kind === 'digital' ? 'selected' : ''}>Downloads</option></select></label>` : ''}<label>Brand <select data-fs="brand"><option value="">Both</option>${brands.map(h => `<option ${F.brand === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label></div>`;
    if (brands.length !== 2) $('[data-fs="brand"] option', box).textContent = 'Any brand';
  }
  function renderGrid(){
    const g = $('#shGrid'); if (!g) return; const all = products('live'), ps = all.filter(matches), any = F.concern || F.hair || F.brand || F.kind;
    $('#shCount').innerHTML = any ? `${ps.length === 1 ? '1 thing' : ps.length + ' things'} for that. <button type="button" class="sh-link" data-clear>Show everything</button>` : `${all.length} products`;
    g.innerHTML = ps.length ? ps.map((p, i) => card(p, ps.length > 3 && ps.length % 3 === 1 && i === ps.length - 1)).join('') : `<li class="sh-empty"><p>Nothing on the shelf for that, so don’t buy anything.</p><p>Ring us on <a href="tel:+35315590783">01 559 0783</a> and describe it, or <a href="book.html">book a chair</a> and show us.</p></li>`; hydrate(g); if (X()) X().wireLoops(g);
    const fact = $('#shFact'); if (fact && all.length) fact.textContent = `${all.length} products, from ${eurS(Math.min(...all.flatMap(p => p.variants.map(v => quote(p, v).final))))}`;
  }
  function renderRoutines(){
    const box = $('#shRoutines'); if (!box) return; const rs = (S.routines || []).filter(r => r.on).map(r => [r, routinePrice(r)]).filter(x => x[1]); box.closest('section').hidden = !rs.length;
    box.innerHTML = rs.map(([r, x]) => `<li><div class="ph"><img src="${esc(r.img || '')}" alt="${esc(r.alt || r.name)}" width="1500" height="1125" loading="lazy" decoding="async"></div><h3>${esc(r.name)}</h3><p>${esc(r.text)}</p><ul>${x.ps.map(p => `<li><a href="${url(p)}">${esc(p.name)}</a><span>${eurS(quote(p, p.variants[0]).final)}</span></li>`).join('')}</ul><div class="ft"><span>${eur(x.sum)} one by one<b>${eur(x.total)} together</b></span>${x.inStock ? `<button type="button" class="btn btn-line" data-routine="${esc(r.id)}">Add all ${x.ps.length === 3 ? 'three' : x.ps.length}</button>` : '<span class="sh-fine">One of these is out at the moment.</span>'}</div></li>`).join('');
  }
  function shopLd(){ ld([{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Hair products from the salon shelf', url: 'https://DOMAIN/shop', isPartOf: { '@id': 'https://DOMAIN/#site' }, mainEntity: { '@type': 'ItemList', itemListElement: products('live').map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: 'https://DOMAIN/shop/' + p.slug, name: withBrand(p) })) } }, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: 'https://DOMAIN/' }, { '@type': 'ListItem', position: 2, name: 'Shop', item: 'https://DOMAIN/shop' }] }]); }
  function ld(list){ $$('script[data-shop-ld]').forEach(n => n.remove()); list.forEach(o => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.dataset.shopLd = '1'; s.textContent = JSON.stringify(o); document.head.appendChild(s); }); }

  /* ---------- product.html ---------- */
  const PG = { vid: '', q: 1, w: 0, k: 1 };
  const lum = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return .7; const n = parseInt(m[1], 16), f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
  function meta(p){ const s = seoOf(p); document.title = s.title + ' (Demo)'; const set = (q, a, v) => { const n = $(q); if (n) n.setAttribute(a, v); }; set('meta[name="description"]', 'content', s.desc); set('meta[property="og:title"]', 'content', s.title); set('meta[property="og:description"]', 'content', s.desc); set('meta[name="twitter:title"]', 'content', s.title); set('meta[name="twitter:description"]', 'content', s.desc); if (p.images[0] && p.images[0].src){ set('meta[property="og:image"]', 'content', p.images[0].src); set('meta[name="twitter:image"]', 'content', p.images[0].src); } set('link[rel="canonical"]', 'href', 'https://DOMAIN/shop/' + p.slug); ld(jsonld(p)); }
  const btn = p => (PG.p && PG.p.id === p.id ? PG.p.btn : p.btn) || 'Add to bag';
  function buyRow(p, v){
    if (isDig(p) && stockOf(v)) return `<div class="sh-buy"><button type="button" class="btn btn-ink" id="shAdd" data-add="${v.id}">${esc(btn(p))}, ${eur(quote(p, v).final)}</button></div>`;
    const n = stockOf(v), q = quote(p, v); PG.q = Math.max(1, Math.min(PG.q, n || 1));
    if (!n) return `<form class="sh-wait" id="shWait" novalidate><label for="shWaitE">Out at the moment. Leave your email and we’ll tell you when it’s back.</label><div><input id="shWaitE" type="email" autocomplete="email" required placeholder="you@example.ie"><button class="btn btn-ink" type="submit">Tell me</button></div><span class="err" role="alert"></span></form>`;
    return `<div class="sh-buy"><div class="sh-qty" role="group" aria-label="How many"><button type="button" data-pq="-1" ${PG.q < 2 ? 'disabled' : ''} aria-label="One less">&minus;</button><output>${PG.q}</output><button type="button" data-pq="1" ${PG.q >= n ? 'disabled' : ''} aria-label="One more">+</button></div><button type="button" class="btn btn-ink" id="shAdd" data-add="${v.id}" data-page-q>${esc(btn(p))}, ${eur(q.final * PG.q)}</button></div>`;
  }
  const isLive = new URLSearchParams(location.search).has('live');
  const li = a => a.map(x => `<li>${esc(x)}</li>`).join(''), dl = a => a.map(x => `<div><dt>${esc(x.t)}</dt><dd>${esc(x.p)}</dd></div>`).join('');
  function sumBlock(p, v){
    const w = PG.w || p.perWeek || 3, l = lasts(p, v, w, PG.k); if (!l) return ''; const u = useWord(p);
    return `<output class="nums" for="shW"><div><b>${eur(l.perUse)}</b><span>a ${u}</span></div><div><b>${plural(l.weeks, 'week')}</b><span>before you need another</span></div>${w > 1 ? `<div><b>${eur(l.perWeek)}</b><span>a week</span></div>` : ''}</output>`;
  }
  // Live preview for the owner's editor: products.html posts the unsaved product to this page inside its frame. Same origin only.
  let LIVE = null;
  if (isLive && window.parent !== window) document.documentElement.classList.add('sx-inframe');
  if (page === 'product' && isLive && window.parent !== window) window.addEventListener('message', e => { if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.type !== 'shop-live') return; LIVE = e.data.p; if (!LIVE.variants.length || !(LIVE.variants[0].price > 0)) LIVE.variants[0].price = 0; const y = scrollY; renderProduct(); scrollTo(0, y); if (e.data.to){ const t = $(e.data.to); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  function lookInside(p){ const d = p.dig || {}, D = DG(), ps = (d.sample || []).slice(p.images[1] || (d.sample || []).length < 2 || !((p.c || {}).problem || {}).t ? 0 : 1), bs = D.contents(p); return `${bs.length || d.course ? `<section class="sh-inside"><h2>What’s in it</h2><ul class="sh-grid">${bs.map(x => `<li class="sh-card"><a class="ph" href="${url(x)}" style="background:${esc(x.tint)}">${pic(x)}</a><div class="tx"><h3><a href="${url(x)}">${esc(x.name)}</a></h3><p>${esc((x.c || {}).promise || x.desc || '')}</p></div></li>`).join('')}${d.course ? `<li class="sh-card course"><div class="tx"><h3>${esc(d.course.title)}</h3><p>A course from the academy. It opens on its own page once you’ve paid.</p></div></li>` : ''}</ul></section>` : ''}${ps.length ? `<section class="sh-pages"><h2>${p.dtype === 'video' ? 'Stills from it' : 'Look inside'}</h2><ul tabindex="0" aria-label="Sample pages">${ps.map(i => `<li>${pic(p, i)}</li>`).join('')}</ul></section>` : ''}`; }
  function renderProduct(){
    if (isLive && window.parent !== window && !LIVE) return; // the editor sends the product in a moment
    const root = $('#shProduct'); let p = LIVE || product(new URLSearchParams(location.search).get('id') || ''); const desk = LIVE || sessionStorage.getItem('sb-dash') === '1';
    if (!p || p.status === 'deleted' || (p.status !== 'live' && !desk)){ document.title = 'Not on the shelf | Salon Botanica (Demo)'; root.innerHTML = `<section class="sh-gone"><h1>That one isn’t on the shelf</h1><p>It may have sold out for good, or the link is old.</p><a class="btn btn-ink" href="shop.html">See what is</a></section>`; $('#shBar').hidden = true; return; }
    p = X().forVisitor(p, !!LIVE); PG.p = p; const firstM = p.first && X().med(p, p.first), firstI = p.first && p.images.find(i => i.id === p.first);
    const v = p.variants.find(x => x.id === PG.vid) || p.variants.find(x => stockOf(x)) || p.variants[0]; PG.vid = v.id; const q = quote(p, v), c = p.c || {}, st = S.settings, l = lasts(p, v), u = useWord(p), im = p.images, hero = firstI ? firstI : p.hero ? { id: 'h', src: 'assets/media/shop/' + p.hero + '.webp', alt: (im[0] || {}).alt } : im[0], second = im[1] || (isDig(p) && (p.dig.sample || [])[0]) || null, retTxt = !isDig(p) ? st.returns : shelfParts(p).length ? 'The download is yours as soon as you’ve paid, so that part can’t be sent back once it starts. The products can: unopened, within ' + st.returnDays + ' days.' : st.digReturns;
    meta(p); document.body.style.setProperty('--tint', p.tint || '#d9d4c6'); document.body.classList.toggle('sh-darktint', lum(p.tint || '#d9d4c6') < .22);
    const pairs = (p.pairs || []).map(product).filter(x => x && x.status === 'live').slice(0, 3), routine = (S.routines || []).filter(r => r.on && r.items.includes(p.id)).map(r => [r, routinePrice(r)]).find(x => x[1] && x[1].inStock), alt = c.alt && (product(c.alt[0]) || null), D = window._shopServices || [], sv = (p.services || []).map(id => D.find(s => s.id === id)).filter(s => s && s.price != null).slice(0, 2);
    const who = c.who && c.who.name && c.who.text ? c.who : null;
    root.innerHTML = `${p.status !== 'live' && !LIVE ? `<p class="sh-prev" role="note">Preview. This product isn’t in the shop yet. <a href="products.html#edit=${esc(p.id)}">Back to editing</a></p>` : ''}
    <section class="sh-hero"><div class="ph">${firstM ? X().loop(firstM) : pic(p, hero, { eager: true })}</div><div class="tx"><nav aria-label="Breadcrumb"><a href="shop.html">Shop</a>${isDig(p) ? `<span>${esc(DG().typeOf(p).name)}</span>` : p.brand ? `<span>${esc(p.brand)}</span>` : ''}</nav><h1>${esc(p.h1 || p.name)}</h1>${c.promise ? `<p class="pr">${esc(c.promise)}</p>` : ''}${c.lede ? `<p class="ld">${esc(c.lede)}</p>` : ''}
      <div class="pay"><p class="sh-price" id="shPrice">${priceHtml(q)} <span>${esc(sizeOf(p, v))}</span></p>${isDig(p) && (p.dig || {}).tag ? `<p class="sh-tag">${esc(p.dig.tag)}</p>` : ''}${q.saving && q.label ? `<p class="sh-fine">${esc(q.label)}</p>` : ''}${p.note ? `<p class="last">${esc(p.note)}</p>` : l ? `<p class="last">Lasts about ${plural(l.weeks, 'week')} at ${plural(l.w, u)} a week. That’s ${eur(l.perUse)} a ${u}.</p>` : ''}
      ${p.variants.length > 1 ? `<fieldset class="sizes"><legend>Size</legend>${p.variants.map(x => `<label><input type="radio" name="size" value="${x.id}" ${x.id === v.id ? 'checked' : ''}><span>${esc(x.size)}<small>${eurS(quote(p, x).final)}</small></span></label>`).join('')}</fieldset>` : ''}
      <p class="ret">${esc(retTxt)}</p><div id="shBuy">${buyRow(p, v)}</div><ul class="get">${isDig(p) ? `<li>Download it straight after you pay</li>${(p.dig || {}).updates !== false ? '<li>Updates are free, on the same link</li>' : ''}${shelfParts(p).length ? '<li>The products in it are collected or posted as usual</li>' : ''}` : ''}${isDig(p) ? '' : st.collect ? `<li>${esc(collectLine())}, free</li>` : ''}${st.post && !isDig(p) ? `<li>Or posted for ${eur(st.postFee)}, ${esc(st.postEta)}${st.postFree ? `. Free from ${eurS(st.postFree)}` : ''}</li>` : ''}</ul></div></div></section>
    ${X().body(p, { live: !!LIVE, pic, dl, li, second, lookInside, alt: (c.no || []).length && alt && alt.status === 'live' ? `<p>${esc(c.alt[1])} The <a href="${url(alt)}">${esc(alt.name.toLowerCase())}</a> is ${eurS(quote(alt, alt.variants[0]).final)} and would do.</p>` : '',
      cost: `${l ? `<section class="sh-value" data-sec="cost"><div><h2>What it costs you each ${u}</h2><div class="ctl"><label for="shW">You ${u === 'wash' ? 'wash your hair' : 'use it'} <b id="shWn">${plural(l.w, 'time')}</b> a week</label><input id="shW" type="range" min="1" max="7" step="1" value="${l.w}"><fieldset><legend>Your hair is</legend>${[['0.7', 'short or fine'], ['1', 'shoulder length'], ['1.6', 'long or thick']].map(x => `<label><input type="radio" name="hk" value="${x[0]}" ${+x[0] === PG.k ? 'checked' : ''}><span>${x[1]}</span></label>`).join('')}</fieldset></div></div><div id="shSum">${sumBlock(p, v)}</div>${c.honest ? `<div class="honest"><h3>The honest bit</h3><p>${esc(c.honest)}</p>${sv.length ? `<p class="sv">In the salon: ${sv.map(s => `<a href="book.html?service=${encodeURIComponent(s.id)}">${esc(s.name)}, ${eur(s.price)}</a>`).join(' or ')}</p>` : ''}</div>` : ''}</section>` : c.honest ? `<section class="sh-does" data-sec="cost"><h2>The honest bit</h2><p>${esc(c.honest)}</p></section>` : ''}`,
      pair: `${routine ? `<section class="sh-rout" data-sec="pair"><div class="ph"><img src="${esc(routine[0].img)}" alt="${esc(routine[0].alt || routine[0].name)}" width="1500" height="1125" loading="lazy" decoding="async"></div><div class="tx"><h2>${esc((c.titles || {}).pair || 'What we’d put with it')}</h2><p>${esc(routine[0].text)}</p><ul>${routine[1].ps.map(x => `<li>${x.id === p.id ? `<span>${esc(x.name)}</span>` : `<a href="${url(x)}">${esc(x.name)}</a>`}<span>${eurS(quote(x, x.variants[0]).final)}</span></li>`).join('')}<li class="t"><span>One by one</span><span>${eur(routine[1].sum)}</span></li><li class="t b"><span>Together</span><span>${eur(routine[1].total)}</span></li></ul><button type="button" class="btn btn-ink" data-routine="${esc(routine[0].id)}">Add all three</button><p class="sh-fine">Only want the one? Buy the one.</p></div></section>` : pairs.length ? `<section class="sh-pairs" data-sec="pair"><h2>${esc((c.titles || {}).pair || 'What we’d put with it')}</h2><ul class="sh-grid">${pairs.map(p => card(p)).join('')}</ul></section>` : ''}`,
      get: `${isDig(p) ? `<section class="sh-get" id="shGet" data-sec="get"><h2>Getting it, and if it goes wrong</h2><dl><div><dt>Paying</dt><dd>By card, on the payment company’s own page. We never see the number.</dd></div><div><dt>Getting it</dt><dd>The download is on the next page as soon as you’ve paid, and the same link comes by email.${(p.dig || {}).max ? ` Each file can be downloaded ${p.dig.max} times.` : ''}${(p.dig || {}).days ? ` The link works for ${p.dig.days} days.` : ''}</dd></div>${(p.dig || {}).licence ? `<div><dt>What you can do with it</dt><dd>${esc(p.dig.licence)}</dd></div>` : ''}<div><dt>If it goes wrong</dt><dd>${esc(shelfParts(p).length ? retTxt + ' If a file won’t open or isn’t what we said, we fix it or refund you.' : st.digReturns)}</dd></div></dl></section>` : `<section class="sh-get" id="shGet" data-sec="get"><h2>Getting it, and sending it back</h2><dl><div><dt>Paying</dt><dd>By card, on the payment company’s own page. We never see the number.${st.payLater && st.collect ? ' Or pay at the desk when you collect.' : ''}</dd></div>${st.collect ? `<div><dt>Collect it</dt><dd>${esc(collectLine().replace('Collect it ', '').replace(/^./, x => x.toUpperCase()))}, from the salon on North Street, Swords. Free. Give your name at the desk.</dd></div>` : ''}${st.post ? `<div><dt>Have it posted</dt><dd>${eur(st.postFee)} anywhere in ${esc(st.postArea)}, ${esc(st.postEta)}.${st.postFree ? ` Free when you spend ${eurS(st.postFree)}.` : ''}</dd></div>` : ''}<div><dt>Send it back</dt><dd>${esc(st.returns)} If it arrives broken or it’s the wrong one, that’s on us.</dd></div></dl></section>`}` })}`;
    hydrate(root); X().after(p, root); const bar = $('#shBar'); bar.innerHTML = `<div><span class="nm">${esc(p.name)}</span><span class="sh-price">${priceHtml(q)} <span>${esc(isDig(p) ? DG().typeOf(p).one : v.size)}</span></span></div>${stockOf(v) ? `<button type="button" class="btn btn-ink" data-add="${v.id}" data-page-q>${esc(btn(p))}</button>` : '<span class="sh-fine">Out at the moment</span>'}`; watchBar();
  }
  let bio = null; // the root margin makes everything below the top edge count as in view, so the bar shows only once the button has gone past
  function watchBar(){ const b = $('#shBuy'), bar = $('#shBar'); if (bio) bio.disconnect(); if (!b) return; bio = new IntersectionObserver(es => es.forEach(e => { const on = !e.isIntersecting; bar.classList.toggle('on', on); bar.inert = !on; }), { rootMargin: '0px 0px 99999px 0px' }); bio.observe(b); }

  function wire(){
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-bag],[data-close],[data-add],[data-quick],[data-q],[data-checkout],[data-back],[data-f],[data-clear],[data-routine],[data-pq]'); if (!t) return;
      if (t.hasAttribute('data-bag')) return drawBag();
      if (t.hasAttribute('data-close')) return close();
      if (t.dataset.quick) return quick(product(t.dataset.quick));
      if (t.dataset.add){ const n = bag.add(t.dataset.add, t.hasAttribute('data-page-q') ? PG.q : 1), nm = variant(t.dataset.add).p.name; say(n ? nm + ' is in your bag' : 'That’s all we have of the ' + nm); return drawBag(); }
      if (t.dataset.routine){ const r = S.routines.find(x => x.id === t.dataset.routine), h = bag.get(); r.items.forEach(i => { const v = product(i).variants[0]; if (!h.some(l => l.v === v.id)) bag.add(v.id, 1); }); return drawBag(); }
      if (t.dataset.q){ const v = t.dataset.q; bag.qty(v, +t.dataset.n); drawBag(); const b = $(`[data-q="${v}"]`); (b || $('.sh-panel')).focus(); return; }
      if (t.hasAttribute('data-checkout')) return drawCheckout();
      if (t.hasAttribute('data-back')){ keep(); return drawBag(); }
      if (t.dataset.f){ F[t.dataset.f] = F[t.dataset.f] === t.dataset.v ? '' : t.dataset.v; $$('[data-f]').forEach(b => b.setAttribute('aria-pressed', String(F[b.dataset.f] === b.dataset.v))); return renderGrid(); }
      if (t.hasAttribute('data-clear')){ F.concern = F.hair = F.brand = F.kind = ''; renderFilters(); renderGrid(); $('#shFilters button').focus(); return; }
      if (t.dataset.pq){ PG.q += +t.dataset.pq; const f = variant(PG.vid); $('#shBuy').innerHTML = buyRow(f.p, f.v); const b = $(`[data-pq="${t.dataset.pq}"]`); if (b) (b.disabled ? $('#shAdd') : b).focus(); }
    });
    document.addEventListener('change', e => { const t = e.target;
      if (t.dataset.fs){ F[t.dataset.fs] = t.value; renderGrid(); }
      if (t.name === 'method'){ keep(); CO.method = t.value; drawCheckout(); $(`[name=method][value=${t.value}]`).focus(); } if (t.name === 'later'){ keep(); CO.later = t.value === '1'; drawCheckout(); $(`[name=later][value="${t.value}"]`).focus(); }
      if (t.name === 'size'){ PG.vid = t.value; PG.q = 1; renderProduct(); $(`[name=size][value="${t.value}"]`).focus(); }
      if (t.name === 'hk'){ PG.k = +t.value; const f = variant(PG.vid); $('#shSum').innerHTML = sumBlock(f.p, f.v); } });
    document.addEventListener('input', e => { if (e.target.id === 'shW'){ PG.w = +e.target.value; $('#shWn').textContent = plural(PG.w, 'time'); const f = variant(PG.vid); $('#shSum').innerHTML = sumBlock(f.p, f.v); } });
    document.addEventListener('submit', e => {
      if (e.target.classList.contains('sh-co')){ e.preventDefault(); submit(e.target); }
      if (e.target.id === 'shWait'){ e.preventDefault(); const i = $('#shWaitE'), m = i.value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)){ i.setAttribute('aria-invalid', 'true'); $('.err', e.target).textContent = 'Check that email.'; i.focus(); return; } const p = variant(PG.vid).p; load(); if (!S.wait.some(w => w.p === p.id && w.email === m)) S.wait.push({ p: p.id, email: m, at: today() }); persist(); e.target.innerHTML = '<p>Grand. One email when it’s back, and nothing else.</p>'; } });
    window.addEventListener('storage', e => { if (e.key === K + 'bag') paintCount(); if (e.key === K + 'v1'){ load(); draw(); } if (e.key === K + 'reviews' && page === 'product' && PG.p) X().redrawRev(PG.p); });
  }
  function draw(){ paintCount(); if (page === 'shop'){ renderFilters(); renderGrid(); renderRoutines(); shopLd(); } if (page === 'product') renderProduct(); }

  /* ---------------- boot ---------------- */
  // finance.html: when online orders are waiting and finance has only just made its data, add them and refresh once.
  function onFinance(){
    if (sync()) return; let n = 0; const t = setInterval(() => { if (++n > 240) return clearInterval(t); if (!finOn()) return; clearInterval(t); const need = orders().some(o => o.paid && !o.invId) || read(K + 'pend', []).length || !fget('prod', []).some(x => x.shop); if (need && sync()) location.reload(); }, 250); }
  if (page === 'finance') window.addEventListener('storage', e => { if (e.key === FK + 'inv' && location.hash !== '#pos' && !$('dialog[open]')) location.reload(); });
  const ready = (async () => {
    if (!S && !(api() && api().mode === 'supabase')) return false;
    if (page === 'finance'){ onFinance(); return true; }
    if (api() && api().mode === 'supabase') await loadLive(); else sync();
    try { salon = await api().settings(); } catch (e) {}
    if (['shop', 'product'].includes(page)){
      wire(); paintCount(); if (document.readyState !== 'complete' && !BP()) await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
      if (BP()) await BP().ready; window._shopServices = (await api().list('services')).filter(s => s.cat !== 'shop'); draw(); document.addEventListener('botanica:pricing', draw);
      if (/#checkout/.test(location.hash) && bag.count()) drawCheckout(); if (/#bag/.test(location.hash)) drawBag();
    }
    return true;
  })();
  window.BotanicaShop = { ready, TYPES, DEF, store: () => S, reload: load, persist, products, product, variant, save, canPublish, sync, finOn, finId, stockOf, adjust, quote, isDig, shelfParts, discountsFor, pid, noteHistory, lasts, useWord, bag, totals, routinePrice, orders, order, putOrder, step, placeOrder, markPaid, cancel, seoDraft, seoOf, altDraft, textDraft, jsonld, slugify, slugFor, withBrand, imgPut, imgGet, imgDel, imgUrl, pic, hydrate, drawn, url, nextOpen, esc, eur, eurS, uid, r2, today,
    reset(){ Object.keys(localStorage).filter(k => k.startsWith(K)).forEach(k => localStorage.removeItem(k)); if (finOn()) fset('prod', fget('prod', []).filter(x => !x.shop || !/^sh-/.test(x.id)).map(x => { const y = Object.assign({}, x); delete y.shop; return y; })); return idb('readwrite', s => s.clear()).catch(() => {}).then(load); } };
})();
