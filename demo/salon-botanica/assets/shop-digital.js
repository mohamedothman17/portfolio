/* Salon Botanica shop: digital products (demo). Loaded after shop.js.
   window.BotanicaDigital = { TYPES, upload(file, cb), fileBlob(f), current(p), grants(), grantOrder(o), usable(g, f), download(g, f), release(p, v), cover(o), ... }
   Files: kept in this browser (IndexedDB "botanica-shop") in 1 MB pieces, so an upload can be paused, resumed and retried from where it stopped.
   Access: localStorage botanica.shop.grants, one per buyer and product: { token, limits, count per version, expiry, consent, log }.
   Emails: nothing is sent. Drafts go to localStorage "botanica.notify.drafts" (kinds shop_download, shop_update) for the owner to approve in Notifications.
   LIVE: files in a private bucket, uploaded in resumable pieces (TUS); supabase/functions/shop-download checks the grant and answers with a link that
   works for 10 minutes. The checks in this file are for display only. */
(function(){
  'use strict';
  const S = window.BotanicaShop; if (!S || window.BotanicaDigital) return;
  const GK = 'botanica.shop.grants', DK = 'botanica.notify.drafts', PIECE = 1048576, { esc, uid } = S, page = document.body.dataset.page || '';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }, write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const TYPES = [
    { id: 'pdf', name: 'PDF guide', one: 'PDF', hint: 'A guide, a plan, a checklist', ext: ['pdf'] },
    { id: 'video', name: 'Video', one: 'Video', hint: 'A tutorial or a talk-through', ext: ['mp4', 'mov', 'webm', 'm4v'] },
    { id: 'preset', name: 'Preset', one: 'Preset', hint: 'Photo or video looks', ext: ['xmp', 'dng', 'lrtemplate', 'cube', 'zip'] },
    { id: 'template', name: 'Template', one: 'Template', hint: 'Slides, sheets, designs', ext: ['pdf', 'pptx', 'docx', 'xlsx', 'psd', 'zip', 'png', 'jpg', 'jpeg'] },
    { id: 'giftcard', name: 'Gift card design', one: 'Printable', hint: 'A design to print or send', ext: ['pdf', 'png', 'jpg', 'jpeg', 'zip'] },
    { id: 'bundle', name: 'Bundle', one: 'Bundle', hint: 'Several things for one price', ext: [] } ];
  const OK = [...new Set(TYPES.flatMap(t => t.ext))].concat('webp', 'mp3', 'm4a'), extOf = n => (/\.([a-z0-9]+)$/i.exec(n) || [, ''])[1].toLowerCase();
  const typeOf = p => TYPES.find(t => t.id === p.dtype) || TYPES[0], size = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';

  /* ---------------- uploads: real pieces, real progress ---------------- */
  function upload(file, cb){
    const u = { id: uid('f'), name: file.name, size: file.size, ext: extOf(file.name), n: 0, state: 'waiting', err: '', total: Math.max(1, Math.ceil(file.size / PIECE)) }; let run = 0;
    const tell = () => cb && cb(u);
    async function go(){
      const me = ++run; u.state = 'going'; u.err = ''; tell();
      try {
        while (u.n < u.total){ if (me !== run || u.state !== 'going') return; const b = await file.slice(u.n * PIECE, (u.n + 1) * PIECE).arrayBuffer(); if (window.__failPiece === u.n){ window.__failPiece = null; throw new Error('The connection dropped'); } await S.imgPut(u.id + ':' + u.n, new Blob([b])); if (me !== run) return; u.n++; tell(); await new Promise(r => setTimeout(r, 0)); }
        u.state = 'done'; tell();
      } catch (e){ if (me !== run) return; u.state = 'failed'; u.err = e && e.name === 'QuotaExceededError' ? 'This browser is out of space' : (e.message || 'It stopped'); tell(); }
    }
    u.start = () => { if (!OK.includes(u.ext)){ u.state = 'refused'; u.err = 'We don’t take .' + (u.ext || 'unknown') + ' files'; return tell(); } if (!file.size){ u.state = 'refused'; u.err = 'The file is empty'; return tell(); } if (file.size > 2e9){ u.state = 'refused'; u.err = 'Over 2 GB. Make it smaller or split it'; return tell(); } if (u.state !== 'done') go(); };
    u.pause = () => { if (u.state === 'going'){ run++; u.state = 'paused'; tell(); } }; u.resume = u.retry = () => go();
    u.cancel = () => { run++; u.state = 'gone'; drop(u); tell(); }; u.meta = () => ({ id: u.id, name: u.name, size: u.size, ext: u.ext, pieces: u.total }); return u;
  }
  async function drop(f){ for (let i = 0; i < (f.pieces || f.total || 0); i++) await S.imgDel(f.id + ':' + i).catch(() => {}); }
  const MIME = { pdf: 'application/pdf', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', zip: 'application/zip' };
  async function fileBlob(f){ if (f.src) return (await fetch(f.src)).blob(); const a = []; for (let i = 0; i < f.pieces; i++){ const b = await S.imgGet(f.id + ':' + i); if (!b) throw new Error('A piece of ' + f.name + ' is missing. Upload it again.'); a.push(b); } return new Blob(a, { type: MIME[f.ext] || 'application/octet-stream' }); }
  // Rough page count: right for most plain PDFs, left empty when it cannot tell.
  async function pdfPages(file){ const t = new TextDecoder('latin1').decode(await file.slice(0, 3e7).arrayBuffer()), n = (t.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length, c = [...t.matchAll(/\/Count\s+(\d+)/g)].map(m => +m[1]); return n || Math.max(0, ...c) || 0; }

  /* ---------------- versions and what a product holds ---------------- */
  const current = p => { const v = (p.dig || {}).versions || []; return v[v.length - 1] || null; };
  const contents = p => ((p.dig || {}).bundle || []).map(S.product).filter(x => x && x.status !== 'deleted');
  const allFiles = p => (current(p) ? current(p).files : []).concat(contents(p).filter(x => x.kind === 'digital').flatMap(x => current(x) ? current(x).files : []));
  const what = p => { const t = typeOf(p), v = current(p), d = p.dig || {}, f = allFiles(p), tot = f.reduce((s, x) => s + x.size, 0); return p.dtype === 'bundle' ? contents(p).length + (d.course ? 1 : 0) + ' things' : [t.one, d.pages ? d.pages + ' pages' : d.mins ? d.mins + ' minutes' : f.length > 1 ? f.length + ' files' : '', tot ? size(tot) : ''].filter(Boolean).join(', ') || t.one; };

  /* ---------------- access after payment ---------------- */
  const grants = () => read(GK, []), putGrant = g => { const a = grants(), i = a.findIndex(x => x.id === g.id); if (i >= 0) a[i] = g; else a.unshift(g); write(GK, a); return g; };
  const forOrder = no => grants().filter(g => g.no === no), byToken = t => grants().filter(g => g.token === t);
  const token = () => { const a = new Uint8Array(20); crypto.getRandomValues(a); return [...a].map(x => (x % 36).toString(36)).join(''); };
  const linkOf = t => new URL('downloads.html?t=' + t, location.href).href;
  function draft(kind, o, subject, text, extra){ const a = read(DK, []); a.unshift(Object.assign({ id: uid('nd'), kind, clientId: o.clientId || '', name: o.name, email: o.email, channel: 'email', subject, text, orderNo: o.no, created: new Date().toISOString(), status: 'draft' }, extra)); write(DK, a.slice(0, 200)); }
  const first = n => String(n || '').split(' ')[0];
  function mail(o, gs, t){ const n = gs.map(g => (S.product(g.p) || {}).name).filter(Boolean); return { subject: n.length === 1 ? n[0] + ': your download' : 'Your downloads from Salon Botanica', text: `Hi ${first(o.name)},\n\n${n.length === 1 ? n[0] + ' is yours.' : 'These are yours: ' + n.join(', ') + '.'} Open them here:\n${linkOf(t)}${coursesOf(o.no).map(c => `\n\n${c.title} is a course. Sign in with this email address and open it here:\n${new URL(learn(c), location.href).href}`).join('')}\n\nIt’s your own link, so keep it to yourself.${gs[0] && gs[0].max ? ` Each file can be downloaded ${gs[0].max} times.` : ''}${gs[0] && gs[0].until ? ' The link works until ' + when(gs[0].until) + '.' : ''}\n\nOrder ${o.no}. You asked for it straight away and agreed that the 14 day right to cancel ends once the download starts. If a file won’t open, reply to this and we’ll sort it or refund you.\n\nSalon Botanica, North Street, Swords` }; }
  const when = s => new Date(s).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' });
  function grantOrder(o){
    if (forOrder(o.no).length) return forOrder(o.no)[0].token; const t = token(), out = [], seen = new Set();
    const give = (p, src) => { if (!p || p.kind !== 'digital' || seen.has(p.id)) return; const d = p.dig || {}; if (current(p) && current(p).files.length){ seen.add(p.id); out.push(putGrant({ id: uid('gr'), token: t, no: o.no, p: p.id, via: src || '', name: o.name, email: o.email.toLowerCase(), clientId: o.clientId || '', at: new Date().toISOString(), max: +d.max || 0, until: d.days ? new Date(Date.now() + d.days * 864e5).toISOString() : '', updates: d.updates !== false, counts: {}, log: [], consent: o.consent || null, stopped: false, bought: current(p).v })); } contents(p).forEach(x => give(x, p.id));
      if (d.course) course(d.course, o); };
    o.lines.filter(l => l.dig).forEach(l => give(S.product(l.p))); if (out.length){ const m = mail(o, out, t); draft('shop_download', o, m.subject, m.text, { token: t }); } return out.length ? t : '';
  }
  // Courses belong to window.BotanicaCourses (courses-admin.html, learn.html). Its access check reads the salon's enrolments, so a bundle adds a
  // confirmed enrolment there with the order number on it; a refund ends it.
  function course(c, o){ const row = { courseId: c.id, title: c.title, slug: c.slug || c.id, name: o.name, email: o.email, clientId: o.clientId || '', orderNo: o.no, at: new Date().toISOString() }, k = 'botanica.shop.coursegrants', a = read(k, []); a.unshift(row); write(k, a);
    window.SBAPI.insert('enrolments', { courseId: c.id, sessionId: '', name: o.name, email: o.email, phone: o.phone || '', level: '', message: 'Bought in a bundle, shop order ' + o.no, created: S.today(), at: row.at, memberId: '', source: 'shop', orderNo: o.no, price: 0, paid: 0, paymentId: o.payId || '', startNow: true, kit: '', status: 'confirmed' }).catch(() => {}); window.dispatchEvent(new CustomEvent('botanica:coursepurchase', { detail: row })); }
  const learn = c => 'learn.html?c=' + encodeURIComponent(c.slug || c.id || c.courseId), coursesOf = no => read('botanica.shop.coursegrants', []).filter(c => c.orderNo === no);
  const stop = (no, on) => { forOrder(no).forEach(g => { g.stopped = on !== false; putGrant(g); }); if (coursesOf(no).length) window.SBAPI.list('enrolments').then(es => es.filter(e => e.orderNo === no).forEach(e => window.SBAPI.update('enrolments', e.id, { status: on !== false ? 'cancelled' : 'confirmed' }).catch(() => {}))).catch(() => {}); };
  function usable(g){ const p = S.product(g.p); if (!p) return { ok: false, why: 'This one has been taken down. Ring us and we’ll send it to you.' }; if (g.stopped) return { ok: false, why: 'This link was switched off because the order was refunded.' }; if (g.until && new Date(g.until) < new Date()) return { ok: false, why: 'The link ran out on ' + when(g.until) + '. Ring us and we’ll open it again.' }; const v = shown(p, g), used = g.counts[v.v] || {}; return { ok: true, v, left: f => g.max ? Math.max(0, g.max - (used[f.id] || 0)) : Infinity }; }
  // the newest version when updates are included, otherwise the one they paid for
  const shown = (p, g) => g.updates ? current(p) : ((p.dig.versions || []).find(v => v.v === g.bought) || current(p));
  async function download(g, f){
    const u = usable(g); if (!u.ok) throw new Error(u.why); if (!(u.left(f) > 0)) throw new Error('You’ve used all ' + g.max + ' downloads of this file. Ring us and we’ll add more.');
    const b = await fileBlob(f), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e5);
    const c = g.counts[u.v.v] = g.counts[u.v.v] || {}; c[f.id] = (c[f.id] || 0) + 1; g.log.unshift({ at: new Date().toISOString(), f: f.name, v: u.v.v }); g.log = g.log.slice(0, 40); return putGrant(g);
  }
  // A new version: everyone who bought it with updates gets it on the same link, and a draft email each.
  function release(p, v, note){ const gs = grants().filter(g => g.p === p.id && g.updates && !g.stopped); gs.forEach(g => draft('shop_update', g, p.name + ': version ' + v, `Hi ${first(g.name)},\n\nWe’ve updated ${p.name}${note ? ': ' + note.replace(/\.$/, '') : ''}. You already own it, so the new version is free. It’s on the same link as before:\n${linkOf(g.token)}\n\nSalon Botanica`, { token: g.token, p: p.id })); return gs.length; }

  /* ---------------- cover maker ---------------- */
  const COVERS = [['night', 'Dark green'], ['bone', 'Bone'], ['clay', 'Clay'], ['plum', 'Plum'], ['photo', 'Your photo']], CC = { night: ['#2f4a3a', '#F1EEE6', '#E2CFA4', '#aebcaa'], bone: ['#efe9db', '#16201A', '#2F4A3A', '#cfc8b6'], clay: ['#a9826a', '#1c120c', '#1c120c', '#d3bba8'], plum: ['#50435a', '#F1EEE6', '#E2CFA4', '#a596a6'], photo: ['#16201A', '#F7F4ED', '#F7F4ED', '#d9d4c6'] };
  function wrap(x, t, w){ const l = []; String(t || '').split(/\s+/).filter(Boolean).forEach(q => { const n = l.length ? l[l.length - 1] + ' ' + q : q; if (l.length && x.measureText(n).width <= w) l[l.length - 1] = n; else l.push(q); }); return l; }
  // Draws the cover as an object standing on a coloured ground, lit like the bottles. o: { style, title, line, kind, photo }
  async function cover(o){
    await Promise.all(['italic 80px "Instrument Serif"', '80px "Instrument Serif"', '700 30px Archivo'].map(f => document.fonts.load(f).catch(() => {}))); const [bg, ink, acc, gr] = CC[o.style] || CC.night, W = 1120, H = 1400, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), wide = o.kind === 'video', w = wide ? 860 : 700, h = wide ? 560 : o.kind === 'giftcard' ? 470 : 900, X = (W - w) / 2, Y = wide || o.kind === 'giftcard' ? 400 : 235;
    const g = x.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, shade(gr, 1.03)); g.addColorStop(1, shade(gr, .93)); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.filter = 'blur(26px)'; x.fillStyle = 'rgba(14,21,18,.36)'; x.beginPath(); x.moveTo(X + 20, Y + 40); x.lineTo(X + w + 96, Y + 120); x.lineTo(X + w + 70, Y + h + 46); x.lineTo(X + 34, Y + h + 26); x.fill(); x.filter = 'blur(5px)'; x.fillStyle = 'rgba(14,21,18,.4)'; x.fillRect(X + 6, Y + h - 6, w, 14); x.restore();
    if (!wide && o.kind !== 'giftcard'){ x.fillStyle = '#e9e4d6'; x.fillRect(X + w, Y + 7, 9, h - 12); x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 2; i < 9; i += 3) x.fillRect(X + w + i, Y + 8, 1, h - 14); }
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = bg; x.fillRect(X, Y, w, h);
    if (o.style === 'photo' && o.photo){ const k = Math.max(w / o.photo.width, h / o.photo.height); x.drawImage(o.photo, X + (w - o.photo.width * k) / 2, Y + (h - o.photo.height * k) / 2, o.photo.width * k, o.photo.height * k); const s = x.createLinearGradient(0, Y, 0, Y + h); s.addColorStop(0, 'rgba(14,21,18,.62)'); s.addColorStop(.55, 'rgba(14,21,18,.18)'); s.addColorStop(1, 'rgba(14,21,18,.6)'); x.fillStyle = s; x.fillRect(X, Y, w, h); }
    else { x.save(); x.translate(X + w * .92, Y + h * 1.02); x.rotate(-.5); x.fillStyle = ink; x.globalAlpha = .07; for (let i = 0; i < 15; i++){ x.save(); x.translate(0, -i * h * .062); x.rotate(i % 2 ? .95 - i * .03 : -.95 + i * .03); x.beginPath(); x.ellipse(h * .16, 0, h * .17, h * .021, 0, 0, 7); x.fill(); x.restore(); } x.restore(); }
    const p = w * .095, tw = w - p * 2; x.fillStyle = ink; x.textBaseline = 'alphabetic'; x.font = `700 ${Math.round(w * .024)}px Archivo`; try { x.letterSpacing = Math.round(w * .0085) + 'px'; } catch (e) {} x.fillText('BOTANICA', X + p, Y + p + 6); try { x.letterSpacing = '0px'; } catch (e) {}
    let fs = w * (wide || o.kind === 'giftcard' ? .125 : .168), L; for (;;){ x.font = `${fs}px "Instrument Serif"`; L = wrap(x, o.title || 'Your title', tw); if (fs < 40 || L.length <= (h < 600 ? 2 : 4) && L.every(l => x.measureText(l).width <= tw)) break; fs *= .93; } let y = Y + (h < 600 ? h * .42 : h * .3); L.forEach((l, i) => { x.font = `${i === L.length - 1 && L.length > 1 ? 'italic ' : ''}${fs}px "Instrument Serif"`; x.fillText(l, X + p, y); y += fs * .95; });
    x.fillStyle = acc; x.font = `italic ${Math.round(w * .052)}px "Instrument Serif"`; y += w * .02; wrap(x, o.line, tw * .92).slice(0, 3).forEach(l => { x.fillText(l, X + p, y); y += w * .062; });
    if (wide){ x.fillStyle = 'rgba(247,244,237,.94)'; x.beginPath(); x.arc(X + w - p - 34, Y + h - p - 20, 42, 0, 7); x.fill(); x.fillStyle = '#16201A'; x.beginPath(); x.moveTo(X + w - p - 46, Y + h - p - 40); x.lineTo(X + w - p - 14, Y + h - p - 20); x.lineTo(X + w - p - 46, Y + h - p); x.fill(); }
    const sh = x.createLinearGradient(X, 0, X + w, 0); sh.addColorStop(0, 'rgba(0,0,0,.24)'); sh.addColorStop(.018, 'rgba(255,255,255,.12)'); sh.addColorStop(.04, 'rgba(0,0,0,.07)'); sh.addColorStop(.3, 'rgba(255,255,255,.05)'); sh.addColorStop(1, 'rgba(0,0,0,.1)'); x.fillStyle = sh; x.fillRect(X, Y, w, h); x.restore(); return { c, tint: gr };
  }
  function shade(h, k){ return '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join(''); }

  /* ---------------- downloads.html and the account library ---------------- */
  const fileRow = (g, u, f) => { const l = u.ok ? u.left(f) : 0; return `<li><span class="ex">${esc(f.ext)}</span><span><b>${esc(f.name)}</b><small>${size(f.size)}${u.ok && g.max ? `, ${l} of ${g.max} downloads left` : ''}</small></span>${u.ok ? `<button type="button" class="btn ${l ? 'btn-ink' : 'btn-line'}" data-dl="${esc(g.id)}" data-f="${esc(f.id)}" ${l ? '' : 'disabled'}>Download<span class="sr"> ${esc(f.name)}</span></button>` : ''}</li>`; };
  function item(g){ const p = S.product(g.p), u = usable(g), v = p && shown(p, g), old = p && (p.dig.versions || []); return `<article class="dg-item"><div class="ph" style="background:${esc(p ? p.tint : '#d9d4c6')}">${p ? S.pic(p) : ''}</div><div><h2>${esc(p ? p.name : 'A download')}</h2><p class="sh-fine">Order ${esc(g.no)}, ${when(g.at)}${v ? '. Version ' + esc(v.v) : ''}${g.until && u.ok ? '. Yours to download until ' + when(g.until) : ''}</p>${u.ok ? '' : `<p class="form-msg bad">${esc(u.why)} <a href="tel:+35315590783">01 559 0783</a></p>`}${v && g.bought !== v.v ? `<p class="dg-new"><b>New since you bought it.</b> ${esc(v.note || 'An updated version.')} It’s free for you.</p>` : ''}<ul class="dg-files">${u.ok ? u.v.files.map(f => fileRow(g, u, f)).join('') : ''}</ul><p class="err" role="alert"></p>${p && p.dig.licence ? `<details><summary>What you can do with it</summary><p>${esc(p.dig.licence)}</p></details>` : ''}</div></article>`; }
  async function drawPage(){
    const root = document.getElementById('dgRoot'); if (!root) return; const q = new URLSearchParams(location.search), t = q.get('t') || '', M = window.BotanicaMember || (window.SB && SB.memberReady ? await SB.memberReady : null), m = M && M.current && M.current(), gs = t ? byToken(t) : m ? grants().filter(g => (m.email && g.email === m.email.toLowerCase()) || (m.clientId && g.clientId === m.clientId)) : [], o = t && gs[0] ? S.order(gs[0].no) : null, th = q.has('thanks') && o, cs = o ? coursesOf(o.no) : [];
    if (!gs.length){ root.innerHTML = `<header class="dg-top"><h1>${t ? 'That link doesn’t open anything' : 'Your downloads'}</h1><p>${t ? 'Check it’s the whole link from the email.' : m ? 'Nothing here yet. Anything you buy to download will be kept here.' : 'Open the link in your email, or sign in and everything you’ve bought is here.'}</p>${t || m ? '<a class="btn btn-ink" href="shop.html">See the shop</a>' : '<a class="btn btn-ink" href="account.html">Sign in</a>'}</header>`; return; }
    root.innerHTML = `<header class="dg-top"><h1>${th ? `Thanks, ${esc(first(o.name))}. ${gs.length === 1 ? 'It’s yours.' : 'They’re yours.'}` : 'Your downloads'}</h1><p>${th ? `Order ${esc(o.no)}, ${S.eur(o.total)} paid. ${gs.length === 1 ? 'Download it' : 'Download them'} now, or come back to this page later. The same link goes to ${esc(o.email)}.` : 'Download them again whenever you like.'}</p>${o && o.method !== 'digital' ? `<p>The rest of your order is ${o.method === 'collect' ? 'at the salon, ready to collect' : 'going in the post'}.</p>` : ''}${cs.map(c => `<p><b>${esc(c.title)}</b> is a course. Sign in with ${esc(c.email)} and it’s there. <a href="${learn(c)}">Open the course</a></p>`).join('')}</header>${gs.map(item).join('')}<p class="sh-fine dg-foot">Demo: no money moved and no email was sent. The email is waiting as a draft in the owner’s Notifications. When live, each button makes a fresh link that works for ten minutes, so a copied link soon stops.</p>`; S.hydrate(root);
  }
  document.addEventListener('click', async e => { const b = e.target.closest('[data-dl]'); if (!b) return; const g = grants().find(x => x.id === b.dataset.dl), box = b.closest('.dg-item') || b.closest('li'), er = box && box.querySelector('.err'); try { const u = usable(g), f = u.ok && u.v.files.find(x => x.id === b.dataset.f); if (!f) throw new Error(u.why || 'That file has changed. Refresh the page.'); b.disabled = true; await download(g, f); if (page === 'downloads') drawPage(); else account(); } catch (err){ b.disabled = false; if (er) er.textContent = err.message; } });
  // account.html: adds a "Your downloads" card to the member's page (needs the shop include lines there)
  function account(){ const grid = document.querySelector('#acct .ac-grid'), M = window.BotanicaMember, m = M && M.current && M.current(); if (!grid || !m) return; const gs = grants().filter(g => (m.email && g.email === m.email.toLowerCase()) || (m.clientId && g.clientId === m.clientId)); let c = document.getElementById('acDl'); if (!gs.length){ if (c) c.remove(); return; } if (!c){ c = document.createElement('section'); c.id = 'acDl'; c.className = 'ac-card'; c.setAttribute('aria-labelledby', 'acDlT'); grid.prepend(c); }
    const sig = JSON.stringify(gs.map(g => [g.id, g.counts, g.stopped])); if (c.dataset.sig === sig) return; c.dataset.sig = sig; c.innerHTML = `<h2 id="acDlT">Your downloads</h2><ul class="dg-files">${gs.map(g => { const p = S.product(g.p), u = usable(g); return u.ok ? u.v.files.map(f => fileRow(g, u, f)).join('') : `<li><span><b>${esc(p ? p.name : 'A download')}</b><small>${esc(u.why)}</small></span></li>`; }).join('')}</ul><p class="err" role="alert"></p><a href="downloads.html">See them all</a>`; }
  S.ready.then(() => { if (page === 'downloads') drawPage(); if (page === 'account'){ const a = document.getElementById('acct'); if (a){ new MutationObserver(account).observe(a, { childList: true }); account(); } } });
  window.addEventListener('storage', e => { if (e.key === GK && page === 'downloads') drawPage(); });

  window.BotanicaDigital = { TYPES, OK, typeOf, size, extOf, upload, drop, fileBlob, pdfPages, current, contents, allFiles, what, grants, putGrant, forOrder, byToken, linkOf, mail, draft, grantOrder, stop, usable, download, release, cover, COVERS, when, coursesOf, learn };
})();
