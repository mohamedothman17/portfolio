/* Salon Botanica "app" layer: service worker, update prompt, install invitation, notifications, standalone tweaks.
   Hooks into the pages from outside: no other script or stylesheet is edited.
   On localhost / 127.0.0.1 it does NOTHING unless the address has ?app=1 (remembered for the tab), so people testing
   the site never get cached files. ?app=1&standalone=1 (localhost only) previews the installed-app extras. */
(function(){
  'use strict';
  const me = document.currentScript;
  if (!me || !/^https?:$/.test(location.protocol) || window.top !== window) return;   // not from file://, not inside preview frames
  const ROOT = new URL('../', me.src);
  const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  // the address as it was opened: other scripts may rewrite the query before this one runs
  const nav = performance.getEntriesByType('navigation')[0];
  const opened = new URL(nav && nav.name ? nav.name : location.href).searchParams;
  if (opened.get('app') === '1') ss.set('botanica.app.on', '1');
  if (LOCAL && opened.get('standalone') === '1') ss.set('botanica.app.preview', '1');
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (LOCAL && !installed && ss.get('botanica.app.on') !== '1') return;
  const standalone = installed || (LOCAL && ss.get('botanica.app.preview') === '1');

  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
  const page = document.body.dataset.page || '';
  const desk = document.body.classList.contains('dash');
  const app = desk ? 'desk' : 'client';
  const css = el('link'); css.rel = 'stylesheet'; css.href = new URL('assets/app-shell.css', ROOT).href; document.head.appendChild(css);

  /* ---------- half-typed forms (so an update never throws work away) ---------- */
  const touched = new Set(); let inBooking = false;
  document.addEventListener('input', e => { if (e.isTrusted && e.target.matches('input, textarea, select, [contenteditable]')) touched.add(e.target); }, true);
  document.addEventListener('change', e => { if (e.isTrusted && e.target.matches('input, textarea, select')) touched.add(e.target); }, true);
  document.addEventListener('submit', e => { for (const f of touched) if (e.target.contains(f)) touched.delete(f); }, true);
  if (page === 'book') document.addEventListener('click', e => { if (e.isTrusted && e.target.closest('#book button, #book [role=radio], #book label')) inBooking = true; }, true);
  const busy = () => {
    if (document.querySelector('dialog[open]')) return true;
    if (inBooking && !$('.bk-done')) return true;
    for (const f of touched){
      if (!f.isConnected) continue;
      if (f.isContentEditable) return true;
      if (f.type === 'checkbox' || f.type === 'radio'){ if (f.checked !== f.defaultChecked) return true; }
      else if (f.type === 'file'){ if (f.files.length) return true; }
      else if (f.tagName === 'SELECT'){ if ([...f.options].some(o => o.selected !== o.defaultSelected)) return true; }
      else if (f.type !== 'search' && f.value !== f.defaultValue && f.value.trim()) return true;
    }
    return false;
  };

  /* ---------- service worker and "update ready" ---------- */
  let reg = null, asked = false, bar = null, hideBar = false;
  function updateBar(worker){
    if (bar || hideBar) return;
    bar = el('div', 'pwa-bar', '<p role="status">A new version is ready.</p><div><button type="button" class="pwa-btn" data-u="go">Update</button><button type="button" class="pwa-link" data-u="later">Later</button></div>');
    let sure = false;
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-u]'); if (!b) return;
      if (b.dataset.u === 'later'){ bar.remove(); bar = null; hideBar = true; return; }
      if (busy() && !sure){
        sure = true;
        $('p', bar).textContent = 'You have something half filled in. Finish it first, or update now and type it again.';
        b.textContent = 'Update now';
        return;
      }
      asked = true; (reg.waiting || worker).postMessage({ type: 'update' });
    });
    document.body.appendChild(bar);
  }
  function register(){
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register(new URL('sw.js', ROOT).href, { scope: ROOT.pathname, updateViaCache: 'none' }).then(r => {
      reg = r;
      const watch = w => { if (!w) return; const f = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateBar(w); }; w.addEventListener('statechange', f); f(); };
      watch(r.waiting); watch(r.installing);
      r.addEventListener('updatefound', () => watch(r.installing));
      // an installed app can stay open for days
      document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
      return navigator.serviceWorker.ready;
    }).then(r => {
      // hand over what this page already loaded, so it also opens with no signal
      const here = location.origin + location.pathname;
      const used = performance.getEntriesByType('resource').map(x => x.name).filter(n => n.startsWith(ROOT.href) && !/\.(mp4|webm)(\?|$)/.test(n) && /\.(js|css|json|png|jpe?g|webp|svg|ico|woff2)(\?v=[\w.-]*)?$/.test(n));
      if (r && r.active) r.active.postMessage({ type: 'keep', page: here, urls: [here].concat(used) });
    }).catch(err => console.warn('app: service worker not registered', err));
    // reload only the tab where Update was tapped; other open tabs are left alone
    let done = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked && !done){ done = true; location.reload(); } });
  }
  if (document.readyState === 'complete') register(); else addEventListener('load', register, { once: true });

  /* ---------- installed app: safe areas, and a way back where iPhone gives none ---------- */
  if (standalone){
    document.documentElement.classList.add('pwa-standalone');
    const start = /(^|\/)(index\.html|dashboard\.html)?$/.test(location.pathname);
    if ((navigator.standalone === true || ss.get('botanica.app.preview') === '1') && !start && history.length > 1){
      const b = el('button', 'pwa-back', '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>');
      b.type = 'button'; b.setAttribute('aria-label', 'Back');
      b.addEventListener('click', () => history.back());
      const host = desk ? $('.dash-mob') : $('.pill-nav');
      if (host) host.prepend(b); else { b.classList.add('pwa-float'); document.body.appendChild(b); }
    }
  }

  /* ---------- invitation to install (quiet, in the page, never a popup) ---------- */
  if (!ss.get('botanica.app.counted')){ ss.set('botanica.app.counted', '1'); ls.set('botanica.app.visits', String((+ls.get('botanica.app.visits') || 0) + 1)); }
  const returning = () => (+ls.get('botanica.app.visits') || 0) >= 2;
  const NO = 'botanica.app.no.' + app;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const chromium = /Chrome|Chromium|Edg\//.test(ua) && !ios;
  let offer = null, card = null, waited = false, wasDone = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if (card){ card.remove(); card = null; } place(); });
  addEventListener('appinstalled', () => { offer = null; ls.set(NO, String(Date.now())); if (card) card.remove(); });

  // where a card may go on this page right now, or null
  function spot(){
    if ($('.mb-cookie, .mb-layer')) return null;
    if (desk){
      const shell = $('#shell'), view = $('#view');
      return page === 'dashboard' && shell && !shell.hidden && view && view.children.length ? { after: view } : null;
    }
    if (page === 'account'){ const a = $('#acct'); return a && $('.ac-hello', a) ? { after: a } : null; }
    if (page === 'book'){ const d = $('.bk-done'); return d ? { after: d } : null; }
    return null;
  }
  function installCard(){
    const how = offer ? '' : ios ? '<p class="pwa-how">On iPhone or iPad: tap the <b>Share</b> button, then <b>Add to Home Screen</b>, then <b>Add</b>.</p>'
      : (desk && chromium && waited) ? '<p class="pwa-how">Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>' : null;
    if (how === null) return null;                       // this browser cannot install: say nothing
    const title = desk ? 'Put the desk on your home screen' : 'Keep Botanica on your home screen';
    const text = desk ? 'Opens straight at the diary, with shortcuts to clients and messages.' : 'Book, shop and see your appointments in one tap.';
    const c = el('aside', 'pwa-card', `<img src="${new URL('assets/pwa/' + app + '-192.png', ROOT).href}" alt="" width="52" height="52">
      <div><h2>${title}</h2><p>${text}</p>${how}
      <div class="pwa-row">${offer ? '<button type="button" class="pwa-btn" data-i="yes">Install</button>' : ''}<button type="button" class="pwa-link" data-i="no">No thanks</button></div></div>`);
    c.setAttribute('aria-label', title);
    c.addEventListener('click', async e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      if (b.dataset.i === 'no'){ ls.set(NO, String(Date.now())); c.remove(); return; }
      const p = offer; offer = null; if (!p) return;
      p.prompt();
      const res = await p.userChoice.catch(() => null);
      if (res && res.outcome !== 'accepted') ls.set(NO, String(Date.now()));
      c.remove();
    });
    return c;
  }

  function place(){
    const s = spot();
    if (!s){ if (card){ card.remove(); card = null; } return; }
    const done = !!$('.bk-done'); if (done && !wasDone) inBooking = false; wasDone = done;
    if (standalone) return;
    if (card && card.isConnected) return;
    if (!returning() || ls.get(NO)) return;
    card = installCard();
    if (card){ const q = $('.nc-ask'); if (q) q.remove(); s.after.after(card); }
  }
  let t = 0;
  const later = () => { if (!t) t = setTimeout(() => { t = 0; place(); }, 250); };
  if (['account', 'book', 'dashboard'].includes(page)){
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    setTimeout(() => { waited = true; place(); }, 3500);
    later();
  }

  /* ---------- notification centre ---------- */
  window.BotanicaApp = { root: ROOT, desk, page, standalone, ios };
  const bell = el('script'); bell.src = new URL('assets/notify-app.js', ROOT).href; document.head.appendChild(bell);
})();
