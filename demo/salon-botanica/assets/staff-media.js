/* Salon Botanica: short staff clips (v13 demo). Self-contained: brings its own styles.
   window.BotanicaStaffMedia
     .get(staffId, kind)          Promise -> { staffId, kind, url, poster, type, isVideo, hasSound, seconds, size, name, caption, updated } or null
     .set(staffId, kind, file)    Promise -> the same object. Rejects with a readable Error (type, size, length). Replaces the old clip.
                                  Optional 4th argument { caption, poster(Blob) }. set(id, kind, null, { caption }) edits the caption only.
     .remove(staffId, kind)       Promise -> true
     .render(el, staffId, kind)   Promise -> 'clip' | 'photo' | 'monogram'. Fills el and keeps it current when the clip changes.
   kind: 'welcome' (a short hello) or 'explain' (how I can help you).
   Files: GIF, MP4 or WebM, up to 20 MB and 20 seconds (.LIMITS). The type is read from the file itself, not from its name.
   Playback: muted and looped, plays only while on screen, pause button, sound button when the video has sound, caption text,
   poster frame. Reduced motion shows the poster until the visitor presses play. No clip: the staff photo, then the monogram.
   Event: window "botanica:staffmedia" { staffId, kind, action: 'set' | 'remove' }.
   DEMO: files live in this browser only (IndexedDB "botanica-staff-media").
   LIVE (Supabase Storage): public bucket "staff-media", path {staffId}/{kind}.{ext} and {staffId}/{kind}.jpg for the poster;
     table staff_media(staff_id, kind, path, poster_path, mime, seconds, has_sound, caption, updated_at, primary key (staff_id, kind)).
     Policies: anyone may read; insert, update and delete only when is_staff(). Set the bucket's file_size_limit to 20 MB and
     allowed_mime_types to image/gif, video/mp4, video/webm, image/jpeg. Replace db() below; the public functions stay the same.
     Staff should agree in writing to their clip being public, and it must come down when they leave. */
(function(){
  'use strict';
  if (window.BotanicaStaffMedia) return;
  const LIMITS = { bytes: 20 * 1024 * 1024, seconds: 20, types: ['image/gif', 'video/mp4', 'video/webm'] }, KINDS = ['welcome', 'explain'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = () => !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keyOf = (id, kind) => { if (!id) throw new Error('Choose a staff member first.'); if (!KINDS.includes(kind)) throw new Error('Clip kind must be "welcome" or "explain".'); return id + '/' + kind; };

  /* ---------- storage ---------- */
  let DB = null;
  const db = () => DB || (DB = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('This browser cannot store clips.'));
    const r = indexedDB.open('botanica-staff-media', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('clips'); r.onsuccess = () => res(r.result);
    r.onerror = () => { DB = null; rej(new Error('This browser is blocking storage, so the clip cannot be saved.')); };
  }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('clips', mode), q = fn(t.objectStore('clips')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(new Error(t.error && t.error.name === 'QuotaExceededError' ? 'There is no room left for this clip. Remove another clip first.' : 'The clip could not be saved.')); }); };

  /* ---------- reading the file ---------- */
  async function sniff(file){
    const b = new Uint8Array(await file.slice(0, 16).arrayBuffer()), s = String.fromCharCode(...b);
    if (/^GIF8[79]a/.test(s)) return 'image/gif';
    if (s.slice(4, 8) === 'ftyp' && s.slice(8, 10) !== 'qt') return 'video/mp4';
    if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'video/webm';
    return '';
  }
  // Walks the GIF blocks and adds up the frame delays.
  function gifSeconds(b){
    let p = 13 + (b[10] & 0x80 ? 3 * (2 << (b[10] & 7)) : 0), t = 0;
    const skip = () => { while (p < b.length && b[p]) p += b[p] + 1; p++; };
    while (p < b.length){
      if (b[p] === 0x21){ if (b[p + 1] === 0xF9){ const d = b[p + 4] | b[p + 5] << 8; t += d < 2 ? 10 : d; } p += 2; skip(); }
      else if (b[p] === 0x2C){ const f = b[p + 9]; p += 10 + (f & 0x80 ? 3 * (2 << (f & 7)) : 0) + 1; skip(); }
      else break;
    }
    return t / 100;
  }
  const still = (src, w, h) => new Promise(res => { const s = Math.min(1, 900 / Math.max(w, h, 1)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); try { c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.toBlob(res, 'image/jpeg', .84); } catch (e) { res(null); } });
  const once = (el, ev, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('That clip could not be read. Export it again as MP4 and try once more.')), ms || 15000); el.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); el.addEventListener('error', () => { clearTimeout(t); rej(new Error('That clip could not be opened in this browser. MP4 (H.264) works everywhere.')); }, { once: true }); });
  async function readVideo(url){
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const meta = once(v, 'loadeddata'); v.src = url; await meta;
    let sec = v.duration;
    if (!isFinite(sec)){ const p = once(v, 'durationchange', 6000).catch(() => {}); v.currentTime = 1e7; await p; sec = v.duration; }  // screen-recorded WebM has no length in its header
    const at = once(v, 'seeked', 6000).catch(() => {}); v.currentTime = Math.min(.4, (isFinite(sec) ? sec : 1) / 4); await at;
    const poster = await still(v, v.videoWidth, v.videoHeight);
    const hasSound = v.mozHasAudio != null ? v.mozHasAudio : v.audioTracks ? v.audioTracks.length > 0 : v.webkitAudioDecodedByteCount != null ? v.webkitAudioDecodedByteCount > 0 : true;
    v.removeAttribute('src'); v.load(); return { seconds: sec, poster, hasSound };
  }
  async function readGif(file, url){
    const im = new Image(), l = once(im, 'load'); im.src = url; await l;
    return { seconds: gifSeconds(new Uint8Array(await file.arrayBuffer())), poster: await still(im, im.naturalWidth, im.naturalHeight), hasSound: false };
  }

  /* ---------- public data functions ---------- */
  const URLS = new Map();
  const drop = k => { const u = URLS.get(k); if (u){ URLS.delete(k); setTimeout(() => { URL.revokeObjectURL(u.url); if (u.poster) URL.revokeObjectURL(u.poster); }, 4000); } };
  function expose(k, r){
    if (!r) return null;
    let u = URLS.get(k); if (!u || u.at !== r.updated){ drop(k); u = { at: r.updated, url: URL.createObjectURL(r.file), poster: r.poster ? URL.createObjectURL(r.poster) : '' }; URLS.set(k, u); }
    return { staffId: r.staffId, kind: r.kind, url: u.url, poster: u.poster, type: r.type, isVideo: r.type !== 'image/gif', hasSound: !!r.hasSound, seconds: r.seconds, size: r.file.size, name: r.name, caption: r.caption || '', updated: r.updated };
  }
  async function get(staffId, kind){ const k = keyOf(staffId, kind); try { return expose(k, await tx('readonly', s => s.get(k))); } catch (e) { return null; } }
  async function set(staffId, kind, file, opt){
    const k = keyOf(staffId, kind), old = await tx('readonly', s => s.get(k)); opt = opt || {};
    let r;
    if (!file){
      if (!old) throw new Error('Choose a clip first.');
      r = Object.assign({}, old);
    } else {
      if (file.size > LIMITS.bytes) throw new Error(`That clip is ${(file.size / 1048576).toFixed(1)} MB. The limit is 20 MB, so trim it or export it smaller.`);
      const type = await sniff(file); if (!type) throw new Error('Use a GIF, MP4 or WebM clip. If it came from an iPhone as MOV, export it as MP4 first.');
      const blob = new Blob([file], { type }), url = URL.createObjectURL(blob); let m;
      try { m = type === 'image/gif' ? await readGif(blob, url) : await readVideo(url); } finally { URL.revokeObjectURL(url); }
      if (!isFinite(m.seconds)) throw new Error('We could not read how long that clip is. Export it as MP4 and try again.');
      if (m.seconds > LIMITS.seconds + .25) throw new Error(`That clip runs ${Math.round(m.seconds)} seconds. Keep it to 20 seconds or less.`);
      r = { staffId, kind, file: blob, type, name: file.name || kind, seconds: Math.round(m.seconds * 10) / 10, hasSound: m.hasSound, poster: m.poster, caption: old ? old.caption : '' };
    }
    if (opt.caption != null) r.caption = String(opt.caption).trim().slice(0, 240);
    if (opt.poster) r.poster = opt.poster;
    r.updated = new Date().toISOString(); await tx('readwrite', s => s.put(r, k)); tell(staffId, kind, 'set'); return expose(k, r);
  }
  async function remove(staffId, kind){ const k = keyOf(staffId, kind); await tx('readwrite', s => s.delete(k)); drop(k); tell(staffId, kind, 'remove'); return true; }

  /* ---------- drawing ---------- */
  const CSS = `.bsm{position:relative;margin:0;container-type:inline-size}.bsm-f{position:relative;aspect-ratio:4/5;overflow:hidden;border-radius:3px;background:#d5ddd0}
.bsm-f>img,.bsm-f>video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.bsm-f [hidden]{display:none}
.bsm-c{position:absolute;right:8px;bottom:8px;display:flex;gap:6px}.bsm-c button{width:44px;height:44px;border-radius:50%;border:1px solid rgba(241,238,230,.6);background:rgba(14,21,18,.55);color:#F1EEE6;display:grid;place-items:center;cursor:pointer;padding:0;transition:background-color .2s,transform .12s}
.bsm-c button:hover{background:rgba(14,21,18,.8)}.bsm-c button:active{transform:scale(.94)}.bsm-c button:focus-visible{outline:2px solid #D2A65A;outline-offset:2px}.bsm-c svg{width:18px;height:18px}
.bsm figcaption{margin-top:8px;font-size:14px;line-height:1.45;color:inherit}.bsm-still .portrait{width:100%}
@container (max-width:150px){.bsm-c{right:4px;bottom:4px}.bsm-c button{width:32px;height:32px}.bsm-c [data-snd]{display:none}}`;
  function style(){ if (document.getElementById('bsm-css')) return; const s = document.createElement('style'); s.id = 'bsm-css'; s.textContent = CSS; document.head.appendChild(s); }
  const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = { pause: ic('<path d="M9 6v12M15 6v12"/>'), play: ic('<path d="M9 6l9 6-9 6z"/>'), off: ic('<path d="M5 10v4h3l4 4V6l-4 4zM16 10l4 4M20 10l-4 4"/>'), on: ic('<path d="M5 10v4h3l4 4V6l-4 4zM16 9.5a4 4 0 0 1 0 5M18.5 7a7.5 7.5 0 0 1 0 10"/>') };
  const LIVE = new Set();
  const nameOf = async id => { try { return window.SBAPI ? await SBAPI.get('staff', id) : null; } catch (e) { return null; } };
  async function draw(it){
    const { el, staffId, kind } = it, run = (it.run = (it.run || 0) + 1);
    const [m, st] = await Promise.all([get(staffId, kind), nameOf(staffId)]); if (it.run !== run) return it.out;
    if (it.io){ it.io.disconnect(); it.io = null; }
    const name = st ? st.name : 'our stylist';
    if (!m){
      el.innerHTML = `<div class="bsm bsm-still">${st && window.SBAPI && SBAPI.portrait ? SBAPI.portrait(st, { caption: false }) : ''}</div>`;
      return (it.out = st && st.photo ? 'photo' : 'monogram');
    }
    const label = kind === 'welcome' ? `${name} says hello` : `${name} explains how a visit works`;
    el.innerHTML = `<figure class="bsm"><div class="bsm-f">${m.poster ? `<img class="bsm-p" src="${m.poster}" alt="${esc(label)}">` : ''}${m.isVideo ? `<video src="${m.url}" ${m.poster ? `poster="${m.poster}"` : ''} muted loop playsinline preload="metadata" aria-label="${esc(label)}" hidden></video>` : `<img class="bsm-g" alt="${esc(label)}" hidden>`}
      <div class="bsm-c">${m.isVideo && m.hasSound ? `<button type="button" data-snd aria-label="Turn sound on">${I.off}</button>` : ''}<button type="button" data-pp></button></div></div>${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`;
    const f = el.querySelector('.bsm-f'), v = f.querySelector('video'), g = f.querySelector('.bsm-g'), p = f.querySelector('.bsm-p'), pp = f.querySelector('[data-pp]'), snd = f.querySelector('[data-snd]');
    let want = !RM(), seen = false, on = null;
    const apply = () => {
      const play = want && seen; if (play === on) return; on = play;
      if (v){ if (play){ v.hidden = false; const r = v.play(); if (r) r.catch(() => { want = false; on = null; label2(); }); } else v.pause(); }
      else if (g){ if (play && !g.src) g.src = m.url; g.hidden = !play; }
      if (p) p.hidden = v ? !v.hidden : play;
    };
    const label2 = () => { pp.innerHTML = want ? I.pause : I.play; pp.setAttribute('aria-label', (want ? 'Pause ' : 'Play ') + (m.isVideo ? 'video' : 'clip')); };
    pp.onclick = () => { want = !want; seen = true; label2(); apply(); };
    if (snd) snd.onclick = () => { v.muted = !v.muted; if (!v.muted){ want = true; seen = true; label2(); apply(); } snd.innerHTML = v.muted ? I.off : I.on; snd.setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off'); };
    label2();
    if ('IntersectionObserver' in window){ it.io = new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; apply(); }, { threshold: .35 }); it.io.observe(f); } else { seen = true; apply(); }
    return (it.out = 'clip');
  }
  function render(el, staffId, kind){
    keyOf(staffId, kind); style(); LIVE.forEach(x => { if (x.el === el || !x.el.isConnected && x.drawn){ if (x.io) x.io.disconnect(); LIVE.delete(x); } });
    const it = { el, staffId, kind }; LIVE.add(it); return draw(it).then(r => { it.drawn = true; return r; });
  }
  function tell(staffId, kind, action){ LIVE.forEach(x => { if (x.staffId === staffId && x.kind === kind) draw(x); }); try { dispatchEvent(new CustomEvent('botanica:staffmedia', { detail: { staffId, kind, action } })); } catch (e) {} }

  window.BotanicaStaffMedia = { get, set, remove, render, LIMITS, KINDS };
})();
