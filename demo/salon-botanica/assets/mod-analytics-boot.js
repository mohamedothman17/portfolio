/* Botanica analytics (v8): sign-in (same demo session as dashboard.html), tab routing and desk nav. Loaded last. */
(function(){
  'use strict';
  const B = window.BAN; if (!B) return;
  const { S, $, $$ } = B, T = B.T;
  const TABS = ['overview', 'cohorts', 'team', 'pixels'];
  const shell = $('#shell'), login = $('#login');
  // desk nav: desk-icons.js lists Analytics; mark it current
  function deskNav(){
    const g = $('.desk-nav'); if (!g) return; let a = g.querySelector('[data-desk="analytics"]');
    if (!a) return; // desk-icons.js lists Analytics and nests this page's sections under it
    a.classList.add('here'); a.setAttribute('aria-current', 'page');
    const sub = $('.dash-side nav:not(.desk-nav)'); if (sub){ sub.classList.add('desk-sub'); a.after(sub); }
  }
  function mark(){ $$('.dash-side nav.desk-sub a, .dash-side nav a[href^="#"]').forEach(x => x.getAttribute('href') === '#' + S.tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')); }
  function route(){
    const key = (location.hash || '#overview').slice(1).split('?')[0]; S.tab = TABS.includes(key) ? key : 'overview';
    mark(); B.soft(); scrollTo(0, 0);
  }
  async function enter(){
    login.hidden = true; shell.hidden = false; deskNav();
    try { await B.loadData(); } catch (e) { console.warn('analytics: client data not available', e); }
    route(); B.liveTick();
  }
  if (sessionStorage.getItem('sb-dash') === '1') enter();
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault(); const p = $('#lgPass');
    if (!p.value){ p.setAttribute('aria-invalid', 'true'); $('#lgPass-err').textContent = 'Type any password (demo).'; p.focus(); return; }
    sessionStorage.setItem('sb-dash', '1'); enter();
  });
  addEventListener('hashchange', () => { if (!shell.hidden){ route(); const h = $('#viewTitle'); h && h.focus({ preventScroll: true }); } });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a || a.closest('#view')) return;
    if (a.dataset.act === 'logout'){ sessionStorage.removeItem('sb-dash'); location.reload(); }
    else if (a.dataset.act === 'reset' && confirm('Regenerate the sample history and clear the real events recorded in this browser?')){ T.seed(true); T.clearLive(); B.rerender(); B.toast('Analytics data reset.'); }
  });
})();
