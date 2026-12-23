/* Botanica desk photos (v14, additive). Loaded by desk-fx.js on owner pages; styles in desk.css ("v14 photos").
   1. One portrait treatment (CSS): 4:5 cards and round faces, face-centred crop, even light and warmth, soft sage backdrop, thin brass ring.
   2. Low-resolution originals are shown smaller (a framed round face inside the card), never stretched or blurred.
   3. Staff upload: a cropper with a face guide, pan and zoom, light and warmth, "tidy background", and a warning when a photo
      is too small. Save hands the cropped 4:5 JPEG to the normal upload (dashboard.js), so storage and the site work as before.
   4. Real salon photos (assets/media/demo-content/, private demo content collected 22 Dec 2026, not yet approved by the salon)
      for the Overview scene, empty states and the service category headers.
   5. Monogram fallback: an intentional sage-and-brass initial instead of a placeholder. */
(function(){
  'use strict';
  if (window.DeskPhotos) return;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const ME = (document.querySelector('script[src$="desk-photos.js"]') || {}).src || location.href.replace(/[^/]*$/, 'assets/desk-photos.js');
  const PH = f => new URL('media/demo-content/' + f, ME).href;
  const page = document.body.dataset.page || '';
  const MIN_W = 640, MIN_H = 800;
  const say = m => { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 3200); };
  document.documentElement.style.setProperty('--fx-scene', `url("${PH('interior-stations-lamps.jpg')}")`);
  document.documentElement.style.setProperty('--fx-empty', `url("${PH('interior-roses.jpg')}")`);

  /* ---------- 2 + 5. portraits: low-res and monograms ---------- */
  function sizeCheck(img){
    const p = img.closest('.portrait'); if (!p) return;
    const go = () => { const w = p.getBoundingClientRect().width, need = w * Math.min(window.devicePixelRatio || 1, 1.5) * .9;
      p.classList.toggle('fx-lowres', !!img.naturalWidth && (img.naturalWidth < need || avatar(img)));
      if (p.classList.contains('fx-lowres')){ const d = Math.min(img.naturalWidth, img.naturalHeight, w * .72); p.style.setProperty('--fx-d', Math.round(d) + 'px'); } };
    img.complete ? go() : img.addEventListener('load', go, { once: true });
  }
  // a small social avatar saved into a bigger file (dark, flat corners from a circle crop): treat as low resolution
  function avatar(img){
    try { const c = document.createElement('canvas'); c.width = 32; c.height = 40; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 40);
      const px = [[0, 0], [31, 0], [0, 39], [31, 39]].map(([a, b]) => x.getImageData(a, b, 1, 1).data), dark = px.filter(d => d[0] + d[1] + d[2] < 70).length;
      return dark >= 3; } catch (e) { return false; }
  }
  function portraits(root){
    $$('.portrait img:not([data-fxp])', root).forEach(i => { i.dataset.fxp = 1; sizeCheck(i); });
    $$('.portrait-mono:not(.fx-mono)', root).forEach(m => m.classList.add('fx-mono'));
    $$('.dk-face img:not([data-fxp])', root).forEach(i => { i.dataset.fxp = 1; const go = () => { if (i.naturalWidth && i.naturalWidth < 120) i.closest('.dk-face').classList.add('fx-soft'); }; i.complete ? go() : i.addEventListener('load', go, { once: true }); });
  }

  /* ---------- 4. real photos ---------- */
  const CAT_PH = { Colour: 'hair-result-10.jpg', 'Highlights & balayage': 'hair-result-01.jpg', Cutting: 'interior-05-team-at-work.jpg', 'Styling & upstyles': 'hair-result-03.jpg', Treatments: 'products-metal-detox.jpg', 'Add-ons': 'interior-mirrors-sun.jpg' };
  function scenes(){
    const h = $('#view .ov-hello'); if (h && !h.classList.contains('fx-scene')) h.classList.add('fx-scene');
    if (page === 'dashboard' && /services/.test(location.hash)) $$('#view > .panel > h2').forEach(h2 => {
      if (h2.querySelector('.fx-svc-ph')) return; const name = (h2.firstChild && h2.firstChild.textContent || '').trim(), f = CAT_PH[name]; if (!f) return;
      h2.insertAdjacentHTML('afterbegin', `<span class="fx-svc-ph" style="background-image:url('${PH(f)}')" aria-hidden="true"></span>`); h2.classList.add('fx-svc-h'); });
  }

  /* ---------- 3. cropper ---------- */
  let dlg = null, src = null, st = null, input = null;
  function build(){
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.id = 'fxCrop'; dlg.className = 'modal fx-crop'; dlg.setAttribute('aria-labelledby', 'fxCropH');
    dlg.innerHTML = `<form method="dialog"><h2 id="fxCropH">Frame the photo</h2>
      <p class="fx-crop-tip">Drag to place the face inside the oval: eyes on the line, a little space above the head. Shoulders up works best.</p>
      <p class="fx-crop-warn" role="alert" hidden></p>
      <div class="fx-crop-body"><div class="fx-crop-stage"><canvas width="320" height="400" aria-label="Photo preview, drag to move"></canvas>
        <svg class="fx-crop-guide" viewBox="0 0 320 400" aria-hidden="true"><defs><mask id="fxCm"><rect width="320" height="400" fill="#fff"/><ellipse cx="160" cy="168" rx="82" ry="104" fill="#000"/></mask></defs>
          <rect width="320" height="400" fill="rgba(14,21,18,.35)" mask="url(#fxCm)"/><ellipse cx="160" cy="168" rx="82" ry="104" fill="none" stroke="#D2A65A" stroke-width="1.5" stroke-dasharray="5 5"/><line x1="104" x2="216" y1="150" y2="150" stroke="#D2A65A" stroke-width="1" opacity=".7"/></svg></div>
        <div class="fx-crop-ctl">
          <label>Zoom <input type="range" min="100" max="300" value="100" data-crop="zoom"></label>
          <label>Light <input type="range" min="-20" max="30" value="0" data-crop="light"></label>
          <label>Warmth <input type="range" min="-10" max="20" value="4" data-crop="warm"></label>
          <label class="fx-chk"><input type="checkbox" data-crop="tidy"> Tidy background <small>soft sage around the edges</small></label>
          <small class="fx-crop-size"></small></div></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-crop="cancel">Cancel</button><button type="button" class="dbtn pri" data-crop="save">Save photo</button></div></div></form>`;
    document.body.appendChild(dlg);
    const cv = $('canvas', dlg);
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ox: st.ox, oy: st.oy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; const k = 320 / cv.getBoundingClientRect().width; st.ox = drag.ox + (e.clientX - drag.x) * k; st.oy = drag.oy + (e.clientY - drag.y) * k; draw(cv, 1); });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('keydown', e => { const m = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key]; if (!m) return; e.preventDefault(); st.ox += m[0]; st.oy += m[1]; draw(cv, 1); });
    cv.tabIndex = 0;
    dlg.addEventListener('input', e => { const k = e.target.dataset.crop; if (!k) return; st[k] = +e.target.value; draw(cv, 1); });
    dlg.addEventListener('change', e => { if (e.target.dataset.crop === 'tidy'){ st.tidy = e.target.checked; draw(cv, 1); } });
    dlg.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.crop; if (k === 'cancel') dlg.close(); if (k === 'save') save(); });
    dlg.addEventListener('close', () => { if (window.__botanicaOverlay === 'crop') window.__botanicaOverlay = null; });
    return dlg;
  }
  // draw at scale s (1 = 320x400 preview, 2 = 640x800 output)
  function draw(cv, s){
    const x = cv.getContext('2d'), W = 320 * s, H = 400 * s, base = Math.max(320 / src.width, 400 / src.height), z = base * st.zoom / 100;
    const w = src.width * z * s, h = src.height * z * s;
    st.ox = Math.min(0, Math.max(320 - src.width * z, st.ox)); st.oy = Math.min(0, Math.max(400 - src.height * z, st.oy));
    x.save(); x.fillStyle = '#DCE3D6'; x.fillRect(0, 0, W, H);
    x.filter = `brightness(${1 + st.light / 100}) saturate(${1.02 + st.warm / 200}) sepia(${Math.max(0, st.warm) / 100})`;
    x.drawImage(src, st.ox * s, st.oy * s, w, h); x.filter = 'none';
    if (st.tidy){ const g = x.createRadialGradient(W / 2, H * .42, H * .3, W / 2, H * .45, H * .75); g.addColorStop(0, 'rgba(220,227,214,0)'); g.addColorStop(1, 'rgba(220,227,214,.92)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    x.restore();
  }
  function open(file, inp){
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      src = img; input = inp; st = { zoom: 100, light: 0, warm: 4, tidy: false, ox: 0, oy: 0 };
      const d = build(), base = Math.max(320 / img.width, 400 / img.height); st.ox = (320 - img.width * base) / 2; st.oy = (400 - img.height * base) / 2;
      $$('input[type=range]', d).forEach(r => { r.value = st[r.dataset.crop]; }); $('[data-crop=tidy]', d).checked = false;
      const small = img.width < MIN_W || img.height < MIN_H, warn = $('.fx-crop-warn', d);
      warn.hidden = !small; warn.textContent = small ? `This photo is small (${img.width} × ${img.height} px). It will be shown smaller so it stays sharp; for a full card use at least ${MIN_W} × ${MIN_H} px.` : '';
      $('.fx-crop-size', d).textContent = `Original ${img.width} × ${img.height} px · saved as ${MIN_W} × ${MIN_H}`;
      draw($('canvas', d), 1); window.__botanicaOverlay = 'crop'; d.showModal(); $('canvas', d).focus();
    };
    img.onerror = () => { URL.revokeObjectURL(url); say('That file is not a photo we can open. Try a JPG or PNG.'); };
    img.src = url;
  }
  async function save(){
    const out = document.createElement('canvas'); out.width = 640; out.height = 800; draw(out, 2);
    const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', .9)); if (!blob) return;
    const f = new File([blob], 'portrait.jpg', { type: 'image/jpeg' }), dt = new DataTransfer(); dt.items.add(f);
    const inp = input; dlg.close();
    inp.__fxCropped = true; inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); inp.__fxCropped = false;
  }
  document.addEventListener('change', e => {
    const t = e.target; if (!t.matches || !t.matches('input[type=file][data-act="upload"]') || t.__fxCropped) return;
    const f = t.files && t.files[0]; if (!f || !/^image\//.test(f.type) || /gif/.test(f.type)) return;
    e.stopImmediatePropagation(); e.stopPropagation(); open(f, t); t.value = '';
  }, true);

  /* ---------- run ---------- */
  let q = 0; const tick = () => { if (q) return; q = setTimeout(() => { q = 0; portraits(document); scenes(); }, 100); };
  const v = $('#view'); if (v) new MutationObserver(tick).observe(v, { childList: true, subtree: true });
  tick();
  window.DeskPhotos = { open, portraits, scenes };
})();
