/* Home page: the walk-in hero, the colour story film, rising service cards and printing receipts.
   One rAF loop. Scroll position is read once per frame (Lenis already eases it), every layout number is measured
   once in layout() and cached, and every style write is skipped when the value did not change.
   Both films are WebP sequences on a canvas (see scrub.js); progress is lerped (current += (target-current)*0.12)
   and the sequences cross-fade between neighbouring frames, so there are no visible steps. */
(function(){
  history.scrollRestoration = 'manual';
  if (!location.hash) window.scrollTo(0, 0);
  const RM = SB.RM;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const ease = x => { x = clamp(x); return 1 - (1 - x) * (1 - x) * (1 - x); };
  const portrait = () => innerWidth / innerHeight < 1;
  const mobile = () => innerWidth <= 767;
  const LERP = 0.12;                                   // per 60 Hz frame; converted to a time-based factor below
  let VH = innerHeight, VW = innerWidth, DPR = 1, variant = portrait() ? 'port' : 'land';
  /* high-res set (1920x1080 / 1080x1920) unless the connection is slow / data-saver or the screen is small and low-DPR */
  const pickHQ = () => { const c = navigator.connection || {}; const slow = c.saveData || /(^|-)2g|3g/.test(c.effectiveType || '') || (c.downlink && c.downlink < 2.5);
    return !slow && innerWidth * (window.devicePixelRatio || 1) > (portrait() ? 720 : 1280); };
  let hq = pickHQ();

  /* ---------- write-only-on-change helpers ---------- */
  const setS = (el, prop, v) => { if (el._s === undefined) el._s = {}; if (el._s[prop] !== v){ el._s[prop] = v; el.style[prop] = v; } };

  /* ---------- elements ---------- */
  const track = $('#walk'), story = $('#colour'), pricesTrack = $('#pricesTrack'), stage = $('#storyStage');
  const wc = $('#walkCanvas'), poster = $('#walkPoster'), sc = $('#storyCanvas'), storyPoster = $('#storyPoster');
  const intro = $('#walkIntro'), cue = $('#walkCue'), caps = $$('.walk-cap span'), payoff = $('#payoff'), shade = $('#shade');
  const head = $('#storyHead'), scue = $('#storyCue');
  const cards = $$('.svc').map(el => ({ el, img: el.querySelector('img'), top: 0, h: 0 }));
  const cols = $$('.calc-col').map(col => ({ col, off: +col.dataset.off, rc: col.querySelector('.receipt'), lcd: col.querySelector('.lcd-v'),
    lines: [...col.querySelectorAll('.ln')], top: 0, H: 0, ends: [], vals: [], last: '' }));
  const chapters = $$('.chap').map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, st: +el.dataset.st, ks: [...el.querySelectorAll('.k')],
    haze: el.querySelector('.haze'), smallBottom: el.hasAttribute('data-small-bottom'), shown: null }));

  /* ---------- layout: the ONLY place that reads geometry ---------- */
  let WALK = 0, HOLD = 0, PRINT = 0, walkEnd = 0, walkTop = 0, storyTop = 0, storySpan = 1, storyBottom = 0, pricesTop = 0, pricesBottom = 0, isSmall = false;
  let walk = null, film = null;
  function layout(){
    VH = innerHeight; VW = innerWidth; DPR = window.devicePixelRatio || 1;
    WALK = RM ? 1 : 1.5 * VH; HOLD = RM ? 0.15 * VH : 0.2 * VH; PRINT = 0.75 * VH;
    track.style.height = (WALK + HOLD + 2 * VH) + 'px';
    walkTop = track.offsetHeight ? Math.max(0, track.getBoundingClientRect().top + scrollY) : 0;   // 0 unless a banner sits above the film
    walkEnd = walkTop + WALK + HOLD + VH * 1.2;
    cards.forEach(c => { c.el.style.transform = ''; if (c.el._s) c.el._s.transform = ''; });
    // ---- reads (batched) ----
    const sr = story.getBoundingClientRect(), y0 = scrollY;
    storyTop = sr.top + y0; storySpan = Math.max(1, story.offsetHeight - VH); storyBottom = storyTop + story.offsetHeight;
    const pr = pricesTrack.getBoundingClientRect(); pricesTop = pr.top + y0; pricesBottom = pricesTop + pricesTrack.offsetHeight;
    cards.forEach(c => { const r = c.el.getBoundingClientRect(); c.top = r.top + y0; c.h = r.height; });
    cols.forEach(c => {
      c.top = c.col.getBoundingClientRect().top + y0; c.H = c.rc.offsetHeight;
      c.ends = c.lines.map(l => l.offsetTop + l.offsetHeight); c.vals = c.lines.map(l => l.dataset.p); c.last = '';
    });
    edges.forEach(e => { const r = e.el.getBoundingClientRect(); e.top = r.top + y0; e.tile = Math.max(100, r.height * 8 * 1.12); });
    isSmall = innerWidth <= 820 || portrait();
    const w = wc.clientWidth, h = wc.clientHeight;
    walk && walk.resize(w, h, DPR); film && film.resize(sc.clientWidth || w, sc.clientHeight || h, DPR);
    forceFrame = true;
  }
  let forceFrame = true;

  /* ---------- the two films ---------- */
  const setPosters = () => { poster.src = RM ? 'assets/media/chair-poster-port.jpg' : 'assets/media/walk-poster-port.jpg'; storyPoster.src = `assets/media/story-poster-${variant}.jpg`; };
  setPosters();
  let storyStarted = false, manifest = null;
  function startStory(){ if (storyStarted || RM || !film) return; storyStarted = true; film.start(); }
  /* (re)build both sequences for the current variant: landscape = full-bleed 16:9 crops, portrait = 9:16 full screen */
  function buildFilms(){
    if (RM || !manifest) return;
    walk && walk.destroy(); film && film.destroy(); walk = film = null; storyStarted = false;
    wc.classList.remove('ready'); sc.classList.remove('ready');
    const m = manifest, lite = mobile() && portrait();   // phones: half the frames, smaller, the rest only once she scrolls
    const mk = (name, canvas, extra, v = variant) => { const key = `${name}-${v}${lite && m[`${name}-${v}-lite`] ? '-lite' : hq && m[`${name}-${v}-hq`] ? '-hq' : ''}`, d = m[key]; return new FrameSequence(Object.assign({ cache: key.endsWith('hq') ? 14 : 22, base: `assets/media/seq/${key}/`, n: d.n, fps: d.fps, w: d.w, h: d.h, canvas }, extra)); };
    const fN = mobile() ? 70 : 90;
    const fs = window.Foam && new Foam(23, fN, 0.12);
    window.Foam && Foam.load(() => { walk && (walk.dirty = true); film && (film.dirty = true); forceFrame = true; });
    /* the walk was filmed upright: every screen plays the upright cut, full screen on phones and as the right-hand half on desktop (look.css) */
    const v = variant;
    walk = mk('walk', wc, { parallel: 6, hold: lite, onCoarse: () => { if (!lite && variant === v) setTimeout(startStory, 150); } }, 'port');
    film = mk('story', sc, { overlay: fs && ((c, W, H, k) => fs.draw(c, W, H, k, lastNow / 1000)), parallel: 4 });
    layout();                         // sizes both canvases
    walk.start();
    if (!lite) setTimeout(() => { if (variant === v) startStory(); }, 4500);     // failsafe if the walk is slow
  }
  if (!RM) fetch('assets/media/seq/manifest.json').then(r => r.json()).then(m => { manifest = m; buildFilms(); }).catch(() => {});
  ['scroll', 'touchstart', 'wheel', 'keydown'].forEach(t => addEventListener(t, () => walk && walk.wake(), { passive: true }));
  /* orientation / aspect change: swap the sequences, posters and idle loop in place (no page reload) */
  function switchVariant(nv){
    variant = nv; hq = pickHQ(); setPosters();
    buildFilms(); forceFrame = true;
  }

  /* ---------- smoothing state ---------- */
  let wp = 0, sT = 0.1, lastNow = performance.now(), lastY = -1;
  const DUR = 8.0;
  const capVisPrev = [null, null, null];
  const smooth = (cur, target, a) => { const d = target - cur; return Math.abs(d) < 0.0006 ? target : cur + d * a; };

  /* ---------- walk (progress p 0..1, smoothed) ---------- */
  function walkFrame(y){
    if (y >= walkEnd) return;
    const p = RM ? 0 : wp;
    walk && walk.draw(p * (walk.n - 1));
    const io = 1 - clamp(p / 0.08), q = Math.round(io * 500) / 500;
    setS(intro, 'opacity', String(q)); setS(intro, 'visibility', q <= 0 ? 'hidden' : 'visible'); setS(intro, 'transform', q >= 1 ? '' : `translate3d(0,${(-(1 - q) * 20).toFixed(2)}px,0)`);
    const cu = 1 - clamp(p / 0.06);
    setS(cue, 'opacity', String(Math.round(cu * 500) / 500)); setS(cue, 'visibility', RM || p > 0.06 ? 'hidden' : 'visible');
    const c1 = 0.22, c2 = 0.5;     // both layouts now use the one-take Higgsfield film: street, shopfront, door, interior
    const vis = [p > 0.09 && p < c1, p >= c1 && p < c2, p >= c2 && p < 0.97];
    caps.forEach((s, i) => { if (capVisPrev[i] !== vis[i]){ capVisPrev[i] = vis[i]; s.style.opacity = vis[i] ? 1 : 0; s.style.transform = vis[i] ? 'none' : 'translateY(6px)'; } });
    const atChair = (RM || p >= 0.992) && y < walkTop + WALK + HOLD + VH;
    if (atChair !== payoff._on){ payoff._on = atChair; payoff.classList.toggle('on', atChair); shade.classList.toggle('on', atChair); }
    // phone film ends in the salon interior (not on the chair loop's first frame): hold its last frame with a slow push instead of the idle video
    if (wc._push !== atChair){ wc._push = atChair; wc.classList.toggle('push', atChair); }
  }

  /* ---------- colour story ---------- */
  function storyFrame(y){
    if (y + VH < storyTop || y > storyBottom) return;
    const t = sT;
    if (film){
      if (!storyStarted && y + VH * 2.5 > storyTop) startStory();
      // the story opens under a lather that pops away as you scroll in (tau 0.5 = fully covered at the pin, 1 = gone)
      const tk = 0.5 + 0.5 * clamp((t - 0.1) / 0.35); film.ovK = window.Foam && Foam.ready() && tk < 0.999 ? Math.round(tk * 240) / 240 : 0;
      film.ovT = film.ovK ? Math.floor(lastNow / 50) : 0;        // the band lives at 20 fps while it is on screen
      film.draw(t * film.fps);
    }
    const h = 1 - ease((t - 0.25) / 0.5), hq = Math.round(h * 500) / 500;
    setS(head, 'opacity', String(hq)); setS(head, 'transform', `translate3d(0,${((1 - hq) * -14).toFixed(2)}px,0)`); setS(head, 'visibility', hq <= 0 ? 'hidden' : 'visible');
    if (scue) setS(scue, 'opacity', String(hq));
    chapters.forEach(c => {
      if (c.smallBottom && c._sb !== isSmall){ c._sb = isSmall; c.el.classList.toggle('bottom', isSmall); }
      if (t < c.a - 0.05 || t > c.b + c.ks.length * 0.04 + 0.5){            // fully outside its window
        if (c.shown !== false){ c.shown = false; c.el.style.visibility = 'hidden'; c.ks.forEach(k => { k.style.opacity = 0; }); if (c.haze) setS(c.haze, 'opacity', '0'); }
        return;
      }
      let max = 0;
      c.ks.forEach((k, n) => {
        const v = Math.min(ease((t - (c.a + n * c.st)) / 0.45), 1 - ease((t - (c.b + n * 0.04)) / 0.35)), vq = Math.round(v * 400) / 400;
        max = Math.max(max, vq);
        setS(k, 'opacity', String(vq));
        // opacity + translate only: an animated blur() filter on text over a live canvas was the main source of dropped frames
        setS(k, 'transform', vq >= 1 ? '' : `translate3d(0,${((1 - vq) * 16).toFixed(1)}px,0)`);
      });
      c.shown = max > 0.001; setS(c.el, 'visibility', c.shown ? 'visible' : 'hidden');
      if (c.haze) setS(c.haze, 'opacity', max > 0.35 ? '1' : '0');   // discrete: the CSS transition (walk.css) does the fade on the compositor
    });
    // release into the bone sheet: the stage lags and softens
    const out = clamp((y + VH - storyBottom) / VH), k = ease(out);
    setS(stage, 'transform', k > 0 ? `translate3d(0,${(k * 18).toFixed(2)}%,0)` : '');
    // (the old full-canvas blur(10px) here repainted the whole film every frame; the lag + the bone sheet sliding over it carry the effect)
    setS(sc, 'opacity', k > 0 ? String(Math.round((1 - 0.25 * k) * 200) / 200) : '');
  }

  /* ---------- foam edges: the back layer drifts a little against the scroll (cheap: one transform per layer, only when near the viewport) ---------- */
  const edges = $$('.foam-edge').map(el => ({ el, back: el.querySelector('.fe-b'), top: 0, on: false, tile: 1, ph: Math.random() * 400 }));
  if ('IntersectionObserver' in window && !RM) edges.forEach(e => new IntersectionObserver(l => { e.on = l[0].isIntersecting; e.el.classList.toggle('live', e.on); }, { rootMargin: '80px' }).observe(e.el));
  function edgesFrame(y){
    for (let i = 0; i < edges.length; i++){
      const e = edges[i]; if (!e.on) continue;
      const rel = clamp((e.top - y) / VH, -1.2, 1.2), dr = -((lastNow / 1000 * 7 + e.ph) % e.tile);   // slow lateral drift of the back layer, wraps on the tile
      setS(e.back, 'transform', `translate3d(${(rel * 26 + dr).toFixed(1)}px,${(rel * 10 + Math.sin(lastNow / 2300 + e.ph) * 2).toFixed(1)}px,0)`);
    }
  }
  /* ---------- decode the "Our story" photo ahead so it does not hitch on first paint ---------- */
  const ourImg = $('.story-card img');
  if (ourImg){ ourImg.loading = 'eager'; ourImg.decoding = 'async'; const dec = () => ourImg.decode && ourImg.decode().catch(() => {}); setTimeout(dec, 1500); addEventListener('load', () => setTimeout(dec, 800)); }

  /* ---------- services rise + parallax ---------- */
  function servicesFrame(y){
    const m = mobile(), u = VW / (m ? 420 : VW <= 1023 ? 1000 : 1440);
    for (let i = 0; i < cards.length; i++){
      const c = cards[i], top = c.top - y;
      if (top > VH * 1.2 || top + c.h < -VH * 0.2) continue;
      const st = m ? (i % 2) * 0.08 : (VW <= 1023 ? (i % 2) * 0.08 : i * 0.07);
      const q = RM ? 1 : ease((VH - top) / (0.6 * VH) - st);
      setS(c.el, 'transform', q >= 1 ? '' : `translate3d(0,${((1 - q) * 160 * u).toFixed(1)}px,0)`);
      if (c.img && !RM){
        const kk = clamp((VH - top) / (VH + c.h));
        setS(c.img, 'transform', `translate3d(0,${((0.5 - kk) * 0.1 * c.h).toFixed(1)}px,0) scale(1.04)`);
      }
    }
  }

  /* ---------- receipts ---------- */
  function pricesFrame(y){
    if (y + VH < pricesTop || y > pricesBottom) return;
    const m = mobile();
    for (let i = 0; i < cols.length; i++){
      const c = cols[i];
      let pr;
      if (RM) pr = 1;
      else pr = clamp((0.95 * VH - (c.top - y)) / ((m ? 0.45 : 0.35) * VH) - (m ? 0 : c.off));
      pr = Math.round(pr * 600) / 600;
      setS(c.rc, 'clipPath', `inset(0 0 ${((1 - pr) * 100).toFixed(2)}% 0)`);
      setS(c.rc, 'transform', `translate3d(0,${((1 - pr) * -8).toFixed(2)}px,0)`);
      const shown = pr * c.H; let val = null;
      for (let j = 0; j < c.ends.length; j++) if (c.ends[j] <= shown) val = c.vals[j];
      const txt = val ? '€' + val : '€0.00';
      if (txt !== c.last){ c.lcd.textContent = txt; c.last = txt; }
    }
  }
  // links to #prices land on the fully printed list
  SB.anchorTarget = id => {
    if (id === '#prices') return pricesTop;
    if (id === '#colour') return storyTop + VH * 0.15;
    return null;
  };

  /* ---------- main loop ---------- */
  function frame(now){
    requestAnimationFrame(frame);
    const y = scrollY;
    const dt = Math.min(0.05, (now - lastNow) / 1000); lastNow = now;
    const a = RM ? 1 : 1 - Math.pow(1 - LERP, dt * 60);              // frame-rate independent lerp
    const wT = RM ? 1 : clamp((y - walkTop) / WALK);
    const sP = clamp((y - storyTop) / storySpan);
    const sTarget = 0.1 + (DUR - 0.2) * clamp((sP - 0.015) / 0.97);
    const nw = smooth(wp, wT, a), ns = smooth(sT, sTarget, a);
    const moved = forceFrame || y !== lastY || nw !== wp || ns !== sT;
    wp = nw; sT = ns; lastY = y;
    // keep drawing while the sequences are still decoding frames for the current spot
    walkFrame(y);
    storyFrame(y);
    if (!RM) edgesFrame(y);
    if (moved){ servicesFrame(y); pricesFrame(y); forceFrame = false; }
  }

  let lastW = innerWidth, lastH = innerHeight, rz = 0;
  addEventListener('resize', () => {
    const nv = portrait() ? 'port' : 'land';
    if (nv !== variant){ switchVariant(nv); lastW = innerWidth; lastH = innerHeight; cancelAnimationFrame(rz); rz = requestAnimationFrame(layout); return; }
    if (innerWidth !== lastW || Math.abs(innerHeight - lastH) > 120){
      lastW = innerWidth; lastH = innerHeight; cancelAnimationFrame(rz); rz = requestAnimationFrame(layout);
    }
  }, { passive: true });
  SB.relayout = layout;
  layout();
  const sheet = $('#sheet'); if (sheet && 'ResizeObserver' in window) new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(layout); }).observe(sheet);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  addEventListener('load', layout);
  requestAnimationFrame(frame);
})();
