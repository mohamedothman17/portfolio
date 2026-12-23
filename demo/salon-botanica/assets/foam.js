/* Foam: a lather wipe drawn on top of a FrameSequence canvas (see scrub.js `overlay`).
   Bubble layouts are seeded and pre-generated once into typed arrays; draw() allocates nothing.
   tau 0..1 is the wipe timeline: bubbles are born bottom-first (0..~0.4), ALL alive at 0.5 (full cover), then pop
   top-first (0.6..1) revealing the next scene. Driven by the caller from scroll progress, so it scrubs both ways.
   Sprites come from assets/media/foam/bubbles.webp (4 variants, creamy white, faint sage/brass rim sheen, soft shadow). */
(function(){
  const PAD = 0.80;                         // sprite disc radius / half sprite size (see _build/make_foam.py)
  const sm = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  function rng(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  let atlas = null, loading = false; const waiters = [];
  function loadAtlas(cb){
    if (atlas) return cb && cb();
    cb && waiters.push(cb);
    if (loading) return; loading = true;
    const im = new Image(); im.src = 'assets/media/foam/bubbles.webp';
    im.decode().then(() => { atlas = im; waiters.splice(0).forEach(f => f()); }).catch(() => {});
  }
  class Foam {
    /* band: a thin lather band hugging the top edge of the canvas (height ~band * H at peak), drifting up and popping.
       tau 0.5 = band at its fullest, 1 = gone. n bubbles, small and translucent. */
    constructor(seed, n, band){
      const r = rng(seed); this.n = n; this.band = band || 0.12;
      const X = new Float32Array(n), Y = new Float32Array(n), R = new Float32Array(n), B = new Float32Array(n), P = new Float32Array(n),
            D = new Float32Array(n), V = new Uint8Array(n), PH = new Float32Array(n), RT = new Float32Array(n), idx = [];
      for (let i = 0; i < n; i++){
        const t = r();
        X[i] = r() * 1.1 - 0.05; Y[i] = (r() * 1.25 - 0.1) * this.band;      // inside the band (normalised to H)
        R[i] = t < 0.15 ? 0.026 + r() * 0.014 : t < 0.55 ? 0.014 + r() * 0.012 : 0.006 + r() * 0.008;   // radius in units of sqrt(W*H)
        B[i] = 0.3 * r();
        P[i] = 0.58 + 0.4 * (0.6 * r() + 0.4 * Math.min(1, Math.max(0, Y[i] / this.band)));   // quick, clean pop-out
        D[i] = 0.05 + r() * 0.08; PH[i] = r(); RT[i] = 0.07 + r() * 0.08; V[i] = (r() * 4) | 0; idx.push(i);
      }
      idx.sort((a, b) => R[b] - R[a]);
      this.X = X; this.Y = Y; this.R = R; this.B = B; this.P = P; this.D = D; this.V = V; this.PH = PH; this.RT = RT; this.order = Int16Array.from(idx);
    }
    draw(ctx, W, H, tau, time){
      time = time || 0;
      if (!atlas || tau <= 0.001 || tau >= 0.999) return;
      const S = Math.sqrt(W * H), n = this.n, X = this.X, Y = this.Y, R = this.R, B = this.B, P = this.P, D = this.D, V = this.V, o = this.order, PH = this.PH, RT = this.RT, bh = this.band * H * 0.45;
      for (let k = 0; k < n; k++){
        const i = o[k], b = B[i], p = P[i];
        if (tau < b || tau > p) continue;
        const g = sm((tau - b) / 0.18), q = (tau - (p - 0.08)) / 0.08;
        let sc = g, al = 0.72;
        if (q > 0){ const e = sm(q); sc = g * (1 + 0.18 * e); al = 0.72 * (1 - e); }
        // living motion: each bubble loops (born tiny, rises, sways, breathes, pops softly) on its own slow cycle
        const ph = PH[i], cyc = (time * RT[i] + ph) % 1, pe = sm((cyc - 0.9) / 0.1);
        sc *= sm(cyc / 0.2) * (1 + 0.14 * pe) * (1 + 0.04 * Math.sin(time * 1.1 + ph * 20));
        al *= (1 - pe) * (0.9 + 0.1 * Math.sin(time * 1.7 + ph * 31));
        if (sc < 0.02 || al < 0.02) continue;
        const rr = R[i] * S * sc / PAD, cx = X[i] * W + Math.sin(time * 0.6 + ph * 40) * 0.006 * W, cy = (Y[i] - D[i] * tau) * H - bh * cyc;
        if (cy + rr < 0) continue;
        ctx.globalAlpha = al;
        ctx.drawImage(atlas, V[i] * 256, 0, 256, 256, cx - rr, cy - rr, rr * 2, rr * 2);
      }
      ctx.globalAlpha = 1;
    }
  }
  window.Foam = Foam; window.Foam.load = loadAtlas; window.Foam.ready = () => !!atlas;
})();
