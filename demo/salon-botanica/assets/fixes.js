/* Public pages: sticky Book button on phones (after the hero) and the WhatsApp button (only when the salon's number is set). */
(function(){
  'use strict';
  const page = document.body.dataset.page || (location.pathname.split('/').pop() || '').replace('.html', '');
  if (!['vouchers', 'pay', 'account'].includes(page)){
    const a = document.createElement('a'); a.className = 'fx-sticky'; a.href = page === 'book' ? '#book' : 'book.html'; a.textContent = 'Book';
    document.body.appendChild(a); document.body.classList.add('fx-has-sticky');
    const past = () => {
      const walk = document.getElementById('walk');
      if (walk) return walk.getBoundingClientRect().bottom < innerHeight * 0.9;
      const hero = document.querySelector('.page-hero, .app-top');
      return hero ? hero.getBoundingClientRect().bottom < 80 : scrollY > innerHeight * 0.5;
    };
    const tick = () => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName);
      a.classList.toggle('on', past() && !typing && !document.querySelector('.mb-cookie, .mb-layer'));
    };
    addEventListener('scroll', tick, { passive: true }); addEventListener('focusin', tick); addEventListener('focusout', tick);
    setInterval(tick, 700); tick();
  }
  // home: the top bar is clear over the film and turns solid when the page reaches it
  const walk = document.getElementById('walk');
  if (walk){ const f = () => { const p = document.querySelector('.proof'); document.body.classList.toggle('fx-past', (p || walk).getBoundingClientRect().top < 70); }; addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); f(); }
  const nav = document.querySelector('.pill-nav');
  if (nav){
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fx-burger'; b.textContent = 'Menu'; b.setAttribute('aria-expanded', 'false');
    nav.appendChild(b); document.body.classList.add('fx-menu');
    const set = on => { document.body.classList.toggle('fx-menu-open', on); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Close' : 'Menu'; };
    b.addEventListener('click', () => set(!document.body.classList.contains('fx-menu-open')));
    nav.addEventListener('click', e => { if (e.target.closest('.links a')) set(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  }
  // cards arrive softly as they are scrolled to (inner pages only; nothing is hidden without JavaScript or with reduced motion)
  if (page !== 'home' && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches){
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting){ e.target.classList.add('on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px' });
    const mark = () => document.querySelectorAll('.pl, .tiles li, .prose details, .steps-list li, .dc-card:not(.fx-in)').forEach(el => { if (el.classList.contains('fx-in') || el.getBoundingClientRect().top < innerHeight) return; el.classList.add('fx-in'); io.observe(el); });
    setTimeout(mark, 250); setTimeout(mark, 1500);
  }
  const api = window.SBAPI; if (!api) return;
  api.settings().then(s => {
    let d = String((s && s.whatsapp) || '').replace(/\D/g, ''); if (!d) return;
    if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '353' + d.slice(1);
    const w = document.createElement('a'); w.className = 'fx-wa'; w.href = 'https://wa.me/' + d; w.target = '_blank'; w.rel = 'noopener'; w.setAttribute('aria-label', 'Message the salon on WhatsApp');
    w.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3.5 20.5l1.3-4.2a8.5 8.5 0 1 1 3 3z"/><path d="M8.8 8.2c0 3.5 3.5 7 7 7l1-1.6-2.3-1.1-.9 1c-1.3-.6-2.5-1.8-3.1-3.1l1-.9-1.1-2.3z"/></svg>';
    document.body.appendChild(w);
  }).catch(() => {});
})();
