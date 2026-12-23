/* Botanica desk: banners (editor.html#banners). A second view of the website editor, next to the page editor (cms-editor.js).
   Draft -> preview -> publish, like the pages. Roles: Content > edit for the draft, Content > approve to publish; every publish goes to the audit log.
   Drawing and rules are in banners.js. All buttons here carry data-bn, never data-act / data-tab / data-dev (those belong to the page editor). */
(function(){
  'use strict';
  const B = window.BotanicaBanners, RL = window.BotanicaRoles, view = document.getElementById('view'), tools = document.getElementById('viewTools');
  if (!B || !view || document.body.dataset.page !== 'editor') return;
  const may = a => !RL || RL.can('content', a); if (!may('view')) return;
  const canEdit = () => may('edit'), canPub = () => may('approve');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)], clone = v => JSON.parse(JSON.stringify(v)), J = JSON.stringify;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const toast = m => { const t = $('#cmsToast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3800); };
  const log = (w, d) => { try { RL && RL.log(w, d); } catch (e) {} };
  const uid = () => 'b' + Math.random().toString(36).slice(2, 9);
  const DC = 'assets/media/demo-content/';
  const lib = f => B.LIBRARY.find(x => x.ref === DC + f + '.jpg');
  const pic = f => { const x = lib(f); return { ref: x.ref, w: x.w, h: x.h, kind: 'image' }; };

  /* ---------------- ready-made layouts (the salon's own pictures, no prices, reviews or deadlines) ---------------- */
  const base = o => Object.assign({ id: uid(), type: 'banner', name: '', on: false, place: 'hero', heroMode: 'above', section: 'ourstory', pages: [], start: '', end: '', main: null, poster: null, auto: null, phone: null, alt: '', deco: false, small: '', title: '', btn: '', link: 'book', pos: 'bl', tone: 'light', shade: 24, fx: 50, fy: 50, photos: [], speed: 'slow' }, o);
  const STRIP = ['salon-5th-birthday', 'hair-result-05', 'interior-03', 'hair-result-11', 'interior-stations-lamps', 'hair-result-20', 'shopfront-01', 'hair-result-34', 'academy-education-day', 'hair-result-13', 'interior-sunflowers', 'hair-result-09', 'interior-mirrors-sun', 'hair-result-18'];
  const LAYOUTS = [
    ['moving', 'Moving photo strip', 'A heading and your photos drifting past', () => base({ type: 'moving', name: 'Five years photo strip', place: 'after', section: 'ourstory', title: 'Five years of beautiful hair', photos: STRIP.map(f => { const x = lib(f); return { ref: x.ref, w: x.w, h: x.h, alt: x.alt }; }) })],
    ['front', 'Shopfront', 'A wide picture with a heading and a button', () => base({ name: 'Shopfront', main: pic('shopfront-01'), alt: lib('shopfront-01').alt, title: 'The red-brick one on North Street', small: 'Colour, balayage and gloss in Swords.', btn: 'Book an appointment', fy: 40 })],
    ['colour', 'Colour', 'One of your colour results, words on the left', () => base({ name: 'Colour', place: 'after', section: 'wall', main: pic('hair-result-34'), alt: lib('hair-result-34').alt, title: 'Judge your colour at week eight', btn: 'Book a colour', pos: 'ml', shade: 30, fy: 35 })],
    ['christmas', 'Christmas', 'The salon tree, for December', () => base({ name: 'Christmas', main: pic('interior-christmas-tree'), alt: lib('interior-christmas-tree').alt, title: 'Christmas on North Street', btn: 'Gift vouchers', link: 'vouchers', pos: 'ml', shade: 30, start: B.today().slice(0, 4) + '-12-01', end: B.today().slice(0, 4) + '-12-31' })],
    ['slim', 'Slim strip', 'One line at the top of every page', () => base({ name: 'Slim strip', place: 'strip', title: 'Gift vouchers are available online', btn: 'See vouchers', link: 'vouchers', deco: true })],
    ['blank', 'Start empty', 'Your own picture, GIF or video', () => base({ name: 'New banner' })]
  ];

  /* ---------------- state: nothing typed is lost when storage is full ---------------- */
  let doc = null, live = read(B.LS.live, { v: 1, list: [] }), sel = '', device = innerWidth < 768 ? 'phone' : 'desktop', active = false, unsaved = false, framePage = '', pvT = 0, allPics = false;
  async function loadDraft(){
    const a = read(B.LS.draft, null); let b = null; try { b = await B.idb.kvGet('draft'); } catch (e) {}
    doc = (b && (!a || b.savedAt > a.savedAt)) ? b : a;
    if (!doc){ doc = { v: 1, savedAt: 0, list: [LAYOUTS[0][3]()] }; }
  }
  let saving = Promise.resolve();
  function save(){
    doc.savedAt = Date.now(); const snap = J(doc);
    saving = saving.then(async () => {
      let ok = false;
      try { localStorage.setItem(B.LS.draft, snap); ok = true; try { await B.idb.kvSet('draft', null); } catch (e) {} }
      catch (e) { try { await B.idb.kvSet('draft', JSON.parse(snap)); ok = true; } catch (x) {} }
      unsaved = !ok; warn();
    });
    return saving;
  }
  addEventListener('beforeunload', e => { if (unsaved){ e.preventDefault(); e.returnValue = ''; } });
  function warn(){ const w = $('#bnWarn'); if (!w) return; w.hidden = !unsaved; }
  const get = id => doc.list.find(b => b.id === (id || sel));
  const liveOf = id => (live.list || []).find(b => b.id === id);
  const changed = () => J(doc.list) !== J(live.list || []);
  function set(patch, o){ const b = get(); if (!b || !canEdit()) return; Object.assign(b, patch); save(); drawList(); bars(); if (!(o && o.quiet)) preview(); }

  /* ---------------- checks ---------------- */
  function problems(b){
    const p = [];
    if (b.type === 'moving'){ if (!b.photos.length) p.push('add at least one photo'); if (!b.title.trim()) p.push('write a heading'); if (b.photos.some(x => !String(x.alt || '').trim())) p.push('describe every photo'); }
    else {
      if (b.place !== 'strip' && !b.main) p.push('add a picture, GIF or video');
      if (b.place === 'strip' && !b.title.trim()) p.push('write the line of text');
      if (b.main && !b.deco && b.place !== 'strip' && !b.alt.trim()) p.push('describe the picture, or tick "Decoration only"');
    }
    if (b.btn.trim() && !B.href(b.link)) p.push('choose where the button goes');
    if (b.place === 'pages' && !b.pages.length) p.push('choose at least one page');
    if (b.start && b.end && b.end < b.start) p.push('the end date is before the start date');
    return p;
  }
  const nice = s => new Date(s + 'T12:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' });
  function stateText(b){ const s = B.status(b); return s === 'off' ? 'Off' : s === 'waiting' ? 'Starts ' + nice(b.start) : s === 'ended' ? 'Ended ' + nice(b.end) : 'On'; }
  function pubText(b){ const l = liveOf(b.id); return !l ? 'Draft' : J(l) === J(b) ? 'Published' : 'Changes not published'; }
  function whereText(b){ if (b.place === 'strip') return 'Slim strip, all pages'; if (b.place === 'hero') return b.heroMode === 'replace' ? 'Home, in place of the opening film' : 'Home, above the opening film'; if (b.place === 'after') return 'Home, after "' + ((B.SECTIONS.find(s => s[0] === b.section) || [])[1] || '?') + '"'; return b.pages.length ? 'Top of ' + b.pages.map(p => (B.PAGES.find(x => x[0] === p) || [, p])[1]).join(', ') : 'No pages chosen'; }

  /* ---------------- layout of the screen ---------------- */
  const tabs = document.createElement('nav'); tabs.className = 'bn-views'; tabs.setAttribute('aria-label', 'Website editor'); tabs.innerHTML = '<a href="#pages" data-bn="pages">Pages</a><a href="#banners" data-bn="banners">Banners</a>';
  view.before(tabs);
  const root = document.createElement('div'); root.id = 'bnView'; root.hidden = true; view.after(root);
  const mine = document.createElement('div'); mine.className = 'tools bn-tools'; mine.hidden = true; tools.after(mine);
  const dlg = document.createElement('dialog'); dlg.className = 'modal bn-dlg'; dlg.id = 'bnDlg'; dlg.setAttribute('aria-labelledby', 'bnDlgTitle'); document.body.append(dlg);

  function skeleton(){
    mine.innerHTML = `<button class="dbtn" type="button" data-bn="tab">Preview in a new tab</button><button class="dbtn pri" type="button" data-bn="publish">Publish banners</button>`;
    root.innerHTML = `<div class="bn-warn" id="bnWarn" role="alert" hidden><p><b>This browser is out of space, so your latest changes are only on this screen.</b> Keep this tab open, remove an old upload, then save again.</p><button type="button" class="dbtn sm" data-bn="retry">Save again</button></div>
      <p class="bn-state" id="bnState" role="status"></p>
      <div class="bn-grid">
        <div class="bn-left"><div id="bnList"></div><div id="bnForm"></div></div>
        <section class="bn-pv" aria-label="Preview"><div class="bn-pvbar"><div class="bn-seg" role="group" aria-label="Preview size"><button type="button" data-bn="phone">Phone</button><button type="button" data-bn="desktop">Desktop</button></div><span id="bnPvNote"></span></div>
          <div class="bn-stage" id="bnStage"><iframe id="bnFrame" title="Preview of the banner on the website"></iframe></div></section>
      </div>`;
    $('#bnFrame').addEventListener('load', sendPreview);
    if (window.ResizeObserver) new ResizeObserver(fit).observe($('#bnStage'));
  }
  function bars(){
    const n = doc.list.length;
    $('#bnState').textContent = !canEdit() ? 'View only' : changed() ? 'Some changes are not published yet.' : n ? 'Same as the live site.' : 'No banners yet.';
    const p = $('[data-bn="publish"]', mine); p.disabled = !changed() || !canPub(); p.title = canPub() ? '' : 'Publishing needs the owner or a manager';
    $$('[data-bn="phone"],[data-bn="desktop"]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.bn === device));
  }
  const thumbOf = b => b.type === 'moving' ? (b.photos[0] || {}).ref : (b.poster || b.auto || (b.main && b.main.kind !== 'video' ? b.main : null) || b.phone || {}).ref;
  const pics = r => $$('img[data-src]', r).forEach(async i => { const u = await B.media(i.dataset.src); if (u) i.src = u; });
  function drawList(){
    const box = $('#bnList'), dis = canEdit() ? '' : 'disabled', f = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset : null;
    const html = `<div class="bn-add"><h2>Your banners</h2><button type="button" class="dbtn pri sm" data-bn="add" ${dis}>Add a banner</button></div><ul class="bn-list">${doc.list.map((b, i) => `<li class="${b.id === sel ? 'on' : ''}">
      <button type="button" class="bn-pick" data-bn="sel" data-id="${b.id}" aria-current="${b.id === sel}">${thumbOf(b) ? `<img alt="" data-src="${esc(thumbOf(b))}">` : '<span class="bn-noimg">Text</span>'}<span><b>${esc(b.name || b.title || 'Banner')}</b><small>${esc(whereText(b))}</small><small class="bn-chips"><em class="${B.status(b)}">${esc(stateText(b))}</em> <em>${pubText(b)}</em></small></span></button>
      <div class="bn-rowacts"><label class="toggle"><input type="checkbox" data-bn="on" data-id="${b.id}" ${b.on ? 'checked' : ''} ${dis}> Switched on</label><button type="button" class="bn-link" data-bn="up" data-id="${b.id}" ${i && canEdit() ? '' : 'disabled'} aria-label="Move ${esc(b.name)} up">Up</button><button type="button" class="bn-link" data-bn="down" data-id="${b.id}" ${i < doc.list.length - 1 && canEdit() ? '' : 'disabled'} aria-label="Move ${esc(b.name)} down">Down</button><button type="button" class="bn-link" data-bn="dup" data-id="${b.id}" ${dis}>Duplicate</button><button type="button" class="bn-link warn" data-bn="del" data-id="${b.id}" ${dis}>Delete</button></div></li>`).join('')}</ul>${doc.list.length ? '<p class="ce-note">Switched-on banners that share a place take turns in one slider, in this order.</p>' : '<p class="ce-note">The website looks as usual. Add a banner to start.</p>'}<p class="bn-hist">${live.list && live.list.length || changed() ? `<button type="button" class="bn-link" data-bn="discard" ${dis}>Drop my changes</button>` : ''}${read(B.LS.prev, null) ? `<button type="button" class="bn-link" data-bn="rollback" ${canPub() ? '' : 'disabled'}>Undo the last publish</button>` : ''}<button type="button" class="bn-link" data-bn="library">Uploaded files</button></p>`;
    if (box._h === html) return; box._h = html; box.innerHTML = html; pics(box);
    if (f && f.bn){ const n = box.querySelector(`[data-bn="${f.bn}"]${f.id ? `[data-id="${f.id}"]` : ''}`); if (n && !n.disabled) n.focus(); }
  }

  /* ---------------- the form ---------------- */
  const field = (id, label, html, hint) => `<div class="field"><label for="${id}">${label}</label>${html}${hint ? `<span class="hint">${hint}</span>` : ''}<span class="err" id="${id}-err" aria-live="polite"></span></div>`;
  const opts = (l, v) => l.map(x => `<option value="${esc(x[0])}" ${x[0] === v ? 'selected' : ''}>${esc(x[1])}</option>`).join('');
  const pageOpts = v => opts(B.PAGES.map(p => [p[0], p[1]]), v);
  const slotRow = (b, key, label, hint) => { const m = b[key]; return `<div class="bn-slot"><h4>${label}</h4>${m ? `<div class="bn-cur"><img alt="" data-src="${esc(key === 'main' && m.kind === 'video' ? (b.poster || b.auto || {}).ref || '' : m.ref)}"><span>${{ image: 'Picture', gif: 'Animated GIF', video: 'Video' }[m.kind || 'image']}</span></div>` : ''}<p class="ce-note">${hint}</p><div class="bn-btns"><label class="dbtn sm bn-file">${m ? 'Upload another' : 'Upload a file'}<input type="file" data-bn="up-${key}" accept="${key === 'main' ? 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm' : 'image/jpeg,image/png,image/webp'}"></label><button type="button" class="dbtn sm" data-bn="choose" data-slot="${key}">Choose from your pictures</button>${m ? `<button type="button" class="bn-link warn" data-bn="drop" data-slot="${key}">Remove</button>` : ''}</div><p class="bn-err" id="bnE-${key}" role="alert"></p></div>`; };
  const sect = (t, html) => `<fieldset class="bn-sec"><legend>${t}</legend>${html}</fieldset>`;
  function drawForm(){
    const box = $('#bnForm'), b = get(); if (!b){ box.innerHTML = ''; return; }
    const move = b.type === 'moving';
    const words = sect('Words', (move ? field('bnTitle', 'Heading', `<input id="bnTitle" data-f="title" maxlength="80" value="${esc(b.title)}">`) + field('bnSmall', 'Small line under it (optional)', `<input id="bnSmall" data-f="small" maxlength="140" value="${esc(b.small)}">`)
      : field('bnSmall', 'Small line', `<input id="bnSmall" data-f="small" maxlength="140" value="${esc(b.small)}">`) + field('bnTitle', 'Headline', `<input id="bnTitle" data-f="title" maxlength="80" value="${esc(b.title)}">`))
      + `<div class="ce-two">${field('bnBtn', 'Button label (optional)', `<input id="bnBtn" data-f="btn" maxlength="30" value="${esc(b.btn)}">`)}${field('bnLink', 'Button goes to', `<select id="bnLink" data-f="link">${pageOpts(b.link)}</select>`)}</div>`);
    const media = move ? sect('Photos, in order', `<ol class="bn-photos">${b.photos.map((p, i) => `<li><img alt="" data-src="${esc(p.ref)}"><input data-alt="${i}" maxlength="140" value="${esc(p.alt || '')}" aria-label="Description of photo ${i + 1}" placeholder="Describe this photo"><div><button type="button" class="bn-link" data-bn="pl" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move photo ${i + 1} earlier">Earlier</button><button type="button" class="bn-link" data-bn="pr" data-i="${i}" ${i < b.photos.length - 1 ? '' : 'disabled'} aria-label="Move photo ${i + 1} later">Later</button><button type="button" class="bn-link warn" data-bn="px" data-i="${i}" aria-label="Remove photo ${i + 1}">Remove</button></div></li>`).join('')}</ol><div class="bn-btns"><button type="button" class="dbtn sm" data-bn="choose" data-slot="photo">Add from your pictures</button><label class="dbtn sm bn-file">Upload photos<input type="file" multiple data-bn="up-photo" accept="image/jpeg,image/png,image/webp"></label></div><p class="bn-err" id="bnE-photo" role="alert"></p><p class="ce-note">Use photos that clients have agreed to. Hair from behind and the salon itself work well.</p>`
        + field('bnSpeed', 'Speed', `<select id="bnSpeed" data-f="speed">${opts([['slow', 'Slow'], ['slower', 'Slower'], ['still', 'Still (people scroll it themselves)']], b.speed)}</select>`, 'Visitors can always pause it or drag it.'))
      : sect('Picture or video', slotRow(b, 'main', b.place === 'strip' ? 'Background (optional)' : 'Main file', 'JPG, PNG or WebP (made smaller for you), GIF up to 8 MB, MP4 or WebM up to 40 MB. Video plays without sound until someone presses for it.')
        + (b.place === 'strip' ? '' : slotRow(b, 'phone', 'Picture for phones (optional)', 'An upright picture, shown on phones instead of the main one.')
        + (b.main && b.main.kind === 'video' ? slotRow(b, 'poster', 'Still picture for the video (optional)', 'Shown before it plays, and to people who turned motion off. Without one, the first frame is used.') : '')
        + field('bnAlt', 'Describe the picture', `<input id="bnAlt" data-f="alt" maxlength="160" value="${esc(b.alt)}" ${b.deco ? 'disabled' : ''}>`, 'Read aloud to people who cannot see it.') + `<label class="toggle"><input type="checkbox" data-f="deco" ${b.deco ? 'checked' : ''}> Decoration only, no description needed</label>`));
    const look = move || b.place === 'strip' ? '' : sect('Look', `<div class="ce-two">${field('bnPos', 'Where the words sit', `<select id="bnPos" data-f="pos">${opts([['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['ml', 'Middle left'], ['c', 'Middle'], ['mr', 'Middle right']], b.pos)}</select>`)}${field('bnTone', 'Text colour', `<select id="bnTone" data-f="tone">${opts([['light', 'Light text'], ['dark', 'Dark text']], b.tone)}</select>`)}</div>${field('bnShade', 'Overlay strength', `<input id="bnShade" type="range" min="0" max="80" step="2" data-f="shade" value="${b.shade}">`, 'A soft shade always sits behind the words. More helps on busy pictures.')}
      ${b.main ? `<div class="field"><span class="lbl">Keep this part in view when cropped</span><button type="button" class="bn-focal" data-bn="focal" aria-label="Click the part of the picture to keep in view, or use the two sliders below"><img alt="" data-src="${esc(b.main.kind === 'video' ? (b.poster || b.auto || {}).ref || '' : b.main.ref)}"><i style="left:${b.fx}%;top:${b.fy}%"></i></button></div><div class="ce-two">${field('bnFx', 'Across', `<input id="bnFx" type="range" min="0" max="100" data-f="fx" value="${b.fx}">`)}${field('bnFy', 'Down', `<input id="bnFy" type="range" min="0" max="100" data-f="fy" value="${b.fy}">`)}</div>` : ''}`);
    const where = sect('Where it shows', field('bnPlace', 'Place', `<select id="bnPlace" data-f="place">${opts(move ? [['after', 'Between two sections of the home page'], ['hero', 'Top of the home page'], ['pages', 'Top of chosen pages']] : [['hero', 'Top of the home page'], ['after', 'Between two sections of the home page'], ['strip', 'Slim strip at the top of all pages'], ['pages', 'Top of chosen pages']], b.place)}</select>`)
      + (b.place === 'hero' ? field('bnMode', 'The opening film', `<select id="bnMode" data-f="heroMode">${opts([['above', 'Keep it, banner above'], ['replace', 'Banner instead of it']], b.heroMode)}</select>`) : '')
      + (b.place === 'after' ? field('bnSection', 'After the section', `<select id="bnSection" data-f="section">${opts(B.SECTIONS.map(s => [s[0], s[1]]), b.section)}</select>`) : '')
      + (b.place === 'pages' ? `<div class="bn-pages">${B.PAGES.map(p => `<label class="toggle"><input type="checkbox" data-page="${p[0]}" ${b.pages.includes(p[0]) ? 'checked' : ''}> ${esc(p[1])}</label>`).join('')}</div>` : ''));
    const when = sect('When', `<div class="ce-two">${field('bnStart', 'First day (optional)', `<input id="bnStart" type="date" data-f="start" value="${esc(b.start)}">`)}${field('bnEnd', 'Last day (optional)', `<input id="bnEnd" type="date" data-f="end" value="${esc(b.end)}">`)}</div><p class="ce-note">Dublin time. Without dates it shows while it is switched on.</p>`);
    box.innerHTML = `<div class="bn-form"><h2>Edit: ${esc(b.name || 'banner')}</h2><p class="bn-todo" id="bnTodo" hidden></p>${field('bnName', 'Name (only you see it)', `<input id="bnName" data-f="name" maxlength="50" value="${esc(b.name)}">`)}${media}${words}${look}${where}${when}</div>`;
    pics(box); todo(); if (!canEdit()) $$('input,select,button', box).forEach(x => { x.disabled = true; });
  }
  function todo(){ const b = get(), t = $('#bnTodo'); if (!b || !t) return; const p = problems(b); t.hidden = !p.length; t.textContent = p.length ? 'Before it can go live: ' + p.join('; ') + '.' : ''; }
  function redraw(){ drawList(); drawForm(); bars(); preview(); }
  function select(id){ sel = id; redraw(); }

  /* ---------------- preview: the real page in a frame, with the same renderer ---------------- */
  const pageFor = b => !b || b.place !== 'pages' || !b.pages.length || b.pages.includes('home') ? 'home' : b.pages[0];
  function fit(){ const s = $('#bnStage'), f = $('#bnFrame'); if (!s || !s.clientWidth) return; const w = device === 'phone' ? 390 : 1440, h = device === 'phone' ? 844 : 900, k = Math.min(1, s.clientWidth / w, device === 'phone' ? 660 / h : 1); f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.transform = 'scale(' + k + ')'; f.style.left = Math.max(0, (s.clientWidth - w * k) / 2) + 'px'; s.style.height = Math.round(h * k) + 'px'; }
  function preview(){ clearTimeout(pvT); pvT = setTimeout(() => {
    if (!active) return; const f = $('#bnFrame'), page = pageFor(get()); fit();
    if (page !== framePage){ framePage = page; f.src = B.href(page) + '?bn=preview'; } else sendPreview();
  }, 260); }
  function sendPreview(){
    const f = $('#bnFrame'), b = get(); if (!f) return; let w, P; try { w = f.contentWindow; P = w.BotanicaBanners; } catch (e) { return; }
    const note = $('#bnPvNote'); if (!P){ if (framePage && w.document.readyState === 'complete') note.textContent = 'The preview cannot show banners on this page yet.'; return; }
    const list = clone(doc.list.filter(x => x.id === sel || B.status(x) === 'on'));
    const r = P.apply(list, { preview: true, focus: sel });
    note.textContent = !b ? '' : r.found ? (B.status(b) === 'on' ? 'Draft preview' : 'Draft preview. Visitors would not see it now: ' + stateText(b).toLowerCase()) : 'Choose where it shows to see it.';
    if (r.el) setTimeout(() => { try { const d = w.document.documentElement; d.style.scrollBehavior = 'auto'; const at = r.el.dataset.bnAt; w.scrollTo(0, at === 'strip' || at === 'hero' || at === 'top' ? 0 : r.el.getBoundingClientRect().top + w.scrollY - 70); } catch (e) {} }, 250);
  }

  /* ---------------- files ---------------- */
  const MB = n => (n / 1048576).toFixed(1).replace('.0', '') + ' MB';
  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That picture could not be opened.')); i.src = src; });
  const toBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/webp', q));
  function draw(src, w, h, maxW){ const k = Math.min(1, maxW / w), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
  async function keep(blob, meta){ const id = uid(); try { await B.idb.put(Object.assign({ id, blob, size: blob.size, ts: Date.now() }, meta)); } catch (e) { throw new Error('This browser has no room for that file. Your words are safe. Remove an old file under "Uploaded files", or use a smaller one.'); } return 'idb:' + id; }
  async function take(file, slot){
    const type = file.type;
    if (/^image\/(jpeg|png|webp)$/.test(type)){
      if (file.size > 25 * 1048576) throw new Error('That picture is ' + MB(file.size) + '. The limit is 25 MB.');
      const url = URL.createObjectURL(file); try {
        const im = await loadImg(url), max = slot === 'phone' ? 1200 : slot === 'photo' ? 900 : 2200, c = draw(im, im.naturalWidth, im.naturalHeight, max);
        let out = await toBlob(c, .84); if (!out || (out.size > file.size && c.width === im.naturalWidth)) out = file;
        return { ref: await keep(out, { name: file.name, kind: 'image', w: c.width, h: c.height }), kind: 'image', w: c.width, h: c.height };
      } finally { URL.revokeObjectURL(url); }
    }
    if (slot !== 'main') throw new Error('Choose a JPG, PNG or WebP picture here.');
    if (type === 'image/gif'){
      if (file.size > 8 * 1048576) throw new Error('That GIF is ' + MB(file.size) + '. The limit is 8 MB. A short MP4 of the same clip is usually far lighter.');
      const bm = await createImageBitmap(file).catch(() => { throw new Error('That GIF could not be opened.'); }), c = draw(bm, bm.width, bm.height, 2200);
      const auto = { ref: await keep(await toBlob(c, .84), { name: file.name + ' (still)', kind: 'still', w: c.width, h: c.height }) };
      return { ref: await keep(file, { name: file.name, kind: 'gif', w: bm.width, h: bm.height }), kind: 'gif', w: bm.width, h: bm.height, auto, hint: file.size > 2 * 1048576 ? 'This GIF is ' + MB(file.size) + '. A short video would be much lighter for people on phones.' : '' };
    }
    if (type === 'video/mp4' || type === 'video/webm'){
      if (file.size > 40 * 1048576) throw new Error('That video is ' + MB(file.size) + '. The limit is 40 MB. A 10 second clip at 1080p is usually under 8 MB.');
      const url = URL.createObjectURL(file); let frame = null, w = 0, h = 0;
      try {
        const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
        await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('This browser cannot play that video. Save it as MP4 (H.264) or WebM.')); setTimeout(() => no(new Error('The video took too long to open.')), 15000); v.src = url; });
        await new Promise(ok => { v.onseeked = ok; setTimeout(ok, 1500); v.currentTime = Math.min(.1, (v.duration || 1) / 2); });
        w = v.videoWidth; h = v.videoHeight; if (!w) throw new Error('This browser cannot show that video. Save it as MP4 (H.264) or WebM.');
        frame = await toBlob(draw(v, w, h, 1600), .82); v.removeAttribute('src'); v.load();
      } finally { URL.revokeObjectURL(url); }
      const auto = frame ? { ref: await keep(frame, { name: file.name + ' (first frame)', kind: 'still', w, h }) } : null;
      return { ref: await keep(file, { name: file.name, kind: 'video', w, h }), kind: 'video', w, h, auto, hint: file.size > 10 * 1048576 ? 'This video is ' + MB(file.size) + '. Under 8 MB loads much faster on phones.' : '' };
    }
    throw new Error('Use a JPG, PNG, WebP, GIF, MP4 or WebM file.');
  }
  function put(b, slot, m){
    if (slot === 'main'){ b.main = { ref: m.ref, kind: m.kind, w: m.w, h: m.h }; b.auto = m.auto || null; b.poster = null; if (m.alt && !b.alt) b.alt = m.alt; b.fx = 50; b.fy = 50; }
    else if (slot === 'photo') b.photos.push({ ref: m.ref, w: m.w, h: m.h, alt: m.alt || '' });
    else b[slot] = { ref: m.ref, kind: 'image', w: m.w, h: m.h };
  }
  async function upload(input){
    const slot = input.dataset.bn.slice(3), b = get(), files = [...input.files]; input.value = ''; if (!b || !files.length || !canEdit()) return;
    const say = m => { const e = $('#bnE-' + slot); if (e) e.textContent = m; };
    say(''); toast('Preparing the file…'); let hint = '', fail = '';
    for (const f of files){ try { const m = await take(f, slot); hint = m.hint || hint; put(b, slot, m); } catch (e) { fail = e.message; } }
    await save(); redraw(); say(fail || hint); if (!fail) toast('Added to the draft.');
  }

  /* ---------------- dialogs ---------------- */
  function open(html){ dlg.innerHTML = `<form method="dialog">${html}</form>`; if (!dlg.open) dlg.showModal(); pics(dlg); }
  function ask(title, text, yes, act, warnCls){ open(`<h2 id="bnDlgTitle">${esc(title)}</h2>${text}<p class="form-msg bad" role="alert" hidden></p><div class="acts"><button class="dbtn" value="no">Cancel</button><button class="dbtn ${warnCls || 'pri'}" value="yes">${yes}</button></div>`);
    $('form', dlg).onsubmit = async e => { if (e.submitter && e.submitter.value === 'no') return; e.preventDefault(); try { await act(); dlg.close(); } catch (x) { const m = $('.form-msg', dlg); m.hidden = false; m.textContent = x.message; } }; }
  async function choose(slot){
    let mine = []; try { mine = (await B.idb.all()).filter(r => r.kind !== 'still').sort((a, b) => b.ts - a.ts); } catch (e) {}
    if (slot !== 'main') mine = mine.filter(r => r.kind === 'image');
    const cms = Object.keys(read('botanica.cms.media', {}));
    const items = mine.map(r => ({ ref: 'idb:' + r.id, kind: r.kind, w: r.w, h: r.h, alt: '', name: r.name }))
      .concat(cms.map(k => ({ ref: 'media:' + k, kind: 'image', alt: '', name: 'From the website editor' })))
      .concat(B.LIBRARY.map(x => ({ ref: x.ref, kind: 'image', w: x.w, h: x.h, alt: x.alt, name: x.alt })));
    open(`<h2 id="bnDlgTitle">Your pictures</h2><div class="bn-libgrid">${items.slice(0, allPics ? 999 : 18).map((x, i) => `<button type="button" data-pick="${i}" aria-label="${esc(x.name)}">${x.kind === 'video' ? `<span class="bn-noimg">Video</span><small>${esc(x.name)}</small>` : `<img alt="" loading="lazy" data-src="${esc(x.ref)}">`}</button>`).join('')}</div><div class="acts"><button class="dbtn" value="no">Close</button>${items.length > 18 && !allPics ? '<button type="button" class="dbtn" data-more>Show all</button>' : ''}</div>`);
    $('form', dlg).onsubmit = null;
    dlg.onclick = async e => {
      if (e.target.closest('[data-more]')){ allPics = true; choose(slot); return; }
      const t = e.target.closest('[data-pick]'); if (!t) return; const x = clone(items[+t.dataset.pick]), b = get();
      if (!x.w){ try { const im = await loadImg(await B.media(x.ref)); x.w = im.naturalWidth; x.h = im.naturalHeight; } catch (z) {} }
      if (slot === 'main' && x.kind !== 'image'){ const all = await B.idb.all(), st = all.find(r => r.kind === 'still' && r.name && r.name.startsWith(x.name + ' (')); x.auto = st ? { ref: 'idb:' + st.id } : null; }
      dlg.onclick = null; dlg.close(); put(b, slot, x); await save(); redraw();
    };
  }
  async function library(){
    let all = []; try { all = (await B.idb.all()).sort((a, b) => b.ts - a.ts); } catch (e) {}
    const used = J([doc.list, live.list, read(B.LS.prev, null)]);
    open(`<h2 id="bnDlgTitle">Uploaded files</h2>${all.length ? `<ul class="bn-files">${all.map(r => `<li><span>${esc(r.name)}<small>${MB(r.size)}</small></span>${used.includes('idb:' + r.id) ? '<small>In use</small>' : `<button type="button" class="bn-link warn" data-rm="${r.id}" ${canEdit() ? '' : 'disabled'}>Delete</button>`}</li>`).join('')}</ul>` : '<p>Nothing uploaded yet.</p>'}<div class="acts"><button class="dbtn" value="no">Close</button></div>`);
    $('form', dlg).onsubmit = null;
    dlg.onclick = async e => { const t = e.target.closest('[data-rm]'); if (!t) return; if (!t.dataset.sure){ t.dataset.sure = '1'; t.textContent = 'Delete for good?'; return; } await B.idb.del(t.dataset.rm); library(); if (unsaved) save(); };
  }

  /* ---------------- publish ---------------- */
  function goLive(list){
    const next = { v: 1, savedAt: Date.now(), list: clone(list) };
    try { localStorage.setItem(B.LS.prev, J(live)); } catch (e) {}
    try { localStorage.setItem(B.LS.live, J(next)); } catch (e) { throw new Error('This browser is out of space, so nothing was published. Your draft is safe. Remove an old upload or website picture, then publish again.'); }
    live = next;
  }
  function publish(){
    if (!canPub()) return toast('Publishing needs the owner or a manager.');
    const bad = doc.list.filter(b => b.on && problems(b).length);
    const on = doc.list.filter(b => b.on);
    if (bad.length) return ask('Not ready yet', `<ul class="ce-what">${bad.map(b => `<li><b>${esc(b.name)}</b>: ${esc(problems(b).join('; '))}</li>`).join('')}</ul>`, 'Show me', () => select(bad[0].id));
    ask('Publish the banners', `${on.length ? `<p>Visitors get these:</p><ul class="ce-what">${on.map(b => `<li><b>${esc(b.name)}</b>: ${esc(whereText(b))}, ${esc(stateText(b).toLowerCase())}</li>`).join('')}</ul>` : '<p>No banner is switched on, so the website shows none.</p>'}`, 'Publish now', async () => {
      goLive(doc.list); log('Published the banners', on.map(b => b.name).join(', ') || 'none switched on'); redraw(); toast('Published. Visitors see it now.');
    });
  }

  /* ---------------- events ---------------- */
  async function click(e){
    const t = e.target.closest('[data-bn]'); if (!t || t.disabled || t.type === 'checkbox' || t.type === 'file') return;
    const a = t.dataset.bn, id = t.dataset.id, i = doc.list.findIndex(b => b.id === id), b = get();
    if (a === 'sel') return select(id);
    if (a === 'phone' || a === 'desktop'){ device = a; fit(); bars(); return preview(); }
    if (a === 'tab'){ await save(); if (unsaved) return toast('Save first: the browser is out of space.'); return window.open(B.href(pageFor(b)) + '?bn=preview', '_blank', 'noopener'); }
    if (a === 'retry'){ await save(); return toast(unsaved ? 'Still no room.' : 'Saved.'); }
    if (a === 'publish') return publish();
    if (a === 'library') return library();
    if (a === 'add'){ open(`<h2 id="bnDlgTitle">Start from a layout</h2><div class="bn-layouts">${LAYOUTS.map(l => `<button type="button" data-layout="${l[0]}"><b>${l[1]}</b><span>${l[2]}</span></button>`).join('')}</div><div class="acts"><button class="dbtn" value="no">Cancel</button></div>`); $('form', dlg).onsubmit = null;
      dlg.onclick = x => { const l = x.target.closest('[data-layout]'); if (!l) return; dlg.onclick = null; dlg.close(); const n = LAYOUTS.find(y => y[0] === l.dataset.layout)[3](); doc.list.push(n); save(); select(n.id); toast('Added, switched off. Change it, then switch it on.'); }; return; }
    if (a === 'up' || a === 'down'){ const j = i + (a === 'up' ? -1 : 1); if (j < 0 || j >= doc.list.length) return; doc.list.splice(j, 0, doc.list.splice(i, 1)[0]); save(); return redraw(); }
    if (a === 'dup'){ const n = clone(doc.list[i]); n.id = uid(); n.on = false; n.name += ' (copy)'; doc.list.splice(i + 1, 0, n); save(); return select(n.id); }
    if (a === 'del') return ask('Delete "' + doc.list[i].name + '"?', `<p>It leaves your draft. The website changes when you publish.</p>`, 'Delete the banner', () => { doc.list = doc.list.filter(x => x.id !== id); if (sel === id) sel = (doc.list[0] || {}).id || ''; save(); redraw(); }, 'warn');
    if (a === 'discard') return ask('Drop your changes?', '<p>The draft goes back to what is published now.</p>', 'Drop changes', () => { doc.list = clone(live.list || []); if (!get()) sel = (doc.list[0] || {}).id || ''; save(); redraw(); }, 'warn');
    if (a === 'rollback') return ask('Undo the last publish?', '<p>The website goes back to the banners it showed before, at once. Your draft stays as it is.</p>', 'Undo the publish', () => { const p = read(B.LS.prev, { list: [] }); goLive(p.list || []); log('Undid the last banner publish'); redraw(); toast('The website shows the earlier banners again.'); });
    if (!b) return;
    if (a === 'choose') return choose(t.dataset.slot);
    if (a === 'drop'){ const s = t.dataset.slot; b[s] = null; if (s === 'main'){ b.auto = null; b.poster = null; } save(); return redraw(); }
    if (a === 'focal'){ const r = t.querySelector('img').getBoundingClientRect(); if (!e.clientX) return; const clamp = v => Math.round(Math.max(0, Math.min(100, v))); set({ fx: clamp((e.clientX - r.left) / r.width * 100), fy: clamp((e.clientY - r.top) / r.height * 100) }); const d = t.querySelector('i'); d.style.left = b.fx + '%'; d.style.top = b.fy + '%'; $('#bnFx').value = b.fx; $('#bnFy').value = b.fy; return; }
    if (a === 'pl' || a === 'pr' || a === 'px'){ const k = +t.dataset.i; if (a === 'px') b.photos.splice(k, 1); else b.photos.splice(k + (a === 'pl' ? -1 : 1), 0, b.photos.splice(k, 1)[0]); save(); redraw(); const n = $(`[data-bn="${a}"][data-i="${a === 'px' ? Math.min(k, b.photos.length - 1) : k + (a === 'pl' ? -1 : 1)}"]:not(:disabled)`); if (n) n.focus(); }
  }
  root.addEventListener('click', click); mine.addEventListener('click', click);
  root.addEventListener('input', e => {
    const t = e.target, b = get(); if (!b || !canEdit()) return;
    if (t.dataset.alt != null){ b.photos[+t.dataset.alt].alt = t.value; save(); bars(); todo(); preview(); return; }
    const f = t.dataset.f; if (!f || t.tagName !== 'INPUT' || t.type === 'checkbox' || t.type === 'date') return;
    set({ [f]: t.type === 'range' ? +t.value : t.value }); todo();
    if (f === 'fx' || f === 'fy'){ const d = $('.bn-focal i'); if (d){ d.style.left = b.fx + '%'; d.style.top = b.fy + '%'; } }
  });
  root.addEventListener('change', e => {
    const t = e.target, b = get();
    if (t.type === 'file') return upload(t);
    if (t.dataset.bn === 'on'){ const x = get(t.dataset.id); if (!canEdit() || !x) return; x.on = t.checked; save(); drawList(); bars(); preview(); if (t.checked && problems(x).length) toast('Before it can be published: ' + problems(x)[0] + '.'); return; }
    if (!b || !canEdit()) return;
    if (t.dataset.page){ b.pages = $$('[data-page]', $('.bn-pages')).filter(c => c.checked).map(c => c.dataset.page); save(); drawList(); bars(); todo(); return preview(); }
    const f = t.dataset.f; if (!f) return;
    if (t.tagName === 'SELECT' || t.type === 'date' || t.type === 'checkbox'){ set({ [f]: t.type === 'checkbox' ? t.checked : t.value }); if (['place', 'deco'].includes(f)){ const id = t.id; drawForm(); const x = id && $('#' + id); if (x) x.focus(); } todo(); }
    if (f === 'name') drawList();
  });

  /* ---------------- switching between Pages and Banners ---------------- */
  async function show(on){
    active = on; root.hidden = !on; mine.hidden = !on; view.hidden = on; tools.hidden = on;
    $('#viewTitle').textContent = on ? 'Banners' : 'Website';
    $$('a', tabs).forEach(a => { if ((a.dataset.bn === 'banners') === on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (!on) return;
    if (!doc){ await loadDraft(); skeleton(); sel = (doc.list[0] || {}).id || ''; }
    redraw(); warn();
  }
  tabs.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); history.replaceState(null, '', a.getAttribute('href')); show(a.dataset.bn === 'banners'); });
  addEventListener('hashchange', () => show(location.hash === '#banners'));
  show(location.hash === '#banners');
  window.BotanicaBannerEditor = { draft: () => clone(doc), select, problems, get unsaved(){ return unsaved; } };
})();
