/* Botanica desk: website editor (editor.html). The preview is the real page in a frame with ?cms=edit; assets/cms.js does the rendering,
   this file only changes the draft document. Draft -> preview -> publish -> history. Roles: Content > edit for the draft,
   Content > approve to publish (roles.js: Owner, Manager and Marketing by default). Every publish, restore and reset goes to the audit log. */
(function(){
  'use strict';
  const C = window.BotanicaCMS, RL = window.BotanicaRoles, api = window.SBAPI, view = document.getElementById('view'); if (!C || !view || document.body.dataset.page !== 'editor') return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const clone = v => JSON.parse(JSON.stringify(v)), J = JSON.stringify;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, J(v)); return true; } catch (e) { return false; } };
  const blank = () => ({ site: {}, pages: {}, shared: { els: {} } });
  const may = a => !RL || RL.can('content', a), canEdit = () => may('edit'), canPub = () => may('approve');
  const log = (w, d) => { try { RL && RL.log(w, d); } catch (e) {} };
  const toast = m => { const t = $('#cmsToast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3400); };
  const PAGES = [['index.html', 'Home', 'home'], ['book.html', 'Book', 'book'], ['team.html', 'Team', 'team'], ['academy.html', 'Academy', 'academy'], ['vouchers.html', 'Gift vouchers', 'vouchers'], ['gallery.html', 'Gallery', 'gallery'], ['debs-weddings.html', 'Debs and weddings', 'debs-weddings'], ['faq.html', 'Questions', 'faq'], ['stylist.html?id=isolde', 'Stylist profile', 'stylist'], ['course.html?id=short', 'Course page', 'course'], ['tryon.html', 'Colour try-on', 'tryon'], ['account.html', 'Client account', 'account']];
  const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];

  if (!may('view')){ $('#viewTools').innerHTML = ''; view.innerHTML = RL.blockedCard('content'); log('Blocked page', 'Website editor'); return; }

  /* ---------------- state ---------------- */
  let live = Object.assign(blank(), read(C.LS.live, {})), doc = Object.assign(blank(), read(C.LS.draft, null) || clone(live)), versions = read(C.LS.versions, []);
  let settings = {}, undo = [], redo = [], last = { k: '', t: 0 }, sel = null, tab = 'page', device = innerWidth < 768 ? 'phone' : 'desktop', path = PAGES[0][0], F = null, W = null, open = '';
  const pg = () => W ? W.page() : (PAGES.find(p => p[0] === path) || PAGES[0])[2];
  (function gc(){ const m = read(C.LS.media, {}), used = J([live, doc, versions]); let n = 0; Object.keys(m).forEach(k => { if (!used.includes('media:' + k)){ delete m[k]; n++; } }); if (n) write(C.LS.media, m); })();

  let saveT = 0;
  function saveDraft(){ if (!write(C.LS.draft, doc)) toast('The browser storage is full. Use a smaller picture.'); clearTimeout(saveT); if (api && api.mode === 'supabase') saveT = setTimeout(() => api.client.rpc('cms_save_draft', { p_doc: doc }).then(r => r.error && toast('The draft was not saved: ' + r.error.message)), 900); }
  function change(key, fn){ // one undo step; typing in the same field is grouped
    if (!canEdit()){ toast('Your role can look but not edit.'); return; }
    const before = J(doc), now = Date.now(); fn(doc); tidy(doc); if (J(doc) === before) return;
    if (!(key && last.k === key && now - last.t < 1200)){ undo.push(before); if (undo.length > 80) undo.shift(); } last = { k: key || '', t: now }; redo = [];
    saveDraft(); paint(); bars();
  }
  function tidy(d){ Object.keys(d.pages).forEach(p => { const o = d.pages[p]; if (o.els){ Object.keys(o.els).forEach(k => { if (empty(o.els[k])) delete o.els[k]; }); if (!Object.keys(o.els).length) delete o.els; } if (o.seo && !o.seo.title && !o.seo.desc) delete o.seo; if (o.order && !o.order.length) delete o.order; if (!Object.keys(o).length) delete d.pages[p]; }); Object.keys(d.shared.els).forEach(k => { if (empty(d.shared.els[k])) delete d.shared.els[k]; }); }
  const empty = o => !Object.keys(o).some(k => k !== 'was' && o[k] !== undefined && o[k] !== false && !(k === 'tn' && !Object.keys(o.tn).length));
  function step(from, to){ if (!from.length) return; to.push(J(doc)); doc = JSON.parse(from.pop()); last = { k: '', t: 0 }; saveDraft(); paint(); bars(); panel(); }
  const paint = () => { if (W) { W.apply(clone(doc)); mark(); } };
  function diff(a, b, pre, out){ const ks = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]); ks.forEach(k => { if (k === 'was') return; const x = (a || {})[k], y = (b || {})[k]; if (J(x) === J(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x)) diff(x, y, pre.concat(k), out); else out.push(pre.concat(k)); }); return out; }
  const changes = () => diff(live, doc, [], []);
  const NAME = { phone: 'phone number', email: 'email', address: 'address', hours: 'opening hours', closures: 'closed days', social: 'social links', whatsapp: 'WhatsApp number', bar: 'announcement bar', logo: 'logo', colors: 'brand colours', look: 'typeface and menu', order: 'section order', seo: 'search title and description', text: 'text', tn: 'text', href: 'link', src: 'picture', alt: 'picture description', hide: 'shown or hidden' };
  function describe(){ const by = {}; changes().forEach(p => { const pageName = p[0] === 'pages' ? (PAGES.find(x => x[2] === p[1]) || [, p[1]])[1] : p[0] === 'shared' ? 'Menu and footer' : 'Whole site'; const n = p.map(x => NAME[x]).filter(Boolean)[0] || 'edits'; (by[pageName] = by[pageName] || {})[n] = (by[pageName][n] || 0) + 1; }); return Object.entries(by).map(([k, v]) => k + ': ' + Object.entries(v).map(([n, c]) => n + (c > 1 && ['text', 'picture', 'link'].includes(n) ? ' ×' + c : '')).join(', ')); }

  /* ---------------- layout ---------------- */
  view.innerHTML = `<div class="ce">
    <div class="ce-bar">
      <label class="ce-page"><span class="sr">Page to edit</span><select id="cePage">${PAGES.map(p => `<option value="${p[0]}">${esc(p[1])}</option>`).join('')}</select></label>
      <div class="ce-seg" role="group" aria-label="Preview size"><button type="button" data-dev="desktop">Desktop</button><button type="button" data-dev="phone">Phone</button></div>
      <div class="ce-seg" role="group" aria-label="History"><button type="button" data-act="undo">Undo</button><button type="button" data-act="redo">Redo</button></div>
      <span class="ce-state" id="ceState" role="status"></span>
    </div>
    <div class="ce-main"><div class="ce-stage" id="ceStage"><iframe id="ceFrame" title="Preview of the page. Click something to edit it."></iframe><p class="ce-wait" id="ceWait">Loading the page…</p></div>
      <section class="ce-panel" aria-label="Edit"><div class="ce-tabs" role="tablist"><button type="button" role="tab" data-tab="page">This page</button><button type="button" role="tab" data-tab="site">Whole site</button><button type="button" role="tab" data-tab="history">History</button></div><div class="ce-body" id="ceBody"></div></section></div></div>`;
  $('#viewTools').innerHTML = `<button class="dbtn" type="button" data-act="preview">Preview</button><button class="dbtn pri" type="button" data-act="publish">Publish</button>`;
  const frame = $('#ceFrame'), body = $('#ceBody');

  function fit(){ const s = $('#ceStage'), w = device === 'phone' ? 390 : 1280, k = Math.min(1, s.clientWidth / w), h = s.clientHeight; frame.style.width = w + 'px'; frame.style.height = Math.round(h / k) + 'px'; frame.style.transform = 'scale(' + k + ')'; frame.style.left = Math.max(0, (s.clientWidth - w * k) / 2) + 'px'; }
  function bars(){
    const n = changes().length; $('#ceState').textContent = !canEdit() ? 'View only' : n ? n + (n === 1 ? ' change' : ' changes') + ' not published' : 'Same as the live site';
    $('[data-act="undo"]').disabled = !undo.length; $('[data-act="redo"]').disabled = !redo.length;
    const p = $('[data-act="publish"]'); p.disabled = !n || !canPub(); p.title = canPub() ? '' : 'Publishing needs the owner or a manager';
    $$('[data-dev]').forEach(b => b.setAttribute('aria-pressed', b.dataset.dev === device)); $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  }
  function loadPage(p){ path = p; $('#cePage').value = p; sel = null; W = null; $('#ceWait').hidden = false; const a = p.split('?'); frame.src = a[0] + '?' + (a[1] ? a[1] + '&' : '') + 'cms=edit'; }
  frame.addEventListener('load', async () => {
    let d; try { d = frame.contentDocument; if (!d || !d.body || d.location.href === 'about:blank') return; } catch (e) { return; }
    const w = frame.contentWindow, inject = src => new Promise(r => { const s = d.createElement('script'); s.src = src; s.onload = s.onerror = r; d.head.appendChild(s); });
    if (!w.BotanicaCMS) await inject('assets/cms.js'); if (!w.BotanicaPricing) inject('assets/pricing.js');
    if (frame.contentWindow !== w || !w.BotanicaCMS) return;
    F = d; W = w.BotanicaCMS; W.apply(clone(doc)); $('#ceWait').hidden = true;
    ['click', 'submit', 'mousedown', 'dblclick'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); e.stopImmediatePropagation(); if (t === 'click') pick(e.clientX, e.clientY); }, true));
    let hot = null; d.addEventListener('mousemove', e => { const u = unit(e.clientX, e.clientY); if (u && u.el === hot) return; if (hot) hot.classList.remove('cms-hot'); hot = u ? u.el : null; if (hot) hot.classList.add('cms-hot'); }, { passive: true });
    d.addEventListener('keydown', keys, true); panel(); bars();
  });

  /* ---------------- what was clicked ---------------- */
  const seen = e => !e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  function textOf(e){ let n = e; while (n && n !== F.body && !W.isLeaf(n) && !W.texts(n).length) n = n.parentElement; if (!n || n === F.body) return null; while (n.parentElement && W.isLeaf(n.parentElement)) n = n.parentElement; return n; }
  function classify(e){
    if (e.closest('[data-cms-own]')) return { el: e, type: e.closest('.cms-bar') ? 'bar' : 'contact' };
    const pr = e.closest('[data-price-service]'); if (pr && !e.closest('#bk')) return { el: pr, type: 'price', id: pr.dataset.priceService };
    if (e.closest('.hours')) return { el: e.closest('.hours'), type: 'hours' };
    for (const s of Object.keys(W.DYN)) if (e.closest(s)) return { el: e.closest(s), type: 'dyn', info: W.DYN[s] };
    const c = e.closest('a[href^="tel:"],a[href^="mailto:"]:not(.btn),address,.cms-logo'); if (c) return { el: c, type: c.matches('.cms-logo') ? 'logo' : 'contact' };
    if (e.closest('.pill-nav .mark')) return { el: e.closest('.mark'), type: 'logo' };
    if (e.tagName === 'IMG') return { el: e, type: 'img' };
    if (/^(INPUT|SELECT|TEXTAREA|IFRAME)$/.test(e.tagName)) return null;
    const own = W.isLeaf(e) || W.texts(e).length || /^(EM|B|I|STRONG|BR|SVG|PATH)$/i.test(e.tagName) ? textOf(e) : null; return own ? { el: own, type: 'text' } : null;
  }
  function unit(x, y){ const l = F.elementsFromPoint(x, y); for (const e of l){ if (e === F.body || e === F.documentElement || !seen(e)) continue; const u = classify(e); if (u) return u; } const s = l.map(e => W.sections().find(z => z.el === e)).find(Boolean); return s ? { el: s.el, type: 'section', key: s.key } : null; }
  function pick(x, y){ const u = unit(x, y); if (u) choose(u); }
  function choose(u, scroll){
    if (u.type === 'hours' || u.type === 'contact' || u.type === 'logo' || u.type === 'bar'){ tab = 'site'; open = { hours: 'hours', contact: 'contact', logo: 'logo', bar: 'bar' }[u.type]; sel = null; mark(); panel(); bars(); const d = body.querySelector(`[data-g="${open}"]`); if (d){ d.scrollIntoView({ block: 'nearest' }); d.querySelector('summary').focus(); } return; }
    tab = 'page'; sel = Object.assign({ key: W.keyOf(u.el), shared: W.isShared(u.el) }, u); if (u.key) sel.key = u.key; if (scroll) u.el.scrollIntoView({ block: 'center' }); mark(); panel(); bars();
    if (innerWidth < 900) $('.ce-panel').scrollIntoView({ block: 'start' });
  }
  function mark(){ if (!F) return; $$('.cms-sel', F).forEach(e => e.classList.remove('cms-sel')); if (sel && sel.el) sel.el.classList.add('cms-sel'); }
  const bag = (d, mk) => { if (sel.shared) return d.shared.els; const p = d.pages[pg()] || (mk ? d.pages[pg()] = {} : {}); return p.els || (mk ? p.els = {} : {}); };
  const ov = () => bag(doc)[sel.key] || {};
  function setEl(patch, key){ change((key || '') + sel.key, d => { const b = bag(d, true), o = b[sel.key] = Object.assign({}, b[sel.key]); if (o.was == null && sel.key[0] !== '@'){ const r = W.original(sel.el) || W.remember(sel.el); o.was = W.norm(r.mark != null ? r.mark : r.tn.join(' ')); } Object.assign(o, patch); Object.keys(o).forEach(k => { if (o[k] === undefined) delete o[k]; }); }); const rb = $('[data-reset]', body); if (rb) rb.disabled = empty(ov()); }

  /* ---------------- panels ---------------- */
  const row = (id, label, html, hint) => `<div class="field"><label for="${id}">${label}</label>${html}${hint ? `<span class="hint">${hint}</span>` : ''}<span class="err" id="${id}-err" aria-live="polite"></span></div>`;
  const err = (id, m) => { const e = document.getElementById(id + '-err'), f = document.getElementById(id); if (e) e.textContent = m || ''; if (f) m ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid'); return !m; };
  const imgURL = s => s && /^media:/.test(s) ? (read(C.LS.media, {})[s.slice(6)] || '') : s || '';
  const linkRow = v => row('cfHref', 'Where it goes', `<input id="cfHref" list="ceLinks" value="${esc(v)}" autocomplete="off">`, 'A page of this site, a web address, tel: or mailto:') + `<datalist id="ceLinks">${PAGES.slice(0, 8).map(p => `<option value="${p[0]}">${esc(p[1])}</option>`).join('')}</datalist>`;
  function panel(){ if (tab === 'site') return sitePanel(); if (tab === 'history') return historyPanel(); if (!W){ body.innerHTML = '<p class="ce-note">Loading…</p>'; return; } sel ? itemPanel() : pagePanel(); if (!canEdit()) $$('input,textarea,select,button:not([data-back]):not([data-goto])', body).forEach(b => { b.disabled = true; }); }
  function fieldsOf(s){ const out = [], got = new Set(); const w = F.createTreeWalker(s.el, 1); let e; while ((e = w.nextNode())){ if (e.closest('[aria-hidden="true"],[data-cms-own],script,svg')) continue; if (out.length > 60) break; const u = classify(e); if (!u || got.has(u.el) || !s.el.contains(u.el)) continue; got.add(u.el); if (u.type === 'text' && !W.norm(u.el.textContent)) continue; out.push(u); } return out; }
  let expanded = '';
  function pagePanel(){
    const ss = W.sections(), P = doc.pages[pg()] || {}, seo = P.seo || {}, mov = ss.filter(s => s.movable); 
    body.innerHTML = `<p class="ce-note">Click anything in the preview, or open a section below.</p><ol class="ce-secs">${ss.map((s, i) => { const hid = ((P.els || {})[s.key] || {}).hide, m = mov.indexOf(s), ex = expanded === s.key; return `<li class="${hid ? 'off' : ''}"><div class="ce-sec"><button type="button" class="ce-name" data-exp="${i}" aria-expanded="${ex}">${esc(s.label)}${hid ? ' <small>hidden</small>' : ''}</button>${s.movable ? `<button type="button" class="ce-ic" data-mv="${i}" data-by="-1" aria-label="Move ${esc(s.label)} up" ${m < 1 ? 'disabled' : ''}>↑</button><button type="button" class="ce-ic" data-mv="${i}" data-by="1" aria-label="Move ${esc(s.label)} down" ${m === mov.length - 1 ? 'disabled' : ''}>↓</button>` : ''}${s.lock ? '' : `<button type="button" class="ce-txt" data-hide="${i}" aria-label="${hid ? 'Show' : 'Hide'} ${esc(s.label)}">${hid ? 'Show' : 'Hide'}</button>`}</div>${ex ? `<ul>${fieldsOf(s).map((u, k) => `<li><button type="button" data-item="${k}">${u.type === 'img' ? 'Picture: ' + esc(u.el.alt || (u.el.getAttribute('src') || '').split('/').pop().slice(0, 40)) : u.type === 'dyn' ? esc(u.info[0]) : u.type === 'hours' ? 'Opening hours' : esc(W.norm(u.el.textContent).slice(0, 70))}</button></li>`).join('') || '<li class="ce-note">Nothing to edit here.</li>'}</ul>` : ''}</li>`; }).join('')}</ol>
      <details class="ce-g" ${P.seo ? 'open' : ''}><summary>How the page looks in Google</summary>${['stylist', 'course'].includes(pg()) ? '<p class="ce-note">The title of this page is made from the name of the person or the course.</p>' : row('sTitle', 'Title', `<input id="sTitle" maxlength="90" value="${esc(seo.title || '')}" placeholder="${esc(F.title)}">`, 'About 60 characters fit') + row('sDesc', 'Description', `<textarea id="sDesc" maxlength="260" rows="3" placeholder="${esc((F.querySelector('meta[name=description]') || {}).content || '')}">${esc(seo.desc || '')}</textarea>`, 'About 155 characters fit')}</details>
      ${W.stale().length ? `<p class="ce-note warn">${W.stale().length} older edit${W.stale().length > 1 ? 's' : ''} no longer match${W.stale().length > 1 ? '' : 'es'} this page, because the page itself has changed. The page shows its own text there.</p>` : ''}`;
    body._ss = ss;
    const V = pg() === 'home' ? settings.heroVariants || [] : []; if (V.length){ const d = document.createElement('details'); d.className = 'ce-g'; d.open = openV; d.dataset.vars = ''; d.innerHTML = `<summary>Opening text</summary><p class="ce-note">Pick one and the preview changes. Nothing is live until you publish.</p><ul class="ce-vars">${V.map((v, i) => `<li><button type="button" data-var="${i}" aria-pressed="${isVar(v)}"><small>${esc(v.name || 'Earlier text')}</small><b>${esc(v.h1)}</b><span>${esc(v.line || '')}</span></button></li>`).join('')}</ul>`; d.addEventListener('toggle', () => { openV = d.open; }); body.insertBefore(d, body.firstChild); }
  }
  /* the opening text of the home page: each choice fills the same few places, a place the choice has no words for goes back to the original */
  let openV = true; const bare = t => W.norm(t).replace(/\*/g, '');   // slanted words do not make a different text
  const VSLOT = { h1: 'index.step-inside-botanica', line: 'index.colour-balayage-salon-in', proofTitle: 'index.proof-title', proofLine: 'index.proof-line', film: 'index.colour-that-grows-out', tryTitle: 'index.tryon-title', tryLede: 'index.tryon-lede' };
  const vEls = () => Object.keys(VSLOT).map(k => ({ k, el: F.querySelector(`[data-cms="${VSLOT[k]}"]`) })).filter(x => x.el).map(x => Object.assign(x, { key: W.keyOf(x.el), r: W.original(x.el) || W.remember(x.el) })).filter(x => x.r.mark != null);
  const isVar = v => vEls().every(x => { const o = ((doc.pages.home || {}).els || {})[x.key] || {}, now = bare(o.text != null ? o.text : x.r.mark); return v[x.k] ? now === bare(v[x.k]) : o.text == null || x.k === 'line'; });
  function useVar(v){ const L = vEls(); change('', d => { const p = d.pages.home = d.pages.home || {}, b = p.els = p.els || {}; L.forEach(x => { const o = Object.assign({}, b[x.key]), t = v[x.k], was = W.norm(x.r.mark); if (!t || bare(t) === bare(was)) delete o.text; else { o.text = t; o.was = was; } b[x.key] = o; }); }); const h = F.querySelector(`[data-cms="${VSLOT.h1}"]`); if (h) h.scrollIntoView({ block: 'center' }); }
  function itemPanel(){
    const e = sel.el, o = ov(), back = '<button type="button" class="ce-back" data-back>← All sections</button>', r = W.original(e) || W.remember(e), foot = `<div class="ce-acts"><label class="toggle"><input type="checkbox" id="cfShow" ${o.hide ? '' : 'checked'}> Show on the page</label><button type="button" class="dbtn sm" data-reset ${empty(o) ? 'disabled' : ''}>Put the original back</button></div>`;
    if (sel.type === 'dyn'){ body.innerHTML = back + `<h2>${esc(sel.info[0])}</h2><p>This part fills itself from your salon data, so it is changed there and updates here.</p><p><a class="dbtn" href="${esc(sel.info[1])}">Open ${esc(sel.info[2])}</a></p>`; return; }
    if (sel.type === 'price') return pricePanel(back);
    if (sel.type === 'section'){ const s = W.sections().find(x => x.key === sel.key) || {}; body.innerHTML = back + `<h2>${esc(s.label || 'Section')}</h2><p>Click a word or a picture inside it to change it.</p>` + (s.lock ? '' : foot); return; }
    if (sel.type === 'img'){
      const src = o.src != null ? imgURL(o.src) : r.attrs.src || '';
      body.innerHTML = back + `<h2>Picture</h2><img class="ce-thumb" src="${esc(src)}" alt="">${row('cfImg', 'Replace it', '<input id="cfImg" type="file" accept="image/jpeg,image/png,image/webp">', 'JPG, PNG or WebP. It is made smaller for you.')}${row('cfAlt', 'Describe the picture', `<textarea id="cfAlt" rows="2" maxlength="200">${esc(o.alt != null ? o.alt : r.attrs.alt || '')}</textarea>`, 'Read aloud to people who cannot see it. Leave empty if it is only decoration.')}` + foot; return; }
    const a = e.closest('a'), leaf = r.mark != null;
    body.innerHTML = back + `<h2>${a ? (a.matches('.btn,.book') ? 'Button' : 'Link') : /^H\d$/.test(e.tagName) ? 'Heading' : 'Text'}</h2>`
      + (leaf ? row('cfText', 'Words', `<textarea id="cfText" rows="${Math.min(9, 2 + Math.ceil(r.mark.length / 44))}">${esc(o.text != null ? o.text : r.mark.trim())}</textarea>`, '*word* is slanted, **word** is bold. A new line starts a new line.')
        : r.tn.map((t, i) => row('cfTn' + i, r.tn.length > 1 ? 'Words, part ' + (i + 1) : 'Words', `<textarea id="cfTn${i}" data-tn="${i}" rows="2">${esc(o.tn && o.tn[i] != null ? o.tn[i] : W.norm(t))}</textarea>`)).join(''))
      + (a === e ? linkRow(o.href != null ? o.href : r.attrs.href || '') : a ? '<p class="ce-note">This text sits inside a link. <button type="button" class="ce-txt" data-link>Change the link</button></p>' : '')
      + (sel.shared ? '<p class="ce-note">The menu and the footer change on every page that has the same words.</p>' : '') + foot;
  }
  function pricePanel(back){
    const P = window.BotanicaPricing, s = P && P.service(sel.id), ok = !RL || RL.can('settings', 'edit'); if (!s){ body.innerHTML = back + '<p>Price not found.</p>'; return; }
    const qt = P.quote(s.id);
    body.innerHTML = back + `<h2>${esc(s.name)}</h2>${row('cfPrice', 'Menu price €', `<input id="cfPrice" type="number" min="0" step="0.01" value="${s.price == null ? '' : s.price}" ${ok ? '' : 'disabled'}>`, ok ? 'Saved at once for the whole site, the booking page and the till. Bookings already made keep their price.' : 'Only the owner changes menu prices.')}
      ${qt.saving ? `<p class="ce-note">Now ${P.eur(qt.final)} with “${esc(qt.label)}”.</p>` : ''}<div class="ce-acts"><button type="button" class="dbtn pri" data-price ${ok ? '' : 'disabled'}>Save the price</button><a class="dbtn" href="discounts.html?new=${encodeURIComponent(s.id)}">Put it on offer</a></div>`; if (!ok) $('#cfPrice', body).disabled = true;
  }

  /* whole site */
  const S = () => doc.site, edited = k => doc.site[k] !== undefined && J(doc.site[k]) !== J(live.site[k]);
  const hoursNow = () => edited('hours') ? S().hours : settings.salonHours || S().hours || {}, closuresNow = () => edited('closures') ? S().closures : settings.closures || [], waNow = () => edited('whatsapp') ? S().whatsapp : settings.whatsapp || '';
  const COL = [['brass', 'Accent', 'Buttons and small details'], ['ink', 'Dark', 'Headings and dark buttons'], ['leaf', 'Leaf green', 'Links and prices'], ['bone', 'Page background', 'Behind the text']];
  const cols = () => Object.assign({}, C.BASE.colors, S().colors || {});
  function pairs(){ const c = cols(); return [['Headings on the page', c.ink, c.bone, 'ink'], ['Words on accent buttons', c.ink, c.brass, 'brass'], ['Words on dark buttons', c.bone, c.ink, 'ink'], ['Green words on the page', c.leaf, c.bone, 'leaf']].map(p => ({ n: p[0], r: C.contrast(p[1], p[2]), fix: p[3], fg: p[1], bg: p[2] })); }
  function nearest(which){ const c = cols(), test = v => { const d = Object.assign({}, c, { [which]: v }); return which === 'brass' ? C.contrast(d.ink, v) >= 4.5 : which === 'ink' ? C.contrast(v, d.bone) >= 4.5 && C.contrast(v, d.brass) >= 4.5 : C.contrast(v, d.bone) >= 4.5; }; const to = which === 'brass' ? '#FFFFFF' : '#000000'; for (let t = 0; t <= 1; t += .02){ const v = C.mix(c[which], to, t); if (test(v)) return v; } return C.BASE.colors[which]; }
  const checks = () => pairs().map(p => `<li class="${p.r >= 4.5 ? 'ok' : 'bad'}"><span class="ce-sw" style="background:${p.bg};color:${p.fg}">Aa</span><span>${p.n}<br><small>${p.r.toFixed(1)} to 1, ${p.r >= 4.5 ? 'easy to read' : 'too faint (needs 4.5)'}</small></span>${p.r >= 4.5 ? '' : `<button type="button" class="dbtn sm" data-fix="${p.fix}">Fix it</button>`}</li>`).join('');
  function sitePanel(){
    const s = S(), a = Object.assign({}, C.BASE, s.address || {}), so = Object.assign({ instagram: C.BASE.instagram, instagram2: C.BASE.instagram2 }, s.social || {}), b = s.bar || {}, h = hoursNow(), c = cols(), g = (id, t, html) => `<details class="ce-g" data-g="${id}" ${open === id ? 'open' : ''}><summary>${t}${{ hours: 1, closures: 1 }[id] && edited(id) ? ' <small>changed</small>' : ''}</summary>${html}</details>`;
    const inp = (k, l, v, x, hint) => row('st-' + k.replace('.', '-'), l, `<input id="st-${k.replace('.', '-')}" data-site="${k}" value="${esc(v || '')}" ${x || ''}>`, hint);
    body.innerHTML = g('bar', 'Announcement bar', `<label class="toggle"><input type="checkbox" data-bar="on" ${b.on ? 'checked' : ''}> Show it at the top of every page</label>${row('bText', 'Message', `<textarea id="bText" data-bar="text" rows="2" maxlength="140">${esc(b.text || '')}</textarea>`)}<div class="ce-two">${row('bLink', 'Link words', `<input id="bLink" data-bar="link" maxlength="40" value="${esc(b.link || '')}">`)}${row('bHref', 'Link goes to', `<input id="bHref" data-bar="href" list="ceLinks2" value="${esc(b.href || '')}">`)}</div><datalist id="ceLinks2">${PAGES.slice(0, 8).map(p => `<option value="${p[0]}">`).join('')}</datalist><div class="ce-two">${row('bFrom', 'From (optional)', `<input id="bFrom" type="date" data-bar="from" value="${esc(b.from || '')}">`)}${row('bTo', 'Until (optional)', `<input id="bTo" type="date" data-bar="to" value="${esc(b.to || '')}">`)}</div>`)
      + g('logo', 'Logo', `${s.logo ? `<img class="ce-thumb logo" src="${esc(imgURL(s.logo.src))}" alt="Your logo">` : '<p class="ce-note">The menu shows the leaf and the salon name.</p>'}${row('lgFile', 'Upload a logo', '<input id="lgFile" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml">', 'A wide logo with a clear background works best.')}${s.logo ? '<button type="button" class="dbtn sm" data-act="nologo">Use the leaf again</button>' : ''}`)
      + g('look', 'Typeface and menu', `<ul class="ce-vars">${[['window', 'Window lettering', 'Headings in Marcellus, like the shopfront sign. The menu runs across the top.'], ['classic', 'Earlier look', 'Instrument Serif in italics with wide capitals. The menu floats in a pill.']].map(x => `<li><button type="button" data-look="${x[0]}" aria-pressed="${(s.look || 'window') === x[0]}"><b>${x[1]}</b><span>${x[2]}</span></button></li>`).join('')}</ul>`)
      + g('colors', 'Brand colours', `<div class="ce-cols">${COL.map(x => `<label><input type="color" data-col="${x[0]}" value="${c[x[0]]}"><span><b>${x[1]}</b><small>${x[2]}</small></span></label>`).join('')}</div><ul class="ce-checks" id="ceChecks">${checks()}</ul>${s.colors ? '<button type="button" class="dbtn sm" data-act="nocolors">Use the original colours</button>' : ''}`)
      + g('contact', 'Phone, email and address', inp('phone', 'Phone', s.phone || C.BASE.phone, 'type="tel"') + inp('email', 'Email', s.email || C.BASE.email, 'type="email"') + inp('whatsapp', 'WhatsApp number', waNow(), 'type="tel"', 'Leave empty to hide WhatsApp on the site') + inp('address.street', 'Building', a.street) + inp('address.road', 'Street', a.road) + `<div class="ce-two">${inp('address.town', 'Town', a.town)}${inp('address.county', 'County', a.county)}</div>` + inp('address.eircode', 'Eircode', a.eircode))
      + g('hours', 'Opening hours', `<table class="ce-hours">${DAYS.map(([d, n]) => `<tr><td><label class="toggle"><input type="checkbox" data-hon="${d}" ${h[d] ? 'checked' : ''}> ${n}</label></td><td>${h[d] ? `<input type="time" step="900" data-h="${d}" data-i="0" value="${h[d][0]}" aria-label="${n} opens"> <input type="time" step="900" data-h="${d}" data-i="1" value="${h[d][1]}" aria-label="${n} closes">` : 'Closed'}</td></tr>`).join('')}</table><p class="ce-note">The booking diary uses these hours too, from the moment you publish.</p>`)
      + g('closures', 'Closed days', `<ul class="ce-list">${closuresNow().slice().sort((x, y) => x.date < y.date ? -1 : 1).map(x => `<li><span>${esc(new Date(x.date + 'T12:00').toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}${x.label ? ', ' + esc(x.label) : ''}</span><button type="button" class="ce-txt" data-uncl="${esc(x.date)}" aria-label="Open again on ${esc(x.date)}">Remove</button></li>`).join('') || '<li>None planned.</li>'}</ul><div class="ce-two">${row('clFrom', 'First day', '<input id="clFrom" type="date">')}${row('clTo', 'Last day', '<input id="clTo" type="date">')}</div>${row('clWhy', 'Reason', '<input id="clWhy" maxlength="40" placeholder="Holidays">')}<button type="button" class="dbtn sm" data-act="close">Add closed days</button><p class="ce-note">Once published, nobody can book online on these days.</p>`)
      + g('social', 'Social links', inp('social.instagram', 'Instagram, salon', so.instagram, 'type="url"') + inp('social.instagram2', 'Instagram, academy', so.instagram2, 'type="url"') + inp('social.facebook', 'Facebook', so.facebook, 'type="url"') + inp('social.tiktok', 'TikTok', so.tiktok, 'type="url"') + inp('social.pinterest', 'Pinterest', so.pinterest, 'type="url"'));
    if (!canEdit()) $$('input,textarea,select,button', body).forEach(x => { x.disabled = true; });
  }
  function historyPanel(){
    const f = t => new Date(t).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    body.innerHTML = `<p class="ce-note">Every publish is kept (the last 30). Restoring puts that version in your draft, so you can look before you publish.</p>${versions.length ? `<ol class="ce-vers">${versions.map((v, i) => `<li><b>${f(v.ts)}</b>${i ? '' : ' <small>live now</small>'}<span>${esc(v.by)}${v.note ? ': ' + esc(v.note) : ''}</span><small>${esc((v.what || []).join('; ') || 'No details')}</small>${i ? `<button type="button" class="dbtn sm" data-restore="${esc(v.id)}">Restore as draft</button>` : ''}</li>`).join('')}</ol>` : '<p>Nothing published yet.</p>'}
      <div class="ce-acts col">${versions.length ? '<button type="button" class="dbtn" data-act="rollback">Undo the last publish</button>' : ''}<button type="button" class="dbtn" data-act="discard">Drop the draft, back to the live site</button><button type="button" class="dbtn warn" data-act="original">Reset the draft to the original site</button></div>`;
    if (!canEdit()) $$('button', body).forEach(x => { x.disabled = true; }); else if (!canPub()){ const r = $('[data-act="rollback"]', body); if (r) r.disabled = true; }
  }

  /* ---------------- pictures ---------------- */
  async function shrink(file, maxW, cap){
    if (!file || !/^image\/(jpeg|png|webp|svg\+xml)$/.test(file.type)) throw new Error('Choose a JPG, PNG or WebP picture.'); if (file.size > 25e6) throw new Error('That file is over 25 MB. Choose a smaller one.');
    const url = URL.createObjectURL(file); try {
      const im = new Image(); await new Promise((r, x) => { im.onload = r; im.onerror = () => x(new Error('That picture could not be opened.')); im.src = url; });
      let w = Math.min(maxW, im.naturalWidth || maxW), qy = .84, out = '';
      for (let i = 0; i < 9; i++){ const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.max(1, Math.round(w * (im.naturalHeight || 1) / (im.naturalWidth || 1))); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); out = c.toDataURL('image/webp', qy); if (out.length < cap) break; w *= .84; qy = Math.max(.6, qy - .05); }
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  async function store(data){ if (api && api.mode === 'supabase'){ const b = await (await fetch(data)).blob(), n = 'cms/' + crypto.randomUUID() + '.webp', { error } = await api.client.storage.from('site').upload(n, b, { contentType: 'image/webp', cacheControl: '31536000' }); if (error) throw error; return api.client.storage.from('site').getPublicUrl(n).data.publicUrl; }
    const m = read(C.LS.media, {}), id = Math.random().toString(36).slice(2, 10); m[id] = data; if (!write(C.LS.media, m)) throw new Error('The browser storage is full. Remove a picture first.'); return 'media:' + id; }

  /* ---------------- publish, restore ---------------- */
  const modal = $('#modal');
  function ask(html, act){ modal.innerHTML = `<form method="dialog">${html}</form>`; modal.showModal(); $('form', modal).onsubmit = async e => { if (e.submitter && e.submitter.value === 'no') return; e.preventDefault(); try { await act(new FormData(e.target)); modal.close(); } catch (x) { const m = $('.form-msg', modal); m.hidden = false; m.textContent = x.message; } }; }
  const acts = (yes, cls) => `<div class="form-msg bad" role="alert" hidden></div><div class="acts"><button class="dbtn" value="no">Cancel</button><button class="dbtn ${cls || 'pri'}" value="yes">${yes}</button></div>`;
  async function publish(note, d, title){
    if (!canPub()) throw new Error('Publishing needs the owner or a manager.');
    const what = describe(), n = clone(d || doc), patch = {};
    if (n.site.hours && J(n.site.hours) !== J(live.site.hours)) patch.salonHours = n.site.hours; else if (settings.salonHours) n.site.hours = clone(settings.salonHours);
    if (n.site.closures && J(n.site.closures) !== J(live.site.closures)) patch.closures = n.site.closures; else if (settings.closures) n.site.closures = clone(settings.closures);
    if (n.site.whatsapp != null && n.site.whatsapp !== live.site.whatsapp) patch.whatsapp = n.site.whatsapp; else if (settings.whatsapp != null) n.site.whatsapp = settings.whatsapp;
    const v = { id: 'v' + Date.now().toString(36), ts: Date.now(), by: RL ? RL.me().name : 'Owner', role: RL ? RL.role().name : '', note: String(note || '').slice(0, 120), what, doc: n }, vs = [v].concat(versions).slice(0, 30);
    if (api && api.mode === 'supabase'){ const { error } = await api.client.rpc('cms_publish', { p_doc: n, p_note: v.note, p_what: what }); if (error) throw error; }
    if (!write(C.LS.versions, vs) || !write(C.LS.live, n)) throw new Error('The browser storage is full. Remove a picture first.');
    if (Object.keys(patch).length) settings = await api.saveSettings(patch);
    versions = vs; live = clone(n); doc = clone(n); saveDraft(); log(title || 'Published the website', (v.note ? v.note + '. ' : '') + what.join('; ')); paint(); bars(); panel();
  }
  const ACT = {
    undo: () => step(undo, redo), redo: () => step(redo, undo),
    preview: () => { const a = path.split('?'); window.open(a[0] + '?' + (a[1] ? a[1] + '&' : '') + 'cms=preview', '_blank', 'noopener'); },
    publish: () => { const bad = pairs().filter(p => p.r < 4.5); ask(`<h2 id="modalTitle">Publish to the website</h2><ul class="ce-what">${describe().map(x => `<li>${esc(x)}</li>`).join('')}</ul>${bad.length ? `<p class="ce-note warn">Hard to read: ${esc(bad.map(b => b.n.toLowerCase()).join(', '))}. You can fix this under Brand colours.</p>` : ''}${row('pbNote', 'Note for the history (optional)', '<input id="pbNote" name="note" maxlength="120">')}${acts('Publish now')}`, async fd => { await publish(fd.get('note')); toast('Published. Visitors see it now.'); }); },
    rollback: () => ask(`<h2 id="modalTitle">Undo the last publish?</h2><p>The website goes back to ${versions[1] ? 'the version before it' : 'the original site'} at once. The version you undo stays in the history.</p>${acts('Undo the publish')}`, async () => { const t = versions[1] ? clone(versions[1].doc) : blank(); doc = t; await publish('Undid the last publish', t, 'Undid the last website publish'); undo = []; bars(); toast('The website is back to the version before.'); }),
    discard: () => change('', d => { Object.assign(d, clone(live)); }), original: () => ask(`<h2 id="modalTitle">Reset the draft to the original site?</h2><p>All edits leave the draft: words, pictures, colours and order. Prices, bookings and opening hours stay as they are. The live site changes only when you publish.</p>${acts('Reset the draft', 'warn')}`, async () => { change('', d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, blank()); }); sel = null; panel(); log('Reset the website draft to the original'); }),
    nologo: () => { change('', d => { delete d.site.logo; }); panel(); }, nocolors: () => { change('', d => { delete d.site.colors; }); panel(); },
    close: () => { const a = $('#clFrom').value, z = $('#clTo').value || a; if (!a) return err('clFrom', 'Pick the first day.'); if (z < a) return err('clTo', 'The last day is before the first.'); const l = clone(closuresNow()), w = $('#clWhy').value.trim() || 'Closed'; let t = new Date(a + 'T12:00'), n = 0; for (; n < 120; n++){ const s = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); if (s > z) break; if (!l.some(x => x.date === s)) l.push({ date: s, label: w }); t.setDate(t.getDate() + 1); } open = 'closures'; change('', d => { d.site.closures = l; }); panel(); }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const ds = b.dataset;
    if (ds.act && ACT[ds.act]){ ACT[ds.act](); if (['discard'].includes(ds.act)){ sel = null; panel(); } return; }
    if (ds.dev){ device = ds.dev; fit(); bars(); return; } if (ds.tab){ tab = ds.tab; sel = null; mark(); panel(); bars(); return; }
    if (!body.contains(b)) return;
    if (ds.look){ open = 'look'; change('', d => { if (ds.look === 'window') delete d.site.look; else d.site.look = ds.look; }); panel(); const x = body.querySelector(`[data-look="${ds.look}"]`); if (x) x.focus(); return; }
    if ('back' in ds){ sel = null; mark(); panel(); return; }
    if ('reset' in ds){ change('', d => { delete bag(d, true)[sel.key]; }); panel(); return; }
    if ('link' in ds){ const a = sel.el.closest('a'); choose({ el: a, type: 'text' }); return; }
    if (ds.var != null){ useVar(settings.heroVariants[+ds.var]); panel(); const x = body.querySelector(`[data-var="${ds.var}"]`); if (x) x.focus(); return; }
    if (ds.exp != null){ const s = body._ss[+ds.exp]; expanded = expanded === s.key ? '' : s.key; if (expanded) s.el.scrollIntoView({ block: 'start' }); panel(); const x = body.querySelector(`[data-exp="${ds.exp}"]`); if (x) x.focus(); return; }
    if (ds.item != null){ const s = body._ss.find(x => x.key === expanded); choose(fieldsOf(s)[+ds.item], true); const f = $('textarea,input', body); if (f) f.focus(); return; }
    if (ds.hide != null){ const s = body._ss[+ds.hide]; change('', d => { const p = d.pages[pg()] = d.pages[pg()] || {}; p.els = p.els || {}; const o = p.els[s.key] = Object.assign({}, p.els[s.key]); if (o.hide) delete o.hide; else o.hide = true; }); panel(); return; }
    if (ds.mv != null){ const mv = body._ss.filter(x => x.movable).map(x => x.key), k = body._ss[+ds.mv].key, i = mv.indexOf(k), j = i + +ds.by; if (j < 0 || j >= mv.length) return; mv.splice(i, 1); mv.splice(j, 0, k); change('', d => { (d.pages[pg()] = d.pages[pg()] || {}).order = mv; }); panel(); const n = body._ss.findIndex(x => x.key === k); const f = body.querySelector(`[data-mv="${n}"][data-by="${ds.by}"]:not(:disabled)`) || body.querySelector(`[data-mv="${n}"]:not(:disabled)`); if (f) f.focus(); body._ss[n].el.scrollIntoView({ block: 'center' }); return; }
    if ('price' in ds){ const v = $('#cfPrice').value; if (v !== '' && !(+v >= 0)) return err('cfPrice', 'Enter a price, or leave it empty for "Ask the salon".'); api.update('services', sel.id, { price: v === '' ? null : Math.round(+v * 100) / 100 }).then(() => { const P = frame.contentWindow.BotanicaPricing; toast('Price saved.'); setTimeout(panel, 60); if (P) P.decorate(); }); api.saveSettings({ servicesEdited: true }); return; }
    if (ds.fix){ const v = nearest(ds.fix); change('', d => { d.site.colors = Object.assign({}, d.site.colors, { [ds.fix]: v }); }); open = 'colors'; panel(); return; }
    if (ds.uncl){ const l = closuresNow().filter(x => x.date !== ds.uncl); open = 'closures'; change('', d => { d.site.closures = l; }); panel(); return; }
    if (ds.restore){ const v = versions.find(x => x.id === ds.restore); if (v){ change('', d => { Object.assign(d, clone(v.doc)); }); log('Restored a website version as draft', new Date(v.ts).toLocaleString('en-IE')); toast('That version is now your draft. Publish to put it live.'); } }
  });
  body.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.g){ if (e.target.open) open = e.target.dataset.g; else if (open === e.target.dataset.g) open = ''; } }, true);
  body.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'cfText') setEl({ text: t.value.trim() === (W.original(sel.el) || {}).mark?.trim() ? undefined : t.value }, 't:');
    else if (d.tn != null){ const tn = Object.assign({}, ov().tn); tn[d.tn] = t.value; setEl({ tn }, 'n' + d.tn); }
    else if (t.id === 'cfAlt') setEl({ alt: t.value }, 'a:');
    else if (t.id === 'cfHref'){ const v = t.value.trim(), ok = C.safeHref(v); if (err('cfHref', ok ? '' : 'Use a page like book.html, a full https:// address, tel: or mailto:.')) setEl({ href: v }, 'h:'); }
    else if (t.id === 'sTitle' || t.id === 'sDesc') change(t.id, x => { const p = x.pages[pg()] = x.pages[pg()] || {}; p.seo = Object.assign({}, p.seo, { [t.id === 'sTitle' ? 'title' : 'desc']: t.value }); });
    else if (d.bar && t.type !== 'checkbox'){ if (d.bar === 'href' && !err('bHref', !t.value || C.safeHref(t.value) ? '' : 'Use a page like book.html or a full https:// address.')) return; change('bar' + d.bar, x => { x.site.bar = Object.assign({}, x.site.bar, { [d.bar]: t.value }); }); }
    else if (d.col){ change('col' + d.col, x => { x.site.colors = Object.assign({}, x.site.colors, { [d.col]: t.value }); }); $('#ceChecks').innerHTML = checks(); }
    else if (d.site) siteField(t);
  });
  function siteField(t){ const k = t.dataset.site, v = t.value.trim(), id = t.id; let m = '';
    if (k === 'phone' && C.tel(v).length < 8) m = 'Enter the full phone number.'; if (k === 'whatsapp' && v && C.tel(v).length < 8) m = 'Enter the full number, or leave it empty.'; if (k === 'email' && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) m = 'Enter a full email address.'; if (k.startsWith('social.') && v && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(v)) m = 'Paste the full address, starting with https://';
    if (!err(id, m)) return; change(k, x => { const [a, b] = k.split('.'); if (b) x.site[a] = Object.assign({}, a === 'address' ? pickAddr() : {}, x.site[a], { [b]: v }); else x.site[a] = v; }); }
  const pickAddr = () => { const B = C.BASE; return { street: B.street, road: B.road, town: B.town, county: B.county, eircode: B.eircode }; };
  body.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'cfShow') { setEl({ hide: t.checked ? undefined : true }); return; }
    if (d.bar === 'on') change('', x => { x.site.bar = Object.assign({}, x.site.bar, { on: t.checked }); });
    if (d.hon){ const h = clone(hoursNow()); h[d.hon] = t.checked ? ['10:00', '18:00'] : null; open = 'hours'; change('', x => { x.site.hours = h; }); panel(); $(`[data-hon="${d.hon}"]`, body).focus(); }
    if (d.h){ const h = clone(hoursNow()), r = h[d.h].slice(); r[+d.i] = t.value; if (!t.value || r[1] <= r[0]){ toast('Closing time must be after opening time.'); t.value = h[d.h][+d.i]; return; } h[d.h] = r; change('', x => { x.site.hours = h; }); }
    if (t.type === 'file' && t.files[0]) try { toast('Making the picture smaller…'); const logo = t.id === 'lgFile', ref = await store(await shrink(t.files[0], logo ? 480 : 1600, logo ? 120e3 : 420e3)); if (logo){ open = 'logo'; change('', x => { x.site.logo = { src: ref, alt: 'Salon Botanica' }; }); } else setEl({ src: ref }); panel(); toast('Picture added to the draft.'); } catch (x) { err(t.id, x.message); }
  });
  function keys(e){ if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test((e.target || {}).tagName)) return; e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
  document.addEventListener('keydown', keys);
  $('#cePage').addEventListener('change', e => loadPage(e.target.value));
  addEventListener('resize', fit); if (window.ResizeObserver) new ResizeObserver(fit).observe($('#ceStage'));

  (async () => {
    if (api) settings = await api.settings();
    if (api && api.mode === 'supabase'){ try { const c = api.client, [l, d, v] = await Promise.all([c.from('cms_live').select('doc').maybeSingle(), c.from('cms_drafts').select('doc').maybeSingle(), c.from('cms_versions').select('*').order('created_at', { ascending: false }).limit(30)]); if (l.data) live = Object.assign(blank(), l.data.doc); doc = Object.assign(blank(), clone(d.data ? d.data.doc : live)); versions = (v.data || []).map(x => ({ id: x.id, ts: Date.parse(x.created_at), by: x.author_name, note: x.note, what: x.what, doc: x.doc })); } catch (e) { toast('Could not load the website content.'); } }
    fit(); bars(); loadPage(new URLSearchParams(location.search).get('page') && PAGES.find(p => p[2] === new URLSearchParams(location.search).get('page')) ? PAGES.find(p => p[2] === new URLSearchParams(location.search).get('page'))[0] : path); panel();
  })();
  window.BotanicaCMSEditor = { doc: () => clone(doc), publish, describe, get versions(){ return versions; }, select: (el) => { const u = classify(el); if (u) choose(u, true); return !!u; }, canEdit, canPub };
})();
