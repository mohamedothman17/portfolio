/* Salon Botanica: partner links and the Share button.
   window.BotanicaPartners = { list(), save(p), link(p), tally(p, data), current() }
   Public pages (loaded by site.js): remembers a partner link for this visit, notes the booking or shop order it leads to, and adds a Share button
     on product, offer, course and stylist pages.
   Dashboard (partners.html): add partners, copy links, see what each one brought in, mark commission as paid. It moves no money.
   Rules: commission counts only after the visit happened, or 14 days after a paid shop order. A friend's referral code wins over a partner link.
     Partners never earn on their own booking. By default only a client's first booking counts.
   Privacy: the link is kept until the tab closes. It is kept for 30 days only if the visitor said yes to marketing cookies.
   Data (this browser): botanica.partners.v1. LIVE: needs its own tables and server checks, not written yet, so nothing is recorded in live mode. */
(function(){
  'use strict';
  if (window.BotanicaPartners) return;
  const KEY = 'botanica.partners.v1', MINE = 'botanica.partner.link', DAY = 864e5;
  const desk = document.body.classList.contains('dash'), page = document.body.dataset.page || '';
  const api = () => window.SBAPI, live = () => !!(api() && api().mode === 'supabase');
  const read = (k, d, s) => { try { const v = JSON.parse((s || localStorage).getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v, s) => { try { (s || localStorage).setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = n => '€' + (Math.round(n * 100) / 100).toFixed(2), r2 = n => Math.round(n * 100) / 100, low = s => String(s || '').trim().toLowerCase();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), today = () => iso(new Date());
  const uid = p => p + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');
  const clean = c => String(c || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  const PAGES = { 'book.html': 'Booking page', 'index.html': 'Home page', 'shop.html': 'Shop', 'academy.html': 'Academy' };
  const KINDS = ['Creator', 'Local business', 'Client', 'Other'];

  const load = () => Object.assign({ v: 1, newOnly: true, partners: [], sales: [], hits: {}, seeded: false }, read(KEY, {}));
  const put = s => write(KEY, s);
  const byCode = (s, c) => s.partners.find(p => p.code === c && p.on);
  function link(p){ const u = new URL(PAGES[p.to] ? p.to : 'book.html', location.href); u.search = ''; u.hash = ''; u.searchParams.set('p', p.code); return u.href; }

  /* ---------------- public: remember the link ---------------- */
  const marketing = () => { const c = read('botanica.consent', {}); return !!(c && c.marketing) && !(navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true); };
  function current(){ const a = read(MINE, null, sessionStorage) || read(MINE, null); return a && a.c && Date.now() - a.t < 30 * DAY ? a.c : ''; }
  function arrive(){
    const q = new URLSearchParams(location.search), c = clean(q.get('p')); if (!q.has('p')) return;
    q.delete('p'); history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);   // so a shared address never carries someone's link
    const s = load(); if (live() || !byCode(s, c)) return;
    if (current() !== c){ s.hits[c] = (s.hits[c] || 0) + 1; put(s); }
    write(MINE, { c, t: Date.now() }, sessionStorage); keep();
  }
  function keep(){ const a = read(MINE, null, sessionStorage); if (marketing()){ if (a) write(MINE, a); } else try { localStorage.removeItem(MINE); } catch (e) {} }
  function note(x){ const s = load(), p = byCode(s, current()); if (!p || live() || s.sales.some(z => z.kind === x.kind && z.ref === x.ref)) return; if (p.email && low(p.email) === low(x.email)) return; delete x.email;
    s.sales.push(Object.assign({ id: uid('s_'), partner: p.id, at: today(), rate: p.rate, mode: p.mode }, x)); put(s); }
  function watch(){
    const A = api(), make = A.createBooking;
    A.createBooking = async function(b){
      const r = await make.apply(A, arguments);
      try { if (current()){ const all = await A.list('bookings'); note({ kind: 'booking', ref: r.id, email: b.email, first: !all.some(x => x.clientId === r.clientId && x.id !== r.id) }); } } catch (e) {}
      return r;
    };
    addEventListener('botanica:shoporder', e => { const o = read('botanica.shop.orders', []).find(x => x.no === e.detail.no) || {}; note({ kind: 'shop', ref: e.detail.no, email: o.email, first: true }); });
  }

  /* ---------------- public: the Share button ---------------- */
  const SPOT = [['#shBuy', 'after'], ['.of-page .of-buy', 'after'], ['#cGo', 'after'], ['.stylist-hero .role', 'after']];
  const IC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v9h14v-9h-1"/></svg>';
  function address(){ const u = new URL(location.href), keepQ = u.searchParams.get('id'); u.search = ''; u.hash = ''; if (keepQ) u.searchParams.set('id', keepQ); return u.href; }
  const what = () => { const h = document.querySelector('main h1'); return (h ? h.textContent.trim().replace(/\s+/g, ' ') + ', ' : '') + 'Salon Botanica in Swords'; };
  function shareBtn(){
    for (const [sel] of SPOT){ const at = document.querySelector(sel); if (!at) continue; if (document.querySelector('.bp-share')) return;
      const d = document.createElement('div'); d.className = 'bp-share'; d.innerHTML = `<button type="button" aria-expanded="false">${IC}<span>Share</span></button><span class="bp-say" role="status"></span>`; at.insertAdjacentElement('afterend', d); return; }
  }
  function shut(focus){ const m = document.querySelector('.bp-menu'); if (!m) return; const b = m.parentNode.querySelector('button'); m.remove(); b.setAttribute('aria-expanded', 'false'); if (focus) b.focus(); }
  async function copy(t){ try { await navigator.clipboard.writeText(t); return true; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (er) {} a.remove(); return ok; } }
  async function onShare(e){
    const box = e.target.closest('.bp-share'); if (!box) return shut();
    const say = box.querySelector('.bp-say'), url = address(), text = what();
    if (e.target.closest('[data-bpcopy]')){ const ok = await copy(url); shut(true); say.textContent = ok ? 'Link copied.' : url; return; }
    if (e.target.closest('.bp-menu')) return void setTimeout(shut, 50);
    if (!e.target.closest('button')) return; say.textContent = '';
    if (navigator.share && matchMedia('(pointer:coarse)').matches){ try { await navigator.share({ title: text, text, url }); } catch (er) {} return; }
    if (box.querySelector('.bp-menu')) return shut(true);
    const q = encodeURIComponent, m = document.createElement('div'); m.className = 'bp-menu';
    m.innerHTML = `<button type="button" data-bpcopy>Copy link</button><a target="_blank" rel="noopener" href="https://wa.me/?text=${q(text + ' ' + url)}">WhatsApp</a><a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${q(url)}">Facebook</a><a href="mailto:?subject=${q(text)}&body=${q(url)}">Email</a>`;
    box.appendChild(m); box.querySelector('button').setAttribute('aria-expanded', 'true'); m.querySelector('button').focus();
  }

  /* ---------------- the sums ----------------
     data = { bookings, orders, friends:Set of booking ids that carry a friend's code } */
  function saleState(s, x, data){
    const amt = base => r2(x.mode === 'fixed' ? Math.min(x.rate, base) : base * x.rate / 100);
    if (x.kind === 'booking'){
      const b = data.bookings.find(k => k.id === x.ref); if (!b) return { st: 'none', why: 'Booking removed', base: 0, com: 0 };
      const base = +b.price || 0;
      if (b.status === 'cancelled' || b.status === 'no-show') return { st: 'none', why: b.status === 'cancelled' ? 'Cancelled' : 'Did not come', base, com: 0 };
      if (data.friends.has(b.id)) return { st: 'none', why: 'Used a friend’s code', base, com: 0 };
      if (s.newOnly && !x.first) return { st: 'none', why: 'Already a client', base, com: 0 };
      return b.status === 'done' ? { st: 'owed', why: 'Visit done', base, com: amt(base) } : { st: 'wait', why: 'Visit on ' + b.date, base, com: amt(base) };
    }
    const o = data.orders.find(k => k.no === x.ref); if (!o) return { st: 'none', why: 'Order removed', base: 0, com: 0 };
    const base = Math.max(0, (+o.total || 0) - (+o.fee || 0));
    if (o.status === 'refunded' || o.status === 'cancelled') return { st: 'none', why: o.status === 'refunded' ? 'Refunded' : 'Cancelled', base, com: 0 };
    const due = iso(new Date(new Date(o.d + 'T12:00').getTime() + 14 * DAY));
    return o.paid && due <= today() ? { st: 'owed', why: 'Return time over', base, com: amt(base) } : { st: 'wait', why: o.paid ? 'Can be returned until ' + due : 'Not paid yet', base, com: amt(base) };
  }
  function tally(p, data, s){
    s = s || load(); const t = { visits: s.hits[p.code] || 0, n: 0, sales: 0, wait: 0, owed: 0, paid: 0, rows: [] };
    s.sales.filter(x => x.partner === p.id).forEach(x => {
      const r = x.paid != null ? { st: 'paid', why: 'Paid ' + x.paidOn, base: x.base, com: x.paid } : saleState(s, x, data);
      if (r.st !== 'none'){ t.n++; t.sales += r.base; t[r.st] += r.com; } t.rows.push(Object.assign({ x }, r));
    }); return t;
  }
  async function gather(){ const crm = read('botanica.crm.v1', {}) || {}; return { bookings: await api().list('bookings'), orders: read('botanica.shop.orders', []), friends: new Set((crm.referrals || []).map(r => r.bookingId).filter(Boolean)) }; }
  function save(p){
    const s = load(), old = s.partners.find(x => x.id === p.id); p.code = clean(p.code) || window.BotanicaCode.make().slice(0, 9); p.name = String(p.name || '').trim();
    if (!p.name) throw new Error('Write the partner’s name.'); if (p.code.length < 3) throw new Error('The link word needs at least 3 letters or numbers.');
    if (s.partners.some(x => x.code === p.code && x.id !== p.id)) throw new Error('Another partner already has that link word.');
    if (!(p.rate > 0) || p.rate > (p.mode === 'fixed' ? 500 : 50)) throw new Error(p.mode === 'fixed' ? 'Type an amount up to €500.' : 'Type a percentage up to 50.');
    if (old){ if (old.code !== p.code && s.hits[old.code]){ s.hits[p.code] = (s.hits[p.code] || 0) + s.hits[old.code]; delete s.hits[old.code]; } Object.assign(old, p); } else s.partners.push(Object.assign({ id: uid('p_'), on: true, created: today() }, p));
    if (!put(s)) throw new Error('This browser could not save it.'); return s;
  }

  /* ---------------- dashboard ---------------- */
  const can = a => !window.BotanicaRoles || BotanicaRoles.can('members', a);
  let D = null, edit = null, openId = '';
  const toast = m => { const t = document.getElementById('cmsToast'); if (!t) return; t.textContent = m; t.classList.add('on', 'show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on', 'show'), 3200); };
  function seed(){ // two sample partners on the demo's own sample visits, so the page can be read. Each is marked as a sample.
    const s = load(); if (s.seeded || live()) return; s.seeded = true;
    if (!s.partners.length){
      const a = { id: 'p_s1', name: 'Local photographer', kind: 'Local business', email: '', code: 'PHOTO', to: 'book.html', mode: 'pct', rate: 10, on: true, sample: true, created: today() }, b = { id: 'p_s2', name: 'Hair creator', kind: 'Creator', email: '', code: 'HAIRTALK', to: 'book.html', mode: 'fixed', rate: 8, on: true, sample: true, created: today() };
      s.partners.push(a, b); s.hits.PHOTO = 34; s.hits.HAIRTALK = 81;
      const done = D.bookings.filter(x => x.status === 'done' && !D.friends.has(x.id)).slice(-5), next = D.bookings.filter(x => x.status === 'booked' && x.date > today()).slice(0, 2);
      [...done, ...next].forEach((x, i) => { const p = i % 2 ? a : b; s.sales.push({ id: uid('s_'), partner: p.id, kind: 'booking', ref: x.id, at: x.created || x.date, rate: p.rate, mode: p.mode, first: true, sample: true }); });
    } put(s);
  }
  const deal = p => p.mode === 'fixed' ? eur(p.rate) + ' each' : p.rate + '%';
  const letter = p => `Hi ${p.name}, here is your own Salon Botanica link: ${link(p)}\n\nYou earn ${p.mode === 'fixed' ? eur(p.rate) + ' for every' : p.rate + '% of every'} ${load().newOnly ? 'first booking by a new client' : 'booking'}, and every shop order, made through it. We pay you after the visit has happened. When you post the link, please say it is an ad (#ad).`;
  function form(p){
    const n = !p.id; return `<form id="ptForm" class="pt-form" novalidate><h3>${n ? 'New partner' : 'Change ' + esc(p.name)}</h3><div class="pt-grid">
      <label>Name<input name="name" required maxlength="80" value="${esc(p.name)}"></label>
      <label>Who they are<select name="kind">${KINDS.map(k => `<option ${k === p.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label>Their email <small>so they never earn on their own booking</small><input name="email" type="email" maxlength="120" value="${esc(p.email)}"></label>
      <label>Link word <small>leave empty and we make one</small><input name="code" maxlength="20" value="${esc(p.code)}" autocapitalize="characters" spellcheck="false"></label>
      <label>The link opens<select name="to">${Object.keys(PAGES).map(k => `<option value="${k}" ${k === p.to ? 'selected' : ''}>${PAGES[k]}</option>`).join('')}</select></label>
      <div class="pt-pay"><label>They earn<input name="rate" type="number" min="0" step="any" inputmode="decimal" value="${esc(p.rate)}"></label><label>Paid as<select name="mode"><option value="pct" ${p.mode === 'pct' ? 'selected' : ''}>% of the sale</option><option value="fixed" ${p.mode === 'fixed' ? 'selected' : ''}>€ each sale</option></select></label></div></div>
      <p class="pt-err" role="alert"></p><div class="cap-acts"><button class="dbtn pri" type="submit">${n ? 'Add partner' : 'Save'}</button><button class="dbtn" type="button" data-pt="close">Cancel</button></div></form>`;
  }
  const NAME = { owed: 'To pay', wait: 'Waiting', paid: 'Paid', none: 'No commission' };
  function draw(){
    const s = load(), ed = can('edit') && !live(), T = s.partners.map(p => [p, tally(p, D, s)]), sum = k => T.reduce((n, t) => n + t[1][k], 0), v = document.getElementById('view');
    v.innerHTML = `<div class="cap pt"><section class="cap-sec first"><h2>${sum('owed') ? eur(sum('owed')) + ' to pay partners' : 'Nothing to pay partners today'}</h2>
      <p>Give someone their own link. When a new client books or buys through it, they earn a share, but only after the visit has happened.</p>${live() ? '<p><b>Partner links are not switched on for the live site yet.</b></p>' : ''}
      <dl class="pt-nums">${[['Link visits', sum('visits')], ['Bookings and orders', sum('n')], ['Sales they brought', eur(sum('sales'))], ['Waiting', eur(sum('wait'))], ['Paid so far', eur(sum('paid'))]].map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')}</dl>
      ${ed ? (edit ? form(edit) : '<div class="cap-acts"><button class="dbtn pri" data-pt="new">Add a partner</button></div>') : ''}</section>
      <section class="cap-sec"><h2>Partners</h2>${T.length ? `<ul class="pt-list">${T.map(([p, t]) => `<li class="${p.on ? '' : 'off'}"><div class="pt-top"><div><h3>${esc(p.name)}${p.sample ? ' <small>sample</small>' : ''}${p.on ? '' : ' <small>paused</small>'}</h3><p>${esc(p.kind)}, earns ${deal(p)}. ${t.visits} ${t.visits === 1 ? 'visit' : 'visits'}, ${t.n} ${t.n === 1 ? 'sale' : 'sales'} worth ${eur(t.sales)}.</p></div><b class="pt-owe">${eur(t.owed)}<small>to pay</small></b></div>
        <code class="pt-link">${esc(link(p))}</code><div class="cap-acts">${p.on ? `<button class="dbtn pri" data-pt="copy" data-id="${p.id}">Copy link</button><a class="dbtn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(letter(p))}">Send on WhatsApp</a>` : ''}${ed && t.owed ? `<button class="dbtn" data-pt="pay" data-id="${p.id}">Mark ${eur(t.owed)} as paid</button>` : ''}${ed ? `<button class="dbtn" data-pt="edit" data-id="${p.id}">Change</button><button class="dbtn" data-pt="pause" data-id="${p.id}">${p.on ? 'Pause' : 'Turn on'}</button>` : ''}</div>
        ${t.rows.length ? `<details data-id="${p.id}" ${openId === p.id ? 'open' : ''}><summary>What came through this link</summary><div class="pt-scroll"><table class="cap-sum"><thead><tr><th>From</th><th>State</th><td>Sale</td><td>Earns</td></tr></thead><tbody>${t.rows.slice().reverse().map(r => `<tr><th>${r.x.kind === 'shop' ? 'Shop order ' + esc(r.x.ref) : 'Booking'}</th><th>${NAME[r.st]}<small>${esc(r.why)}</small></th><td>${eur(r.base)}</td><td>${eur(r.com)}${r.st === 'paid' && ed ? ` <button class="pt-undo" data-pt="undo" data-id="${r.x.id}">Undo</button>` : ''}</td></tr>`).join('')}</tbody></table></div></details>` : ''}</li>`).join('')}</ul>` : '<p>No partners yet.</p>'}</section>
      <section class="cap-sec"><h2>The rules</h2><label class="check"><input type="checkbox" id="ptNew" ${s.newOnly ? 'checked' : ''} ${ed ? '' : 'disabled'}> <span>Pay only for a client’s first booking</span></label>
      <ul class="pt-rules"><li>A cancelled visit, a no-show or a refund earns nothing.</li><li>Shop orders count 14 days after they are placed, without postage.</li><li>If the client used a friend’s code, the friend gets the reward, not the partner.</li><li>The link is remembered until the tab closes, or for 30 days if the visitor accepts marketing cookies.</li><li>Booking sums use the price on the booking, not the final bill.</li><li>This page keeps count. You pay the partner yourself.</li></ul></section></div>`;
  }
  async function refresh(){ D = await gather(); draw(); }
  async function onDesk(e){
    const b = e.target.closest('[data-pt]'); if (!b) return; const k = b.dataset.pt, s = load(), p = s.partners.find(x => x.id === b.dataset.id);
    if (k === 'copy') return toast(await copy(link(p)) ? 'Link copied.' : link(p));
    if (!can('edit') || live()) return;
    if (k === 'new') edit = { name: '', kind: 'Creator', email: '', code: '', to: 'book.html', mode: 'pct', rate: 10 };
    else if (k === 'edit') edit = Object.assign({}, p);
    else if (k === 'close') edit = null;
    else if (k === 'pause'){ p.on = !p.on; put(s); toast(p.on ? 'The link works again.' : 'Paused. New visits through this link do not count.'); }
    else if (k === 'pay'){ D = await gather(); const t = tally(p, D, s); t.rows.filter(r => r.st === 'owed').forEach(r => { r.x.paid = r.com; r.x.base = r.base; r.x.paidOn = today(); }); put(s); openId = p.id; toast(eur(t.owed) + ' marked as paid.'); }
    else if (k === 'undo'){ const x = s.sales.find(z => z.id === b.dataset.id); delete x.paid; delete x.base; delete x.paidOn; openId = x.partner; put(s); toast('Back on the list to pay.'); }
    await refresh(); const f = edit && document.querySelector('#ptForm input'); if (f){ f.closest('form').scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); }
  }
  async function bootDesk(){
    document.addEventListener('click', onDesk);
    document.addEventListener('change', e => { if (e.target.id === 'ptNew' && can('edit')){ const s = load(); s.newOnly = e.target.checked; put(s); refresh(); } });
    document.addEventListener('submit', async e => { if (e.target.id !== 'ptForm') return; e.preventDefault(); const f = new FormData(e.target), p = Object.assign({}, edit.id ? { id: edit.id } : {}, Object.fromEntries(['name', 'kind', 'email', 'code', 'to', 'mode'].map(k => [k, String(f.get(k) || '').trim()])), { rate: +f.get('rate') });
      if (p.email && !/^\S+@\S+\.\S+$/.test(p.email)) return void (e.target.querySelector('.pt-err').textContent = 'Check the email address.');
      try { save(p); edit = null; toast('Saved.'); await refresh(); } catch (er) { e.target.querySelector('.pt-err').textContent = er.message; } });
    addEventListener('storage', e => { if (!edit && [KEY, 'sb-demo-v1', 'botanica.shop.orders'].includes(e.key)) refresh(); });
    D = await gather(); seed(); draw();
  }

  async function boot(){
    for (let i = 0; !window.SBAPI && i < 200; i++) await new Promise(r => setTimeout(r, 25)); if (!api()) return;
    if (desk){ if (page === 'partners') await bootDesk(); return; }
    arrive(); watch(); addEventListener('botanica:consent', keep);
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/partners.css'; document.head.appendChild(l);
    document.addEventListener('click', onShare); document.addEventListener('keydown', e => { if (e.key === 'Escape') shut(true); });
    const main = document.querySelector('main'); let q = 0; if (main) new MutationObserver(() => { clearTimeout(q); q = setTimeout(shareBtn, 80); }).observe(main, { childList: true, subtree: true }); shareBtn();
  }
  window.BotanicaPartners = { list: () => load().partners, save, link, tally, current, address };
  boot();
})();
