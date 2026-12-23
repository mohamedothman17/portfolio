/* Salon Botanica: popups. One renderer for the website, the studio preview and the thumbnails (popups.html), so what the owner sees is what visitors get.
   Data: botanica.popups.v1 (popups, order), botanica.popups.ev (counts), botanica.popups.seen (this visitor). Pictures and videos the owner adds: IndexedDB, as idb:<id>.
   Sign-up, unfinished booking and review keep their on/off and timing in the member settings (botanica.member.cfg), so there is one copy of each setting.
   member.js hands over through openLayer() and drive(). Always: after the cookie choice, never on booking, payment, voucher, account or try-on pages, one per visit. */
(function(){
  'use strict';
  if (window.BotanicaPopups) return;
  const KEY = 'botanica.popups.v1', EV = 'botanica.popups.ev', SEEN = 'botanica.popups.seen', HERE = (document.currentScript && document.currentScript.src) || new URL('assets/popups.js', location.href).href, DC = 'assets/media/demo-content/';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, write = (k, v) => { localStorage.setItem(k, JSON.stringify(v)); return v; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), rich = t => esc(t).replace(/\*([^*]+)\*/g, '<em>$1</em>'), clone = v => JSON.parse(JSON.stringify(v));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)], M = () => window.BotanicaMember, RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const day = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, plus = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return day(d); };
  const safeLink = u => { u = String(u || '').trim(); return /^(https?:\/\/|tel:|mailto:|[\w-]+\.html|#)/i.test(u) ? u : ''; };

  const LAYOUTS = {
    side: ['Photo beside', 'A photo on one side, words on the other', 1], full: ['Full photo', 'The photo fills the card, words on top', 1], sheet: ['Bottom sheet', 'Slides up along the bottom', 1], corner: ['Corner card', 'Small, and people can keep reading', 1],
    bar: ['Slim bar', 'One line along the bottom', 0], ticket: ['Ticket', 'A stub to hold on to, good for a code', 0], scratch: ['Scratch card', 'Scratch or press to see it. Everyone finds the same', 0], type: ['Words only', 'Big letters on one colour', 1], video: ['Video', 'A short clip without sound', 1], note: ['Stylist’s note', 'A small card, signed', 1], own: ['My own picture', 'One finished picture for phone, one for desktop', 1]
  }; // third: works with a form inside
  const TONES = { paper: ['Paper', '#F7F4ED', '#16201A'], sand: ['Sand', '#E5DDCB', '#16201A'], leaf: ['Leaf', '#2F4A3A', '#F7F4ED'], ink: ['Ink', '#16201A', '#F7F4ED'] };
  const DESIGN = { layout: 'side', title: '', text: '', button: '', link: '', thanks: '', photo: '', fx: 50, fy: 40, zoom: 1, tone: 'paper', size: 'm', corner: 6, btn: 'solid', order: ['title', 'text', 'action'], flip: false, gap: 'm', shade: 60, video: '', by: '', own: { phone: '', desk: '', alt: '', link: '', area: null } };
  const RULES = { pages: 'all', when: { sec: 12, scroll: 0, leave: false, second: false, back: false }, who: 'all', label: '', clients: [], start: '', end: '', every: 14 };
  const FORM = { signup: 1, review: 1 }, FIXED = ['recover', 'review', 'birthday', 'offer', 'announce', 'signup'];
  const KINDS = {
    signup: ['Sign-up', 'Asks people to join', { layout: 'side', photo: DC + 'hair-result-01.jpg' }],
    offer: ['Offer', 'Shows a live offer that has its popup switched on', { layout: 'side', flip: true }],
    recover: ['Unfinished booking', 'For someone who left before the end', { layout: 'corner' }],
    review: ['Review', 'After a visit, for signed-in clients', { layout: 'side', photo: DC + 'interior-mirrors-sun.jpg' }],
    birthday: ['Birthday', 'In a member’s birthday month', { layout: 'note', title: 'Happy birthday, {name}.', text: 'Your birthday treat this month: {treat}.', button: 'Book a visit', link: 'book.html', by: '' }, { who: 'members', every: 300, when: { sec: 8 } }],
    announce: ['Announcement', 'One piece of news for everyone', { layout: 'bar', tone: 'leaf', title: 'News from the salon', text: 'Write your news here.', button: 'Read more', link: 'index.html' }, { when: { sec: 4 }, every: 7 }],
    custom: ['Your own', 'Anything you like', { title: 'A few words that make someone *stop.*', text: 'One or two short lines.', button: 'See more', link: 'prices.html', photo: DC + 'interior-window-seating.jpg' }]
  };
  const PAGES = [['home', 'Home', ['home']], ['prices', 'Prices', ['prices']], ['services', 'Service pages', ['balayage', 'hair-colour', 'debs']], ['gallery', 'Gallery', ['gallery']], ['team', 'Team', ['team', 'stylist']], ['shop', 'Shop', ['shop', 'product', 'products']], ['academy', 'Courses', ['academy', 'course']], ['faq', 'Questions', ['faq']], ['offer', 'Offer pages', ['offer']]];
  const NEVER = ['book', 'pay', 'payments', 'vouchers', 'account', 'members', 'tryon', 'learn', 'downloads', 'access'];

  /* ---------- data ---------- */
  const mk = (kind, x) => { const K = KINDS[kind]; return Object.assign({ id: kind, kind, name: K[0], status: 'off', live: { design: Object.assign(clone(DESIGN), K[2]), rules: Object.assign(clone(RULES), K[3], { when: Object.assign(clone(RULES.when), (K[3] || {}).when) }) }, draft: null, versions: [], test: null, key: Math.random().toString(36).slice(2, 12) }, x); };
  const mcfg = () => M() && M().cfg ? M().cfg() : null;
  function load(){
    let s = read(KEY, null); if (s && s.list) return s;
    s = { v: 1, list: FIXED.map(k => mk(k, k === 'offer' ? { status: 'on' } : {})), order: FIXED.slice() };
    // words the owner had already written in Members come along; the untouched samples do not
    const c = read('botanica.member.cfg', null) || {}, g = c.signup || {}, r = c.recover || {}, su = s.list.find(p => p.id === 'signup').live.design, rc = s.list.find(p => p.id === 'recover').live.design;
    if (g.title && !/^Your chair, \*remembered/.test(g.title)) su.title = g.title; if (g.text && !/^Join the Botanica list\./.test(g.text)) su.text = g.text; if (r.title && !/^Pick up where you \*left/.test(r.title)) rc.title = r.title; if (r.text && !/^You were nearly booked in\./.test(r.text)) rc.text = r.text;
    return s;
  }
  const list = () => { const s = load(); return s.order.map(id => s.list.find(p => p.id === id)).filter(Boolean).concat(s.list.filter(p => !s.order.includes(p.id))); }, get = id => load().list.find(p => p.id === id);
  function put(p){ const s = load(), i = s.list.findIndex(x => x.id === p.id); if (i < 0){ s.list.push(p); s.order.unshift(p.id); } else s.list[i] = p; write(KEY, s); return p; }
  const setOrder = ids => { const s = load(); s.order = ids; write(KEY, s); }, remove = id => { const s = load(); s.list = s.list.filter(p => p.id !== id); s.order = s.order.filter(x => x !== id); write(KEY, s); };
  const isOn = p => { const c = mcfg(); return p.kind === 'signup' ? !!(c && c.signup.on) : p.kind === 'recover' ? !!(c && c.recover.on) : p.kind === 'review' ? !!(c && c.reviews.on) : p.status === 'on'; };
  function setOn(p, on){ const c = mcfg(), k = { signup: 'signup', recover: 'recover', review: 'reviews' }[p.kind]; if (k && c){ c[k].on = !!on; M().saveCfg(c); } p.status = on ? 'on' : 'off'; return put(p); }
  // timing of the three member popups lives in the member settings: read from there, written there
  function rulesOf(p){ const r = clone(p.live.rules), c = mcfg(); if (!c) return r; if (p.kind === 'signup') Object.assign(r, { when: { sec: c.signup.delaySec, scroll: c.signup.scrollPct, second: !!c.signup.secondPage, leave: false, back: false }, every: c.signup.snoozeDays }); if (p.kind === 'recover') r.when = { sec: c.recover.delaySec }; if (p.kind === 'review') r.when = { sec: c.signup.minDelaySec }; if (p.kind === 'offer') r.every = c.offerSnoozeDays; return r; }
  function publish(p, data, note, by){
    p.versions = [{ at: new Date().toISOString(), by: by || '', note: note || '', data: Object.assign(clone(p.live), { rules: rulesOf(p) }) }].concat(p.versions || []).slice(0, 12); p.live = clone(data); p.draft = null; const c = mcfg(), d = p.live.design, r = p.live.rules;
    if (c){ if (p.kind === 'signup') Object.assign(c.signup, { delaySec: Math.max(5, +r.when.sec || 35), scrollPct: +r.when.scroll || 0, secondPage: !!r.when.second, snoozeDays: Math.max(1, +r.every || 14) }, d.title ? { title: d.title } : {}, d.text ? { text: d.text } : {}); if (p.kind === 'recover') Object.assign(c.recover, { delaySec: Math.max(2, +r.when.sec || 4) }, d.title ? { title: d.title } : {}, d.text ? { text: d.text } : {}); if (p.kind === 'offer') c.offerSnoozeDays = Math.max(1, +r.every || 7); if (FORM[p.kind] || p.kind === 'recover' || p.kind === 'offer') M().saveCfg(c); }
    return put(p);
  }

  /* ---------- pictures and clips the owner adds ---------- */
  let dbp; const db = () => dbp || (dbp = new Promise((ok, no) => { const q = indexedDB.open('botanica-popups', 1); q.onupgradeneeded = () => q.result.createObjectStore('files', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
  const tx = async (m, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('files', m), q = f(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
  const keepFile = async (blob, name, w, h) => { const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await tx('readwrite', s => s.put({ id, blob, name, w, h, at: Date.now() })); return 'idb:' + id; }, files = () => tx('readonly', s => s.getAll()).catch(() => []);
  const URLS = {}; const media = async ref => { if (!/^idb:/.test(ref || '')) return ref || ''; if (URLS[ref]) return URLS[ref]; const f = await tx('readonly', s => s.get(ref.slice(4))).catch(() => null); return f ? (URLS[ref] = URL.createObjectURL(f.blob)) : ''; };

  /* ---------- the renderer ---------- */
  function fill(t, x){ const c = mcfg(), m = x || (M() && M().current && M().current()) || {}; return String(t || '').replace(/,? ?\{name\}/g, s => { const n = String(m.name || '').trim().split(/\s+/)[0]; return n ? s.replace('{name}', n) : ''; }).replace(/\{treat\}/g, () => { const b = (c && c.signup.birthday) || 'ask us in the salon'; return b[0].toLowerCase() + b.slice(1); }); }
  function offerPhoto(id){ const s = read('botanica.offers.v1', null), l = (s && (s.offers || s.list)) || [], o = l.find(q => q.id === id || q.memberId === id || q.id === String(id || '').replace(/^offer:/, '')); return o && !/^idb:/.test(o.photo || '') ? o.photo : ''; }
  const ownInner = (p, d) => `<div class="mb-body"><h2 id="mbT-${p.id}">${rich(fill(d.title))}</h2>${d.text ? `<p class="mb-lede">${rich(fill(d.text))}</p>` : ''}${d.button ? `<div class="mb-row">${safeLink(d.link) ? `<a class="btn btn-ink" data-go href="${esc(safeLink(d.link))}">${esc(d.button)}</a>` : `<button type="button" class="btn btn-ink" data-go>${esc(d.button)}</button>`}</div>` : ''}</div>`;
  const thanksInner = (id, t) => `<h2 id="mbT-${id}">${rich(fill(t || 'Thank you.'))}</h2><div class="pu-act"><div class="mb-row"><button type="button" class="btn btn-ink" data-close>Keep browsing</button></div></div>`;
  function build(kind, inner, d, o){
    d = Object.assign(clone(DESIGN), d); o = o || {}; const T = document.createElement('template'); T.innerHTML = inner; const body = T.content.querySelector('.mb-body'), h = $('h2', body), form = !!FORM[kind], own = d.layout === 'own';
    if (form && !LAYOUTS[d.layout][2]) d.layout = 'side'; const lay = d.layout, fixed = kind in KINDS && !['birthday', 'announce', 'custom'].includes(kind);
    $$('.mb-eyebrow', body).forEach(e => e.remove()); let lede = $('.mb-lede', body);
    if (fixed && d.title) h.innerHTML = rich(fill(d.title)); if (fixed && d.text && lede){ const c = mcfg(); lede.innerHTML = rich(fill(d.text)) + (kind === 'signup' && c && c.signup.welcomeOn ? ' ' + esc(c.signup.welcome) + '.' : ''); }
    if (fixed && d.button) $$('[data-back]', body).forEach(a => a.textContent = d.button);
    const act = document.createElement('div'); act.className = 'pu-act'; [...body.childNodes].forEach(n => { if (n !== h && n !== lede) act.append(n); }); const B = { title: h, text: lede, action: act }; (d.order || DESIGN.order).forEach(k => B[k] && body.append(B[k])); body.classList.add('pu-body');
    if (lay === 'note'){ const s = document.createElement('p'); s.className = 'pu-sign'; s.textContent = d.by || 'Salon Botanica'; body.insertBefore(s, act.previousSibling === null ? null : act); }
    const modal = !['corner', 'bar'].includes(lay), id = h.id || 'mbT-' + kind; h.id = id; const root = document.createElement('div'); root.className = 'pu-root pu-' + lay; Object.assign(root.dataset, { kind, layout: lay, tone: TONES[d.tone] ? d.tone : 'paper', size: d.size, btn: d.btn, gap: d.gap }); if (d.flip) root.dataset.flip = ''; if (form) root.dataset.form = ''; if (modal) root.dataset.modal = '';
    root.style.setProperty('--pp-r', (+d.corner || 0) + 'px'); root.style.setProperty('--pp-shade', Math.max(20, Math.min(92, +d.shade || 60)) / 100);
    const photo = d.photo || (kind === 'offer' ? offerPhoto(o.pid) || DC + 'interior-roses.jpg' : ''), pic = ['side', 'full', 'sheet', 'corner', 'ticket', 'video', 'note'].includes(lay) && (photo || lay === 'video');
    root.innerHTML = `${modal ? '<div class="pu-scrim" data-close></div>' : ''}<div class="pu-card" role="dialog" ${modal ? 'aria-modal="true"' : ''} aria-labelledby="${esc(id)}"><button type="button" class="pu-x" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg></button></div>`;
    const card = $('.pu-card', root), phone = (o.width || innerWidth) < 768, set = (el, ref) => { if (/^idb:/.test(ref)) media(ref).then(u => { if (u) el.src = u; }); else el.src = ref; };
    if (own){ const w = document.createElement('div'); w.className = 'pu-pic'; const ref = (phone ? d.own.phone || d.own.desk : d.own.desk || d.own.phone) || photo, im = document.createElement('img'); im.alt = d.own.alt || ''; if (ref) set(im, ref); w.append(im); const lk = safeLink(d.own.link || d.link); if (lk && !form){ const a = document.createElement('a'); a.href = lk; a.dataset.go = ''; a.className = 'pu-hot'; a.setAttribute('aria-label', d.own.alt || d.button || d.title.replace(/\*/g, '') || 'Open'); const q = d.own.area; if (q) a.style.cssText = `left:${q[0]}%;top:${q[1]}%;width:${q[2]}%;height:${q[3]}%`; w.append(a); } card.append(w); if (kind === 'signup' || kind === 'review' || kind === 'offer' || kind === 'recover') card.append(body); else { h.classList.add('sr'); card.append(h); } }
    else {
      if (pic){ const w = document.createElement('div'); w.className = 'pu-photo'; const el = document.createElement(lay === 'video' && d.video ? 'video' : 'img'); if (el.tagName === 'VIDEO'){ Object.assign(el, { muted: true, loop: true, playsInline: true, autoplay: !RM() && !o.still }); el.setAttribute('muted', ''); if (photo && !/^idb:/.test(photo)) el.poster = photo; const b = document.createElement('button'); b.type = 'button'; b.className = 'pu-pause'; const say = () => { b.textContent = el.paused ? 'Play' : 'Pause'; }; b.onclick = e => { e.stopPropagation(); el.paused ? el.play() : el.pause(); }; el.onplay = el.onpause = say; w.append(el, b); say(); } else { el.alt = ''; w.append(el); } el.style.cssText = `object-position:${d.fx}% ${d.fy}%;transform:scale(${Math.max(1, +d.zoom || 1)});transform-origin:${d.fx}% ${d.fy}%`; set(el, el.tagName === 'VIDEO' ? d.video : photo); card.append(w); } else root.dataset.nopic = '';
      card.append(body); if (lay === 'scratch') scratch(root, body, h, o); }
    return root;
  }
  // scratch card: a leaf-green cover over the words and the button. A plain button does the same for keyboards and anyone who would rather not scratch
  function scratch(root, body, h, o){
    const w = document.createElement('div'), s = document.createElement('div'), c = document.createElement('canvas'), b = document.createElement('button'); w.className = 'pu-scr'; s.className = 'pu-secret'; [...body.children].filter(x => x !== h).forEach(x => s.append(x)); s.inert = true; b.type = 'button'; b.className = 'pu-show'; b.textContent = 'Show it'; w.append(s, c, b); body.append(w); let open = false, down = false, n = 0;
    const draw = () => { const W = c.width = 640, H = c.height = 320, x = c.getContext('2d'); x.fillStyle = root.dataset.tone === 'leaf' ? '#D2A65A' : '#2F4A3A'; x.fillRect(0, 0, W, H); x.fillStyle = root.dataset.tone === 'leaf' ? '#C2954A' : '#3C5B48'; for (let i = 0; i < 46; i++){ x.save(); x.translate((i * 97) % W, (i * 61) % H); x.rotate(i * 1.7); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(16, -15, 42, -13, 56, 0); x.bezierCurveTo(42, 13, 16, 15, 0, 0); x.fill(); x.restore(); } };
    const done = () => { if (open) return; open = true; s.inert = false; w.classList.add('open'); b.remove(); setTimeout(() => { c.remove(); const f = $('a,button', s); if (f) f.focus({ preventScroll: true }); }, RM() ? 0 : 500); }; draw(); b.onclick = done; root.reveal = done;
    const rub = e => { if (!down || open) return; const r = c.getBoundingClientRect(), x = c.getContext('2d'); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc((e.clientX - r.left) / r.width * 640, (e.clientY - r.top) / r.height * 320, 44, 0, 7); x.fill(); if (++n % 12 === 0){ const p = x.getImageData(0, 0, 640, 320).data; let k = 0, t = 0; for (let i = 3; i < p.length; i += 640){ t++; if (!p[i]) k++; } if (k / t > .38) done(); } };
    if (!o.still){ c.onpointerdown = e => { down = true; c.setPointerCapture(e.pointerId); rub(e); }; c.onpointermove = rub; c.onpointerup = c.onpointercancel = () => { down = false; }; }
  }

  /* ---------- on the website ---------- */
  function count(id, v, k){ const e = read(EV, {}), p = e[id] = e[id] || {}, q = p[v] = p[v] || { s: 0, c: 0, x: 0 }; q[k]++; try { write(EV, e); } catch (z) {} }
  function pick(p){ if (!p.test || !p.test.on || !p.test.b) return 'a'; const s = read(SEEN, {}); s.v = s.v || {}; const k = p.id + ':' + (p.test.started || ''); if (!s.v[k]){ s.v[k] = Math.random() < .5 ? 'a' : 'b'; write(SEEN, s); } return s.v[k]; }
  let NOW = null;
  function openLayer(kind, inner, o, hooks){
    if (NOW) return null; o = o || {}; hooks = hooks || {}; const p = o.popup || get(kind) || mk('custom'), v = o.preview ? 'a' : pick(p), d = o.design || (v === 'b' ? p.test.b : p.live.design), pid = o.pid || kind, emit = a => { const x = { action: a, id: pid, variant: v }; if (hooks.emit) hooks.emit('popup', x); else dispatchEvent(new CustomEvent('botanica:popup', { detail: x })); };
    const L = build(kind, inner, d, o), prev = document.activeElement, modal = 'modal' in L.dataset; let won = false, tid; const win = () => { if (!won && !o.preview){ won = true; count(p.id, v, 'c'); } };
    (o.into || document.body).append(L); NOW = L; if (!o.preview){ count(p.id, v, 's'); emit('shown'); } if (modal && !o.preview) document.documentElement.classList.add('mb-open'); requestAnimationFrame(() => requestAnimationFrame(() => L.classList.add('on')));
    const onWin = e => { if (e.detail && e.detail.action === 'converted' && NOW === L) win(); }; addEventListener('botanica:popup', onWin);
    const close = why => { if (NOW !== L) return; NOW = null; if (hooks.done) hooks.done(); clearTimeout(tid); L.classList.remove('on'); document.documentElement.classList.remove('mb-open'); document.removeEventListener('keydown', key, true); removeEventListener('botanica:popup', onWin); setTimeout(() => L.remove(), RM() ? 0 : 420); if (o.onClose) o.onClose(why || 'close'); if (L.converted) win(); else if (!o.preview) count(p.id, v, 'x'); if (!o.preview) emit(L.converted ? 'converted' : 'closed'); if (modal && prev && prev.focus) try { prev.focus({ preventScroll: true }); } catch (e) {} };
    const key = e => { if (e.key === 'Escape' && !$('.mb-gchoose')){ close('esc'); } if (e.key === 'Tab' && modal){ const f = $$('a[href],button:not([disabled]),input:not([type=hidden]),select,textarea,summary', L).filter(x => x.offsetParent !== null && !x.closest('[inert]')); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || !L.contains(document.activeElement))){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && (document.activeElement === z || !L.contains(document.activeElement))){ e.preventDefault(); a.focus(); } } };
    document.addEventListener('keydown', key, true); L.addEventListener('click', e => { if (e.target.closest('[data-close]')) close('close'); });
    if (modal) tid = setTimeout(() => { const f = $('h2', L); if (f){ f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); } }, 60); L.closeLayer = close; return L;
  }
  const mark = p => { const s = read(SEEN, {}); s.d = s.d || {}; s.d[p.id] = day(); write(SEEN, s); };
  function showOwn(p, c){
    const d = pick(p) === 'b' ? p.test.b : p.live.design, o = { popup: p, pid: 'popup:' + p.id }, L = c && c.openLayer ? c.openLayer(p.kind, ownInner(p, d), o) : openLayer(p.kind, ownInner(p, d), o); if (!L) return false; mark(p); if (c && c.sput) c.sput('shown', '1');
    L.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (!g) return; L.converted = true; dispatchEvent(new CustomEvent('botanica:popup', { detail: { action: 'converted', id: 'popup:' + p.id } })); if (g.tagName !== 'A') thanks(L, p.id, d.thanks); }); return true;
  }
  function thanks(L, id, t){ const b = $('.mb-body', L); if (!b) return L.closeLayer && L.closeLayer('done'); b.innerHTML = thanksInner(id, t); const h = $('h2', b); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  const pageOk = (r, page) => r.pages === 'all' || !r.pages || PAGES.some(g => r.pages.includes(g[0]) && g[2].includes(page));
  function fits(p, r, c){
    const t = day(), m = c.current(), s = read(SEEN, {}), last = s.d && s.d[p.id], vis = read('botanica.member.visitor', {}), old = vis.first && day(new Date(vis.first)) < t; if (!pageOk(r, c.page) || (r.start && t < r.start) || (r.end && t > r.end)) return false; if (['signup', 'recover', 'review', 'offer'].includes(p.kind)) return true;
    if (last && +r.every > 0 && t < plus(last, +r.every)) return false; if (last === t && !+r.every) return false; if (p.kind === 'birthday') return !!(m && m.birthday && m.birthday.slice(0, 2) === t.slice(5, 7)); return { all: true, new: !old && !m, back: !!old, members: !!m, guests: !m, label: !!(m && (r.clients || []).includes(m.clientId)) }[r.who] !== false;
  }
  /* Decides what shows. One per visit. Each popup waits for its own moment; when two are due together, the one higher in the owner's list wins. */
  async function drive(c){
    if (NEVER.includes(c.page)) return true; const all = list(), due = [], cf = c.cfg(), t0 = Date.now(), leave = matchMedia('(hover: hover) and (min-width: 768px)').matches; let done = false, tm;
    const show = async () => { if (done || c.open() || c.shown()) return; const m = M() || {}; if (m.formSent && m.formSent()) return; if (m.formBusy && m.formBusy()){ clearTimeout(tm); tm = setTimeout(show, 4000); return; } if (c.trying()){ clearTimeout(tm); tm = setTimeout(show, 4000); return; } due.sort((a, b) => a.rank - b.rank); while (due.length){ const x = due.shift(); if (await x.go() !== false){ done = true; return; } } }, fire = x => { if (done || x.fired) return; x.fired = true; due.push(x); clearTimeout(tm); tm = setTimeout(show, 350); };
    const arm = (x, w, min) => { min = Math.max(1.5, min) * 1000; const go = () => { const l = min - (Date.now() - t0); if (l > 0) setTimeout(() => fire(x), l); else fire(x); }; if (+w.sec) setTimeout(() => fire(x), Math.max(min, +w.sec * 1000)); if (w.second && c.pv >= 2) go(); if (w.back){ const v = read('botanica.member.visitor', {}); if (v.first && day(new Date(v.first)) < day()) go(); }
      if (+w.scroll){ const f = () => { const h = document.documentElement.scrollHeight - innerHeight; if (h > 0 && scrollY / h * 100 >= +w.scroll){ removeEventListener('scroll', f); go(); } }; addEventListener('scroll', f, { passive: true }); } if (w.leave && leave) document.addEventListener('mouseout', e => { if (!e.relatedTarget && e.clientY <= 0) go(); }); };
    for (let i = 0; i < all.length; i++){ const p = all[i]; if (!isOn(p)) continue; const r = rulesOf(p); if (!fits(p, r, c)) continue; const x = { rank: i };
      if (p.kind === 'recover'){ const a = c.pending(); if (a){ x.go = () => c.showRecover(a); arm(x, r.when, 1.5); } }
      else if (p.kind === 'review'){ if (c.current()){ const v = (await c.reviewCandidates(c.current()))[0]; if (v){ x.go = () => c.showReview(v); arm(x, r.when, 2); } } }
      else if (p.kind === 'offer'){ const o = await c.eligibleOffer(); if (o){ x.go = () => c.showOffer(o); arm(x, leave ? { leave: true } : { sec: +o.mobileDelay || 20 }, 3); } }
      else if (p.kind === 'signup'){ if (!c.current() && !c.snoozed('signup')){ x.go = () => c.showSignup(); arm(x, r.when, Math.max(c.pv < 2 ? 30 : 2, +cf.signup.minDelaySec || 6)); } }
      else { x.go = () => showOwn(p, c); arm(x, !leave && r.when.leave && !+r.when.sec && !+r.when.scroll ? Object.assign({}, r.when, { sec: 20 }) : r.when, 3); } }
    return true;
  }

  /* ---------- studio: preview, thumbnails, test ---------- */
  function sample(p, d){
    const c = mcfg() || { signup: {}, recover: {} }, G = '<svg class="gsi-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#747775" stroke-width="2"/></svg>', x = (h, t, r) => `<div class="mb-body"><h2>${h}</h2><p class="mb-lede">${t}</p>${r}</div>`;
    if (p.kind === 'signup') return x('We’ll remember <em>your colour.</em>', 'Your colour notes, stylist and last visit, in one place.' + (c.signup.welcomeOn ? ' ' + esc(c.signup.welcome) + '.' : ''), `<div class="mb-formbox"><div class="mb-auth"><button type="button" class="gsi-btn">${G}<span>Continue with Google</span></button><form class="mb-form"><div class="field"><label>Email or mobile</label><input type="text" placeholder="name@gmail.com or 087 123 4567" aria-label="Email or mobile"></div><label class="check mb-consent"><input type="checkbox"><span>Send me news and offers from Salon Botanica by email. I can stop at any time.</span></label><button class="btn btn-ink mb-submit" type="button">Send my code</button></form></div></div><button type="button" class="mb-link mb-later" data-close>Not now</button>`);
    if (p.kind === 'recover') return x(rich(c.recover.title || 'Pick up where you *left off.*'), esc(c.recover.text || ''), '<div class="mb-row"><a class="btn btn-ink" href="#" data-back>Back to where I was</a><button type="button" class="btn btn-line" data-close>Not now</button></div>');
    if (p.kind === 'review') return x('How was your <em>visit?</em>', 'After a visit, with the date and the stylist', `<form class="mb-form mb-review"><fieldset class="mb-stars"><legend>Your rating</legend>${[5, 4, 3, 2, 1].map(n => `<label>★</label>`).join('')}</fieldset><div class="field"><label>Anything to add?</label><textarea rows="3" aria-label="Anything to add"></textarea></div><button class="btn btn-ink mb-submit" type="button">Send my review</button></form><button type="button" class="mb-link mb-later" data-close>Not now</button>`);
    if (p.kind === 'offer'){ const o = (M() && M().offers ? M().offers() : []).slice().sort((a, b) => (b.status === 'active') - (a.status === 'active'))[0] || { title: 'Your offer', text: '' }; sample.pid = 'offer:' + (o.offerId || o.id); return x(esc(o.title), esc(o.text), `<div class="mb-offerbox"><div class="mb-code"><span>Your code</span><code>${esc(o.code || 'BOTANICA')}</code></div><div class="mb-row"><a class="btn btn-ink" href="#">Book with this code</a></div></div>`); }
    return ownInner(p, d);
  }
  const thanksFor = (p, d) => p.kind === 'signup' ? 'Welcome, *Aoife.*' : p.kind === 'review' ? 'Thanks, *Aoife.*' : d.thanks || 'Thank you.';
  const person = { name: 'Aoife' };
  function render(p, d, o){ o = Object.assign({ still: true }, o); const keep = fillWho; fillWho = person; try { const inner = sample(p, d); const L = build(p.kind, inner, d, Object.assign({ pid: p.kind === 'offer' ? sample.pid : '' }, o)); if (o.thanks){ const b = $('.mb-body', L); if (b) b.innerHTML = thanksInner('x', thanksFor(p, d)); } return L; } finally { fillWho = keep; } }
  let fillWho = null; const fill0 = fill; fill = (t, x) => fill0(t, x || fillWho); // the studio fills {name} with a stand-in
  function preview(p, d, o){ $$('.pu-root').forEach(x => x.remove()); NOW = null; const L = render(p, d, { still: false, thanks: o.state === 'thanks', width: innerWidth }); if (o.state === 'closed') return null; document.body.append(L); if (o.play) requestAnimationFrame(() => requestAnimationFrame(() => L.classList.add('on'))); else { L.classList.add('now', 'on'); if (o.reveal && L.reveal) L.reveal(); }
    L.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); if (e.target.closest('[data-close]')){ L.classList.remove('on', 'now'); setTimeout(() => L.remove(), 420); if (o.onClose) o.onClose(); } else if (e.target.closest('[data-go],.mb-submit') && o.onWin) o.onWin(); }); L.addEventListener('submit', e => e.preventDefault()); return L; }
  // chance that the gap between two versions is luck (two-sided z test on the share who acted)
  function verdict(p){ const e = read(EV, {})[p.id] || {}, base = (p.test && p.test.base) || {}, n = v => { const q = e[v] || { s: 0, c: 0 }, b = base[v] || { s: 0, c: 0 }; return { s: Math.max(0, q.s - b.s), c: Math.max(0, q.c - b.c) }; }, a = n('a'), b = n('b'), ra = a.s ? a.c / a.s : 0, rb = b.s ? b.c / b.s : 0; if (a.s < 100 || b.s < 100) return { a, b, enough: false, text: `Not enough data yet. Each version needs at least 100 views; so far ${a.s} and ${b.s}.` };
    const q = (a.c + b.c) / (a.s + b.s), se = Math.sqrt(q * (1 - q) * (1 / a.s + 1 / b.s)), z = se ? (rb - ra) / se : 0, k = 1 / (1 + .2316419 * Math.abs(z)), pv = 2 * .39894228 * Math.exp(-z * z / 2) * k * (.31938153 + k * (-.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429)))), pc = r => Math.round(r * 1000) / 10 + '%'; return pv < .05 ? { a, b, enough: true, win: z > 0 ? 'b' : 'a', p: pv, text: `Version ${z > 0 ? 'B' : 'A'} does better: ${pc(Math.max(ra, rb))} act on it, against ${pc(Math.min(ra, rb))}.` } : { a, b, enough: true, p: pv, text: `No clear winner. ${pc(ra)} act on A and ${pc(rb)} on B, a gap that could be luck.` }; }
  // results so far; popups shown before the studio existed are counted from the member log
  function stats(p){ const e = read(EV, {})[p.id] || {}, sum = k => Object.values(e).reduce((t, q) => t + (q[k] || 0), 0), ev = read('botanica.member.events', []), old = { signup: 'signup_shown', offer: 'offer_shown', recover: 'recover_shown', review: 'review_shown' }[p.kind], n = t => ev.filter(t).length, c0 = p.kind === 'signup' ? n(q => q.t === 'signup' && q.source === 'popup') : p.kind === 'review' ? n(q => q.t === 'review') : 0; return { shown: Math.max(sum('s'), old ? n(q => q.t === old) : 0), acted: Math.max(sum('c'), c0), closed: sum('x') }; }

  if (!$('link[href$="popups.css"]')){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('popups.css', HERE).href; document.head.append(l); }
  window.BotanicaPopups = { LAYOUTS, TONES, DESIGN, RULES, KINDS, PAGES, NEVER, FORM, FIXED, list, get, put, remove, setOrder, isOn, setOn, rulesOf, publish, mk, media, keepFile, files, safeLink, openLayer, knows: k => !!KINDS[k], drive, showOwn, preview, render, verdict, stats, day, plus, rich, esc, get open(){ return NOW; } };
  // the owner's preview link: the draft, once, on a real page
  const q = new URLSearchParams(location.search), pid = q.get('pp'); if (pid){ const p = get(pid); if (p && p.key === q.get('ppk')){ sessionStorage.setItem('botanica.member.shown', '1'); setTimeout(() => preview(p, (p.draft || p.live).design, { play: true, state: 'open' }), 900); } }
})();
