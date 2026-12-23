/* Salon Botanica: website overrides for the public pages (demo).
   Best place: in <head>, WITHOUT defer, so edits are in the page before it is first painted (no layout shift):
     <script src="assets/cms.js"></script>
   Reads what the owner published in editor.html and puts it on the page. Two extra modes: ?cms=preview (the draft, for the owner)
   and ?cms=edit (inside the editor's frame: click to select).
   Data (localStorage in the demo): botanica.cms.live / .draft / .versions / .media. LIVE: supabase/cms.sql, public reads the live row only.
   A document is { site:{...}, pages:{ home:{ seo, order, els:{ key:{text, tn, href, src, alt, hide, was} } } }, shared:{ els } }.
   Keys: "@<data-cms value>" where the page has data-cms, otherwise a selector path from the nearest id or labelled section.
   Safety: nothing is ever parsed as HTML. Text becomes text nodes; *word* is italic, **word** is bold, a new line is a line break.
   Links, images and colours must match a short allow-list. The same checks run again here, not only in the editor. */
(function(){
  'use strict';
  if (window.BotanicaCMS) return;
  const LS = { live: 'botanica.cms.live', draft: 'botanica.cms.draft', versions: 'botanica.cms.versions', media: 'botanica.cms.media' };
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const isDesk = () => !!(document.body && document.body.classList.contains('dash'));
  const mq = (/[?&]cms=(edit|preview)\b/.exec(location.search) || [])[1] || '';
  const EMPTY = () => ({ site: {}, pages: {}, shared: { els: {} } });
  const BASE = { phone: '01 559 0783', tel: '+35315590783', email: 'salonbotanica.es@gmail.com', street: "Saint Fintan's, Unit 6", road: 'North Street', town: 'Swords', county: 'Co. Dublin', eircode: 'K67 FP63',
    instagram: 'https://www.instagram.com/salonbotanica.ie/', instagram2: 'https://www.instagram.com/salonbotanicaacademy/', colors: { brass: '#B8893A', ink: '#16201A', leaf: '#2F4A3A', bone: '#F1EEE6' } };

  /* ---------------- allow-lists ---------------- */
  const safeText = v => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E]/g, '').slice(0, 4000);
  function safeHref(v){ v = String(v || '').trim(); if (!v || /[\s<>"'\\]/.test(v)) return ''; if (/^(https?:\/\/[^/]|mailto:[^@]+@|tel:\+?[\d]+$)/i.test(v)) return v; if (/^#[\w-]*$/.test(v)) return v; if (/^[\w-]+\.html([?#][\w\-=&%.#]*)?$/.test(v)) return v; return ''; }
  const safeSrc = v => { v = String(v || ''); if (/^media:[a-z0-9]+$/.test(v)){ v = (media || (media = read(LS.media, {})))[v.slice(6)] || ''; } return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^assets\/[\w\-/.]+\.(jpe?g|png|webp|avif)$/i.test(v) && !v.includes('..') || /^https:\/\/[^\s"'<>]+$/.test(v) ? v : ''; };
  const hex = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '';
  let media = null;

  /* ---------------- colour maths ---------------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const lum = h => { const a = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

  /* ---------------- rich text without HTML ---------------- */
  const INLINE = { EM: '*', I: '*', B: '**', STRONG: '**' };
  function toMark(node){ let o = ''; node.childNodes.forEach(n => { if (n.nodeType === 3) o += n.data.replace(/\s+/g, ' '); else if (n.nodeType === 1){ if (n.tagName === 'BR') o += '\n'; else if (INLINE[n.tagName]) o += INLINE[n.tagName] + toMark(n).trim() + INLINE[n.tagName]; else o += n.textContent; } }); return o; }
  function setMark(node, text){
    const f = document.createDocumentFragment();
    safeText(text).split('\n').forEach((line, i) => { if (i) f.append(document.createElement('br'));
      line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).forEach(p => { if (!p) return; const m = /^(\*\*?)([^*]+)\1$/.exec(p); if (!m){ f.append(p); return; } const e = document.createElement(m[1] === '*' ? 'em' : 'b'); e.textContent = m[2]; f.append(e); }); });
    node.textContent = ''; node.append(f);
  }
  const isLeaf = e => e.childNodes.length > 0 && !!e.textContent.trim() && [...e.childNodes].every(n => n.nodeType === 3 || n.nodeType === 8 || (n.nodeType === 1 && (n.tagName === 'BR' || (INLINE[n.tagName] && [...n.childNodes].every(x => x.nodeType === 3)))));
  const texts = e => [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim());
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

  /* ---------------- keys ---------------- */
  const DYN = { '#bk': ['The booking steps', 'dashboard.html#services', 'Services & prices'], '#teamGrid': ['The team list', 'dashboard.html#staff', 'Staff'], '#stylist': ['The stylist profile', 'dashboard.html#staff', 'Staff'], '#courseGrid': ['The course list', 'dashboard.html#courses', 'Courses'], '#course': ['The course page', 'dashboard.html#courses', 'Courses'],
    '#acct': ['The client account', 'members.html', 'Members & offers'], '#vcRoot': ['The voucher shop', 'dashboard.html#offers', 'Offers'], '#ppRoot': ['The payment page', 'payments.html', 'Payments'], '#tryon': ['The colour try-on', 'dashboard.html#services', 'Services & prices'], '[data-botanica-reviews]': ['Reviews', 'members.html', 'Members & offers'], '[data-demo]:not([data-demo="work"])': ['Sample content', 'demo-content.html', 'Demo content'], '.dc-grid': ['The gallery', 'demo-content.html', 'Demo content'], '#menu table': ['The price menu', 'dashboard.html#services', 'Services & prices'] };
  const page = () => (document.body && document.body.dataset.page) || (location.pathname.split('/').pop() || 'index').replace('.html', '').replace(/^(index)?$/, 'home');
  const isShared = e => !!e.closest('.pill-nav, footer.foot');
  const q = s => '"' + String(s).replace(/(["\\])/g, '\\$1') + '"';
  function rootSel(e){
    if (e === document.body) return 'body'; if (e.id && !/^\d/.test(e.id)) return '#' + CSS.escape(e.id);
    if (e.matches('section[aria-labelledby]')) return 'section[aria-labelledby=' + q(e.getAttribute('aria-labelledby')) + ']';
    if (e.matches('section[aria-label]')) return 'section[aria-label=' + q(e.getAttribute('aria-label')) + ']';
    if (e.matches('.pill-nav,footer.foot')) return e.matches('.pill-nav') ? '.pill-nav' : 'footer.foot';
    return '';
  }
  const PATHS = new WeakMap(); // paths as they were before any section was moved
  function pathOf(e){
    const seg = []; let n = e;
    while (n && n.nodeType === 1){
      if (PATHS.has(n)) return [PATHS.get(n)].concat(seg).join('>');
      const r = rootSel(n); if (r) return [r].concat(seg).join('>');
      const p = n.parentElement; if (!p) break;
      const same = [...p.children].filter(c => c.tagName === n.tagName && !c.hasAttribute('data-cms-own')); seg.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + (same.indexOf(n) + 1) + ')'); n = p;
    }
    return seg.join('>');
  }
  const navKey = e => { const a = e.closest('.pill-nav .links a, .pill-nav a.book, .flinks a'); return a ? '~' + (a.closest('.pill-nav') ? 'nav ' : 'foot ') + (a.dataset.cmsHref || a.getAttribute('href') || '').replace(/^index\.html(?=#)/, '') : ''; };
  const keyOf = e => e.dataset.cms ? '@' + e.dataset.cms : (isShared(e) && navKey(e)) || pathOf(e);
  function find(key){
    if (key[0] === '@') return [...document.querySelectorAll('[data-cms=' + q(key.slice(1)) + ']')];
    if (key[0] === '~'){ const m = /^~(nav|foot) (.*)$/.exec(key); return m ? [...document.querySelectorAll(m[1] === 'nav' ? '.pill-nav .links a, .pill-nav a.book' : '.flinks a')].filter(a => navKey(a) === key) : []; }
    try { // sections that were moved are looked up by the place they had before
      for (const e of homeOrder || []){ const k = PATHS.get(e); if (key === k) return [e]; if (key.startsWith(k + '>')){ const c = e.querySelector(':scope>' + key.slice(k.length + 1)); return c ? [c] : []; } }
      const e = document.querySelector(key); return e ? [e] : [];
    } catch (x) { return []; }
  }

  /* ---------------- applying one edit ---------------- */
  const orig = new Map();   // element -> what the page had before
  const stale = new Set();  // keys whose original text no longer matches the page
  function remember(e){ if (orig.has(e)) return orig.get(e); const o = { nodes: [...e.childNodes], mark: isLeaf(e) ? toMark(e) : null, tn: texts(e).map(n => n.data), tnodes: texts(e), attrs: {} }; ['href', 'src', 'srcset', 'alt'].forEach(a => { o.attrs[a] = e.getAttribute(a); }); orig.set(e, o); return o; }
  function applyEl(e, ov, key){
    const o = remember(e);
    if (ov.was != null && key[0] !== '@' && norm(o.mark != null ? o.mark : o.tn.join(' ')) !== norm(ov.was)){ stale.add(key); return; }
    if (ov.text != null && o.mark != null) setMark(e, ov.text);
    if (ov.tn) o.tnodes.forEach((n, i) => { if (ov.tn[i] != null){ const t = safeText(ov.tn[i]); n.data = (/^\s/.test(o.tn[i]) ? ' ' : '') + t + (/\s$/.test(o.tn[i]) ? ' ' : ''); } });
    if (ov.href != null){ const h = safeHref(ov.href); if (h && e.tagName === 'A'){ if (!e.dataset.cmsHref) e.dataset.cmsHref = o.attrs.href || ''; e.setAttribute('href', h); } }
    if (ov.src != null && e.tagName === 'IMG'){ const s = safeSrc(ov.src); if (s){ e.removeAttribute('srcset'); e.src = s; if (e.parentElement && e.parentElement.tagName === 'PICTURE') e.parentElement.querySelectorAll('source').forEach(x => x.setAttribute('media', 'not all')); } }
    if (ov.alt != null && e.tagName === 'IMG') e.alt = safeText(ov.alt);
    e.toggleAttribute('data-cms-hide', !!ov.hide);
  }
  function restore(){
    orig.forEach((o, e) => { if (o.mark != null){ e.textContent = ''; e.append(...o.nodes); o.nodes.forEach(n => { if (n.nodeType === 3 && o.tnodes.includes(n)) n.data = o.tn[o.tnodes.indexOf(n)]; }); } else o.tnodes.forEach((n, i) => { n.data = o.tn[i]; });
      Object.keys(o.attrs).forEach(a => { if (!['A', 'IMG'].includes(e.tagName)) return; if (o.attrs[a] == null) e.removeAttribute(a); else if (e.getAttribute(a) !== o.attrs[a]) e.setAttribute(a, o.attrs[a]); }); delete e.dataset.cmsHref; e.removeAttribute('data-cms-hide'); });
    orig.clear(); stale.clear();
    swaps.forEach((v, n) => { if (n.data !== undefined) n.data = v; else Object.keys(v).forEach(a => n.setAttribute(a, v[a])); }); swaps.clear();
    document.querySelectorAll('[data-cms-own]').forEach(n => n.remove());
    document.querySelectorAll('[data-cms-gone]').forEach(n => n.removeAttribute('data-cms-gone'));
  }

  /* ---------------- site-wide settings ---------------- */
  const swaps = new Map();  // text nodes / links changed by phone, email, address, social
  const own = (t, c) => { const e = document.createElement(t); e.setAttribute('data-cms-own', ''); if (c) e.className = c; return e; };
  const tel = v => { let d = String(v || '').replace(/[^\d+]/g, ''); if (/^00/.test(d)) d = '+' + d.slice(2); if (/^0/.test(d)) d = '+353' + d.slice(1); return d; };
  const addr = s => Object.assign({}, BASE, s.address || {});
  const short = a => [a.street, a.road.replace(/\bStreet\b/, 'St'), a.town, a.eircode].filter(Boolean).join(', ');
  const handle = u => { const m = /instagram\.com\/([\w.]+)/.exec(u); return m ? '@' + m[1] : ''; };
  let doc = EMPTY();
  const LOOK = 'window';   // the site's own look: 'window' (Marcellus, full-width menu) or 'classic' (Instrument Serif and Archivo, floating menu). editor.html > Whole site overrides it
  function vars(s){
    document.documentElement.dataset.look = ['window', 'classic'].includes(s.look) ? s.look : LOOK;
    const c = Object.assign({}, s.colors || {}), v = [];
    const b = hex(c.brass), i = hex(c.ink), l = hex(c.leaf), p = hex(c.bone);
    if (b) v.push('--brass:' + b, '--brass-hi:' + mix(b, '#FFFFFF', .2)); if (i) v.push('--ink:' + i, '--mid:' + mix(i, '#FFFFFF', .16)); if (l) v.push('--sage-deep:' + l); if (p) v.push('--bone:' + p, '--paper:' + mix(p, '#FFFFFF', .42));
    let st = document.getElementById('cms-vars'); if (!st){ st = document.createElement('style'); st.id = 'cms-vars'; (document.head || document.documentElement).appendChild(st); }
    const css = (v.length ? ':root{' + v.join(';') + '}' : '') + '[data-cms-hide],[data-cms-gone]{display:none!important}.cms-logo{display:block;height:26px;width:auto;max-width:150px;object-fit:contain}'
      + '.cms-bar{position:relative;z-index:49;display:flex;gap:4px 14px;align-items:center;justify-content:center;flex-wrap:wrap;background:var(--ink);color:var(--bone);font:500 14px/1.4 var(--tight,system-ui),sans-serif;padding:9px 48px;text-align:center;min-height:40px}.cms-bar a{color:inherit;text-underline-offset:3px}.cms-bar button{all:unset;box-sizing:border-box;position:absolute;right:2px;top:50%;transform:translateY(-50%);width:44px;height:40px;display:grid;place-items:center;cursor:pointer;font-size:20px;line-height:1}.cms-bar button:focus-visible{outline:2px solid var(--brass-hi);outline-offset:-4px}'
      + 'body.cms-has-bar .pill-nav{margin-top:var(--cms-bar,40px)}'
      + (mq === 'edit' ? '[data-cms-hide]{display:revert!important;opacity:.35!important;outline:2px dashed #9A3324;outline-offset:-2px}.mb-layer,.mb-cookie,.mb-ck-link,.tr-layer,.desk-loader{display:none!important}.cms-hot{outline:2px solid #B8893A!important;outline-offset:3px}.cms-sel{outline:3px solid #2F6BFF!important;outline-offset:3px}html.lenis{scroll-behavior:auto}body,body *{cursor:default!important}body *{pointer-events:auto!important}' : '')
      + (mq === 'preview' ? '.cms-draft{position:fixed;left:12px;bottom:12px;z-index:99;background:#16201A;color:#F1EEE6;font:500 13px/1.3 system-ui,sans-serif;padding:9px 13px;border-radius:6px}' : '');
    if (st.textContent !== css) st.textContent = css;
  }
  function swapText(root){ // phone, email and address wherever they are printed, also in parts that scripts add later
    const s = doc.site || {}, map = [];
    if (s.phone && s.phone !== BASE.phone) map.push([BASE.phone, safeText(s.phone)]);
    if (s.email && s.email !== BASE.email) map.push([BASE.email, safeText(s.email)]);
    const a = addr(s), hasA = !!s.address; if (hasA){ map.push([short(BASE), short(a)]); map.push([`${BASE.street}, ${BASE.road}, ${BASE.town}`, [a.street, a.road, a.town].filter(Boolean).join(', ')]); }
    const ig = [['instagram', BASE.instagram], ['instagram2', BASE.instagram2]].filter(x => s.social && s.social[x[0]] && s.social[x[0]] !== x[1]);
    ig.forEach(x => map.push([handle(x[1]), handle(s.social[x[0]]) || s.social[x[0]]]));
    if (!map.length && !hasA) return;
    if (root.nodeType === 1 || root.nodeType === 9){
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())){ if (!n.parentElement || /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentElement.tagName)) continue; let v = n.data; map.forEach(m => { if (m[0] && v.includes(m[0])) v = v.split(m[0]).join(m[1]); }); if (v !== n.data){ if (!swaps.has(n)) swaps.set(n, n.data); n.data = v; } }
      const set = (e, k, v) => { if (!v || e.getAttribute(k) === v) return; if (!swaps.has(e)) swaps.set(e, {}); const o = swaps.get(e); if (!(k in o)) o[k] = e.getAttribute(k); e.setAttribute(k, v); };
      const all = sel => (root.matches && root.matches(sel) ? [root] : []).concat([...root.querySelectorAll(sel)]);
      if (s.phone) all('a[href="tel:' + BASE.tel + '"]').forEach(e => set(e, 'href', safeHref('tel:' + tel(s.phone))));
      if (s.email) all('a[href^="mailto:' + BASE.email + '"]').forEach(e => set(e, 'href', safeHref(e.getAttribute('href').replace(BASE.email, s.email))));
      ig.forEach(x => all('a[href="' + x[1] + '"]').forEach(e => set(e, 'href', safeHref(s.social[x[0]]))));
      if (hasA){ const mq_ = 'Salon Botanica, ' + [a.street, a.road, a.town, a.eircode].filter(Boolean).join(', ');
        all('address').forEach(e => { const o = remember(e); if (e._cmsA === mq_) return; e._cmsA = mq_; if (o.mark != null) setMark(e, ['Salon Botanica', a.street, [a.road, a.town].filter(Boolean).join(', '), [a.county, a.eircode].filter(Boolean).join(', ')].filter(Boolean).join('\n')); });
        all('a[href*="google.com/maps/search"]').forEach(e => set(e, 'href', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mq_).replace(/'/g, '%27')));
        all('iframe[src*="google.com/maps?q="]').forEach(e => set(e, 'src', 'https://www.google.com/maps?q=' + encodeURIComponent(mq_) + '&output=embed')); }
    }
  }
  const DAYN = { Monday: 'mon', Tuesday: 'tue', Wednesday: 'wed', Thursday: 'thu', Friday: 'fri', Saturday: 'sat', Sunday: 'sun' };
  const hh = t => t.replace(/^0/, '');
  function hours(h){ if (!h) return; document.querySelectorAll('.hours tr[data-day]').forEach(tr => { const td = tr.lastElementChild, k = DAYN[tr.dataset.day]; if (!td || !(k in h)) return; const v = h[k] ? hh(h[k][0]) + ' – ' + hh(h[k][1]) : 'Closed', n = [...td.childNodes].find(x => x.nodeType === 3); if (n && norm(n.data) !== v){ if (!swaps.has(n)) swaps.set(n, n.data); n.data = v; } }); }
  function bar(s){
    const b = s.bar || {}, t = new Date(), d = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'), txt = safeText(b.text).trim();
    let gone = false; try { gone = !mq && sessionStorage.getItem('botanica.cms.bar') === txt; } catch (e) {}
    const on = b.on && txt && !gone && !(b.from && d < b.from) && !(b.to && d > b.to);
    document.body.classList.toggle('cms-has-bar', !!on); let e = document.querySelector('.cms-bar'); if (!on){ if (e) e.remove(); return; } if (e) return;
    e = own('div', 'cms-bar'); e.setAttribute('role', 'region'); e.setAttribute('aria-label', 'Announcement'); const sp = document.createElement('span'); setMark(sp, txt); e.append(sp);
    const h = safeHref(b.href); if (h && b.link){ const a = document.createElement('a'); a.href = h; a.textContent = safeText(b.link); e.append(a); }
    const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', 'Close the announcement'); x.textContent = '×'; x.onclick = () => { try { sessionStorage.setItem('botanica.cms.bar', txt); } catch (z) {} e.remove(); document.body.classList.remove('cms-has-bar'); window.dispatchEvent(new Event('resize')); }; e.append(x);
    const skip = document.querySelector('body > .skip'); skip ? skip.after(e) : document.body.prepend(e);
    const fit = () => { if (e.isConnected) document.documentElement.style.setProperty('--cms-bar', Math.max(0, e.offsetHeight - scrollY) + 'px'); }; fit(); window.addEventListener('scroll', fit, { passive: true }); window.addEventListener('resize', fit);
  }
  function site(){
    const s = doc.site || {};
    const lg = s.logo && safeSrc(s.logo.src), mark = document.querySelector('.pill-nav .mark');
    if (lg && mark && !mark.querySelector('.cms-logo')){ [...mark.children].forEach(c => c.setAttribute('data-cms-gone', '')); const im = own('img', 'cms-logo'); im.src = lg; im.alt = safeText(s.logo.alt || 'Salon Botanica'); mark.prepend(im); }
    if (document.body) bar(s);
    const f = document.querySelector('footer.foot .flinks') || document.querySelector('footer.foot .cols');
    if (f && !f.querySelector('[data-cms-own]')){
      const add = (label, href) => { const h = safeHref(href); if (!h) return; const a = own('a'); a.href = h; a.textContent = label; a.target = '_blank'; a.rel = 'noopener'; if (!f.matches('.flinks')) a.style.marginRight = '14px'; f.append(a); };
      const so = s.social || {}; add('Facebook', so.facebook); add('TikTok', so.tiktok); add('Pinterest', so.pinterest); const w = tel(s.whatsapp).replace('+', ''); if (w.length > 7) add('WhatsApp', 'https://wa.me/' + w);
    }
    hours(s.hours); swapText(document.body);
  }
  function seo(){
    const o = ((doc.pages || {})[page()] || {}).seo || {}; if (o.title){ if (seo.t == null) seo.t = document.title; document.title = safeText(o.title); } else if (seo.t != null){ document.title = seo.t; }
    const m = document.querySelector('meta[name="description"]'); if (m){ if (seo.d == null) seo.d = m.content; m.content = o.desc ? safeText(o.desc) : seo.d; }
    const j = document.querySelector('script[type="application/ld+json"]'), s = doc.site || {};
    if (j && (s.phone || s.email || s.address || s.hours)){ try { const x = JSON.parse(seo.j || (seo.j = j.textContent)); if (s.phone) x.telephone = tel(s.phone); if (s.email) x.email = safeText(s.email); if (s.address){ const a = addr(s); x.address = Object.assign({}, x.address, { streetAddress: [a.street, a.road].filter(Boolean).join(', '), addressLocality: a.town, addressRegion: a.county, postalCode: a.eircode }); }
      if (s.hours) x.openingHoursSpecification = Object.keys(DAYN).filter(d => s.hours[DAYN[d]]).map(d => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: d, opens: s.hours[DAYN[d]][0], closes: s.hours[DAYN[d]][1] })); j.textContent = JSON.stringify(x).replace(/</g, '\\u003c'); } catch (e) {} }
  }

  /* ---------------- sections ---------------- */
  const LABEL = { walk: 'Opening film', colour: 'Colour story film', ourstory: 'Our story', services: 'Service cards', pricesTrack: 'Price list', menu: 'Price list', visit: 'Find us and hours', reviews: 'Reviews', teamTitle: 'Team list' };
  function sections(){
    const sheet = document.querySelector('.sheet'), main = document.querySelector('main'); if (!main) return [];
    const list = [...main.children].flatMap(e => e === sheet ? [...e.children] : [e]).filter(e => /^(SECTION|DIV|HEADER)$/.test(e.tagName) && !e.matches('.foam-edge,[data-cms-own]'));
    return list.map(e => { const k = PATHS.get(e) || pathOf(e), id = e.id || e.getAttribute('aria-labelledby') || ''; const h = e.querySelector('h1,h2,h3'); return { el: e, key: k, label: LABEL[id] || e.getAttribute('aria-label') || (h && norm(h.textContent).slice(0, 48)) || 'Section', movable: !!sheet && e.parentElement === sheet, lock: id === 'walk' }; });
  }
  let homeOrder = null;
  function order(){
    const sheet = document.querySelector('.sheet'); if (!sheet) return;
    if (!homeOrder){ homeOrder = [...sheet.children]; homeOrder.forEach(e => { if (!PATHS.has(e)) PATHS.set(e, pathOf(e)); }); }
    const want = ((doc.pages || {})[page()] || {}).order, mov = homeOrder.filter(e => !e.matches('.foam-edge'));
    let seq = mov; if (want && want.length){ const by = new Map(mov.map(e => [PATHS.get(e), e])); seq = want.map(k => by.get(k)).filter(Boolean); mov.forEach((e, i) => { if (!seq.includes(e)) seq.splice(Math.min(i, seq.length), 0, e); }); }
    const now = [...sheet.children].filter(e => mov.includes(e)); if (now.every((e, i) => e === seq[i])) return;
    seq.forEach(e => sheet.appendChild(e)); setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
  }

  /* ---------------- run ---------------- */
  const closed = e => { if (document.readyState !== 'loading') return true; for (let n = e; n && n !== document.body; n = n.parentElement) if (n.nextSibling) return true; return false; };
  const done = new Set();
  function overrides(){ const p = (doc.pages || {})[page()] || {}; return Object.entries((doc.shared || {}).els || {}).concat(Object.entries(p.els || {})); }
  let list = null;
  function pass(){ if (!document.body || isDesk()) return; if (!list) list = overrides();
    list.forEach(([k, ov]) => { find(k).forEach(e => { if (done.has(e) && orig.has(e)) return; if (!closed(e)) return; done.add(e); applyEl(e, ov, k); }); });
    if (document.querySelector('.pill-nav .mark') && closed(document.querySelector('.pill-nav .mark'))) site(); }
  function full(){ if (isDesk()) return; vars(doc.site || {}); if (!homeOrder && document.querySelector('.sheet')){ homeOrder = [...document.querySelector('.sheet').children]; homeOrder.forEach(e => PATHS.set(e, pathOf(e))); } done.clear(); list = overrides(); pass(); site(); seo(); order(); }
  function apply(d){ // used by the editor: swap the whole document in place
    media = null;
    document.querySelectorAll('address').forEach(a => { a._cmsA = ''; }); restore(); doc = Object.assign(EMPTY(), d || {}); full(); }
  async function late(){ // facts that also live in the salon settings: opening hours are shared with the booking diary
    for (let i = 0; !window.SBAPI && i < 80; i++) await new Promise(r => setTimeout(r, 50)); const A = window.SBAPI; if (!A || isDesk()) return;
    if (A.mode === 'supabase' && !mq){ try { const { data } = await A.client.from('cms_live').select('doc,version').maybeSingle(); if (data && JSON.stringify(data.doc) !== JSON.stringify(doc)){ localStorage.setItem(LS.live, JSON.stringify(data.doc)); apply(data.doc); } } catch (e) {} }
    if (!mq) try { const s = await A.settings(); if (s && s.salonHours) hours(s.salonHours); } catch (e) {} }

  doc = Object.assign(EMPTY(), read(mq ? LS.draft : LS.live, null) || read(LS.live, null) || {});
  if (mq === 'edit' || mq === 'preview'){ window.doNotTrack = '1'; if (mq === 'edit') window.__botanicaOverlay = 'cms'; } // owner visits are not counted, no popups in the frame
  if (!isDesk()) vars(doc.site || {});
  if (document.readyState === 'loading'){
    const mo = new MutationObserver(() => pass()); mo.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { mo.disconnect(); full(); after(); }, { once: true });
  } else { full(); after(); }
  function after(){
    if (isDesk()) return; late();
    new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && !n.hasAttribute('data-cms-own')) swapText(n); })); list && list.forEach(([k, ov]) => { if (k[0] === '@' || k.startsWith('#')) find(k).forEach(e => { if (!orig.has(e)) applyEl(e, ov, k); }); }); }).observe(document.body, { childList: true, subtree: true });
    if (mq === 'preview'){ const b = own('div', 'cms-draft'); b.setAttribute('role', 'note'); b.textContent = 'Draft preview. Visitors do not see this yet.'; document.body.append(b); }
    if (!mq) window.addEventListener('storage', e => { if (e.key === LS.live) apply(read(LS.live, {})); });
    document.dispatchEvent(new CustomEvent('botanica:cms-ready'));
  }

  window.BotanicaCMS = { LS, BASE, DYN, mode: mq, apply, doc: () => doc, page, keyOf, pathOf, find, sections, isLeaf, toMark, texts, norm, isShared, stale: () => [...stale], original: e => orig.get(e) || null, remember, order: () => order(), safeText, safeHref, safeSrc, hex, contrast, mix, tel };
})();
