/* Salon Botanica: courses (data, files, access, progress, certificate, landing). Shared by courses-admin.html, learn.html and course.html.
   window.BotanicaCourses = {
     ready, list({ all }), get(idOrSlug), landing(idOrSlug, { draft }), renderLanding(el, idOrSlug, { preview }), enrol(idOrSlug), order({...}),
     access(course, member), progress(idOrSlug, member), view(id), jsonld(landing), certificate(...), ... }
   Load after api.js (and pay.js where people pay, member.js where they sign in).
   Data in this browser (demo): localStorage botanica.courses.v1 (courses), .progress, .handins, .attendance, .stats;
   files, unfinished uploads and versions in IndexedDB "botanica-courses". Enrolments, dates and model applications stay in the
   salon's existing tables (SBAPI enrolments / sessions / models), so the dashboard counts the same people.
   A course has two copies: doc (what the owner is editing) and live (what students see). Publish copies one to the other.
   LIVE: supabase/courses.sql. The checks here are for the screen only; the database and the storage rules decide who gets a file. */
(function(){
  'use strict';
  if (window.BotanicaCourses) return;
  const KP = 'botanica.courses.', MB = 1048576;
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KP + k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(KP + k, JSON.stringify(v)); } catch (e) { throw new Error('This browser has no room left to save. Remove old files under Storage, then try again.'); } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const clone = v => JSON.parse(JSON.stringify(v));
  const pad = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), today = () => iso(new Date());
  const addDays = (s, n) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
  const fmtDate = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const eur = v => '€' + (+v).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const size = b => b >= MB * 1024 ? (b / MB / 1024).toFixed(1) + ' GB' : b >= MB ? (b / MB).toFixed(b < 10 * MB ? 1 : 0) + ' MB' : (b ? Math.max(1, Math.round(b / 1024)) : 0) + ' KB';
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
  const slugify = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's');
  const api = () => window.SBAPI, MEM = () => window.BotanicaMember;

  const KINDS = { online: 'Online', salon: 'In the salon', mixed: 'Online and in the salon' };
  const TYPES = { video: 'Video', audio: 'Audio', pdf: 'PDF', image: 'Pictures', text: 'Reading', quiz: 'Quiz', task: 'Practical task', day: 'Day in the salon' };
  /* one drawing style for lesson types: 24px, 1.5 stroke */
  const G = {
    video: '<path d="M4 5.5h16v13H4z"/><path d="M10.4 9.2v5.6l4.6-2.8z"/>', audio: '<path d="M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3"/>', pdf: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19M9 12h6.5M9 15.5h6.5"/>',
    image: '<path d="M4 5h16v14H4z"/><path d="m4 16 4.6-4.6 3.6 3.6 2.6-2.6L20 17"/><circle cx="15" cy="9" r="1.2"/>', text: '<path d="M5 6h14M5 10h14M5 14h14M5 18h8"/>', quiz: '<path d="M4 7l2 2 3-4M4 17l2 2 3-4M12.5 7.5H20M12.5 17.5H20"/>',
    task: '<path d="M4 7.5h4L9.5 5h5L16 7.5h4V19H4z"/><circle cx="12" cy="13" r="3.4"/>', day: '<path d="M4 6h16v14H4zM4 10h16M8.5 3.5V7M15.5 3.5V7"/><path d="m9 15 2.2 2.2L15.4 13"/>', lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>', done: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="2.4"/>', plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>', play: '<path d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', dots: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', left: '<path d="m14.5 5-7 7 7 7"/>', right: '<path d="m9.5 5 7 7-7 7"/>', cc: '<path d="M3.5 6h17v12h-17z"/><path d="M10.5 10.5c-2-1.4-3.6 0-3.6 1.5s1.6 2.9 3.6 1.5M17 10.5c-2-1.4-3.6 0-3.6 1.5s1.6 2.9 3.6 1.5"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>'
  };
  const ic = (n, c) => `<svg class="ci${c ? ' ' + c : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${G[n] || ''}</svg>`;

  /* ================= IndexedDB ================= */
  let dbp = null; const urls = new Map();
  const db = () => dbp || (dbp = new Promise((res, rej) => { if (!window.indexedDB) return rej(new Error('This browser cannot keep files. Use a normal window, not a private one.')); const r = indexedDB.open('botanica-courses', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('files', { keyPath: 'id' }); d.createObjectStore('parts'); d.createObjectStore('uploads', { keyPath: 'id' }); d.createObjectStore('versions', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(new Error('This browser would not open its file store. Close other tabs of this site and reload.')); }; }));
  const idb = async (store, mode, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => res(q && 'result' in q ? q.result : undefined);
    t.onerror = t.onabort = () => rej(/quota/i.test((t.error || {}).name || '') ? new Error('This browser is out of room.') : new Error('The file could not be saved in this browser.')); }); };
  const fileGet = id => idb('files', 'readonly', s => s.get(id)), filePut = f => idb('files', 'readwrite', s => s.put(f)), files = () => idb('files', 'readonly', s => s.getAll());
  const fileDel = id => { if (urls.has(id)){ URL.revokeObjectURL(urls.get(id)); urls.delete(id); } return idb('files', 'readwrite', s => s.delete(id)); };
  // a file reference is { file: id } (uploaded) or { src } (already on the site). LIVE: a signed link that lasts minutes, asked for each time.
  async function url(ref){ if (!ref) return ''; if (ref.src) return ref.src; if (!ref.file) return ''; if (urls.has(ref.file)) return urls.get(ref.file); const f = await fileGet(ref.file).catch(() => null); if (!f) return ''; const u = URL.createObjectURL(f.blob); urls.set(ref.file, u); return u; }
  async function saveBlob(blob, name, extra){ const f = Object.assign({ id: uid('f'), blob, name: name || 'file', type: blob.type, size: blob.size, at: new Date().toISOString() }, extra || {}); await filePut(f); return { file: f.id, name: f.name, size: f.size, type: f.type }; }

  /* ================= files: what fits, in plain words ================= */
  const LIMITS = { video: 300, audio: 100, pdf: 50, image: 20, captions: .3, text: 1 };
  const EXT = { mp4: 'video', m4v: 'video', webm: 'video', mov: 'video', mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio', aac: 'audio', pdf: 'pdf', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image', vtt: 'captions', srt: 'captions', txt: 'text', md: 'text' };
  const extOf = n => (/\.([a-z0-9]+)$/i.exec(n) || [, ''])[1].toLowerCase(), baseOf = n => n.replace(/\.[a-z0-9]+$/i, '');
  function checkFile(f){
    const x = extOf(f.name), k = EXT[x];
    if (['heic', 'heif'].includes(x)) return { error: 'This is an iPhone photo format most browsers can’t show. Export it as a JPEG and drop it again.' };
    if (['doc', 'docx', 'pages', 'ppt', 'pptx', 'key', 'odt'].includes(x)) return { error: 'Students can’t open this in the browser. Save it as a PDF and drop that instead.' };
    if (['avi', 'mkv', 'wmv', 'flv', 'mts'].includes(x)) return { error: 'Browsers can’t play this kind of video. Export it as MP4 (H.264) and drop it again.' };
    if (!k) return { error: `A ${x ? '.' + x : 'file with no ending'} can’t be a lesson. Use MP4, MP3, PDF, JPG, PNG, TXT, or VTT and SRT for captions.` };
    if (!f.size) return { error: 'This file is empty. It may still be syncing from the cloud. Open it once on this computer, then try again.' };
    if (f.size > LIMITS[k] * MB) return { error: `This is ${size(f.size)}. The limit for ${k === 'image' ? 'a picture' : k === 'audio' ? 'audio' : k === 'pdf' ? 'a PDF' : k === 'text' ? 'a text file' : k} here is ${LIMITS[k]} MB. Export a smaller one, 1080p is plenty.` };
    return { kind: k };
  }
  const natural = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
  function titleFrom(n){ let s = baseOf(n).replace(/^[\s\d._()-]*\d[\s._)-]+/, '').replace(/[_-]+/g, ' ').replace(/\b(final|v\d+|edit(ed)?|export|copy|1080p|720p|4k)\b/gi, '').replace(/\s+/g, ' ').trim(); if (!s) s = baseOf(n).trim(); return s.charAt(0).toUpperCase() + s.slice(1); }
  const srt2vtt = t => /^\s*WEBVTT/.test(t) ? t : 'WEBVTT\n\n' + t.replace(/^\ufeff/, '').replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2');
  const stem = n => baseOf(n).toLowerCase().replace(/[._-](en|en-ie|en-gb|captions|subs|poster|cover)$/, '').replace(/[^a-z0-9]+/g, '');
  /* Turn a pile of files into lessons: sorted by their numbers, one part per folder; captions and same-name pictures join their video. */
  function plan(list){
    const items = list.map(x => x.file ? x : { file: x, path: x.webkitRelativePath || '' }).sort((a, b) => natural(a.path || a.file.name, b.path || b.file.name));
    const bad = [], good = []; items.forEach(i => { const c = checkFile(i.file); c.error ? bad.push({ file: i.file, error: c.error }) : good.push(Object.assign(i, { kind: c.kind })); });
    const vids = good.filter(i => i.kind === 'video' || i.kind === 'audio'), by = new Map(vids.map(v => [stem(v.file.name), v])), groups = new Map();
    good.forEach(i => { const v = by.get(stem(i.file.name)); if (v && v !== i && (i.kind === 'captions' || (i.kind === 'image' && v.kind === 'video'))){ (v.extra = v.extra || []).push(i); return; }
      if (i.kind === 'captions') return bad.push({ file: i.file, error: 'No video here has the same name. Give the captions the video’s name, or add them inside the lesson.' });
      const d = (i.path || '').split('/').slice(0, -1).pop() || ''; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(i); });
    return { groups: [...groups].map(([d, a]) => ({ title: d ? titleFrom(d + '.x') : '', items: a })), bad };
  }

  /* ================= uploads: real pieces, so pause, resume and retry are real too =================
     Demo: 1 MB pieces into IndexedDB. LIVE: the same screen drives a resumable (tus) upload to the private "course-files" bucket. */
  const PIECE = MB;
  function upload(file, kind, on){
    const u = { id: uid('up'), store: '', file, kind, name: file.name, size: file.size, state: 'waiting', done: 0, error: '', ref: null }; let go = null, stop = false; const tell = () => on && on(u);
    u.store = u.id; u.promise = new Promise(r => { u._end = r; });
    async function run(){
      stop = false; u.state = 'going'; u.error = ''; tell();
      try {
        if (!u.checked){ const e = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null, free = e && e.quota ? e.quota - e.usage : Infinity;
          if (file.size * 2 > free) throw new Error(`Not enough room in this browser: ${size(file.size)} to add, ${size(free / 2)} free. Remove old files under Storage.`); u.checked = true;
          const old = (await idb('uploads', 'readonly', s => s.getAll())).find(x => x.name === file.name && x.size === file.size && x.mod === file.lastModified); if (old){ u.store = old.id; u.done = Math.min(old.done, file.size); u.resumed = u.done > 0; } }
        while (u.done < file.size){
          if (stop) return; if (u.failNext){ u.failNext = false; throw new Error('The connection dropped.'); }
          const at = u.done, n = Math.floor(at / PIECE), buf = await file.slice(at, at + PIECE).arrayBuffer().catch(() => { throw new Error('This file was moved or changed while it was being added. Choose it again.'); });
          await idb('parts', 'readwrite', s => s.put(new Blob([buf]), u.store + ':' + pad(n).padStart(6, '0'))); u.done = Math.min(file.size, at + PIECE);
          await idb('uploads', 'readwrite', s => s.put({ id: u.store, name: file.name, size: file.size, mod: file.lastModified, done: u.done, at: Date.now() })); tell(); await new Promise(r => setTimeout(r, 0));
        }
        u.state = 'saving'; tell();
        const parts = await idb('parts', 'readonly', s => s.getAll(IDBKeyRange.bound(u.store + ':', u.store + ':\uffff'))); const type = file.type || ({ pdf: 'application/pdf', video: 'video/mp4', audio: 'audio/mpeg' })[kind] || '';
        const blob = new Blob(parts, { type }); if (blob.size !== file.size) throw new Error('A piece went missing. Press Try again.');
        const meta = await probe(blob, kind); u.ref = Object.assign(await saveBlob(blob, file.name), meta); await dropParts(u.store); u.state = 'done'; tell(); u._end(u);
      } catch (e){ u.state = 'error'; u.error = e.message; u.final = !!e.final; tell(); }
    }
    Object.assign(u, { start: () => { go = run(); return go; }, pause(){ if (u.state === 'going'){ stop = true; u.state = 'paused'; tell(); } }, async resume(){ if (['paused', 'error'].includes(u.state)){ await go; run(); } }, async cancel(){ stop = true; u.state = 'cancelled'; await go; await dropParts(u.store).catch(() => {}); tell(); u._end(u); } });
    return u;
  }
  const dropParts = async id => { await idb('parts', 'readwrite', s => s.delete(IDBKeyRange.bound(id + ':', id + ':\uffff'))); await idb('uploads', 'readwrite', s => s.delete(id)); };
  const fail = m => Object.assign(new Error(m), { final: true });
  function probe(blob, kind){ // can this browser really open it? and how long is it?
    const u = URL.createObjectURL(blob), end = v => { URL.revokeObjectURL(u); return v; };
    if (kind === 'video' || kind === 'audio') return new Promise((res, rej) => { const v = document.createElement(kind); v.preload = 'metadata'; const t = setTimeout(() => { end(); res({}); }, 12000);
      v.onloadedmetadata = () => { clearTimeout(t); const r = { dur: isFinite(v.duration) ? Math.round(v.duration * 10) / 10 : 0 }; if (kind === 'video' && !v.videoWidth) return rej(end(fail('This video has sound but no picture this browser can show. Export it as MP4 (H.264).'))); if (kind === 'video') r.w = v.videoWidth, r.h = v.videoHeight; end(); res(r); };
      v.onerror = () => { clearTimeout(t); end(); rej(fail(kind === 'video' ? 'This video won’t play in a browser. Export it as MP4 (H.264) and drop it again.' : 'This audio won’t play in a browser. Export it as MP3 and drop it again.')); }; v.src = u; });
    if (kind === 'image') return new Promise((res, rej) => { const i = new Image(); i.onload = () => { end(); res({ w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = () => { end(); rej(fail('This picture won’t open. It may be damaged. Export it again as a JPEG.')); }; i.src = u; });
    if (kind === 'pdf') return blob.slice(0, 1024).text().then(t => { end(); if (!t.includes('%PDF')) throw fail('This isn’t really a PDF, or it is damaged. Save it as a PDF again.'); return {}; });
    return Promise.resolve(end({}));
  }
  // one frame of a video, as a picture
  function frame(src, t, w){ return new Promise((res, rej) => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; const bad = () => rej(new Error('That frame could not be read. Try another moment.')), to = setTimeout(bad, 12000);
    v.onloadeddata = () => { v.currentTime = Math.min(Math.max(.05, t), Math.max(.05, (v.duration || 1) - .05)); }; v.onseeked = () => { clearTimeout(to); const c = document.createElement('canvas'), k = Math.min(1, (w || 1280) / v.videoWidth); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); v.removeAttribute('src'); v.load(); c.toBlob(b => b ? res(b) : bad(), 'image/jpeg', .84); }; v.onerror = bad; v.src = src; }); }
  // a student's or owner's photo, turned the right way up and made smaller
  function photo(file, max){ return new Promise((res, rej) => { const c0 = checkFile(file); if (c0.error || c0.kind !== 'image') return rej(new Error(c0.error || 'Please choose a photo.')); const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => { const k = Math.min(1, (max || 1600) / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error('That photo could not be read.')), 'image/jpeg', .85); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That photo won’t open. Try a JPEG.')); }; i.src = u; }); }

  /* ================= courses ================= */
  // the three optional page sections: off until the owner writes them. Filled in on courses saved before they existed.
  const extras = () => ({ bring: { on: false, items: [] }, day: { on: false, items: [] }, wait: { on: false, text: '', course: '' } });
  const fill = d => { if (d){ const x = extras(); Object.keys(x).forEach(k => { if (!d[k] || typeof d[k] !== 'object') d[k] = x[k]; }); } return d; };
  const blank = kind => ({ title: '', kind: kind || 'online', summary: '', who: '', need: '', outcomes: [], teacher: '', cover: null, modules: [], inOrder: false, prereq: [],
    price: { type: '', amount: null, deposit: null }, seats: null, access: { mode: 'forever', days: null, opens: '' }, certificate: { on: false, line: '', signer: '' }, bundle: null, faq: [], ...extras(),
    page: { headline: '', intro: '', ok: false }, seo: { title: '', desc: '', ok: false } });
  const newLesson = (type, title) => Object.assign({ id: uid('l'), type, title: title || '', free: false, mins: null, body: '' }, type === 'quiz' ? { quiz: { pass: 70, q: [] } } : type === 'task' ? { task: { photos: 3, mustPass: true } } : type === 'image' ? { images: [] } : type === 'video' || type === 'audio' ? { chapters: [] } : {});
  const newModule = title => ({ id: uid('m'), title: title || '', after: 0, lessons: [] });
  let S = null;
  function sample(){ // the only ready-made course: marked as a sample everywhere, free, no dates, no teacher named, no results
    const P = 'assets/media/demo-content/', d = blank('online');
    Object.assign(d, { title: 'Looking at colour', summary: 'A short sample to show how a course works. Five small lessons made from the salon’s own photos and one clip from this site.', who: 'Anyone at the salon who wants to see what a student sees.', need: 'A phone or a computer. A mirror helps for the last lesson.',
      outcomes: ['Say where the light sits in a finished colour', 'Tell a soft root from a bright one', 'Take a hair photo in daylight'], cover: { src: P + 'interior-stations-plants.jpg', alt: 'Styling stations with round mirrors and plants at the salon' }, inOrder: false,
      price: { type: 'free', amount: null, deposit: null }, certificate: { on: true, line: '', signer: '' }, page: { headline: 'Learn to see colour before you name it', intro: 'Look first, then talk about it. This sample walks through one clip, two photos and a photo of your own.', ok: true }, seo: { title: 'Looking at colour, sample course', desc: 'A free sample that shows how Botanica Academy courses work online.', ok: true } });
    const v = Object.assign(newLesson('video', 'Watch the light move'), { free: true, media: { src: 'assets/media/story-land.mp4', name: 'story-land.mp4', dur: 8, type: 'video/mp4' }, poster: { src: 'assets/media/story-poster-land.jpg' }, body: 'A sample clip from this website. It has no sound.\n\nWatch the hair twice. The first time, look only at the brightest strand. The second time, look at where it turns dark again.', chapters: [{ t: 0, title: 'The mirror' }, { t: 4, title: 'The hair' }],
      captions: { name: 'sample.vtt', vtt: 'WEBVTT\n\n00:00.000 --> 00:03.000\n[Morning light on a salon mirror]\n\n00:03.500 --> 00:07.900\n[A wooden brush moves slowly through long brown hair]\n' } });
    const i = Object.assign(newLesson('image', 'Two finished colours'), { images: [{ src: P + 'hair-result-05.jpg', alt: 'Long brown hair with soft lighter pieces, seen from behind' }, { src: P + 'hair-result-09.jpg', alt: 'Long blonde balayage hair, seen from behind' }], body: 'Both photos are the salon’s own work.\n\n- Where does the lighter colour start in each one?\n- Which root is softer?' });
    const t = Object.assign(newLesson('text', 'Words for what you see'), { body: '## Three things to name\n\n- **Root**: the hair nearest the head. Is it darker, or the same as the rest?\n- **Lengths**: the middle. Does the colour change slowly or all at once?\n- **Ends**: usually where the eye goes first.\n\nWrite one sentence about each photo before you go on.' });
    const q = Object.assign(newLesson('quiz', 'A quick check'), { quiz: { pass: 100, q: [{ id: uid('q'), q: 'Which part of the hair is the root?', a: ['The part nearest the head', 'The middle', 'The ends'], right: 0, why: 'The root is where the hair leaves the scalp.' }, { id: uid('q'), q: 'In the two photos, which hair is lighter overall?', a: ['The first one', 'The second one'], right: 1, why: 'The second photo is a blonde balayage. The first keeps a brown base.' }] } });
    const k = Object.assign(newLesson('task', 'Your own photo'), { task: { photos: 1, mustPass: false }, body: 'Stand near a window with your back to the glass. Ask someone to take one photo of your hair from behind. Add it here with one sentence about the root.' });
    d.modules = [Object.assign(newModule('See it'), { lessons: [v, i] }), Object.assign(newModule('Say it'), { lessons: [t, q, k] })];
    const now = new Date().toISOString(); return { id: 'sample-online', slug: 'looking-at-colour-sample', status: 'live', sample: true, created: now, updated: now, liveAt: now, doc: d, live: clone(d) };
  }
  function load(){ S = read('v1', null); if (!S || S.v !== 1){ S = { v: 1, courses: [sample()], settings: { signer: '', certLine: '' } }; write('v1', S); } S.courses.forEach(c => { fill(c.doc); fill(c.live); }); return S; }
  const persist = () => write('v1', S);
  const ready = Promise.resolve().then(load);
  const all = () => (S || load()).courses, find = k => all().find(c => c.id === k || c.slug === k || c.from === k) || null;
  const lessons = d => (d.modules || []).flatMap(m => m.lessons.map(l => Object.assign({ m }, { l }))), lessonOf = (d, id) => (lessons(d).find(x => x.l.id === id) || {}).l || null;
  const mins = l => l.mins ? +l.mins : l.media && l.media.dur ? l.media.dur / 60 : 0;
  const total = d => { const ls = lessons(d), m = ls.reduce((s, x) => s + mins(x.l), 0); return { modules: (d.modules || []).length, lessons: ls.length, minutes: Math.round(m), length: m >= 90 ? (m / 60).toFixed(1).replace('.0', '') + ' hours' : m >= 1 ? plural(Math.round(m), 'minute') : m ? 'under a minute' : '' }; };
  function create(kind, from){ const now = new Date().toISOString(), c = { id: uid('c'), slug: '', status: 'draft', created: now, updated: now, liveAt: '', doc: blank(kind), live: null }; if (from) Object.assign(c.doc, from.doc || {}), c.from = from.id || ''; S.courses.unshift(c); persist(); return c; }
  function save(c){ c.updated = new Date().toISOString(); const i = S.courses.findIndex(x => x.id === c.id); if (i >= 0) S.courses[i] = c; else S.courses.unshift(c); persist(); return c; }
  const freeSlug = (s, id) => { s = s || 'course'; let n = s, k = 2; while (all().some(c => c.id !== id && c.slug === n) || ['in-salon', 'college', 'short', 'apprenticeship', 'competitions'].includes(n)) n = s + '-' + k++; return n; };
  function duplicate(id){ const c = find(id), d = clone(c.doc), n = create(d.kind); d.modules.forEach(m => { m.id = uid('m'); m.lessons.forEach(l => { l.id = uid('l'); if (l.quiz) l.quiz.q.forEach(q => { q.id = uid('q'); }); }); }); d.title = (d.title || 'Untitled course') + ' (copy)'; d.page.ok = d.seo.ok = false; n.doc = d; return save(n); }
  const remove = id => { S.courses = S.courses.filter(c => c.id !== id); persist(); };
  const media = l => ['video', 'audio', 'pdf'].includes(l.type) ? !!(l.media && (l.media.file || l.media.src)) : l.type === 'image' ? (l.images || []).length > 0 : l.type === 'quiz' ? !!l.quiz.q.length && l.quiz.q.every(q => q.q.trim() && q.a.filter(a => a.trim()).length > 1 && (q.a[q.right] || '').trim()) : !!(l.body || '').trim();
  /* what must be right before publishing, and what is only advice */
  async function checks(c){
    const d = c.doc, ls = lessons(d), o = [], add = (ok, must, text, step, id) => o.push({ ok, must, text, step, id }); const sess = d.kind === 'online' ? [] : (await api().list('sessions')).filter(s => s.courseId === c.id && s.date >= today());
    add(!!d.title.trim(), 1, 'The course has a name', 'basics'); add(!!d.summary.trim(), 1, 'It says in a sentence or two what it is', 'basics'); add(!!d.cover, 1, 'It has a cover picture', 'basics');
    add(ls.length > 0, 1, d.kind === 'salon' ? 'The day is written down in the outline' : 'There is at least one lesson', 'outline'); const un = ls.filter(x => !media(x.l) || !x.l.title.trim());
    if (ls.length) add(!un.length, 1, un.length ? `${plural(un.length, 'lesson')} still empty: ${un.slice(0, 3).map(x => x.l.title || 'no name').join(', ')}` : 'Every lesson has a name and something in it', 'outline', un[0] && un[0].l.id);
    add(!!d.price.type && (d.price.type !== 'once' || d.price.amount > 0), 1, 'You chose a price, free or “ask us”', 'price'); if (d.price.deposit) add(d.price.deposit < d.price.amount, 1, 'The deposit is smaller than the price', 'price');
    if (d.kind !== 'online') add(sess.length > 0, 0, sess.length ? `${plural(sess.length, 'date')} coming up` : 'No date yet. The page will say “dates on request”', 'price'); if (d.access.mode === 'days') add(d.access.days > 0, 1, 'You set how many days students keep it', 'price');
    add(d.page.ok && !!d.page.headline.trim(), 1, d.page.headline ? 'You read and approved the page text' : 'The page has a headline', 'page'); add(d.seo.ok && !!d.seo.title.trim(), 1, 'You approved what Google shows', 'page');
    [['bring', 'What to bring'], ['day', 'How a day goes'], ['wait', 'Who should wait']].forEach(([k, n]) => { const x = d[k]; if (x && x.on && !(k === 'day' && d.kind === 'online') && !(k === 'wait' ? x.text.trim() : pairs(x).length)) add(false, 0, `“${n}” is on but empty, so the page leaves it out`, 'page'); });
    const vids = ls.filter(x => x.l.type === 'video'), nc = vids.filter(x => !x.l.captions); if (vids.length) add(!nc.length, 0, nc.length ? `${plural(nc.length, 'video')} without captions. Some people watch with no sound` : 'Every video has captions', 'outline', nc[0] && nc[0].l.id);
    if (ls.length > 1 && d.price.type === 'once') add(ls.some(x => x.l.free), 0, 'One lesson is open to everyone, so people can try before they pay', 'outline'); if (ls.some(x => x.l.type === 'image' && x.l.images.some(i => !i.alt))) add(false, 0, 'Some pictures have no description for people who can’t see them', 'outline', ls.find(x => x.l.type === 'image' && x.l.images.some(i => !i.alt)).l.id);
    return o;
  }
  async function publish(id, note, by){ const c = find(id), bad = (await checks(c)).filter(x => x.must && !x.ok); if (bad.length) throw new Error(bad[0].text); if (!c.slug) c.slug = freeSlug(slugify(c.doc.title), c.id); c.live = clone(c.doc); c.status = 'live'; c.liveAt = new Date().toISOString(); save(c); await version(c, note || 'Published', by); try { dispatchEvent(new CustomEvent('botanica:course', { detail: { id: c.id, action: 'published' } })); } catch (e) {} return c; }
  const setStatus = (id, s) => { const c = find(id); c.status = s; return save(c); };
  async function version(c, note, by){ const v = { id: uid('v'), courseId: c.id, at: new Date().toISOString(), note: note || '', by: by || '', doc: clone(c.doc) }; await idb('versions', 'readwrite', s => s.put(v)); const vs = await versions(c.id); for (const x of vs.slice(30)) await idb('versions', 'readwrite', s => s.delete(x.id)); return v; }
  const versions = async id => (await idb('versions', 'readonly', s => s.getAll())).filter(v => v.courseId === id).sort((a, b) => a.at < b.at ? 1 : -1);
  async function restore(id, vid, by){ const c = find(id), v = (await versions(id)).find(x => x.id === vid); await version(c, 'Before going back', by); c.doc = fill(clone(v.doc)); return save(c); }
  const refs = (o, set) => { if (o && typeof o === 'object'){ if (typeof o.file === 'string') set.add(o.file); if (Array.isArray(o.photos)) o.photos.forEach(p => typeof p === 'string' && set.add(p)); Object.values(o).forEach(v => refs(v, set)); } return set; };
  async function storage(){ const fs = await files(), used = refs([S.courses, handins(), await idb('versions', 'readonly', s => s.getAll())], new Set()), un = fs.filter(f => !used.has(f.id)), e = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : {}; const ups = await idb('uploads', 'readonly', s => s.getAll());
    return { files: fs.length, bytes: fs.reduce((s, f) => s + f.size, 0), unused: un.map(f => ({ id: f.id, name: f.name, size: f.size })), quota: e.quota || 0, usage: e.usage || 0, unfinished: ups }; }

  /* ================= people: enrolments, access, progress ================= */
  const member = () => MEM() && MEM().current ? MEM().current() : null, same = (e, m) => !!m && (e.memberId === m.id || !!(e.email && m.email && e.email.toLowerCase() === m.email.toLowerCase()));
  const enrolments = async f => { const es = await api().list('enrolments'); return f ? es.filter(f) : es; };
  const dateOf = e => (e.at || e.created || today()).slice(0, 10);
  async function access(c, m){ // screen check only. LIVE: course_access() in supabase/courses.sql
    c = typeof c === 'string' ? find(c) : c; if (!c || !m) return { ok: false, reason: 'signin' };
    const mine = (await enrolments(e => e.courseId === c.id && same(e, m))).sort((a, b) => dateOf(a) < dateOf(b) ? 1 : -1), e = mine.find(x => x.status === 'confirmed') || mine[0]; if (!e) return { ok: false, reason: 'none' };
    if (e.status === 'pending') return { ok: false, reason: 'pending', enrolment: e }; if (e.status !== 'confirmed') return { ok: false, reason: 'ended', enrolment: e };
    const a = (c.live || c.doc).access, until = e.until || (a.mode === 'days' && a.days ? addDays(dateOf(e), +a.days) : ''); if (a.opens && a.opens > today()) return { ok: false, reason: 'soon', opens: a.opens, enrolment: e }; if (until && until < today()) return { ok: false, reason: 'over', until, enrolment: e };
    for (const p of (c.live || c.doc).prereq || []){ const pc = find(p); if (pc && !(await progress(pc.id, m)).complete) return { ok: false, reason: 'prereq', course: pc, enrolment: e }; }
    return { ok: true, enrolment: e, until };
  }
  const P = () => read('progress', {}), pkey = (cid, who) => cid + '|' + who;
  const rec = (cid, who) => Object.assign({ lessons: {}, notes: {}, last: '', started: '', completed: '', cert: null }, P()[pkey(cid, who)] || {});
  function put(cid, who, f){ const all = P(), k = pkey(cid, who), r = rec(cid, who); f(r); if (!r.started) r.started = new Date().toISOString(); all[k] = r; write('progress', all); return r; }
  const attendance = () => read('attendance', {}), setAttendance = (sid, eid, v) => { const a = attendance(); (a[sid] = a[sid] || {})[eid] = v; if (!v) delete a[sid][eid]; write('attendance', a); };
  const handins = () => read('handins', []), putHandin = h => { const a = handins(), i = a.findIndex(x => x.id === h.id); if (i >= 0) a[i] = h; else a.unshift(h); write('handins', a); return h; };
  function isDone(c, l, who, r, e){ r = r || rec(c.id, who); const p = r.lessons[l.id] || {};
    if (l.type === 'task'){ const h = handins().find(x => x.courseId === c.id && x.lessonId === l.id && x.memberId === who); return !!h && (l.task.mustPass ? h.status === 'passed' : h.status !== 'again'); }
    if (l.type === 'day'){ const v = e && (attendance()[e.sessionId] || {})[e.id]; return v === 'here' || v === 'late'; } return !!p.done; }
  function locks(c, d, who, r, e){ // lesson id -> why it is closed
    const o = {}, t0 = e ? dateOf(e) : today(); let before = null; lessons(d).forEach(({ m, l }) => { const open = m.after ? addDays(t0, +m.after) : ''; if (!e && !l.free) o[l.id] = 'Opens when you join the course'; else if (e && open && open > today()) o[l.id] = 'Opens on ' + fmtDate(open); else if (e && d.inOrder && before && !isDone(c, before, who, r, e)) o[l.id] = `Finish “${before.title}” first`; before = l; }); return o; }
  async function progress(k, m, enr){ const c = find(k); m = m || member(); if (!c || !m) return { done: 0, total: 0, pct: 0, complete: false, lessons: {} }; const d = c.live || c.doc, r = rec(c.id, m.id), e = enr || (await enrolments(x => x.courseId === c.id && same(x, m) && x.status === 'confirmed'))[0], ls = lessons(d), n = ls.filter(x => isDone(c, x.l, m.id, r, e)).length;
    return { done: n, total: ls.length, pct: ls.length ? Math.round(n / ls.length * 100) : 0, complete: ls.length > 0 && n === ls.length, lessons: r.lessons, last: r.last, started: r.started, completed: r.completed, cert: r.cert }; }
  async function finish(c, m, e){ const p = await progress(c.id, m, e), d = c.live || c.doc; if (!p.complete) return null; const r = rec(c.id, m.id); if (r.completed && (r.cert || !d.certificate.on)) return r;
    return put(c.id, m.id, x => { x.completed = x.completed || new Date().toISOString(); if (d.certificate.on && !x.cert) x.cert = { no: 'BA-' + new Date().getFullYear() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase().replace(/[O0I1]/g, 'X'), at: today(), name: (e && e.name) || m.name || '', title: d.title }; }); }
  const seatsLeft = async s => { const n = (await enrolments(e => e.sessionId === s.id && !['declined', 'cancelled'].includes(e.status))).length; return Math.max(0, (+s.seats || 0) - n); };
  async function onlineLeft(c){ const d = c.live || c.doc; if (!d.seats) return null; const n = (await enrolments(e => e.courseId === c.id && !['declined', 'cancelled'].includes(e.status))).length; return Math.max(0, d.seats - n); }

  /* ================= joining and paying ================= */
  async function order(o){ // { courseId, sessionId, name, email, phone, startNow } -> { status, enrolment }
    const c = find(o.courseId), d = c && c.live; if (!c || c.status !== 'live' || !d) throw new Error('This course isn’t open right now.');
    const m = member(), email = String(o.email || '').trim(), dup = (await enrolments(e => e.courseId === c.id && (same(e, m) || (e.email || '').toLowerCase() === email.toLowerCase()) && ['confirmed', 'pending'].includes(e.status)))[0];
    if (dup) return { status: 'already', enrolment: dup }; if (d.kind !== 'online' && o.sessionId){ const s = await api().get('sessions', o.sessionId); if (!s || !(await seatsLeft(s))) throw new Error('That date is full. Pick another one.'); } const ol = await onlineLeft(c); if (ol === 0) throw new Error('This course is full.');
    const row = { courseId: c.id, sessionId: o.sessionId || '', name: o.name.trim(), email, phone: o.phone || '', level: '', message: '', created: today(), at: new Date().toISOString(), memberId: m ? m.id : '', source: 'studio', price: 0, paid: 0, paymentId: '', startNow: !!o.startNow, kit: d.bundle && d.bundle.how === 'in' ? 'to give' : '' };
    if (d.price.type === 'ask'){ row.status = 'pending'; return { status: 'asked', enrolment: await api().insert('enrolments', row) }; }
    if (d.price.type === 'once'){ if (!window.BotanicaPay) throw new Error('Payments aren’t loaded on this page.'); const now = d.price.deposit || d.price.amount; row.price = d.price.amount;
      const r = await window.BotanicaPay.checkout({ purpose: 'course', amount: now, description: (d.price.deposit ? 'Deposit: ' : '') + d.title, clientName: row.name, email, clientId: (m && m.clientId) || '', returnUrl: new URL('learn.html?c=' + c.slug, location.href).href });
      if (r.status === 'failed') return { status: 'failed', reason: r.reason }; row.paymentId = r.paymentId; row.paid = r.status === 'paid' ? now : 0; row.status = r.status === 'paid' ? 'confirmed' : 'pending'; } else row.status = 'confirmed';
    const e = await api().insert('enrolments', row); if (row.paymentId && window.BotanicaPay.attach) window.BotanicaPay.attach(row.paymentId, { enrolmentId: e.id, courseId: c.id }); try { dispatchEvent(new CustomEvent('botanica:course', { detail: { id: c.id, action: 'enrolled', enrolment: e.id } })); } catch (x) {} return { status: row.status === 'confirmed' ? 'in' : 'pay-later', enrolment: e };
  }
  function view(id){ const c = find(id); if (!c || c.status !== 'live') return; const s = read('stats', {}), t = today(), x = s[c.id] = s[c.id] || { days: {} }; try { if (sessionStorage.getItem(KP + 'seen.' + c.id)) return; sessionStorage.setItem(KP + 'seen.' + c.id, '1'); } catch (e) {} x.days[t] = (x.days[t] || 0) + 1; write('stats', s); }
  const views = id => Object.values((read('stats', {})[id] || { days: {} }).days).reduce((a, b) => a + b, 0);

  /* ================= words ================= */
  function rich(t){ const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`); return String(t || '').replace(/\r/g, '').split(/\n{2,}/).map(b => { const ls = b.split('\n').filter(x => x.trim()); if (!ls.length) return ''; let h = '', p = [], li = []; const fp = () => { if (p.length) h += '<p>' + p.join('<br>') + '</p>'; p = []; }, fl = () => { if (li.length) h += '<ul>' + li.map(x => '<li>' + x + '</li>').join('') + '</ul>'; li = []; };
    ls.forEach(l => { let m; if ((m = /^#{1,3}\s+(.*)/.exec(l))){ fp(); fl(); h += '<h3>' + inl(m[1]) + '</h3>'; } else if ((m = /^\s*[-*]\s+(.*)/.exec(l))){ fp(); li.push(inl(m[1])); } else { fl(); p.push(inl(l)); } }); fp(); fl(); return h; }).join(''); }
  const priceWord = p => p.type === 'free' ? 'Free' : p.type === 'once' && p.amount > 0 ? eur(p.amount) : p.type === 'ask' ? 'Price on request' : 'Price not set';
  /* First drafts, built only from what the owner typed. No adjectives added, no promises, nothing about results or accreditation. */
  const lc = s => { s = String(s || '').trim().replace(/[.]+$/, ''); return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }, cut = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1); return c.slice(0, c.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '') + '…'; };
  function draft(what, d){ const t = total(d), o = d.outcomes.filter(Boolean), where = d.kind === 'online' ? 'online' : d.kind === 'salon' ? 'in the salon in Swords' : 'online and in the salon in Swords', size_ = t.lessons ? plural(t.lessons, 'lesson') + (t.length && t.minutes ? ', ' + t.length : '') : '';
    if (what === 'summary') return [`${d.title || 'This course'} is taught ${where}.`, o.length ? `You’ll learn to ${o.slice(0, 2).map(lc).join(' and ')}.` : '', size_ ? `It has ${size_}.` : ''].filter(Boolean).join(' ');
    if (what === 'page') return { headline: o[0] ? cut('Learn to ' + lc(o[0]), 70) : cut(d.title, 70), intro: [d.summary.trim(), d.who.trim() ? 'It’s for ' + lc(d.who) + '.' : '', d.access.mode === 'days' && d.access.days && d.kind !== 'salon' ? `You keep the lessons for ${d.access.days} days.` : d.kind !== 'salon' ? 'You keep the lessons, so you can go back to them.' : ''].filter(Boolean).join(' ') };
    if (what === 'seo') return { title: cut(`${d.title}${d.kind === 'online' ? ', online course' : ', Swords'}`, 42), desc: cut([d.summary.trim() || draft('summary', d), size_ && !/lesson/.test(d.summary) ? size_.charAt(0).toUpperCase() + size_.slice(1) + '.' : '', d.price.type === 'free' ? 'Free.' : ''].filter(Boolean).join(' '), 155) };
    return ''; }

  /* ================= landing ================= */
  const pairs = x => x && x.on ? (x.items || []).map(i => [String(i.t || '').trim(), String(i.d || '').trim()]).filter(i => i[0] || i[1]).map(i => i[0] ? i : [i[1], '']) : []; // [[heading, text], ...]
  async function waitFor(d, self){ const w = d.wait; if (!w || !w.on || !w.text.trim()) return null; const c = w.course && find(w.course); let id = '', title = ''; // [text, course id or slug, link words], as academy.js reads it
    if (c && c.id !== self && c.status === 'live' && c.live){ id = c.slug; title = c.live.title; } else if (w.course && !(c && c.id === self)){ const b = await api().get('courses', w.course).catch(() => null); if (b){ id = b.id; title = b.title; } }
    return [w.text.trim(), id, title ? 'Look at ' + title : '']; }
  async function landing(k, o){ o = o || {}; const c = find(k); if (!c) return null; const d = o.draft ? c.doc : c.live; if (!d || (!o.draft && c.status !== 'live')) return null; const A = api(), st = d.teacher ? await A.get('staff', d.teacher).catch(() => null) : null; const ss = d.kind === 'online' ? [] : (await A.list('sessions')).filter(s => s.courseId === c.id && s.date >= today() && !s.sampleDate).sort((a, b) => a.date < b.date ? -1 : 1);
    const t = total(d), pre = (d.prereq || []).map(find).filter(Boolean).map(p => ({ id: p.id, slug: p.slug, title: (p.live || p.doc).title }));
    return { id: c.id, slug: c.slug, status: c.status, sample: !!c.sample, title: d.title, headline: d.page.headline || d.title, intro: d.page.intro || d.summary, summary: d.summary, kind: d.kind, kindLabel: KINDS[d.kind], who: d.who, need: d.need, outcomes: d.outcomes.filter(Boolean), cover: await url(d.cover), coverAlt: (d.cover || {}).alt || '', coverPos: (d.cover || {}).pos || '50% 50%',
      teacher: st ? { id: st.id, name: st.name, role: st.role, photo: st.photo || '', bio: st.bio || '' } : null, modules: d.modules.map(m => ({ title: m.title, after: +m.after || 0, lessons: m.lessons.map(l => ({ id: l.id, title: l.title, type: l.type, typeLabel: TYPES[l.type], free: !!l.free, length: mins(l) ? (l.media && l.media.dur && !l.mins ? clock(l.media.dur) : plural(Math.round(mins(l)), 'min', 'min')) : '' })) })), counts: t,
      price: { type: d.price.type, amount: d.price.amount, deposit: d.price.deposit, label: priceWord(d.price) }, sessions: await Promise.all(ss.map(async s => ({ id: s.id, date: s.date, start: s.start, end: s.end, title: s.title, left: await seatsLeft(s) }))), seatsLeft: await onlineLeft(c), access: d.kind === 'salon' ? '' : d.access.mode === 'days' && d.access.days ? `Yours for ${d.access.days} days` : 'Yours to keep', opens: d.access.opens && d.access.opens > today() ? d.access.opens : '',
      certificate: d.certificate.on, bundle: d.bundle, faq: d.faq.filter(f => f.q && f.a), bring: pairs(d.bring), day: d.kind === 'online' ? [] : pairs(d.day), wait: await waitFor(d, c.id), prereq: pre, seo: d.seo, learnUrl: 'learn.html?c=' + encodeURIComponent(c.slug || c.id) }; }
  function jsonld(L){ const o = { '@context': 'https://schema.org', '@type': 'Course', name: L.title, description: L.seo.desc || L.summary, provider: { '@id': 'https://DOMAIN/#salon' }, inLanguage: 'en-IE' }; if (L.price.type === 'once') o.offers = { '@type': 'Offer', price: (+L.price.amount).toFixed(2), priceCurrency: 'EUR', category: 'Paid' }; if (L.price.type === 'free') o.offers = { '@type': 'Offer', price: '0', priceCurrency: 'EUR', category: 'Free' };
    const inst = L.sessions.map(s => ({ '@type': 'CourseInstance', courseMode: 'Onsite', startDate: s.date + 'T' + s.start, endDate: s.date + 'T' + s.end, location: 'Salon Botanica, Swords' })); if (L.kind !== 'salon' && L.counts.minutes) inst.push({ '@type': 'CourseInstance', courseMode: 'Online', courseWorkload: 'PT' + L.counts.minutes + 'M' }); if (inst.length) o.hasCourseInstance = inst; return o; }
  /* the outline as a stem: one line, a node per lesson. Same drawing in the studio, on the landing page and in the player. */
  const cta = L => L.price.type === 'ask' ? 'Ask about this course' : L.price.type === 'free' ? 'Start the course' : 'Join the course';
  async function renderLanding(el, k, o){ o = o || {}; const L = await landing(k, { draft: o.preview }); if (!L){ el.innerHTML = '<div class="cl"><div class="cl-wrap"><h1>This course isn’t open</h1><p>It may have been taken down. <a href="academy.html">See the academy</a></p></div></div>'; return null; }
    const h = o.preview ? 'h2' : 'h1', dis = o.preview ? 'tabindex="-1" data-preview' : '', facts = [L.kindLabel, L.counts.lessons ? plural(L.counts.lessons, 'lesson') : '', L.counts.minutes ? L.counts.length : '', L.access].filter(Boolean);
    const buy = `<button type="button" class="cl-btn" data-join ${dis}>${cta(L)}</button>`;
    el.innerHTML = `<article class="cl${o.preview ? ' cl-prev' : ''}">
      <header class="cl-hero"><div class="cl-pic">${L.cover ? `<img src="${esc(L.cover)}" alt="${esc(L.coverAlt)}" style="object-position:${esc(L.coverPos)}">` : `<span class="cl-nopic">${o.preview ? 'Your cover picture goes here' : ''}</span>`}</div>
        <div class="cl-intro">${L.sample ? '<p class="cl-sample">Sample course</p>' : ''}${L.headline === L.title && L.title ? '' : `<p class="cl-name">${esc(L.title || 'Course name')}</p>`}<${h} class="cl-h">${esc(L.headline || 'Your headline')}</${h}><p class="cl-lede">${esc(L.intro)}</p><ul class="cl-facts">${facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
        <div class="cl-buy"><p class="cl-price">${esc(L.price.label)}${L.price.deposit ? `<small>${eur(L.price.deposit)} now, the rest in the salon</small>` : ''}</p>${buy}</div>${L.opens ? `<p class="cl-note">Opens on ${fmtDate(L.opens)}.</p>` : ''}${L.seatsLeft != null ? `<p class="cl-note">${L.seatsLeft ? plural(L.seatsLeft, 'place') + ' left' : 'Full'}</p>` : ''}</div></header>
      ${L.outcomes.length ? `<section class="cl-sec"><h2>What you’ll be able to do</h2><ul class="cl-out">${L.outcomes.map(x => `<li>${ic('done')}<span>${esc(x)}</span></li>`).join('')}</ul></section>` : ''}
      ${L.modules.length ? `<section class="cl-sec"><h2>Inside the course</h2><div class="stem">${L.modules.map(m => `<div class="stem-part"><h3>${esc(m.title || 'Lessons')}${m.after ? `<small>opens ${plural(m.after, 'day')} after you join</small>` : ''}</h3><ul>${m.lessons.map(l => `<li><span class="node">${ic(l.type)}</span><span class="t">${l.free && !o.preview && L.slug ? `<a href="${L.learnUrl}&l=${l.id}">${esc(l.title)}</a>` : esc(l.title || 'Lesson')}<small>${esc(l.typeLabel)}${l.length ? ', ' + l.length : ''}</small></span>${l.free ? '<span class="cl-free">Try it</span>' : ''}</li>`).join('')}</ul></div>`).join('')}</div></section>` : ''}
      ${L.sessions.length || L.kind !== 'online' ? `<section class="cl-sec"><h2>Dates</h2>${L.sessions.length ? `<ul class="cl-dates">${L.sessions.map(s => `<li><b>${fmtDate(s.date)}</b><span>${esc(s.start)} to ${esc(s.end)}</span><span>${s.left ? plural(s.left, 'place') + ' left' : 'Full'}</span></li>`).join('')}</ul>` : '<p>Dates on request. Ask and the academy will tell you when the next one is.</p>'}</section>` : ''}
      ${L.day.length ? `<section data-part="day" class="cl-sec"><h2>How a day goes</h2><ol class="cl-day">${L.day.map(([t, x]) => `<li><b>${esc(t)}</b>${x ? `<span>${esc(x)}</span>` : ''}</li>`).join('')}</ol></section>` : ''}
      ${L.bring.length ? `<section data-part="bring" class="cl-sec"><h2>${L.kind === 'online' ? 'What to have ready' : 'What to bring'}</h2><ul class="cl-day bag">${L.bring.map(([t, x]) => `<li><b>${esc(t)}</b>${x ? `<span>${esc(x)}</span>` : ''}</li>`).join('')}</ul></section>` : ''}
      ${L.wait ? `<section data-part="wait" class="cl-sec"><h2>Wait a while if</h2><div><p>${esc(L.wait[0])}</p>${L.wait[1] ? `<p><a href="course.html?id=${encodeURIComponent(L.wait[1])}" ${dis}>${esc(L.wait[2])}</a></p>` : ''}</div></section>` : ''}
      ${L.who || L.need || L.prereq.length ? `<section class="cl-sec cl-two">${L.who ? `<div><h2>Who it’s for</h2><p>${esc(L.who)}</p></div>` : ''}${L.need || L.prereq.length ? `<div><h2>What you need</h2>${L.need ? `<p>${esc(L.need)}</p>` : ''}${L.prereq.length ? `<p>Finish first: ${L.prereq.map(p => esc(p.title)).join(', ')}.</p>` : ''}</div>` : ''}</section>` : ''}
      ${L.teacher ? `<section class="cl-sec cl-teach"><h2>Your teacher</h2><div>${L.teacher.photo ? `<img src="${esc(L.teacher.photo)}" alt="${esc(L.teacher.name)}">` : ''}<p><b>${esc(L.teacher.name)}</b>${esc(L.teacher.role)}<br><a href="stylist.html?id=${esc(L.teacher.id)}" ${dis}>See ${esc(L.teacher.name.split(' ')[0])}’s page</a></p></div></section>` : ''}
      ${L.certificate || L.bundle ? `<section class="cl-sec cl-two">${L.certificate ? '<div><h2>Certificate</h2><p>A Botanica Academy certificate when you finish. It shows you completed this course. It isn’t a state or accredited qualification.</p></div>' : ''}${L.bundle ? `<div><h2>${L.bundle.how === 'in' ? 'Your kit' : 'Goes with it'}</h2><p>${L.bundle.how === 'in' ? `<b>${esc(L.bundle.name)}</b> is included in the price. Collect it at the salon.` : `<a href="${esc(L.bundle.url)}" ${dis}>${esc(L.bundle.name)}</a> from the shop. You don’t have to buy it to take the course.`}</p></div>` : ''}</section>` : ''}
      ${L.faq.length ? `<section class="cl-sec"><h2>Questions</h2>${L.faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>` : ''}
      <div class="cl-bar"><span><b>${esc(L.title)}</b>${esc(L.price.label)}</span>${buy}</div></article>`;
    if (!o.preview){ el.querySelectorAll('[data-join]').forEach(b => { b.onclick = () => enrol(L.id, o); }); view(L.id); } else el.querySelectorAll('[data-preview]').forEach(b => { b.onclick = e => e.preventDefault(); });
    return L; }
  /* the join window: date, name, email, then BotanicaPay's own checkout */
  async function enrol(k, o){ o = o || {}; const L = await landing(k); if (!L) return; const m = member(), acc = m ? await access(find(L.id), m) : null; if (acc && acc.ok){ location.href = L.learnUrl; return; }
    let g = document.getElementById('clJoin'); if (g) g.remove(); g = document.createElement('dialog'); g.id = 'clJoin'; g.className = 'cl-dialog'; g.setAttribute('aria-labelledby', 'cljT'); document.body.appendChild(g); const paid = L.price.type === 'once', now = L.price.deposit || L.price.amount, waiver = paid && L.kind !== 'salon';
    const done = (t, p, link) => { g.innerHTML = `<div class="cl-form"><h2 id="cljT" tabindex="-1">${t}</h2><p>${p}</p><div class="cl-acts">${link || ''}<button type="button" class="cl-btn ghost" data-x>Close</button></div></div>`; g.querySelector('[data-x]').onclick = () => { g.close(); o.onDone && o.onDone(); }; g.querySelector('h2').focus(); };
    g.innerHTML = `<form class="cl-form" novalidate><h2 id="cljT">${cta(L)}</h2><p>${esc(L.title)}. ${esc(L.price.label)}${L.price.deposit ? `, ${eur(L.price.deposit)} now` : ''}.</p>
      ${L.sessions.length ? `<fieldset><legend>Pick a date</legend>${L.sessions.map(s => `<label class="cl-opt"><input type="radio" name="s" value="${s.id}" ${s.left ? '' : 'disabled'}><span><b>${fmtDate(s.date)}</b>${esc(s.start)} to ${esc(s.end)}, ${s.left ? plural(s.left, 'place') + ' left' : 'full'}</span></label>`).join('')}</fieldset>` : ''}
      <label class="cl-f"><span>Your name${L.certificate ? ', as it should be on the certificate' : ''}</span><input name="name" autocomplete="name" value="${esc(m && m.name || '')}"></label><label class="cl-f"><span>Email${L.kind === 'salon' ? '' : '. You sign in with it to open the lessons'}</span><input name="email" type="email" autocomplete="email" value="${esc(m && m.email || '')}"></label>
      ${waiver ? '<label class="cl-opt"><input type="checkbox" name="w"><span>Open the lessons for me straight away. I understand that this ends my 14-day right to cancel an online purchase.</span></label>' : ''}<p class="cl-err" role="alert"></p>
      <div class="cl-acts"><button type="submit" class="cl-btn">${paid ? 'Pay ' + eur(now) : L.price.type === 'ask' ? 'Send my question' : 'Start'}</button><button type="button" class="cl-btn ghost" data-x>Not now</button></div></form>`;
    g.querySelector('[data-x]').onclick = () => g.close(); const f = g.querySelector('form'), err = t => { f.querySelector('.cl-err').textContent = t; };
    f.oninput = () => err(''); f.onsubmit = async ev => { ev.preventDefault(); const v = new FormData(f), name = String(v.get('name')).trim(), email = String(v.get('email')).trim(); err(''); if (L.sessions.length && !v.get('s')) return err('Pick a date first.'); if (!name) return f.name.focus(), err('Type your name.'); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return f.email.focus(), err('That email doesn’t look complete.'); if (waiver && !v.get('w')) return err('Tick the box to open the lessons now. If you’d rather keep the 14 days, call the salon on 01 559 0783.');
      const b = f.querySelector('[type=submit]'); b.disabled = true; g.close();
      try { const r = await order({ courseId: L.id, sessionId: v.get('s') || '', name, email, startNow: !!v.get('w') }); g.showModal(); const go = `<a class="cl-btn" href="${L.learnUrl}">Open the course</a>`;
        if (r.status === 'failed'){ b.disabled = false; return err(r.reason === 'cancelled' ? 'You closed the payment. Nothing was taken.' : 'The payment didn’t go through: ' + r.reason + '. Nothing was taken.'); }
        if (r.status === 'already') return done('You’re already on this course', r.enrolment.status === 'pending' ? 'The academy still has to confirm your place.' : 'Open it with the same email.', go); if (r.status === 'asked') return done('The academy has your question', 'They’ll write to ' + esc(email) + '. Nothing is booked yet.'); if (r.status === 'pay-later') return done('Your place is noted', 'It’s confirmed once you’ve paid in the salon.');
        done('You’re in', L.kind === 'salon' ? 'See you in the salon.' : member() ? 'Your lessons are ready.' : `Sign in with ${esc(email)} and your lessons are there.`, L.kind === 'salon' && !L.counts.lessons ? '' : go);
      } catch (x){ g.showModal(); b.disabled = false; err(x.message); } };
    g.addEventListener('close', () => { if (!g.innerHTML.includes('<form') ) g.remove(); }); g.showModal(); }

  /* ================= certificate: drawn once, used on screen, in print and as a picture ================= */
  async function certificate(o){ try { await Promise.all(['400 90px "Instrument Serif"', 'italic 400 90px "Instrument Serif"', '400 26px Inter', '500 26px Inter'].map(f => document.fonts.load(f, 'Aé'))); } catch (e) {}
    const W = 2000, H = 1414, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), INK = '#16201A', SAGE = '#4F6B57', BR = '#B8893A'; x.fillStyle = '#F4F0E7'; x.fillRect(0, 0, W, H);
    const leaf = (px, py, r, s, col, a) => { x.save(); x.translate(px, py); x.rotate(r); x.scale(s, s); x.globalAlpha = a; x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-34, -46, -30, -120, 0, -176); x.bezierCurveTo(30, -120, 34, -46, 0, 0); x.fill(); x.globalAlpha = a * .9; x.strokeStyle = '#F4F0E7'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, -6); x.lineTo(0, -160); x.stroke(); x.restore(); };
    // a branch down the left side, one pair of leaves per part of the course
    x.strokeStyle = SAGE; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(250, H + 20); x.bezierCurveTo(190, 1060, 300, 720, 220, 300); x.stroke(); const n = Math.max(4, Math.min(8, o.parts || 5)); for (let i = 0; i < n; i++){ const t = i / (n - 1), y = 1240 - t * 880, px = 232 + Math.sin(t * 3.6 + .6) * 22; leaf(px, y, -1.05 + t * .25, 1.05 - t * .3, i % 2 ? '#7F9B84' : SAGE, .95); leaf(px, y - 46, 1.0 - t * .2, 1 - t * .3, i % 2 ? SAGE : '#7F9B84', .95); } leaf(219, 312, -.05, .8, SAGE, 1);
    const X = 560, fit = (t, max, sz, st) => { do { x.font = `${st || ''} 400 ${sz}px "Instrument Serif"`; sz -= 4; } while (x.measureText(t).width > max && sz > 40); };
    x.fillStyle = INK; x.font = 'italic 400 58px "Instrument Serif"'; x.fillText('Botanica Academy', X, 250); x.fillStyle = BR; x.fillRect(X, 286, 120, 3); x.fillStyle = SAGE; x.font = '400 32px Inter'; x.fillText('This is to say that', X, 460); x.fillStyle = INK; fit(o.name || 'Student name', 1260, 150, 'italic'); x.fillText(o.name || 'Student name', X, 610); x.fillStyle = SAGE; x.font = '400 32px Inter'; x.fillText('finished every part of', X, 710);
    x.fillStyle = INK; const words = String(o.title || 'Course name').split(' '); x.font = '400 92px "Instrument Serif"'; let ln = '', y = 825; words.forEach(w => { if (x.measureText(ln + w).width > 1260 && ln){ x.fillText(ln.trim(), X, y); y += 96; ln = ''; } ln += w + ' '; }); x.fillText(ln.trim(), X, y);
    x.fillStyle = SAGE; x.font = '400 30px Inter'; x.fillText(o.line || S.settings.certLine || '', X, y + 74); x.strokeStyle = 'rgba(22,32,26,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(X, 1190); x.lineTo(X + 460, 1190); x.moveTo(X + 620, 1190); x.lineTo(X + 1000, 1190); x.stroke(); x.fillStyle = INK; x.font = '500 28px Inter'; x.fillText(o.signer || S.settings.signer || 'Signed at the salon', X, 1236); x.fillText(fmtDate(o.at || today()), X + 620, 1236);
    x.fillStyle = '#4B564E'; x.font = '400 23px Inter'; x.fillText(`${o.no ? 'Certificate ' + o.no + '. ' : ''}Salon Botanica, North Street, Swords. Shows completion. Not an accredited qualification.`, X, 1320); if (o.sample){ x.save(); x.translate(W - 110, H - 90); x.textAlign = 'right'; x.fillStyle = BR; x.font = 'italic 400 54px "Instrument Serif"'; x.fillText('Sample', 0, 0); x.restore(); } return c; }

  /* a message for a student: goes to Notifications as a draft. Nothing is ever sent from here. */
  function draftMessage(o){ const k = 'botanica.notify.drafts'; let a = []; try { a = JSON.parse(localStorage.getItem(k)) || []; } catch (e) {} const n = { id: uid('cd'), kind: 'course', enrolmentId: o.enrolmentId, courseId: o.courseId, name: o.name, email: o.email || '', phone: o.phone || '', text: o.text, about: o.about || 'Course message', channel: 'email', created: new Date().toISOString(), status: 'draft' }; a.unshift(n); localStorage.setItem(k, JSON.stringify(a.slice(0, 200))); return n; }
  const drafts = () => { try { return (JSON.parse(localStorage.getItem('botanica.notify.drafts')) || []).filter(n => n.kind === 'course'); } catch (e) { return []; } };

  window.BotanicaCourses = { ready, list: o => clone(all().filter(c => (o && o.all) || c.status === 'live')).map(c => o && o.all ? c : { id: c.id, slug: c.slug, title: c.live.title, summary: c.live.summary, kind: c.live.kind, kindLabel: KINDS[c.live.kind], price: priceWord(c.live.price), sample: !!c.sample, counts: total(c.live), learnUrl: 'learn.html?c=' + encodeURIComponent(c.slug) }), get: k => { const c = find(k); return c ? clone(c) : null; }, landing, renderLanding, enrol, order, access, progress, view, views, jsonld,
    KINDS, TYPES, LIMITS, find, all, create, save, duplicate, remove, blank, newLesson, newModule, lessons, lessonOf, total, mins, media, checks, publish, setStatus, version, versions, restore, storage, slugify, freeSlug, settings: () => S.settings, saveSettings: p => { Object.assign(S.settings, p); persist(); },
    url, saveBlob, fileGet, fileDel, files, checkFile, plan, titleFrom, srt2vtt, upload, dropParts, frame, photo, member, same, enrolments, rec, put, isDone, locks, finish, handins, putHandin, attendance, setAttendance, seatsLeft, dateOf, draft, draftMessage, drafts, rich, priceWord, certificate,
    util: { esc, uid, clone, today, addDays, fmtDate, eur, size, clock, plural, ic }, reload: load,
    async reset(){ Object.keys(localStorage).filter(k => k.startsWith(KP)).forEach(k => localStorage.removeItem(k)); for (const s of ['files', 'parts', 'uploads', 'versions']) await idb(s, 'readwrite', x => x.clear()); urls.clear(); load(); } };
})();
