/* Shared page behaviour: smooth scroll, entrance, reveals, today's hours, seasonal module, click-to-load map. */
(function(){
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.SB = window.SB || {};
  SB.RM = RM;

  // Smooth scrolling (Lenis, lerp .1) driven from our own rAF; off for reduced motion or if the CDN fails.
  SB.lenis = null;
  if (!RM && window.Lenis){
    try {
      SB.lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, autoRaf: false });
      const raf = t => { SB.lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    } catch (e) { SB.lenis = null; }
  }
  SB.scrollTo = (y, opts) => {
    if (SB.lenis) SB.lenis.scrollTo(y, Object.assign({ duration: 2.2, easing: t => 1 - Math.pow(1 - t, 4) }, opts || {}));
    else window.scrollTo({ top: typeof y === 'number' ? y : (y.getBoundingClientRect().top + scrollY), behavior: RM ? 'auto' : 'smooth' });
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.dataset.native !== undefined) return;
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    const custom = SB.anchorTarget && SB.anchorTarget(id);
    SB.scrollTo(typeof custom === 'number' ? custom : el.getBoundingClientRect().top + scrollY);
  });

  // Entrance: two frames after load (failsafe 1.5 s)
  const on = () => document.body.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(on)); setTimeout(on, 1500);

  // Reveals (20% visible)
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.2 }) : null;
  document.querySelectorAll('.reveal').forEach((el, i) => { if (io && !RM) io.observe(el); else el.classList.add('in'); });

  // Dublin "today" for the hours table and the seasonal module
  const dub = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Dublin', weekday: 'long', month: 'numeric', day: 'numeric' }).formatToParts(new Date());
  const part = k => (dub.find(p => p.type === k) || {}).value;
  const wd = part('weekday'), mo = +part('month'), dy = +part('day');
  document.querySelectorAll('.hours tr').forEach(tr => { if (tr.dataset.day === wd) { tr.classList.add('today'); const c = tr.querySelector('td'); if (c) c.insertAdjacentHTML('beforeend', ' <span class="sr">(today)</span>'); } });

  // Seasonal module: Christmas 15 Nov to 24 Dec, New Year 25 Dec to 31 Jan, hidden otherwise. Preview with ?season=xmas|newyear|off
  const q = new URLSearchParams(location.search).get('season');
  let season = 'off';
  if ((mo === 11 && dy >= 15) || (mo === 12 && dy <= 24)) season = 'xmas';
  else if ((mo === 12 && dy >= 25) || mo === 1) season = 'newyear';
  if (q) season = q;
  document.querySelectorAll('[data-season]').forEach(el => { el.hidden = el.dataset.season !== season; });

  // Map: nothing loads from Google until the visitor asks (privacy + speed)
  document.querySelectorAll('[data-map]').forEach(btn => btn.addEventListener('click', () => {
    const box = btn.closest('.mapbox');
    const f = document.createElement('iframe');
    f.title = 'Map: Salon Botanica, North Street, Swords';
    f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
    f.src = 'https://www.google.com/maps?q=' + encodeURIComponent("Salon Botanica, Saint Fintan's, Unit 6, North Street, Swords, K67 FP63") + '&output=embed';
    box.appendChild(f);
  }));

  document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());
})();

// v8 members (assets/member.js): sign-up and offer popups, account, review prompt, checkout hooks. Additive.
// member.js keeps popups off book/pay/vouchers/account pages itself; it still loads there so validateCode() and the checkout hooks work.
(function(){ try { const me = document.currentScript && document.currentScript.src; if (!me || window.BotanicaMember || document.body.classList.contains('dash')) return; window.SB = window.SB || {}; SB.memberReady = import(new URL('member.js', me).href).then(() => window.BotanicaMember).catch(() => null); } catch (e) {} })();
// v8 analytics (additive): track.js then pixels.js on public pages only (owner pages have body.dash). Both stay silent until the consent banner (member.js) records a choice.
(function(){ try { const me = document.currentScript && document.currentScript.src; if (!me || document.body.classList.contains('dash')) return; ['track.js', 'pixels.js', 'partners.js'].forEach(f => { if (document.querySelector('script[src$="' + f + '"]')) return; const s = document.createElement('script'); s.src = new URL(f, me).href; s.async = false; s.defer = true; document.head.appendChild(s); }); } catch (e) {} })();
// v9 guided tours (additive): a gentle first-visit guide on book, account and try-on. Waits for the consent banner and other overlays (window.__botanicaOverlay).
(function(){ try { const me = document.currentScript && document.currentScript.src; if (!me || document.body.classList.contains('dash')) return; const pg = (location.pathname.split('/').pop() || '').replace('.html', ''); if (!['book', 'account', 'tryon'].includes(pg) || document.querySelector('script[src$="tour.js"]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('tour.css', me).href; document.head.appendChild(l); const s = document.createElement('script'); s.src = new URL('tour.js', me).href; s.defer = true; document.head.appendChild(s); } catch (e) {} })();
