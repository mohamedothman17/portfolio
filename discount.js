/* The gift card: one random extra for a hesitant visitor's first project.
   It is intermittent reinforcement without a discount: the visitor does not know
   which extra the card holds until it opens. The gift only stays when the visitor
   starts the brief (enters data) or sends it.
   Gifts, odds, valid days and triggers live in content.js (CONTENT.discount). */
(() => {
const X = window.CONTENT || {}, D = X.discount;
if (!D || !D.on) return;
const $ = s => document.querySelector(s);
const lang = () => document.documentElement.lang === 'ar' ? 'ar' : 'en';
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gifts = D.gifts || [];
const track = (n, x) => { try { if (window.moTrack) window.moTrack(n, x); } catch (e) {} };

/* what the card holds, in the current language (older saved prizes were discounts) */
function label(p) {
  if (!p) return '';
  if (p.g != null && gifts[p.g]) return gifts[p.g][lang() === 'ar' ? 1 : 0];
  if (p.pct != null) return lang() === 'ar' ? `خصم ${p.pct}%` : `${p.pct}% off`;
  return '';
}
const T = (k, p) => (D.t[lang()][k] || '').replace('{pct}', p ? label(p) : '').replace('{code}', p ? p.code : '');

let prize = null;
try { const p = JSON.parse(ls.get('mo_prize') || 'null'); if (p && p.locked && p.until > Date.now()) prize = p; } catch (e) {}
if (!prize) { try { prize = JSON.parse(ss.get('mo_prize') || 'null'); } catch (e) {} }
const publish = () => { window.MO_DISCOUNT = prize ? { pct: label(prize), code: prize.code } : null; document.dispatchEvent(new CustomEvent('mo:discount')); };
publish();

function pick() { const total = gifts.reduce((s, g) => s + g[2], 0); let r = Math.random() * total; for (let i = 0; i < gifts.length; i++) { if ((r -= gifts[i][2]) < 0) return i; } return 0; }
function makeCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 4; i++) c += a[Math.floor(Math.random() * a.length)]; return 'MO-' + c; }

/* ---------- markup ---------- */
document.body.insertAdjacentHTML('beforeend', `
<div class="gift" id="gift" role="dialog" aria-modal="true" aria-labelledby="giftH" hidden>
  <div class="gift-box">
    <button class="gift-x" type="button" id="giftX">×</button>
    <p class="gift-tag" id="giftTag"></p>
    <h3 id="giftH"></h3>
    <p class="gift-sub" id="giftSub"></p>
    <div class="gift-card" aria-hidden="true"><div class="gift-inner">
      <div class="gift-face gift-front"><span class="gift-seal">MO</span></div>
      <div class="gift-face gift-back"><p class="gift-win" id="giftWin"></p></div>
    </div></div>
    <p class="sr" id="giftLive" aria-live="polite"></p>
    <button class="btn" type="button" id="giftOpen"></button>
    <div class="gift-result" id="giftResult" hidden>
      <p class="gift-terms" id="giftTerms"></p>
      <div class="btn-row"><a class="btn" href="#brief" id="giftLock"></a><button class="btn btn-ghost" type="button" id="giftLater"></button></div>
    </div>
  </div>
</div>
<button class="gift-chip" id="giftChip" type="button" hidden></button>`);

const box = $('#gift'), chip = $('#giftChip');
let opening = false;
function texts() {
  $('#giftTag').textContent = T('tag'); $('#giftH').textContent = T('title'); $('#giftSub').textContent = T('sub');
  if (!opening) $('#giftOpen').textContent = T('spin');
  $('#giftX').setAttribute('aria-label', T('close'));
  $('#giftLock').textContent = T('lock'); $('#giftLater').textContent = T('later'); $('#giftTerms').textContent = T('terms');
  if (prize) $('#giftWin').textContent = label(prize);
  renderChip();
}
function renderChip() {
  if (!prize) { chip.hidden = true; return; }
  chip.hidden = false; chip.classList.toggle('is-locked', !!prize.locked);
  chip.textContent = prize.locked ? T('chipLocked', prize) : T('chipWait', prize);
}

/* ---------- opening the card: a short wait, then the turn ---------- */
function reveal() {
  if (opening) return; opening = true;
  const btn = $('#giftOpen'); btn.disabled = true; btn.textContent = T('spinning');
  prize = { g: pick(), code: makeCode(), locked: false, until: Date.now() + D.validDays * 864e5 };
  $('#giftWin').textContent = label(prize); track('gift_opened', { g: prize.g });
  setTimeout(() => box.classList.add('open'), reduced ? 0 : 450);
  setTimeout(land, reduced ? 0 : 1350);
}
function land() {
  ss.set('mo_prize', JSON.stringify(prize)); publish();
  $('#giftOpen').hidden = true; $('#giftResult').hidden = false; texts();
  $('#giftLive').textContent = label(prize); $('#giftLock').focus();
}

/* ---------- open, close, keep ---------- */
let lastFocus = null;
function open() {
  if (!box.hidden) return;
  ls.set('mo_spin_shown', '1'); track('gift_shown'); texts(); lastFocus = document.activeElement;
  box.hidden = false; requestAnimationFrame(() => box.classList.add('on')); $('#giftOpen').focus();
}
function close() { box.classList.remove('on'); box.hidden = true; renderChip(); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
function lock() {
  if (!prize || prize.locked) return;
  prize.locked = true; prize.until = Date.now() + D.validDays * 864e5;
  ls.set('mo_prize', JSON.stringify(prize)); ss.set('mo_prize', JSON.stringify(prize)); publish(); renderChip(); track('gift_kept', { g: prize.g });
}
$('#giftOpen').onclick = reveal;
$('#giftX').onclick = close; $('#giftLater').onclick = close;
$('#giftLock').addEventListener('click', () => close());
box.addEventListener('click', e => { if (e.target === box) close(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
chip.onclick = () => { const b = $('#brief'); if (b) b.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); };
/* entering data in the brief, or sending it, keeps the gift */
const form = $('#form');
if (form) { form.addEventListener('input', lock); form.addEventListener('change', lock); }
document.addEventListener('click', e => { if (e.target.closest('#next, #mailInstead')) lock(); });
new MutationObserver(() => { texts(); publish(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
texts();

/* ---------- when a visitor hesitates ---------- */
const seen = () => ls.get('mo_spin_shown') === '1' || !!prize;
const t0 = Date.now(); let engaged = false, fired = false, lastInput = Date.now();
if (form) form.addEventListener('input', () => { engaged = true; lastInput = Date.now(); });
function hesitant() { if (fired || seen() || Date.now() - t0 < D.minMs) return; fired = true; open(); }
document.addEventListener('mouseout', e => { if (!e.relatedTarget && e.clientY < 8 && !engaged) hesitant(); });
const pk = $('#packages') || $('#guarantee');
if (pk) {
  let dwell = 0, timer = null;
  new IntersectionObserver(es => es.forEach(en => {
    clearInterval(timer);
    if (en.isIntersecting) timer = setInterval(() => { dwell += 1000; if (dwell >= D.priceDwellMs && !engaged) hesitant(); }, 1000);
  }), { threshold: .3 }).observe(pk);
}
setInterval(() => {
  if (!form || !engaged) return;
  const r = form.getBoundingClientRect();
  if (r.top < innerHeight && r.bottom > 0 && Date.now() - lastInput > D.formIdleMs && !document.querySelector('#form.is-done')) hesitant();
}, 2000);
setTimeout(() => { if (!engaged && pk && pk.getBoundingClientRect().top < innerHeight * 3) hesitant(); }, D.lateMs);
window.MO_PRIZE_OPEN = open;   // for testing from the console
})();
