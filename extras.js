/* Extras: buyer paths in the hero, brand ads from raw to final (open for everyone),
   the two channel case studies, the process strip, the about links, the mobile action
   bar and the tagline that lights up word by word. Copy lives in content.js. */
(() => {
const X = window.CONTENT || {}, C = window.CONFIG || {};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lang = () => document.documentElement.lang === 'ar' ? 'ar' : 'en';
const t = k => ((X.t || {})[lang()] || {})[k] || '';
const T = k => ((X.xt || {})[lang()] || {})[k] || '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const track = (n, d) => { try { if (window.moTrack) window.moTrack(n, d); } catch (e) {} };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const work = k => (X.work || []).find(w => w.k === k);
const open = k => document.dispatchEvent(new CustomEvent('mo:open', { detail: { k } }));
const waDigits = String(C.whatsapp || '').replace(/\D/g, '');
const waLink = () => waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(t('waHello'))}` : '#brief';

/* videos play only while on screen */
const vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) { v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); }), { threshold: .3 });
const watchVideos = root => $$('video[data-lazy]', root).forEach(v => vio.observe(v));

/* ---------- WhatsApp buttons ---------- */
function renderWa() { ['#heroWa', '#mbarWa'].forEach(s => { const a = $(s); if (a) { a.href = waLink(); a.hidden = !waDigits; } }); }

/* ---------- buyer paths under the hero ---------- */
const PATHS = { brand: 'pBrand', creator: 'pCreator', agency: 'pAgency' };
let path = 'brand';
function renderPaths() {
  const tabs = $('#pathTabs'), row = $('#pathRow'); if (!tabs || !row || !X.paths) return;
  tabs.innerHTML = Object.keys(X.paths).map(p => `<button type="button" role="tab" aria-selected="${p === path}" data-p="${p}">${esc(t(PATHS[p]))}</button>`).join('');
  $$('button', tabs).forEach(b => b.onclick = () => { path = b.dataset.p; renderPaths(); track('path', { p: path }); });
  row.innerHTML = X.paths[path].map(k => {
    const w = work(k); if (!w) return '';
    return `<button type="button" class="pathcard" data-w="${k}"><img src="media/${k}.jpg" alt="" loading="lazy"><span>${esc(w[lang()][0])}</span></button>`;
  }).join('');
  $$('.pathcard', row).forEach(b => b.onclick = () => open(b.dataset.w));
  const pp = $('#pathProof'); if (pp) pp.textContent = t(PATHS[path] + 'P');
}

/* ---------- brand ads: one video, raw on the left half, final on the right, same moment ---------- */
function renderBrandCases() {
  const box = $('#bcList'); if (!box || !X.bcases) return;
  const L = lang();
  box.innerHTML = X.bcases.map(c => {
    const b = (X.bts || []).find(x => x.k === c.k), w = work(c.k);
    const title = (w ? w[L][0] : b && b[L] ? b[L][0] : c.k);
    return `<article class="bc" data-w="${c.k}">
      <figure class="bc-split">
        <div class="bc-labels" dir="ltr"><span>${esc(t('bcRawCap'))}</span><span>${esc(t('bcFinalCap'))}</span></div>
        <video data-lazy muted loop playsinline preload="none" poster="media/split-${c.k}.jpg" src="media/split-${c.k}.mp4"></video>
      </figure>
      <div class="bc-meta">
        <span class="bc-tag">${esc(t('bcTag'))}</span>
        <h3>${esc(title)}</h3>
        <dl>
          <div><dt>${esc(t('bcRawL'))}</dt><dd>${esc(c.raw[L])}</dd></div>
          <div><dt>${esc(t('bcDidL'))}</dt><dd>${esc(c.did[L])}</dd></div>
          <div><dt>${esc(t('bcResL'))}</dt><dd>${esc(t('bcRes'))}</dd></div>
        </dl>
        ${w && !c.nowatch ? `<button type="button" class="link bc-open" data-w="${c.k}">${esc(t('watch'))}</button>` : ''}
      </div>
    </article>`;
  }).join('');
  $$('.bc-open', box).forEach(b => b.onclick = () => open(b.dataset.w));
  watchVideos(box);
}

/* ---------- the two channel case studies ---------- */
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

/* ---------- process strip ---------- */
function renderProcess() {
  const ol = $('#procSteps'); if (!ol || !X.process) return;
  const L = lang(), marks = L === 'ar' ? ['00:00', '24 ساعة', 'جولتين', 'التسليم'] : ['00:00', '24 h', '2 rounds', 'Delivery'];
  ol.innerHTML = X.process[L].map((p, i) => `<li><span class="mono">${marks[i] || ''}</span><h3>${esc(p[0])}</h3><p>${esc(p[1])}</p></li>`).join('');
}

/* ---------- about: contact buttons ---------- */
function renderAbout() {
  const box = $('#aboutLinks'); if (!box) return;
  const L = lang(), links = [];
  if (C.instagram) links.push(['Instagram', C.instagram]);
  if (C.email) links.push([L === 'ar' ? 'إيميل' : 'Email', `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(C.email)}`]);
  if (waDigits) links.push([t('waBtn'), waLink()]);
  box.innerHTML = links.map(l => `<a class="btn btn-ghost" href="${esc(l[1])}" target="_blank" rel="noopener">${esc(l[0])}</a>`).join('');
}

/* ---------- mobile action bar: shows after the hero, hides at the brief ---------- */
const bar = $('#mbar');
if (bar) {
  let heroOut = false, briefIn = false;
  const upd = () => { const on = heroOut && !briefIn; bar.classList.toggle('on', on); bar.setAttribute('aria-hidden', String(!on)); $$('a', bar).forEach(a => a.tabIndex = on ? 0 : -1); };
  const cta = $('.hero-cta');
  if (cta) new IntersectionObserver(es => { const e = es[0]; heroOut = !e.isIntersecting && e.boundingClientRect.top < 0; upd(); }).observe(cta);
  const br = $('#brief');
  if (br) new IntersectionObserver(es => { briefIn = es[0].isIntersecting; upd(); }, { threshold: .05 }).observe(br);
  upd();
}

/* ---------- tagline reveal: each word turns on as it crosses 70% of the screen ---------- */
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
  $$('.w', el).forEach(w => w.classList.toggle('on', reduced || w.getBoundingClientRect().top < line));
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(lightWords); } }, { passive: true });

function renderAll() { renderWa(); renderPaths(); renderBrandCases(); renderCases(); renderProcess(); renderAbout(); splitTagline(); }
new MutationObserver(renderAll).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
renderAll();
})();
