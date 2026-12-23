/* Salon Botanica: the colour engine behind the try-on (v15 demo). No UI, no network calls of its own except the face model below.
   window.BotanicaLooks
     COLOURS, PLACES, UNUSUAL, NIGHT       the libraries (colour families, placements, ready-made looks)
     prepare(seg, face)    works out how the hair runs: length from the root, left/right of the parting, strands, distance to the face
     render(seg, look, over)               -> ImageData. over: 'lift' (after lightening) | 'now' (over the colour she has)
     small(seg, width)                     a small copy for thumbnails
     say(text, look, ctx)                  plain words -> { look, line, ok, ask, flags, undo }     local rules, nothing is sent
     nudge(look, 'warmer'|'cooler'|'lighter'|'darker'|'softer'|'bolder')
     needs(look, hairHex)                  { lift, two, text, how }   what it would take, in plain words
     readFace(imageOrCanvas)               -> { ok, why } or { ok, skin, brow, eye, contrast, light }   FaceLandmarker, on the device
     suits(face, hairHex)                  4 suggestions, each with one true reason
     surprise(answers, brave, n), outfit(hex, occasion), season(date), family(look), nameOf(look)
   A look is { name, layers: [{ hex, hex2, hex3, pl, amt }], root, menu, how, blurb }. Layers paint in order over her own hair.
   House rules: words describe colour only, never looks, age, weight, ethnicity or face shape. Suggestions are suggestions: daylight decides. */
(function(){
  'use strict';
  if (window.BotanicaLooks) return;
  const FACE_VER = '1.5.0', FACE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${FACE_VER}`, FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, clone = o => JSON.parse(JSON.stringify(o));

  /* ================= colour maths ================= */
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++){ const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
  const SR = new Uint8ClampedArray(4097); for (let i = 0; i <= 4096; i++){ const c = i / 4096; SR[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }
  const toS = v => SR[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
  const rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }, hexOf = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  function lab(h){ const [r, g, b] = (Array.isArray(h) ? h : rgb(h)).map(v => LIN[clamp(Math.round(v), 0, 255)]), f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
  function unlab([L, a, b]){ const y = (L + 16) / 116, x = y + a / 500, z = y - b / 200, f = t => t ** 3 > .008856 ? t ** 3 : (t - 16 / 116) / 7.787, X = f(x) * .9505, Y = f(y), Z = f(z) * 1.089; return hexOf([3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z].map(v => toS(v))); }
  const chroma = l => Math.hypot(l[1], l[2]), hue = l => (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360, dE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const mix = (a, b, t) => { const A = lab(a), B = lab(b); return unlab(A.map((v, i) => v + (B[i] - v) * t)); };
  const level = h => clamp(Math.round((lab(h)[0] - 6) / 7), 1, 10);

  /* ================= the libraries ================= */
  // f family, t tone (w warm, c cool, n neutral), v vivid or pastel (not on the salon's menu)
  const C = (name, hex, f, t, v) => ({ name, hex, f, t, v: v || '' });
  const COLOURS = {
    honey: C('Honey', '#C99A5B', 'blonde', 'w'), caramel: C('Caramel', '#A8743F', 'brunette', 'w'), butter: C('Butter blonde', '#DDB977', 'blonde', 'w'), champagne: C('Champagne', '#E0C9A2', 'blonde', 'c'), pearl: C('Pearl beige', '#D6C7B3', 'blonde', 'c'),
    copper: C('Copper', '#B5542A', 'copper', 'w'), ginger: C('Soft ginger', '#C47A45', 'copper', 'w'), auburn: C('Auburn', '#7E2F22', 'red', 'w'), cherry: C('Black cherry', '#4E1C22', 'red', 'c'), rose: C('Rose gold', '#C98A7E', 'pink', 'n'), peach: C('Peach rose', '#D39C84', 'pink', 'w'),
    chestnut: C('Chestnut', '#6B4329', 'brunette', 'w'), cocoa: C('Cocoa', '#5A3B2B', 'brunette', 'n'), mocha: C('Mocha', '#4A3428', 'brunette', 'n'), espresso: C('Espresso', '#2E211B', 'brunette', 'c'), ash: C('Ash brown', '#6E6458', 'brunette', 'c'), smoke: C('Smoky beige', '#8F8473', 'brunette', 'c'),
    platinum: C('Platinum', '#EAE3D3', 'blonde', 'c'), sand: C('Sand', '#CDB28A', 'blonde', 'n'), wheat: C('Wheat', '#C9A877', 'blonde', 'n'), strawberry: C('Strawberry blonde', '#D59F73', 'copper', 'w'), bronze: C('Bronze', '#8A5A34', 'brunette', 'w'), toffee: C('Toffee', '#94643A', 'brunette', 'w'), mushroom: C('Mushroom', '#8A7C6D', 'brunette', 'c'), walnut: C('Walnut', '#54402F', 'brunette', 'n'),
    cinnamon: C('Cinnamon', '#96502E', 'copper', 'w'), rust: C('Rust', '#A24A24', 'copper', 'w'), mahogany: C('Mahogany', '#5C2A25', 'red', 'n'), wine: C('Wine', '#5E1F31', 'red', 'c'), black: C('Soft black', '#1B1716', 'brunette', 'n'), blueblack: C('Blue black', '#171A24', 'brunette', 'c'), silver: C('Silver', '#BFC1C2', 'silver', 'c', 'pastel'), white: C('White', '#EDEBE6', 'silver', 'c', 'pastel'), slate: C('Slate', '#6C7178', 'silver', 'c', 'pastel'),
    red: C('Post-box red', '#B0181E', 'red', 'w', 'vivid'), orange: C('Pumpkin', '#E06A17', 'copper', 'w', 'vivid'), coral: C('Coral', '#EE7A63', 'pink', 'w', 'vivid'), yellow: C('Lemon', '#E9C93A', 'vivid', 'w', 'vivid'), gold: C('Bright gold', '#E0AE3C', 'vivid', 'w', 'vivid'), green: C('Bottle green', '#1E6B45', 'vivid', 'c', 'vivid'), shamrock: C('Shamrock', '#2E9A4F', 'vivid', 'w', 'vivid'), mint: C('Mint', '#A9D8BE', 'pastel', 'c', 'pastel'),
    teal: C('Teal', '#127C80', 'vivid', 'c', 'vivid'), blue: C('Ink blue', '#1F4AA0', 'vivid', 'c', 'vivid'), sky: C('Pale blue', '#A7C8E4', 'pastel', 'c', 'pastel'), navy: C('Midnight', '#1C2A55', 'vivid', 'c', 'vivid'), purple: C('Violet', '#5B2E8C', 'vivid', 'c', 'vivid'), plum: C('Plum', '#58264F', 'vivid', 'c', 'vivid'), lilac: C('Lilac', '#B9A2CF', 'pastel', 'c', 'pastel'), smokedlilac: C('Smoked lilac', '#94859F', 'pastel', 'c', 'pastel'),
    pink: C('Soft pink', '#E7A9B6', 'pink', 'n', 'pastel'), hotpink: C('Hot pink', '#DB3A84', 'pink', 'c', 'vivid'), magenta: C('Magenta', '#A81F6B', 'pink', 'c', 'vivid')
  };
  const X = k => COLOURS[k].hex;
  const PLACES = {
    balayage: 'balayage', melt: 'a root melt', allover: 'all over', gloss: 'as a gloss', money: 'around your face', peek: 'hidden underneath', under: 'through the under layer', split: 'half and half', dip: 'on the ends', halo: 'as a halo', fringe: 'on the fringe', tiger: 'in ribbons', fade: 'fading root to end', streaks: 'in a few bold pieces', rainbow: 'hidden in stripes', thirds: 'on the ends in three'
  };
  const L = (hex, pl, o) => Object.assign({ hex: COLOURS[hex] ? X(hex) : hex, pl }, o || {});
  // b = how brave (1-5) the look is at its natural strength
  const UNUSUAL = [
    { id: 'tiger', name: 'Tiger Eye', b: 2, menu: true, layers: [L('chestnut', 'allover', { amt: .55 }), L('bronze', 'tiger', { hex2: X('honey') })], blurb: 'Bronze and gold ribbons, like the stone.' },
    { id: 'mushroom', name: 'Mushroom', b: 2, menu: true, layers: [L('mushroom', 'melt')], root: .5, blurb: 'Cool grey-brown. Nobody can say if it’s dark or light.' },
    { id: 'money', name: 'Headlights', b: 2, menu: true, face: true, layers: [L('platinum', 'money')], blurb: 'Two bright pieces at the front. The rest stays yours.' },
    { id: 'copperrose', name: 'Copper to Rose', b: 3, layers: [L('copper', 'fade', { hex2: X('rose') })], root: .25, blurb: 'Copper at the top, pink by the time it reaches your shoulders.' },
    { id: 'smokedlilac', name: 'Smoked Lilac', b: 3, layers: [L('smokedlilac', 'allover')], root: .7, blurb: 'Grey first, purple when the light hits it.' },
    { id: 'peek', name: 'The Secret', b: 3, layers: [L('teal', 'peek')], blurb: 'Teal underneath. Hair up, everyone sees. Hair down, only you know.' },
    { id: 'under', name: 'Low Light', b: 3, layers: [L('magenta', 'under')], blurb: 'Magenta through the under layer, so it glows when you move.' },
    { id: 'halo', name: 'Halo', b: 4, layers: [L('#DDB07A', 'halo', { amt: .92 })], blurb: 'Fine bright pieces in a ring around the crown. The rest is all yours.' },
    { id: 'dip', name: 'Ink Dip', b: 4, layers: [L('blue', 'dip')], blurb: 'Blue ends. A trim takes it away when you’re done.' },
    { id: 'fringe', name: 'Block Party', b: 4, face: true, layers: [L('coral', 'fringe')], blurb: 'Just the front section in coral.' },
    { id: 'split', name: 'Two Minds', b: 5, layers: [L('black', 'split', { hex2: X('platinum') })], blurb: 'Black one side, platinum the other. No deciding.' },
    { id: 'chilli', name: 'Chilli Jam', b: 5, layers: [L('wine', 'allover'), L('red', 'tiger', { hex2: X('coral') })], root: .3, blurb: 'Deep red with hotter pieces running through it.' }
  ];
  // how: wash = spray, wax or chalk that washes out; lift = needs lightening first unless the hair is already pale. m = months it belongs to.
  const NIGHT = [
    { id: 'pumpkin', name: 'Pumpkin Ends', occ: 'halloween', how: 'wash', layers: [L('orange', 'dip')], blurb: 'Orange to about halfway up.' },
    { id: 'ghost', name: 'Ghost Streak', occ: 'halloween', how: 'wash', face: true, layers: [L('white', 'money')], blurb: 'White at the front, like you’ve seen something.' },
    { id: 'witch', name: 'Bad Witch', occ: 'halloween', how: 'wash', layers: [L('blueblack', 'allover'), L('purple', 'under')], blurb: 'Blue black with violet underneath.' },
    { id: 'berryfir', name: 'Berry and Fir', occ: 'christmas', how: 'wash', layers: [L('red', 'peek'), L('green', 'dip', { amt: .8 })], blurb: 'Red hiding, green at the ends.' },
    { id: 'candle', name: 'Candlelight', occ: 'christmas', how: 'wash', layers: [L('gold', 'halo'), L('gold', 'streaks', { amt: .7 })], blurb: 'Gold where the fairy lights would land.' },
    { id: 'fizz', name: 'Champagne Fizz', occ: 'nye', how: 'wash', layers: [L('champagne', 'streaks'), L('silver', 'dip', { amt: .8 })], blurb: 'Pale pieces and silver ends. Survives midnight.' },
    { id: 'midnight', name: 'Five to Midnight', occ: 'nye', how: 'lift', layers: [L('navy', 'fade', { hex2: X('silver') })], blurb: 'Midnight blue running into silver.' },
    { id: 'sunset', name: 'Main Stage Sunset', occ: 'festival', how: 'lift', layers: [L('orange', 'fade', { hex2: X('hotpink') })], root: .3, blurb: 'Orange into pink.' },
    { id: 'mermaid', name: 'Forty Foot', occ: 'festival', how: 'lift', layers: [L('teal', 'fade', { hex2: X('purple') })], root: .4, blurb: 'Teal into violet. Named after the swim.' },
    { id: 'pride', name: 'Full Flag', occ: 'pride', how: 'wash', layers: [{ hex: X('red'), pl: 'rainbow', many: ['#D7262B', '#E8781E', '#E9C93A', '#2E9A4F', '#1F5FB4', '#6A3199'] }], blurb: 'Six colours, side by side, underneath.' },
    { id: 'paddy', name: 'Shamrock Under', occ: 'patrick', how: 'wash', layers: [L('shamrock', 'under')], blurb: 'Green when you turn your head.' },
    { id: 'tricolour', name: 'Tricolour Ends', occ: 'patrick', how: 'wash', layers: [{ hex: X('shamrock'), hex2: X('white'), hex3: X('orange'), pl: 'thirds' }], blurb: 'Green, white and orange, in that order.' },
    { id: 'debsrose', name: 'Corsage', occ: 'debs', how: 'lift', layers: [L('rose', 'balayage'), L('champagne', 'money', { amt: .7 })], blurb: 'Rose through the lengths, champagne at the front.' },
    { id: 'hen', name: 'Last Night Pink', occ: 'hen', how: 'wash', layers: [L('hotpink', 'peek')], blurb: 'Pink you can hide by Monday.' },
    { id: 'team', name: 'Match Day', occ: 'team', how: 'wash', team: true, layers: [L('#0B5CA8', 'split', { hex2: '#F2C230' })], blurb: 'Your two colours, half and half.' }
  ];
  const OCC = { halloween: 'Halloween', christmas: 'Christmas', nye: 'New Year’s Eve', festival: 'A festival', pride: 'Pride', patrick: 'St Patrick’s Day', debs: 'Debs', hen: 'A hen', team: 'Match day' };
  // Days in the year each one peaks; the nearest one still ahead goes first.
  const WHEN = { halloween: [10, 31], christmas: [12, 25], nye: [12, 31], festival: [7, 25], pride: [6, 27], patrick: [3, 17], debs: [8, 25], hen: [5, 15], team: [9, 10] };
  function season(now){ now = now || new Date(); const t = new Date(now.getFullYear(), now.getMonth(), now.getDate()); return Object.keys(WHEN).map(k => { const [m, d] = WHEN[k]; let e = new Date(t.getFullYear(), m - 1, d); if (e < t) e = new Date(t.getFullYear() + 1, m - 1, d); return { id: k, name: OCC[k], days: Math.round((e - t) / 864e5) }; }).sort((a, b) => a.days - b.days); }

  /* ================= how the hair runs ================= */
  function blurF(a, W, H, r){ const t = new Float32Array(a.length), n = 2 * r + 1; for (let y = 0; y < H; y++){ let s = 0; for (let x = -r; x <= r; x++) s += a[y * W + clamp(x, 0, W - 1)]; for (let x = 0; x < W; x++){ t[y * W + x] = s / n; s += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)]; } } for (let x = 0; x < W; x++){ let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, H - 1) * W + x]; for (let y = 0; y < H; y++){ a[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } } return a; }
  // Chamfer distance from the seeds, only travelling through cells where ok() is true.
  function travel(W, H, seed, ok){ const D = new Float32Array(W * H).fill(1e6); for (let i = 0; i < D.length; i++) if (seed(i)) D[i] = 0; const n = [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]; for (let p = 0; p < 10; p++){ let ch = 0; for (const s of [1, -1]) for (let q = 0; q < D.length; q++){ const i = s > 0 ? q : D.length - 1 - q; if (!ok(i)) continue; const x = i % W, y = (i / W) | 0; for (const [a, b, c] of n){ const u = x + a * s, v = y + b * s; if (u < 0 || v < 0 || u >= W || v >= H) continue; const d = D[v * W + u] + c; if (d < D[i] - .01){ D[i] = d; ch++; } } } if (!ch) break; } return D; }
  function rng(s){ return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
  function flat(a, use){ const v = []; for (let i = 0; i < a.length; i += 3) if (use(i)) v.push(a[i]); v.sort((x, y) => x - y); if (v.length < 8) return a; for (let i = 0; i < a.length; i++){ let lo = 0, hi = v.length; while (lo < hi){ const m = (lo + hi) >> 1; if (v[m] < a[i]) lo = m + 1; else hi = m; } a[i] = lo / v.length; } return a; }

  function prepare(seg, face){
    if (seg.geo && seg.geo.face === !!face) return seg.geo;
    const { W, H, mask, base } = seg, k = Math.max(1, Math.max(W, H) / 250), gw = Math.round(W / k), gh = Math.round(H / k), hair = new Float32Array(gw * gh), lu = new Float32Array(gw * gh), d = base.data;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){ const X0 = Math.min(W - 1, Math.round((x + .5) * k - .5)), Y0 = Math.min(H - 1, Math.round((y + .5) * k - .5)), i = Y0 * W + X0; hair[y * gw + x] = mask[i]; lu[y * gw + x] = .3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]; }
    const on = i => hair[i] > .35; let top = gh, bot = 0, sx = 0, sn = 0; for (let i = 0; i < hair.length; i++) if (hair[i] > .5){ const y = (i / gw) | 0; if (y < top) top = y; if (y > bot) bot = y; } const span = Math.max(4, bot - top);
    for (let i = 0; i < hair.length; i++) if (hair[i] > .5 && ((i / gw) | 0) < top + span * .2){ sx += i % gw; sn++; }
    const F = face && face.box ? { x: face.box.cx / k, y: face.box.cy / k, w: face.box.w / k, h: face.box.h / k } : null, ax = F ? F.x : sn ? sx / sn : gw / 2;
    // length from the crown, following the hair rather than straight down
    const crown = F ? F.w * .32 : Math.max(3, span * .1), len = travel(gw, gh, i => on(i) && ((i / gw) | 0) <= top + span * .05 + 1 && Math.abs(i % gw - ax) < crown, on);
    for (let i = 0; i < len.length; i++) if (len[i] > 1e5) len[i] = on(i) ? Math.max(0, ((i / gw) | 0) - top) * 1.05 : 0;
    const lv = []; for (let i = 0; i < len.length; i++) if (hair[i] > .5) lv.push(len[i]); lv.sort((a, b) => a - b); const max = lv[Math.floor(lv.length * .985)] || 1; for (let i = 0; i < len.length; i++) len[i] = Math.min(1, len[i] / max); spread(len, hair, gw, gh); blurF(len, gw, gh, 1);
    // how far out from the parting each strand sits, row by row
    const inner = new Float32Array(gw * gh), side = new Float32Array(gw * gh); for (let y = 0; y < gh; y++){ let l = 0, r = 0; for (let j = Math.max(0, y - 2); j <= Math.min(gh - 1, y + 2); j++) for (let x = 0; x < gw; x++) if (hair[j * gw + x] > .5){ l = Math.max(l, ax - x); r = Math.max(r, x - ax); } for (let x = 0; x < gw; x++){ const dx = x - ax, m = Math.max(3, dx < 0 ? l : r); side[y * gw + x] = dx / Math.max(6, (l + r) / 2); inner[y * gw + x] = 1 - Math.min(1, Math.abs(dx) / m); } } blurF(inner, gw, gh, 2);
    // distance to the face, and the front section above the brows
    let near = null; if (F){ near = travel(gw, gh, i => { const x = (i % gw - F.x) / (F.w * .5), y = (((i / gw) | 0) - F.y) / (F.h * .5); return x * x + y * y < 1; }, () => true); for (let i = 0; i < near.length; i++) near[i] /= F.w; }
    // strand direction from the photo itself, steadied by the way the length runs
    // (weak texture, as in very straight dark hair, says little on its own: there the length decides, so strands stay long and whole)
    const jx = new Float32Array(gw * gh), jy = new Float32Array(gw * gh), jt = new Float32Array(gw * gh), at = (a, x, y) => a[clamp(y, 0, gh - 1) * gw + clamp(x, 0, gw - 1)], lx = new Float32Array(gw * gh), ly = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){ const i = y * gw + x; if (hair[i] < .3) continue; const gx = at(lu, x + 1, y) - at(lu, x - 1, y), gy = at(lu, x, y + 1) - at(lu, x, y - 1), m = Math.hypot(gx, gy) + 1; jx[i] = -(gx * gx - gy * gy) / m; jy[i] = -(2 * gx * gy) / m; jt[i] = m; const hx = at(len, x + 1, y) - at(len, x - 1, y), hy = at(len, x, y + 1) - at(len, x, y - 1), h = Math.hypot(hx, hy) + 1e-5; lx[i] = (hx * hx - hy * hy) / h; ly[i] = 2 * hx * hy / h; }
    [jx, jy, jt].forEach(a => { blurF(a, gw, gh, 3); blurF(a, gw, gh, 2); }); blurF(lx, gw, gh, 4); blurF(ly, gw, gh, 4);
    const vx = new Float32Array(gw * gh), vy = new Float32Array(gw * gh); let coh = 0, cn = 0; for (let i = 0; i < jx.length; i++){ const c = Math.hypot(jx[i], jy[i]) / (jt[i] + 1e-3), q = ss(.25, .6, c), h = Math.hypot(lx[i], ly[i]) + 1e-6, n = jt[i] + 1e-3, X1 = jx[i] / n * q * 1.6 + lx[i] / h * (.55 - .35 * q), Y1 = jy[i] / n * q * 1.6 + ly[i] / h * (.55 - .35 * q), a = Math.atan2(Y1, X1) / 2; vx[i] = Math.cos(a); vy[i] = Math.sin(a); if (hair[i] > .6){ coh += c; cn++; } }
    // averages a field along the strands, so anything built from it runs with the hair
    const along = (n, steps, low) => { const o = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){ const i = y * gw + x; if (hair[i] < .05){ o[i] = n[i]; continue; } let s = n[i], c = 1; for (const q of [1, -1]){ let px = x, py = y, dx = vx[i] * q, dy = vy[i] * q; for (let t = 0; t < steps; t++){ px += dx; py += dy; const u = Math.round(px), v = Math.round(py); if (u < 0 || v < 0 || u >= gw || v >= gh) break; const j = v * gw + u; if (hair[j] < .2) break; const f = vx[j] * dx + vy[j] * dy < 0 ? -1 : 1; dx = vx[j] * f; dy = vy[j] * f; if (low){ if (n[j] < s) s = n[j]; } else { s += n[j]; c++; } } } o[i] = s / c; } return o; };
    const strands = (r, steps, seedN) => { const n = new Float32Array(gw * gh), R = rng(seedN); for (let i = 0; i < n.length; i++) n[i] = R(); if (r) blurF(n, gw, gh, r); return flat(along(n, steps), i => hair[i] > .5); };
    const broad = strands(2, 64, 7), mid = strands(1, 46, 23), fine = strands(0, 22, 11); blurF(broad, gw, gh, 1);
    if (near){ near = along(near, 110, true); blurF(near, gw, gh, 1); }   // a strand that brushes the face belongs to the front, all the way down
    let fx = null, fy = null; if (F){ fx = new Float32Array(gw * gh); fy = new Float32Array(gw * gh); for (let i = 0; i < fx.length; i++){ fx[i] = Math.abs(i % gw - F.x) / F.w; fy[i] = (((i / gw) | 0) - (F.y - F.h * .5)) / F.h; } fx = along(fx, 14); }
    const up = a => { if (!a) return null; const o = new Float32Array(W * H); for (let y = 0; y < H; y++){ const v = clamp((y + .5) / k - .5, 0, gh - 1), y0 = v | 0, y1 = Math.min(gh - 1, y0 + 1), fy = v - y0; for (let x = 0; x < W; x++){ const u = clamp((x + .5) / k - .5, 0, gw - 1), x0 = u | 0, x1 = Math.min(gw - 1, x0 + 1), fx = u - x0; o[y * W + x] = (a[y0 * gw + x0] * (1 - fx) + a[y0 * gw + x1] * fx) * (1 - fy) + (a[y1 * gw + x0] * (1 - fx) + a[y1 * gw + x1] * fx) * fy; } } return o; };
    return (seg.geo = { face: !!face, len: up(len), side: up(side), inner: up(inner), near: up(near), fx: up(fx), fy: up(fy), broad: up(broad), mid: up(mid), fine: up(fine), coh: coh / (cn || 1) });
  }
  // Carries values a little past the hair's edge so soft edges pick up the right length.
  function spread(a, hair, W, H){ for (let p = 0; p < 4; p++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++){ const i = y * W + x; if (hair[i] > .35 || a[i] > 0) continue; const m = Math.max(a[i - 1], a[i + 1], a[i - W], a[i + W]); if (m > 0) a[i] = m; } }
  function small(seg, w){
    const W = Math.min(seg.W, w), H = Math.round(seg.H * W / seg.W), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = seg.W; a.height = seg.H; a.getContext('2d').putImageData(seg.base, 0, 0); b.width = W; b.height = H; const x = b.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, W, H);
    const pick = s => { if (!s) return null; const o = new Float32Array(W * H), kx = seg.W / W, ky = seg.H / H; for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) o[y * W + q] = s[Math.min(seg.H - 1, ((y + .5) * ky) | 0) * seg.W + Math.min(seg.W - 1, ((q + .5) * kx) | 0)]; return o; };
    const g = seg.geo || prepare(seg), geo = {}; Object.keys(g).forEach(n => { geo[n] = g[n] instanceof Float32Array ? pick(g[n]) : g[n]; }); return { W, H, base: x.getImageData(0, 0, W, H), mask: pick(seg.mask), stats: seg.stats, how: seg.how, geo };
  }

  /* ================= painting ================= */
  // Where a layer goes. Returns how much of each of its colours lands on this pixel.
  function place(pl, g, i, w, front){
    const l = g.len[i], b = g.broad[i], e = g.mid[i], f = g.fine[i], s = g.side[i]; w[0] = w[1] = w[2] = 0; let t;
    switch (pl){
      case 'gloss': w[0] = .55; break;
      case 'balayage': t = ss(.1, .74, l + (b - .5) * .16); w[0] = t * (.38 + .62 * ss(.28, .7, b)); break;
      case 'melt': w[0] = .72 + .28 * ss(.2, .8, l); break;
      case 'tiger': t = ss(.05, .26, l); w[0] = t * ss(.5, .62, b); w[1] = t * ss(.78, .88, b) * .95; w[0] *= 1 - w[1]; break;
      case 'streaks': w[0] = ss(.76, .86, b) * ss(.02, .2, l); break;
      case 'money': t = g.near ? (1 - ss(.03, .13, g.near[i] + (e - .5) * .08 + (b - .5) * .05)) * ss(.02, .13, l) * Math.max(ss(.2, .36, g.fx[i] + (e - .5) * .1), ss(.3, .5, g.fy[i])) * (1 - ss(.52, .74, g.fx[i] + (e - .5) * .14)) : (1 - ss(.09, .24, Math.abs(Math.abs(s) - .82) + (e - .5) * .1)) * ss(.1, .3, l) * .9; w[0] = t * (.55 + .45 * ss(.15, .6, e * .75 + f * .25)); break;
      case 'halo': { // a ring of fine pieces: each strand starts and stops in its own place, and her own hair shows between them
        const st = .07 + (e - .5) * .05, en = .24 + (e - .5) * .13 + (b - .5) * .06; w[0] = ss(st, st + .09, l) * (1 - ss(en - .1, en + .12, l)) * (.2 + .8 * ss(.25, .72, e * .8 + f * .2)); break; }
      case 'peek': case 'under': case 'rainbow': {
        const r = front ? ss(.4, .52, g.inner[i] + (b - .5) * .22) * ss(.3, .44, l + (f - .5) * .06) + ss(.8, .9, l + (b - .5) * .1) * .5 : ss(.52, .66, l + (b - .5) * .24 + (1 - g.inner[i]) * .12);
        t = Math.min(1, r); w[0] = pl === 'peek' ? t * (.3 + .7 * ss(.2, .5, b * .6 + e * .4)) : t * (.7 + .3 * ss(.15, .5, e)); break; }
      case 'split': t = ss(-.045, .045, s + (b - .5) * .1); w[0] = 1 - t; w[1] = t; break;
      case 'dip': w[0] = ss(.54, .7, l + (f - .5) * .1 + (b - .5) * .14); break;
      case 'thirds': t = ss(.5, .66, l + (b - .5) * .14); { const q = s + (b - .5) * .14, a = 1 - ss(-.36, -.28, q), c = ss(.28, .36, q); w[0] = t * a; w[2] = t * c; w[1] = t * (1 - a) * (1 - c); } break;
      case 'fringe': t = g.fx ? (1 - ss(.2, .5, g.fx[i] + (e - .5) * .16 + (b - .5) * .08)) * (1 - ss(.08, .42, g.fy[i] + (e - .5) * .22)) : 1 - ss(.08, .26, l + (e - .5) * .1); w[0] = t * ss(.0, .07, l + (f - .5) * .04) * (.55 + .45 * ss(.2, .65, f * .5 + e * .5)); break;
      case 'fade': t = ss(.18, .82, l + (b - .5) * .2); w[0] = 1 - t; w[1] = t; break;
      default: w[0] = 1;
    }
  }
  function render(seg, look, over){
    const g = seg.geo || prepare(seg), { W, H, mask, stats } = seg, src = seg.base.data, out = new ImageData(W, H), d = out.data; d.set(src);
    const Lh = Math.max(.012, stats.Lh), w = [0, 0, 0], front = !!g.face, now = over === 'now';
    const ls = look.layers.map(l => { const cs = (l.many || [l.hex, l.hex2 || l.hex, l.hex3 || l.hex]).map(h => { const c = rgb(h).map(v => LIN[v]), Y = Math.max(.004, .2126 * c[0] + .7152 * c[1] + .0722 * c[2]), m = Math.max(...c), la = lab(h); return { c, Y, n: c.map(v => v / Y), film: c.map(v => .12 + .88 * v / m), viv: ss(24, 52, chroma(la)), pale: ss(58, 78, la[0]) * (1 - ss(52, 70, chroma(la))) }; }); return { pl: l.pl, body: /^(?:allover|gloss|melt|fade|split)$/.test(l.pl), amt: l.amt == null ? 1 : l.amt, cs, many: l.many ? cs.length : 0 }; });
    const top = ls.reduce((a, l) => Math.max(a, ...l.cs.map(c => c.Y)), 0), root = look.root != null ? look.root : !now && top > Lh * 1.5 ? .4 : 0;   // lightened hair keeps a little of her own root
    for (let i = 0; i < mask.length; i++){
      const m = mask[i]; if (m < .012) continue; const k = i * 4, r = LIN[src[k]], gg = LIN[src[k + 1]], b = LIN[src[k + 2]], Y = .2126 * r + .7152 * gg + .0722 * b, tex = Math.min(4, Y / Lh); let R = r, G = gg, B = b;
      for (const l of ls){
        place(l.pl, g, i, w, front); let sum = w[0] + w[1] + w[2]; if (sum < .004) continue; let nr = 0, ng = 0, nb = 0;
        for (let j = 0; j < 3; j++){ if (w[j] < .002) continue; const c = l.many ? l.cs[clamp(Math.floor((g.side[i] * .5 + .5 + (g.broad[i] - .5) * .12) * l.many), 0, l.many - 1)] : l.cs[j]; let x, y, z;
          if (now || l.pl === 'gloss' && c.Y > Lh){ const dk = Math.min(1, Math.pow(c.Y / Lh, .8)), sh = .5 * Math.max(0, tex - .7) * Y; x = r * c.film[0] * dk + c.n[0] * sh * dk * .5; y = gg * c.film[1] * dk + c.n[1] * sh * dk * .5; z = b * c.film[2] * dk + c.n[2] * sh * dk * .5; const keep = c.viv > .3 ? 1 : .8; x = r + (x - r) * keep; y = gg + (y - gg) * keep; z = b + (z - b) * keep; }
          else { const e = c.Y > Lh * 1.6 ? .66 : .88, fl = l.body ? .94 + .12 * g.fine[i] : .82 + .1 * g.fine[i] + .24 * g.mid[i], nY = c.Y * Math.pow(tex, l.body ? e : e + .08) * fl, dp = tex < 1 ? 1 + (1 - tex) * .5 * (.4 + c.viv) * (1 - c.pale) - c.pale * .12 * (1 - tex) : 1; x = c.n[0] * nY; y = c.n[1] * nY; z = c.n[2] * nY; if (dp !== 1){ x = nY + (x - nY) * dp; y = nY + (y - nY) * dp; z = nY + (z - nY) * dp; } const sp = Math.min(.55, Math.max(0, tex - 1.45) * .3); if (sp){ const q = Math.min(1, nY * 1.25); x += (q - x) * sp; y += (q - y) * sp; z += (q - z) * sp; } const mx = Math.max(x, y, z); if (mx > 1){ const q = Math.min(1, (mx - 1) / mx); x = x / mx + (1 - x / mx) * q; y = y / mx + (1 - y / mx) * q; z = z / mx + (1 - z / mx) * q; } }
          nr += Math.max(0, x) * w[j]; ng += Math.max(0, y) * w[j]; nb += Math.max(0, z) * w[j]; }
        nr /= sum; ng /= sum; nb /= sum; const a = Math.min(1, sum) * l.amt * (.95 - (l.pl === 'allover' ? .05 * g.fine[i] : 0)); R += (nr - R) * a; G += (ng - G) * a; B += (nb - B) * a;
      }
      if (root){ const q = root * (1 - ss(.015, .06 + .13 * root, g.len[i] + (g.fine[i] - .5) * .05)); R += (r - R) * q; G += (gg - G) * q; B += (b - B) * q; }
      d[k] = toS(r + (R - r) * m); d[k + 1] = toS(gg + (G - gg) * m); d[k + 2] = toS(b + (B - b) * m);
    }
    return out;
  }

  /* ================= what it would take ================= */
  const DARKW = ['', 'black', 'nearly black', 'very dark', 'dark', 'mid brown', 'light brown', 'dark blonde', 'blonde', 'light blonde', 'pale blonde'];
  function needs(look, hairHex, flags){
    const from = level(hairHex), hs = look.layers.flatMap(l => l.pl === 'gloss' ? [] : l.many || [l.hex, l.hex2, l.hex3].filter(Boolean)), bright = hs.map(h => { const q = lab(h); return Math.max(level(h), chroma(q) > 38 && q[0] > 25 ? 7 : 0); }), to = Math.max(1, ...bright), up = to - from, viv = isAsk(look);
    let text, lift = up >= 2; if (look.how === 'wash') text = 'Spray, wax or chalk. It washes out, and on dark hair it still shows because it sits on top.';
    else if (up <= 1) text = viv ? 'Your hair is light enough to take this without lightening.' : from - to >= 2 ? 'No lightening. This goes darker, and going back up later is the slow part.' : 'No lightening needed for this one.';
    else if (up <= 3) text = 'Some lightening first, where the colour goes.'; else text = 'A lot of lightening first, and that can mean more than one visit.';
    const f = flags || {}; if (lift && look.how !== 'wash'){ if (f.breaking) text = 'You said your hair is breaking. We’d say no to lightening it until that stops. A gloss or a wash-out version is safe to talk about now.'; else if (f.box) text = 'You said there’s box dye in there. It lightens slowly and unevenly, so we’d test a strand first, plan more than one visit, and say no if the strand doesn’t hold up.'; else if (f.bleached) text += ' You’ve had bleach before, so we’d test a strand before promising anything.'; }
    else if (f.breaking) text = look.how === 'wash' ? 'You said your hair is breaking. A wash-out colour sits on top and doesn’t lighten anything, so it’s the kinder way to play.' : 'You said your hair is breaking. This one needs no lightening, so it’s a kinder choice, but we’d want to see your hair before anything goes on it.'; else if (f.box && look.how !== 'wash') text += ' With box dye in there it can come out darker than here, so we’d test a strand.';
    return { lift: lift && look.how !== 'wash', two: up >= 2, from, to, text, how: look.how || (lift ? 'lift' : 'as-is') };
  }
  const isVivid = hex => { let k = near(hex); const q = lab(hex); return COLOURS[k].v && dE(lab(COLOURS[k].hex), q) < 34 || (hue(q) > 100 && hue(q) < 345 && chroma(q) > 14); };
  const isAsk = look => look.menu === true ? false : look.how === 'wash' || look.ask === true || look.layers.some(l => l.many || [l.hex, l.hex2, l.hex3].filter(Boolean).some(isVivid) || ['split', 'halo', 'fringe', 'rainbow', 'thirds', 'peek', 'under'].includes(l.pl));
  function near(hex){ const q = lab(hex); let b = 'honey', bd = 1e9; Object.keys(COLOURS).forEach(k => { const d = dE(lab(COLOURS[k].hex), q); if (d < bd){ bd = d; b = k; } }); return b; }
  const main = look => (look.layers.find(l => l.main) || look.layers[look.layers.length - 1]), body = look => look.layers.find(l => l.pl === 'allover' || l.pl === 'melt') || main(look), family = look => { const c = COLOURS[keyOf(body(look))]; return c.v || c.f; };
  // her own word for a colour wins while the shade is still close to it
  const keyOf = (l, h) => { const v = l[h || 'hex'], k = near(v), t = l.as && l.as.find(a => { const p = lab(COLOURS[a].hex), q = lab(v); return Math.hypot((p[0] - q[0]) * .7, p[1] - q[1], p[2] - q[2]) < 21; }); return t || k; };
  const nameOf = look => { if (look.name) return look.name; const m = look.layers.length > 1 ? look.layers[look.layers.length - 1] : main(look), a = COLOURS[keyOf(m)].name; if (m.hex2 && m.pl !== 'tiger'){ const b = COLOURS[keyOf(m, 'hex2')].name.toLowerCase(); return m.pl === 'split' ? `${a} and ${b}, half and half` : `${a} into ${b}`; } const bd = body(look); if (bd !== m && look.layers.length > 1){ const n0 = COLOURS[keyOf(bd)].name; return `${n0}, ${a.toLowerCase()} ${PLACES[m.pl] === 'balayage' ? 'pieces' : PLACES[m.pl]}`; } return m.pl === 'allover' ? a : m.pl === 'gloss' ? a + ' gloss' : m.pl === 'balayage' ? a + ' balayage' : m.pl === 'melt' ? a + ' root melt' : `${a} ${PLACES[m.pl]}`; };

  /* ================= plain words ================= */
  // word or phrase -> colour(s). Longer phrases first so "strawberry blonde" is not read as "blonde".
  const NOUN = [
    ['autumn leaves|autumn|fall leaves|leaves in october|conkers?', 'cinnamon', 'honey', 'balayage'], ['tiger ?(?:eye|’s eye|\'s eye)', 'bronze', 'honey', 'tiger'], ['strawberry blonde?|strawberry', 'strawberry'], ['rose ?gold', 'rose'], ['dusty pink|baby pink|pastel pink|soft pink|pale pink|candy ?floss|blush', 'pink'], ['hot pink|neon pink|bright pink|fuchsia|barbie', 'hotpink'], ['magenta|raspberry', 'magenta'], ['pink', 'pink'],
    ['mushroom|taupe', 'mushroom'], ['(?:gr[ea]y|ash(?:y)?|smok(?:y|ey)) blonde?', 'pearl'], ['dirty blonde?|mousy|dishwater', 'sand'], ['platinum|bleach(?:ed)? blonde?|white blonde?|marilyn|daenerys|targaryen', 'platinum'], ['ic(?:y|e) blonde?|icy|ice queen|cool blonde?', 'champagne'], ['champagne|prosecco', 'champagne'], ['pearl|oyster|beige|nude|oat ?milk', 'pearl'], ['butter(?:y)?|butter blonde?|vanilla|custard', 'butter'], ['honey|golden syrup|golden|gold(?!en gate)', 'honey'], ['wheat|straw|hay|sandy|sand|beach blonde?|surfer|sun ?-?kissed', 'wheat'], ['toffee|fudge|biscoff', 'toffee'], ['caramel|dulce de leche|salted caramel|latte', 'caramel'], ['bronze|bronde', 'bronze'], ['blonde?|fair', 'sand'],
    ['copper(?:y)?|new penny|penny', 'copper'], ['pumpkin|bright orange|neon orange|traffic cone|orange', 'orange'], ['ginger|redhead|red head|irish red|peaky|weasley', 'ginger'], ['cinnamon|spice|paprika|turmeric', 'cinnamon'], ['rust|terracotta|brick|fox', 'rust'], ['peach|apricot', 'peach'], ['coral|salmon', 'coral'],
    ['black cherry|cherry cola|cherry', 'cherry'], ['wine|burgundy|merlot|mulled wine|beetroot|claret', 'wine'], ['plum|aubergine|eggplant|blackberry', 'plum'], ['mahogany', 'mahogany'], ['auburn|henna red|deep red|dark red', 'auburn'], ['bright red|fire ?engine|post ?box|ariel|little mermaid|rihanna|ruby|scarlet|red', 'red'],
    ['blue black|blue-black|raven|jet black|liquorice|goth', 'blueblack'], ['black', 'black'], ['espresso|black coffee|dark chocolate|bitter chocolate', 'espresso'], ['choc(?:olate)?|mocha|cocoa|cola|guinness|stout', 'mocha'], ['walnut|hazelnut|nutty|nut brown', 'walnut'], ['chestnut|conker brown', 'chestnut'], ['ash(?:y)? brown|ash(?:y)?|smoky|smokey', 'ash'], ['brunette|brown', 'chestnut'],
    ['smok(?:ed|y|ey) lilac|dusty lilac|dusty lavender', 'smokedlilac'], ['lilac|lavender|pastel purple|parma violet|wisteria', 'lilac'], ['violet|purple|amethyst|prince', 'purple'], ['silver|grey|gray|steel|granny hair|gandalf', 'silver'], ['slate|storm(?:y)?|charcoal|gunmetal|rain ?cloud', 'slate'], ['white', 'white'],
    ['midnight blue|midnight|navy|denim', 'navy'], ['pastel blue|baby blue|pale blue|sky blue|sky', 'sky'], ['mermaid|teal|turquoise|peacock|aqua|the sea|ocean', 'teal'], ['electric blue|cobalt|blue', 'blue'], ['mint|pistachio|seafoam', 'mint'], ['emerald|bottle green|forest|billie eilish', 'green'], ['shamrock|kermit|grass|green', 'shamrock'], ['lemon|neon yellow|yellow', 'yellow']
  ].map(([rx, a, b, pl]) => ({ rx: new RegExp('\\b(?:' + rx + ')\\b', 'i'), a, b, pl }));
  const PL = [['half and half|half[- ]?(?:&|n)[- ]?half|half [a-z ]{3,18} half|split|cruella', 'split'], ['money ?piece|face ?fram\\w*|(?:around|beside|near|by) (?:my|the) face|at the front|front (?:bits?|pieces?|streaks?)|front', 'money'], ['fringe|bangs', 'fringe'], ['halo', 'halo'], ['peek ?-?a ?-?boo|hidden|secret|hide|can hide', 'peek'], ['under(?:neath|lights?| ?layer)?|below|inside', 'under'], ['dip ?-?dye\\w*|dipped|tips|(?:on|at|to) the (?:ends|bottom)|just the ends|only the ends|ends', 'dip'], ['chunky|streaks?|stripes?|bold pieces|skunk', 'streaks'], ['ribbons?', 'tiger'], ['balayage|highlights?|babylights?|foils?|hand ?-?painted|ombr[eé]|bits? through|pieces? through|lived ?-?in', 'balayage'], ['root ?melt|shadow root|melt', 'melt'], ['gloss|glaze|sheen|tint|hint of|touch of colour', 'gloss'], ['all ?-?over|whole head|full head|everywhere|solid|one colour|all of it', 'allover']].map(([r, p]) => [new RegExp('\\b(?:' + r + ')\\b', 'i'), p]);
  const TINY = /\b(?:a (?:tiny|wee|little) bit|a bit|bit|slightly|a touch|touch|a little|tad|smidge|slight|just|hint|not much)\b/i, HUGE = /\b(?:much|way|a lot|lots|loads|really|very|far|super|so much|completely|totally|seriously|proper(?:ly)?)\b/i;
  const NOT = '(?:not (?:too|so|very|as|that|quite so|overly)?|less|no|without(?: the)?|isn’t|isn\'t|never|minus|lose the|drop the|hate(?: the)?|don’t want(?: any)?|don\'t want(?: any)?|do not want(?: any)?|take out the|tone down the|fewer|nothing)';
  const AX = [ // name, words, what it does in Lab [L, a, b, chroma x], opposite word for "less"
    ['lighter', 'light(?:er|en)?|bright(?:er|en)?|paler|fairer|blonder|up a (?:shade|level)', [11, 0, 1, 1]], ['darker', 'dark(?:er|en)?|deep(?:er|en)?|richer|down a (?:shade|level)|moodier', [-11, 0, 0, 1]], ['warmer', 'warm(?:er|th)?|golden(?:er)?|toastier|cosier|sunnier', [0, 3, 9, 1.05]], ['cooler', 'cool(?:er)?|ashier|colder|icier|frostier', [0, -3, -10, .92]], ['softer', 'soft(?:er|en)?|subtl(?:e|er)|muted|natural(?:-looking)?|gentler|quieter|calm(?:er)?|toned? ?down|wearable|work ?-?safe|for work', [2, 0, 0, .8]], ['bolder', 'bold(?:er)?|braver|louder|stronger|more intense|intense|vivid|punchier|wilder|crazier|stand ?out|pop', [0, 0, 0, 1.32]]
  ].map(a => [a[0], new RegExp('\\b(?:' + a[1] + ')\\b', 'i'), a[2]]);
  const LESS = [['yellow|brass(?:y|iness)?|gold(?:en)?', [0, -1, -11, .95], 'less yellow'], ['orange|copper(?:y)?|ginger', [0, -6, -6, .92], 'less orange'], ['red|pink|rosy', [0, -7, 1, .97], 'less red'], ['grey|gray|ash(?:y)?|flat|dull|muddy|drab', [1, 3, 7, 1.12], 'less flat'], ['purple|violet|lilac', [0, -5, 7, .92], 'less purple'], ['green', [0, 7, 1, .95], 'less green'], ['blue', [0, 1, 8, .92], 'less blue'], ['warm|warmth', [0, -3, -10, .92], 'less warm'], ['cool|cold|icy', [0, 3, 9, 1.05], 'less cool'], ['dark|black|heavy', [10, 0, 0, 1], 'not as dark'], ['light|blonde?|bright|pale|white', [-10, 0, 0, 1], 'not as light'], ['stripy|stripey|chunky|harsh|obvious|fake|bold|strong|much|loud|vivid', [0, 0, 0, .76], 'softer']].map(a => [new RegExp('\\b' + NOT + ' (?:(?:too|so|that|as|very|a bit|any|much|of the|the) )*(?:' + a[0] + ')\\b', 'i'), a[1], a[2]]);
  const MORE = [['yellow|gold(?:en)?', [0, 1, 11, 1.05], 'more golden'], ['orange|copper(?:y)?|ginger', [0, 8, 8, 1.08], 'more copper'], ['red', [-1, 12, 3, 1.05], 'more red'], ['pink|rosy', [1, 10, -5, 1], 'pinker'], ['purple|violet', [-1, 8, -10, 1.05], 'more purple'], ['grey|gray|ash(?:y)?|smok(?:y|ey)', [0, -2, -4, .72], 'ashier'], ['brown', [-5, 2, 2, .88], 'browner'], ['colou?r|pigment', [0, 0, 0, 1.28], 'more colour']].map(a => [new RegExp('\\b(?:more|extra|bit|touch|tad|hint of|bring (?:out|up) the|add(?: some| a bit of)?) (?:of )?(?:' + a[0] + ')\\b|\\b(?:' + ({ red: 'redder', yellow: 'yellower|goldener' }[a[0].split('|')[0]] || 'zzzz') + ')\\b', 'i'), a[1], a[2]]);
  // Warm hair colours may only turn a little at a time: "copper, less red" has to stay copper, and gold must never tip into green.
  const shift = (hex, [l, a, b, c], k) => {
    const q = lab(hex), m = 1 + (c - 1) * k, L = clamp(q[0] + l * k, 7, 94); let A = (q[1] + a * k) * m, B = (q[2] + b * k) * m;
    const D = 180 / Math.PI, h0 = Math.atan2(q[2], q[1]) * D, h1 = Math.atan2(B, A) * D, r = Math.hypot(A, B);
    if (Math.hypot(q[1], q[2]) > 12 && h0 > 20 && h0 < 84 && h1 > h0){ const h = Math.min(h1, h0 + 8, Math.max(h0, 77)) / D; A = r * Math.cos(h); B = r * Math.sin(h); }
    return unlab([L, A, B]);
  };
  const all = (look, v, k, only) => { look.layers.forEach((l, i) => { if (only && !only(l, i)) return; ['hex', 'hex2', 'hex3'].forEach(h => { if (l[h]) l[h] = shift(l[h], v, k); }); }); };
  const NAT = ['balayage', 'melt', 'allover', 'gloss'];

  function say(text, look, ctx){
    ctx = ctx || {}; const raw = String(text || '').trim(), t0 = raw.replace(/[‘’]/g, '’').replace(/\s+/g, ' '), flags = {}, did = []; let t = ' ' + t0.toLowerCase().replace(/’/g, '’') + ' ', ask = '';
    if (!raw) return { ok: false, line: 'Type a few words first.', flags };
    if (/\b(break(?:ing|s|age)?|snapp?(?:ing|ed|s)|falling out|fried|destroyed|damaged|like straw)\b/.test(t)) flags.breaking = true; if (/\b(box(?:ed)? ?dye\w*|supermarket (?:dye|colour)|home dye\w*|dyed it myself|henna)\b/.test(t)) flags.box = true; if (/\b(bleach(?:ed)?|been lightened)\b/.test(t) && !/bleach(?:ed)? blonde?/.test(t)) flags.bleached = true;
    if (/\b(undo|go back|back to (?:the last|the one before)|previous|the one before|last one)\b/.test(t)) return { ok: true, undo: true, line: 'Back one step.', flags };
    if (/\b(start (?:again|over)|reset|scrap (?:it|that)|my (?:own|natural) colour|how it (?:is|was)|nothing)\b/.test(t) && !/\bnothing (?:too|like)/.test(t)) return { ok: true, reset: true, line: 'Back to where we started.', flags };
    if (/\b(surprise|dealer’?s choice|you (?:pick|choose|decide)|anything)\b/.test(t)) return { ok: true, surprise: true, line: 'Right so. Here’s one from us.', flags };
    let lk = clone(look); delete lk.name; delete lk.id; delete lk.blurb; delete lk.menu; delete lk.how;
    // years, and people we cannot see
    const past = /\b(?:what|like|the (?:one|colour)|colou?r) (?:i|we) (?:had|used to have|got|did|was)\b|\b(?:19|20)\d\d\b|\bbefore the (?:baby|wedding|summer)\b|\bused to (?:be|have)\b/.test(t), other = /\blike (?:my|her|his) (?:sister|mam|mum|mother|friend|cousin|daughter)\b/.test(t);
    const rest = s => { t = t.replace(s, ' '); }, amount = s => TINY.test(s) ? .5 : HUGE.test(s) ? 1.7 : 1;
    const near5 = m => t.slice(Math.max(0, m.index - 14), m.index + m[0].length + 2);
    // 1. roots on their own
    let m; const spot = []; if ((m = /\b(?:no|without(?: any)?|lose the|hide the) (?:dark )?(?:re)?(?:roots?|growth)\b/.exec(t))){ spot.push('noroot'); rest(m[0]); }
    if ((m = /\b(?:dark(?:er)?|deep(?:er)?|shadow(?:ed|y)?|natural|my own|keep(?: the| my)?|leave(?: the| my)?|soft(?:er)?)\s+(?:(?:at|on|around|near)\s+)?(?:the |my )?roots?\b(?: (?:alone|dark))?|\broots? (?:dark(?:er)?|deep(?:er)?|natural|alone|left)\b/.exec(t))){ spot.push('root'); rest(m[0]); }
    if ((m = /\b(?:no|without(?: any)?|lose the) (?:dark )?roots?\b|\b(?:colour|right) (?:right )?(?:up )?to the roots?\b|\blight(?:er)? (?:at |on )?(?:the |my )?roots?\b/.exec(t))){ spot.push('noroot'); rest(m[0]); }
    // 2. "not too red", "less yellow"
    for (const [rx, v, w] of LESS){ if ((m = rx.exec(t))){ did.push([w, v, amount(near5(m)) * (/\b(?:no|without|nothing|don)/.test(m[0]) ? 1.5 : 1)]); rest(m[0]); } }
    let ends = 0; if ((m = /\b(?:(a bit|a little|slightly|much|way) )?(light|bright|dark)(?:er)? (?:at |on |towards |through )?(?:the |my )?(?:ends|tips|bottom)\b|\b(?:ends|tips) (?:a bit |much )?(light|bright|dark)(?:er)?\b/.exec(t))){ ends = /dark/.test(m[0]) ? -1 : 1; ends *= amount(m[0]); rest(m[0]); }
    // 3. "more red"
    for (const [rx, v, w] of MORE){ if ((m = rx.exec(t))){ did.push([w, v, amount(near5(m))]); rest(m[0]); } }
    // 4. named colours, in the order she said them
    const got = []; let s2 = t; for (const n of NOUN){ let q; while ((q = n.rx.exec(s2)) && got.length < 4){ got.push({ at: q.index, n, w: q[0] }); s2 = s2.slice(0, q.index) + ' '.repeat(q[0].length) + s2.slice(q.index + q[0].length); } } got.sort((a, b) => a.at - b.at); t = s2;
    // 5. where
    let pl = null; for (const [rx, p] of PL){ if ((m = rx.exec(t))){ if (p === 'dip' && ends) continue; if (!pl) pl = p; rest(m[0]); } }
    // 6. lighter, darker, warmer ...
    for (const [w, rx, v] of AX){ if ((m = rx.exec(t))){ const pre = t.slice(Math.max(0, m.index - 9), m.index); if (/\bnot |\bno |less /.test(pre)) continue; did.push([w, v, amount(near5(m))]); rest(m[0]); } }
    const said = []; let changed = false;
    if (got.length){
      changed = true; const A = got[0].n, B = got[1] && got[1].n, to = /\b(?:to|into|fading|then|going)\b/.test(t) || /ombr/i.test(raw), where = pl || A.pl || (B && /\b(?:underneath|under)\b/.test(raw) ? 'peek' : null);
      if (B && pl === 'split') lk = { layers: [{ hex: X(A.a), hex2: X(B.a), pl: 'split' }] };
      else if (B && pl && !NAT.includes(pl)) lk = { layers: [{ hex: X(A.a), pl: 'allover' }, { hex: X(B.a), pl, main: true }] };
      else if (B && to) lk = { layers: [{ hex: X(A.a), hex2: X(B.a), pl: 'fade' }] };
      else if (B) lk = { layers: [{ hex: X(A.a), pl: 'allover', amt: .85, main: true }, { hex: X(B.a), pl: where || 'balayage' }] };
      else if (pl && !NAT.includes(pl)){ const under = lk.layers.filter(l => NAT.includes(l.pl)); lk.layers = under.concat({ hex: X(A.a), pl, main: true }); }
      else { const cur = main(lk).pl, viv = !!COLOURS[A.a].v, p = where || (NAT.includes(cur) ? (viv && cur === 'gloss' ? 'allover' : cur) : 'allover'); lk = { layers: A.b ? [{ hex: X(A.a), pl: 'allover', amt: .8, main: true }, { hex: X(A.b), pl: A.pl }] : [{ hex: X(A.a), pl: p }], root: lk.root }; }
      said.push(got.slice(0, 2).map(g => COLOURS[g.n.a].name.toLowerCase()).join(B && to ? ' into ' : ' and ') + (A.b && !B ? ` with ${COLOURS[A.b].name.toLowerCase()} pieces` : ''));
      if (pl) said.push(PLACES[pl]);
    } else if (pl){
      changed = true; const l = main(lk); if (NAT.includes(pl)){ lk.layers = lk.layers.filter(x => x === l || NAT.includes(x.pl)); l.pl = pl; } else { const under = lk.layers.filter(x => NAT.includes(x.pl) && x !== l); lk.layers = under.concat({ hex: l.hex, hex2: pl === 'split' ? (l.hex2 || ctx.hair || X('mocha')) : l.hex2, pl, main: true }); } said.push(PLACES[pl]);
    }
    if (got.length){ const as = got.slice(0, 2).map(g => g.n.a).concat(got[0].n.b || []); lk.layers.forEach(l => { if (as.includes(near(l.hex))) l.as = as; }); }
    did.forEach(([w, v, k]) => { changed = true; all(lk, v, k); if (w === 'softer') lk.layers.forEach(l => { l.amt = clamp((l.amt == null ? 1 : l.amt) * .86, .4, 1); }); if (w === 'bolder') lk.layers.forEach(l => { l.amt = clamp((l.amt == null ? 1 : l.amt) * 1.15, .3, 1); }); said.push((k < .9 ? 'a bit ' : k > 1.4 && !/^(?:less|not)/.test(w) ? 'a lot ' : '') + w); });
    if (spot.includes('root')){ changed = true; lk.root = clamp((lk.root || 0) + .75, .75, 1.6); said.push('darker at the root'); } if (spot.includes('noroot')){ changed = true; lk.root = 0; said.push('right up to the root'); }
    if (ends){ changed = true; const l = main(lk), h = shift(l.hex, [13 * ends, 0, ends > 0 ? 2 : 0, 1], 1); if (l.pl === 'fade') l.hex2 = shift(l.hex2, [13 * ends, 0, 0, 1], 1); else lk.layers.push({ hex: h, pl: 'dip', amt: .85 }); said.push(ends > 0 ? 'lighter at the ends' : 'darker at the ends'); }
    if (past) ask = changed ? 'We can’t see that far back, so tell us the colour if this isn’t it.' : 'We can’t see that far back. What colour was it?'; if (other) ask = 'We don’t have her in front of us. What colour is hers?';
    if (!changed){ const f = flags.breaking || flags.box || flags.bleached; return { ok: !!f, same: true, ask, flags, line: ask || (f ? 'Thanks for telling us. That changes what we’d do.' : 'We didn’t catch a colour in that. Try something like “copper, but softer” or “darker at the root”.') }; }
    lk.said = t0; return { ok: true, look: lk, line: 'So: ' + said.join(', ') + '.', ask, flags };
  }
  function nudge(look, w){ const a = AX.find(x => x[0] === w); const lk = clone(look); delete lk.name; delete lk.id; delete lk.blurb; delete lk.menu; delete lk.how; all(lk, a[2], .7); if (w === 'softer' || w === 'bolder') lk.layers.forEach(l => { l.amt = clamp((l.amt == null ? 1 : l.amt) * (w === 'softer' ? .88 : 1.12), .35, 1); }); return lk; }

  /* ================= the face: colours only, on the device ================= */
  let LM = null; const faceModel = () => LM || (LM = (async () => { const M = await import(FACE_URL + '/vision_bundle.mjs'), fs = await M.FilesetResolver.forVisionTasks(FACE_URL + '/wasm'), mk = delegate => M.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: .45 }); return mk('CPU'); })().catch(e => { LM = null; throw e; }));  // one still photo: the processor is quick enough and never fights the page's film for the graphics chip
  async function readFace(cv){
    let r; try { const m = await Promise.race([faceModel(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 45000))]); r = m.detect(cv); } catch (e) { return { ok: false, code: 'model', why: 'The part that reads a face didn’t load on this connection.' }; }
    const p = r.faceLandmarks && r.faceLandmarks[0]; if (!p) return { ok: false, code: 'none', why: 'There’s no face in this one. Add a photo from the front and we’ll suggest colours for you.' };
    const W = cv.width, H = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, P = i => [p[i].x * W, p[i].y * H], xs = [234, 454, 127, 356].map(i => P(i)[0]), ys = [10, 152].map(i => P(i)[1]), box = { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (ys[0] + ys[1]) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.abs(ys[1] - ys[0]) };
    const px = (x, y) => { const i = (clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 4; return [d[i], d[i + 1], d[i + 2]]; }, Yl = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    const disc = (i, rad) => { const [cx, cy] = P(i), o = []; for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) o.push(px(cx + x, cy + y)); return o; }, mid = (a, lo, hi) => { a = a.slice().sort((q, w) => Yl(q) - Yl(w)).slice(Math.floor(a.length * lo), Math.max(1, Math.ceil(a.length * hi))); return [0, 1, 2].map(j => a.reduce((s, c) => s + c[j], 0) / a.length); };
    const rad = Math.max(2, Math.round(box.w * .045)), lc = mid(disc(50, rad).concat(disc(101, rad)), .25, .75), rc = mid(disc(280, rad).concat(disc(330, rad)), .25, .75), fh = mid(disc(151, rad), .25, .75);
    const turn = Math.abs((P(1)[0] - P(234)[0]) - (P(454)[0] - P(1)[0])) / box.w, use = turn > .55 ? [(P(1)[0] - P(234)[0]) > (P(454)[0] - P(1)[0]) ? lc : rc] : [lc, rc, fh], skin0 = [0, 1, 2].map(j => use.reduce((s, c) => s + c[j], 0) / use.length), face = { box, turn, p: { top: P(10), brow: [(P(105)[0] + P(334)[0]) / 2, (P(105)[1] + P(334)[1]) / 2], l: P(234), r: P(454), nose: P(1), chin: P(152) } };
    const yS = Yl(skin0), un = Math.abs(Yl(lc) - Yl(rc)) / Math.max(1, Math.max(Yl(lc), Yl(rc)));
    if (box.w < 70) return { ok: false, face, code: 'small', why: 'Your face is a bit far away to read the colours. A closer photo will do it.' }; if (yS < 52) return { ok: false, face, code: 'dark', why: 'It’s too dark in this photo to be fair to you. Try again facing a window.' }; if (yS > 243) return { ok: false, face, code: 'bright', why: 'The light has washed the colour out of this one. Try again out of direct sun.' };
    if (un > .5 && turn < .4) return { ok: false, face, code: 'side', why: 'Half your face is in shadow here, so we’d only be guessing. Try again facing the light.' };
    // the whites of the eyes tell us what colour the light is
    const eye = (cor, iris, irisR) => { const [a, b] = cor.map(P), c = P(iris), R = Math.hypot(P(irisR)[0] - c[0], P(irisR)[1] - c[1]), w = [], ir = []; const wide = Math.abs(b[0] - a[0]); for (let y = -R * .5; y <= R * .5; y++) for (let x = Math.min(a[0], b[0]) + wide * .12; x < Math.max(a[0], b[0]) - wide * .12; x++) if (Math.abs(x - c[0]) > R * 1.25) w.push(px(x, c[1] + y)); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++){ const q = Math.hypot(x, y) / R; if (q > .5 && q < .88 && y > -R * .35) ir.push(px(c[0] + x, c[1] + y)); } return { w, ir, R }; };
    const e1 = eye([33, 133], 468, 469), e2 = eye([362, 263], 473, 474), wh = e1.w.concat(e2.w), white = wh.length > 12 ? mid(wh, .55, .92) : null; let gain = [1, 1, 1], lit = 'plain'; if (white && Yl(white) > 60){ const m = (white[0] + white[1] + white[2]) / 3; gain = white.map(v => clamp(1 + (m / Math.max(20, v) - 1) * .45, .86, 1.18)); const w = white[0] - white[2]; lit = w > 26 ? 'yellow light' : w < -8 ? 'blue light' : 'plain light'; }
    const fix = c => c.map((v, j) => clamp(v * gain[j], 0, 255)), S = lab(fix(skin0)), browI = [63, 105, 66, 293, 334, 296], brow = lab(fix(mid(browI.flatMap(i => disc(i, Math.max(1, Math.round(box.w * .012)))), 0, .45))), open = (a, b, c, e) => Math.abs(P(a)[1] - P(b)[1]) / Math.max(1, Math.hypot(P(c)[0] - P(e)[0], P(c)[1] - P(e)[1])), lids = Math.min(open(159, 145, 33, 133), open(386, 374, 362, 263)), eyes = e1.R > 4.5 && lids > .2 && turn < .55 ? lab(fix(mid(e1.ir.concat(e2.ir), .3, .8))) : null;
    const spots = [151, 9, 50, 280, 199].map(i => lab(fix(mid(disc(i, rad), .25, .75)))).filter(q => Math.abs(q[0] - S[0]) < 16).map(hue).filter(q => q < 110).sort((a, b) => a - b), h = spots.length ? spots[spots.length >> 1] : hue(S), under = h > 57 ? 'warm' : h < 43 ? 'cool' : 'neutral';
    const eh = eyes && hue(eyes), ec = eyes && chroma(eyes), eyeN = !eyes ? '' : eyes[0] < 26 || eh > 25 && eh < 72 && ec > 11 ? 'brown' : eh > 72 && eh < 100 && ec > 12 ? 'hazel' : eh >= 100 && eh < 165 && ec > 4 ? 'green' : eh >= 165 && eh < 300 ? 'blue' : 'grey';
    return { ok: true, face, light: lit, skin: { lab: S, under, hue: h }, brow: { lab: brow, tone: hue(brow) > 52 && chroma(brow) > 9 ? 'warm' : 'ash', dark: brow[0] < 34 }, eye: eyeN, contrast: S[0] - brow[0] };
  }

  // Scores every wearable shade on what was really measured, then keeps four that differ from each other.
  const x9 = k => ['black', 'blueblack', 'espresso'].includes(k);
  function suits(f, hairHex){
    const S = f.skin, hl = lab(hairHex), hi = f.contrast > 42, list = Object.keys(COLOURS).filter(k => !COLOURS[k].v || ['smokedlilac'].includes(k)).map(k => {
      const c = COLOURS[k], q = lab(c.hex), why = []; let s = 0; const add = (v, t) => { s += v; if (v > 0 && t) why.push([v, t]); };
      const w = c.t === 'w' ? 1 : c.t === 'c' ? -1 : 0;
      if (S.under === 'warm') add(w > 0 ? 2 : w < 0 ? -1.6 : .6, `Your skin reads warm here, and ${c.name.toLowerCase()} is a warm shade, so neither fights the other.`); else if (S.under === 'cool') add(w < 0 ? 2 : w > 0 ? -1.4 : .7, `Your skin reads cool here, and this is a cool shade, so neither fights the other.`); else add(w === 0 ? 1.4 : .9, 'Your skin reads neutral here, so you can go warm or cool. This sits in the middle.');
      if (f.brow.tone === 'ash') add(w < 0 ? 1.7 : w > 0 ? -.3 : .5, `Your brows are ${f.brow.dark ? 'dark and ' : ''}ash, so a cooler tone at the root will look like yours.`); else add(w > 0 ? 1.5 : -.2, `There’s warmth in your brows already, so ${c.name.toLowerCase()} ties in with them.`);
      const E = { blue: ['copper', 'ginger', 'strawberry', 'peach', 'honey', 'rose'], green: ['auburn', 'copper', 'cinnamon', 'mahogany', 'cherry'], hazel: ['bronze', 'caramel', 'toffee', 'honey', 'auburn'], brown: ['chestnut', 'caramel', 'walnut', 'mocha', 'cocoa', 'bronze'], grey: ['ash', 'mushroom', 'pearl', 'champagne', 'smoke', 'smokedlilac'] }[f.eye]; if (E && E.includes(k)) add(1.9, f.eye === 'blue' && w > 0 ? 'Your eyes are blue. Warm hair sits opposite blue, so they show up more.' : f.eye === 'green' ? 'Your eyes are green, and red tones make green look greener.' : `Your eyes are ${f.eye}, and this picks up the same tone.`);
      const keep = Math.abs(q[0] - f.brow.lab[0]); add(clamp(1.6 - keep / 18, -1.5, 1.6), keep > 12 ? '' : hi ? 'About as deep as your brows, so the step between your skin and your hair stays the way it is.' : 'Close to the depth of your brows, so nothing looks added on.');
      const d = q[0] - hl[0], far = Math.abs(d); s -= Math.max(0, far - 26) / 12; if (x9(k) && hl[0] > 30) s -= 1.4; if (c.v) s -= .8;
      why.push([.1, far < 8 ? `It’s near the depth you have now, so it’s the least work and your own root blends in.` : d > 0 ? `A step lighter than now, if you want to see a change without a leap.` : `A step deeper than now, if you want to see a change without a leap.`]); return { k, c, q, s, d, why: why.sort((a, b) => b[0] - a[0]), far };
    }).sort((a, b) => b.s - a.s);
    // four that differ: at least one lighter and one deeper than now when there is room for it, never the same reason twice
    const out = [], used = new Set(), kind = x => x.d > 7 ? 'up' : x.d < -7 ? 'down' : 'near', take = x => { const r = x.why.find(w => w[1] && !used.has(w[1].slice(0, 13))) || x.why[x.why.length - 1]; used.add(r[1].slice(0, 13)); out.push(Object.assign({}, x, { reason: r[1] })); };
    const free = x => !out.some(o => o === x || o.k === x.k || dE(o.q, x.q) < 15 || o.c.f === x.c.f && out.filter(z => z.c.f === x.c.f).length > 1); if (list[0]) take(list[0]); ['up', 'down', 'near'].forEach(k => { if (out.some(o => kind(o) === k) || out.length > 3) return; const x = list.slice(0, 22).find(y => kind(y) === k && free(y)); if (x) take(x); }); for (const x of list){ if (out.length > 3) break; if (free(x)) take(x); }
    return out.map(x => { const d = x.q[0] - hl[0], pl = d > 9 ? (d > 24 ? 'balayage' : 'melt') : Math.abs(d) <= 9 && dE(x.q, hl) < 22 ? 'gloss' : x.c.v ? 'allover' : d < -9 ? 'allover' : 'balayage', lk = { layers: [{ hex: x.c.hex, pl }], root: pl === 'gloss' || d < 0 ? 0 : .5 }; return { id: 'suit-' + x.k, name: nameOf(lk), layers: lk.layers, root: lk.root, ask: !!x.c.v, blurb: x.reason }; });
  }

  /* ================= surprises, outfits ================= */
  function surprise(a, brave, n, seg){
    a = a || {}; const s = JSON.stringify(a), R = rng((Array.from(s).reduce((h, c) => Math.imul(h, 31) + c.charCodeAt(0) | 0, 7) >>> 0) + (n || 0) * 7919 + brave * 13); for (let i = 0; i < 5; i++) R(); const one = l => l[Math.floor(R() * l.length)], b = clamp(+brave || 3, 1, 5);
    const warm = a.metal === 'gold' ? .8 : a.metal === 'silver' ? .2 : .5, pool = b <= 2 ? (R() < warm ? ['cinnamon', 'bronze', 'strawberry', 'rust', 'toffee', 'rose'] : ['mushroom', 'ash', 'pearl', 'mahogany', 'wine', 'smoke']) : b === 3 ? (R() < warm ? ['peach', 'copper', 'coral', 'rose', 'ginger'] : ['smokedlilac', 'slate', 'pink', 'plum', 'silver']) : (R() < warm ? ['coral', 'orange', 'hotpink', 'red', 'gold'] : ['teal', 'blue', 'purple', 'magenta', 'mint', 'green']), c1 = one(pool), c2 = one(pool.filter(x => x !== c1));
    const pl = one((b <= 1 ? ['gloss', 'melt', 'balayage'] : b === 2 ? ['balayage', 'tiger', 'melt', 'money'] : b === 3 ? ['peek', 'dip', 'fade', 'under', 'balayage', 'money'] : b === 4 ? ['dip', 'peek', 'fade', 'halo', 'under', 'streaks'] : ['split', 'fade', 'allover', 'fringe', 'halo']).filter(p => fits({ layers: [{ pl: p }] }, seg))), two = ['fade', 'split', 'tiger'].includes(pl);
    const N1 = { gloss: 'Quiet', melt: 'Slow', balayage: 'Loose', tiger: 'Striped', money: 'Front Page', peek: 'Undercover', dip: 'Dunked', fade: 'Drifting', under: 'Low', halo: 'Ringed', streaks: 'Loud', split: 'Divided', allover: 'Full', fringe: 'Forward' }; return { id: 'surprise-' + (n || 0), name: `${N1[pl]} ${COLOURS[c1].name.replace(/(^| )[a-z]/g, m => m.toUpperCase())}`, b, layers: [{ hex: X(c1), hex2: two ? X(c2) : undefined, pl }], blurb: `${COLOURS[c1].name}${two ? ' and ' + COLOURS[c2].name.toLowerCase() : ''}, ${PLACES[pl]}. ${b <= 2 ? 'Mild, for a surprise.' : b < 5 ? 'You did ask.' : 'All the way.'}` };
  }
  // Whether a look is worth suggesting on this photo. She can still ask for it in her own words.
  function fits(look, seg){
    if (!seg) return true; const pl = look.layers.map(l => l.pl);
    if (pl.some(p => p === 'money' || p === 'fringe') && !seg.face) return false;                                     // front pieces need the front of the head
    if (lab(seg.stats.hex)[0] < 36){ const coh = (seg.geo || prepare(seg, seg.face)).coh;                              // straight dark hair shows every edge: rings and ribbons read as patches
      if (coh > .44 && pl.includes('halo')) return false; if (coh > .52 && pl.some(p => ['streaks', 'tiger', 'money'].includes(p))) return false; }
    return true;
  }
  // The brave dial: the same idea quieter or louder.
  function dial(look, b){ const k = (b - 3) / 2, lk = clone(look); lk.layers.forEach(l => { ['hex', 'hex2', 'hex3'].forEach(h => { if (l[h]) l[h] = shift(l[h], [0, 0, 0, 1 + k * .38], 1); }); l.amt = clamp((l.amt == null ? 1 : l.amt) * (1 + k * .28), .35, 1); }); return lk; }
  function outfit(hex, occ){ const q = lab(hex), c = chroma(q), h = hue(q), at = (H, C2, L2) => unlab([L2, C2 * Math.cos(H * Math.PI / 180), C2 * Math.sin(H * Math.PI / 180)]), day = ['debs', 'hen', 'christmas', 'nye'].includes(occ), warm = h < 100 || h > 330;
    return [{ id: 'fit-match', name: 'Same as the outfit', how: 'wash', layers: [{ hex: c < 8 ? hex : at(h, clamp(c, 26, 60), clamp(q[0], 34, 74)), pl: day ? 'peek' : 'dip' }], blurb: day ? 'Picks up your outfit, but only when your hair moves.' : 'Your outfit’s colour on the ends.' }, { id: 'fit-against', name: 'The one that answers it', how: 'wash', layers: [{ hex: at((h + 180) % 360, 42, 56), pl: 'money' }], blurb: 'The opposite colour, at the front, so both stand out.' }, { id: 'fit-quiet', name: 'Let the outfit talk', layers: [{ hex: X(warm ? 'walnut' : 'honey'), pl: warm ? 'gloss' : 'balayage' }], blurb: warm ? 'A deep neutral gloss under a warm outfit.' : 'Soft honey, because the outfit is the cool part.' }]; }

  window.BotanicaLooks = { COLOURS, PLACES, UNUSUAL, NIGHT, OCC, prepare, small, fits, render, needs, isAsk, near, nameOf, family, main, say, nudge, dial, readFace, faceModel, suits, surprise, outfit, season, level, lab, hue, chroma, mix, X, clone };
})();
