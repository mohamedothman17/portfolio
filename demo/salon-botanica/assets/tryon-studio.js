/* Salon Botanica: the colour studio inside the try-on result (v15 demo). Loaded by assets/tryon2.js, which owns the page, the photo,
   the sign-up and the booking. This file owns the current look: words, quick corrections, suggestions for the face, unusual looks,
   colours for one night, compare, saved looks and "Ask the salon about this".
   Engine: assets/tryon-looks.js. Everything is worked out on the device. The words are read by local rules; the salon's own AI
   (BotanicaAI) is asked only when it is connected in live mode and the rules understood nothing.
   The face reading (skin tone, brows, eyes) is used on the spot and never saved or sent.
   Saves: record.looks and record.asks in "botanica.tryon.v1"; requests in "botanica.tryon.requests" (read by assets/tryon-desk.js). */
(function(){
  'use strict';
  if (window.BotanicaStudio) return;
  const REQ = 'botanica.tryon.requests';
  const QUICK = [['warmer', 'Warmer'], ['cooler', 'Cooler'], ['lighter', 'Lighter'], ['darker', 'Darker'], ['softer', 'Softer'], ['bolder', 'Bolder']];
  const PLACES = { balayage: ['Balayage', 'Painted by hand. Darker at the root, brighter towards the ends.'], melt: ['Root melt', 'The root blends into the length, so it grows out with no line.'], allover: ['All-over colour', 'One colour from root to tip. The biggest change.'], gloss: ['Gloss', 'A sheer tint over your own colour, for tone and shine.'] };

  window.BotanicaStudio = function(ctx){
    const K = window.BotanicaLooks, { st, $, $$, esc, RM } = ctx, root = () => ctx.root(), uid = () => 'lk_' + Math.random().toString(36).slice(2, 9);
    let mini = null, miniOf = null, faceP = null, io = null, queue = [], busy = false, fx = null;

    /* ---------- the current look ---------- */
    const from = (hex, pl) => ({ layers: [{ hex, pl: pl === 'allover' ? 'allover' : pl }] });
    function begin(){ if (!st.look){ st.look = from(K.COLOURS[st.shade] ? K.X(st.shade) : '#C99A5B', st.style || 'balayage'); st.look.name = ctx.lookName(); st.look.blurb = ctx.lookLine(); st.hist = [K.clone(st.look)]; st.hi = 0; st.start = K.clone(st.look); } else if (!st.start) st.start = K.clone(st.hist[0] || st.look); }
    const hair = () => { const s = ctx.segNow(); return s ? s.stats.hex : '#5E4433'; };
    const need = l => K.needs(l || st.look, hair(), st.flags);
    const ask = l => K.isAsk(l || st.look);
    const over = () => { const n = need(); return n.two ? st.over || 'lift' : 'lift'; };
    function set(look, o){
      o = o || {}; st.look = K.clone(look); if (!o.quiet){ st.hist = (st.hist || []).slice(0, (st.hi || 0) + 1).concat(K.clone(look)).slice(-24); st.hi = st.hist.length - 1; }
      const m = K.main(look), n = K.near(m.hex); if (!K.COLOURS[n].v && ctx.SHADES[n]) st.shade = n; if (PLACES[m.pl]) st.style = m.pl; if (o.line) st.line = o.line; else if (!o.keepLine) st.line = '';
      const wasAsk = st.wasAsk; st.wasAsk = ask(); draw(); ctx.save(); note(o.how || 'tap'); if (wasAsk !== st.wasAsk || o.services) book();
    }
    function draw(){
      const el = root(); if (!$('[data-name]', el)) return; const l = st.look, n = need();
      $('[data-name]', el).textContent = K.nameOf(l); $('[data-blurb]', el).textContent = l.blurb || (st.line && l.said ? '' : ''); $('[data-blurb]', el).hidden = !l.blurb;
      $('.st-line', el).textContent = st.line || ''; $('[data-st=undo]', el).disabled = !(st.hi > 0); $('[data-st=redo]', el).disabled = !(st.hist && st.hi < st.hist.length - 1);
      const two = $('.st-two', el); two.hidden = !n.two; $$('button', two).forEach(b => b.setAttribute('aria-pressed', b.dataset.over === over()));
      $('.st-need', el).textContent = n.two && over() === 'now' && l.how !== 'wash' ? 'This is how it shows over your colour now: a tint, mostly where the light hits.' : n.text; $('.st-need', el).classList.toggle('no', !!(st.flags && (st.flags.breaking || st.flags.box && n.lift)));
      const go = $('[data-st=go]', el); go.textContent = ask() ? 'Ask the salon about this' : 'Book this look'; const keep = $('[data-st=keep]', el), has = saved().some(x => same(x, l)); keep.textContent = has ? 'Kept' : 'Keep this one'; keep.setAttribute('aria-pressed', has);
      $$('[data-look]', el).forEach(b => b.setAttribute('aria-pressed', same(find(b.dataset.look), l))); $$('[data-style]', el).forEach(b => { const on = K.main(l).pl === b.dataset.style && l.layers.length === 1; b.setAttribute('aria-pressed', on); }); $$('[data-shade]', el).forEach(b => b.setAttribute('aria-pressed', l.layers.length === 1 && l.layers[0].hex === K.X(b.dataset.shade)));
      const wy = $('.st-why .t2-why', el); if (wy) wy.hidden = !same(l, st.start); // those reasons belong to our first suggestion only
      hist(); ctx.paint(l, over());
    }
    const key = l => l ? JSON.stringify(l.layers.map(x => [x.hex, x.hex2, x.hex3, x.pl, Math.round((x.amt == null ? 1 : x.amt) * 20), x.many])) + (l.root || 0) : '', same = (a, b) => !!a && !!b && key(a) === key(b), saved = () => st.saved || (st.saved = []);
    const LIB = new Map(), find = id => LIB.get(id) || saved().find(x => x.id === id), reg = l => { LIB.set(l.id, l); return l; };

    /* ---------- the panel ---------- */
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    function html(why, foot){
      begin(); const l = st.look;
      return `<h3 class="t2-name" data-name>${esc(K.nameOf(l))}</h3><p class="t2-lede" data-blurb>${esc(l.blurb || '')}</p>
        <form class="st-say" novalidate><label for="stSay">Not quite it? Say what you’d change.</label><div class="st-in"><input id="stSay" type="text" maxlength="180" autocomplete="off" enterkeyhint="go" placeholder="Like autumn leaves, but not too red"><button type="button" class="st-mic" data-st="mic" ${SR ? '' : 'hidden'} aria-label="Say it out loud" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg></button><button type="submit" class="btn btn-ink">Try it</button></div>
          <p class="st-line" role="status">${esc(st.line || '')}</p>${SR ? '<p class="t2-fine st-micnote" hidden>Your browser does the listening. Some browsers send the sound to their own servers to do it.</p>' : ''}</form>
        <div class="st-quick" role="group" aria-label="Quick changes">${QUICK.map(q => `<button type="button" data-nudge="${q[0]}">${q[1]}</button>`).join('')}</div>
        <div class="st-hist"><button type="button" class="t2-link" data-st="undo">Undo</button><button type="button" class="t2-link" data-st="redo">Redo</button><div class="st-past" role="group" aria-label="Looks so far"></div></div>
        <div class="st-two" role="group" aria-label="Which version to show" hidden><button type="button" data-over="lift">After lightening</button><button type="button" data-over="now">Over your colour now</button></div>
        <p class="st-need"></p>
        <div class="t2-nav"><button type="button" class="btn btn-brass" data-st="go">Book this look</button><button type="button" class="btn btn-line" data-st="keep" aria-pressed="false">Keep this one</button></div>
        <p class="t2-or"><button type="button" class="t2-link" data-t2x="dl">Save the picture</button><button type="button" class="t2-link" data-t2x="share" hidden>Share</button><button type="button" class="t2-link" data-t2x="send">See the email we send you</button><button type="button" class="t2-link" data-t2="again">Start again</button></p>
        <div class="st-why">${why}</div>
        <nav class="st-jump" aria-label="More colours">${[['face', 'For your face'], ['odd', 'Something odd'], ['night', 'For one night'], ['place', 'Where it goes'], ['cmp', 'Your looks']].concat(ctx.cut && ctx.cut.on() ? [['cut', 'See the cut']] : []).map(x => `<a href="#st-${x[0]}" data-native data-jump="${x[0]}">${x[1]}</a>`).join('')}</nav>
        <section class="st-sec" id="st-first"><h4>The four we started with</h4><div class="t2-vars">${ctx.shadeList().map(k => `<button type="button" class="t2-var" data-shade="${k}" aria-pressed="false"><img alt="" data-sw="${k}"><span>${esc(ctx.SHADES[k].name)}</span></button>`).join('')}</div></section>
        <section class="st-sec" id="st-face"><h4>We think these would suit your face</h4><div class="st-faces"><p class="t2-sub">Reading the photo…</p></div></section>
        <section class="st-sec" id="st-odd"><h4>Something you wouldn’t have asked for</h4><p class="t2-sub">Turn the dial, then tap one. Nobody’s holding you to it.</p>
          <div class="st-dial"><label for="stDial">How brave?</label><input type="range" id="stDial" min="1" max="5" value="${st.dial || 3}"><output for="stDial"></output><button type="button" class="btn btn-line" data-st="surprise">Surprise me</button></div><div class="st-grid" data-grid="odd"></div></section>
        <section class="st-sec" id="st-night"><h4>For one night</h4><p class="t2-sub" data-next></p>
          <div class="st-occ" role="group" aria-label="Occasion"></div><div class="st-grid" data-grid="night"></div>
          <div class="st-fit"><label for="stFit">Know what you’re wearing? Pick its colour.</label><input type="color" id="stFit" value="#8E2F4D"></div><div class="st-grid" data-grid="fit"></div></section>
        <section class="st-sec" id="st-place"><h4>Where the colour goes</h4><p class="t2-sub">Same shade, four ways of putting it in.</p><div class="st-grid">${Object.keys(PLACES).map(k => `<button type="button" class="st-card" data-style="${k}" aria-pressed="false"><span class="t2-pic"><canvas data-pl="${k}"></canvas></span><b>${PLACES[k][0]}</b><small>${PLACES[k][1]}</small></button>`).join('')}</div></section>
        <section class="st-sec" id="st-cmp"><h4>Your looks, side by side</h4><div class="st-cmp"></div></section>${foot}`;
    }
    const HOWT = l => l.how === 'wash' ? 'Washes out' : need(l).lift ? 'Needs lightening first' : '';
    const card = (l, o) => { reg(l); return `<button type="button" class="st-card" data-look="${l.id}" aria-pressed="false"><span class="t2-pic"><canvas data-of="${l.id}"></canvas>${HOWT(l) ? `<i>${HOWT(l)}</i>` : ''}</span><b>${esc(K.nameOf(l))}</b><small>${esc(l.blurb || '')}</small></button>`; };

    /* ---------- thumbnails: drawn when they come near, one per frame ---------- */
    function crop(seg){ const b = seg.stats, k = seg.W / (ctx.segNow() || seg).W, w = Math.min(seg.W, seg.H * .8, Math.max((b.right - b.left) * 1.2, (b.bot - b.top) * .86) * k), h = w / .8; return [clamp((b.left + b.right) / 2 * k - w / 2, 0, seg.W - w), clamp(b.top * k - w * .05, 0, seg.H - h), w, h]; }
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    function miniSeg(){ const s = ctx.segNow(); if (!s) return null; if (miniOf !== s){ miniOf = s; mini = K.small(s, 300); } return mini; }
    function thumb(cv, look, w, ov){ const m = miniSeg(); if (!m) return; const [x, y, cw, ch] = crop(m), t = document.createElement('canvas'); t.width = m.W; t.height = m.H; t.getContext('2d').putImageData(K.render(m, look, ov || 'lift'), 0, 0); cv.width = w || 260; cv.height = Math.round(cv.width / .8); const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(t, x, y, cw, ch, 0, 0, cv.width, cv.height); cv.dataset.done = '1'; }
    function pump(){ if (busy) return; const f = queue.shift(); if (!f) return; busy = true; requestAnimationFrame(() => { try { f(); } catch (e) { console.warn('[studio] thumbnail', e); } busy = false; pump(); }); }
    const lookOf = cv => cv.dataset.pl ? { layers: [{ hex: K.main(st.look).hex, pl: cv.dataset.pl }] } : find(cv.dataset.of);
    function watch(box){ if (!io) io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); queue.push(() => { const l = lookOf(e.target); if (l && e.target.isConnected) thumb(e.target, l); }); pump(); }), { rootMargin: '300px 0px' }); $$('canvas', box).forEach(c => io.observe(c)); }
    function grid(name, list){ const g = $(`[data-grid=${name}]`, root()); if (!g) return; g.innerHTML = list.map(card).join(''); watch(g); draw(); }

    /* ---------- wiring ---------- */
    let ctl = null;
    async function wire(el){
      if (io){ io.disconnect(); io = null; } queue = []; if (ctl) ctl.abort(); ctl = new AbortController(); const on = (n, t, f) => n && n.addEventListener(t, f, { signal: ctl.signal });
      const s = ctx.segNow(); if (s && !s.geo) K.prepare(s, s.face);
      $$('[data-sw]', el).forEach(i => { i.src = ctx.swatch(i.dataset.sw); });
      on($('.st-say', el), 'submit', e => { e.preventDefault(); speak($('#stSay', el).value); });
      on($('[data-st=mic]', el), 'click', () => listen(el)); on($('#stDial', el), 'input', () => { st.dial = +$('#stDial', el).value; odd(); });
      on($('#stFit', el), 'change', e => { st.fit = e.target.value; fit(); });
      on(el, 'click', e => {
        const b = e.target.closest('button,a'); if (!b) return; const d = b.dataset;
        if (d.nudge) set(K.nudge(st.look, d.nudge), { how: 'nudge', line: d.nudge[0].toUpperCase() + d.nudge.slice(1) + '.' });
        else if (d.look){ const l = find(d.look); if (l){ set(l, { how: 'pick', services: true }); show(); } }
        else if (d.shade) set(Object.assign(from(K.X(d.shade), PLACES[K.main(st.look).pl] ? K.main(st.look).pl : 'balayage')), { services: true });
        else if (d.style){ const l = K.clone(st.look); ['name', 'id', 'blurb', 'menu', 'how'].forEach(k => delete l[k]); const m = K.main(l); m.pl = d.style; l.layers = [m]; set(l, { services: true }); show(); }
        else if (d.over){ st.over = d.over; draw(); ctx.save(); } else if (d.hist != null){ st.hi = +d.hist; step(0); } else if (d.occ){ st.occ = d.occ; night(); }
        else if (d.jump){ e.preventDefault(); const t = $('#st-' + d.jump, el) || $('#st-' + d.jump); ctx.glideTo(t, innerWidth < 900 ? Math.round(innerHeight * .5) : 84); const h = $('h4,h3', t); h.tabIndex = -1; h.focus({ preventScroll: true }); }
        else if (d.cmpx){ st.cmp = (st.cmp || []).filter(x => x !== d.cmpx); compare(); ctx.save(); } else if (d.cmpin){ const c = st.cmp || (st.cmp = []); if (c.includes(d.cmpin)) st.cmp = c.filter(x => x !== d.cmpin); else st.cmp = c.concat(d.cmpin).slice(-4); compare(); ctx.save(); } else if (d.drop){ st.saved = saved().filter(x => x.id !== d.drop); st.cmp = (st.cmp || []).filter(x => x !== d.drop); compare(); draw(); note('drop'); ctx.save(); }
        else ({ undo: () => { if (st.hi > 0){ st.hi--; step(); } }, redo: () => { if (st.hi < st.hist.length - 1){ st.hi++; step(); } }, keep, go: () => { ctx.glideTo($('#t2Book'), 84); }, surprise, sheet: saveSheet, sharesheet: () => saveSheet(true) }[d.st] || (() => {}))();
      });
      odd(); night(); compare(); watch($('#st-place', el)); draw(); faces(el);
    }
    const show = () => { const m = $('.t2-mirror', root()), r = m.getBoundingClientRect(); if (r.bottom < 120 || r.top > innerHeight - 160) ctx.glideTo(m, 84); };
    function step(){ st.look = K.clone(st.hist[st.hi]); st.line = ''; const w = st.wasAsk; st.wasAsk = ask(); draw(); ctx.save(); note('tap'); if (w !== st.wasAsk) book(); }
    function hist(){ const box = $('.st-past', root()), h = st.hist || []; box.innerHTML = h.map((l, i) => `<button type="button" data-hist="${i}" aria-pressed="${i === st.hi}" aria-label="${esc(K.nameOf(l))}" style="--a:${l.layers[0].hex};--b:${K.main(l).hex2 || K.main(l).hex}"></button>`).slice(-10).join(''); }

    /* ---------- plain words ---------- */
    async function speak(text){
      const r = K.say(text, st.look, { hair: hair() }), el = root(), inp = $('#stSay', el); st.flags = Object.assign({}, st.flags, r.flags); if (text.trim() && r.ok) st.said = (st.said || []).concat(text.trim()).slice(-20);
      if (r.undo){ if (st.hi > 0){ st.hi--; step(); st.line = r.line; } else st.line = 'That’s the first one.'; } else if (r.reset){ st.hi = 0; step(); st.line = r.line; } else if (r.surprise){ surprise(); st.line = r.line; }
      else if (r.look){ set(r.look, { how: 'words', line: r.line + (r.ask ? ' ' + r.ask : ''), services: true }); inp.value = ''; note('words'); return; }
      else { let line = r.line; const ai = !r.ok && !r.ask ? await salonAI(text) : null; if (ai){ set(ai.look, { how: 'words', line: ai.line, services: true }); inp.value = ''; return; } st.line = line; }
      draw(); note('words'); ctx.save();
    }
    // Only when the salon has connected its own AI. It is asked for plain colour words, which then go through the same local rules.
    async function salonAI(text){
      const A = window.BotanicaAI; if (!A || A.settings().mode !== 'live') return null; const id = st.member && st.member.clientId || null; if (!A.canUse('consult', id).ok) return null;
      try { const o = await A.run('consult', { question: `A salon client described a hair colour as: "${text.slice(0, 180)}". Answer with at most eight plain words naming a hair colour, where it goes, and lighter, darker, warmer or cooler. Nothing else.` }, { clientId: id, source: 'try-on' }), r = K.say(String(o.text || '').slice(0, 120), st.look, { hair: hair() }); return r.look ? r : null; } catch (e) { return null; }
    }
    let rec = null;
    function listen(el){
      const b = $('[data-st=mic]', el), n = $('.st-micnote', el); if (rec){ rec.stop(); return; } n.hidden = false; rec = new SR(); rec.lang = 'en-IE'; rec.interimResults = true; let last = ''; b.setAttribute('aria-pressed', 'true'); st.line = 'Listening.'; $('.st-line', el).textContent = st.line;
      rec.onresult = e => { last = [...e.results].map(x => x[0].transcript).join(' '); $('#stSay', el).value = last; }; rec.onerror = e => { st.line = e.error === 'not-allowed' ? 'The microphone is blocked. Typing works just as well.' : 'We didn’t hear that. Try again or type it.'; last = ''; };
      rec.onend = () => { rec = null; b.setAttribute('aria-pressed', 'false'); if (last.trim()) speak(last); else $('.st-line', el).textContent = st.line === 'Listening.' ? '' : st.line; }; try { rec.start(); } catch (e) { rec = null; b.setAttribute('aria-pressed', 'false'); }
    }

    /* ---------- for her face ---------- */
    async function faces(el){
      const box = $('.st-faces', el), s = ctx.segNow(); if (!st.photo){ box.innerHTML = '<p class="t2-sub">This part needs a photo of you from the front. <button type="button" class="t2-link" data-t2x="addphoto">Add your photo</button></p>'; ctx.rewire(); return; }
      let f = s.read; if (!f){ const c = document.createElement('canvas'); c.width = s.W; c.height = s.H; c.getContext('2d', { willReadFrequently: true }).putImageData(s.base, 0, 0); f = s.read = await K.readFace(c); } if (!box.isConnected) return; fx = f;
      if (f.face && !s.face){ s.face = f.face; s.geo = null; K.prepare(s, f.face); miniOf = null; draw(); odd(); night(); $$('canvas[data-done]', el).forEach(c => queue.push(() => { const l = lookOf(c); if (l && c.isConnected) thumb(c, l); })); pump(); } // front-of-face pieces land properly once the face is known
      if (!f.ok){ box.innerHTML = `<p class="t2-sub">${esc(f.why)} ${f.code === 'model' ? '<button type="button" class="t2-link" data-again>Try again</button>' : '<button type="button" class="t2-link" data-t2x="addphoto">Try another photo</button>'}</p>`; const ag = $('[data-again]', box); if (ag){ s.read = null; ag.onclick = () => { box.innerHTML = '<p class="t2-sub" role="status">Reading the photo…</p>'; faces(el); }; } ctx.rewire(); return; }
      const list = K.suits(f, s.stats.hex); box.innerHTML = `<p class="t2-sub">From the colours in your photo: skin, brows${f.eye ? ' and eyes' : ''}.${f.light === 'plain light' ? '' : ` There’s a ${f.light.replace(' light', '')} light on it, so we allowed for that.`} A suggestion, not a verdict. Daylight in the salon settles it.</p><div class="st-grid">${list.map(card).join('')}</div>`; watch(box); draw(); ctx.relayout();
    }

    /* ---------- odd ones, one night ---------- */
    const BR = ['Barely', 'A little', 'Fairly', 'Very', 'All in'];
    const ok = l => !st.photo || K.fits(l, ctx.segNow());   // front looks wait for a face; a few looks are not offered on hair they don’t suit in a picture
    function odd(){ const b = st.dial || 3, o = $('#stDial', root()); $('.st-dial output', root()).textContent = BR[b - 1]; o.style.setProperty('--pct', (b - 1) / 4 * 100 + '%'); const l = K.UNUSUAL.filter(ok).sort((p, q) => Math.abs(p.b - b) - Math.abs(q.b - b)).slice(0, 8).map(x => Object.assign(K.dial(x, b), { id: 'odd-' + x.id + b, menu: x.menu && b < 5 ? true : undefined })); grid('odd', l); }
    function surprise(){ st.sn = (st.sn || 0) + 1; const l = K.surprise(st.answers, st.dial || 3, st.sn, st.photo ? ctx.segNow() : null); set(l, { how: 'surprise', services: true }); show(); }
    function night(){
      const el = root(), s = K.season(), occ = st.occ || s[0].id, now = s[0]; $('[data-next]', el).textContent = `${now.name} is ${now.days === 0 ? 'today' : now.days === 1 ? 'tomorrow' : 'in ' + now.days + ' days'}, so that’s first. ${'The ones marked “washes out” are spray, wax or chalk.'}`;
      $('.st-occ', el).innerHTML = s.map(x => `<button type="button" data-occ="${x.id}" aria-pressed="${x.id === occ}">${x.name}</button>`).join(''); const mine = K.NIGHT.filter(l => l.occ === occ && ok(l)), more = s.filter(x => x.id !== occ).flatMap(x => K.NIGHT.filter(l => l.occ === x.id && ok(l))).slice(0, Math.max(0, 4 - mine.length)); grid('night', mine.concat(more).map(l => Object.assign(K.clone(l), { id: 'night-' + l.id })));
      if (st.fit) fit();
    }
    function fit(){ grid('fit', K.outfit(st.fit, st.occ || K.season()[0].id).filter(ok).map(l => Object.assign(l, { id: l.id + st.fit.slice(1), ask: l.how === 'wash' }))); }

    /* ---------- keep and compare ---------- */
    function keep(){ const has = saved().find(x => same(x, st.look)); if (has){ st.saved = saved().filter(x => x !== has); st.cmp = (st.cmp || []).filter(x => x !== has.id); } else { const l = Object.assign(K.clone(st.look), { id: uid(), name: K.nameOf(st.look), at: new Date().toISOString() }); st.saved = saved().concat(l).slice(-12); st.cmp = (st.cmp || []).concat(l.id).slice(-4); } compare(); draw(); note('keep'); ctx.save(); }
    function compare(){
      const box = $('.st-cmp', root()); if (!box) return; const all = saved(), c = (st.cmp || []).map(find).filter(Boolean);
      if (!all.length){ box.innerHTML = '<p class="t2-sub">Press “Keep this one” on any look and it lands here. You can put four beside each other.</p>'; ctx.relayout(); return; }
      box.innerHTML = `<div class="st-side" style="--n:${Math.max(2, c.length)}">${c.map(l => `<figure><canvas data-of="${l.id}"></canvas><figcaption><b>${esc(l.name)}</b><button type="button" class="t2-link" data-look="${l.id}">Use it</button><button type="button" class="t2-link" data-cmpx="${l.id}">Take out</button></figcaption></figure>`).join('')}</div>
        <ul class="st-kept">${all.map(l => `<li><i style="--a:${l.layers[0].hex};--b:${K.main(l).hex2 || K.main(l).hex}"></i><span>${esc(l.name)}</span><button type="button" class="t2-link" data-cmpin="${l.id}">${(st.cmp || []).includes(l.id) ? 'In the row' : 'Put in the row'}</button><button type="button" class="t2-link" data-drop="${l.id}" aria-label="Remove ${esc(l.name)}">Remove</button></li>`).join('')}</ul>
        ${c.length > 1 ? '<div class="t2-nav"><button type="button" class="btn btn-line" data-st="sheet">Save all as one picture</button></div>' : ''}`;
      $$('.st-side canvas', box).forEach(cv => { queue.push(() => { const l = find(cv.dataset.of); if (l && cv.isConnected) thumb(cv, l, 420); }); }); pump(); ctx.relayout();
    }
    function saveSheet(){
      const c = (st.cmp || []).map(find).filter(Boolean), W = 420, H = 525, o = document.createElement('canvas'); o.width = c.length * (W + 16) + 16; o.height = H + 116; const x = o.getContext('2d'); x.fillStyle = '#F1EEE6'; x.fillRect(0, 0, o.width, o.height);
      c.forEach((l, i) => { const t = document.createElement('canvas'); thumb(t, l, W); x.drawImage(t, 16 + i * (W + 16), 16); x.fillStyle = '#16201A'; x.font = 'italic 34px "Instrument Serif", Georgia, serif'; x.fillText(l.name, 16 + i * (W + 16), H + 54, W); }); x.font = '500 17px "Inter Tight", sans-serif'; x.fillStyle = '#4B564E'; x.fillText('Salon Botanica, Swords. Preview only.', 16, H + 94);
      return new Promise(r => o.toBlob(b => { ctx.download(b, 'botanica-my-looks.jpg'); r(); }, 'image/jpeg', .9));
    }

    /* ---------- what the salon sees ---------- */
    const brief = l => ({ id: l.id || uid(), name: K.nameOf(l), layers: l.layers, root: l.root || 0, how: l.how || '', family: K.family(l), ask: ask(l) });
    function wants(){ const t = new Set(), F = { copper: 'copper', blonde: 'blonde', red: 'red', brunette: 'brunette', pink: 'pink' }, use = l => { const c = K.COLOURS[K.near(K.main(l).hex)]; if (l.how === 'wash') t.add('party'); else if (ask(l) && !c.v) t.add('vivid'); else if (c.v === 'pastel') t.add('pastel'); else if (c.v === 'vivid') t.add('vivid'); else if (F[c.f]) t.add(F[c.f]); }; saved().forEach(use); (st.asked || []).forEach(use); if ((st.said || []).length) use(st.look); return [...t]; }
    function note(){ if (!st.record) return; ctx.saveRecord({ looks: saved().map(brief), current: brief(st.look), said: st.said || [], wants: wants(), flags: Object.keys(st.flags || {}).filter(k => st.flags[k]), asks: (st.asked || []).map(brief) }); }

    /* ---------- booking or asking ---------- */
    function book(){ const box = $('.t2-bk', root()); if (!box) return; if (ask()) askForm(box); else ctx.bookPanel(box); ctx.stylist(); }
    function askForm(box){
      const l = st.look, n = need(), c = st.contact || {}, S = `Hi, I tried “${K.nameOf(l)}” on the site and I’d like to know what it would take on my hair.${(st.said || []).length ? ` I asked for: ${st.said.slice(-2).join('; ')}.` : ''}`;
      box.innerHTML = `<h3>Ask the salon about this</h3><p class="t2-sub">This one isn’t on the price list, so we won’t make up a price. Write to us and we’ll tell you what it would take, or if we’d say no.</p>
        <div class="st-askrow"><canvas class="st-askpic"></canvas><div><p class="st-need">${esc(n.text)}</p><label class="t2-check"><input type="checkbox" id="stPic"> <span>Send this picture too. It helps, but it’s up to you. It’s the only time your photo leaves this device, and only the salon sees it.</span></label></div></div>
        <form id="stAsk" novalidate><div class="t2-field" style="max-width:none"><label for="stMsg">Your message</label><textarea id="stMsg" rows="4" maxlength="600">${esc(S)}</textarea></div><div class="t2-field"><label for="stHow">Reply to</label><input id="stHow" value="${esc(c.email || c.phone || '')}" autocomplete="email"></div><p class="t2-err" role="alert"></p><button type="submit" class="btn btn-brass">Send it to the salon</button><p class="t2-fine">Demo: it goes to the owner’s dashboard in this browser. Nothing is really sent.</p></form>`;
      const cv = $('.st-askpic', box); queue.push(() => thumb(cv, l, 300, over())); pump();
      $('#stAsk', box).addEventListener('submit', async e => {
        e.preventDefault(); const v = $('#stHow', box).value.trim(), msg = $('#stMsg', box).value.trim(), er = $('.t2-err', box); if (msg.length < 3){ er.textContent = 'Add a line so we know what you’re after.'; $('#stMsg', box).focus(); return; }
        const chk = await ctx.checkContact(v); if (!chk.ok){ er.textContent = chk.reason; $('#stHow', box).focus(); return; }
        const big = document.createElement('canvas'); thumb(big, l, 420, over()); const r = { id: 'rq_' + Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), clientId: st.member && st.member.clientId || '', name: st.member && st.contact && st.contact.google ? st.member.name : '', email: chk.email || '', phone: chk.phone || '', look: brief(l), over: over(), needs: n.text, flags: Object.keys(st.flags || {}).filter(k => st.flags[k]), text: msg, staffId: st.match && st.match.staffId || '', picture: $('#stPic', box).checked ? big.toDataURL('image/jpeg', .8) : '', status: 'new' };
        let list = []; try { list = JSON.parse(localStorage.getItem(REQ)) || []; } catch (x) {} list.push(r); const put = () => { try { localStorage.setItem(REQ, JSON.stringify(list)); return true; } catch (x) { return false; } }; while (!put() && list.length > 1) list.shift();
        st.asked = (st.asked || []).concat(K.clone(l)).slice(-8); note(); ctx.save(); try { dispatchEvent(new CustomEvent('botanica:tryon-request', { detail: { id: r.id } })); } catch (x) {}
        box.innerHTML = `<div class="t2-done" tabindex="-1"><p class="t2-dt">Sent. We’ll come back to you.</p><p>The salon has your ${r.picture ? 'picture and ' : ''}message about “${esc(K.nameOf(l))}”.${r.picture ? '' : ' Your photo stayed on this device.'} The answer comes to ${esc(v)}.</p><button type="button" class="btn btn-line" data-st="odd">Keep playing</button></div>`; $('button', box).addEventListener('click', () => ctx.glideTo($('.t2-grid', root()), 84)); $('.t2-done', box).focus({ preventScroll: true }); ctx.relayout();
      });
      ctx.relayout();
    }
    return { html, wire, set, draw, begin, ask, need, over, book, name: () => K.nameOf(st.look), family: () => K.family(st.look), brief, render: s => K.render(s, st.look, over()), readNow: () => fx };
  };
})();
