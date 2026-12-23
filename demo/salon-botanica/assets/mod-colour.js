/* Salon Botanica: "Your colour idea" (v6, demo).
   Clients add up to 3 inspiration photos and/or describe the colour they want. Stored with the booking in the browser
   (localStorage "botanica.colourref.v1": photos are downscaled data URLs, longest side 800 px). Shown to the stylist in the
   dashboard booking detail (this file watches the dashboard's booking dialog), in the client profile (mod-crm.js reads the same key)
   and used by the colour try-on page. Nothing leaves the browser in demo mode.
   Public: window.BotanicaColour = { blockHTML(), wire(root), notesSuffix(), attach(booking, who), reset(), draft, avgColour(url),
     nearestShade(hex, shades), shadeFromText(text, shades), brief(o), refsForClient(id), refForBooking(o), panelHTML(ref) } */
(function(){
  'use strict';
  const KEY = 'botanica.colourref.v1', DKEY = 'sb-colour-draft', MAX = 3, SIDE = 800;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const CHIPS = [['warmer', 'Warmer'], ['cooler', 'Cooler'], ['lighter', 'Lighter'], ['darker', 'Darker'], ['low-maintenance', 'Low maintenance'], ['grey-blending', 'Grey blending']];
  const CHIP_NAME = Object.fromEntries(CHIPS);
  const CHIP_LINE = {
    'warmer': 'Lean warm: golden or honey tones, avoid ash toners.',
    'cooler': 'Lean cool: ash or beige toner, neutralise any brass.',
    'lighter': 'Going lighter: plan it in stages and check hair condition first (bond protection).',
    'darker': 'Going darker: a depositing gloss or tint; watch for warm rebound.',
    'low-maintenance': 'Low maintenance: soft root and a hand-painted blend; a gloss between visits.',
    'grey-blending': 'Grey blending: blend rather than full cover, for example a soft shadow root or fine highlights.'
  };

  /* ---------- storage ---------- */
  const readAll = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  function writeAll(list){
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  const empty = () => ({ photos: [], desc: '', chips: [], brief: '' });
  let draft = empty();
  try { const d = JSON.parse(sessionStorage.getItem(DKEY)); if (d && Array.isArray(d.photos)) draft = Object.assign(empty(), d); } catch (e) {}
  function saveDraft(){ try { sessionStorage.setItem(DKEY, JSON.stringify(draft)); } catch (e) { /* too big: keep in memory only */ } }

  /* ---------- images ---------- */
  function downscale(file, side, q){
    side = side || SIDE;
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('Please choose an image file.'));
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('Could not read that file.'));
      fr.onload = () => { const img = new Image(); img.onload = () => {
        const k = Math.min(1, side / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', q || 0.72));
      }; img.onerror = () => rej(new Error('That image could not be opened.')); img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgb = h => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  // average colour of the photo: ignores near-white / near-black and very grey pixels (backgrounds), falls back to the plain average
  function avgColour(url){
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const n = 48, c = document.createElement('canvas'); c.width = c.height = n;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, n, n);
        const d = x.getImageData(0, 0, n, n).data;
        let R = 0, G = 0, B = 0, W = 0, r0 = 0, g0 = 0, b0 = 0;
        for (let i = 0; i < d.length; i += 4){
          const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx ? (mx - mn) / mx : 0;
          r0 += r; g0 += g; b0 += b;
          if (l < 0.1 || l > 0.92 || s < 0.12) continue;
          R += r; G += g; B += b; W++;
        }
        const t = d.length / 4;
        res(W > t * 0.05 ? { hex: toHex(R / W, G / W, B / W) } : { hex: toHex(r0 / t, g0 / t, b0 / t) });
      };
      img.onerror = () => res({ hex: '#8A6A4A' });
      img.src = url;
    });
  }
  function nearestShade(hex, shades){
    const a = rgb(hex); let best = shades[0], bd = 1e9;
    shades.forEach(s => { const b = rgb(s.hex), d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < bd){ bd = d; best = s; } });
    return best;
  }
  const WORDS = [['honey', /honey|golden|gold|caramel|butter/], ['champagne', /champagne|platinum|icy|ice|bleach|very light|cool blonde/], ['copper', /copper|ginger|orange|strawberry/],
    ['auburn', /auburn|red|burgundy|cherry|wine/], ['rose', /rose|pink|peach|blush/], ['chestnut', /chestnut|brunette|brown|chocolate brown/], ['mocha', /mocha|espresso|dark|chocolate|black/], ['ash', /ash|grey|gray|silver|mushroom|beige|cool/]];
  function shadeFromText(text, shades){
    const t = String(text || '').toLowerCase();
    for (const [id, re] of WORDS){ if (re.test(t)){ const s = shades.find(x => x.id === id); if (s) return s; } }
    return null;
  }

  /* ---------- consult brief (demo template; BotanicaAI 'consult' text is appended when live) ---------- */
  function brief(o){
    o = o || {};
    const lines = ['Colour brief from the client (check it in the consultation)'];
    const n = (o.photos || []).length;
    if (n) lines.push(`Reference: ${n} photo${n > 1 ? 's' : ''}${o.tone ? '; the average tone reads as ' + o.tone + (o.hex ? ' (' + o.hex + ')' : '') : ''}.`);
    if (o.desc) lines.push('In their words: "' + String(o.desc).trim().replace(/\s+/g, ' ').slice(0, 280) + '"');
    const ch = (o.chips || []).filter(c => CHIP_LINE[c]);
    if (ch.length){ lines.push('Direction: ' + ch.map(c => CHIP_NAME[c] ? CHIP_NAME[c].toLowerCase() : c).join(', ') + '.'); ch.forEach(c => lines.push('- ' + CHIP_LINE[c])); }
    if (!n && !o.desc && !ch.length) lines.push('Nothing added yet.');
    lines.push('Ask in the consult: current colour and last lightening, box colour at home, patch test date, how often they want to visit.');
    lines.push('Preview only: photos and screens show colour differently, so the stylist confirms the shade in the chair.');
    if (o.ai) lines.push('AI notes: ' + o.ai);
    return lines.join('\n');
  }

  /* ---------- the booking block ---------- */
  function blockHTML(opts){
    opts = opts || {};
    return `<section class="cr-block field full" data-colour-idea aria-labelledby="crT">
      <div class="cr-head"><h3 id="crT">Your colour idea <span class="hint">(optional)</span></h3>
        <p class="note">Add up to ${MAX} photos of a colour you like (hair only, a face is not needed) and/or tell us in words. Your stylist reads it before you arrive.</p></div>
      <div class="cr-slots" data-cr-slots></div>
      <input hidden type="file" accept="image/*" multiple data-cr-file aria-label="Add inspiration photos">
      <label for="crDesc">In your words</label>
      <textarea id="crDesc" rows="3" data-cr-desc placeholder="For example: soft honey tones around my face, not too orange."></textarea>
      <div class="cr-chips" role="group" aria-label="Quick tags">${CHIPS.map(([k, l]) => `<button type="button" class="cr-chip" data-cr-chip="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
      <div class="cr-ai"><button type="button" class="btn btn-line" data-cr-consult>Help me describe it</button><span class="note" data-cr-msg aria-live="polite">Optional. Writes a short note for your stylist.</span></div>
      <div class="cr-brief" data-cr-brief hidden><b>Note for your stylist <span class="hint">(you can edit it)</span></b><textarea rows="6" data-cr-brieftext aria-label="Note for your stylist"></textarea></div>
      <p class="note">Demo: photos stay in this browser and show only to the salon.</p></section>`;
  }
  function paint(root){
    const slots = $('[data-cr-slots]', root);
    let h = draft.photos.map((p, i) => `<div class="cr-slot has"><img src="${p.url}" alt="Inspiration photo ${i + 1}"><button type="button" class="cr-x" data-cr-rm="${i}" aria-label="Remove photo ${i + 1}">&times;</button></div>`).join('');
    if (draft.photos.length < MAX) h += `<button type="button" class="cr-slot add" data-cr-add><b>+</b><span>Add photo<br>(${draft.photos.length} of ${MAX})</span></button>`;
    slots.innerHTML = h;
    $('[data-cr-desc]', root).value = draft.desc || '';
    root.querySelectorAll('[data-cr-chip]').forEach(b => b.setAttribute('aria-pressed', draft.chips.includes(b.dataset.crChip)));
    const bt = $('[data-cr-brieftext]', root), bx = $('[data-cr-brief]', root);
    bx.hidden = !draft.brief; if (draft.brief) bt.value = draft.brief;
  }
  async function toneOf(){
    if (!draft.photos.length) return {};
    const cols = [];
    for (const p of draft.photos){ if (!p.hex) p.hex = (await avgColour(p.url)).hex; cols.push(rgb(p.hex)); }
    const m = [0, 1, 2].map(i => cols.reduce((a, c) => a + c[i], 0) / cols.length);
    const hex = toHex(m[0], m[1], m[2]);
    const shade = nearestShade(hex, SHADES);
    return { hex, tone: shade.name };
  }
  const SHADES = [{ id: 'honey', name: 'Honey blonde', hex: '#C99A5B' }, { id: 'champagne', name: 'Champagne', hex: '#E0C9A2' }, { id: 'copper', name: 'Copper', hex: '#B5542A' }, { id: 'auburn', name: 'Auburn', hex: '#7E2F22' },
    { id: 'rose', name: 'Rose gold', hex: '#C98A7E' }, { id: 'chestnut', name: 'Chestnut', hex: '#6B4329' }, { id: 'mocha', name: 'Mocha', hex: '#4A3428' }, { id: 'ash', name: 'Ash brown', hex: '#6E6458' }];
  function wire(root){
    if (!root || root.dataset.crWired) return; root.dataset.crWired = '1';
    paint(root);
    const msg = $('[data-cr-msg]', root), file = $('[data-cr-file]', root);
    const say = t => { msg.textContent = t; };
    root.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-cr-add')) file.click();
      else if (b.dataset.crRm != null){ draft.photos.splice(+b.dataset.crRm, 1); draft.brief = ''; saveDraft(); paint(root); }
      else if (b.dataset.crChip){ const k = b.dataset.crChip; draft.chips = draft.chips.includes(k) ? draft.chips.filter(x => x !== k) : draft.chips.concat(k); saveDraft(); b.setAttribute('aria-pressed', draft.chips.includes(k)); }
      else if (b.hasAttribute('data-cr-consult')){
        b.disabled = true; say('Writing a short note…');
        try {
          const t = await toneOf();
          let ai = '';
          const AI = window.BotanicaAI;
          if (AI && AI.settings().mode === 'live'){
            try { const c = AI.canUse('consult', null); if (c.ok){ const r = await AI.run('consult', { goal: [draft.desc, draft.chips.map(k => CHIP_NAME[k]).join(', '), t.tone ? 'reference tone ' + t.tone : ''].filter(Boolean).join('. ') }, {}); ai = r.text || ''; } } catch (er) { /* limits or proxy: keep the template */ }
          }
          draft.brief = brief({ photos: draft.photos, desc: draft.desc, chips: draft.chips, tone: t.tone, hex: t.hex, ai });
          saveDraft(); paint(root); say('Done. Edit it if you like.');
        } catch (er) { say('Could not write the note. You can still send your photos and words.'); }
        b.disabled = false;
      }
    });
    file.addEventListener('change', async () => {
      const files = [...file.files].slice(0, MAX - draft.photos.length); file.value = '';
      for (const f of files){
        try { const url = await downscale(f, SIDE, 0.72); draft.photos.push({ url, hex: (await avgColour(url)).hex }); }
        catch (er) { say(er.message); }
      }
      draft.brief = draft.brief && ''; saveDraft(); paint(root);
      if (files.length) say(draft.photos.length + ' photo' + (draft.photos.length > 1 ? 's' : '') + ' added.');
    });
    $('[data-cr-desc]', root).addEventListener('input', e => { draft.desc = e.target.value; saveDraft(); });
    $('[data-cr-brieftext]', root).addEventListener('input', e => { draft.brief = e.target.value; saveDraft(); });
  }
  const has = () => !!(draft.photos.length || (draft.desc || '').trim() || draft.chips.length);
  function notesSuffix(){
    if (!has()) return '';
    const bits = [];
    if ((draft.desc || '').trim()) bits.push('"' + draft.desc.trim().replace(/\s+/g, ' ').slice(0, 200) + '"');
    if (draft.chips.length) bits.push('wants: ' + draft.chips.map(k => (CHIP_NAME[k] || k).toLowerCase()).join(', '));
    if (draft.photos.length) bits.push(draft.photos.length + ' inspiration photo' + (draft.photos.length > 1 ? 's' : '') + ' (see Colour idea)');
    return '\n\nColour idea: ' + bits.join('; ');
  }
  async function attach(b, who){
    if (!has() || !b) return null;
    const t = await toneOf();
    const rec = { id: 'cr_' + Math.random().toString(36).slice(2, 9), bookingId: b.id, clientId: b.clientId || '', name: (who && who.name) || '', date: b.date, start: b.start, serviceId: b.serviceId, staffId: b.staffId,
      created: new Date().toISOString().slice(0, 10), desc: (draft.desc || '').trim(), chips: draft.chips.slice(), photos: draft.photos.map(p => ({ url: p.url, hex: p.hex })), tone: t.tone || '', hex: t.hex || '',
      brief: draft.brief || brief({ photos: draft.photos, desc: draft.desc, chips: draft.chips, tone: t.tone, hex: t.hex }) };
    const all = readAll(); all.push(rec);
    if (!writeAll(all)){ // storage full: shrink photos hard and retry, then drop the oldest records
      rec.photos = rec.photos.map(p => ({ url: p.url, hex: p.hex }));
      while (all.length > 1 && !writeAll(all)) all.shift();
    }
    return rec;
  }
  function reset(){ draft = empty(); try { sessionStorage.removeItem(DKEY); } catch (e) {} }

  /* ---------- reading side ---------- */
  const refsForClient = id => readAll().filter(r => r.clientId === id).sort((a, b) => a.created < b.created ? 1 : -1);
  function refForBooking(o){
    const all = readAll();
    if (o.bookingId){ const r = all.find(x => x.bookingId === o.bookingId); if (r) return r; }
    const nm = String(o.name || '').trim().toLowerCase();
    return all.filter(r => r.date === o.date && r.start === o.start && (!nm || r.name.toLowerCase() === nm)).pop() || null;
  }
  function panelHTML(r){
    return `<section class="cr-panel" data-cr-panel aria-label="Colour idea from the client"><h3>Colour idea from the client</h3>
      ${r.photos.length ? `<div class="cr-ref">${r.photos.map((p, i) => `<a href="${p.url}" target="_blank" rel="noopener"><img src="${p.url}" alt="Inspiration photo ${i + 1}"></a>`).join('')}</div>` : ''}
      ${r.desc ? `<p class="cr-q">&ldquo;${esc(r.desc)}&rdquo;</p>` : ''}
      ${r.chips.length ? `<p class="cr-tags">${r.chips.map(k => `<span>${esc(CHIP_NAME[k] || k)}</span>`).join('')}</p>` : ''}
      ${r.tone ? `<p class="note">Average tone of the photos: ${esc(r.tone)} <span class="cr-dot" style="background:${esc(r.hex)}"></span></p>` : ''}
      <details open><summary>Consult brief (demo template, check before use)</summary><pre>${esc(r.brief)}</pre></details></section>`;
  }
  // Dashboard booking dialog: add the panel when the open booking has a colour idea. Needs only this script on dashboard.html.
  function watchDashboard(){
    const modal = document.getElementById('modal'); if (!modal || !(document.body.dataset.page === 'dashboard')) return;
    const inject = () => {
      const f = $('#bkForm', modal); if (!f || $('[data-cr-panel]', f)) return;
      const nm = ($('#mClient', f) || {}).value, date = ($('#mDate', f) || {}).value, start = ($('#mTime', f) || {}).value;
      const r = refForBooking({ name: nm, date, start }); if (!r) return;
      const holder = document.createElement('div'); holder.innerHTML = panelHTML(r);
      const acts = $('.acts', f); acts ? acts.parentNode.insertBefore(holder.firstChild, acts) : f.appendChild(holder.firstChild);
    };
    new MutationObserver(inject).observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  }

  window.BotanicaColour = { blockHTML, wire, notesSuffix, attach, reset, get draft(){ return draft; }, saveDraft, has, downscale, avgColour, nearestShade, shadeFromText, brief, refsForClient, refForBooking, panelHTML, CHIPS, KEY, SHADES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchDashboard); else watchDashboard();
})();
