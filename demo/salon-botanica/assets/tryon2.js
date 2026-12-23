/* Salon Botanica: try the colour on your own hair (v13 demo). A component that lives inside a page: it mounts itself in the first
   <div data-botanica-tryon></div> as soon as this file loads. On the home page assets/tryon-inline.js loads it when the section gets near;
   tryon.html is only the direct link and mounts the same component. Needs api.js; brings recommend.js, staff-media.js and mod-colour.js.
   Flow, in one place: photo (upload, camera, sample or skip) -> "I know what I want" / "Help me choose" -> one question at a time ->
   a short consultation in which each line is a step that really runs -> email or mobile -> result, stylist, times and booking.
   Free: no paid AI call. The hair is found on the device with MediaPipe Image Segmenter (hair_segmenter, pinned below), then only the
   hair is recoloured (light and texture kept). If that fails, the heuristic mask is used and the page says the preview is approximate.
   Without a photo the shade is shown on a salon photo whose mask was prepared in advance (assets/media/tryon/, source: hair-result-34 in the manifest).
   Privacy: her photo never leaves the browser. sessionStorage "botanica.tryon.session" keeps progress for this tab only.
   Saves: BotanicaMember.signUp({ source: 'try-on', noSession: true }); localStorage "botanica.tryon.v1" (answers, look, shade, stylist
   suggestion, consent), read by crm.html and members.html. Booking: SBAPI.createBooking here, or book.html with the idea prefilled.
   v15: the result is a colour studio (assets/tryon-studio.js on assets/tryon-looks.js): plain words, quick corrections, suggestions for
   her face, unusual looks, one-night colours, compare, saved looks, and "Ask the salon" for anything not on the price list.
   Page hook: SB.relayout() (home.js) is called whenever the section changes height. Events: "botanica:tryon", "botanica:booking". */
(function(){
  'use strict';
  if (window.BotanicaTryOn) return;
  const MP_VER = '1.5.0';
  const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/vision_bundle.mjs`;
  const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}/wasm`;
  const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite';
  const KEY = 'botanica.tryon.v1';
  const SAMPLE = 'assets/media/tryon/base.jpg';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const emitT = (step, extra) => { try { dispatchEvent(new CustomEvent('botanica:tryon', { detail: Object.assign({ step }, extra || {}) })); } catch (e) {} };

  /* ================= shades + profiles ================= */
  const SHADES = {
    honey:     { name: 'Honey',          hex: '#C99A5B', tone: 'warm' },
    caramel:   { name: 'Caramel',        hex: '#A8743F', tone: 'warm' },
    butter:    { name: 'Butter blonde',  hex: '#DDB977', tone: 'warm' },
    champagne: { name: 'Champagne',      hex: '#E0C9A2', tone: 'cool' },
    pearl:     { name: 'Pearl beige',    hex: '#D6C7B3', tone: 'cool' },
    copper:    { name: 'Copper',         hex: '#B5542A', tone: 'warm' },
    ginger:    { name: 'Soft ginger',    hex: '#C47A45', tone: 'warm' },
    auburn:    { name: 'Auburn',         hex: '#7E2F22', tone: 'warm' },
    cherry:    { name: 'Black cherry',   hex: '#4E1C22', tone: 'cool' },
    rose:      { name: 'Rose gold',      hex: '#C98A7E', tone: 'cool' },
    peach:     { name: 'Peach rose',     hex: '#D39C84', tone: 'warm' },
    chestnut:  { name: 'Chestnut',       hex: '#6B4329', tone: 'warm' },
    cocoa:     { name: 'Cocoa',          hex: '#5A3B2B', tone: 'neutral' },
    mocha:     { name: 'Mocha',          hex: '#4A3428', tone: 'neutral' },
    espresso:  { name: 'Espresso',       hex: '#2E211B', tone: 'cool' },
    ash:       { name: 'Ash brown',      hex: '#6E6458', tone: 'cool' },
    smoke:     { name: 'Smoky beige',    hex: '#8F8473', tone: 'cool' }
  };
  // Each profile: shades (first = hero, rest = variations), style, upkeep (1 low - 3 high), services from api.js ids, stylist id + why.
  const PROFILES = [
    { id: 'soft-honey', name: ['Soft Honey', 'Balayage'], style: 'balayage', shades: ['honey', 'caramel', 'butter', 'chestnut'], upkeep: 1, weeks: '12 to 16',
      services: ['bal-bot-half-cut', 'bal-bot-full-bd', 'tr-gloss'], stylist: 'emma', line: 'Warm, hand-painted ribbons that grow out softly.',
      tags: { feel: ['soft', 'fresh'], upkeep: ['low', 'mid'], word: ['effortless', 'romantic'], metal: ['gold', 'both'], brave: [1, 2, 3], warm: 2, light: 1 } },
    { id: 'champagne', name: ['Champagne', 'Lived-in Blonde'], style: 'balayage', shades: ['champagne', 'pearl', 'butter', 'smoke'], upkeep: 2, weeks: '10 to 12',
      services: ['bal-bot-full-cut', 'bal-fh-bd', 'ad-toner-col'], stylist: 'isolde', line: 'Bright, cool blonde with a soft root, so it looks lived-in, not stripy.',
      tags: { feel: ['fresh', 'confident'], upkeep: ['mid', 'high'], word: ['effortless', 'polished'], metal: ['silver', 'both'], brave: [3, 4], cool: 2, light: 2 } },
    { id: 'glossy-chestnut', name: ['Glossy', 'Chestnut'], style: 'gloss', shades: ['chestnut', 'cocoa', 'caramel', 'mocha'], upkeep: 1, weeks: '8 to 10',
      services: ['col-gloss-bd', 'col-gloss-cut', 'tr-gloss'], stylist: 'isolde', line: 'Your own colour, a bit deeper and a lot shinier. People will ask if you\'ve been away.',
      tags: { feel: ['soft', 'confident'], upkeep: ['low'], word: ['classic', 'polished'], metal: ['gold', 'unsure'], brave: [1, 2], warm: 1, dark: 1 } },
    { id: 'copper', name: ['Copper', 'Statement'], style: 'allover', shades: ['copper', 'ginger', 'auburn', 'peach'], upkeep: 3, weeks: '6 to 8',
      services: ['col-gloss-bd', 'ad-precolour', 'tr-olaplex'], stylist: 'emma-sophie', line: 'Proper copper. You\'ll be easy to find in a crowd.', note: 'A big change can take two visits. It depends on what\'s on your hair now.',
      tags: { feel: ['noticed', 'fresh'], upkeep: ['high'], word: ['bold', 'romantic'], metal: ['gold'], brave: [4, 5], warm: 2 } },
    { id: 'rose-glow', name: ['Rose Gold', 'Face Frame'], style: 'balayage', shades: ['rose', 'peach', 'champagne', 'honey'], upkeep: 2, weeks: '8 to 10',
      services: ['bal-face-bd', 'bal-face-cut', 'ad-toner'], stylist: 'louise', line: 'Soft rose pieces around your face, and the rest left alone.',
      tags: { feel: ['noticed', 'soft'], upkeep: ['mid'], word: ['romantic', 'bold'], metal: ['silver', 'both'], brave: [3, 4], cool: 1 } },
    { id: 'mocha-melt', name: ['Mocha', 'Root Melt'], style: 'melt', shades: ['mocha', 'cocoa', 'espresso', 'ash'], upkeep: 1, weeks: '10 to 14',
      services: ['col-semi-bd', 'col-gloss-bd', 'tr-gloss'], stylist: 'philip', line: 'Deep at the root, a touch lighter through the ends. Grows out with no line.',
      tags: { feel: ['confident', 'soft'], upkeep: ['low', 'mid'], word: ['classic', 'polished'], metal: ['silver', 'unsure', 'both'], brave: [1, 2, 3], dark: 2 } },
    { id: 'velvet-auburn', name: ['Velvet', 'Auburn'], style: 'allover', shades: ['auburn', 'cherry', 'copper', 'chestnut'], upkeep: 2, weeks: '6 to 8',
      services: ['col-gloss-bd', 'col-tint-bd', 'tr-gloss'], stylist: 'emma-sophie', line: 'A deep red that looks brown indoors and doesn\'t in the sun.', note: 'A big change can take two visits. It depends on what\'s on your hair now.',
      tags: { feel: ['confident', 'noticed'], upkeep: ['mid', 'high'], word: ['romantic', 'bold', 'classic'], metal: ['gold', 'both'], brave: [3, 4, 5], warm: 1, dark: 1 } },
    { id: 'smoky-ash', name: ['Smoky', 'Ash Brown'], style: 'melt', shades: ['ash', 'smoke', 'mocha', 'pearl'], upkeep: 2, weeks: '8 to 10',
      services: ['bal-half-bd', 'ad-toner-col', 'col-gloss-bd'], stylist: 'isolde', line: 'Cool, soft-focus brown with no brassiness.',
      tags: { feel: ['confident', 'fresh'], upkeep: ['mid'], word: ['polished', 'effortless'], metal: ['silver'], brave: [2, 3], cool: 2 } }
  ];
  const STYLE_NAME = { balayage: 'Balayage', allover: 'All-over colour', gloss: 'Gloss', melt: 'Root melt' };

  /* ================= questions ================= */
  const HAIR = { black: '#1E1916', dark: '#3A2A22', mid: '#5E4433', light: '#8A6A4E', dblonde: '#A88B62', blonde: '#D9C08E', red: '#8E3A24', grey: '#B9B5AE' };
  const HAIR_NAME = { black: 'Black', dark: 'Dark brown', mid: 'Mid brown', light: 'Light brown', dblonde: 'Dark blonde', blonde: 'Blonde', red: 'Red or copper', grey: 'Grey or silver' };
  // Pictures are the salon's own work and rooms (demo-content/manifest.json). f file, p position, z zoom, o zoom origin. c = a plain colour where no photo fits.
  const Q = [
    { id: 'feel', q: 'How do you want to feel when you walk out?', sub: 'First answer is usually the right one.', look: 'tall', opts: [
      ['confident', 'Confident', 'Like I’ve got it together', { f: 'hair-result-04.jpg' }], ['soft', 'Soft and natural', 'Like me, on a really good day', { f: 'hair-result-20.jpg', p: '50% 62%' }], ['noticed', 'Noticed', 'I want people to ask', { f: 'hair-result-11.jpg' }], ['fresh', 'A fresh start', 'I’m sick of this one', { f: 'hair-result-09.jpg' }]] },
    { id: 'upkeep', q: 'How often do you want to be in the chair?', sub: 'Be honest. Some colour needs you back in six weeks.', look: 'tall', opts: [
      ['high', 'Every 6 weeks', 'Colour right up to the root', { f: 'hair-result-15.jpg' }], ['mid', 'Every 10 to 12 weeks', 'Soft pieces, blended in', { f: 'hair-result-05.jpg' }], ['low', 'As little as possible', 'A darker root, left alone', { f: 'hair-result-25.jpg', p: '50% 40%' }]] },
    { id: 'word', q: 'Your style, in one word?', sub: 'Or the one your friends would pick.', look: 'tall five', opts: [
      ['classic', 'Classic', '', { f: 'hair-result-07.jpg' }], ['effortless', 'Effortless', '', { f: 'hair-result-23.jpg', p: '50% 45%' }], ['polished', 'Polished', '', { f: 'hair-result-36.jpg', p: '50% 55%' }], ['bold', 'Bold', '', { f: 'hair-result-35.jpg' }], ['romantic', 'Romantic', '', { f: 'hair-result-18.jpg' }]] },
    { id: 'metal', q: 'Which jewellery do you reach for?', sub: 'It’s a rough clue to whether warm or cool shades suit you.', look: 'chips', opts: [
      ['gold', 'Gold', '', { c: 'linear-gradient(135deg,#8A6420,#E3BF72 45%,#B8893A 70%,#F0D9A0)' }], ['silver', 'Silver', '', { c: 'linear-gradient(135deg,#7C8285,#E9ECEC 45%,#A5ABAD 70%,#F6F7F6)' }], ['both', 'Both', '', { c: 'linear-gradient(135deg,#B8893A,#E3BF72 49.5%,#E9ECEC 50.5%,#8F9698)' }], ['unsure', 'Not sure', '', { c: 'linear-gradient(135deg,#C9D2C4,#EEEFE6)' }]] },
    { id: 'now', q: 'What colour is your hair now?', sub: 'Near enough is fine. We’ll look properly when you’re in.', look: 'chips eight', opts: [
      ['black', 'Black', '', { f: 'hair-result-06.jpg', z: 4, o: '55% 52%' }], ['dark', 'Dark brown', '', { f: 'hair-result-07.jpg', z: 2.6, o: '50% 45%' }], ['mid', 'Mid brown', '', { f: 'hair-result-18.jpg', z: 3.4, o: '52% 45%' }], ['light', 'Light brown', '', { f: 'hair-result-27.jpg', z: 3, o: '50% 48%' }],
      ['dblonde', 'Dark blonde', '', { f: 'hair-result-15.jpg', z: 2.4, o: '45% 62%' }], ['blonde', 'Blonde', '', { f: 'hair-result-09.jpg', z: 2.8, o: '52% 58%' }], ['red', 'Red or copper', '', { f: 'hair-result-11.jpg', z: 2.4, o: '50% 45%' }], ['grey', 'Grey or silver', '', { c: 'linear-gradient(100deg,#8E8D8A,#D6D3CD 40%,#A5A29D 60%,#C9C6C0)' }]] },
    { id: 'brave', q: 'How brave are we going?', sub: 'You can go braver next time. Going back is harder.', slider: ['Barely there', 'A soft change', 'Noticeable', 'Brave', 'Show-stopper'] },
    { id: 'why', q: 'What is it for?', sub: 'If there’s a date on it, we can plan backwards.', look: 'tall', opts: [
      ['everyday', 'Every day', 'No reason, just my hair', { f: 'interior-mirrors-sun.jpg' }], ['event', 'A big event', 'Wedding, debs, a party', { f: 'interior-prosecco-trolley.jpg', p: '40% 70%' }], ['chapter', 'A big change', 'New job, new city, new me', { f: 'shopfront-sign-sunset.jpg', p: '30% 30%' }], ['because', 'Just because', 'I deserve it', { f: 'interior-refreshments.jpg', p: '60% 50%' }]] }
  ];

  /* ================= colour helpers ================= */
  function hexRgb(h){ h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgbHex(r, g, b){ return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t){ const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++){ const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const SRGB = new Uint8ClampedArray(4096); for (let i = 0; i < 4096; i++){ const c = i / 4095; SRGB[i] = Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  const toS = v => SRGB[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095) | 0];

  /* ================= state ================= */
  const FRESH = () => ({ step: 'photo', mode: '', want: null, answers: {}, trail: {}, photo: null, sample: false, seg: null, segP: null, prof: null, shade: null, style: '', leanHex: null, reads: null, made: null, match: null, chosen: '', svc: '', slot: null, booked: null, record: null, member: null, contact: null, cam: null, closed: false, from: null, look: null, hist: [], hi: 0, over: '', saved: [], cmp: [], start: null, flags: {}, said: [], asked: [], dial: 3, sn: 0, occ: '', fit: '', line: '', wasAsk: false });
  const st = FRESH();
  let api = null, D = { services: [], staff: [], settings: {} }, root = null;

  /* ================= scoring ================= */
  const score = () => ranked()[0].p;
  function ranked(){
    const a = st.answers, b = +a.brave || 3, w = st.want && st.want.shade;
    const darkNow = ['black', 'dark', 'mid'].includes(a.now), lightNow = ['dblonde', 'blonde', 'grey'].includes(a.now), redNow = a.now === 'red';
    return PROFILES.map(p => {
      const t = p.tags; let s = 0;
      if (w) s += p.shades[0] === w ? 12 : p.shades.includes(w) ? 7 : SHADES[p.shades[0]].tone === SHADES[w].tone ? 2 : 0; // she told us the colour, so it leads
      if (t.feel.includes(a.feel)) s += 3;
      if (t.upkeep.includes(a.upkeep)) s += 3;
      if (t.word.includes(a.word)) s += 2;
      if (t.metal.includes(a.metal)) s += 2;
      if (a.brave == null) s += 0; else if (t.brave.includes(b)) s += 3; else s -= Math.min(...t.brave.map(x => Math.abs(x - b)));
      if (a.metal === 'gold') s += (t.warm || 0); if (a.metal === 'silver') s += (t.cool || 0);
      if (darkNow) s += (t.dark || 0) - (t.light || 0) * (b < 4 ? 1.5 : 0.5);
      if (lightNow) s += (t.light || 0);
      if (redNow && /copper|auburn/.test(p.id)) s += 2;
      if (a.why === 'event' && p.upkeep >= 2) s += 1;
      if (a.why === 'chapter' && b >= 3) s += 1;
      return { p, s };
    }).sort((x, y) => y.s - x.s);
  }
  // Only lines that are true for this person: each one comes from an answer, the idea she gave us, or the photo.
  function reasons(p){
    const a = st.answers, out = [], tone = SHADES[st.shade || p.shades[0]].tone;
    if (st.want) out.push(st.want.url && !st.want.said ? 'It’s the closest shade to the picture you showed us.' : `You said “${st.want.text.replace(/\s+/g, ' ').slice(0, 80)}”.`);
    const F = { confident: 'Rich, even colour, because you want to walk out confident.', soft: 'It still looks like you, because you want soft and natural.', noticed: 'A clear, strong tone, because you want people to ask.', fresh: 'A real change of tone, because you’re sick of this one.' }; if (F[a.feel]) out.push(F[a.feel]);
    const U = { high: 'You’re happy to come in often, so we can keep the tone exact.', mid: 'Blended, so it still looks good at 10 to 12 weeks.', low: 'A soft root, so there’s no hard line as it grows.' }; if (U[a.upkeep]) out.push(U[a.upkeep]);
    if (a.metal === 'gold' && tone === 'warm') out.push('You reach for gold, and warm shades usually suit the same skin.'); if (a.metal === 'silver' && tone === 'cool') out.push('You reach for silver, so we kept it cool.');
    if (st.reads && a.now && st.reads.now !== a.now) out.push(`You said ${HAIR_NAME[a.now].toLowerCase()}. In the photo it reads closer to ${st.reads.name}, so we’ll check in daylight.`);
    return out.slice(0, 4);
  }
  function answerLabels(){
    const o = {};
    if (st.want) o.idea = st.want.text || 'A picture';
    Q.forEach(q => { const v = st.answers[q.id]; if (v == null) return; if (q.slider) o[q.id] = q.slider[(+v || 3) - 1]; else { const op = q.opts.find(x => x[0] === v); o[q.id] = op ? op[1] : v; } });
    return o;
  }

  /* ================= the salon's marks ================= */
  // Redrawn from the salon's logo: a wreath of fir, gold fronds and berry sprigs growing out from the middle.
  function wreathSVG(){
    const kinds = ['fir', 'berry', 'frond', 'fir', 'frond', 'berry', 'fir', 'berry', 'frond', 'fir', 'frond', 'berry', 'frond'];
    const sprig = (k, i) => {
      const a = i * 360 / kinds.length + (i % 2 ? 5 : -4), L = k === 'fir' ? 74 : k === 'berry' ? 78 : 70;
      let s = `<path pathLength="1" d="M0 -13 Q${i % 2 ? 4 : -4} ${-L / 2} 0 ${-L}"/>`;
      if (k === 'fir') for (let y = 34; y < L + 4; y += 5){ const w = 15 * Math.sin((y - 26) / (L - 18) * Math.PI * .86); s += `<path pathLength="1" d="M0 ${-y} L${-w} ${-y - 9} M0 ${-y} L${w} ${-y - 9}"/>`; }
      if (k === 'frond') for (let y = 36; y < L; y += 8) s += `<path pathLength="1" d="M0 ${-y} q-9 -2 -10 -11 M0 ${-y} q9 -2 10 -11"/>`;
      if (k === 'berry') [[-9, 50], [9, 56], [-12, 66], [11, 71], [-5, 82], [5, 85]].forEach(([x, y]) => { s += `<path pathLength="1" d="M0 ${-y + 13} Q0 ${-y + 6} ${x} ${-y}"/><circle cx="${x}" cy="${-y}" r="2.7"/>`; });
      return `<g class="sp ${k}" style="--i:${i}" transform="rotate(${a.toFixed(1)})">${s}</g>`;
    };
    return `<svg class="t2-wreath" viewBox="-94 -94 188 188" aria-hidden="true">${kinds.map(sprig).join('')}</svg>`;
  }
  // Tint bowl and brush. --from is the colour read from her photo (or her answer), --to is the shade being mixed.
  function bowlSVG(from, to){
    return `<svg class="t2-bowl" viewBox="0 -8 220 170" aria-hidden="true" style="--from:${from};--to:${to}">
      <defs><clipPath id="t2Tint"><ellipse cx="104" cy="82" rx="69" ry="18"/></clipPath></defs>
      <path class="b-body" d="M24 80c0 42 32 66 80 66s80-24 80-66"/><path class="b-foot" d="M70 145h68l7 11H63z"/><ellipse class="b-rim" cx="104" cy="80" rx="80" ry="24"/>
      <g clip-path="url(#t2Tint)"><rect class="t-from" x="30" y="60" width="150" height="44"/><ellipse class="t-to" cx="104" cy="82" rx="72" ry="21"/><path class="t-swirl" pathLength="1" d="M52 84c10-14 40-18 62-12s26 16 6 19-42-1-40-8 22-8 30-4"/></g>
      <g class="b-brush"><path class="br-h" d="M112 66L160 1l9 7-49 64z"/><path class="br-f" d="M108 71l13 10 6-9-13-10z"/><path class="br-b" d="M108 71c-8 6-12 12-12 19 9 0 17-3 25-9z"/></g></svg>`;
  }

  /* ================= real photographs ================= */
  const DC = 'assets/media/demo-content/', gone = new Set(); let demoOn = true;   // follows demo-content.html: removed or hidden pictures disappear here too
  const pic = f => f && demoOn && !gone.has(f) ? DC + f : '';
  async function readContent(){
    try {
      const X = window.BotanicaDemoContent, s = await api.settings(); demoOn = !s || s.demoContent !== false;
      if (X && X.all) (await X.all()).forEach(x => { if (x.removed || s && s.demoHideFaces && x.face) [x.file, x.before, x.after, x.id].forEach(f => f && gone.add(String(f).split('/').pop())); });
    } catch (e) {}
  }

  /* ================= the shade so far ================= */
  const lum = h => { const c = hexRgb(h); return .3 * c[0] + .59 * c[1] + .11 * c[2]; }, warmth = h => { const c = hexRgb(h); return c[0] - c[2]; };
  const near = hex => { const q = hexRgb(hex); let best = 'honey', bd = 1e9; Object.keys(SHADES).forEach(k => { const h = hexRgb(SHADES[k].hex), d = h.reduce((t, v, i) => t + (v - q[i]) ** 2, 0); if (d < bd){ bd = d; best = k; } }); return best; };
  // A real reading of the answers up to now: the three leading looks, weighted by their score.
  function lean(){
    if (st.want && st.want.shade) return { hex: SHADES[st.want.shade].hex, near: SHADES[st.want.shade].name, style: ranked()[0].p.style };
    if (!Object.keys(st.answers).length) return null;
    const top = ranked().slice(0, 3), max = top[0].s; let w = 0; const c = [0, 0, 0];
    top.forEach(({ p, s }) => { const k = Math.exp((s - max) * .9), h = hexRgb(SHADES[p.shades[0]].hex); w += k; h.forEach((v, i) => { c[i] += v * k; }); });
    const hex = rgbHex(c[0] / w, c[1] / w, c[2] / w); return { hex, near: SHADES[near(hex)].name, style: top[0].p.style };
  }
  function shiftWords(a, b){
    if (!a) return st.want ? 'What you have in mind' : 'A starting point';
    const dl = lum(b) - lum(a), dw = warmth(b) - warmth(a);
    if (Math.abs(dl) < 7 && Math.abs(dw) < 7) return 'Holding steady';
    if (Math.abs(dl) >= Math.abs(dw)) return dl > 0 ? 'A little lighter' : 'A little deeper';
    return dw > 0 ? 'A little warmer' : 'A little cooler';
  }
  function think(anim){
    const l = lean(), tag = $('.t2-tag', root); if (!l){ tag.hidden = true; return; }
    const prev = st.leanHex; st.leanHex = l.hex; tag.hidden = false; tag.style.setProperty('--c', l.hex);
    $('b', tag).textContent = 'Close to ' + l.near.toLowerCase(); $('small', tag).textContent = shiftWords(prev, l.hex);
    if (anim && !RM()){ tag.classList.remove('nudge'); void tag.offsetWidth; tag.classList.add('nudge'); }
    if (!st.photo) paintBase(l.hex, l.style, .55 + .1 * (+st.answers.brave || 3));
  }
  // The salon's own photo with its hair mask prepared in advance, so people without a photo still see the shade move.
  let baseP = null;
  function loadBase(){
    return baseP || (baseP = (async () => {
      const [im, mk] = await Promise.all([loadImg(SAMPLE), loadImg('assets/media/tryon/base-mask.png')]);
      const W = im.naturalWidth, H = im.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(mk, 0, 0, W, H); const md = x.getImageData(0, 0, W, H).data, mask = new Float32Array(W * H); for (let i = 0; i < mask.length; i++) mask[i] = md[i * 4] / 255;
      x.drawImage(im, 0, 0, W, H); const base = x.getImageData(0, 0, W, H);
      return { W, H, base, mask, stats: hairStats(base, mask, W, H), how: 'salon-photo', why: '' };
    })().catch(() => null));
  }
  async function paintBase(hex, style, strength){
    const seg = await loadBase(); if (!seg) return;
    const cs = $$('.t2-base canvas', root), on = cs.find(c => c.classList.contains('on')), next = cs.find(c => c !== on);
    next.width = seg.W; next.height = seg.H; next.getContext('2d').putImageData(recolour(seg, hex, style, strength), 0, 0); next.classList.add('on'); if (on) on.classList.remove('on');
  }
  const theSeg = () => st.photo ? (st.segP || segment()) : loadBase();

  /* ================= outline of the hair that was really found ================= */
  function outline(seg){
    const gw = 150, gh = Math.max(2, Math.round(gw * seg.H / seg.W)), g = (x, y) => x < 0 || y < 0 || x >= gw || y >= gh ? 0 : seg.mask[Math.min(seg.H - 1, Math.round((y + .5) * seg.H / gh)) * seg.W + Math.min(seg.W - 1, Math.round((x + .5) * seg.W / gw))] > .5 ? 1 : 0;
    const next = new Map(), add = (a, b) => { const k = a.join(); if (!next.has(k)) next.set(k, []); next.get(k).push(b); };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (g(x, y)){ if (!g(x, y - 1)) add([x, y], [x + 1, y]); if (!g(x + 1, y)) add([x + 1, y], [x + 1, y + 1]); if (!g(x, y + 1)) add([x + 1, y + 1], [x, y + 1]); if (!g(x - 1, y)) add([x, y + 1], [x, y]); }
    const loops = [];
    while (next.size){ const k0 = next.keys().next().value; let k = k0; const pts = []; do { const l = next.get(k); if (!l) break; const p = l.pop(); if (!l.length) next.delete(k); pts.push(p); k = p.join(); } while (k !== k0); if (pts.length > 60) loops.push(pts); }
    return loops.sort((a, b) => b.length - a.length).slice(0, 4).map(p => {
      const n = p.length, sm = []; for (let i = 0; i < n; i += 3){ let x = 0, y = 0; for (let j = -4; j <= 4; j++){ const q = p[(i + j + n) % n]; x += q[0]; y += q[1]; } sm.push([x / 9 * seg.W / gw, y / 9 * seg.H / gh]); }
      return 'M' + sm.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z';
    });
  }
  function traceHair(seg){
    const svg = $('.h-line', root); if (!svg || seg.how !== 'mediapipe') return;
    svg.setAttribute('viewBox', `0 0 ${seg.W} ${seg.H}`); svg.setAttribute('preserveAspectRatio', 'xMidYMin slice');
    svg.innerHTML = outline(seg).map(p => `<path pathLength="1" d="${p}"/>`).join(''); requestAnimationFrame(() => svg.classList.add('draw'));
  }

  /* ================= shell ================= */
  // Photo first, then "I know what I want" or "Help me choose", then only the questions that branch needs.
  const KNOW = ['now', 'upkeep', 'why'], QID = Object.fromEntries(Q.map(q => [q.id, q]));
  const asks = () => st.mode === 'know' ? ['want'].concat(KNOW) : Q.map(q => q.id);
  const route = () => ['photo', 'branch'].concat(asks(), ['consult', 'gate', 'result']);
  function shell(host){
    const h = host.dataset.heading === 'h1' ? 'h1' : 'h2', sec = host.closest('section'), titled = st.titled = !!(sec && [...sec.querySelectorAll('h1,h2')].some(x => !host.contains(x))); // the page may already have its own heading above
    host.innerHTML = `<div class="t2" data-open="0" data-step="photo" data-mirror="base">
      <header class="t2-head">${titled ? '<span></span>' : `<${h} class="t2-title">Try the colour on your own hair</${h}>`}</header>
      <div class="t2-grid">
        <div class="t2-mirror">
          <div class="t2-base"><img src="${SAMPLE}" alt="Long waves with a soft balayage, seen from behind at Salon Botanica" width="512" height="532" loading="lazy" decoding="async"><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas></div>
          <ul class="t2-tips" aria-label="What makes a good photo"><li style="--y:13%;--w:21%"><span>Daylight in front of you</span></li><li style="--y:47%;--w:18%"><span>Hair down, nothing over it</span></li><li style="--y:87%;--w:22%"><span>Ends in the frame</span></li></ul>
          <div class="t2-hers"></div><button type="button" class="t2-close" data-t2="close" hidden>Close</button><div class="t2-tag" hidden><i></i><span><b></b><small></small></span></div>
        </div>
        <div class="t2-talk">
          <div class="t2-bar" hidden><button type="button" class="t2-back" data-t2="back">Back</button><div class="t2-strip" role="progressbar" aria-label="Questions answered" aria-valuemin="0"></div><span class="t2-count"></span></div>
          <div class="t2-stage" id="t2Stage"></div>
        </div>
      </div>
      <div class="t2-more" id="t2More"></div>
    </div>`;
    return host.firstElementChild;
  }
  const setMirror = m => { root.dataset.mirror = m; };
  const relayout = () => { try { if (window.SB && SB.relayout) SB.relayout(); if (window.SB && SB.lenis && SB.lenis.resize) SB.lenis.resize(); } catch (e) {} };
  const jump = y => { if (window.SB && SB.lenis) SB.lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); };
  const glide = y => { if (window.SB && SB.lenis && !RM()) SB.scrollTo(y, { duration: .8 }); else scrollTo({ top: y, behavior: RM() ? 'auto' : 'smooth' }); };
  function keepInView(el, top){ const r = el.getBoundingClientRect(), t = top == null ? 78 : top; if (r.top < t - 8 || r.top > Math.max(t + 40, innerHeight * .45)) glide(scrollY + r.top - t); } // moves her only when the live part is off screen

  function open(){
    if (root.dataset.open === '1') return;
    if (st.from == null) st.from = root.getBoundingClientRect().top;  // where the section sat on her screen, so Close can put it back
    root.dataset.open = '1'; $('.t2-close', root).hidden = false;
    try { sessionStorage.setItem('botanica.member.shown', '1'); } catch (e) {} // no sign-up popup on top of this
    emitT('start');
  }
  function close(){
    st.token = (st.token || 0) + 1; stopCam(); root.dataset.open = '0'; root.dataset.step = 'kept'; $('.t2-close', root).hidden = true; st.closed = true; $('#t2More').innerHTML = ''; mark(null);
    const el = document.createElement('div'); el.className = 't2-screen in';
    const where = { photo: 'your photo', want: 'your idea', consult: 'the last step', gate: 'the last step', result: 'your colour' }[st.step] || 'the questions';
    el.innerHTML = `<h3 class="t2-q">We kept your place.</h3><p class="t2-sub">Your answers stay here until you close this tab.</p><div class="t2-nav"><button type="button" class="btn btn-ink" data-t2="resume">Back to ${where}</button><button type="button" class="t2-link" data-t2="again">Start again</button></div>`;
    $('#t2Stage').replaceChildren(el); $('#t2Stage').style.height = ''; $('.t2-bar', root).hidden = true; $('.t2-tag', root).hidden = true; setMirror(st.photo ? 'photo' : 'base'); save(); relayout();
    jump(scrollY + root.getBoundingClientRect().top - (st.from == null ? 90 : st.from)); st.from = null; $('[data-t2=resume]', el).focus({ preventScroll: true });
  }
  function resume(){ st.closed = false; open(); if (['branch'].concat(asks()).includes(st.step)) think(false); go(st.step === 'consult' ? 'gate' : st.step, 1); }
  function restart(){
    const n = (st.token || 0) + 1; Object.assign(st, FRESH()); st.token = n; try { sessionStorage.removeItem(SKEY); } catch (e) {}
    mark(null); $('#t2More').innerHTML = ''; $('.t2-hers', root).innerHTML = ''; $('.t2-tag', root).hidden = true; $$('.t2-base canvas', root).forEach(c => c.classList.remove('on'));
    root.dataset.open = '0'; $('.t2-close', root).hidden = true; setMirror('base'); go('photo', -1); keepInView(root);
  }

  /* ---------- progress survives a reload (this tab only) ---------- */
  const SKEY = 'botanica.tryon.session';
  function save(){
    const o = { step: st.step, mode: st.mode, want: st.want, answers: st.answers, trail: st.trail, photo: st.photo, sample: st.sample, shade: st.shade, style: st.style, leanHex: st.leanHex, chosen: st.chosen, look: st.look, hist: st.hist, hi: st.hi, start: st.start, over: st.over, saved: st.saved, cmp: st.cmp, flags: st.flags, said: st.said, asked: st.asked, dial: st.dial, sn: st.sn, occ: st.occ, fit: st.fit, closed: !!st.closed, contact: st.contact, rec: st.record && st.record.id, member: st.member && { id: st.member.id, clientId: st.member.clientId, name: st.member.name }, booked: st.booked, open: root.dataset.open === '1' };
    try { sessionStorage.setItem(SKEY, JSON.stringify(o)); } catch (e) { try { o.photo = null; if (o.want) o.want = Object.assign({}, o.want, { url: '' }); sessionStorage.setItem(SKEY, JSON.stringify(o)); } catch (x) {} }
  }
  function restore(){
    let o; try { o = JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) {} if (!o || !o.open && !o.closed) return false;
    ['step', 'mode', 'want', 'answers', 'trail', 'photo', 'sample', 'shade', 'style', 'leanHex', 'chosen', 'contact', 'member', 'booked', 'look', 'hist', 'hi', 'start', 'over', 'saved', 'cmp', 'flags', 'said', 'asked', 'dial', 'sn', 'occ', 'fit'].forEach(k => { if (o[k] != null) st[k] = o[k]; });
    if (st.step === 'consult') st.step = 'gate'; if (!route().includes(st.step)) st.step = 'branch';
    if (o.rec) st.record = readAll().find(r => r.id === o.rec) || null;
    if (st.photo){ drawHers(); segment(); }
    if (st.step === 'gate' || st.step === 'result') settle(); else think(false);
    if (o.closed){ st.from = root.getBoundingClientRect().top; close(); return true; }
    root.dataset.open = '1'; $('.t2-close', root).hidden = false; go(st.step, 0); return true;
  }
  function settle(){ st.prof = st.prof || score(); st.style = st.style || st.prof.style; st.shade = st.shade || (st.want && st.want.shade) || st.prof.shades[0];
    // everything she typed counts from the first look: "soft", "not too red", "around my face"
    const K = window.BotanicaLooks; if (!st.look && K && st.want && st.want.text){ const w = K.say(st.want.text, { layers: [{ hex: SHADES[st.shade].hex, pl: st.style }] }, {}); st.flags = Object.assign({}, st.flags, w.flags); if (w.look){ st.look = w.look; st.start = K.clone(w.look); st.hist = [K.clone(w.look)]; st.hi = 0; st.line = w.line + (w.ask ? ' ' + w.ask : ''); } } }
  const shadeList = () => { const l = st.prof.shades.slice(); if (st.want && st.want.shade && !l.includes(st.want.shade)) l.unshift(st.want.shade); return l.slice(0, 4); };
  const lookName = () => { const w = st.want && st.want.shade; return w && !st.prof.shades.includes(w) ? SHADES[w].name + ' ' + STYLE_NAME[st.style].toLowerCase() : st.prof.name.join(' '); };

  /* ================= moving between steps ================= */
  function go(to, dir){
    stopCam(); const token = (st.token = (st.token || 0) + 1); st.step = to;
    const stage = $('#t2Stage'), old = stage.firstElementChild, h0 = stage.offsetHeight;
    const el = document.createElement('div'); el.className = 't2-screen'; el.tabIndex = -1; el.dataset.dir = dir < 0 ? 'back' : 'fwd'; el.innerHTML = view(to);
    if (to !== 'result') $('#t2More').innerHTML = '';
    const swap = () => {
      if (st.token !== token) return;
      root.dataset.step = to; stage.replaceChildren(el); bar(); wire(to, el); const h1 = el.offsetHeight;
      if (dir && !RM()){ stage.style.height = h0 + 'px'; void stage.offsetHeight; stage.style.height = h1 + 'px'; setTimeout(() => { if (st.token === token){ stage.style.height = ''; relayout(); } }, 430); } else { stage.style.height = ''; relayout(); }
      requestAnimationFrame(() => { el.classList.add('in'); if (dir){ el.focus({ preventScroll: true }); keepInView($('.t2-grid', root)); } });
    };
    if (old && dir && !RM()){ old.dataset.dir = el.dataset.dir; old.classList.add('out'); setTimeout(swap, 180); } else swap();
    if (root.dataset.open === '1') save(); emitT('screen', { step: to });
  }
  const step = d => { const r = route(); return r[r.indexOf(st.step) + d]; };
  function bar(){
    const a = asks(), k = a.indexOf(st.step), s = $('.t2-strip', root); $('.t2-bar', root).hidden = ['photo', 'consult', 'result'].includes(st.step);
    s.style.visibility = st.step === 'branch' ? 'hidden' : ''; s.innerHTML = a.map((x, i) => `<i class="${st.trail[x] ? 'on ' : ''}${i === k ? 'now' : ''}" style="--c:${st.trail[x] || 'transparent'}"></i>`).join('');
    s.setAttribute('aria-valuemax', a.length); s.setAttribute('aria-valuenow', a.filter(x => st.trail[x]).length); $('.t2-count', root).textContent = k >= 0 ? `${k + 1} of ${a.length}` : '';
  }
  const VIEW = { photo: photoV, branch: branchV, want: wantV, consult: consultV, gate: gateV, result: resultV }, WIRE = { photo: wirePhoto, branch: wireBranch, want: wireWant, consult: wireConsult, gate: wireGate, result: wireResult };
  const view = s => VIEW[s] ? VIEW[s]() : questionV(QID[s]);
  function wire(s, el){ if (!['consult', 'gate', 'result'].includes(s)) setMirror(st.photo ? 'photo' : 'base'); return WIRE[s] ? WIRE[s](el) : wireQ(QID[s], el); }

  /* ---------- the photo comes first ---------- */
  function drawHers(){
    $('.t2-hers', root).innerHTML = `<img class="h-photo" src="${st.photo}" alt="${st.sample ? 'A salon photo, used as the example' : 'Your photo'}"><canvas class="h-veil" aria-hidden="true"></canvas><canvas class="h-after" role="img" aria-label="Preview on your hair"></canvas><svg class="h-line" aria-hidden="true"></svg>`; setMirror('photo');
  }
  function photoV(){
    const has = !!st.photo;
    return `${has ? '<h3 class="t2-q">Lovely. Will we use this one?</h3><p class="t2-sub">A few questions next, then your colour.</p>' : st.titled ? '' : '<p class="t2-lede">Add a photo and answer a few questions. You’ll see a shade on your own hair, what to book for it, what that costs and who to book it with.</p>'}
      <div class="t2-cam" hidden><video playsinline muted autoplay aria-label="Camera preview"></video>
        <svg class="t2-guide" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M150 36c-74 0-112 58-112 134 0 54 10 130 0 206M150 36c74 0 112 58 112 134 0 54-10 130 0 206"/></svg>
        <div class="t2-cam-btns"><button type="button" class="t2-shutter" data-t2="snap" aria-label="Take the photo"></button><button type="button" class="t2-ghostbtn" data-t2="camx">Cancel</button></div></div>
      <div class="t2-pick"><input id="t2File" class="sr" type="file" accept="image/*" aria-label="Upload your photo">
        ${has ? '<div class="t2-nav"><button type="button" class="btn btn-brass" data-t2="usephoto">Use this photo</button><label class="btn btn-line" for="t2File">Pick another</label></div>'
          : `<label class="btn btn-brass t2-up" for="t2File"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M12 16V8.5M8.8 11.5 12 8.3l3.2 3.2"/></svg>Upload your photo</label>
        <p class="t2-or"><button type="button" class="t2-link" data-t2="cam">Use this device’s camera</button><button type="button" class="t2-link" data-t2="sample">Try it on one of ours</button><button type="button" class="t2-link" data-t2="skip">Skip the photo</button></p>
        <p class="t2-whyq">The questions come one at a time. They’re what we’d ask you in the chair, so by the end we’ve a fair idea what you’re picturing.</p>`}</div>
      <p class="t2-err" id="t2PhotoErr" role="alert"></p><p class="t2-fine">Hair down, facing a window. Crop your face out if you like, we only need the hair. The photo stays on this device unless you choose to send it. Only the tool that finds hair is downloaded, from jsDelivr and Google.</p>`;
  }
  function wirePhoto(el){
    const err = $('#t2PhotoErr', el), pick = $('.t2-pick', el), cam = $('.t2-cam', el), at = (n, f) => { const b = $(`[data-t2=${n}]`, el); if (b) b.addEventListener('click', f); };
    const take = (url, sample) => { open(); Object.assign(st, { photo: url, sample: !!sample, seg: null, segP: null, shade: null, style: '', prof: null, reads: null, made: null, match: null, look: null, start: null, hist: [], hi: 0, over: '', line: '' }); drawHers(); segment().then(() => window.BotanicaLooks && BotanicaLooks.faceModel()).catch(() => {}); go('photo', 1); }; // hair-finding starts now and runs while she answers
    $('#t2File', el).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return; if (!/^image\//.test(f.type)){ err.textContent = 'That file is not a photo. Choose a JPG, PNG or HEIC photo.'; return; }
      try { take(await fileToURL(f)); } catch (x) { err.textContent = x.message; } e.target.value = '';
    });
    $('#t2File', el).addEventListener('click', () => preloadSeg());
    at('sample', async () => { try { take(await srcToURL(SAMPLE), true); } catch (x) { err.textContent = x.message; } });
    at('skip', () => { open(); st.photo = null; go('branch', 1); }); at('usephoto', () => go('branch', 1));
    at('cam', async () => {
      err.textContent = ''; preloadSeg();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ err.textContent = 'This browser cannot open the camera here. Upload a photo instead.'; return; }
      try {
        st.cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 1600 } }, audio: false });
        const v = $('video', cam); v.srcObject = st.cam; cam.hidden = false; pick.hidden = true; await v.play().catch(() => {}); keepInView(cam); $('[data-t2=snap]', el).focus({ preventScroll: true });
      } catch (x) { err.textContent = x && x.name === 'NotAllowedError' ? 'Camera access is blocked. Allow it in your browser settings, or upload a photo instead.' : 'The camera did not start. Upload a photo instead.'; stopCam(); }
    });
    at('camx', () => { stopCam(); cam.hidden = true; pick.hidden = false; });
    at('snap', () => {
      const v = $('video', cam); if (!v.videoWidth) return; const s = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
      const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(v, 0, 0, c.width, c.height); stopCam(); take(c.toDataURL('image/jpeg', .9)); // mirrored, like the preview she saw
    });
  }

  /* ---------- two ways in ---------- */
  function branchV(){
    return `<h3 class="t2-q">Do you have a look in mind?</h3><p class="t2-sub">Either way we get you: a look that suits you, or the one already in your head.</p>
      <div class="t2-two"><button type="button" class="t2-way" data-way="know"><b>I know what I want</b><span>Show us a picture or say it in a few words. Three short questions after that.</span></button>
      <button type="button" class="t2-way" data-way="help"><b>Help me choose</b><span>Seven short questions about you, your hair and how often you like to come in.</span></button></div>`;
  }
  function wireBranch(el){
    el.addEventListener('click', e => { const b = e.target.closest('[data-way]'); if (!b) return; const m = b.dataset.way; if (st.mode !== m){ st.look = null; st.start = null; st.hist = []; st.hi = 0; st.prof = null; st.mode = m; st.trail = {}; st.shade = null; st.style = ''; if (m === 'help') st.want = null; } think(false); go(step(1), 1); });
  }
  function wantV(){
    const w = st.want || {};
    return `<h3 class="t2-q">Show us, or tell us.</h3><p class="t2-sub">A saved photo of the colour works best. A few words are fine too.</p>
      <div class="t2-want"><label class="t2-drop ${w.url ? 'has' : ''}" for="t2Inspo">${w.url ? `<img src="${w.url}" alt="Your inspiration photo">` : ''}<span>${w.url ? 'Change the picture' : 'Add a picture of the colour'}</span></label><input id="t2Inspo" class="sr" type="file" accept="image/*">
        <div class="t2-field"><label for="t2Words">In your own words</label><textarea id="t2Words" rows="4" maxlength="240" placeholder="Soft copper, not too red, brighter around my face">${esc(w.text || '')}</textarea></div></div>
      <p class="t2-err" id="t2WantErr" role="alert"></p><div class="t2-nav"><button type="button" class="btn btn-ink" data-t2="next">Next</button></div>`;
  }
  const WORDS = [[/copper|ginger/i, 'copper'], [/auburn|\bred/i, 'auburn'], [/cherry|burgundy|plum/i, 'cherry'], [/rose|pink/i, 'rose'], [/peach/i, 'peach'], [/platinum|champagne|icy|\bice/i, 'champagne'], [/pearl|beige/i, 'pearl'], [/honey|gold/i, 'honey'], [/butter/i, 'butter'], [/caramel|toffee/i, 'caramel'], [/\bash|smok|mushroom|gr[ea]y/i, 'ash'], [/chestnut/i, 'chestnut'], [/choc|mocha/i, 'mocha'], [/espresso|black/i, 'espresso'], [/blonde?/i, 'honey'], [/brown|brunette/i, 'chestnut']];
  // Photos are duller than the named shades, so the match is made in Lab with the photo's colour strength lifted a little.
  function lab(hex){ const [r, g, b] = hexRgb(hex).map(v => LIN[v]), f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
  function nearPhoto(hex){ const p = lab(hex), k = 1.45; let best = 'honey', bd = 1e9; Object.keys(SHADES).forEach(n => { const q = lab(SHADES[n].hex), d = (.75 * (p[0] - q[0])) ** 2 + (1.3 * (p[1] * k - q[1])) ** 2 + (p[2] * k - q[2]) ** 2; if (d < bd){ bd = d; best = n; } }); return best; }
  // The colour of the hair in her picture, not of the whole picture: the brighter half of the hair, which is how people name a shade.
  async function hairColour(url){
    const s = await segmentOf(url), d = s.base.data, L = []; for (let i = 0; i < s.mask.length; i += 7) if (s.mask[i] > .6) L.push(.3 * d[i * 4] + .59 * d[i * 4 + 1] + .11 * d[i * 4 + 2]);
    if (s.how !== 'mediapipe' || L.length < 50 || lum(s.stats.hex) < 80) return s.stats.hex; /* dark hair: its shine is not its colour */ L.sort((a, b) => a - b); const lo = L[L.length >> 1], hi = L[Math.floor(L.length * .96)], c = [0, 0, 0]; let n = 0;
    for (let i = 0; i < s.mask.length; i += 7){ if (s.mask[i] <= .6) continue; const k = i * 4, l = .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2]; if (l < lo || l > hi) continue; n++; for (let j = 0; j < 3; j++) c[j] += d[k + j]; }
    return rgbHex(c[0] / n, c[1] / n, c[2] / n);
  }
  function wireWant(el){
    const err = $('#t2WantErr', el), box = $('.t2-drop', el);
    $('#t2Inspo', el).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return; err.textContent = '';
      try { const url = await fileToURL(f, 700); box.classList.add('has'); box.innerHTML = `<img src="${url}" alt="Your inspiration photo"><span>Reading the colour</span>`; const hex = await hairColour(url); st.want = Object.assign({}, st.want, { url, hex, shade: st.want && st.want.said || nearPhoto(hex) }); box.classList.add('has'); box.innerHTML = `<img src="${url}" alt="Your inspiration photo"><span>Change the picture</span>`; think(true); save(); }
      catch (x) { err.textContent = x.message; } e.target.value = '';
    });
    $('#t2Words', el).addEventListener('input', e => { const t = e.target.value; st.want = Object.assign({}, st.want, { text: t.trim() }); { const all = WORDS.map(w => [t.search(w[0]), w[1]]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]), k = all[0] ? all[0][1] : null, to = k || (st.want.hex ? nearPhoto(st.want.hex) : null); st.want.said = k; if (to !== st.want.shade){ st.want.shade = to; think(true); } } }); // her own words lead; the picture fills in when she names no colour
    $('[data-t2=next]', el).addEventListener('click', () => {
      if (!st.want || !st.want.url && !st.want.text){ err.textContent = 'Add a picture or a few words, or go back and let us help you choose.'; $('#t2Words', el).focus(); return; }
      st.look = null; st.start = null; st.hist = []; st.hi = 0; if (st.want.text) st.said = [st.want.text];
      st.shade = null; st.style = ''; st.trail.want = st.want.shade ? SHADES[st.want.shade].hex : 'var(--sage)'; go(step(1), 1);
    });
  }

  /* ---------- questions ---------- */
  function questionV(q){
    const head = `<h3 class="t2-q">${esc(q.q)}</h3>${q.sub ? `<p class="t2-sub">${esc(q.sub)}</p>` : ''}`;
    if (q.slider){
      const v = st.answers.brave || 3;
      return `${head}<div class="t2-brave"><p class="t2-brave-lbl" aria-live="polite">${esc(q.slider[v - 1])}</p><label class="sr" for="t2Brave">How brave, from 1 (barely there) to 5 (show-stopper)</label>
        <input type="range" id="t2Brave" min="1" max="5" step="1" value="${v}" aria-valuetext="${esc(q.slider[v - 1])}"><div class="t2-brave-ends"><span>${q.slider[0]}</span><span>${q.slider[4]}</span></div></div><div class="t2-nav"><button type="button" class="btn btn-ink" data-t2="next">Set it here</button></div>`;
    }
    const pics = q.opts.every(o => o[3] && (o[3].c || pic(o[3].f)));  // one missing photo turns the whole question into words, never a gap
    const face = ({ 3: v }) => !pics ? '' : v.c ? `<span class="t2-pic"><span class="chip" style="background:${v.c}"></span></span>` : `<span class="t2-pic"><img src="${pic(v.f)}" alt="" decoding="async" style="object-position:${v.p || '50% 30%'}${v.z ? `;transform:scale(${v.z});transform-origin:${v.o}` : ''}"></span>`;
    return `${head}<fieldset class="t2-opts ${q.look} ${pics ? 'pics' : 'words'}" style="--n:${q.opts.length}"><legend class="sr">${esc(q.q)}</legend>
      ${q.opts.map(o => `<label class="t2-opt"><input type="radio" name="t2-${q.id}" value="${esc(o[0])}" ${st.answers[q.id] === o[0] ? 'checked' : ''}>${face(o)}<span class="t2-txt"><b>${esc(o[1])}</b>${o[2] ? `<small>${esc(o[2])}</small>` : ''}</span></label>`).join('')}</fieldset>`;
  }
  function wireQ(q, el){
    // A picture that will not load turns the question into words, so nobody sees a broken image.
    $$('.t2-pic img', el).forEach(i => i.addEventListener('error', () => { gone.add(i.getAttribute('src').split('/').pop()); if (st.step === q.id && $('.t2-opts.pics', el)){ el.innerHTML = questionV(q); wireQ(q, el); } }, { once: true }));
    const done = () => { st.look = null; st.start = null; st.hist = []; st.hi = 0; st.prof = null; st.shade = null; st.style = ''; st.made = null; think(true); st.trail[q.id] = st.leanHex || 'var(--sage)'; bar(); };
    if (q.slider){
      const r = $('#t2Brave', el), lbl = $('.t2-brave-lbl', el); let t = 0;
      const paint = first => { const v = +r.value; lbl.textContent = q.slider[v - 1]; r.setAttribute('aria-valuetext', q.slider[v - 1]); r.style.setProperty('--pct', ((v - 1) / 4 * 100) + '%'); if (!first){ st.answers.brave = v; clearTimeout(t); t = setTimeout(() => think(true), 90); } };
      r.addEventListener('input', () => paint()); paint(true); $('[data-t2=next]', el).addEventListener('click', () => { clearTimeout(t); st.answers.brave = +r.value; done(); go(step(1), 1); }); return;
    }
    const pick = v => { st.answers[q.id] = v; done(); clearTimeout(st.nt); st.nt = setTimeout(() => { if (st.step === q.id && !st.closed) go(step(1), 1); }, RM() ? 60 : 520); }; // long enough to see the shade move
    let byKey = false; // arrow keys move between answers without jumping ahead; a tap, click or Enter goes on
    const fs = $('.t2-opts', el); fs.addEventListener('keydown', e => { byKey = /^Arrow/.test(e.key); if (e.key === 'Enter' && e.target.matches('input:checked')) pick(e.target.value); });
    fs.addEventListener('pointerdown', () => { byKey = false; }); fs.addEventListener('click', e => { if (e.target.matches('input[type=radio]') && !byKey) pick(e.target.value); });
  }

  /* ---------- reading the photo ---------- */
  function stopCam(){ if (st.cam){ st.cam.getTracks().forEach(t => t.stop()); st.cam = null; } }
  function fileToURL(file, max){
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => { const s = Math.min(1, (max || 1024) / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.9)); };
      im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('That photo could not be opened. Try a JPG or PNG.')); };
      im.src = u;
    });
  }
  async function srcToURL(src){ const r = await fetch(src); if (!r.ok) throw new Error('The sample photo could not load.'); return fileToURL(await r.blob()); }

  /* ---------- hair segmentation (free, on the device) ---------- */
  let SEG = null, SEGP = null;
  function preloadSeg(){
    if (SEGP) return SEGP;
    SEGP = (async () => {
      const mod = await Promise.race([import(MP_URL), sleep(25000).then(() => { throw new Error('timeout'); })]);
      const fs = await mod.FilesetResolver.forVisionTasks(MP_WASM);
      const mk = delegate => mod.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: MP_MODEL, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
      try { SEG = await mk('GPU'); } catch (e) { SEG = await mk('CPU'); }
      return SEG;
    })().catch(e => { console.info('[try-on] hair model not available, using the approximate preview:', e && e.message); SEG = null; return null; });
    return SEGP;
  }
  function loadImg(src){ return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('The photo could not be opened.')); im.src = src; }); }
  function segment(){ const photo = st.photo; return (st.segP = segmentOf(photo).then(s => { if (st.photo === photo) st.seg = s; return s; })); }
  async function segmentOf(photo){
      const img = await loadImg(photo);
      const W = img.naturalWidth, H = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
      const base = x.getImageData(0, 0, W, H);
      let mask = null, how = 'approx', why = '';
      const seg = await preloadSeg();
      if (seg){
        try {
          const r = seg.segment(c);
          const ms = r.confidenceMasks || [];
          const m = ms[ms.length > 1 ? 1 : 0];
          if (m){
            const raw = m.getAsFloat32Array(), mw = m.width, mh = m.height;
            mask = (mw === W && mh === H) ? Float32Array.from(raw) : resizeMask(raw, mw, mh, W, H);
          }
          ms.forEach(z => { try { z.close(); } catch (e) {} }); try { r.close && r.close(); } catch (e) {}
          if (mask){
            let n = 0; for (let k = 0; k < mask.length; k++) if (mask[k] > 0.5) n++;
            if (n / mask.length < 0.02){ mask = null; why = 'We could not find much hair in this photo.'; } else how = 'mediapipe';
          }
        } catch (e) { console.info('[try-on] segmentation failed, using the approximate preview', e && e.message); mask = null; }
      } else why = 'The hair-finding model could not load on this connection.';
      if (!mask) mask = heuristicMask(base);
      else { for (let k = 0; k < mask.length; k++) mask[k] = sstep(0.28, 0.72, mask[k]); keepMain(mask, W, H); if (dropOdd(base, mask, W, H)) keepMain(mask, W, H); dropHorn(base, mask, W, H); }
      blur(mask, W, H, Math.max(2, Math.round(Math.max(W, H) * 0.004)));
      const stats = hairStats(base, mask, W, H);
      return { W, H, base, mask, how, why, stats };
  }
  // Drops patches that are not joined to the main hair (a plant, a wicker chair), but keeps a second big part such as the other side of a parting.
  function keepMain(m, W, H){
    const q = Math.max(1, Math.round(Math.max(W, H) / 220)), gw = Math.ceil(W / q), gh = Math.ceil(H / q), lab = new Int32Array(gw * gh), size = [0], at = (x, y) => m[Math.min(H - 1, y * q) * W + Math.min(W - 1, x * q)] > .4;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){ if (lab[y * gw + x] || !at(x, y)) continue; const id = size.length, todo = [[x, y]]; let n = 0; lab[y * gw + x] = id; while (todo.length){ const [a, b] = todo.pop(); n++; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([i, j]) => { const u = a + i, v = b + j; if (u >= 0 && v >= 0 && u < gw && v < gh && !lab[v * gw + u] && at(u, v)){ lab[v * gw + u] = id; todo.push([u, v]); } }); } size.push(n); }
    const big = Math.max(...size); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const l = lab[((y / q) | 0) * gw + ((x / q) | 0)]; if (l && size[l] < big * .18) m[y * W + x] = 0; }
  }
  // Drops something pale leaning on dark hair (dried grass, a lampshade): a small patch, far lighter than the hair, with a sharp edge between them.
  // Lightened ends are safe: they fade in, so their edge with the rest is soft.
  function dropOdd(img, m, W, H){
    const q = Math.max(1, Math.round(Math.max(W, H) / 200)), gw = Math.floor(W / q), gh = Math.floor(H / q), Y = new Float32Array(gw * gh), on = new Uint8Array(gw * gh), v = [];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){ let s = 0, n = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++){ const k = ((y * q + j) * W + x * q + i) * 4; s += .3 * img.data[k] + .59 * img.data[k + 1] + .11 * img.data[k + 2]; n++; } const c = y * gw + x; Y[c] = s / n; on[c] = m[(y * q) * W + x * q] > .3 ? 1 : 0; if (on[c]) v.push(Y[c]); }
    if (v.length < 60) return 0; v.sort((a, b) => a - b); const med = v[v.length >> 1], cut = med + 55; if (med > 105) return 0;
    const lab = new Int32Array(gw * gh); let id = 0, gone = 0; const bad = new Set();
    for (let s = 0; s < lab.length; s++){ if (lab[s] || !on[s] || Y[s] < cut) continue; id++; const todo = [s], cells = []; lab[s] = id; while (todo.length){ const c = todo.pop(); cells.push(c); const x = c % gw, y = (c / gw) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const u = x + a, w = y + b; if (u < 0 || w < 0 || u >= gw || w >= gh) continue; const n = w * gw + u; if (on[n] && !lab[n] && Y[n] >= cut - 12){ lab[n] = id; todo.push(n); } } }
      if (cells.length < v.length * .006 || cells.length > v.length * .3) continue; let hard = 0, soft = 0, out = 0; for (const c of cells){ const x = c % gw, y = (c / gw) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const n = (y + b) * gw + x + a; if (x + a < 0 || x + a >= gw || y + b < 0 || y + b >= gh) continue; if (!on[n]){ out++; continue; } if (lab[n] === id) continue; const u = x + a * 3, w = y + b * 3; if (u < 0 || w < 0 || u >= gw || w >= gh) continue; Y[c] - Y[w * gw + u] > 45 ? hard++ : soft++; } }
      if (cells.length > v.length * .02 && hard > soft * .8 && out > (hard + soft) * .25) bad.add(id); }
    if (!bad.size) return 0; const near = new Uint8Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (bad.has(lab[y * gw + x])) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++){ const u = clamp(x + i, 0, gw - 1), w = clamp(y + j, 0, gh - 1), near1 = Math.abs(i) < 2 && Math.abs(j) < 2; if (near1 || Y[w * gw + u] > cut - 30) near[w * gw + u] = 1; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (near[Math.min(gh - 1, (y / q) | 0) * gw + Math.min(gw - 1, (x / q) | 0)]) { m[y * W + x] = 0; gone++; } return gone;
  }
  // Dark background standing on top of the head: a narrow column, clearly darker and greyer than the crown under it. A bun in her own colour stays.
  function dropHorn(img, m, W, H){
    const wide = new Int32Array(H); let top = -1; for (let y = 0; y < H; y++){ let n = 0; for (let x = 0; x < W; x++) if (m[y * W + x] > .3) n++; wide[y] = n; if (n > 3 && top < 0) top = y; }
    if (top < 0) return; let full = 0; for (let y = top; y < Math.min(H, top + H * .3); y++) full = Math.max(full, wide[y]); let y1 = top; while (y1 < H - 1 && wide[y1] < full * .5) y1++;
    const tall = y1 - top; if (tall < full * .15 || tall > full) return;
    const med = (a, b) => { const v = []; for (let y = a; y < b && y < H; y++) for (let x = 0; x < W; x += 2) if (m[y * W + x] > .5) v.push([0, 1, 2].map(k => img.data[(y * W + x) * 4 + k])); return v.length < 20 ? null : [0, 1, 2].map(k => v.map(q => q[k]).sort((p, q) => p - q)[v.length >> 1]); }, A = med(top, Math.round(top + tall * .7)), B = med(Math.round(y1 + full * .08), Math.round(y1 + full * .3)), lu = v => .3 * v[0] + .59 * v[1] + .11 * v[2];
    if (!A || !B || lu(A) > lu(B) * .6 || A[0] - A[2] > (B[0] - B[2]) * .6) return;
    const f = Math.max(2, Math.round(full * .03)); for (let y = 0; y < y1 + f; y++){ const k = sstep(y1 - f, y1 + f, y); for (let x = 0; x < W; x++) m[y * W + x] *= k; }
  }
  function resizeMask(src, sw, sh, W, H){
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++){ const sy = Math.min(sh - 1, y * sh / H); const y0 = sy | 0, y1 = Math.min(sh - 1, y0 + 1), fy = sy - y0;
      for (let x = 0; x < W; x++){ const sx = Math.min(sw - 1, x * sw / W); const x0 = sx | 0, x1 = Math.min(sw - 1, x0 + 1), fx = sx - x0;
        out[y * W + x] = (src[y0 * sw + x0] * (1 - fx) + src[y0 * sw + x1] * fx) * (1 - fy) + (src[y1 * sw + x0] * (1 - fx) + src[y1 * sw + x1] * fx) * fy; } }
    return out;
  }
  function blur(m, W, H, r){
    const t = new Float32Array(m.length);
    for (let pass = 0; pass < 2; pass++){
      for (let y = 0; y < H; y++){ let acc = 0, row = y * W; for (let x = -r; x <= r; x++) acc += m[row + clamp(x, 0, W - 1)];
        for (let x = 0; x < W; x++){ t[row + x] = acc / (2 * r + 1); acc += m[row + Math.min(W - 1, x + r + 1)] - m[row + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++){ let acc = 0; for (let y = -r; y <= r; y++) acc += t[clamp(y, 0, H - 1) * W + x];
        for (let y = 0; y < H; y++){ m[y * W + x] = acc / (2 * r + 1); acc += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
    }
  }
  // Fallback: the v6 approach (where hair usually sits in a selfie, minus skin-like and blown-out pixels).
  function heuristicMask(img){
    const W = img.width, H = img.height, p = img.data, m = new Float32Array(W * H);
    for (let y = 0; y < H; y++){ const fy = y / H;
      for (let x = 0; x < W; x++){ const k = (y * W + x) * 4, r = p[k], g = p[k + 1], b = p[k + 2], L = (0.299 * r + 0.587 * g + 0.114 * b) / 255, fx = Math.abs(x / W - 0.5) * 2;
        let w = Math.min(1, Math.max(1 - fy / 0.42, 0) * 0.9 + Math.max(fx - 0.38, 0) * 1.4 * (1 - fy * 0.5));
        const skin = r > 95 && g > 40 && b > 20 && r > g && r > b && (r - Math.min(g, b)) > 15 && Math.abs(r - g) > 12 && L > 0.35 && fx < 0.55 && fy > 0.2;
        if (skin) w *= 0.12; if (L > 0.93 || L < 0.03) w *= 0.15;
        m[y * W + x] = w * 0.8; } }
    return m;
  }
  function hairStats(img, m, W, H){
    const p = img.data; let sL = 0, sw = 0, top = H, bot = 0, left = W, right = 0, sr = 0, sg = 0, sb = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){ const i = y * W + x, w = m[i]; if (w < 0.5) continue; const k = i * 4;
      const L = 0.2126 * LIN[p[k]] + 0.7152 * LIN[p[k + 1]] + 0.0722 * LIN[p[k + 2]]; sL += L * w; sw += w; sr += p[k] * w; sg += p[k + 1] * w; sb += p[k + 2] * w;
      if (y < top) top = y; if (y > bot) bot = y; if (x < left) left = x; if (x > right) right = x; }
    if (!sw) return { Lh: 0.08, top: 0, bot: H, left: 0, right: W, hex: '#5E4433' };
    return { Lh: Math.max(0.01, sL / sw), top, bot: Math.max(bot, top + 1), left, right, hex: rgbHex(sr / sw, sg / sw, sb / sw) };
  }

  /* ---------- the recolour: only the hair, light and texture kept ---------- */
  function recolour(seg, shadeHex, style, strength){
    const K = window.BotanicaLooks; return K.render(seg, { layers: [{ hex: shadeHex, pl: style || 'balayage', amt: strength == null ? 1 : strength }], root: style === 'allover' ? 0 : undefined }, 'lift');
  }
  const paintLook = seg => studio && st.look ? studio.render(seg) : recolour(seg, SHADES[st.shade].hex, st.style);

  /* ================= the consultation: every line is a step that really runs ================= */
  function consultV(){ return `<div class="t2-consult"><div class="t2-markbox">${wreathSVG()}</div><p class="t2-now" role="status">${st.photo ? 'Finding your hair' : 'Reading your answers'}</p><ol class="t2-found"></ol></div>`; }
  // Reads the pixels: average hair colour, how warm it is, and how the photo is lit.
  function readLight(seg){
    const d = seg.base.data; let L = 0, n = 0; for (let i = 0; i < d.length; i += 64){ L += .2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]; n++; } L /= n;
    let best = 'mid', bd = 1e9; Object.keys(HAIR).forEach(k => { const a = hexRgb(HAIR[k]), b = hexRgb(seg.stats.hex), e = a.reduce((t, v, i) => t + (v - b[i]) ** 2, 0); if (e < bd){ bd = e; best = k; } });
    const w = warmth(seg.stats.hex) / Math.max(40, lum(seg.stats.hex));
    return { now: best, hex: seg.stats.hex, name: HAIR_NAME[best].toLowerCase(), tone: w > .45 ? 'warm' : w < .22 ? 'cool' : 'neutral', light: L > 165 ? 'bright light' : L > 80 ? 'soft light' : 'low light' };
  }
  function cropURL(seg, img, x, y, w, h, W, H){ const t = document.createElement('canvas'); t.width = seg.W; t.height = seg.H; t.getContext('2d').putImageData(img, 0, 0); const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(t, x, y, w, h, 0, 0, W, H); return c.toDataURL('image/jpeg', .84); }
  // A close-up of the hair itself in one shade, cut from the middle of the mask.
  function hairCrop(seg, img){
    const s = seg.stats; let side = Math.max(24, Math.min(s.right - s.left, s.bot - s.top) * .42), bx = s.left, by = s.top, bv = -1;
    for (let round = 0; round < 6; round++, side *= .78){ bv = -1; // smaller and smaller until the card is all hair, no clothes or background
    for (let y = s.top; y < s.bot - side; y += side / 5) for (let x = s.left; x < s.right - side; x += side / 5){ let v = 0; for (let j = 0; j < 5; j++) for (let k = 0; k < 5; k++) v += seg.mask[Math.floor(y + j * side / 4.2) * seg.W + Math.floor(x + k * side / 4.2)] || 0; v += (y - s.top) / (s.bot - s.top) * 3; if (v > bv){ bv = v; bx = x; by = y; } }
      if (bv >= 24 || side * .78 < 26) break; }
    return cropURL(seg, img, bx, by, side * .8, side, 120, 150);
  }
  const swatchOf = (seg, k) => { st.made = st.made || {}; return st.made[k] || (st.made[k] = hairCrop(seg, recolour(seg, SHADES[k].hex, 'allover'))); };
  const LOOKWORDS = { 'soft-honey': ['honey', 'golden', 'caramel'], champagne: ['blonde', 'icy', 'creamy'], 'glossy-chestnut': ['gloss', 'chocolate'], copper: ['copper'], 'mocha-melt': ['root melt', 'chocolate', 'gloss'], 'velvet-auburn': ['copper', 'red'], 'smoky-ash': ['toned', 'toning', 'bronze'], 'rose-glow': ['face frame'] };
  // The service follows the look she has settled on, not only the first suggestion.
  const lookServices = () => { const l = st.look, K = window.BotanicaLooks; if (!l || !K) return st.prof.services; const m = K.main(l).pl; if (['money', 'streaks'].includes(m)) return ['bal-face-bd', 'bal-face-cut', 'ad-toner-col']; if (['balayage', 'tiger', 'dip', 'melt', 'fade'].includes(m) || l.layers.length > 1){ return st.prof.services[0].startsWith('bal-') ? st.prof.services : ['bal-half-bd', 'bal-bot-full-bd', 'tr-gloss']; } return st.prof.services[0].startsWith('col-') ? st.prof.services : ['col-gloss-bd', 'col-gloss-cut', 'tr-gloss']; };
  const mainService = () => lookServices().includes(st.svc) ? st.svc : lookServices()[0], staffBy = id => (D.staff || []).find(s => s.id === id) || null;
  const recommend = () => window.BotanicaRecommend.pick({ serviceId: mainService(), answers: Object.assign({}, st.answers, { keywords: LOOKWORDS[st.prof.id] || [], family: studio && st.look ? studio.family() : '' }), clientId: st.member && st.member.clientId || '', chosen: st.chosen || '' }).catch(e => { console.warn('[try-on] recommendation', e); return { staffId: null, reasons: [], slot: null, work: [] }; });

  async function wireConsult(el){
    const token = st.token, alive = () => st.token === token, now = $('.t2-now', el), list = $('.t2-found', el), box = $('.t2-markbox', el), calm = RM();
    const say = t => { now.classList.add('sw'); setTimeout(() => { now.textContent = t; now.classList.remove('sw'); }, calm ? 0 : 130); };
    const found = t => { const li = document.createElement('li'); li.textContent = t; list.appendChild(li); requestAnimationFrame(() => li.classList.add('in')); };
    const atLeast = async (t0, ms) => { const left = ms - (performance.now() - t0); if (left > 0) await sleep(left); }; // waits only for the drawing to finish
    $('.t2-tag', root).hidden = true; settle(); st.timing = { start: performance.now() };
    let t0 = performance.now(); requestAnimationFrame(() => box.firstElementChild.classList.add('draw'));
    const slow = setTimeout(() => { if (alive() && st.photo && !st.seg) say('Finding your hair. The first go takes a little longer'); }, 4000);
    const seg = await Promise.resolve(theSeg()).catch(() => null); clearTimeout(slow); if (!alive()) return; if (!seg){ go('photo', -1); return; }
    await atLeast(t0, calm ? 300 : 1050); if (!alive()) return;
    let from = HAIR[st.answers.now] || seg.stats.hex, base = (HAIR_NAME[st.answers.now] || 'colour').toLowerCase();
    if (st.photo){
      traceHair(seg); found(seg.how === 'mediapipe' ? 'Hair found, roots to ends' : 'Your hair is hard to pick out here, so the preview will be looser');
      t0 = performance.now(); say('Reading the light'); st.reads = readLight(seg); await atLeast(t0, calm ? 300 : 900); if (!alive()) return;
      from = st.reads.hex; base = st.reads.name; found(`${base[0].toUpperCase() + base.slice(1)}${st.reads.tone === 'neutral' ? '' : ', ' + st.reads.tone}, in ${st.reads.light}`);
    } else found(`Starting from ${base}`);
    t0 = performance.now(); say('Mixing your shade');
    box.innerHTML = bowlSVG(from, SHADES[st.shade].hex) + '<div class="t2-cards"></div>'; const cards = $('.t2-cards', box); requestAnimationFrame(() => box.firstElementChild.classList.add('mix'));
    for (const k of shadeList()){ await sleep(calm ? 0 : 190); if (!alive()) return; const i = document.createElement('i'); i.innerHTML = `<img src="${swatchOf(seg, k)}" alt="">`; cards.appendChild(i); requestAnimationFrame(() => i.classList.add('in')); }
    await atLeast(t0, calm ? 300 : 1350); if (!alive()) return; found(`Four shades mixed from your ${base}`);
    t0 = performance.now(); say('Working out who to put you with'); st.match = await recommend(); await atLeast(t0, calm ? 300 : 700); if (!alive()) return;
    const sty = staffBy(st.match.staffId); if (sty) found(`${sty.name} is free ${api.util.fmtDate(st.match.slot.date)}`);
    await sleep(calm ? 300 : 650); if (alive()){ st.timing.ms = Math.round(performance.now() - st.timing.start); go(st.member ? 'result' : 'gate', 1); }
  }

  /* ---------- email gate: her photo stays, the hair is under a veil ---------- */
  function gateV(){
    return `<h3 class="t2-q">It’s ready. Where will we send it?</h3><p class="t2-sub">Email or mobile. It opens here straight away, and you keep a copy.</p>
      <form id="t2Gate" novalidate><div class="t2-field"><label for="t2Who">Email or mobile</label><input id="t2Who" name="who" autocomplete="email" inputmode="email" required aria-describedby="t2WhoErr"><p class="t2-err" id="t2WhoErr" role="alert"></p></div>
        <label class="t2-check"><input type="checkbox" id="t2Mkt"> <span>Yes, send me news and offers from Salon Botanica by email or WhatsApp. I can stop at any time. (Optional)</span></label>
        <div class="t2-nav"><button type="submit" class="btn btn-brass">Show me</button><button type="button" class="gsi-btn t2-gsi" data-t2="google"><svg class="gsi-ic" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Continue with Google</span></button></div></form>
      <p class="t2-fine">We use it to send your colour and keep it with your details at the salon. Offers only if you tick the box. Ask us to change or delete it any time. Demo: saved in this browser only, nothing is sent.</p>`;
  }
  async function wireGate(el){
    setMirror(st.photo ? 'gate' : 'base'); $('.t2-tag', root).hidden = true; if (!st.prof) settle();
    const who = $('#t2Who', el), errEl = $('#t2WhoErr', el), form = $('#t2Gate', el);
    const fail = (msg, suggest) => { errEl.innerHTML = esc(msg) + (suggest ? ` <button type="button" class="t2-link" data-sug="${esc(suggest)}">Use ${esc(suggest)}</button>` : ''); who.setAttribute('aria-invalid', 'true'); who.focus(); };
    errEl.addEventListener('click', e => { const b = e.target.closest('[data-sug]'); if (b){ who.value = b.dataset.sug; errEl.textContent = ''; who.removeAttribute('aria-invalid'); } });
    form.addEventListener('submit', async e => {
      e.preventDefault(); const M = await memberApi(); if (!M){ fail('Sign-up is not available right now. Refresh the page and try again.'); return; }
      const v = who.value.trim(); let contact;
      if (/@/.test(v)){ const r = await M.checkEmail(v); if (!r.ok){ fail(r.reason, r.suggest); return; } contact = { method: 'email', email: r.email }; }
      else if (/\d/.test(v)){ const r = M.checkPhone('+353', v); if (!r.ok){ fail(r.reason); return; } contact = { method: 'phone', phone: r.e164 }; }
      else { fail('Enter your email address or your mobile number.'); return; }
      $('[type=submit]', form).disabled = true; await finishSignup(M, Object.assign(contact, { marketing: $('#t2Mkt', el).checked }));
    });
    $('[data-t2=google]', el).addEventListener('click', async () => { const M = await memberApi(); if (!M || !M.googleSignIn) return; const g = await M.googleSignIn(); if (g) await finishSignup(M, { method: 'google', email: g.email, name: g.name, avatar: g.avatar || '', marketing: $('#t2Mkt', el).checked, google: true }); });
    if (!st.photo) return; const seg = await Promise.resolve(theSeg()).catch(() => null); if (!seg || st.step !== 'gate') return;
    if (!$('.h-line path', root)) traceHair(seg);
    // The new colour is really there, softened so only its tone shows through.
    const cv = () => { const c = document.createElement('canvas'); c.width = seg.W; c.height = seg.H; return c; }, a = cv(), b = cv(), c = $('.h-veil', root); if (!c) return;
    a.getContext('2d').putImageData(paintLook(seg), 0, 0); const m = b.getContext('2d'), md = m.createImageData(seg.W, seg.H); for (let i = 0; i < seg.mask.length; i++) md.data[i * 4 + 3] = seg.mask[i] * 255; m.putImageData(md, 0, 0);
    c.width = seg.W; c.height = seg.H; const x = c.getContext('2d'); x.filter = `blur(${Math.round(seg.W / 26)}px)`; x.drawImage(a, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'destination-in'; x.drawImage(b, 0, 0); c.classList.add('on');
  }

  async function memberApi(){
    if (window.BotanicaMember && window.BotanicaMember.signUp) return window.BotanicaMember;
    try { if (window.SB && SB.memberReady) await SB.memberReady; } catch (e) {}
    for (let k = 0; k < 40 && !(window.BotanicaMember && window.BotanicaMember.signUp); k++) await sleep(100);
    return window.BotanicaMember && window.BotanicaMember.signUp ? window.BotanicaMember : null;
  }
  async function finishSignup(M, c){
    let r = null;
    try { r = await M.signUp({ method: c.method, email: c.email || '', phone: c.phone || '', name: c.name || '', avatar: c.avatar || '', marketing: !!c.marketing, source: 'try-on', noSession: !c.google }); }
    catch (e) { console.warn('[try-on] member save failed', e); }
    st.member = r && r.member; st.contact = c;
    st.match = null; saveRecord();
    emitT('signup', { method: c.method });
    go('result', 1);
  }

  /* ---------- the record (audience list) ---------- */
  const readAll = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const writeAll = l => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(-500))); return true; } catch (e) { return false; } };
  function saveRecord(extra){
    const p = st.prof, m = st.member, c = st.contact || {}, all = readAll();
    let rec = st.record && all.find(x => x.id === st.record.id);
    if (!rec){
      rec = { id: uid('to'), created: new Date().toISOString(), source: 'try-on', memberId: m ? m.id : '', clientId: m ? m.clientId || '' : '', name: m ? m.name || '' : (c.name || ''),
        email: c.email || '', phone: c.phone || '', method: c.method || '', answers: Object.assign({}, st.answers), answerLabels: answerLabels(),
        profileId: p.id, profileName: lookName(), mode: st.mode, idea: st.want ? { text: st.want.text || '', hex: st.want.hex || '', picture: !!st.want.url } : null, style: STYLE_NAME[st.style] || st.style, shadeId: st.shade, shadeName: SHADES[st.shade].name, shadeHex: SHADES[st.shade].hex, tried: [st.shade],
        segmentation: st.seg ? st.seg.how : 'none', samplePhoto: !!st.sample, photoKept: false,
        consent: { marketing: !!c.marketing, at: new Date().toISOString(), text: c.marketing ? 'Yes, send me news and offers from Salon Botanica by email or WhatsApp. I can stop at any time.' : '', source: 'try-on' },
        email_profile: { status: 'ready', sent: false } };
      all.push(rec);
    } else {
      Object.assign(rec, { style: STYLE_NAME[st.style] || st.style, shadeId: st.shade, shadeName: SHADES[st.shade].name, shadeHex: SHADES[st.shade].hex });
      if (!rec.tried.includes(st.shade)) rec.tried.push(st.shade);
    }
    const S = st.match && staffBy(st.match.staffId); if (S) rec.stylist = { id: S.id, name: S.name, source: st.match.source, reasons: st.match.reasons, specialitiesConfirmed: !!S.specialitiesConfirmed };
    if (st.reads) rec.photoReads = { colour: st.reads.name, tone: st.reads.tone, light: st.reads.light };
    if (extra) Object.assign(rec, extra); if (studio && st.look){ rec.profileName = studio.name(); }
    writeAll(all); st.record = rec;
    if (m && window.BotanicaMember && BotanicaMember.updateMember) BotanicaMember.updateMember(m.id, { tryon: { profile: rec.profileName, shade: rec.shadeName, at: rec.created } });
  }

  /* ================= the result, in the same place ================= */
  let studio = null, cut = null;
  const eur = v => '€' + Number(v).toFixed(2);
  function priceOf(s, ctx){ const Z = window.BotanicaPricing, q = Z && Z.quote ? Z.quote(s.id, ctx || {}) : null; return q && q.final != null ? q : { final: s.price, showBefore: false }; }
  const priceHTML = (s, ctx) => { const q = priceOf(s, ctx); return `${q.showBefore ? `<s>${eur(q.before)}</s> ` : ''}from ${eur(q.final)}`; };
  const lasts = s => s.duration >= 60 ? Math.floor(s.duration / 60) + ' h' + (s.duration % 60 ? ' ' + s.duration % 60 + ' min' : '') : s.duration + ' min';
  const services = () => lookServices().map(id => (D.services || []).find(s => s.id === id)).filter(s => s && s.price != null);

  function resultV(){
    const p = st.prof, w = st.want && st.want.shade;
    const why = `<ul class="t2-why">${reasons(p).map(r => `<li>${esc(r)}</li>`).join('')}<li>You’d be back in the chair about every ${esc(p.weeks)} weeks.</li></ul>
      ${st.photo ? st.seg && st.seg.how === 'approx' ? `<p class="t2-approx">This preview is approximate. ${esc(st.seg.why)} We tinted where hair usually sits. A photo with your hair down, in daylight, gives a closer one.</p>` : '' : '<p class="t2-approx">This is a salon photo, not you. <button type="button" class="t2-link" data-t2x="addphoto">Add your photo</button> to see it on your own hair.</p>'}`;
    return studio.html(why, '<p class="t2-fine">Phones lie a little about colour. We’ll settle the exact shade in the chair.</p>');
  }
  const lookLine = () => { const p = st.prof, w = st.want && st.want.shade; return w && !p.shades.includes(w) ? `The ${SHADES[w].name.toLowerCase()} you asked for, placed to suit your hair.` : p.line; };
  function moreV(){
    return `${cut ? cut.html() : ''}<section class="t2-book" id="t2Book" aria-label="Your stylist and booking"><div class="t2-sty"></div><div class="t2-bk"></div></section>
      <section class="t2-next" aria-labelledby="t2NxT"><h3 id="t2NxT">After you book</h3><ol><li><b>A patch test, 48 hours before</b><span>If you’re new to colour with us, or it’s been a while. It takes a few minutes.</span></li><li><b>A chat in the chair first</b><span>Your stylist has your picture and your answers. You agree the shade and the price before anything goes on.</span></li><li><b>Then the colour</b><span>${esc(st.prof.note || 'And a look in daylight before you leave.')}</span></li></ol></section>`;
  }
  function bookPanel(box){
    box.innerHTML = `<h3>What to book for it</h3><fieldset class="t2-svcs"><legend class="sr">Service</legend>${services().map(s => s.cat === 'addons' ? `<p class="t2-addon"><span>${esc(s.name)}<small>Added on the day if your hair needs it</small></span><span>${priceHTML(s)}</span></p>` : `<label><input type="radio" name="t2svc" value="${s.id}" ${s.id === mainService() ? 'checked' : ''}><span>${esc(s.name)}<small>${lasts(s)}</small></span><span data-pr="${s.id}">${priceHTML(s)}</span></label>`).join('')}</fieldset><div class="t2-times"></div>`;
  }
  // Links inside the panel that belong to this file (picture, share, email, another photo). Safe to call again after new ones appear.
  function wireLinks(el){
    const at = (n, f) => $$(`[data-t2x=${n}]`, el).forEach(b => { b.onclick = f; });
    const dl = (b, name) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    at('dl', () => exportImage().then(b => dl(b, 'botanica-colour-preview.jpg'))); at('send', showEmail); at('addphoto', () => go('photo', -1));
    try { if (navigator.canShare && navigator.canShare({ files: [new File([''], 'x.jpg', { type: 'image/jpeg' })] })) $$('[data-t2x=share]', el).forEach(b => { b.hidden = false; }); } catch (e) {}
    at('share', async () => { const b = await exportImage(); if (!b) return; try { await navigator.share({ files: [new File([b], 'botanica-colour-preview.jpg', { type: 'image/jpeg' })], title: 'My colour from Salon Botanica' }); } catch (e) {} });
    return dl;
  }
  let pre = 0;
  async function wireResult(el){
    const token = st.token, box2 = $('#t2More'), more = document.createElement('div'); more.className = 't2-more-in'; more.innerHTML = moreV(); box2.replaceChildren(more); $('.t2-tag', root).hidden = true; wireLinks(el); wireLinks(more);
    const seg = await Promise.resolve(theSeg()).catch(() => null); if (st.token !== token || !seg) return; if (cut) cut.wire(more, seg); if (st.photo && !st.reads) st.reads = readLight(seg);
    if (st.photo){
      const box = $('.t2-hers', root), c = $('.h-after', box); c.width = seg.W; c.height = seg.H; setMirror('result');
      if (!$('.t2-cmp', box)) box.insertAdjacentHTML('beforeend', '<div class="t2-cmp"><span class="t2-lbl l">Now</span><span class="t2-lbl r" data-shname></span><span class="t2-handle" aria-hidden="true"></span><label class="sr" for="t2Cmp">Compare now and after</label><input id="t2Cmp" type="range" min="0" max="100" value="50"></div>');
      const rng = $('#t2Cmp', box), mir = $('.t2-mirror', root); mir.style.setProperty('--pos', rng.value + '%'); rng.oninput = () => mir.style.setProperty('--pos', rng.value + '%');
      if (!RM()){ mir.classList.add('intro'); setTimeout(() => mir.classList.remove('intro'), 1500); }
    } else setMirror('base');
    await studio.wire(el); if (st.token !== token) return; studio.book(); emitT('result', { profile: st.prof.id, seg: seg.how }); relayout();
  }
  function paintStudio(look, over){
    const seg = st.photo ? st.seg : st.baseSeg; if (!seg) return; const im = window.BotanicaLooks.render(seg, look, over);
    if (st.photo){ $('.h-after', root).getContext('2d').putImageData(im, 0, 0); const n = window.BotanicaLooks.nameOf(look), l = $('[data-shname]', root); if (l) l.textContent = n; $('.h-after', root).setAttribute('aria-label', `Preview of ${n} on your hair`); }
    else { const cs = $$('.t2-base canvas', root), on = cs.find(c => c.classList.contains('on')), next = cs.find(c => c !== on); next.width = seg.W; next.height = seg.H; next.getContext('2d').putImageData(im, 0, 0); next.classList.add('on'); if (on) on.classList.remove('on'); }
    clearTimeout(pre); pre = setTimeout(() => { prefill(); if (cut) cut.recolour(); }, 500);
  }

  /* ---------- the stylist and the booking, right here ---------- */
  async function drawStylist(again){
    const box = $('.t2-sty', root), token = st.token; if (!box) return; const turn = (st.turn = (st.turn || 0) + 1); if (again || !st.match){ const m = await recommend(); if (st.turn !== turn) return; st.match = m; } if (st.token !== token) return;
    const m = st.match, sty = staffBy(m.staffId), alt = staffBy(m.alternativeId), svc = D.services.find(s => s.id === mainService());
    if (!sty){ box.innerHTML = '<div class="t2-sty-t"><h3>Who we’d put you with</h3><p class="t2-sub">Nobody has a free chair online for this in the next four weeks. Ring us on <a href="tel:+35315590783">01 559 0783</a> and we’ll find you a time.</p></div>'; const tb = $('.t2-times', root); if (tb) tb.innerHTML = ''; return; }
    const w = m.work.find(x => pic(x.file.split('/').pop()));
    box.innerHTML = `<h3>Who we’d put you with</h3><div class="t2-clip"></div><div class="t2-sty-t"><p class="t2-nm">${esc(sty.name)}<small>${esc(sty.role)}</small></p><ul class="t2-why">${m.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      ${w ? `<a class="t2-work" href="${esc(w.url)}" target="_blank" rel="noopener"><img src="${esc(w.file)}" alt="${esc(w.service)} by ${esc(sty.name)}" loading="lazy"><span>${esc(sty.name)} did this one. See it on Instagram</span></a>` : ''}
      ${alt ? `<p class="t2-alt">Or go with ${esc(alt.name)}. <button type="button" class="t2-link" data-alt="${alt.id}">Show me ${esc(alt.name)}</button></p>` : ''}</div>`;
    if (window.BotanicaStaffMedia) BotanicaStaffMedia.render($('.t2-clip', box), sty.id, 'welcome'); else $('.t2-clip', box).innerHTML = api.portrait ? api.portrait(sty, { caption: false }) : '';
    const b = $('[data-alt]', box); if (b) b.addEventListener('click', () => { st.chosen = b.dataset.alt; st.slot = null; drawStylist(true); });
    $$('[data-pr]', root).forEach(x => { const s = D.services.find(q => q.id === x.dataset.pr); if (s) x.innerHTML = priceHTML(s, { staffId: sty.id }); });
    if (st.record) saveRecord(); prefill(); save(); await drawTimes(sty, svc); relayout();
  }
  async function drawTimes(sty, svc){
    const box = $('.t2-times', root), token = st.token, U = api.util; if (!box) return; if (st.booked){ doneV(box); return; }
    const days = []; let d = st.match.slot ? st.match.slot.date : U.today(); for (let k = 0; k < 24 && days.length < 5; k++, d = U.addDays(d, 1)){ const s = await api.availability(svc.id, sty.id, d); if (s.length) days.push({ d, s }); }
    if (st.token !== token || st.match.staffId !== sty.id || mainService() !== svc.id) return;
    const spread = s => { if (s.length <= 8) return s; const o = []; for (let i = 0; i < 8; i++) o.push(s[Math.round(i * (s.length - 1) / 7)]); return o; };
    let cur = days[0];
    const draw = () => {
      box.innerHTML = `<p class="t2-tl">Times with ${esc(sty.name)}</p><div class="t2-days">${days.map(x => `<button type="button" data-d="${x.d}" aria-pressed="${x === cur}">${esc(U.fmtDate(x.d))}</button>`).join('')}</div><div class="t2-slots">${cur ? spread(cur.s).map(x => `<button type="button" data-t="${x.time}" aria-pressed="${!!st.slot && st.slot.d === cur.d && st.slot.t === x.time}">${x.time}</button>`).join('') : ''}</div>
        <a class="t2-link" data-t2="book" href="${esc(bookHref())}">More dates on the booking page</a><div class="t2-form"></div>`;
    };
    const form = () => {
      const c = st.contact || {}, nm = c.google && st.member ? st.member.name || '' : '', f = $('.t2-form', box), set = D.settings || {}, q = priceOf(svc, { staffId: sty.id, date: st.slot.d, time: st.slot.t }), dep = set.deposit && set.deposit.on ? q.final * set.deposit.percent / 100 : 0;
      f.innerHTML = `<form id="t2Bk" novalidate><p class="t2-sum">${esc(svc.name)} with ${esc(sty.name)}, ${esc(U.fmtDate(st.slot.d, { weekday: 'long', month: 'long' }))} at ${st.slot.t}. From ${eur(q.final)}.</p>
        <div class="t2-row"><div class="t2-field"><label for="bkN">Your name</label><input id="bkN" autocomplete="name" value="${esc(nm)}"></div><div class="t2-field"><label for="bkP">Mobile</label><input id="bkP" type="tel" autocomplete="tel" value="${esc(c.phone || '')}"></div></div><div class="t2-field"><label for="bkE">Email</label><input id="bkE" type="email" autocomplete="email" value="${esc(c.email || '')}"></div>
        <details class="t2-pol"><summary>Cancellation policy</summary><p>${esc(set.cancellation || '')}</p></details><label class="t2-check"><input type="checkbox" id="bkA"> <span>I’ve read the cancellation policy.</span></label>${dep ? `<p class="t2-fine">A deposit of ${eur(dep)} holds the chair. You can pay it right after this.</p>` : ''}
        <p class="t2-err" role="alert"></p><button class="btn btn-brass" type="submit">Book ${esc(sty.name)}</button></form>`;
      $('#t2Bk', f).addEventListener('submit', async e => {
        e.preventDefault(); const err = $('#t2Bk > .t2-err', f), n = $('#bkN', f), p = $('#bkP', f), m = $('#bkE', f), bad = (i, t) => { err.textContent = t; i.setAttribute('aria-invalid', 'true'); i.focus(); }; [n, p, m].forEach(i => i.removeAttribute('aria-invalid')); err.textContent = '';
        const M = await memberApi(); if (n.value.trim().length < 2) return bad(n, 'Add your name so we know who to expect.');
        const ph = M ? M.checkPhone('+353', p.value) : { ok: p.value.replace(/\D/g, '').length > 7 }; if (!ph.ok) return bad(p, ph.reason || 'Add a mobile number we can reach you on.');
        const em = M ? await M.checkEmail(m.value) : { ok: /@.+\./.test(m.value) }; if (!em.ok) return bad(m, em.reason || 'Check the email address.');
        if (!$('#bkA', f).checked) return bad($('#bkA', f), 'Tick the box once you’ve read the cancellation policy.');
        const btn = $('[type=submit]', f); btn.disabled = true;
        try {
          prefill(); const BC = window.BotanicaColour, b = await api.createBooking({ serviceId: svc.id, staffId: sty.id, date: st.slot.d, start: st.slot.t, name: n.value.trim(), phone: p.value.trim(), email: m.value.trim(), notes: BC ? BC.notesSuffix().trim() : '', voucher: '', marketing: false, source: 'online' });
          if (BC){ try { await BC.attach(b, { name: n.value.trim() }); BC.reset(); } catch (x) {} }
          st.booked = { id: b.id, serviceId: b.serviceId, staffId: b.staffId, date: b.date, start: b.start, duration: b.duration, price: b.price, clientId: b.clientId, email: m.value.trim(), name: n.value.trim() };
          if (st.record){ const all = readAll(), r = all.find(x => x.id === st.record.id); if (r){ r.bookingId = b.id; writeAll(all); } } save(); emitT('book', { profile: st.prof.id }); try { dispatchEvent(new CustomEvent('botanica:booking', { detail: { step: 'confirmed', value: b.price } })); } catch (x) {}
          doneV(box); $('.t2-done', box).focus({ preventScroll: true }); keepInView($('.t2-done', box), 120); relayout();
        } catch (x) { err.textContent = x.message; btn.disabled = false; }
      });
    };
    box.onclick = e => {
      const a = e.target.closest('[data-d]'), t = e.target.closest('[data-t]');
      if (a){ cur = days.find(x => x.d === a.dataset.d); st.slot = null; draw(); $(`[data-d="${cur.d}"]`, box).focus({ preventScroll: true }); relayout(); }
      else if (t){ st.slot = { d: cur.d, t: t.dataset.t }; $$('[data-t]', box).forEach(b => b.setAttribute('aria-pressed', b === t)); $('[data-t2=book]', box).href = bookHref(); form(); relayout(); }
      else if (e.target.closest('[data-t2=book]')) prefill();
    };
    draw(); if (st.slot) form();
  }
  function doneV(box){
    const b = st.booked, s = D.services.find(x => x.id === b.serviceId), y = staffBy(b.staffId); box.onclick = null;
    box.innerHTML = `<div class="t2-done" tabindex="-1"><p class="t2-dt">You’re in with ${esc(y ? y.name : 'us')}.</p><p>${esc(s.name)}, ${esc(api.util.fmtDate(b.date, { weekday: 'long', month: 'long' }))} at ${b.start}. Your picture and your answers go with the booking.</p><button type="button" class="btn btn-line">Add to calendar</button><div class="t2-dep"></div><p class="t2-fine">Demo: saved in this browser and shown in the owner’s diary. No real appointment was made.</p></div>`;
    $('button', box).addEventListener('click', () => api.download('salon-botanica-' + b.date + '.ics', api.ics({ id: b.id, date: b.date, start: b.start, duration: b.duration, title: s.name + ' at Salon Botanica', description: 'With ' + (y ? y.name : 'your stylist') + '. Need to change it? Call 01 559 0783.' }), 'text/calendar'));
    if (D.settings && D.settings.deposit && D.settings.deposit.on) load('pay.js').then(() => { if (window.BotanicaPay) BotanicaPay.depositStep($('.t2-dep', box), b); });
  }
  // Loads one of our files, trying again twice if the connection drops it.
  const load = (f, n) => new Promise(res => { const old = document.querySelector(`script[src*="assets/${f}"]`); if (old && !old.dataset.failed) return res(true); if (old) old.remove(); const s = document.createElement('script'); s.fetchPriority = 'high'; s.src = 'assets/' + f; s.onload = () => res(true); s.onerror = () => { s.dataset.failed = '1'; if ((n || 0) < 2) setTimeout(() => load(f, (n || 0) + 1).then(res), 700 * ((n || 0) + 1)); else res(false); }; document.head.appendChild(s); });
  // Marks the matching card in the page's own services strip further down.
  function mark(id){
    document.querySelectorAll('.svc.t2-yours').forEach(x => x.classList.remove('t2-yours')); const s = id && D.services.find(x => x.id === id); if (!s) return;
    const c = [...document.querySelectorAll('.services .svc')].find(x => [...x.querySelectorAll('[data-price-service]')].some(p => { const q = D.services.find(z => z.id === p.dataset.priceService); return q && q.cat === s.cat; })); if (c) c.classList.add('t2-yours');
  }
  function bookHref(){ const q = new URLSearchParams(), m = st.match; if (m && m.staffId) q.set('stylist', m.staffId); q.set('service', mainService()); if (st.slot){ q.set('date', st.slot.d); q.set('time', st.slot.t); } return 'book.html?' + q.toString() + '#book'; }

  function exportImage(){
    const seg = st.seg || st.baseSeg; if (!seg) return Promise.resolve(null);
    const W = seg.W, H = seg.H, band = Math.round(Math.max(56, H * 0.075));
    const c = document.createElement('canvas'); c.width = W; c.height = H + band;
    const x = c.getContext('2d');
    x.putImageData(paintLook(seg), 0, 0);
    x.fillStyle = '#0E1512'; x.fillRect(0, H, W, band);
    const fs = Math.round(band * 0.3);
    x.fillStyle = '#F1EEE6'; x.font = `italic ${Math.round(fs * 1.15)}px "Instrument Serif", Georgia, serif`; x.textBaseline = 'middle';
    x.fillText((studio && st.look ? studio.name() : lookName()), Math.round(band * 0.35), H + band * 0.5);
    x.font = `500 ${Math.round(fs * 0.62)}px "DM Mono", monospace`; x.textAlign = 'right'; x.fillStyle = '#D2A65A';
    x.fillText('Salon Botanica, Swords. Preview only', W - Math.round(band * 0.35), H + band * 0.5);
    return new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
  }
  function prefill(){
    const BC = window.BotanicaColour; const seg = st.seg || st.baseSeg; if (!BC || !seg || !st.prof || st.booked) return;
    try {
      const p = st.prof, sh = SHADES[st.shade], sty = st.match && staffBy(st.match.staffId);
      const c = document.createElement('canvas'), s = Math.min(1, 640 / Math.max(seg.W, seg.H)); c.width = Math.round(seg.W * s); c.height = Math.round(seg.H * s);
      const t = document.createElement('canvas'); t.width = seg.W; t.height = seg.H; t.getContext('2d').putImageData(paintLook(seg), 0, 0);
      c.getContext('2d').drawImage(t, 0, 0, c.width, c.height);
      const d = BC.draft, L = answerLabels();
      d.photos = (st.want && st.want.url ? [{ url: st.want.url, hex: st.want.hex || sh.hex }] : []).concat([{ url: c.toDataURL('image/jpeg', 0.72), hex: sh.hex }]);
      d.desc = `${st.cut ? 'I’d like to ask about a cut: ' + st.cut + '. ' : ''}From my colour try-on: ${(studio && st.look ? studio.name() : lookName())}, ${sh.name} (${sh.hex}), ${STYLE_NAME[st.style].toLowerCase()}.${(st.said || []).length ? ' In my words: ' + st.said.slice(-3).join('; ') + '.' : ''}${L.feel ? ' I want to feel: ' + L.feel.toLowerCase() + '.' : ''}${L.upkeep ? ' In the chair: ' + L.upkeep.toLowerCase() + '.' : ''}${L.brave ? ' How brave: ' + L.brave.toLowerCase() + '.' : ''}${st.photo ? '' : ' The preview is on a salon photo.'}`;
      const chips = []; if (sh.tone === 'warm') chips.push('warmer'); if (sh.tone === 'cool') chips.push('cooler'); if (st.answers.upkeep === 'low') chips.push('low-maintenance'); if (st.answers.now === 'grey') chips.push('grey-blending');
      d.chips = chips;
      d.brief = BC.brief({ photos: d.photos, desc: d.desc, chips, tone: sh.name.toLowerCase(), hex: sh.hex, ai: '' }) + `\nTry-on: hair now "${L.now || '?'}"${st.reads ? ', photo reads ' + st.reads.name + ' in ' + st.reads.light : ''}, for "${L.why || '?'}"${L.metal ? ', jewellery "' + L.metal + '"' : ''}${sty ? '. Suggested stylist: ' + sty.name : ''}. Preview: ${seg.how === 'mediapipe' ? 'hair found in her photo' : seg.how === 'approx' ? 'approximate' : 'salon photo'}.`;
      BC.saveDraft();
    } catch (e) { console.warn('[try-on] booking prefill', e); }
  }
  function showEmail(){
    const p = st.prof, sh = SHADES[st.shade], c = st.contact || {}, sty = st.match && staffBy(st.match.staffId);
    const to = c.email || c.phone || 'you';
    const svc = services();
    const body = `Hi${st.contact && st.contact.google && st.member && st.member.name ? ' ' + st.member.name.split(/\s+/)[0] : ''},\n\nHere’s the colour you tried on.\n\n${(studio && st.look ? studio.name() : lookName())}: ${p.line}\nShade: ${sh.name}, ${STYLE_NAME[st.style].toLowerCase()}.\nUpkeep: back in the chair about every ${p.weeks} weeks.\n\nWhy this one:\n${reasons(p).map(r => '- ' + r).join('\n')}\n\nWhat to book for it:\n${svc.map(s => '- ' + s.name + ': from ' + eur(priceOf(s).final)).join('\n')}\n${sty ? '\nWho we’d put you with: ' + sty.name + '.\n' : ''}\nBook this look: ${new URL(bookHref(), location.href).href}\n\nNew to colour with us? A patch test is needed 48 hours before.\n\nSalon Botanica, Saint Fintan's, Unit 6, North St, Swords · 01 559 0783\n${c.marketing ? '' : '\nThis is the only email you’ll get. No offers unless you say yes.\n'}`;
    const wrap = document.createElement('div'); wrap.className = 't2-modal';
    wrap.innerHTML = `<div class="t2-mcard" role="dialog" aria-modal="true" aria-labelledby="t2MT">
      <p class="t2-demo">Demo: this email is not sent. In the live version the salon's email tool sends it right after sign-up.</p>
      <h3 id="t2MT">The email you get</h3>
      <dl><dt>To</dt><dd>${esc(to)}</dd><dt>Subject</dt><dd>Your colour from Salon Botanica: ${esc((studio && st.look ? studio.name() : lookName()))}</dd></dl>
      <pre>${esc(body)}</pre>
      <button type="button" class="btn btn-ink" data-x>Close</button></div>`;
    document.body.appendChild(wrap);
    const close = () => { wrap.remove(); document.removeEventListener('keydown', key); $('[data-t2=send]').focus(); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-x]')) close(); });
    $('[data-x]', wrap).focus();
    if (st.record){ const all = readAll(), r = all.find(x => x.id === st.record.id); if (r){ r.email_profile = { status: 'demo-shown', sent: false, at: new Date().toISOString() }; writeAll(all); } }
  }

  /* ================= boot ================= */
  async function mount(host){
    if (root || !host) return; api = window.SBAPI; root = shell(host); if (!$('#t2Stage').textContent.trim()) $('#t2Stage').innerHTML = '<p class="t2-sub" role="status">Setting up the mirror. A few seconds on a slow connection.</p>';
    await Promise.all(['mod-colour.js', 'recommend.js', 'staff-media.js', 'tryon-looks.js', 'tryon-studio.js', 'hair-cut.js'].map(load));
    if (!window.BotanicaLooks || !window.BotanicaStudio || !window.BotanicaRecommend){ $('#t2Stage').innerHTML = '<p class="t2-sub">This part didn’t load on your connection. Refresh to try again, or book and we’ll talk colour in the chair.</p><div class="t2-nav"><a class="btn btn-ink" href="book.html?service=colour#book">Book a colour</a></div>'; host.dataset.ready = '1'; return; }
    Object.entries(window.BotanicaLooks.COLOURS).forEach(([k, c]) => { if (!SHADES[k] && !c.v) SHADES[k] = { name: c.name, hex: c.hex, tone: { w: 'warm', c: 'cool', n: 'neutral' }[c.t] }; });
    cut = window.BotanicaHairCut ? window.BotanicaHairCut({ st, esc, relayout, glideTo: (n, top) => glide(scrollY + n.getBoundingClientRect().top - top), ask: name => { st.cut = name; clearTimeout(pre); prefill(); } }) : null;
    studio = window.BotanicaStudio({ cut, st, $, $$, esc, RM, SHADES, root: () => root, segNow: () => st.photo ? st.seg : st.baseSeg, save, saveRecord: x => { if (st.record) saveRecord(x); }, relayout, lookName, lookLine, shadeList, swatch: k => swatchOf(st.photo ? st.seg : st.baseSeg, k), paint: paintStudio, glideTo: (n, top) => { if (n) glide(scrollY + n.getBoundingClientRect().top - (top || 84)); }, rewire: () => wireLinks($('#t2Stage')), download: (b, n) => wireLinks($('#t2Stage'))(b, n), bookPanel, stylist: () => { mark(window.BotanicaLooks.isAsk(st.look) ? null : mainService()); return drawStylist(true); },
      checkContact: async v => { const M = await memberApi(); if (/@/.test(v)) return M ? M.checkEmail(v) : { ok: true, email: v }; if (/\d/.test(v)){ const p = M ? M.checkPhone('+353', v) : { ok: true, e164: v }; return p.ok ? { ok: true, phone: p.e164 } : p; } return { ok: false, reason: 'Add an email or a mobile so we can answer.' }; } });
    $('#t2More').addEventListener('change', e => { if (e.target.name === 't2svc'){ st.svc = e.target.value; st.slot = null; mark(st.svc); drawStylist(true); } });
    try { const [services, staff, settings] = await Promise.all([api.list('services'), api.list('staff'), api.settings()]); D = { services, staff, settings }; } catch (e) { console.warn('[try-on] salon data', e); }
    await readContent(); loadBase().then(s => { st.baseSeg = s; });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-t2]'); if (!b || !root.contains(b)) return; const k = b.dataset.t2;
      if (k === 'back'){ const p = step(-1); if (p) go(p, -1); } else if (k === 'close') close(); else if (k === 'resume') resume(); else if (k === 'again') restart();
    });
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && root.dataset.open === '1' && !document.querySelector('.t2-modal') && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) close(); });
    // The page's own floating Book and WhatsApp buttons step aside while she is in here.
    if ('IntersectionObserver' in window) new IntersectionObserver(es => document.body.classList.toggle('t2-active', es[es.length - 1].isIntersecting), { rootMargin: '-35% 0px -35% 0px', threshold: [0, .05, .1, .2, .4] }).observe(root);
    if (!restore()) go('photo', 0);
    host.dataset.ready = '1'; relayout();
  }
  window.BotanicaTryOn = { version: 4, mount, KEY, records: () => readAll(), state: () => JSON.parse(JSON.stringify({ step: st.step, mode: st.mode, answers: st.answers, want: st.want && { text: st.want.text, shade: st.want.shade, hex: st.want.hex }, profile: st.prof && st.prof.id, shade: st.shade, style: st.style, seg: st.seg && st.seg.how, coverage: st.seg ? Math.round(st.seg.mask.reduce((a, v) => a + (v > .5 ? 1 : 0), 0) / st.seg.mask.length * 100) : null, reads: st.reads, match: st.match, timing: st.timing, booked: st.booked, look: st.look, over: st.over, hist: (st.hist || []).length, hi: st.hi, saved: (st.saved || []).length, line: st.line, flags: st.flags })),
    _mask: async url => { st.photo = await srcToURL(url); return segment(); } }; // used by _build/test_v13_tryon.mjs to prepare base-mask.png and to check photos
  const go1 = () => mount(document.querySelector('[data-botanica-tryon]'));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go1); else go1();
})();
