/* Salon Botanica notification centre for both apps. Loaded by assets/app.js (same localhost rule applies).
   It is NOT a second rules engine: it watches the demo data (sb-demo-v1, the CRM, shop, inbox) and respects the switches in the
   existing Notifications page (localStorage "botanica.notify.v1", assets/mod-notify.js). It sends nothing to anyone.
   Demo: a note can only appear while a tab or the app is open. With the site closed, real delivery needs a server (supabase/app-push.sql).
   Store: "botanica.app.notify.v1". Lock-screen text never carries surnames, message text, colour formulas or health details. */
(function(){
  'use strict';
  if (window.BotanicaBell) return;
  const APP = window.BotanicaApp; if (!APP) return;
  const ROOT = APP.root, desk = APP.desk, page = APP.page, aud = desk ? 'desk' : 'client';
  const KEY = 'botanica.app.notify.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const hm = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const day = s => new Date(s + 'T12:00:00').toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });
  const first = n => String(n || '').trim().split(/\s+/)[0] || 'A client';
  const mins = t => +String(t).slice(0, 2) * 60 + +String(t).slice(3, 5);

  /* ---------- switches ---------- */
  const TYPES = {
    client: [['reminder', 'Reminder the day before a visit', true], ['waitlist', 'A time opened and you are on the waitlist', true], ['colour', 'You are due for your colour', false],
      ['order', 'Your order is ready to collect', true], ['course', 'Your course is about to start', true], ['dates', 'New course dates', true], ['offers', 'Offers from the salon (marketing)', false]],
    desk: [['booked', 'New booking', true], ['cancelled', 'Cancelled booking', true], ['message', 'A client sent a message', true], ['stock', 'Low stock', true], ['full', 'A day is fully booked', true],
      ['summary', 'Daily summary', true], ['team', 'Team messages and cover', true], ['weekly', 'Monday: your week', true]]
  };
  const BY_ROLE = { owner: null, manager: null, receptionist: ['booked', 'cancelled', 'message', 'full', 'stock', 'team'], senior: ['booked', 'cancelled', 'full', 'team'], junior: ['booked', 'cancelled', 'team'],
    academy: ['booked', 'cancelled', 'team'], marketing: ['message', 'team'], accountant: ['summary', 'team'] };
  // the switches in the existing Notifications page also count here
  const ENGINE = { reminder: 'r24', waitlist: 'waitlist', colour: 'overdue' };
  const engineOn = t => { const n = J('botanica.notify.v1', null); return !ENGINE[t] || !n || !n.triggers || !n.triggers[ENGINE[t]] || n.triggers[ENGINE[t]].on !== false; };

  function me(){
    const r = J('botanica.roles.v1', null), u = r && (r.users.find(x => x.id === r.current) || r.users[0]);
    return u ? { id: u.id, name: u.name, role: u.role, staffId: u.staffId || '' } : { id: 'u-owner', name: 'Emma Sophie', role: 'owner', staffId: 'emma-sophie' };
  }
  const types = () => TYPES[aud].filter(t => aud === 'client' || !BY_ROLE[me().role] || BY_ROLE[me().role].includes(t[0]));
  function member(){ const s = J('botanica.member.session', null); return s ? J('botanica.member.members', []).find(m => m.id === s.memberId) || null : null; }
  const myClientId = () => (member() || {}).clientId || J('botanica.app.myclient', '') || '';

  /* ---------- store ---------- */
  function load(){
    const s = J(KEY, null) || {};
    s.items = s.items || []; s.seen = s.seen || {}; s.prefs = s.prefs || {}; s.sent = s.sent || []; s.ask = s.ask || {};
    ['client', 'desk'].forEach(a => {
      const p = s.prefs[a] = Object.assign({ off: false, notToday: '', quiet: null, types: {} }, s.prefs[a]);
      TYPES[a].forEach(t => { if (p.types[t[0]] === undefined) p.types[t[0]] = t[2]; });
    });
    return s;
  }
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
  const locked = fn => navigator.locks ? navigator.locks.request('botanica-notify', fn) : Promise.resolve(fn());
  const quietOf = s => s.prefs[aud].quiet || (J('botanica.notify.v1', {}) || {}).quiet || { on: true, from: '21:00', to: '08:00' };
  const inQuiet = q => { if (!q.on) return false; const a = mins(q.from), b = mins(q.to), n = mins(hm()); return a > b ? (n >= a || n < b) : (n >= a && n < b); };

  // add once; the same id again replaces the older note
  function add(s, n){
    const old = s.items.find(x => x.id === n.id);
    if (old && old.body === n.body) return false;
    if (old) s.items.splice(s.items.indexOf(old), 1);
    if (!desk && n.userId === undefined) n.userId = myClientId();   // another person signing in here does not see it
    s.items.unshift(Object.assign({ aud: desk ? 'desk' : 'client', at: Date.now(), read: false, urgent: false, fired: false, to: '' }, n, { title: String(n.title).slice(0, 60), body: String(n.body || '').slice(0, 140) }));
    s.items.length = Math.min(s.items.length, 80);
    return true;
  }
  // links are always a path inside this site
  const safe = u => /^[a-z0-9-]+\.html([?#][\w=&#%.-]*)?$/i.test(u || '') ? u : (desk ? 'dashboard.html' : 'account.html');

  /* ---------- what happened ---------- */
  function scanDesk(s){
    const db = J('sb-demo-v1', null); if (!db) return;
    const S = s.seen, who = me(), client = id => db.clients.find(c => c.id === id) || {}, svc = id => (db.services.find(x => x.id === id) || {}).name || 'appointment';
    const bookings = db.bookings.filter(b => !b.sample);
    const base = !S.bookings; S.bookings = S.bookings || {};
    bookings.forEach(b => {
      const was = S.bookings[b.id]; S.bookings[b.id] = b.status;
      if (base || was === b.status) return;
      const type = !was && b.status === 'booked' ? 'booked' : b.status === 'cancelled' && was ? 'cancelled' : null;
      if (!type) return;
      add(s, { id: type + ':' + b.id, type, urgent: b.date === today(), staffId: b.staffId, title: type === 'booked' ? 'New booking' : 'Booking cancelled',
        body: first(client(b.clientId).name) + ', ' + day(b.date) + ' at ' + b.start + ', ' + svc(b.serviceId), url: 'dashboard.html?app=1#calendar' });
    });
    const threads = J('botanica.inbox.threads', null);
    if (threads){
      const b2 = !S.threads; S.threads = S.threads || {};
      threads.forEach(t => {
        const last = (t.messages || []).filter(m => m.dir === 'in').reduce((a, m) => Math.max(a, m.ts || 0), 0), was = S.threads[t.id];
        S.threads[t.id] = last;
        if (b2 || !last || last <= (was || 0) || (was === undefined && t.sample)) return;
        add(s, { id: 'message:' + t.id, type: 'message', title: 'New client message', body: 'From ' + first(t.name) + '. Open the inbox to read it.', url: 'inbox.html?app=1#inbox' });
      });
    }
    const shop = J('botanica.shop.v1', null);
    if (shop){
      const b3 = !S.low; S.low = S.low || {};
      shop.products.forEach(p => (p.variants || []).forEach(v => {
        if (v.dig || !(+v.min)) return;
        const low = +v.stock <= +v.min;
        if (!b3 && low && !S.low[v.id]) add(s, { id: 'stock:' + v.id, type: 'stock', title: 'Low stock', body: p.name + ' ' + v.size + ': ' + Math.max(0, +v.stock) + ' left.', url: 'products.html?app=1' });
        S.low[v.id] = low;
      }));
    }
    // fully booked days, next two weeks, worked out from the diary
    const short = Math.min(...db.services.filter(x => x.active !== false && x.cat !== 'addons').map(x => Math.max(15, x.duration)));
    const b4 = !S.full; S.full = S.full || {};
    for (let i = 0; i < 14; i++){
      const d = addDays(today(), i), key = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(d + 'T12:00:00').getDay()];
      const hours = db.settings.hours && db.settings.hours[key], shut = !hours || (db.settings.closures || []).some(c => c.date === d);
      if (shut) continue;
      let working = 0, free = false;
      db.staff.filter(p => p.active !== false).forEach(p => {
        const own = p.hours && p.hours[key]; if (!own || (db.timeOff || []).some(t => t.staffId === p.id && d >= t.from && d <= t.to)) return;
        const from = Math.max(mins(hours[0]), mins(own[0])), to = Math.min(mins(hours[1]), mins(own[1])); if (to <= from) return;
        working++;
        const busy = db.bookings.filter(b => b.date === d && b.staffId === p.id && b.status !== 'cancelled' && b.status !== 'no-show').map(b => [mins(b.start), mins(b.start) + b.duration]).sort((a, b) => a[0] - b[0]);
        let at = from; busy.forEach(([a, z]) => { if (a - at >= short) free = true; at = Math.max(at, z); }); if (to - at >= short) free = true;
      });
      const full = working > 0 && !free;
      if (!b4 && full && !S.full[d]) add(s, { id: 'full:' + d, type: 'full', urgent: d === today(), title: 'Fully booked', body: day(d) + ' has no room left. The waitlist is the place to look next.', url: 'crm.html?app=1#waitlist' });
      S.full[d] = full;
    }
    if (hm() >= '08:00'){
      const t = today(), live = db.bookings.filter(b => b.status !== 'cancelled'), n = d => live.filter(b => b.date === d).length;
      add(s, { id: 'summary:' + t + ':' + who.id, userId: who.id, type: 'summary', title: 'Today at the salon', body: n(t) + ' bookings today, ' + n(addDays(t, 1)) + ' tomorrow.', url: 'dashboard.html?app=1#overview' });
      if (new Date().getDay() === 1) add(s, { id: 'weekly:' + t, type: 'weekly', title: 'Your week is ready', body: 'What changed last week, and one thing to decide.', url: 'staffroom.html?app=1#week' });
    }
  }
  function scanClient(s){
    const db = J('sb-demo-v1', null); if (!db) return;
    const cid = myClientId(), S = s.seen, m = member(), email = String((m && m.email) || '').toLowerCase();
    const svc = id => db.services.find(x => x.id === id) || {}, stylist = id => (db.staff.find(x => x.id === id) || {}).name || 'the salon';
    if (cid){
      const mine = db.bookings.filter(b => b.clientId === cid && !b.sample);
      mine.filter(b => b.date === addDays(today(), 1) && b.status === 'booked').forEach(b => add(s, { id: 'reminder:' + b.id, type: 'reminder', title: 'Your visit is tomorrow', body: b.start + ' with ' + stylist(b.staffId) + '. Call 01 559 0783 to change it.', url: 'account.html?app=1' }));
      const done = db.bookings.filter(b => b.clientId === cid && b.status === 'done' && /^(colour|balayage)$/.test(svc(b.serviceId).cat || '')).sort((a, b) => a.date < b.date ? 1 : -1)[0];
      const coming = mine.some(b => b.date >= today() && b.status === 'booked');
      if (done && !coming && done.date <= addDays(today(), -42)) add(s, { id: 'colour:' + done.id, type: 'colour', title: 'Due for your colour?', body: 'It has been over six weeks since your last visit. Pick a time when it suits.', url: 'book.html?app=1#book' });
      const crm = J('botanica.crm.v1', null);
      ((crm && crm.outbox) || []).filter(n => n.kind === 'waitlist' && n.clientId === cid).forEach(n => add(s, { id: 'waitlist:' + n.id, type: 'waitlist', title: 'A time has opened', body: 'You are on the waitlist and a slot is free. The salon will confirm it with you.', url: 'book.html?app=1#book' }));
    }
    if (email){
      J('botanica.shop.orders', []).filter(o => o.status === 'ready' && String(o.email || '').toLowerCase() === email).forEach(o => add(s, { id: 'order:' + o.no, type: 'order', title: 'Your order is ready', body: 'Order ' + o.no + (o.method === 'collect' ? ' can be collected at the salon.' : ' is ready.'), url: 'account.html?app=1' }));
      (db.enrolments || []).filter(e => String(e.email || '').toLowerCase() === email && e.status !== 'declined' && e.status !== 'cancelled').forEach(e => {
        const x = (db.sessions || []).find(y => y.id === e.sessionId);
        if (x && x.date >= today() && x.date <= addDays(today(), 3)) add(s, { id: 'course:' + x.id, type: 'course', title: 'Your course starts soon', body: day(x.date) + (x.start ? ' at ' + x.start : '') + '.', url: 'academy.html?app=1' });
      });
    }
    const ids = (db.sessions || []).map(x => x.id), base = !S.sessions;
    if (!base) (db.sessions || []).filter(x => !S.sessions.includes(x.id) && x.date > today()).forEach(x => add(s, { id: 'dates:' + x.id, type: 'dates', title: 'New course date', body: (x.title || 'Academy course') + ', ' + day(x.date) + '.', url: 'academy.html?app=1' }));
    S.sessions = ids;
  }
  // team messages and cover notes are written by staffroom.js into its own store
  function scanTeam(s){
    const t = J('botanica.app.team.v1', null); if (!t) return;
    const who = me();
    (t.messages || []).filter(m => m.to.includes(who.id) && m.from !== who.id && !(m.read || {})[who.id]).forEach(m => add(s, { id: 'team:' + m.id + ':' + who.id, userId: who.id, type: 'team', at: m.at, title: 'Message from ' + first(m.fromName), body: 'Open Team to read and answer.', url: 'staffroom.html?app=1#messages' }));
    (t.cover || []).filter(c => c.to === who.id).forEach(c => add(s, { id: 'cover:' + c.bookingId, userId: who.id, type: 'team', urgent: c.date === today(), at: c.at, title: 'You are taking an appointment', body: c.client + ', ' + day(c.date) + ' at ' + c.start + ', ' + c.service, url: 'dashboard.html?app=1#calendar' }));
  }

  // what this person may see
  function visible(s){
    const who = me(), allowed = types().map(t => t[0]), p = s.prefs[aud];
    return s.items.filter(n => n.aud === aud && allowed.includes(n.type) && (desk || !n.userId || n.userId === myClientId()) && p.types[n.type] !== false && (!desk || !n.staffId || !['senior', 'junior', 'academy'].includes(who.role) || n.staffId === who.staffId)
      && (!desk || !(n.type === 'team' || n.type === 'summary') || n.userId === undefined || n.userId === who.id));
  }

  /* ---------- rhythm: what may pop up now ---------- */
  // Urgent (today's bookings and absences): at once. Everything else: at most 3 a day, 2 hours apart, one per subject a day.
  // Quiet hours and "Not today" hold the rest back. "Turn everything off" stops all.
  function due(s){
    const p = s.prefs[aud]; if (p.off) return [];
    const list = visible(s).filter(n => !n.fired && !n.read && Date.now() - n.at < 864e5);
    const out = list.filter(n => n.urgent);
    if (p.notToday === today() || inQuiet(quietOf(s))) return out;
    s.sent = s.sent.filter(x => x.day === today());
    const mine = s.sent.filter(x => x.aud === aud), last = mine.reduce((a, x) => Math.max(a, x.at), 0);
    if (mine.length >= 3 || Date.now() - last < 2 * 3600e3) return out;
    const order = ['reminder', 'waitlist', 'booked', 'cancelled', 'message', 'team', 'order', 'full', 'course', 'weekly', 'stock', 'summary', 'colour', 'dates'];
    const next = list.filter(n => !n.urgent && !mine.some(x => x.type === n.type)).sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type))[0];
    if (next){ out.push(next); s.sent.push({ day: today(), at: Date.now(), aud, type: next.type }); }
    return out;
  }
  const granted = () => 'Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator;
  async function fire(n, label){
    const r = await navigator.serviceWorker.ready;
    await r.showNotification(label + ': ' + n.title, { body: n.body, tag: 'botanica-' + n.id, icon: new URL('assets/pwa/' + aud + '-192.png', ROOT).href, badge: new URL('assets/pwa/badge-96.png', ROOT).href,
      data: { url: safe(n.url), type: n.type, aud }, actions: [{ action: 'stop', title: 'Stop these' }] });
  }
  async function stops(){  // "Stop these" was tapped on a notification while no page was listening
    if (!window.caches) return;
    const name = 'botanica|' + ROOT.href + '|keep', c = await caches.open(name), k = new URL('stopped.json', ROOT).href, r = await c.match(k);
    if (!r) return;
    const list = await r.json().catch(() => []); await c.delete(k);
    await locked(() => { const s = load(); list.forEach(x => { if (s.prefs[x.aud]) s.prefs[x.aud].types[x.type] = false; }); save(s); });
  }

  let running = false;
  async function scan(){
    if (running) return; running = true;
    try {
      let pop = [];
      await locked(() => {
        const s = load();
        if (desk){ if (!signedIn()) return; scanDesk(s); scanTeam(s); } else scanClient(s);
        if (granted()){ pop = due(s); pop.forEach(n => n.fired = true); }
        save(s);
      });
      for (const n of pop) await fire(n, 'Demo').catch(() => {});
      draw(); ask();
    } finally { running = false; }
  }

  /* ---------- bell and centre ---------- */
  const signedIn = () => { try { return sessionStorage.getItem('sb-dash') === '1'; } catch (e) { return false; } };
  const known = s => desk ? signedIn() : (!!member() || !!myClientId() || APP.standalone || visible(s).length > 0);
  let bell = null, dlg = null, tab = 'list';
  const BELL = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
  function draw(){
    const s = load();
    if (!known(s) || page === 'pay'){ if (bell) bell.remove(); return; }
    if (!bell){ bell = el('button', 'nc-bell', BELL + '<span class="nc-count" hidden></span>'); bell.type = 'button'; bell.addEventListener('click', open); }
    const mob = $('.dash-mob'), top = $('.dash-top'), nav = $('.pill-nav');
    const host = desk ? (mob && getComputedStyle(mob).display !== 'none' ? mob : top) : nav;   // offsetParent is null for a fixed bar
    bell.classList.toggle('nc-float', !host);
    if (!host){ if (bell.parentNode !== document.body) document.body.appendChild(bell); }
    else if (bell.parentNode !== host){ const book = !desk && $('.book', host); if (book) host.insertBefore(bell, book); else host.appendChild(bell); }
    const n = visible(s).filter(x => !x.read).length, c = $('.nc-count', bell);
    c.hidden = !n; c.textContent = n > 9 ? '9+' : n;
    bell.setAttribute('aria-label', 'Notifications' + (n ? ', ' + n + ' unread' : ''));
  }
  const edit = fn => locked(() => { const s = load(); fn(s); save(s); });
  function open(){
    if (!dlg){
      dlg = el('dialog', 'nc-panel'); dlg.setAttribute('aria-label', 'Notifications'); document.body.appendChild(dlg);
      dlg.addEventListener('click', onClick); dlg.addEventListener('change', onChange);
    }
    tab = 'list'; render(); if (!dlg.open) dlg.showModal();
  }
  function render(msg){
    const s = load(), p = s.prefs[aud], q = quietOf(s), list = visible(s);
    const perm = 'Notification' in window ? Notification.permission : 'none';
    const rows = list.length ? '<ul>' + list.slice(0, 40).map(n => `<li class="${n.read ? '' : 'new'}"><a href="${esc(new URL(safe(n.url), ROOT).href)}" data-read="${esc(n.id)}"><b>${esc(n.title)}</b><span>${esc(n.body)}</span><small>${day(iso(new Date(n.at)))} ${pad(new Date(n.at).getHours())}:${pad(new Date(n.at).getMinutes())}</small></a></li>`).join('') + '</ul>'
      : '<p class="nc-empty">Nothing yet. ' + (desk ? 'New bookings, cancellations and client messages show here.' : 'Reminders and news about your visits show here.') + '</p>';
    const phone = APP.ios && !APP.standalone ? STEPS : perm === 'none' ? '<p class="nc-small">This browser cannot show notifications. The list here still works.</p>'
      : perm === 'denied' ? '<p class="nc-small">Notifications are blocked. You can allow them in your browser or phone settings.</p>'
      : perm === 'granted' ? '<button type="button" class="pwa-btn" data-do="test">Send a test</button>' : '<button type="button" class="pwa-btn" data-do="allow">Turn on notifications</button>';
    const settings = `<fieldset><legend>Tell me about</legend>${types().map(t => `<label><input type="checkbox" data-type="${t[0]}" ${p.types[t[0]] ? 'checked' : ''}> ${t[1]}</label>`).join('')}</fieldset>
      <fieldset><legend>Quiet hours</legend><label><input type="checkbox" data-q="on" ${q.on ? 'checked' : ''}> Stay quiet overnight</label>
        <div class="nc-times"><label>From <input type="time" data-q="from" value="${esc(q.from)}"></label><label>To <input type="time" data-q="to" value="${esc(q.to)}"></label></div>
        <p class="nc-small">Changes to today's diary still come through. Other notes: no more than 3 a day, 2 hours apart.</p></fieldset>
      <fieldset><legend>Pause</legend><label><input type="checkbox" data-p="notToday" ${p.notToday === today() ? 'checked' : ''}> Not today</label><label><input type="checkbox" data-p="off" ${p.off ? 'checked' : ''}> Turn every notification off</label></fieldset>
      <div class="nc-phone">${phone}</div>`;
    dlg.innerHTML = `<header><h2>Notifications</h2><button type="button" class="pwa-link" data-do="close">Close</button></header>
      <nav><button type="button" data-tab="list" aria-pressed="${tab === 'list'}">News</button><button type="button" data-tab="set" aria-pressed="${tab === 'set'}">Settings</button>${desk ? `<a href="${new URL('staffroom.html?app=1', ROOT).href}">Team</a>` : ''}</nav>
      <div class="nc-body">${tab === 'list' ? (list.some(n => !n.read) ? '<button type="button" class="pwa-link" data-do="readall">Mark all read</button>' : '') + rows : settings}
      <p class="nc-small" role="status">${msg || ''}</p><p class="nc-small">Demo: notes appear only while the site or app is open. With it closed, delivery needs a server that does not exist yet.</p></div>`;
  }
  async function onClick(e){
    if (e.target === dlg){ dlg.close(); return; }
    const a = e.target.closest('[data-read]');
    if (a){ e.preventDefault(); await edit(s => s.items.filter(n => n.id === a.dataset.read).forEach(n => n.read = true)); dlg.close(); location.href = a.href; draw(); return; }
    const t = e.target.closest('[data-tab]'); if (t){ tab = t.dataset.tab; render(); return; }
    const b = e.target.closest('[data-do]'); if (!b) return;
    const d = b.dataset.do;
    if (d === 'close') dlg.close();
    if (d === 'readall'){ const ids = visible(load()).map(n => n.id); await edit(s => s.items.forEach(n => { if (ids.includes(n.id)) n.read = true; })); render(); draw(); }
    if (d === 'allow'){ await allow(); render(); }
    if (d === 'test'){ try { await fire({ id: 'test', type: 'test', title: 'Test note', body: 'A test from this device only. Nothing was booked or sent.', url: desk ? 'dashboard.html' : 'account.html' }, 'TEST'); render('Test sent.'); } catch (err) { render('The test could not be shown on this device.'); } }
  }
  async function allow(){ try { await Notification.requestPermission(); } catch (e) {} if (granted()) await edit(s => s.items.forEach(n => n.fired = true)); }  // no flood of old notes
  async function onChange(e){
    const x = e.target;
    await edit(s => {
      const p = s.prefs[aud];
      if (x.dataset.type) p.types[x.dataset.type] = x.checked;
      if (x.dataset.q){ const q = Object.assign({}, quietOf(s)); q[x.dataset.q] = x.type === 'checkbox' ? x.checked : (x.value || q[x.dataset.q]); p.quiet = q; }
      if (x.dataset.p === 'off') p.off = x.checked;
      if (x.dataset.p === 'notToday') p.notToday = x.checked ? today() : '';
    });
    draw();
  }

  /* ---------- our own question, before the browser's ---------- */
  const STEPS = '<p class="nc-small">On iPhone and iPad (iOS 16.4 or later), notifications work once the app is on your Home Screen:</p><ol class="nc-steps"><li>Tap the <b>Share</b> button in Safari.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open it from the new icon and turn notifications on.</li></ol>';
  const LIMIT = 3, PAUSE = 21 * 864e5;
  let askCard = null;
  function ask(){
    const slot = desk ? (page === 'dashboard' && signedIn() && $('#view')) : (page === 'account' && $('.ac-hello') && $('#acct'));
    if (!slot || $('.mb-cookie, .mb-layer') || $('.pwa-card:not(.nc-ask)')){ if (askCard){ askCard.remove(); askCard = null; } return; }
    if (askCard && askCard.isConnected) return;
    const iosWeb = APP.ios && !APP.standalone;
    if (!iosWeb && (!('Notification' in window) || Notification.permission !== 'default')) return;
    const s = load(), a = s.ask[aud] = s.ask[aud] || { n: 0, until: 0 }, use = J('botanica.app.use', { visits: 0, days: [] });
    if (use.visits < 3 || use.days.length < 2 || a.n >= LIMIT || Date.now() < a.until || s.prefs[aud].off) return;
    let title, text;
    if (desk){
      const r = me().role;
      [title, text] = r === 'owner' || r === 'manager' ? ['Hear about a cancellation in time to fill it', 'A note when a booking is made or cancelled, or a client writes.']
        : r === 'receptionist' ? ['Catch new bookings as they land', 'A note for bookings, cancellations and client messages.'] : ['Know when your own chair changes', 'A note when one of your appointments is booked or cancelled.'];
    } else {
      const db = J('sb-demo-v1', { bookings: [], services: [] }), cid = myClientId();
      const next = db.bookings.filter(b => b.clientId === cid && !b.sample && b.status === 'booked' && b.date >= today()).sort((x, y) => (x.date + x.start) < (y.date + y.start) ? -1 : 1)[0];
      [title, text] = next ? ['Want a reminder before ' + day(next.date) + '?', 'We can remind you the day before your ' + next.start + ' visit.'] : ['Shall we tell you when it matters?', 'A reminder before a visit, or a note when your order is ready.'];
    }
    askCard = el('aside', 'pwa-card nc-ask', `<div><h2>${esc(title)}</h2><p>${esc(text)}</p>${iosWeb ? STEPS : ''}<p class="pwa-how">Demo: notes show only while the app is open.</p>
      <div class="pwa-row">${iosWeb ? '' : '<button type="button" class="pwa-btn" data-a="yes">Turn on</button>'}<button type="button" class="pwa-link" data-a="no">Not now</button></div></div>`);
    askCard.setAttribute('aria-label', title);
    askCard.addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      await edit(st => { const x = st.ask[aud] = st.ask[aud] || { n: 0, until: 0 }; x.n++; x.until = Date.now() + PAUSE; });
      askCard.remove(); if (b.dataset.a === 'yes') await allow(); draw();
    });
    slot.after(askCard);
  }

  /* ---------- wiring ---------- */
  if (!sessionStorage.getItem('botanica.app.used')){
    sessionStorage.setItem('botanica.app.used', '1');
    const u = J('botanica.app.use', { visits: 0, days: [] }); u.visits++; if (!u.days.includes(today())) u.days = u.days.concat(today()).slice(-10);
    try { localStorage.setItem('botanica.app.use', JSON.stringify(u)); } catch (e) {}
  }
  // the booking just made on this device tells us which client this is
  new MutationObserver(() => {
    const done = $('.bk-done'); if (!done || done.dataset.nc) return; done.dataset.nc = '1';
    const m = done.textContent.match(/Ref\s*([A-Z0-9_]{8})/), db = J('sb-demo-v1', null);
    const b = m && db && db.bookings.find(x => x.id.slice(-8).toUpperCase() === m[1]);
    if (b){ try { localStorage.setItem('botanica.app.myclient', JSON.stringify(b.clientId)); } catch (e) {} scan(); }
  }).observe(document.body, { childList: true, subtree: true });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'stop') stops().then(draw); });
  const css = el('link'); css.rel = 'stylesheet'; css.href = new URL('assets/notify-app.css', ROOT).href; document.head.appendChild(css);
  window.BotanicaBell = { scan, open, load, visible: () => visible(load()), due: () => due(load()), me };
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(scan, 300); };
  addEventListener('storage', e => { if (!e.key || e.key !== KEY) soon(); else draw(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
  setInterval(scan, 4000);
  addEventListener('resize', soon);
  const shell = desk && $('#shell'); if (shell) new MutationObserver(soon).observe(shell, { attributes: true, attributeFilter: ['hidden'] });   // just signed in
  stops().catch(() => {}).then(scan);
})();
