/* Salon Botanica: "See the cut" in the try-on (v24 demo). Loaded by assets/tryon2.js. Settings page: tryon-settings.html.
   Two modes. No picture maker address: two ready pictures of a made-up woman, labelled as examples. With an address: her own photo,
   cut down to head and shoulders on her phone, goes to the salon's Cloudflare Worker (cloudflare/hair-worker.js) after she ticks both boxes.
   A result is never faked on her photo: if the worker doesn't answer, she is told so.
   Settings: localStorage "botanica.haircut.v1"; window.BOTANICA_HAIR = { url: 'https://...' } before this file sets them for every visitor. */
(function(){
  'use strict';
  if (window.BotanicaHairCut) return;
  const KEY = 'botanica.haircut.v1', DIR = 'assets/media/tryon/cut/';
  // id: [name, one line, service to book, ready example]
  const STYLES = {
    bob: ['Bob', 'Ends at the chin. Your neck is on show.', 'cut-restyle'],
    lob: ['Long bob', 'Ends at the collarbone, so it still ties back.', 'cut-restyle', 'lob'],
    fringe: ['Full fringe', 'Straight across, just above the eyes. Needs a trim every few weeks.', 'cut-restyle', 'fringe'],
    curtain: ['Curtain fringe', 'Parted in the middle and swept to the sides.', 'cut-restyle'],
    layers: ['Long layers', 'Keeps the length and takes some weight out.', 'cut-wcb'],
    waves: ['Soft waves', 'Styled, not cut. It’s gone when you wash it.', 'sty-ghd'],
    sleek: ['Sleek and straight', 'Styled, not cut. Same length, very smooth.', 'sty-bd-long'],
    bun: ['Low bun', 'For a wedding, or a day you want it off your neck.', 'sty-upstyle']
  };
  const DEF = { on: true, url: '', cap: 40, best: false, show: Object.keys(STYLES) };
  const cleanURL = u => { u = String(u || '').trim().replace(/\/+$/, ''); return /^https:\/\/[^\s/]+\.[^\s/]+/.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(u) ? u : ''; };
  function settings(){ let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {} const s = Object.assign({}, DEF, o, window.BOTANICA_HAIR || {}); s.url = cleanURL(s.url); s.show = (Array.isArray(s.show) ? s.show : DEF.show).filter(k => STYLES[k]); return s; }
  function save(p){ let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {} localStorage.setItem(KEY, JSON.stringify(Object.assign(o, p))); return settings(); }
  async function usage(url, ms){ const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 12000); try { const r = await fetch(url + '/usage', { signal: c.signal, credentials: 'omit' }); if (!r.ok) throw new Error('status ' + r.status); return await r.json(); } finally { clearTimeout(t); } }
  const list = s => s.show.filter(k => s.url || STYLES[k][3]);
  const active = () => { const s = settings(); return s.on && list(s).length > 0; };

  function make(ctx){
    const { st, esc } = ctx, $ = (q, r) => (r || document).querySelector(q), $$ = (q, r) => [...(r || document).querySelectorAll(q)];
    let pick = '', done = {}, forPhoto = null, job = null, seg = null, root = null, left = null;
    const live = () => !!settings().url;
    const FAIL = {
      used: r => `Today’s previews are used up. They start again at ${clock(r)}. You can still ask us about the cut.`,
      visitor: r => `That’s all we can make for one person today. You can have another go after ${clock(r)}.`,
      off: () => 'The salon has switched this off for now. Ask us about the cut and we’ll talk it through.',
      busy: () => 'The picture maker is busy. Give it a minute and try again.',
      type: () => 'That picture didn’t work. Try another photo, a plain JPEG or PNG.', size: () => 'That picture came out too big to send. Try another photo.', photo: () => 'There was no picture to send. Add your photo again.',
      offline: () => 'You’re offline, so nothing was sent. Try again when you’re back.',
      reach: () => 'We couldn’t reach the picture maker. Try again in a minute, or ask us about the cut.',
      failed: () => 'The picture didn’t come out this time. Try again, or pick another cut.'
    };
    const clock = iso => { const d = new Date(iso || NaN); return isNaN(d) ? 'midnight' : d.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' }).replace(/^00:00$/, 'midnight'); };

    function html(){
      const s = settings(); if (!s.on) return ''; const l = list(s); if (!l.length) return ''; if (!l.includes(pick)) pick = l[0];
      const can = s.url && st.photo;
      return `<section class="hc" id="st-cut" aria-labelledby="hcT"><h3 id="hcT">See the cut</h3>
        <p class="t2-sub hc-lead">${!s.url ? 'Once the salon switches it on, this works on your own photo. For now, here it is on a made-up woman.' : can ? 'Pick one and we’ll try it on your picture.' : 'This one needs a photo of you. <button type="button" class="t2-link" data-t2x="addphoto">Add your photo</button>'}</p>
        ${s.url && !can ? '' : `<div class="hc-grid"><div class="hc-pic"><div class="hc-stage" data-has="0"><canvas class="hc-a" hidden></canvas><img class="hc-a" alt="" hidden><img class="hc-b" alt="" hidden><span class="hc-tag" hidden></span><span class="hc-l l" hidden>Before</span><span class="hc-l r" hidden>After</span><i class="hc-bar" hidden></i><label class="sr" for="hcCmp">Compare before and after</label><input id="hcCmp" type="range" min="0" max="100" value="50" hidden><div class="hc-wait" hidden><p>Making the picture</p><small>It can take a little while. Your colours are still there if you’d rather look at those.</small><button type="button" class="btn btn-line" data-hc="stop">Stop</button></div></div><p class="t2-fine hc-cap"></p></div>
        <div class="hc-side"><fieldset class="hc-list"><legend class="sr">Haircut</legend>${l.map(k => `<label><input type="radio" name="hcut" value="${k}"${k === pick ? ' checked' : ''}><span><b>${esc(STYLES[k][0])}</b><small>${esc(STYLES[k][1])}</small></span></label>`).join('')}</fieldset>
        ${can ? `<div class="hc-ok"><label class="hc-tick"><input type="checkbox" id="hcKeep" checked><span>Keep the colour I picked</span></label>
          <label class="hc-tick"><input type="checkbox" id="hcYes" aria-describedby="hcErr"><span>Send this picture to make the cut. It leaves my phone and goes to Cloudflare, the outside service that makes it. It isn’t kept. What comes back is an idea, not a promise.</span></label>
          <label class="hc-tick"><input type="checkbox" id="hcAdult" aria-describedby="hcErr"><span>It’s a photo of me, and I’m 18 or over.</span></label></div>` : ''}
        <p class="t2-err hc-err" id="hcErr" role="alert"></p><p class="sr" role="status" data-hc-say></p>
        <div class="hc-acts">${can ? '<button type="button" class="btn btn-ink" data-hc="go">See the cut</button>' : ''}<a class="btn ${can ? 'btn-line' : 'btn-ink'}" data-hc="ask" href="book.html">Ask us about this cut</a><a class="t2-link" data-hc="keep" hidden>Save the picture</a></div></div></div>`}</section>`;
    }

    /* the part of her picture that shows the hair, and nothing more */
    function frame(){
      const b = seg.stats, W = seg.W, H = seg.H; let h = H, cx = W / 2, y = 0;
      if (b && seg.how !== 'approx' && b.bot > b.top){ h = Math.max((b.bot - b.top) * 1.32, (b.right - b.left) * 1.9); cx = (b.left + b.right) / 2; y = b.top - h * .1; }
      h = Math.min(h, H, W / .75); const w = h * .75; return [Math.min(Math.max(0, cx - w / 2), W - w), Math.min(Math.max(0, y), H - h), w, h];
    }
    function drawn(colour, w, h){
      const im = colour && st.look && window.BotanicaLooks ? window.BotanicaLooks.render(seg, st.look, st.over || 'lift') : seg.base, t = document.createElement('canvas'); t.width = seg.W; t.height = seg.H; t.getContext('2d').putImageData(im, 0, 0);
      const c = document.createElement('canvas'), f = frame(); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t, f[0], f[1], f[2], f[3], 0, 0, w, h); return c;
    }
    const keep = () => { const k = $('#hcKeep', root); return !!(k && k.checked); };
    const id = () => pick + (keep() ? '|' + JSON.stringify(st.look && st.look.layers) + st.over : '|own');

    function paint(){
      const can = live() && st.photo, ex = STYLES[pick][3], got = can ? done[id()] : ex && !live() ? { url: DIR + ex + '.webp' } : null, box = $('.hc-stage', root); if (!box) return;
      const cv = $('canvas.hc-a', box), a = $('img.hc-a', box), b = $('.hc-b', box), tag = $('.hc-tag', box);
      if (can){ const d = drawn(keep(), 768, 1024); cv.width = 768; cv.height = 1024; cv.getContext('2d').drawImage(d, 0, 0); cv.hidden = false; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Your picture before the cut'); }
      else { a.hidden = false; a.src = DIR + 'before.webp'; a.alt = 'Example: a made-up woman with long light brown hair'; }
      box.dataset.has = got ? '1' : '0'; b.hidden = !got; if (got){ b.src = got.url; b.alt = can ? `An idea of a ${STYLES[pick][0].toLowerCase()} on your picture` : `Example: the same made-up woman with a ${STYLES[pick][0].toLowerCase()}`; } else b.removeAttribute('src');
      $$('.hc-l,.hc-bar,#hcCmp', box).forEach(n => { n.hidden = !got; }); tag.hidden = can && !got; tag.textContent = can ? 'Made by AI. An idea, not a promise' : 'Example picture';
      $('.hc-cap', root).textContent = !can ? 'Neither picture is a client. A computer made both.' : got ? 'Your own hair may be thicker, finer or curlier than the picture shows. Your stylist will say what it can do.' : 'This is the part we send. Nothing goes until you press the button.';
      const go = $('[data-hc=go]', root), kp = $('[data-hc=keep]', root); if (go){ go.hidden = !!got; } kp.hidden = !(can && got); if (can && got){ kp.href = got.url; kp.download = 'ai-idea-' + pick + (got.type === 'image/png' ? '.png' : got.type === 'image/webp' ? '.webp' : '.jpg'); }
      const q = $('[data-hc=ask]', root); q.href = 'book.html?service=' + STYLES[pick][2] + '#book'; q.classList.toggle('btn-ink', !can || !!got); q.classList.toggle('btn-line', !(!can || got));
    }
    const say = t => { $('#hcErr', root).textContent = t || ''; if (t) ctx.relayout(); };
    function busy(on){ $('.hc-wait', root).hidden = !on; $$('.hc-side input,[data-hc=go]', root).forEach(n => { n.disabled = on; }); $('[data-hc-say]', root).textContent = on ? 'Making the picture.' : ''; }

    const show = (n, top) => { const r = n.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight) ctx.glideTo(n, top); }; // only when it is off her screen

    async function go(){
      const s = settings(), y = $('#hcYes', root), a = $('#hcAdult', root); say('');
      if (!y.checked || !a.checked){ say(!y.checked ? 'Tick the box first, so we know you’re happy to send the picture.' : 'Tick the second box too. This is for adults, on their own photo.'); (!y.checked ? y : a).focus(); return; }
      if (navigator.onLine === false) return say(FAIL.offline());
      const me = job = new AbortController(), k = id(), style = pick, t = setTimeout(() => me.abort('late'), 100000); busy(true); show($('.hc-stage', root), 84); let why = '', at = '';
      try {
        const u = await usage(s.url).catch(() => null); if (me.signal.aborted) throw 0; // the salon's own limit, on top of the worker's
        if (u && (!u.left || u.used >= s.cap)){ why = u.on === false ? 'off' : 'used'; at = u.resets; throw 0; }
        const c = drawn(keep(), 382, 510), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); if (!blob){ why = 'photo'; throw 0; }
        const f = new FormData(); f.append('style', style); f.append('consent', 'yes'); f.append('adult', 'yes'); if (s.best) f.append('quality', 'best'); f.append('photo', blob, 'photo.jpg');
        const r = await fetch(s.url + '/cut', { method: 'POST', body: f, signal: me.signal, credentials: 'omit', referrerPolicy: 'origin' });
        if (!r.ok){ const j = await r.json().catch(() => ({})); why = FAIL[j.error] ? j.error : r.status >= 500 ? 'failed' : 'reach'; at = j.resets; throw 0; }
        const pic = await r.blob(); if (!/^image\/(jpeg|png|webp)$/.test(pic.type) || pic.size < 200){ why = 'failed'; throw 0; }
        const url = URL.createObjectURL(pic), im = new Image(); im.src = url; try { await im.decode(); } catch (e) { why = 'failed'; throw 0; }
        if (job === me) done[k] = { url, type: pic.type };
      } catch (e) { if (job === me && !(me.signal.aborted && me.signal.reason !== 'late')) say(FAIL[why || (me.signal.aborted ? 'busy' : navigator.onLine === false ? 'offline' : 'reach')](at)); }
      clearTimeout(t); if (job !== me) return; job = null; busy(false); paint(); if (!done[k]) show($('#hcErr', root), innerHeight * .4);
      if (done[k]){ $('[data-hc-say]', root).textContent = 'The picture is ready. Use the slider to compare.'; const cmp = $('#hcCmp', root); cmp.focus({ preventScroll: true }); }
      ctx.relayout();
    }
    const stop = () => { if (job){ job.abort('stop'); job = null; if (root && root.isConnected && $('.hc-wait', root)) busy(false); } };

    function wire(host, sg){
      root = $('#st-cut', host); if (!root) return; stop(); seg = sg;
      if (forPhoto !== st.photo){ Object.values(done).forEach(d => URL.revokeObjectURL(d.url)); done = {}; forPhoto = st.photo; }
      if (!$('.hc-stage', root)) return;
      const cmp = $('#hcCmp', root), box = $('.hc-stage', root), pos = () => box.style.setProperty('--p', cmp.value + '%'); cmp.oninput = pos; pos();
      root.addEventListener('change', e => { if (e.target.name === 'hcut'){ pick = e.target.value; say(''); paint(); } else if (e.target.id === 'hcKeep') paint(); });
      root.addEventListener('click', e => { const b = e.target.closest('[data-hc]'); if (!b) return; const k = b.dataset.hc; if (k === 'go') go(); else if (k === 'stop') stop(); else if (k === 'ask') ctx.ask(STYLES[pick][0]); });
      paint();
    }
    return { on: active, html, wire, stop, recolour: () => { if (root && root.isConnected && live() && st.photo && !job && $('.hc-stage', root) && keep()) paint(); } };
  }
  window.BotanicaHairCut = Object.assign(make, { KEY, STYLES, DEF, settings, save, usage, cleanURL, active });
})();
