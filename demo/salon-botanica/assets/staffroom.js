/* Botanica desk, Team page (staffroom.html): cover when someone is away, team messages, the week, WhatsApp drafts.
   Demo: stored in "botanica.app.team.v1". Nothing is sent. Reads availability through assets/api.js without changing it.
   Privacy: staff see a client's first name, service and time only; an absence note is never shown to other staff. */
(function(){
  'use strict';
  const api = window.SBAPI, root = document.getElementById('sr'); if (!api || !root) return;
  const U = api.util, esc = U.esc, KEY = 'botanica.app.team.v1';
  const $ = (s, r) => (r || root).querySelector(s), $$ = (s, r) => [...(r || root).querySelectorAll(s)];
  const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const load = () => Object.assign({ absences: [], messages: [], cover: [], decisions: {}, drafts: [] }, J(KEY, {}));
  const save = s => localStorage.setItem(KEY, JSON.stringify(s));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const first = n => String(n || '').trim().split(/\s+/)[0] || 'Client';
  const day = d => U.parseISO(d).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });
  const toMin = U.toMin, hrs = m => m < 60 ? m + ' min' : (Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''));
  const R = () => window.BotanicaRoles;
  const users = () => R() ? R().users().filter(u => u.status === 'active') : [{ id: 'u-owner', name: 'Emma Sophie', role: 'owner', staffId: 'emma-sophie' }];
  const me = () => R() ? R().me() : users()[0];
  const boss = () => ['owner', 'manager'].includes(me().role);
  const live = b => b.status !== 'cancelled' && b.status !== 'no-show';
  const GROUPS = { all: ['Everyone', () => true], stylists: ['Stylists', u => ['owner', 'manager', 'senior'].includes(u.role)], juniors: ['Juniors', u => u.role === 'junior'], desk: ['Front desk', u => u.role === 'receptionist'] };
  const ANSWERS = ['On my way', 'After this client', 'Can\u2019t right now'];
  let D = null, stale = false;   // stale: another tab changed the diary, so never write over it
  async function data(){
    const [staff, services, bookings, clients, timeOff, settings] = await Promise.all([api.list('staff'), api.list('services'), api.list('bookings'), api.list('clients'), api.list('timeOff'), api.settings()]);
    D = { staff, services, bookings, clients, timeOff, settings };
  }
  const svc = id => D.services.find(s => s.id === id) || { name: 'appointment' }, sty = id => D.staff.find(s => s.id === id) || { name: 'a colleague' }, cli = id => D.clients.find(c => c.id === id) || { name: 'Client' };

  /* ---------- cover: who can take each appointment ---------- */
  const awayOn = (id, date) => load().absences.some(a => a.staffId === id && a.date === date);
  const dayLoad = (id, date) => D.bookings.filter(b => b.date === date && b.staffId === id && live(b)).reduce((s, b) => s + b.duration, 0);
  function candidates(b){
    const s = svc(b.serviceId), from = toMin(b.start), to = from + b.duration;
    return D.staff.filter(p => p.id !== b.staffId && p.active !== false && p.cats.includes(s.cat) && !awayOn(p.id, b.date)).map(p => {
      const h = api.staffDayHours(p, D.settings, b.date, D.timeOff);
      if (!h || from < h[0] || to > h[1]) return null;
      if (D.bookings.some(x => x.id !== b.id && x.date === b.date && x.staffId === p.id && live(x) && U.overlaps(from, to, toMin(x.start), toMin(x.start) + x.duration))) return null;
      return { p, load: dayLoad(p.id, b.date) };
    }).filter(Boolean).sort((a, c) => a.load - c.load || a.p.name.localeCompare(c.p.name)).map((c, i) => Object.assign(c, {
      why: 'Does ' + s.name.toLowerCase() + '. Free ' + b.start + ' to ' + U.toTime(to) + '. ' + (i === 0 ? 'Lightest day: ' : 'Already has ') + (c.load ? hrs(c.load) + ' booked.' : 'nothing booked yet.') }));
  }
  const toMove = a => D.bookings.filter(b => b.date === a.date && b.staffId === a.staffId && b.status === 'booked' && !b.enrolment).sort((x, y) => x.start < y.start ? -1 : 1);
  const canMessage = c => { const k = ((J('botanica.notify.v1', {}).consent) || {})[c.id] || {}; const yes = k.marketing != null ? k.marketing : c.marketing; return !!yes && !(k.optOut && k.optOut.whatsapp) && !!c.phone; };
  const intl = ph => { let d = String(ph || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '353' + d.slice(1); return d; };
  function draftBlock(d){
    const c = cli(d.clientId);
    if (!canMessage(c)) return `<p class="sr-small">No permission to message ${esc(first(c.name))} on file. ${c.phone ? `Ring instead: <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : 'There is no phone number either.'}</p>`;
    return `<p class="sr-draft">${esc(d.text)}</p><div class="sr-acts"><a class="sr-btn" target="_blank" rel="noopener noreferrer" href="https://wa.me/${intl(c.phone)}?text=${encodeURIComponent(d.text)}">Open in WhatsApp</a><button type="button" class="line" data-copy="${esc(d.id)}">Copy text</button></div><p class="sr-small">A draft. You send it from your own phone.</p>`;
  }
  function coverView(){
    const who = me(), s = load();
    const mine = s.absences.filter(a => a.date >= U.today() && (boss() || a.staffId === who.staffId)).sort((a, b) => a.date < b.date ? -1 : 1);
    const people = D.staff.filter(p => p.active !== false && (boss() || p.id === who.staffId));
    const mark = people.length ? `<h2>${boss() ? 'Someone is away' : 'I can\u2019t come in'}</h2><form id="absForm">
      <label for="aWho">Who</label><select id="aWho" name="staff" ${boss() ? '' : 'disabled'}>${people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
      <label for="aDate">Day</label><input id="aDate" name="date" type="date" value="${U.today()}" min="${U.today()}" required>
      <label for="aNote">Note for the manager (the rest of the team never sees it)</label><input id="aNote" name="note" maxlength="120">
      <label class="sr-check"><input type="checkbox" name="stop" checked> Stop online booking with this person that day</label>
      <div class="sr-acts"><button type="submit">Mark as away</button></div></form>` : '<p>Your sign-in is not linked to a chair, so there is nothing to mark here.</p>';
    const list = mine.map(a => {
      const moves = a.moves || {}, rows = toMove(a).map(b => ({ b, done: false })).concat(Object.keys(moves).filter(id => moves[id].to).map(id => ({ b: D.bookings.find(x => x.id === id), done: true })).filter(x => x.b));
      return `<h2>${esc(sty(a.staffId).name)} is away, ${day(a.date)}</h2>${boss() && a.note ? `<p class="sr-small">Note: ${esc(a.note)}</p>` : ''}` + (!boss() ? `<p>${toMove(a).length} appointment(s) still to be covered. A manager confirms each one.</p>` : rows.length ? rows.sort((x, y) => x.b.start < y.b.start ? -1 : 1).map(({ b, done }) => {
        const head = `<h3>${b.start}, ${esc(first(cli(b.clientId).name))}</h3><p>${esc(svc(b.serviceId).name)}</p>`;
        if (done){ const d = s.drafts.find(x => x.bookingId === b.id); return `<div class="sr-row">${head}<p><b>${esc(sty(b.staffId).name)} takes it.</b> They have a note about it.</p>${d ? draftBlock(d) : ''}</div>`; }
        if (moves[b.id]) { const d = s.drafts.find(x => x.bookingId === b.id); return `<div class="sr-row">${head}<p><b>To be moved.</b> Agree a new time with the client, then change it in <a href="dashboard.html#calendar">the diary</a>.</p>${d ? draftBlock(d) : ''}</div>`; }
        const c = candidates(b);
        return `<div class="sr-row">${head}${c.length ? `<p class="sr-small">Best first:</p>${c.slice(0, 3).map(x => `<p><b>${esc(x.p.name)}</b><br><span class="sr-small">${esc(x.why)}</span></p><div class="sr-acts"><button type="button" data-give="${b.id}|${x.p.id}|${a.id}">Give it to ${esc(x.p.name)}</button></div>`).join('')}` : '<p>Nobody who does this is free at that time.</p>'}<div class="sr-acts"><button type="button" class="line" data-move="${b.id}|${a.id}">Move the client instead</button></div></div>`;
      }).join('') : '<p>No appointments that day.</p>');
    }).join('');
    return `<p class="sr-small">Nothing changes until you tap a button.</p>${list}${mark}`;
  }
  async function markAway(f){
    if (stale) return location.reload();
    const who = me(), staffId = boss() ? f.staff.value : who.staffId, date = f.date.value;
    if (!staffId || !date) return;
    const s = load();
    if (!s.absences.some(a => a.staffId === staffId && a.date === date)){
      s.absences.push({ id: uid('ab'), staffId, date, note: f.note.value.trim(), by: who.id, at: Date.now(), moves: {} });
      const to = users().filter(u => ['owner', 'manager'].includes(u.role) && u.id !== who.id).map(u => u.id);
      if (!boss() && to.length) s.messages.unshift({ id: uid('m'), from: who.id, fromName: who.name, to, group: 'Managers', text: sty(staffId).name + ' is away on ' + day(date) + '. Cover is needed.', at: Date.now(), read: {}, answers: {} });
      save(s);
      if (f.stop.checked) await api.insert('timeOff', { staffId, from: date, to: date, reason: '' });
    }
    await data(); draw();
  }
  async function give(bid, to, aid){
    if (stale) return location.reload();
    await data();                                               // check again at the moment of confirming
    const b = D.bookings.find(x => x.id === bid); if (!b || !boss()) return;
    const ok = candidates(b).find(c => c.p.id === to);
    if (!ok){ draw(); return say('That time has just been taken. The list is up to date now.'); }
    const s = load(), a = s.absences.find(x => x.id === aid), c = cli(b.clientId), p = ok.p;
    const fromId = b.staffId;
    await api.update('bookings', bid, { staffId: p.id });
    a.moves[bid] = { to: p.id, at: Date.now() };
    const u = users().find(x => x.staffId === p.id);
    s.cover = s.cover.filter(x => x.bookingId !== bid);
    if (u) s.cover.push({ bookingId: bid, to: u.id, at: Date.now(), date: b.date, start: b.start, client: first(c.name), service: svc(b.serviceId).name });
    s.drafts = s.drafts.filter(x => x.bookingId !== bid);
    s.drafts.push({ id: uid('d'), bookingId: bid, clientId: c.id, text: `Hi ${first(c.name)}, it's Salon Botanica. A small change for ${day(b.date)} at ${b.start}: ${p.name} will look after you for your ${svc(b.serviceId).name}. If you would rather move the time, just reply.` });
    save(s);
    // the existing Notifications page shows the same change as a draft to approve
    const list = J('botanica.notify.drafts', []); list.push({ id: uid('sc'), kind: 'stylist_change', bookingId: bid, fromName: sty(fromId).name }); localStorage.setItem('botanica.notify.drafts', JSON.stringify(list));
    await data(); draw();
  }
  async function moveClient(bid, aid){
    const b = D.bookings.find(x => x.id === bid); if (!b || !boss()) return;
    const s = load(), a = s.absences.find(x => x.id === aid), c = cli(b.clientId);
    a.moves[bid] = { move: true, at: Date.now() };
    s.drafts = s.drafts.filter(x => x.bookingId !== bid);
    s.drafts.push({ id: uid('d'), bookingId: bid, clientId: c.id, text: `Hi ${first(c.name)}, it's Salon Botanica. We are sorry, we need to move your ${day(b.date)} ${b.start} appointment. Which other day or time suits you?` });
    save(s); draw();
  }

  /* ---------- team messages ---------- */
  const nameOf = id => (users().find(u => u.id === id) || {}).name || 'Someone';
  function messagesView(){
    const who = me(), s = load();
    const inbox = s.messages.filter(m => m.from === who.id || m.to.includes(who.id)).sort((a, b) => b.at - a.at);
    const send = boss() ? `<h2>Write to the team</h2><form id="msgForm"><label for="mTo">To</label><select id="mTo" name="to">${Object.keys(GROUPS).map(k => `<option value="g:${k}">${GROUPS[k][0]}</option>`).join('')}${users().filter(u => u.id !== who.id).map(u => `<option value="u:${u.id}">${esc(u.name)}</option>`).join('')}</select>
      <label for="mText">Message</label><textarea id="mText" name="text" rows="3" maxlength="300" required></textarea><div class="sr-acts"><button type="submit">Post to the team</button></div></form><p class="sr-small">Demo: it shows in this browser only. Reaching other phones needs the server.</p>` : '';
    return send + '<h2>Messages</h2>' + (inbox.length ? inbox.map(m => {
      if (m.from === who.id){
        const read = m.to.filter(id => (m.read || {})[id]), not = m.to.filter(id => !(m.read || {})[id]);
        return `<div class="sr-row"><p class="sr-small">You, to ${esc(m.group)}, ${day(U.iso(new Date(m.at)))}</p><p>${esc(m.text)}</p><p><b>Read by ${read.length} of ${m.to.length}</b>${not.length ? `<br><span class="sr-small">Not yet: ${not.map(id => esc(nameOf(id))).join(', ')}</span>` : ''}</p>${Object.keys(m.answers || {}).map(id => `<p class="sr-small">${esc(nameOf(id))}: ${esc(m.answers[id])}</p>`).join('')}</div>`;
      }
      return `<div class="sr-row"><p class="sr-small">From ${esc(m.fromName)}, ${day(U.iso(new Date(m.at)))}</p><p>${esc(m.text)}</p><div class="sr-acts">${ANSWERS.map((a, i) => `<button type="button" class="${(m.answers || {})[who.id] === a ? '' : 'line'}" data-answer="${m.id}|${i}" aria-pressed="${(m.answers || {})[who.id] === a}">${a}</button>`).join('')}</div></div>`;
    }).join('') : '<p>No messages yet.</p>');
  }
  function markRead(){
    const who = me(), s = load(); let ch = false;
    s.messages.forEach(m => { if (m.to.includes(who.id) && !(m.read || {})[who.id]){ (m.read = m.read || {})[who.id] = Date.now(); ch = true; } });
    if (ch) save(s);
  }

  /* ---------- the week ---------- */
  const mondayOf = d => U.addDays(d, -((U.parseISO(d).getDay() + 6) % 7));
  function numbers(mon){
    const end = U.addDays(mon, 6), w = D.bookings.filter(b => b.date >= mon && b.date <= end), kept = w.filter(live);
    return { 'Appointments': kept.length, 'Booked value (\u20ac)': Math.round(kept.reduce((s, b) => s + (+b.price || 0), 0)), 'Cancelled or no-show': w.length - kept.length, 'New clients': D.clients.filter(c => c.created >= mon && c.created <= end).length };
  }
  function weekView(){
    if (!boss()) return '<p>The weekly numbers are for the owner and manager.</p>';
    const thisMon = mondayOf(U.today()), last = U.addDays(thisMon, -7), a = numbers(last), b = numbers(U.addDays(last, -7)), s = load();
    const diff = Object.keys(a).map(k => ({ k, now: a[k], was: b[k], d: a[k] - b[k] }));
    const days = {}; D.bookings.filter(x => x.date >= U.addDays(last, -21) && x.date < thisMon && live(x)).forEach(x => { const n = U.parseISO(x.date).toLocaleDateString('en-IE', { weekday: 'long' }); days[n] = (days[n] || 0) + 1; });
    const quiet = Object.keys(days).sort((x, y) => days[x] - days[y])[0];
    const decide = a['Cancelled or no-show'] > b['Cancelled or no-show'] ? 'Cancellations went up. Do long colour appointments need a deposit?'
      : a['New clients'] < b['New clients'] ? 'Fewer new clients. Ask this week\u2019s regulars to pass on their referral code?'
      : quiet ? quiet + ' has been your quietest day. Offer a reason to come in then, or shorten it?' : 'Not enough weeks yet. Keep booking.';
    const past = Object.keys(s.decisions).sort().reverse().slice(0, 8);
    return `<h2>Week of ${day(last)}</h2><div class="sr-scroll"><table><tr><th></th><th>Last week</th><th>Week before</th><th>Change</th></tr>${diff.map(x => `<tr><td>${x.k}</td><td>${x.now}</td><td>${x.was}</td><td>${x.d > 0 ? '+' : ''}${x.d}</td></tr>`).join('')}</table></div>
      <p class="sr-small">Sample diary numbers, not real takings.</p><h2>One thing to decide</h2><p>${esc(decide)}</p>
      <form id="decForm"><label for="dec">My decision this week</label><input id="dec" name="text" maxlength="160" value="${esc(s.decisions[thisMon] || '')}"><div class="sr-acts"><button type="submit">Save my decision</button></div></form>
      ${past.length ? `<h2>What you decided, and what followed</h2><div class="sr-scroll"><table><tr><th>Week</th><th>Decision</th><th>Appointments</th><th>Value (\u20ac)</th></tr>${past.map(m => { const n = numbers(m); return `<tr><td>${day(m)}</td><td>${esc(s.decisions[m])}</td><td>${n.Appointments}</td><td>${n['Booked value (\u20ac)']}</td></tr>`; }).join('')}</table></div>` : ''}`;
  }

  /* ---------- page ---------- */
  const TABS = { cover: ['Cover', coverView], messages: ['Messages', messagesView], week: ['My week', weekView] };
  const tab = () => TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'cover';
  const say = t => { const p = $('#srSay'); if (p) p.textContent = t; };
  function draw(){
    let signed = false; try { signed = sessionStorage.getItem('sb-dash') === '1'; } catch (e) {}
    if (!signed){ root.innerHTML = '<p>Sign in at the desk first.</p><div class="sr-acts"><a class="sr-btn" href="dashboard.html">Go to the desk</a></div>'; return; }
    const who = me(), t = tab();
    if (t === 'messages') markRead();
    root.innerHTML = `${R() ? `<label for="as">Demo: view as</label><select id="as">${users().map(u => `<option value="${u.id}" ${u.id === who.id ? 'selected' : ''}>${esc(u.name)} (${esc(u.role)})</option>`).join('')}</select>` : ''}
      <nav class="sr-tabs" aria-label="Team">${Object.keys(TABS).map(k => `<a href="#${k}" ${k === t ? 'aria-current="page"' : ''}>${TABS[k][0]}</a>`).join('')}</nav><p class="sr-small" role="status" id="srSay"></p>${TABS[t][1]()}`;
  }
  root.addEventListener('change', e => { if (e.target.id === 'as'){ R().viewAs(e.target.value); draw(); if (window.BotanicaBell) window.BotanicaBell.scan(); } });
  root.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, who = me();
    if (f.id === 'absForm') await markAway(f);
    if (f.id === 'msgForm' && boss()){
      const [kind, key] = f.to.value.split(':'), to = (kind === 'u' ? [key] : users().filter(GROUPS[key][1]).map(u => u.id)).filter(id => id !== who.id), text = f.text.value.trim();
      if (!text) return; if (!to.length) return say('Nobody is in that group.');
      const s = load(); s.messages.unshift({ id: uid('m'), from: who.id, fromName: who.name, to, group: kind === 'u' ? nameOf(key) : GROUPS[key][0], text, at: Date.now(), read: {}, answers: {} }); save(s); draw();
    }
    if (f.id === 'decForm' && boss()){ const s = load(), m = mondayOf(U.today()), v = f.text.value.trim(); if (v) s.decisions[m] = v; else delete s.decisions[m]; save(s); draw(); say('Saved.'); }
  });
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.give){ b.disabled = true; await give(...b.dataset.give.split('|')); }
    if (b.dataset.move) await moveClient(...b.dataset.move.split('|'));
    if (b.dataset.answer){ const [id, i] = b.dataset.answer.split('|'), s = load(), m = s.messages.find(x => x.id === id); (m.answers = m.answers || {})[me().id] = ANSWERS[+i]; save(s); draw(); }
    if (b.dataset.copy){ const d = load().drafts.find(x => x.id === b.dataset.copy); try { await navigator.clipboard.writeText(d.text); b.textContent = 'Copied'; } catch (err) { say('Copying is blocked here. Press and hold the text to copy it.'); } }
  });
  addEventListener('hashchange', draw);
  // another tab changed the diary: api.js keeps its own copy, so start again unless something is half typed
  addEventListener('storage', e => {
    const typing = $$('input:not([type=date]):not([type=checkbox]), textarea').some(x => x.value !== x.defaultValue);
    if (e.key === 'sb-demo-v1') stale = true;
    if (e.key === 'sb-demo-v1' && !typing) location.reload(); else if (e.key === KEY && !typing && D) draw();
  });
  data().then(draw);
})();
