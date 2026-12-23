/* Botanica guided tours (no library). window.BotanicaTour
   Owner / staff: a short tour per page (dashboard views, crm, finance, inbox, content, notify, payments, members, analytics, access),
   role-aware (BotanicaRoles), "Try it" steps that wait for the real action, a "?" button to replay, and the "Get your salon ready"
   checklist on the overview. Public: a short guide on book.html and account.html that opens only from the Help button,
   never by itself.
   Texts: assets/tour-content.json. Memory: localStorage "botanica.tour.<userId>" (owner area) and "botanica.tour.client" (public).
   Auto-start can be switched off with localStorage "botanica.tour.auto" = "off" (the "?" button still works). */
(function(){
  'use strict';
  if (window.BotanicaTour) return;
  const ME = (document.currentScript && document.currentScript.src) || 'assets/tour.js';
  const DESK = document.body.classList.contains('dash');
  const page = document.body.dataset.page || (location.pathname.split('/').pop() || 'index.html').replace('.html', '');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RL = () => window.BotanicaRoles;
  const KEY = () => DESK ? 'botanica.tour.' + (RL() ? RL().me().id : 'u-owner') : 'botanica.tour.client';
  const st = () => { try { return JSON.parse(localStorage.getItem(KEY())) || { seen: {}, flags: {} }; } catch (e) { return { seen: {}, flags: {} }; } };
  const save = s => { try { localStorage.setItem(KEY(), JSON.stringify(s)); } catch (e) {} };
  const autoOff = () => { try { return localStorage.getItem('botanica.tour.auto') === 'off'; } catch (e) { return false; } };
  let C = null; // content
  const ICON = {
    scissors: '<g class="b1"><circle cx="6.5" cy="18" r="2.8"/><path d="M8.6 16.2 19.5 4.5"/></g><g class="b2"><circle cx="17.5" cy="18" r="2.8"/><path d="M15.4 16.2 4.5 4.5"/></g>',
    comb: '<path d="M3 8.5h18v3H3z"/><path d="M4.6 11.5v6.5M7 11.5v6.5M9.4 11.5v6.5M11.8 11.5v6.5M14.2 11.5v6.5M16.6 11.5v4.5M19 11.5v4.5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6"/><circle cx="12" cy="16.9" r=".6" fill="currentColor"/>',
    leaf: '<path d="M12 21V10"/><path d="M12 14c-4.5 0-7-3-7-8 4.5 0 7 3 7 8z"/><path d="M12 11.5c0-4.5 2.4-7.5 7-7.5 0 4.5-2.5 7.5-7 7.5z"/>'
  };
  const ic = (n, cls) => `<svg class="tr-ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

  /* ---------- which tour belongs to this page ---------- */
  const keyNow = () => {
    if (DESK){ if (page === 'dashboard') return 'dashboard#' + ((location.hash || '#overview').slice(1).split('?')[0] || 'overview');
      const h = (location.hash || '').slice(1).split('?')[0]; if (h && C && C.owner[page + '#' + h]) return page + '#' + h; return page; } // a view with its own tour, e.g. inbox#connections
    return page;
  };
  const tourFor = k => C ? (DESK ? C.owner[k] : C.client[k]) : null;
  const allowed = s => { if (!s.area || !RL()) return true; return RL().can(s.area, s.action || 'view'); };

  /* ---------- overlays we must not cover ---------- */
  const busy = () => {
    if (window.__botanicaOverlay && window.__botanicaOverlay !== 'tour') return true;
    if ($('.mb-cookie, .mb-sheet, .mb-gc-card, .desk-loader')) return true;
    if ($$('dialog[open]').length) return true;
    if (document.body.classList.contains('desk-open')) return true;
    if (!DESK){ try { const c = JSON.parse(localStorage.getItem('botanica.consent')); if (!c || typeof c.analytics !== 'boolean') return true; } catch (e) { return true; } }
    return false;
  };
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
  const findTarget = sel => { try { return $$(sel).find(visible) || null; } catch (e) { return null; } };

  /* ---------- the layer ---------- */
  let T = null; // running tour
  const layer = document.createElement('div'); layer.className = 'tr-layer'; layer.hidden = true;
  layer.innerHTML = `<div class="tr-hole" aria-hidden="true"></div><div class="tr-block" aria-hidden="true"></div><div class="tr-hint" aria-hidden="true"></div>
    <section class="tr-card" role="dialog" aria-modal="false" aria-labelledby="trTitle" aria-describedby="trText" tabindex="-1">
      <div class="tr-top"><span class="tr-step" id="trStep"></span><button type="button" class="tr-x" data-tr="close" aria-label="Close the tour">×</button></div>
      <h2 id="trTitle"></h2><p id="trText"></p><p class="tr-try" id="trTry" hidden></p>
      <div class="tr-foot"><div class="tr-dots" id="trDots" aria-hidden="true"></div>
        <div class="tr-btns"><button type="button" class="tr-b" data-tr="back">Back</button><button type="button" class="tr-b tr-skip" data-tr="skip">Skip tour</button><button type="button" class="tr-b pri" data-tr="next">Next</button></div></div>
    </section>`;
  const ready = () => { if (!layer.isConnected) document.body.appendChild(layer); };
  const card = () => $('.tr-card', layer), hole = () => $('.tr-hole', layer), hint = () => $('.tr-hint', layer);

  function place(el){
    const r = el.getBoundingClientRect(), pad = 8, h = hole(), c = card(), mob = innerWidth < 760;
    h.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
    const hn = hint(); hn.style.left = (r.left + Math.min(r.width / 2, 160)) + 'px'; hn.style.top = (r.top + Math.min(r.height / 2, 120)) + 'px';
    if (mob){ c.classList.add('dock'); c.style.left = c.style.top = ''; return; }
    c.classList.remove('dock');
    const cw = c.offsetWidth || 340, ch = c.offsetHeight || 180, m = 14;
    if (r.height > innerHeight * .55 || r.width > innerWidth * .8 && r.height > innerHeight * .4){ c.style.left = (innerWidth - cw - 24) + 'px'; c.style.top = (innerHeight - ch - 24) + 'px'; return; }
    let top = r.bottom + m, left = Math.min(Math.max(12, r.left), innerWidth - cw - 12);
    if (top + ch > innerHeight - 12){ top = r.top - ch - m; }
    if (top < 12){ top = Math.min(innerHeight - ch - 12, Math.max(12, r.top + 12)); left = Math.min(innerWidth - cw - 12, r.right + m); if (left + cw > innerWidth - 12) left = 12; }
    c.style.left = left + 'px'; c.style.top = top + 'px';
  }
  let raf = 0; const follow = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (T && T.el && T.el.isConnected) place(T.el); }); };
  addEventListener('resize', follow); addEventListener('scroll', follow, true);

  function close(markSeen){
    if (!T) return;
    if (markSeen !== false){ const s = st(); s.seen[T.key] = 1; save(s); }
    if (T.off) T.off();
    T = null; layer.hidden = true; layer.classList.remove('on'); document.documentElement.classList.remove('tr-running');
    if (window.__botanicaOverlay === 'tour') window.__botanicaOverlay = null;
    const h = $('.tr-help');
    if (h && h.classList.contains('pub') && markSeen !== false) h.remove(); // public pages: the button goes once the guide is seen, so it never covers the page
    else h && h.focus({ preventScroll: true });
  }
  async function waitFor(fn, ms, needTour){ const t0 = Date.now(); while (Date.now() - t0 < ms){ const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 150)); if (needTour && !T) return null; } return null; }

  async function show(i, dir){
    if (!T) return;
    const steps = T.steps;
    if (i < 0) i = 0;
    if (i >= steps.length){ close(true); return; }
    T.i = i; const s = steps[i];
    if (T.off){ T.off(); T.off = null; }
    layer.classList.remove('on');
    // wait for the page to be free (dialogs, loaders) and for the target; "wait" steps wait as long as the person needs
    layer.hidden = true;
    const el = await waitFor(() => !busy() && findTarget(s.target), s.wait ? 10 * 60 * 1000 : 2500, true);
    if (!T || T.i !== i) return;
    if (!el){ return show(dir < 0 ? i - 1 : i + 1, dir); }
    T.el = el;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: RM ? 'auto' : 'smooth' });
    await new Promise(r => setTimeout(r, RM ? 30 : 380));
    if (!T || T.i !== i) return;
    ready(); layer.hidden = false; window.__botanicaOverlay = 'tour'; document.documentElement.classList.add('tr-running');
    $('#trStep', layer).textContent = `${T.title} · ${i + 1} of ${steps.length}`;
    $('#trTitle', layer).textContent = s.title; $('#trText', layer).textContent = s.text;
    $('#trDots', layer).innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('');
    const back = $('[data-tr=back]', layer), next = $('[data-tr=next]', layer), tr = $('#trTry', layer);
    back.disabled = i === 0;
    const last = i === steps.length - 1;
    hint().className = 'tr-hint ' + (s.hint && s.hint !== 'none' ? 'h-' + s.hint : '');
    hint().innerHTML = s.hint === 'drag' ? ic('comb') : s.hint === 'type' ? '<span class="tr-caret"></span>' : s.hint === 'tap' ? '<span class="tr-ring"></span>' + ic('scissors', 'tr-sc') : '';
    layer.classList.toggle('trying', !!s.try);
    if (s.try){
      tr.hidden = false; tr.innerHTML = `${ic('leaf')}<b>Try it:</b> ${esc(s.tryLabel || 'Do it now')} <button type="button" class="tr-later" data-tr="later">Do it later</button>`;
      next.disabled = true; next.textContent = last ? 'Done' : 'Next';
      T.off = armTry(s.try, () => { if (!T || T.i !== i) return; next.disabled = false; tr.innerHTML = `${ic('leaf')}<b>Done.</b> Nice.`; setTimeout(() => { if (T && T.i === i) show(i + 1, 1); }, 700); });
    } else { tr.hidden = true; next.disabled = false; next.textContent = last ? 'Done' : 'Next'; }
    place(el);
    requestAnimationFrame(() => { layer.classList.add('on'); place(el); card().focus({ preventScroll: true }); });
  }
  function armTry(t, done){
    const offs = [];
    if (t.click){ const h = e => { if (e.target.closest && e.target.closest(t.click)) done(); }; document.addEventListener('click', h, true); offs.push(() => document.removeEventListener('click', h, true)); }
    if (t.change){ const h = e => { if (e.target.matches && e.target.matches(t.change)) done(); }; document.addEventListener('change', h, true); offs.push(() => document.removeEventListener('change', h, true)); }
    if (t.dom){ const iv = setInterval(() => { if ($(t.dom)) done(); }, 200); offs.push(() => clearInterval(iv)); }
    if (t.toast){ const toast = $('#toast'); if (toast){ const mo = new MutationObserver(() => { if (toast.classList.contains('on') && toast.textContent.includes(t.toast)) done(); }); mo.observe(toast, { attributes: true, childList: true, characterData: true, subtree: true }); offs.push(() => mo.disconnect()); } }
    let fired = false; const once = done; done = () => { if (fired) return; fired = true; offs.forEach(f => f()); once(); };
    return () => offs.forEach(f => f());
  }
  layer.addEventListener('click', e => {
    const b = e.target.closest('[data-tr]'); if (!b || !T) return;
    const a = b.dataset.tr;
    if (a === 'next' && !b.disabled) show(T.i + 1, 1);
    else if (a === 'back') show(T.i - 1, -1);
    else if (a === 'later') show(T.i + 1, 1);
    else if (a === 'skip' || a === 'close') close(true);
  });
  document.addEventListener('keydown', e => {
    if (!T || layer.hidden) return;
    if (e.key === 'Escape'){ e.preventDefault(); close(true); }
    else if (e.key === 'ArrowRight' && !$('[data-tr=next]', layer).disabled && layer.contains(document.activeElement)) show(T.i + 1, 1);
    else if (e.key === 'ArrowLeft' && layer.contains(document.activeElement)) show(T.i - 1, -1);
  });

  function start(key, opts){
    const t = tourFor(key); if (!t) return false;
    const steps = t.steps.filter(allowed); if (!steps.length) return false;
    if (T) close(false);
    T = { key, title: t.title, steps, i: 0, manual: !!(opts && opts.manual) };
    show(0, 1); return true;
  }
  async function auto(){
    if (!C || !DESK || autoOff()) return; // public pages: only when the visitor taps Help
    const k = keyNow(); if (st().seen[k] || T) return;
    if (DESK && document.body.classList.contains('rl-denied')) return;
    const ok = await waitFor(() => !busy() && (DESK ? ($('#view') && $('#view').children.length) || $('.nt-sheet .nt-item, #ntView *') : true), 20000);
    if (!ok || T || st().seen[k] || keyNow() !== k) return;
    setTimeout(() => { if (!T && !busy() && keyNow() === k) start(k); }, 700);
  }

  /* ---------- "?" help button ---------- */
  function helpButton(){
    if ($('.tr-help')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tr-help'; b.setAttribute('aria-label', 'Show me around this page'); b.innerHTML = ic('help') + '<span>Help</span>';
    b.addEventListener('click', () => { if (!start(keyNow(), { manual: true })) say('There is no tour for this page yet.'); });
    const top = DESK && $('.dash-top');
    if (top){ const anchor = $('.desk-theme', top) || $('.tools', top); anchor ? anchor.before(b) : top.appendChild(b); }
    else if (!DESK){ b.classList.add('pub'); document.body.appendChild(b); } // public: only until the guide has been seen or dismissed
  }
  function say(m){ const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 2400); }

  /* ---------- "Get your salon ready" checklist (overview, owner and managers) ---------- */
  async function checks(){
    const api = window.SBAPI, D = api ? await api.snapshot() : { staff: [], settings: {} };
    const ls = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
    const s = st(), act = D.staff.filter(x => x.active !== false), withPhoto = act.filter(x => x.photo).length;
    const pay = ls('botanica.pay.settings'), payStr = JSON.stringify(pay || {});
    const mcfg = ls('botanica.member.cfg') || {}, offers = ls('botanica.member.offers') || [];
    const roles = ls('botanica.roles.v1') || { users: [] };
    return {
      photos: { done: act.length > 0 && withPhoto === act.length, note: `${withPhoto} of ${act.length}` },
      hours: { done: !!s.flags.hours },
      payments: { done: /"status":"(connected|test)"/.test(payStr) || /"connected":true/.test(payStr) },
      deposit: { done: !!(D.settings.deposit && D.settings.deposit.on) || /"deposit[s]?":\{[^}]*"on":true/.test(payStr) },
      review: { done: !!(mcfg.reviews && mcfg.reviews.googleLink) },
      offer: { done: offers.some(o => o.status === 'active') },
      invite: { done: (roles.users || []).some(u => !u.sample && u.role !== 'owner') },
      clips: await (async () => { const M = window.BotanicaStaffMedia; if (!M) return { done: false };
        let n = 0; for (const x of act){ try { if (await M.get(x.id, 'welcome')) n++; } catch (e) {} } return { done: act.length > 0 && n === act.length, note: `${n} of ${act.length}` }; })()
    };
  }
  let ckBox = null;
  async function checklist(){
    const signedOut = DESK && $('#shell') && $('#shell').hidden;
    if (!DESK || signedOut || page !== 'dashboard' || keyNow() !== 'dashboard#overview' || !C || !C.checklist) { if (ckBox) ckBox.hidden = true; return; }
    if (RL() && !(['owner', 'manager'].includes(RL().me().role) || RL().can('settings', 'approve'))) return;
    const res = await checks(), items = C.checklist.items.filter(i => !i.needs || window[i.needs]), n = items.filter(i => (res[i.id] || {}).done).length, all = n === items.length;
    if (!ckBox){ ckBox = document.createElement('div'); ckBox.className = 'tr-ck'; document.body.appendChild(ckBox);
      ckBox.addEventListener('click', e => {
        const t = e.target.closest('[data-ck]'); if (!t) return;
        if (t.dataset.ck === 'toggle'){ ckBox.classList.toggle('open'); t.setAttribute('aria-expanded', ckBox.classList.contains('open')); }
        if (t.dataset.ck === 'show'){ const it = C.checklist.items.find(x => x.id === t.dataset.id); if (it){ const s = st(); delete s.seen[it.tour]; save(s); location.href = it.href; if (it.href.startsWith('dashboard.html#')) setTimeout(() => start(it.tour, { manual: true }), 900); } }
      }); }
    ckBox.hidden = false;
    const R = 16, L = 2 * Math.PI * R;
    const open = ckBox.classList.contains('open');
    ckBox.innerHTML = `<button type="button" class="tr-ck-btn" data-ck="toggle" aria-expanded="${open}" aria-controls="trCkList"><svg viewBox="0 0 40 40" class="tr-ring-p" aria-hidden="true"><circle cx="20" cy="20" r="${R}" class="bg"/><circle cx="20" cy="20" r="${R}" class="fg" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - n / items.length)}"/></svg><span><b>${esc(C.checklist.title)}</b><small>${n} of ${items.length} done</small></span></button>
      <div class="tr-ck-list" id="trCkList"><ul>${items.map(i => { const r = res[i.id] || {}; return `<li class="${r.done ? 'done' : ''}"><span class="tick" aria-hidden="true">${r.done ? '✓' : ''}</span><a href="${i.href}">${esc(i.label)}${r.note ? ` <small>(${esc(r.note)})</small>` : ''}</a>${r.done ? '<span class="sr">done</span>' : `<button type="button" class="tr-b sm" data-ck="show" data-id="${i.id}">Show me</button>`}</li>`; }).join('')}</ul>
      ${all ? `<p class="tr-ck-done">${esc(C.checklist.done)}</p>` : ''}</div>`;
    const s = st();
    if (all && !s.flags.celebrated){ s.flags.celebrated = 1; save(s); foamBurst(); }
  }
  function foamBurst(){
    if (RM) return;
    const f = document.createElement('div'); f.className = 'tr-foam'; f.setAttribute('aria-hidden', 'true');
    const base = new URL('media/foam/bubbles.webp', ME).href;
    f.innerHTML = [...Array(46)].map((_, i) => { const z = 10 + Math.random() * 46; return `<i style="left:${Math.random() * 100}%;width:${z}px;height:${z}px;--d:${(1.6 + Math.random() * 1.4).toFixed(2)}s;--w:${(Math.random() * .6).toFixed(2)}s;--x:${((Math.random() - .5) * 140).toFixed(0)}px;background-image:url(${base});background-position:${[0, 33.333, 66.666, 100][i % 4]}% 50%"></i>`; }).join('');
    document.body.appendChild(f); setTimeout(() => f.remove(), 3800);
  }
  // flags from actions people take (e.g. "Opening hours saved.")
  function watchFlags(){
    const t = $('#toast'); if (!t) return;
    new MutationObserver(() => { if (!t.classList.contains('on')) return; const x = t.textContent; const s = st();
      if (/Opening hours saved/.test(x) && !s.flags.hours){ s.flags.hours = 1; save(s); checklist(); }
    }).observe(t, { attributes: true, childList: true, characterData: true, subtree: true });
  }

  /* ---------- boot ---------- */
  async function boot(){
    try { C = await (await fetch(new URL('tour-content.json', ME).href, { cache: 'no-cache' })).json(); } catch (e) { C = null; return; }
    if (DESK) helpButton();
    else if (C.client[page] && !st().seen[page]) helpButton();
    watchFlags();
    auto(); checklist();
    addEventListener('hashchange', () => { if (T) close(false); setTimeout(() => { auto(); checklist(); }, 400); });
    const sh = DESK && $('#shell'); if (sh) new MutationObserver(() => { if (!sh.hidden) setTimeout(() => { auto(); checklist(); }, 400); else if (ckBox) ckBox.hidden = true; }).observe(sh, { attributes: true, attributeFilter: ['hidden'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.BotanicaTour = { start: k => start(k || keyNow(), { manual: true }), close: () => close(true), get running(){ return T ? { key: T.key, i: T.i, n: T.steps.length, step: T.steps[T.i] } : null; },
    reset(){ try { localStorage.removeItem(KEY()); } catch (e) {} }, steps: k => { const t = tourFor(k || keyNow()); return t ? t.steps.filter(allowed).map(s => s.title) : []; }, checklist, checks };
})();
