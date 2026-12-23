/* Botanica desk: sound alerts (demo). window.BotanicaSounds
   - Salon-themed sounds made live with WebAudio (no downloads, no samples): scissors snip, hairdryer whoosh, bubble pop,
     brass bell, salon door bell, marimba. Anyone can also upload their own short sound (mp3/wav/ogg, up to 300 KB).
   - Salon settings (owner, Settings > Sounds): per event on/off, sound, volume, who hears it (roles), lock; global mute,
     quiet hours, only-when-visible, browser notifications. Stored in localStorage "botanica.sounds.v1".
   - My sounds (every team member, sidebar "My sounds"): own sound, volume, mute and quiet hours per event they may hear,
     own uploads with rename and trim. Stored per user in "botanica.sounds.user.<id>" and overriding the salon default,
     except that a locked event always stays audible for the roles that hear it.
   - Triggers: watches the data other modules already write (bookings and clients in "sb-demo-v1", "botanica.inbox.threads",
     "botanica.pay.payments", "botanica.member.members", tasks in "botanica.roles.v1"), by the 'storage' event for other tabs and a
     light poll for this tab. It never changes that data. Browsers only play sound after a click: until then a small
     "Turn on sounds" chip shows. */
(function(){
  'use strict';
  if (window.BotanicaSounds) return;
  const RL = () => window.BotanicaRoles;
  const KEY = 'botanica.sounds.v1', UKEY = 'botanica.sounds.user.';
  const EVENTS = [
    ['signup', 'New client sign-up', 'clients'], ['booking', 'New booking or request', 'calendar'], ['cancel', 'Booking cancelled', 'calendar'],
    ['message', 'New inbox message', 'inbox'], ['payment', 'Payment received', 'payments'], ['task', 'Task assigned to me', ''],
    ['overdue', 'Overdue or late alert', ''], ['review', 'Review received', 'inbox']
  ];
  const BUILT = [['snip', 'Scissors snip'], ['whoosh', 'Hairdryer whoosh'], ['pop', 'Bubble pop'], ['chime', 'Brass bell'], ['door', 'Salon door bell'], ['marimba', 'Gentle marimba']];
  const DEF = {
    signup: { sound: 'marimba', roles: ['owner', 'manager', 'receptionist', 'marketing'] },
    booking: { sound: 'door', roles: ['owner', 'manager', 'receptionist', 'senior', 'junior'], lock: true },
    cancel: { sound: 'snip', roles: ['owner', 'manager', 'receptionist', 'senior', 'junior'] },
    message: { sound: 'pop', roles: ['owner', 'manager', 'receptionist', 'marketing'] },
    payment: { sound: 'chime', roles: ['owner', 'manager', 'accountant'] },
    task: { sound: 'marimba', roles: ['owner', 'manager', 'receptionist', 'senior', 'junior', 'academy', 'marketing', 'accountant'] },
    overdue: { sound: 'whoosh', roles: ['owner', 'manager', 'receptionist', 'senior', 'junior', 'academy', 'marketing', 'accountant'] },
    review: { sound: 'chime', roles: ['owner', 'manager', 'marketing'] }
  };
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const salon = () => { const s = read(KEY, null) || {}; s.muted = !!s.muted; s.quiet = s.quiet || { on: false, from: '21:00', to: '08:00' }; s.visibleOnly = !!s.visibleOnly; s.notify = !!s.notify; s.uploads = s.uploads || {};
    s.ev = s.ev || {}; EVENTS.forEach(([e]) => { s.ev[e] = Object.assign({ on: true, vol: .7, lock: false }, DEF[e], s.ev[e] || {}); }); return s; };
  const saveSalon = s => write(KEY, s);
  const meId = () => RL() ? RL().me().id : 'u-owner';
  const user = id => { const u = read(UKEY + (id || meId()), null) || {}; u.ev = u.ev || {}; u.uploads = u.uploads || {}; u.quiet = u.quiet || { on: false, from: '21:00', to: '08:00' }; u.vol = u.vol == null ? 1 : u.vol; u.muted = !!u.muted; return u; };
  const saveUser = (u, id) => write(UKEY + (id || meId()), u);

  /* ---------- audio ---------- */
  let ctx = null, unlocked = false;
  const AC = () => { if (!ctx){ const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } return ctx; };
  function unlock(){ const c = AC(); if (!c) return; if (c.state === 'suspended') c.resume(); unlocked = true; document.querySelectorAll('.snd-chip').forEach(x => x.remove()); }
  const noise = (c, dur) => { const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
  const env = (c, g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const tone = (c, out, f, t, peak, dec, type) => { const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); env(c, g, t, .005, peak, dec); o.connect(g).connect(out); o.start(t); o.stop(t + dec + .05); return o; };
  const SYN = {
    snip(c, out, t){ [0, .085].forEach(dt => { const n = noise(c, .05), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 3800; env(c, g, t + dt, .002, .9, .045); n.connect(f).connect(g).connect(out); n.start(t + dt); n.stop(t + dt + .06); tone(c, out, 5200, t + dt, .12, .03, 'triangle'); }); },
    whoosh(c, out, t){ const n = noise(c, .8), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(380, t); f.frequency.exponentialRampToValueAtTime(1900, t + .45); f.frequency.exponentialRampToValueAtTime(900, t + .75); env(c, g, t, .18, .55, .55); n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + .8); },
    pop(c, out, t){ [0, .11].forEach((dt, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(i ? 700 : 520, t + dt); o.frequency.exponentialRampToValueAtTime(i ? 1500 : 1200, t + dt + .06); env(c, g, t + dt, .004, .7, .09); o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + .12); }); },
    chime(c, out, t){ [[880, .5, 1.6], [880 * 2.76, .18, 1.1], [880 * 5.4, .08, .7], [880 * 1.5, .12, 1.2]].forEach(([f, p, d]) => tone(c, out, f, t, p, d)); },
    door(c, out, t){ [[659.25, 0], [523.25, .42]].forEach(([f, dt]) => { tone(c, out, f, t + dt, .55, 1.1); tone(c, out, f * 2, t + dt, .12, .6, 'triangle'); }); },
    marimba(c, out, t){ [[523.25, 0], [659.25, .14], [783.99, .28]].forEach(([f, dt]) => { tone(c, out, f, t + dt, .6, .45); tone(c, out, f * 4, t + dt, .12, .12); }); }
  };
  const bufCache = {};
  async function playData(c, out, up){
    let buf = bufCache[up.data.length + ':' + up.data.slice(-32)];
    if (!buf){ const bin = atob(up.data.split(',')[1]), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); buf = await c.decodeAudioData(arr.buffer); bufCache[up.data.length + ':' + up.data.slice(-32)] = buf; }
    const s = c.createBufferSource(); s.buffer = buf; s.connect(out);
    const st = Math.min(+up.start || 0, buf.duration), en = up.end ? Math.min(+up.end, buf.duration) : buf.duration;
    s.start(c.currentTime, st, Math.max(.05, Math.min(en - st, 6)));
  }
  async function sound(id, vol){
    const c = AC(); if (!c) return false;
    if (c.state === 'suspended'){ try { await c.resume(); } catch (e) {} }
    const out = c.createGain(); out.gain.value = Math.max(0, Math.min(1, vol == null ? .7 : vol)); out.connect(c.destination);
    const t = c.currentTime + .02;
    if (SYN[id]){ SYN[id](c, out, t); return true; }
    const up = (user().uploads || {})[id] || (salon().uploads || {})[id];
    if (up){ try { await playData(c, out, up); return true; } catch (e) { SYN.pop(c, out, t); return false; } }
    SYN.pop(c, out, t); return true;
  }

  /* ---------- who hears what ---------- */
  const inQuiet = q => { if (!q || !q.on) return false; const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), p = s => { const [h, mm] = s.split(':').map(Number); return h * 60 + mm; }, a = p(q.from), b = p(q.to); return a <= b ? m >= a && m < b : m >= a || m < b; };
  function allowedFor(e, roleId){
    const s = salon(), ev = s.ev[e], r = RL(); if (!ev || !ev.on) return false;
    if ((ev.roles || []).includes(roleId)) return true;
    if (r && !r.BUILTIN[roleId]){ const area = (EVENTS.find(x => x[0] === e) || [])[2]; return area ? r.can(area, 'view') : true; }
    return false;
  }
  function effective(e){
    const s = salon(), ev = s.ev[e], u = user(), mine = u.ev[e] || {}, r = RL();
    const roleId = r ? r.me().role : 'owner';
    const hears = allowedFor(e, roleId);
    const locked = !!ev.lock && hears;
    const own = !!mine.sound;
    const snd = own ? mine.sound : ev.sound;
    const vol = Math.max(locked ? .4 : 0, (mine.vol != null ? mine.vol : ev.vol) * (u.vol == null ? 1 : u.vol));
    const on = hears && (locked || (mine.on !== false && !u.muted));
    return { hears, locked, own, sound: snd, vol, on };
  }
  function shouldPlay(e, detail){
    const s = salon(), f = effective(e), r = RL();
    if (!f.on || (s.muted && !f.locked)) return false;
    if (inQuiet(s.quiet) || (inQuiet(user().quiet) && !f.locked)) return false;
    if (s.visibleOnly && document.visibilityState !== 'visible') return false;
    const own = r && r.scopeStaffId();
    if (own && detail && detail.staffId && ['booking', 'cancel'].includes(e) && detail.staffId !== own) return false;
    if (['task', 'overdue'].includes(e) && detail && detail.userId && detail.userId !== meId()) return false;
    return true;
  }
  const lastPlayed = [];
  async function fire(e, detail){
    detail = detail || {};
    if (!shouldPlay(e, detail)){ lastPlayed.push({ e, played: false, at: Date.now() }); return false; }
    const f = effective(e);
    const ok = unlocked || (ctx && ctx.state === 'running') ? await sound(f.sound, f.vol) : false;
    lastPlayed.push({ e, played: ok, sound: f.sound, at: Date.now() });
    const s = salon();
    if (s.notify && 'Notification' in window && Notification.permission === 'granted' && (document.visibilityState !== 'visible' || detail.forceNotify)){
      try { new Notification('Salon Botanica', { body: (EVENTS.find(x => x[0] === e) || [, e])[1] + (detail.text ? ': ' + detail.text : ''), tag: 'botanica-' + e, silent: true }); } catch (er) {}
    }
    try { window.dispatchEvent(new CustomEvent('botanica:sound', { detail: { e, played: ok } })); } catch (er) {}
    return ok;
  }

  /* ---------- watch the data other modules write ---------- */
  const W = {};
  const arr = (k, path) => { const v = read(k, null); if (!v) return []; return path ? (v[path] || []) : (Array.isArray(v) ? v : []); };
  const WATCH = [
    ['sb-demo-v1', raw => { const v = JSON.parse(raw || '{}'); return { b: (v.bookings || []).map(b => [b.id, b.status, b.staffId, b.start, b.date]), c: (v.clients || []).map(c => c.id) }; }, (o, n) => {
      const ob = new Map(o.b.map(x => [x[0], x])); n.b.forEach(x => { const p = ob.get(x[0]); if (!p) fire('booking', { staffId: x[2], text: x[4] + ' ' + x[3] }); else if (p[1] !== 'cancelled' && x[1] === 'cancelled') fire('cancel', { staffId: x[2], text: x[4] + ' ' + x[3] }); });
      const oc = new Set(o.c); if (n.c.some(id => !oc.has(id)) && !n.b.some(x => !ob.has(x[0]))) fire('signup', {}); }],
    ['botanica.inbox.threads', raw => (JSON.parse(raw || '[]') || []).map(t => [t.id, t.kind, (t.messages || []).length, t.lastTs]), (o, n) => {
      const om = new Map(o.map(x => [x[0], x])); n.forEach(x => { const p = om.get(x[0]); if (!p || (x[2] > p[2] && x[3] !== p[3])) fire(x[1] === 'review' ? 'review' : 'message', {}); }); }],
    ['botanica.pay.payments', raw => (JSON.parse(raw || '[]') || []).filter(p => p.status === 'paid').map(p => p.id), (o, n) => { const os = new Set(o); if (n.some(id => !os.has(id))) fire('payment', {}); }],
    ['botanica.member.members', raw => (JSON.parse(raw || '[]') || []).map(m => m.id), (o, n) => { const os = new Set(o); if (n.some(id => !os.has(id))) fire('signup', {}); }],
    ['botanica.roles.v1', raw => ((JSON.parse(raw || '{}') || {}).tasks || []).map(t => [t.id, t.userId]), (o, n) => { const os = new Set(o.map(x => x[0])); n.forEach(x => { if (!os.has(x[0])) fire('task', { userId: x[1] }); }); }]
  ];
  function check(key){
    WATCH.forEach(([k, parse, diff]) => {
      if (key && key !== k) return;
      const raw = localStorage.getItem(k); if (raw === W[k + ':raw']) return;
      let v; try { v = parse(raw); } catch (e) { return; }
      if (W[k] !== undefined) diff(W[k], v);
      W[k] = v; W[k + ':raw'] = raw;
    });
  }
  function overdueCheck(){
    const r = RL(); if (!r) return; const t = new Date(); const td = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    let seen = []; try { seen = JSON.parse(sessionStorage.getItem('sb-snd-overdue') || '[]'); } catch (e) {}
    const late = r.myTasks().filter(x => x.status !== 'done' && x.due && x.due < td && !seen.includes(x.id));
    if (late.length){ fire('overdue', { userId: meId(), text: late[0].title }); sessionStorage.setItem('sb-snd-overdue', JSON.stringify(seen.concat(late.map(x => x.id)))); }
  }
  const isDesk = document.body.classList.contains('dash');
  if (isDesk){
    check(); // baseline
    window.addEventListener('storage', e => { if (e.key) check(e.key); });
    setInterval(() => check(), 2500);
    setTimeout(overdueCheck, 4000);
    ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, unlock, { once: true, capture: true }));
    const anyOn = () => { const s = salon(); return !s.muted && EVENTS.some(([e]) => effective(e).on); };
    const showChip = () => { if (unlocked || !anyOn() || document.querySelector('.snd-chip')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'snd-chip';
      b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>Turn on sounds';
      b.addEventListener('click', () => { unlock(); sound('chime', .5); }); document.body.appendChild(b); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(showChip, 900)); else setTimeout(showChip, 900);
    // "My sounds" for every team member
    const addLink = () => { const foot = document.querySelector('.dash-side .foot-s'); if (!foot || foot.querySelector('[data-snd-my]')) return; const b = document.createElement('button'); b.type = 'button'; b.dataset.sndMy = '1'; b.textContent = 'My settings'; b.addEventListener('click', openMine); const sw = foot.querySelector('.rl-switch'); (sw ? sw.nextSibling : foot.firstChild) ? foot.insertBefore(b, sw ? sw.nextSibling : foot.firstChild) : foot.appendChild(b); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addLink); else addLink();
  }

  /* ---------- settings UI ---------- */
  const soundOpts = (sel, uploads, withDefault, defName) => (withDefault ? `<option value="" ${!sel ? 'selected' : ''}>Salon default (${esc(defName)})</option>` : '') +
    `<optgroup label="Built in">${BUILT.map(([id, n]) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>` +
    (Object.keys(uploads).length ? `<optgroup label="Uploaded">${Object.entries(uploads).map(([id, u]) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</optgroup>` : '');
  const nameOf = id => (BUILT.find(b => b[0] === id) || [])[1] || ((salon().uploads[id] || user().uploads[id] || {}).name) || id;
  function fileToUpload(file){
    return new Promise((res, rej) => {
      if (!/\.(mp3|wav|ogg)$/i.test(file.name) && !/audio\/(mpeg|wav|x-wav|ogg)/.test(file.type)) return rej(new Error('Use an mp3, wav or ogg file.'));
      if (file.size > 300 * 1024) return rej(new Error('That file is over 300 KB. Trim it or export at a lower quality.'));
      const r = new FileReader(); r.onload = () => res({ name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), data: r.result, start: 0, end: 0 }); r.onerror = () => rej(new Error('Could not read the file.')); r.readAsDataURL(file);
    });
  }
  const ROLE_NAMES = () => RL() ? RL().roles().map(r => [r.id, r.name]) : [['owner', 'Owner']];

  function renderSettings(box){
    const s = salon(), users = RL() ? RL().users() : [];
    box.innerHTML = `<h2>Sounds <small>salon defaults; each person can change theirs under "My sounds"</small></h2>
      <div class="snd-glob">
        <label><input type="checkbox" id="sgMute" ${s.muted ? 'checked' : ''}> Mute all (locked events still sound)</label>
        <label><input type="checkbox" id="sgVis" ${s.visibleOnly ? 'checked' : ''}> Only when the desk tab is open on screen</label>
        <label><input type="checkbox" id="sgQ" ${s.quiet.on ? 'checked' : ''}> Quiet hours <input type="time" id="sgQf" value="${s.quiet.from}" aria-label="Quiet from"> to <input type="time" id="sgQt" value="${s.quiet.to}" aria-label="Quiet until"></label>
        <label><input type="checkbox" id="sgN" ${s.notify ? 'checked' : ''}> Browser notifications for the same events <small class="note" id="sgNs">${'Notification' in window ? 'permission: ' + Notification.permission : 'not supported here'}</small></label>
      </div>
      <div class="tbl-wrap"><table class="tbl snd-tbl"><thead><tr><th>Event</th><th>On</th><th>Sound</th><th>Volume</th><th>Who hears it</th><th>Lock</th><th></th></tr></thead><tbody>
      ${EVENTS.map(([e, l]) => { const ev = s.ev[e]; return `<tr data-ev="${e}"><td><b>${l}</b></td>
        <td><input type="checkbox" data-sf="on" ${ev.on ? 'checked' : ''} aria-label="${l} on"></td>
        <td><select data-sf="sound" aria-label="${l} sound">${soundOpts(ev.sound, s.uploads)}</select> <button type="button" class="dbtn sm" data-snd-prev="${e}" aria-label="Preview ${l}">Play</button></td>
        <td><input type="range" min="0" max="1" step=".05" value="${ev.vol}" data-sf="vol" aria-label="${l} volume"></td>
        <td><details><summary>${(ev.roles || []).length} roles</summary>${ROLE_NAMES().map(([id, n]) => `<label class="snd-r"><input type="checkbox" data-role="${id}" ${(ev.roles || []).includes(id) ? 'checked' : ''}> ${esc(n)}</label>`).join('')}<small class="note">Stylists only hear their own bookings.</small></details></td>
        <td><input type="checkbox" data-sf="lock" ${ev.lock ? 'checked' : ''} aria-label="Lock ${l} so it stays audible"></td>
        <td><button type="button" class="dbtn sm" data-snd-sim="${e}">Simulate</button></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="snd-row"><label class="dbtn sm" for="sgUp">Upload a salon sound</label><input class="sr" type="file" id="sgUp" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg">
        <span class="note">mp3, wav or ogg, up to 300 KB. Demo: kept in this browser.</span>
        ${Object.entries(s.uploads).map(([id, u]) => `<span class="snd-up">${esc(u.name)} <button type="button" class="dbtn sm warn" data-snd-delup="${id}">Remove</button></span>`).join('')}</div>
      <div class="snd-row"><label for="sgUser">Reset a person's own choices</label> <select id="sgUser">${users.map(u => `<option value="${u.id}">${esc(u.name)}${read(UKEY + u.id, null) ? ' (has own sounds)' : ''}</option>`).join('')}</select> <button type="button" class="dbtn sm" data-snd-reset>Reset to salon default</button>
        <button type="button" class="dbtn sm" data-snd-mine>My sounds</button></div>`;
    const commit = () => { saveSalon(s); };
    box.querySelectorAll('tr[data-ev]').forEach(tr => {
      const ev = s.ev[tr.dataset.ev];
      tr.querySelectorAll('[data-sf]').forEach(i => i.addEventListener('change', () => { const f = i.dataset.sf; ev[f] = i.type === 'checkbox' ? i.checked : f === 'vol' ? +i.value : i.value; commit(); say('Sound settings saved.'); if (f === 'sound') sound(ev.sound, ev.vol); }));
      tr.querySelectorAll('[data-role]').forEach(i => i.addEventListener('change', () => { ev.roles = [...tr.querySelectorAll('[data-role]:checked')].map(x => x.dataset.role); tr.querySelector('summary').textContent = ev.roles.length + ' roles'; commit(); say('Sound settings saved.'); }));
    });
    const g = id => box.querySelector(id);
    g('#sgMute').addEventListener('change', e => { s.muted = e.target.checked; commit(); say(s.muted ? 'Sounds muted.' : 'Sounds on.'); });
    g('#sgVis').addEventListener('change', e => { s.visibleOnly = e.target.checked; commit(); say('Sound settings saved.'); });
    ['#sgQ', '#sgQf', '#sgQt'].forEach(id => g(id).addEventListener('change', () => { s.quiet = { on: g('#sgQ').checked, from: g('#sgQf').value || '21:00', to: g('#sgQt').value || '08:00' }; commit(); say('Quiet hours saved.'); }));
    g('#sgN').addEventListener('change', async e => { s.notify = e.target.checked; commit(); if (s.notify && 'Notification' in window && Notification.permission === 'default'){ try { await Notification.requestPermission(); } catch (er) {} } g('#sgNs').textContent = 'Notification' in window ? 'permission: ' + Notification.permission : 'not supported here'; say('Sound settings saved.'); });
    g('#sgUp').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const up = await fileToUpload(f); const id = 'up_' + Date.now().toString(36); s.uploads[id] = up; if (!saveSalon(s)){ say('Browser storage is full.'); return; } say(`"${up.name}" added.`); renderSettings(box); } catch (er) { say(er.message); } });
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.sndPrev){ unlock(); const ev = s.ev[b.dataset.sndPrev]; sound(ev.sound, ev.vol); }
      if (b.dataset.sndSim){ unlock(); fire(b.dataset.sndSim, { simulated: true, userId: meId(), staffId: RL() ? RL().me().staffId : '', forceNotify: true }).then(ok => say(ok ? 'Played: ' + (EVENTS.find(x => x[0] === b.dataset.sndSim) || [])[1] + '.' : 'Not played for you (off, quiet hours or not your event).')); }
      if (b.dataset.sndDelup){ delete s.uploads[b.dataset.sndDelup]; saveSalon(s); renderSettings(box); }
      if (b.hasAttribute('data-snd-reset')){ const id = g('#sgUser').value; localStorage.removeItem(UKEY + id); say('Their sounds now follow the salon default.'); if (RL()) RL().log('Reset sound choices', (RL().users().find(u => u.id === id) || {}).name); renderSettings(box); }
      if (b.hasAttribute('data-snd-mine')) openMine();
    });
  }
  function say(m){ const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 2400); }

  /* "My sounds": per person, overriding the salon default */
  function openMine(){
    let d = document.getElementById('sndMine');
    if (!d){ d = document.createElement('dialog'); d.id = 'sndMine'; d.className = 'modal snd-dlg'; d.setAttribute('aria-labelledby', 'sndMineT'); document.body.appendChild(d); d.addEventListener('close', () => { d.innerHTML = ''; }); d.addEventListener('click', e => { if (d._h) d._h(e); }); }
    renderMine(d); if (!d.open) d.showModal();
  }
  function renderMine(d){
    const u = user(), s = salon(), r = RL(), me = r ? r.me() : { name: 'Owner' };
    const mineEvents = EVENTS.filter(([e]) => effective(e).hears);
    d.innerHTML = `<form method="dialog" class="snd-mine"><h2 id="sndMineT">My settings</h2>
      ${window.DESK && window.DESK.theme ? `<h3 class="snd-h">Theme</h3><div class="snd-theme" role="radiogroup" aria-label="Theme">${['light', 'dark', 'system'].map(m => `<label><input type="radio" name="smTheme" value="${m}" ${window.DESK.theme.get() === m ? 'checked' : ''}> ${{ light: 'Light', dark: 'Dark', system: 'Same as this device' }[m]}</label>`).join('')}</div><h3 class="snd-h">My sounds</h3>` : ''}<p class="note" style="margin:0">For ${esc(me.name)}. Your choices override the salon default on this account. Locked events stay audible for your role.</p>
      <div class="snd-glob"><label><input type="checkbox" id="smMute" ${u.muted ? 'checked' : ''}> Mute my sounds</label>
        <label>My volume <input type="range" min="0" max="1" step=".05" id="smVol" value="${u.vol}"></label>
        <label><input type="checkbox" id="smQ" ${u.quiet.on ? 'checked' : ''}> My quiet hours <input type="time" id="smQf" value="${u.quiet.from}" aria-label="Quiet from"> to <input type="time" id="smQt" value="${u.quiet.to}" aria-label="Quiet until"></label></div>
      <ul class="snd-list">${mineEvents.map(([e, l]) => { const f = effective(e), mine = u.ev[e] || {}; return `<li data-me="${e}"><div><b>${l}</b> <span class="snd-tag ${f.own ? 'own' : ''}">${f.own ? 'My sound' : 'Salon default'}</span>${f.locked ? ' <span class="snd-tag lock">Locked by the owner</span>' : ''}</div>
        <div class="snd-ctl"><select data-mf="sound" aria-label="${l} sound">${soundOpts(mine.sound || '', u.uploads, true, nameOf(s.ev[e].sound))}</select>
        <input type="range" min="0" max="1" step=".05" value="${mine.vol != null ? mine.vol : s.ev[e].vol}" data-mf="vol" aria-label="${l} volume">
        <label><input type="checkbox" data-mf="on" ${mine.on !== false || f.locked ? 'checked' : ''} ${f.locked ? 'disabled' : ''}> On</label>
        <button type="button" class="dbtn sm" data-mprev="${e}">Play</button></div></li>`; }).join('') || '<li>No sound events are set for your role.</li>'}</ul>
      <h3 class="snd-h">My uploaded sounds</h3>
      <div class="snd-row"><label class="dbtn sm" for="smUp">Upload a sound</label><input class="sr" type="file" id="smUp" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"><span class="note">mp3, wav or ogg, up to 300 KB.</span></div>
      <ul class="snd-ups">${Object.entries(u.uploads).map(([id, x]) => `<li data-up="${id}"><label>Name <input data-uf="name" value="${esc(x.name)}"></label><label>Start (s) <input type="number" min="0" step=".1" data-uf="start" value="${x.start || 0}"></label><label>End (s) <input type="number" min="0" step=".1" data-uf="end" value="${x.end || ''}" placeholder="full"></label><button type="button" class="dbtn sm" data-uprev="${id}">Play</button><button type="button" class="dbtn sm warn" data-udel="${id}">Remove</button></li>`).join('') || '<li class="note">None yet.</li>'}</ul>
      <div class="acts"><div><button type="button" class="dbtn" data-mreset>Back to salon defaults</button></div><div><button class="dbtn pri" value="close">Done</button></div></div></form>`;
    const save = () => saveUser(u);
    d.querySelectorAll('[name=smTheme]').forEach(r => r.addEventListener('change', () => { window.DESK.theme.set(r.value); say('Theme: ' + r.parentElement.textContent.trim() + '.'); }));
    d.querySelector('#smMute').addEventListener('change', e => { u.muted = e.target.checked; save(); });
    d.querySelector('#smVol').addEventListener('change', e => { u.vol = +e.target.value; save(); });
    ['#smQ', '#smQf', '#smQt'].forEach(id => d.querySelector(id).addEventListener('change', () => { u.quiet = { on: d.querySelector('#smQ').checked, from: d.querySelector('#smQf').value || '21:00', to: d.querySelector('#smQt').value || '08:00' }; save(); }));
    d.querySelectorAll('[data-me]').forEach(li => li.querySelectorAll('[data-mf]').forEach(i => i.addEventListener('change', () => {
      const e = li.dataset.me, m = u.ev[e] = u.ev[e] || {}; const f = i.dataset.mf; m[f] = i.type === 'checkbox' ? i.checked : f === 'vol' ? +i.value : i.value; save(); renderMine(d); if (f === 'sound'){ unlock(); const x = effective(e); sound(x.sound, x.vol); }
    })));
    d.querySelectorAll('[data-up]').forEach(li => li.querySelectorAll('[data-uf]').forEach(i => i.addEventListener('change', () => { const x = u.uploads[li.dataset.up]; x[i.dataset.uf] = i.type === 'number' ? (i.value === '' ? 0 : +i.value) : i.value.slice(0, 40); save(); })));
    d.querySelector('#smUp').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const up = await fileToUpload(f); u.uploads['my_' + Date.now().toString(36)] = up; if (!save()){ say('Browser storage is full.'); return; } renderMine(d); } catch (er) { say(er.message); } });
    d._h = function(e){
      const b = e.target.closest('button'); if (!b || !d.contains(b)) return;
      if (b.dataset.mprev){ unlock(); const x = effective(b.dataset.mprev); sound(x.sound, x.vol); }
      if (b.dataset.uprev){ unlock(); sound(b.dataset.uprev, .8); }
      if (b.dataset.udel){ delete u.uploads[b.dataset.udel]; Object.values(u.ev).forEach(m => { if (m.sound === b.dataset.udel) m.sound = ''; }); save(); renderMine(d); }
      if (b.hasAttribute('data-mreset')){ localStorage.removeItem(UKEY + meId()); renderMine(d); }
    };
  }

  window.BotanicaSounds = { EVENTS, BUILT, play: sound, fire, effective, salon, user, renderSettings, openMine, unlock, check, lastPlayed, get unlocked(){ return unlocked; } };
})();
