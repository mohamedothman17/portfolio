/* Case studies, and "behind the edit": raw footage that unlocks at unpredictable moments
   while a visitor watches the work (a variable ratio schedule). Copy lives in content.js
   (CONTENT.cases, CONTENT.bts, CONTENT.xt). Unlocked items stay unlocked in this browser. */
(() => {
const X = window.CONTENT || {};
const $ = (s, r = document) => r.querySelector(s);
const lang = () => document.documentElement.lang === 'ar' ? 'ar' : 'en';
const T = k => ((X.xt || {})[lang()] || {})[k] || '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const track = (n, d) => { try { if (window.moTrack) window.moTrack(n, d); } catch (e) {} };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

/* ---------- case studies ---------- */
function renderCases() {
  const box = $('#caseList'); if (!box || !X.cases) return;
  box.innerHTML = X.cases[lang()].map(c => `<article class="case">
    <p class="case-tag">${esc(c.tag)}</p>
    <p class="case-big">${esc(c.big)}</p>
    <p class="case-big-l">${esc(c.bigL)}</p>
    <dl class="case-stats">${c.stats.map(s => `<div><dt>${esc(s[0])}</dt><dd>${esc(s[1])}</dd></div>`).join('')}</dl>
    <p class="case-did"><b>${esc(T('did'))}</b> ${esc(c.did)}</p>
    <a class="case-link" href="${esc(c.u)}" target="_blank" rel="noopener" data-c="${esc(c.id)}">${esc(T('see'))}</a>
  </article>`).join('');
}

/* ---------- behind the edit ---------- */
const B = X.bts || [];
const item = k => B.find(b => b.k === k);
let unlocked = [];
try { unlocked = JSON.parse(ls.get('mo_bts') || '[]').filter(k => item(k)); } catch (e) {}
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
let need = unlocked.length ? rand(3, 5) : rand(2, 3), count = 0, dwell = null;
const seenClips = new Set();

if (B.length) document.body.insertAdjacentHTML('beforeend', `
<div class="bts-toast" id="btsToast" role="status" hidden>
  <div><p class="bts-kicker" id="btsToastK"></p><p class="bts-toast-t" id="btsToastT"></p></div>
  <button class="btn btn-sm" type="button" id="btsToastGo"></button>
  <button class="bts-x" type="button" id="btsToastX">×</button>
</div>
<div class="bts" id="bts" role="dialog" aria-modal="true" aria-labelledby="btsH" hidden>
  <div class="bts-box">
    <button class="bts-x" type="button" id="btsX">×</button>
    <p class="bts-kicker" id="btsK"></p>
    <h3 id="btsH"></h3>
    <p class="bts-note" id="btsNote"></p>
    <div class="bts-pair">
      <figure><video id="btsRaw" muted loop playsinline preload="none"></video><figcaption id="btsRawCap"></figcaption></figure>
      <figure><video id="btsFinal" muted loop playsinline preload="none"></video><figcaption id="btsFinalCap"></figcaption></figure>
    </div>
    <div class="bts-tabs" id="btsTabs"></div>
    <p class="bts-progress" id="btsProg"></p>
  </div>
</div>`);

function progressText() {
  const n = unlocked.length, t = B.length;
  return (n ? T('barN').replace('{n}', n).replace('{t}', t) : T('bar0')) + ' ' + (n === t ? T('all') : T('more'));
}
function renderBar() {
  const bar = $('#btsBar'); if (!bar || !B.length) return;
  bar.hidden = false;
  bar.innerHTML = `<p>${esc(progressText())}</p><div class="bts-chips">${B.map(b => unlocked.includes(b.k)
    ? `<button type="button" class="bts-chip" data-k="${b.k}">${esc(b[lang()][0])}</button>`
    : `<span class="bts-chip is-locked" aria-label="${esc(T('locked'))}">${esc(T('locked'))}</span>`).join('')}</div>`;
  bar.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => openBts(b.dataset.k));
}
let toastTimer = null;
function toast(b) {
  const el = $('#btsToast'); if (!el) return;
  $('#btsToastK').textContent = T('kicker') + ' · ' + T('unlocked');
  $('#btsToastT').textContent = b[lang()][0];
  $('#btsToastGo').textContent = T('watch'); $('#btsToastX').setAttribute('aria-label', T('close'));
  $('#btsToastGo').onclick = () => { hideToast(); openBts(b.k); };
  el.hidden = false; requestAnimationFrame(() => el.classList.add('on'));
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 10000);
}
function hideToast() { const el = $('#btsToast'); if (!el) return; el.classList.remove('on'); setTimeout(() => { el.hidden = true; }, 300); }

let cur = null, lastFocus = null;
function openBts(k) {
  const b = item(k); if (!b || !unlocked.includes(k)) return;
  cur = k; const box = $('#bts');
  $('#btsK').textContent = T('kicker'); $('#btsH').textContent = b[lang()][0]; $('#btsNote').textContent = b[lang()][1];
  $('#btsRawCap').textContent = T('raw'); $('#btsFinalCap').textContent = T('final'); $('#btsX').setAttribute('aria-label', T('close'));
  const raw = $('#btsRaw'), fin = $('#btsFinal');
  raw.poster = `media/bts-${k}.jpg`; raw.src = `media/bts-${k}.mp4`;
  fin.poster = `media/${k}.jpg`; fin.src = `media/${k}.mp4`;
  [raw, fin].forEach(v => { v.preload = 'auto'; v.play().catch(() => {}); });
  $('#btsTabs').innerHTML = B.map(x => unlocked.includes(x.k)
    ? `<button type="button" data-k="${x.k}" aria-pressed="${x.k === k}">${esc(x[lang()][0])}</button>`
    : `<span class="is-locked">${esc(T('locked'))}</span>`).join('');
  $('#btsTabs').querySelectorAll('button').forEach(t => t.onclick = () => openBts(t.dataset.k));
  $('#btsProg').textContent = progressText();
  if (box.hidden) { lastFocus = document.activeElement; box.hidden = false; requestAnimationFrame(() => box.classList.add('on')); $('#btsX').focus(); }
  track('bts_watch', { k });
}
function closeBts() {
  const box = $('#bts'); if (!box || box.hidden) return;
  box.classList.remove('on'); box.hidden = true; ['#btsRaw', '#btsFinal'].forEach(s => $(s).pause());
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function unlockNext(current) {
  const locked = B.filter(b => !unlocked.includes(b.k)); if (!locked.length) return;
  const pick = locked.find(b => b.k === current) || locked[Math.floor(Math.random() * locked.length)];
  unlocked.push(pick.k); ls.set('mo_bts', JSON.stringify(unlocked));
  track('bts_unlock', { k: pick.k }); toast(pick); renderBar();
}
if (B.length) {
  /* a clip counts once the visitor stays on it for a moment; the unlock comes after a random number of clips */
  document.addEventListener('mo:clip', e => {
    clearTimeout(dwell); const k = e.detail && e.detail.k; if (!k) return;
    dwell = setTimeout(() => {
      if (seenClips.has(k)) return; seenClips.add(k);
      if (++count >= need) { count = 0; need = rand(3, 5); unlockNext(k); }
    }, 1200);
  });
  document.addEventListener('mo:watch', e => { const k = e.detail && e.detail.k; if (++count >= need) { count = 0; need = rand(3, 5); unlockNext(k); } });
  $('#btsX').onclick = closeBts; $('#btsToastX').onclick = hideToast;
  $('#bts').addEventListener('click', e => { if (e.target.id === 'bts') closeBts(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeBts(); });
}

/* ---------- tagline reveal: each word turns on as it crosses 70% of the screen ---------- */
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function splitTagline() {
  const el = $('#tagline'); if (!el || el.dataset.split === el.textContent) return;
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map(w => `<span class="w">${esc(w)}</span>`).join(' ');
  el.dataset.split = el.textContent; lightWords();
}
let ticking = false;
function lightWords() {
  ticking = false; const el = $('#tagline'); if (!el) return;
  const line = innerHeight * .7;
  el.querySelectorAll('.w').forEach(w => w.classList.toggle('on', reduced || w.getBoundingClientRect().top < line));
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(lightWords); } }, { passive: true });

function renderAll() { renderCases(); renderBar(); splitTagline(); if (cur && !$('#bts').hidden) openBts(cur); }
new MutationObserver(renderAll).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
renderAll();
window.MO_BTS_UNLOCK = () => unlockNext(null);   // for testing from the console
})();
