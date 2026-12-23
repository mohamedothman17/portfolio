/* FrameSequence: scroll-scrubbed film drawn from a pre-extracted WebP image sequence onto a <canvas>.
   No video seeking anywhere. Built by _build/build_frames.sh (assets/media/seq/<name>-<land|port>/0001.webp ...).
   - Progressive preload: first frame, then every 8th, then the rest; frames near the playhead jump the queue.
   - Compressed WebP blobs stay in memory; only a small LRU of decoded ImageBitmaps lives around the playhead
     (decoded off the main thread by createImageBitmap, a few at a time, ahead of the scroll direction).
   - draw(f) takes a FRACTIONAL frame index and cross-fades frame i into i+1 by the fraction, so slow or eased
     scrolling never steps. DPR aware, cover-fit, canvas pixels capped at the source's own resolution.
   - draw() does no layout reads: the size is cached and only changed by resize(w, h, dpr) from the caller. */
(function(){
  const STRIDE = 8, PARALLEL = 5, DECODES = 3, CACHE = 22;

  class FrameSequence {
    constructor(o){
      this.base = o.base; this.n = o.n; this.fps = o.fps; this.iw = o.w; this.ih = o.h;
      this.canvas = o.canvas; this.onFirst = o.onFirst || (() => {}); this.onCoarse = o.onCoarse || (() => {});
      this.parallel = o.parallel || PARALLEL;
      this.cacheMax = o.cache || CACHE;
      this.overlay = o.overlay || null; this.ovK = 0; this.ovT = 0; // overlay(ctx, W, H, k) is drawn after the frame when ovK > 0 (foam wipes); the caller sets ovK before draw()
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.blobs = new Array(this.n); this.have = new Uint8Array(this.n); // 1 = blob in memory
      this.inflight = new Set(); this.cache = new Map(); this.deciding = new Set();
      this.order = this.buildOrder(); this.cursor = 0; this.loaded = 0; this.coarseDone = false;
      this.cw = 0; this.ch = 0; this.lastSig = ''; this.dirty = true; this.first = false;
      this.focus = 0; this.dir = 1; this.anchorX = 0.5; this.stopped = false; this.started = false; this.hold = !!o.hold;
    }
    buildOrder(){
      const o = [0], seen = new Set([0]);
      for (let i = STRIDE; i < this.n; i += STRIDE){ o.push(i); seen.add(i); }
      if (!seen.has(this.n - 1)){ o.push(this.n - 1); seen.add(this.n - 1); }
      this.coarse = o.length;
      for (let i = 0; i < this.n; i++) if (!seen.has(i)) o.push(i);
      return o;
    }
    url(i){ return this.base + String(i + 1).padStart(4, '0') + '.webp'; }
    start(){ if (this.started) return; this.started = true; for (let k = 0; k < this.parallel; k++) this.pump(); }
    /* hold: only the coarse frames load until wake() (first scroll or touch) */
    wake(){ if (!this.hold) return; this.hold = false; if (this.started) for (let k = this.inflight.size; k < this.parallel; k++) this.pump(); }
    /* the next frame to fetch: nearest missing frame in front of the playhead first, then the static order */
    pick(){
      if (this.hold){ for (let c = 0; c < this.coarse; c++){ const i = this.order[c]; if (!this.have[i] && !this.inflight.has(i)) return i; } return -1; }
      const f = Math.round(this.focus);
      for (let d = 0; d <= 10; d++){
        const j = f + d * this.dir, k = f - (d >> 1) * this.dir;
        if (j >= 0 && j < this.n && !this.have[j] && !this.inflight.has(j)) return j;
        if (d && k >= 0 && k < this.n && !this.have[k] && !this.inflight.has(k)) return k;
      }
      while (this.cursor < this.order.length){
        const i = this.order[this.cursor];
        if (this.have[i] || this.inflight.has(i)) this.cursor++; else return i;
      }
      return -1;
    }
    pump(){
      if (this.stopped) return;
      const i = this.pick(); if (i < 0) return;
      this.inflight.add(i);
      fetch(this.url(i)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => {
        this.inflight.delete(i); this.blobs[i] = b; this.have[i] = 1; this.loaded++;
        if (!this.coarseDone && this.loaded >= this.coarse){ this.coarseDone = true; this.onCoarse(); }
        if (Math.abs(i - this.focus) < 12) this.dirty = true;
        this.pump();
      }).catch(() => { this.inflight.delete(i); setTimeout(() => this.pump(), 800); });
    }
    /* decode bitmap i (non-blocking). returns the bitmap if ready. */
    bitmap(i){
      const c = this.cache.get(i);
      if (c){ this.cache.delete(i); this.cache.set(i, c); return c; }
      if (this.have[i] && !this.deciding.has(i) && this.deciding.size < DECODES){
        this.deciding.add(i);
        createImageBitmap(this.blobs[i]).then(bm => {
          this.deciding.delete(i); this.cache.set(i, bm); this.dirty = true;
          while (this.cache.size > this.cacheMax){
            // evict the decoded frame farthest from the playhead
            let far = -1, fd = -1;
            for (const k of this.cache.keys()){ const d = Math.abs(k - this.focus); if (d > fd){ fd = d; far = k; } }
            const old = this.cache.get(far); this.cache.delete(far); old && old.close && old.close();
          }
        }).catch(() => this.deciding.delete(i));
      }
      return null;
    }
    nearest(i, r){
      for (let d = 0; d <= r; d++){
        const a = this.cache.get(i - d); if (a) return a;
        const b = this.cache.get(i + d); if (b) return b;
      }
      return null;
    }
    /* css size + dpr from the caller (cached layout). Canvas pixels never exceed the source resolution. */
    resize(cssW, cssH, dpr){
      if (!cssW || !cssH) return;
      const c = Math.max(cssW / this.iw, cssH / this.ih);              // css px per source px (cover)
      const d = Math.max(0.5, Math.min(dpr || 1, 1 / c));               // canvas px per css px
      const w = Math.round(cssW * d), h = Math.round(cssH * d);
      if (w !== this.cw || h !== this.ch){ this.cw = w; this.ch = h; this.canvas.width = w; this.canvas.height = h; this.dirty = true; }
    }
    cover(img, alpha){
      const W = this.cw, H = this.ch, s = Math.max(W / this.iw, H / this.ih), dw = this.iw * s, dh = this.ih * s;
      const ctx = this.ctx;
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(img, (W - dw) * this.anchorX, (H - dh) / 2, dw, dh);
      if (alpha < 1) ctx.globalAlpha = 1;
    }
    /* f: fractional frame index. Returns true if pixels were redrawn. */
    draw(f){
      if (!this.cw) return false;
      f = f < 0 ? 0 : f > this.n - 1 ? this.n - 1 : f;
      if (Math.abs(f - this.focus) > 0.01) this.dir = f > this.focus ? 1 : -1;
      this.focus = f;
      const i = Math.floor(f), mix = Math.round((f - i) * 32) / 32;
      // ask for the frames we need now and a few ahead in the direction of travel
      const a0 = this.bitmap(i); const b0 = mix > 0 && i + 1 < this.n ? this.bitmap(i + 1) : null;
      for (let k = 2; k <= 4; k++){ const j = i + k * this.dir; if (j >= 0 && j < this.n) this.bitmap(j); }
      const ovK = this.overlay ? this.ovK : 0;
      const sig = i + '|' + mix + '|' + this.cw + 'x' + this.ch + '|' + ovK + '|' + (ovK > 0 ? this.ovT : 0);
      if (sig === this.lastSig && !this.dirty) return false;
      const A = a0 || this.nearest(i, 8);
      if (!A) return false;
      this.cover(A, 1);
      if (mix > 0 && b0 && a0) this.cover(b0, mix);
      if (ovK > 0) this.overlay(this.ctx, this.cw, this.ch, ovK);
      // only remember the signature when both frames were real, so a late decode redraws
      const exact = !!a0 && (mix === 0 || !!b0);
      this.lastSig = exact ? sig : ''; this.dirty = !exact;
      if (!this.first){ this.first = true; this.canvas.classList.add('ready'); this.onFirst(); }
      return true;
    }
    destroy(){ this.stopped = true; this.cache.forEach(b => b.close && b.close()); this.cache.clear(); this.blobs.length = 0; }
  }
  window.FrameSequence = FrameSequence;
})();
