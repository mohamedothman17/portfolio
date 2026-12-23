/* Home page: the colour try-on lives inside the page. Its files load only when the section gets near. */
(function(){
  'use strict';
  const sec = document.getElementById('tryon'), box = sec && sec.querySelector('[data-botanica-tryon]'); if (!box) return;
  let started = false;
  const css = href => new Promise(res => { if (document.querySelector('link[href="' + href + '"]')) return res(); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = res; document.head.appendChild(l); });
  const js = src => new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) return res(); const s = document.createElement('script'); s.fetchPriority = 'high'; s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
  async function start(){
    if (started) return; started = true;
    try {
      await Promise.all([css('assets/mod-colour.css'), css('assets/tryon2.css')]);
      // same markup as tryon.html; its script looks for these ids
      box.innerHTML = '<div class="t2" aria-label="Your colour profile"><div class="t2-bar" hidden><button type="button" class="t2-back" data-t2="back" aria-label="Back to the previous step"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button><div class="t2-prog" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div><span class="t2-count" aria-live="polite"></span></div><div class="t2-stage" id="t2Stage"></div></div>';
      box.insertAdjacentHTML('beforeend', '<p class="tryon-wait" role="status">Setting up the mirror. A few seconds on a slow connection.</p>');
      await js('assets/mod-colour.js'); await js('assets/tryon2.js');
    } catch (e) { box.innerHTML = '<p class="tryon-wait"><a class="btn btn-ink" href="tryon.html">Try a colour on</a></p>'; }
  }
  if ('IntersectionObserver' in window) new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)){ o.disconnect(); start(); } }, { rootMargin: '600px 0px' }).observe(sec); else start();
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="tryon.html"], a[href="#tryon"]'); if (!a) return;
    e.preventDefault(); e.stopPropagation(); start();
    const y = sec.getBoundingClientRect().top + scrollY - 70;
    window.SB && SB.lenis ? SB.lenis.scrollTo(y, { duration: 1.2, force: true }) : window.scrollTo({ top: y, behavior: 'smooth' });
  }, true);
})();
