/* Owner dashboard (demo). Works on the same SBAPI as the public pages, so a booking made on book.html shows here at once. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $('#view'), tools = $('#viewTools'), title = $('#viewTitle'), modal = $('#modal');
  const CAT_COL = { colour: '#B26E3C', balayage: '#C9A04E', cutting: '#2F4A3A', styling: '#7F9B84', treatments: '#6C7FA0', addons: '#8E8A80' };
  const STATUSES = ['booked', 'arrived', 'done', 'no-show'];
  const PPM = 1.3; // pixels per minute in the diary
  const VIEWS = { overview: 'Overview', calendar: 'Diary', staff: 'Staff', services: 'Services & prices', clients: 'Contact details', settings: 'Settings' };
  const ui = { cal: { mode: 'day', date: U.today(), staff: 'emma-sophie' }, client: null, clientQ: '' };
  let D = null;

  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); };
  const pill = s => `<span class="pill st-${esc(s)}">${esc(s)}</span>`;
  const RL = window.BotanicaRoles || null;
  const LB = window.BotanicaLabels || null; // client labels (assets/labels.js)
  const chips = (cid, max) => { try { return LB && cid ? LB.chips(cid, { max: max || 3 }) : ''; } catch (e) { return ''; } };
  const own = () => RL ? RL.scopeStaffId() : null; // stylists see only their own diary and clients
  async function load(){
    D = await api.snapshot(); D.staff.sort((a, b) => (a.order || 0) - (b.order || 0));
    const me = own();
    if (me){ D.bookings = D.bookings.filter(b => b.staffId === me); const ids = new Set(D.bookings.map(b => b.clientId)); D.clients = D.clients.filter(c => ids.has(c.id)); ui.cal.staff = me; }
  }
  const MOVED = { courses: 'courses-admin.html#courses', offers: 'offers.html#offers', discounts: 'offers.html#discounts', vouchers: 'offers.html#vouchers' }; // v20: these live on offers.html; old links still work
  const VIEW_AREA = { calendar: 'calendar', staff: 'staff', services: 'settings', clients: 'clients', courses: 'courses', settings: 'settings' };
  const staffBy = id => D.staff.find(s => s.id === id);
  const svcBy = id => D.services.find(s => s.id === id);
  const clientBy = id => D.clients.find(c => c.id === id);
  const weekOf = d => { const x = U.parseISO(d); const dow = (x.getDay() + 6) % 7; const mon = U.addDays(d, -dow); return [...Array(7)].map((_, i) => U.addDays(mon, i)); };
  const liveB = b => !['cancelled', 'no-show'].includes(b.status);

  /* ---------------- login ---------------- */
  const shell = $('#shell'), login = $('#login');
  function enter(){ login.hidden = true; shell.hidden = false; route(); }
  if (sessionStorage.getItem('sb-dash') === '1') enter();
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const p = $('#lgPass');
    if (!p.value){ p.setAttribute('aria-invalid', 'true'); $('#lgPass-err').textContent = 'Type any password (demo).'; p.focus(); return; }
    sessionStorage.setItem('sb-dash', '1'); enter();
  });

  /* ---------------- routing ---------------- */
  async function route(focus){
    const key = (location.hash || '#overview').slice(1).split('?')[0];
    if (MOVED[key]){ location.replace(MOVED[key]); return; }
    if (LB) await LB.ready().catch(() => {});
    const v = VIEWS[key] ? key : 'overview';
    await load();
    if (window.DESK && DESK.mark) DESK.mark();
    const pend = D.enrolments.filter(e => e.status === 'pending').length + D.models.filter(m => m.status === 'pending').length;
    const ct = $('#ctCourses'); if (ct){ ct.hidden = !pend; ct.textContent = pend; }
    title.textContent = VIEWS[v]; tools.innerHTML = '';
    document.title = VIEWS[v] + ' | Botanica desk (Demo)';
    view.classList.toggle('desk-free', v === 'overview'); if (v !== 'overview') view.classList.remove('rl-nomoney');
    if (RL){ RL.dashArea = VIEW_AREA[v] || null;
      if (VIEW_AREA[v] && !RL.can(VIEW_AREA[v], 'view')){ view.innerHTML = RL.blockedCard(VIEW_AREA[v]); RL.log('Blocked view', v); if (focus) title.focus(); return; } }
    R[v]();
    if (v === 'settings' && window.BotanicaSounds && RL && RL.can('settings', 'edit')){ const box = document.createElement('section'); box.className = 'panel'; box.id = 'sndPanel'; view.appendChild(box); window.BotanicaSounds.renderSettings(box); }
    if (focus) title.focus();
  }
  window.addEventListener('hashchange', () => { if (!shell.hidden) route(true); });
  // a label or follow-up changed: refresh the chips without touching a form someone is filling in
  let lbT = 0;
  window.addEventListener('botanica:labels', () => { clearTimeout(lbT); lbT = setTimeout(() => {
    if (shell.hidden || modal.open || !D) return;
    $$('[data-chips]', view).forEach(el => { el.innerHTML = chips(el.dataset.chips, 3); });
    const nd = $('#ovNeeds'); if (nd && ui.needs) nd.innerHTML = ui.needs();
  }, 150); });

  const R = {};

  /* ---------------- overview: the salon at a glance (Botanica desk) ---------------- */
  const K = window.DESK || { ic: () => '', countUp(){}, RM: true };
  const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const monthKey = d => d.slice(0, 7);
  const monthLabel = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IE', { month: 'long', year: 'numeric' }); };
  const prevMonth = k => { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  ui.month = ui.month || monthKey(U.today());
  R.overview = () => {
    const t = U.today(), wk = weekOf(t);
    // the floor shows today, or the next open day when the salon is closed today
    const day = openDay();
    const shut = api.closureFor(D.settings, t);
    const isToday = day === t, at = hm(new URLSearchParams(location.search).get('at'));
    const nowMin = at != null ? at : isToday ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
    const nowT = nowMin >= 0 ? U.toTime(nowMin) : '';
    const dayB = D.bookings.filter(b => b.date === day && b.status !== 'cancelled').sort((a, b) => a.start < b.start ? -1 : 1)
      .map(b => ({ b, s0: U.toMin(b.start), s1: U.toMin(b.start) + b.duration, svc: svcBy(b.serviceId) || {}, cl: clientBy(b.clientId) || {}, st: staffBy(b.staffId) || {} }));
    const live = dayB.filter(x => x.b.status !== 'no-show');
    const sh = D.settings.salonHours[U.dayKey(day)] || ['09:00', '18:00'], o0 = U.toMin(sh[0]), o1 = U.toMin(sh[1]);
    const act = D.staff.filter(s => s.active !== false && (!own() || s.id === own()));
    const chairs = act.map(s => { const h = api.staffDayHours(s, D.settings, day, D.timeOff); const mine = live.filter(x => x.b.staffId === s.id);
      return { s, h, mine, cur: mine.find(x => x.s0 <= nowMin && x.s1 > nowMin), next: mine.find(x => x.s0 > nowMin) }; });
    const arrivals = live.filter(x => x.s0 >= nowMin && !['done', 'arrived'].includes(x.b.status)).slice(0, 5);
    const weekB = D.bookings.filter(b => wk.includes(b.date) && liveB(b)), rev = weekB.reduce((s, b) => s + (b.price || 0), 0);
    const last30 = D.bookings.filter(b => b.date < t && b.date >= U.addDays(t, -30)), ns = last30.filter(b => b.status === 'no-show').length;
    const online = D.bookings.filter(b => b.source === 'online' && !b.sample).length;
    const occ = act.map(s => { let work = 0, booked = 0;
      wk.forEach(d => { const h = api.staffDayHours(s, D.settings, d, D.timeOff); if (h) work += h[1] - h[0]; });
      weekB.filter(b => b.staffId === s.id).forEach(b => booked += b.duration);
      return { s, pct: work ? Math.min(100, Math.round(booked / work * 100)) : 0, work }; });
    const worked = occ.filter(o => o.work);
    const avgOcc = Math.round(worked.reduce((a, o) => a + o.pct, 0) / Math.max(1, worked.length));
    const peak = (() => { let best = o0, n = -1; for (let m = o0; m < o1; m += 30){ const k = live.filter(x => x.s0 <= m && x.s1 > m).length; if (k > n){ n = k; best = m; } } return { t: U.toTime(best), n }; })();
    const off = chairs.filter(c => !c.h).map(c => c.s.name);
    const inChair = chairs.filter(c => c.cur).length;
    const pendE = D.enrolments.filter(e => e.status === 'pending').length, pendM = D.models.filter(m => m.status === 'pending').length;
    const sess = D.sessions.filter(s => s.date >= t).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 4);
    const left = s => s.seats - D.enrolments.filter(e => e.sessionId === s.id && !['declined', 'cancelled'].includes(e.status)).length;
    const col = x => CAT_COL[x.svc.cat] || '#7F9B84';
    const hr = new Date().getHours(), owner = (D.staff.find(s => s.role === 'Owner') || {}).name || 'there';
    const dayLong = esc(U.fmtDate(day, { weekday: 'long', month: 'long' }));
    tools.innerHTML = `<a class="dbtn pri" href="#calendar">${K.ic('comb')}Open the diary</a><a class="dbtn" href="book.html" target="_blank" rel="noopener">Public booking page</a>`;
    const nextIn = isToday && arrivals[0];
    let h = `<section id="ovWeb"></section><div class="ov-hello"><div><h2>${hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}, ${esc(owner)}.</h2>
      <p>${live.length ? `<b>${live.length} client${live.length > 1 ? 's' : ''}</b> ${isToday ? 'today' : 'on ' + dayLong}. Busiest at <b>${peak.t}</b>, with ${peak.n} chair${peak.n === 1 ? '' : 's'} going${off.length ? `; ${esc(off.join(' and '))} ${off.length > 1 ? 'are' : 'is'} off` : ''}.` : `Nothing is booked ${isToday ? 'today' : 'on ' + dayLong} yet.`}</p>
      <span class="when">${isToday ? '' : `The salon is closed today${shut && shut.label ? ' (' + esc(shut.label) + ')' : ''}, so this shows ${dayLong}, the next open day. `}${at != null ? 'Preview at ' + nowT + '.' : ''}</span></div>
      ${nextIn ? `<div><button class="dbtn pri" type="button" data-ov="checkin" data-id="${nextIn.b.id}">${K.ic('scissors')}Check in ${esc((nextIn.cl.name || 'client').split(' ')[0])}</button></div>` : ''}</div>
    <div class="ov-stats">
      <div class="kpi">${K.ic('comb')}<div class="v" data-count="${live.length}">${live.length}</div><div class="k">${isToday ? 'bookings today' : 'bookings on ' + esc(U.fmtDate(day))} · ${inChair} in the chair, ${live.filter(x => x.b.status === 'done').length} done</div></div>
      <div class="kpi money">${K.ic('receipt')}<div class="v" data-count="${Math.round(rev)}" data-pre="€">€${Math.round(rev).toLocaleString('en-IE')}</div><div class="k">${weekB.length} bookings this week, from "from" prices</div></div>
      <div class="kpi">${K.ic('mirror')}<div class="v" data-count="${avgOcc}" data-suf="%">${avgOcc}%</div><div class="k">chair time this week (booked ÷ rota)</div></div>
      <div class="kpi">${K.ic('bubbles')}<div class="v" data-count="${ns}">${ns}</div><div class="k">no-shows in 30 days (${last30.length ? Math.round(ns / last30.length * 1000) / 10 : 0}%) · ${online} new online bookings</div></div>
    </div>`;
    // the floor: a chair and a mirror per stylist; the lamp lights and the client sits in the chair while busy
    h += `<section class="ov-sec" aria-labelledby="ovFloor"><h2 class="ov-h" id="ovFloor">${K.ic('chair')}The floor</h2><p class="ov-sub">${nowT ? `At ${nowT}: ${inChair} of ${chairs.filter(c => c.h).length} chairs busy.` : `${chairs.filter(c => c.h).length} stylists in on ${dayLong}. Doors open at ${sh[0]}.`} Tap a chair to open its booking.</p>
      <div class="ov-floor"><div class="ov-chairs" style="--n:${chairs.length}">${chairs.map((c, i) => {
        const busy = !!c.cur, offd = !c.h, x = c.cur || c.next, cc = busy ? col(c.cur) : '#7F9B84';
        const leftPct = busy ? Math.round((c.cur.s1 - nowMin) / c.cur.b.duration * 100) : 0;
        const what = offd ? 'Off' : busy ? `${esc((c.cur.svc.name || '').split(',')[0])}, till ${U.toTime(c.cur.s1)}` : c.next ? `Free · next ${c.next.b.start} ${esc((c.next.cl.name || '').split(' ')[0])}` : 'Free';
        const open = x && !offd ? `button type="button" data-act="edit-booking" data-id="${x.b.id}"` : 'a href="#calendar"', close = x && !offd ? 'button' : 'a';
        return `<${open} class="ov-st${busy ? ' busy' : ''}${offd ? ' off' : ''}" aria-label="${esc(c.s.name)}: ${what}">
        <svg viewBox="0 0 120 170" aria-hidden="true"><defs><radialGradient id="ovg${i}" cx=".5" cy="0" r=".9"><stop style="stop-color:var(--i-f7d99a)" offset="0" stop-opacity=".55"/><stop style="stop-color:var(--i-f7d99a)" offset="1" stop-opacity="0"/></radialGradient>
          <linearGradient id="ovm${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--i-${busy ? 'glass-b1' : 'glass-1'})"/><stop offset="1" style="stop-color:var(--i-${busy ? 'glass-b2' : 'glass-2'})"/></linearGradient>
          <clipPath id="ovc${i}"><path d="M24 96V42a36 36 0 0 1 72 0v54z"/></clipPath><clipPath id="ovp${i}"><circle cx="60" cy="50" r="17"/></clipPath></defs>
          <ellipse class="glow" cx="60" cy="24" rx="58" ry="72" fill="url(#ovg${i})"/>
          <path d="M24 96V42a36 36 0 0 1 72 0v54z" fill="url(#ovm${i})" style="stroke:var(--i-${busy ? 'd2a65a' : 'frame'})" stroke-width="2.6"/>
          <g clip-path="url(#ovc${i})"><rect style="fill:var(--i-fff)" class="shine" x="30" y="0" width="14" height="110" opacity=".18" transform="skewX(-18)"/></g>
          ${c.s.photo ? `<image href="${c.s.photo}" x="43" y="31" width="34" height="42.5" preserveAspectRatio="xMidYMid slice" clip-path="url(#ovp${i})"${offd ? ' opacity=".6"' : ''}/>` : `<circle cx="60" cy="50" r="17" style="fill:var(--i-16291f)"/><text x="60" y="55" text-anchor="middle" font-family="Instrument Serif,serif" font-style="italic" font-size="15" style="fill:var(--i-d2a65a)">${esc(U.initials(c.s.name))}</text>`}<circle cx="60" cy="50" r="17" fill="none" style="stroke:var(--i-${busy ? 'd2a65a' : 'frame'})" stroke-width="2.2"/>
          <path d="M60 2c-4 0-7 3-7 7 4 0 7-3 7-7zm0 0c4 0 7 3 7 7-4 0-7-3-7-7z" style="fill:var(--i-${busy ? 'd2a65a' : '6e6446'})"/>
          <rect style="fill:var(--i-6e5a3a)" x="8" y="96" width="104" height="6" rx="2"/>
          ${offd ? `<path style="fill:var(--i-2b3a30);stroke:var(--i-5e7262)" d="M34 104c0-8 52-8 52 0l6 40H28z" stroke-dasharray="3 3"/>` : `
          <rect style="fill:var(--i-0e1a13);stroke:var(--i-3e5a48)" x="38" y="104" width="44" height="34" rx="10"/>
          ${busy ? `<g class="client" style="animation-delay:${250 + i * 80}ms"><path d="M30 140c2-20 14-30 30-30s28 10 30 30z" fill="${cc}"/><circle style="fill:var(--i-e8d7c3)" cx="60" cy="98" r="14"/><path style="fill:var(--i-4a3426)" d="M45 97c0-10 6-16 15-16s15 6 15 16c-3-6-8-8-15-8s-12 2-15 8z"/><text style="fill:var(--i-fff)" x="60" y="131" text-anchor="middle" font-family="Inter,sans-serif" font-weight="600" font-size="12.5">${esc(U.initials(c.cur.cl.name || '?'))}</text></g>` : ''}
          <rect style="fill:var(--i-24382c)" x="28" y="136" width="64" height="9" rx="4"/><rect style="fill:var(--i-8c7448)" x="57" y="145" width="6" height="14"/><ellipse style="fill:var(--i-8c7448)" cx="60" cy="161" rx="22" ry="4"/>`}
          ${busy ? `<circle cx="104" cy="118" r="9" fill="none" stroke="rgba(241,238,230,.2)" stroke-width="3"/><circle style="stroke:var(--i-d2a65a)" class="prog" cx="104" cy="118" r="9" fill="none" stroke-width="3" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" data-to="${100 - leftPct}" transform="rotate(-90 104 118)"/>` : ''}
        </svg><div class="nm">${esc(c.s.name)}</div><div class="wt">${what}</div></${close}>`; }).join('')}</div></div></section>`;
    // the day as a growing vine, a leaf bud per booking, and who arrives next
    const W = 1000, H = 330, x0 = 30, x1 = W - 20, X = m => x0 + (m - o0) / Math.max(1, o1 - o0) * (x1 - x0), Y = x => 165 + Math.sin(x / 110) * 42;
    let stem = ''; for (let x = x0; x <= x1; x += 5) stem += (stem ? 'L' : 'M') + x + ' ' + Y(x).toFixed(1);
    let vine = `<svg class="ov-vine" viewBox="0 0 ${W} ${H}" role="img" aria-label="${live.length} bookings across the day">`;
    for (let m = Math.ceil(o0 / 60) * 60; m <= o1; m += 60) vine += `<text class="tk" x="${X(m)}" y="${H - 4}" text-anchor="middle">${U.toTime(m)}</text>`;
    vine += `<path class="stem" d="${stem}" style="--l:1200"/>`;
    live.forEach((x, i) => { const px = X(x.s0 + 8), up = i % 2 ? -1 : 1, len = 24 + x.b.duration / 5, r = up * (12 + (i % 4) * 12) + (up > 0 ? 180 : 0), f = n => (len * n).toFixed(1);
      vine += `<g transform="translate(${px.toFixed(1)} ${Y(px).toFixed(1)})"><path class="bud" data-act="edit-booking" data-id="${x.b.id}" d="M0 0c-${f(.35)} -${f(.45)} -${f(.25)} -${f(1)} 0 -${f(1)}c${f(.25)} 0 ${f(.35)} ${f(.55)} 0 ${f(1)}z" fill="${col(x)}" style="--r:${r}deg;animation-delay:${500 + i * 35}ms"><title>${x.b.start} ${esc(x.cl.name || '')}, ${esc(x.svc.name || '')} with ${esc(x.st.name || '')}</title></path></g>`; });
    if (nowMin > o0 && nowMin < o1){ const nx = X(nowMin); vine += `<line style="stroke:var(--i-d2a65a)" x1="${nx}" x2="${nx}" y1="22" y2="${H - 22}" stroke-dasharray="2 4"/><circle style="fill:var(--i-d2a65a)" cx="${nx}" cy="${Y(nx)}" r="6"/><text style="fill:var(--i-d2a65a)" x="${nx + 8}" y="32" font-family="DM Mono,monospace" font-size="12">${nowT}</text>`; }
    vine += '</svg>';
    const notes = [];
    const seen = a => !RL || RL.can(a, 'view');
    if (pendE && seen('courses')) notes.push(['head', `${pendE} course enrolment${pendE > 1 ? 's' : ''} waiting for a yes`, 'courses-admin.html#students']);
    if (pendM && seen('courses')) notes.push(['head', `${pendM} model application${pendM > 1 ? 's' : ''} to review`, 'courses-admin.html#models']);
    if (ns && seen('clients')) notes.push(['bubbles', `${ns} no-show${ns > 1 ? 's' : ''} in the last 30 days`, 'crm.html']);
    if (off.length) notes.push(['chair', `Off ${isToday ? 'today' : 'that day'}: ${off.join(', ')}`, '#staff']);
    // follow-ups due today or late come first (labels.js keeps them, per client)
    ui.needs = () => { let due = []; try { due = LB && seen('clients') ? LB.followUps().filter(f => f.late || f.dueToday) : []; } catch (e) {}
      const fu = due.slice(0, 3).map(f => ['clock', `${f.late ? 'Late' : 'Today'}: ${(clientBy(f.cid) || {}).name || 'Client'}, ${f.text}`, 'crm.html#client=' + encodeURIComponent(f.cid), 'fu']);
      if (due.length > 3) fu.push(['clock', `${due.length - 3} more follow-ups due`, 'crm.html#labels', 'fu']);
      return fu.concat(notes).map(n => `<li${n[3] ? ' class="fu"' : ''}><a href="${n[2]}">${K.ic(n[0])}<span>${esc(n[1])}</span></a></li>`).join('') || '<li class="none">Nothing is waiting for you.</li>'; };
    h += `<div class="ov-two ov-sec">
      <section class="ov-panel" aria-labelledby="ovDay"><h2 class="ov-h" id="ovDay">${K.ic('leaf', 'sway')}The day, growing</h2><p class="ov-sub">Every bud is a booking; its colour is the service. Tap a bud to open it.</p>
        ${live.length ? `<div class="ov-vine-wrap">${vine}</div><div class="ov-legend">${D.categories.filter(c => c.id !== 'addons').map(c => `<span><i style="background:${CAT_COL[c.id]}"></i>${esc(c.name)}</span>`).join('')}</div>` : '<p class="ov-empty">No bookings yet for this day.</p>'}</section>
      <section class="ov-panel" aria-labelledby="ovNext"><h2 class="ov-h" id="ovNext">${K.ic('clock')}Arriving next</h2><p class="ov-sub">${nowT ? 'from ' + nowT : 'from opening, ' + esc(U.fmtDate(day))}</p>
        <div class="ov-cards">${arrivals.map(x => `<button type="button" class="ov-pc" data-act="edit-booking" data-id="${x.b.id}" style="--c:${col(x)}"><span class="t">${x.b.start}</span><b>${esc(x.cl.name || 'Walk-in')}</b><span class="ov-chips" data-chips="${esc(x.b.clientId || '')}">${chips(x.b.clientId, 3)}</span><span class="ov-with">${esc(x.svc.name || '')}, with ${K.face ? K.face(x.st, 'xs') : ''}${esc(x.st.name || '')}</span></button>`).join('') || '<p class="ov-empty">No more arrivals.</p>'}</div>
        <h3 class="ov-h3">Needs you</h3><ul class="ov-notes" id="ovNeeds">${ui.needs()}</ul></section></div>`;
    if (RL){ const mine = RL.myTasks(), today = U.today(), canAssign = RL.can('staff', 'edit') || RL.can('settings', 'approve');
      h += `<section class="ov-sec ov-panel" aria-labelledby="ovTasks"><h2 class="ov-h" id="ovTasks">${K.ic('receipt')}My tasks</h2><p class="ov-sub">For ${esc(RL.me().name)} (${esc(RL.role().name)}).${canAssign ? ' <a class="ov-link" href="access.html#tasks">Assign tasks to the team</a>' : ''}</p>
        <ul class="ov-tasks">${mine.map(tk => `<li class="${tk.status === 'done' ? 'done' : ''}${tk.status !== 'done' && tk.due && tk.due < today ? ' late' : ''}"><label><input type="checkbox" data-task="${tk.id}" ${tk.status === 'done' ? 'checked' : ''}><span>${esc(tk.title)}</span></label><small>${tk.due ? (tk.status !== 'done' && tk.due < today ? 'overdue, ' : 'due ') + esc(U.fmtDate(tk.due)) : 'no due date'}</small></li>`).join('') || '<li class="none">Nothing assigned to you.</li>'}</ul></section>`; }
    h += '<div data-smart-card></div>';
    h += `<section class="ov-sec ov-panel" id="ovMonth" aria-labelledby="ovMonthH"></section>`;
    h += `<div class="ov-two ov-sec"><section class="ov-panel" aria-labelledby="ovMir"><h2 class="ov-h" id="ovMir">${K.ic('mirror')}Chair time this week</h2><p class="ov-sub">Ribbons rise with booked time ÷ hours on the rota, ${esc(U.fmtDate(wk[0]))} to ${esc(U.fmtDate(wk[6]))}.</p>
        <div class="ov-mirrors" style="--n:${occ.length}">${occ.map((o, i) => { const top = 26 + (1 - o.pct / 100) * 150; return `<div class="ov-mr"><svg viewBox="0 0 110 200" role="img" aria-label="${esc(o.s.name)} ${o.work ? o.pct + '%' : 'off'}">
          <defs><clipPath id="ovmc${i}"><path d="M12 196V58a43 43 0 0 1 86 0v138z"/></clipPath></defs>
          <path style="fill:var(--i-16291f)" d="M12 196V58a43 43 0 0 1 86 0v138z"/>
          <g clip-path="url(#ovmc${i})"><g class="rb" style="transform:translateY(200px);transition-delay:${i * 80}ms" data-y="${top}">
            <path style="fill:var(--i-8fae95)" d="M-20 0c20-10 40 10 60 0s40-10 60 0 40 10 60 0V220H-20z" opacity=".55"/><path style="fill:var(--i-b9cdb8)" d="M-20 10c20-10 40 10 60 0s40-10 60 0 40 10 60 0V220H-20z" opacity=".5"/><path style="fill:var(--i-e6dcc4)" d="M-20 22c20-10 40 10 60 0s40-10 60 0 40 10 60 0V220H-20z" opacity=".6"/></g>
            <path d="M30 40l18-18M30 58l30-30" stroke="rgba(241,238,230,.2)" stroke-width="3" stroke-linecap="round"/></g>
          <path style="stroke:var(--i-d2a65a)" d="M12 196V58a43 43 0 0 1 86 0v138z" fill="none" stroke-width="2.4"/><path style="stroke:var(--i-b8893a)" d="M5 196V58a50 50 0 0 1 100 0v138" fill="none" stroke-width="1" opacity=".6"/>
          <path style="fill:var(--i-d2a65a)" d="M55 6c-5 0-8 4-8 8 4 0 8-3 8-8zm0 0c5 0 8 4 8 8-4 0-8-3-8-8z"/>
          <text style="fill:var(--i-0f1d16)" x="55" y="186" text-anchor="middle" font-family="DM Mono,monospace" font-size="15" font-weight="500">${o.work ? o.pct + '%' : 'off'}</text></svg><div class="nm">${K.face ? K.face(o.s, 'xs') : ''}${esc(o.s.name)}</div></div>`; }).join('')}</div></section>
      <section class="ov-panel" aria-labelledby="ovCourses"><h2 class="ov-h" id="ovCourses">${K.ic('head')}Upcoming courses</h2><p class="ov-sub">${pendM} model applications and ${pendE} enrolments waiting. <a class="ov-link" href="courses-admin.html#students">Open the academy</a></p>
        <ul class="ov-courses">${sess.map(s => { const c = D.courses.find(x => x.id === s.courseId) || {}; return `<li><span>${esc(U.fmtDate(s.date))}</span><b>${esc(s.title || c.title)}</b><span>${left(s)}/${s.seats} left</span></li>`; }).join('') || '<li>No sessions planned.</li>'}</ul></section></div>
    <p class="ov-foot">Sample clients and bookings are fictional, generated for the demo. Real bookings made on the public site are marked "online".</p>`;
    view.innerHTML = h;
    view.classList.toggle('rl-nomoney', !!RL && !RL.can('finance', 'view') && !RL.can('analytics', 'view'));
    if (window.DeskMonth) DeskMonth.render($('#ovWeb'), { D, api, toast });
    renderMonth();
    K.countUp(view);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('.ov-st .prog', view).forEach(el => el.style.strokeDashoffset = el.dataset.to);
      $$('.ov-mr .rb', view).forEach(g => g.style.transform = `translateY(${g.dataset.y}px)`);
    }));
    $$('[data-task]', view).forEach(cb => cb.addEventListener('change', () => { RL.setTask(cb.dataset.task, cb.checked ? 'done' : 'open'); toast(cb.checked ? 'Task done.' : 'Task reopened.'); R.overview(); }));
    const ci = $('[data-ov="checkin"]', view);
    ci && ci.addEventListener('click', async () => { const b = D.bookings.find(x => x.id === ci.dataset.id); if (!b) return; await api.update('bookings', b.id, { status: 'arrived' }); toast(`${((clientBy(b.clientId) || {}).name || 'Client').split(' ')[0]} is checked in for ${(staffBy(b.staffId) || {}).name || 'the team'}.`); await load(); R.overview(); });
  };

  /* this month: clients, bookings, revenue estimate, and who worked most */
  function renderMonth(){
    const box = $('#ovMonth'); if (!box) return;
    const mk = ui.month, pk = prevMonth(mk);
    const all = D.bookings.filter(liveB);
    const inM = k => all.filter(b => monthKey(b.date) === k);
    const cur = inM(mk), prev = inM(pk);
    const first = {}; all.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(b => { if (!first[b.clientId]) first[b.clientId] = b.date; });
    D.clients.forEach(c => { if (c.created && (!first[c.id] || c.created < first[c.id])) first[c.id] = c.created; }); // new = joined (client record or first visit) this month
    const uniq = [...new Set(cur.map(b => b.clientId))], neu = uniq.filter(id => first[id] && monthKey(first[id]) === mk).length;
    const sum = a => a.reduce((s, b) => s + (b.price || 0), 0), revC = sum(cur), revP = sum(prev);
    const delta = (a, b) => b ? Math.round((a - b) / b * 100) : null;
    const dR = delta(revC, revP), dB = delta(cur.length, prev.length);
    const dTxt = d => d == null ? 'no data for the month before' : `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}%</span> vs ${esc(monthLabel(pk).split(' ')[0])}`;
    const months = [...new Set(D.bookings.map(b => monthKey(b.date)).concat([monthKey(U.today())]))].sort().reverse();
    const board = D.staff.filter(s => s.active !== false).map(s => { const m = cur.filter(b => b.staffId === s.id);
      return { s, mins: m.reduce((a, b) => a + b.duration, 0), clients: new Set(m.map(b => b.clientId)).size, rev: sum(m), n: m.length }; }).sort((a, b) => b.mins - a.mins);
    const maxM = Math.max(1, ...board.map(x => x.mins));
    const hrs = m => (Math.round(m / 6) / 10).toLocaleString('en-IE');
    box.innerHTML = `<div class="ov-month-head"><div><h2 class="ov-h" id="ovMonthH">${K.ic('swatch')}This month</h2><p class="ov-sub" style="margin:0">Done and booked visits in ${esc(monthLabel(mk))}; cancellations and no-shows left out. Revenue is an estimate from "from" prices.</p></div>
      <label for="ovMonthPick">Month <select id="ovMonthPick">${months.map(k => `<option value="${k}" ${k === mk ? 'selected' : ''}>${esc(monthLabel(k))}</option>`).join('')}</select></label></div>
      <div class="ov-mstats">
        <div class="ov-ms"><div class="k">${K.ic('people')}Clients</div><div class="v" data-count="${uniq.length}">${uniq.length}</div><div class="s"><b>${neu}</b> new · <b>${uniq.length - neu}</b> returning</div><div class="ov-split" aria-hidden="true"><i style="width:${uniq.length ? neu / uniq.length * 100 : 0}%;background:#D2A65A"></i><i style="flex:1;background:#8FAE95"></i></div></div>
        <div class="ov-ms"><div class="k">${K.ic('comb')}Bookings</div><div class="v" data-count="${cur.length}">${cur.length}</div><div class="s">${dTxt(dB)}</div></div>
        <div class="ov-ms money"><div class="k">${K.ic('receipt')}Revenue estimate</div><div class="v" data-count="${Math.round(revC)}" data-pre="€">€${Math.round(revC).toLocaleString('en-IE')}</div><div class="s">${dTxt(dR)}${revP ? ` (€${Math.round(revP).toLocaleString('en-IE')})` : ''}</div></div>
        <div class="ov-ms" id="ovMembers" hidden><div class="k">${K.ic('laurel')}Members &amp; offers</div><div class="v" id="ovMemV">0</div><div class="s" id="ovMemS"></div></div>
      </div>
      <h3 class="ov-h" style="font-size:24px;margin-top:6px">${K.ic('chair')}Who worked most</h3><p class="ov-sub">Ranked by booked hours in the chair, with clients served and the revenue estimate.</p>
      <ol class="ov-board">${board.map((x, i) => `<li class="${i === 0 && x.mins ? 'top' : ''}"><span class="rk">${i + 1}</span>
        ${x.s.photo ? `<span class="mm mm-photo">${K.face ? K.face(x.s) : ''}</span>` : `<svg class="mm" viewBox="0 0 54 62" aria-hidden="true"><path style="fill:var(--i-16291f);stroke:var(--i-d2a65a)" d="M8 60V24a19 19 0 0 1 38 0v36z" stroke-width="2"/><path style="stroke:var(--i-c3d0c3)" d="M19 40v-8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8" fill="none" stroke-width="2"/><path style="fill:var(--i-c3d0c3)" d="M15 40h24v5H15z"/><path style="stroke:var(--i-c3d0c3)" d="M27 45v8M20 57l7-4 7 4" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`}
        <div class="who"><b>${esc(x.s.name)}${i === 0 && x.mins ? K.ic('crown') : ''}</b><small>${x.n} booking${x.n === 1 ? '' : 's'}</small><div class="rib"><i data-w="${Math.round(x.mins / maxM * 100)}"></i></div></div>
        <span class="n">${hrs(x.mins)} h<small>in the chair</small></span><span class="n c2">${x.clients}<small>clients</small></span><span class="n c3 money">€${Math.round(x.rev).toLocaleString('en-IE')}<small>estimate</small></span></li>`).join('')}</ol>
      <p class="ov-foot">Demo data covers three weeks either side of today, so months at the edges are only partly filled.</p>`;
    $('#ovMonthPick', box).addEventListener('change', e => { ui.month = e.target.value; renderMonth(); });
    K.countUp(box);
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.ov-board .rib i', box).forEach(i => i.style.width = i.dataset.w + '%')));
    // optional: members module stats, shown only when that module is on the page
    const M = window.BotanicaMember, card = $('#ovMembers', box);
    if (M && card){
      try {
        Promise.resolve(typeof M.stats === 'function' ? M.stats() : null).then(st => {
          if (!st) return;
          let mem = []; try { mem = JSON.parse(localStorage.getItem('botanica.member.members') || '[]'); } catch (e) {}
          const joined = mem.filter(m => String(m.created || '').slice(0, 7) === mk).length;
          const rd = Array.isArray(st.offers) ? st.offers.reduce((a, o) => a + (o.redemptions || 0), 0) : 0;
          const co = st.checkout || {}, rv = st.reviews || {};
          $('#ovMemV', box).textContent = joined;
          $('#ovMemS', box).innerHTML = `member sign-ups this month (${st.members || 0} members in all)<br><b>${rd}</b> offer redemptions · <b>${co.abandoned || 0}</b> checkouts left, <b>${co.recovered || 0}</b> recovered${rv.count ? ` · reviews <b>${rv.avg}</b>★ (${rv.count})` : ''}`;
          card.hidden = false;
        }).catch(() => {});
      } catch (e) {}
    }
  }

  /* ---------------- calendar ---------------- */
  function calBounds(){
    let a = 24 * 60, z = 0;
    Object.values(D.settings.salonHours).forEach(h => { if (h){ a = Math.min(a, U.toMin(h[0])); z = Math.max(z, U.toMin(h[1])); } });
    return [a - 30, z + 30];
  }
  function columns(){
    const c = ui.cal;
    if (c.mode === 'day') return D.staff.filter(s => s.active !== false && (!own() || s.id === own())).map(s => ({ date: c.date, staffId: s.id, head: `${api.portrait(s, { size: 'xs', alt: '' })}<span class="who">${esc(s.name)}<small>${esc(s.role.replace('Senior Stylist', 'Senior').replace('Junior Stylist', 'Junior'))}</small></span>` }));
    return weekOf(c.date).map(d => ({ date: d, staffId: c.staff, head: `<span class="who">${U.parseISO(d).toLocaleDateString('en-IE', { weekday: 'short' })} ${U.parseISO(d).getDate()}<small>${U.parseISO(d).toLocaleDateString('en-IE', { month: 'short' })}</small></span>` }));
  }
  // today, or the next day the salon is open
  const openDay = () => { const t = U.today(); for (let i = 0; i < 22; i++){ const d = U.addDays(t, i); if (D.settings.salonHours[U.dayKey(d)] && !api.closureFor(D.settings, d)) return d; } return t; };
  R.calendar = () => {
    const c = ui.cal; if (!c.begun){ c.begun = true; if (c.date === U.today()) c.date = openDay(); } // on a closed day the diary opens on the next open one; Today still goes to today
    tools.innerHTML = `<button class="dbtn pri" data-act="new-booking">+ New booking</button><button class="dbtn" data-act="csv" data-what="bookings">Export CSV</button>`;
    const [a, z] = calBounds(), H = (z - a) * PPM;
    const cols = columns();
    const colW = c.mode === 'day' ? 150 : 170;
    const lbl = c.mode === 'day' ? U.fmtDate(c.date, { weekday: 'long', month: 'long' }) : 'Week of ' + U.fmtDate(weekOf(c.date)[0], { month: 'long' });
    let html = `<div class="cal-bar" role="toolbar" aria-label="Diary controls">
      <div class="status-pick" role="group" aria-label="View"><button class="dbtn sm" data-act="cal-mode" data-v="day" aria-pressed="${c.mode === 'day'}">Day</button><button class="dbtn sm" data-act="cal-mode" data-v="week" aria-pressed="${c.mode === 'week'}">Week</button></div>
      <button class="dbtn sm" data-act="cal-shift" data-v="-1" aria-label="Previous ${c.mode}">←</button><button class="dbtn sm" data-act="cal-today">Today</button><button class="dbtn sm" data-act="cal-shift" data-v="1" aria-label="Next ${c.mode}">→</button>
      <span class="dlabel">${lbl}</span>
      <label class="sr" for="calDate">Go to date</label><input class="dbtn sm" type="date" id="calDate" value="${c.date}">
      ${c.mode === 'week' ? `<label class="sr" for="calStaff">Stylist</label><select class="dbtn sm" id="calStaff">${D.staff.filter(s => !own() || s.id === own()).map(s => `<option value="${s.id}" ${s.id === c.staff ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
    </div>
    <div class="cal-wrap" id="calWrap"><div class="cal" style="grid-template-columns:56px repeat(${cols.length},${colW}px);grid-template-rows:58px ${H}px">
      <div class="cal-corner"></div>
      ${cols.map(col => `<div class="cal-head">${col.head}</div>`).join('')}
      <div class="cal-times" style="height:${H}px">${(() => { let s = ''; for (let m = Math.ceil(a / 60) * 60; m < z; m += 60) s += `<span style="top:${(m - a) * PPM}px">${U.toTime(m)}</span>`; return s; })()}</div>`;
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    cols.forEach((col, ci) => {
      const st = staffBy(col.staffId);
      const h = st ? api.staffDayHours(st, D.settings, col.date, D.timeOff) : null;
      let inner = '';
      for (let m = Math.ceil(a / 15) * 15; m < z; m += 15) inner += `<div class="hr ${m % 60 === 0 ? 'h' : ''}" style="top:${(m - a) * PPM}px"></div>`;
      if (!h) inner += `<div class="closed" style="top:0;height:${H}px"></div>`;
      else {
        if (h[0] > a) inner += `<div class="closed" style="top:0;height:${(h[0] - a) * PPM}px"></div>`;
        if (h[1] < z) inner += `<div class="closed" style="top:${(h[1] - a) * PPM}px;height:${(z - h[1]) * PPM}px"></div>`;
        for (let m = h[0]; m < h[1]; m += 15) inner += `<button class="slotbtn" data-act="slot" data-col="${ci}" data-t="${U.toTime(m)}" style="top:${(m - a) * PPM}px;height:${15 * PPM}px" aria-label="New booking, ${esc(st.name)}, ${U.fmtDate(col.date)} ${U.toTime(m)}" tabindex="-1"></button>`;
      }
      D.bookings.filter(b => b.date === col.date && b.staffId === col.staffId && b.status !== 'cancelled').forEach(b => {
        const s = svcBy(b.serviceId) || {}, cl = clientBy(b.clientId) || {};
        inner += `<button class="appt s-${b.status}" data-act="edit-booking" data-id="${b.id}" style="--c:${CAT_COL[s.cat] || '#7F9B84'};top:${(U.toMin(b.start) - a) * PPM}px;height:${Math.max(b.duration, 20) * PPM - 2}px" aria-label="${b.start}, ${esc(cl.name || 'Client')}, ${esc(s.name || '')}, ${b.status}. Press Enter to edit."><span class="tag">${b.status === 'booked' ? (b.source === 'online' && !b.sample ? 'online' : '') : esc(b.status)}</span><b>${b.start} ${esc(cl.name || 'Client')}</b><span>${esc(s.name || '')}</span></button>`;
      });
      if (col.date === U.today() && nowMin > a && nowMin < z) inner += `<div class="now-line" style="top:${(nowMin - a) * PPM}px"></div>`;
      html += `<div class="cal-col" data-ci="${ci}" style="height:${H}px">${inner}</div>`;
    });
    html += `</div></div><div class="cal-legend">${D.categories.filter(x => x.id !== 'addons').map(x => `<span><span class="pill" style="background:${CAT_COL[x.id]};color:#fff">&nbsp;</span> ${esc(x.name)}</span>`).join('')}<span>Drag a booking to move it (to another stylist or time). Click an empty slot to book.</span></div>`;
    view.innerHTML = html;
    const wrap = $('#calWrap');
    const first = D.bookings.filter(b => cols.some(c2 => c2.date === b.date && c2.staffId === b.staffId)).map(b => U.toMin(b.start)).sort((x, y) => x - y)[0];
    wrap.scrollTop = Math.max(0, ((ui.cal.date === U.today() ? nowMin - 60 : (first || a)) - a) * PPM - 20);
    $('#calDate').addEventListener('change', e => { if (e.target.value){ ui.cal.date = e.target.value; R.calendar(); } });
    const cs = $('#calStaff'); cs && cs.addEventListener('change', e => { ui.cal.staff = e.target.value; R.calendar(); });
    enableDrag(wrap, cols, a);
  };

  function enableDrag(wrap, cols, a){
    let drag = null;
    wrap.addEventListener('pointerdown', e => {
      const el = e.target.closest('.appt'); if (!el || e.button !== 0) return;
      const r = el.getBoundingClientRect();
      drag = { el, id: el.dataset.id, x0: e.clientX, y0: e.clientY, dy: e.clientY - r.top, moved: false, pid: e.pointerId, left0: el.parentElement.getBoundingClientRect().left };
    });
    wrap.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      if (!drag.moved){ drag.moved = true; drag.el.classList.add('dragging'); try { drag.el.setPointerCapture(drag.pid); } catch (er) {} }
      const colEl = $$('.cal-col', wrap).find(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
      if (!colEl) return;
      const cr = colEl.getBoundingClientRect();
      let m = a + (e.clientY - drag.dy - cr.top) / PPM; m = Math.round(m / 15) * 15;
      drag.ci = +colEl.dataset.ci; drag.min = m;
      drag.el.style.transform = `translateX(${cr.left - drag.left0}px)`;
      drag.el.style.top = (m - a) * PPM + 'px';
    });
    const end = async e => {
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.moved) return; // plain click handled by click handler
      d.el.classList.remove('dragging');
      wrap.dataset.justDragged = '1'; setTimeout(() => delete wrap.dataset.justDragged, 50);
      const col = cols[d.ci]; if (!col) return R.calendar();
      await moveBooking(d.id, col.staffId, col.date, U.toTime(d.min));
    };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', () => { if (drag){ drag = null; R.calendar(); } });
  }
  async function moveBooking(id, staffId, date, start){
    const b = D.bookings.find(x => x.id === id), s = svcBy(b.serviceId), st = staffBy(staffId);
    if (!st.cats.includes(s.cat)){ toast(`${st.name} does not do ${s.name} (Staff > services).`); return R.calendar(); }
    const h = api.staffDayHours(st, D.settings, date, D.timeOff);
    const m = U.toMin(start);
    if (!h || m < h[0] || m + b.duration > h[1]){ toast(`Outside ${st.name}'s hours on that day.`); return R.calendar(); }
    const clash = D.bookings.find(x => x.id !== id && x.staffId === staffId && x.date === date && liveB(x) && U.overlaps(m, m + b.duration, U.toMin(x.start), U.toMin(x.start) + x.duration));
    if (clash){ toast(`Clashes with ${(clientBy(clash.clientId) || {}).name || 'another booking'} at ${clash.start}.`); return R.calendar(); }
    await api.update('bookings', id, { staffId, date, start });
    toast(`Moved to ${st.name}, ${U.fmtDate(date)} ${start}.`);
    await load(); R.calendar();
  }

  /* booking modal (create + edit) */
  function bookingModal(b, preset){
    const isNew = !b; b = b || Object.assign({ date: ui.cal.date, start: '10:00', staffId: D.staff[0].id, serviceId: 'cut-wcb', status: 'booked', notes: '' }, preset || {});
    const cl = b.clientId ? clientBy(b.clientId) : null;
    const times = []; for (let m = 8 * 60; m <= 19 * 60; m += 15) times.push(U.toTime(m));
    modal.innerHTML = `<form method="dialog" id="bkForm" data-booking="${esc(b.id || '')}" novalidate>
      <h2 id="modalTitle">${isNew ? 'New booking' : 'Booking'}</h2>
      ${!isNew && b.source === 'online' && !b.sample ? '<div class="demo-banner"><b>Online</b><span>Booked by the client on the public site.</span></div>' : ''}
      <div class="form">
        <div class="field full"><label for="mClient">Client</label><input id="mClient" list="clientDL" autocomplete="off" value="${esc(cl ? cl.name : '')}" required placeholder="Start typing a name, or a new client"><datalist id="clientDL">${D.clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist><span class="err" id="mClient-err"></span><div class="bk-chips" id="mChips" aria-live="polite">${chips(b.clientId, 3)}</div></div>
        <div class="field"><label for="mPhone2">Phone</label><input id="mPhone2" type="tel" value="${esc(cl ? cl.phone : '')}"></div>
        <div class="field"><label for="mEmail2">Email</label><input id="mEmail2" type="email" value="${esc(cl ? cl.email : '')}"></div>
        <div class="field full"><label for="mSvc">Service</label><select id="mSvc">${D.categories.filter(c => c.id !== 'addons').map(c => `<optgroup label="${esc(c.name)}">${D.services.filter(s => s.cat === c.id && s.active !== false).map(s => `<option value="${s.id}" ${s.id === b.serviceId ? 'selected' : ''}>${esc(s.name)} · ${U.fmtDur(s.duration)} · ${U.money(s.price)}</option>`).join('')}</optgroup>`).join('')}</select></div>
        <div class="field"><label for="mStaff">Stylist</label><select id="mStaff">${D.staff.filter(s => s.active !== false).map(s => `<option value="${s.id}" ${s.id === b.staffId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="mDate">Date</label><input id="mDate" type="date" value="${b.date}" required></div>
        <div class="field"><label for="mTime">Time</label><select id="mTime">${times.map(t => `<option ${t === b.start ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <fieldset class="field full" style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:6px">Status</legend><div class="status-pick">${STATUSES.map(s => `<label><input type="radio" name="mStatus" value="${s}" ${s === b.status ? 'checked' : ''}> ${s}</label>`).join('')}</div></fieldset>
        <div class="field full"><label for="mNotes">Notes</label><textarea id="mNotes">${esc(b.notes || '')}</textarea></div>
        <div class="form-msg bad" role="alert" hidden></div>
      </div>
      <div class="acts"><div>${isNew ? '' : '<button type="button" class="dbtn warn" data-m="cancel">Cancel booking</button>'}</div><div><button type="button" class="dbtn" data-m="close">Close</button><button type="submit" class="dbtn pri">${isNew ? 'Create booking' : 'Save'}</button></div></div>
    </form>`;
    modal.showModal();
    const f = $('#bkForm', modal), msg = $('.form-msg', modal);
    $('#mClient', modal).addEventListener('change', e => { const c = D.clients.find(x => x.name === e.target.value); $('#mChips', modal).innerHTML = c ? chips(c.id, 3) : ''; if (c){ $('#mPhone2', modal).value = c.phone; $('#mEmail2', modal).value = c.email; } });
    f.addEventListener('click', async e => {
      const m = e.target.dataset.m;
      if (m === 'close') modal.close();
      if (m === 'cancel' && confirm('Cancel this booking? It stays in the client history as cancelled.')){ await api.update('bookings', b.id, { status: 'cancelled' }); modal.close(); toast('Booking cancelled.'); route(); }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('#mClient', modal).value.trim();
      if (!name){ $('#mClient', modal).setAttribute('aria-invalid', 'true'); $('#mClient-err', modal).textContent = 'Enter the client name.'; $('#mClient', modal).focus(); return; }
      const data = { serviceId: $('#mSvc', modal).value, staffId: $('#mStaff', modal).value, date: $('#mDate', modal).value, start: $('#mTime', modal).value, status: (f.querySelector('[name=mStatus]:checked') || {}).value || 'booked', notes: $('#mNotes', modal).value.trim() };
      const s = svcBy(data.serviceId), st = staffBy(data.staffId), m0 = U.toMin(data.start);
      const problems = [];
      if (!st.cats.includes(s.cat)) problems.push(`${st.name} does not do ${s.name}.`);
      const h = api.staffDayHours(st, D.settings, data.date, D.timeOff);
      if (!h || m0 < h[0] || m0 + s.duration > h[1]) problems.push(`That is outside ${st.name}'s hours.`);
      const clash = D.bookings.find(x => x.id !== b.id && x.staffId === data.staffId && x.date === data.date && liveB(x) && U.overlaps(m0, m0 + s.duration, U.toMin(x.start), U.toMin(x.start) + x.duration));
      if (clash) problems.push(`Clashes with ${(clientBy(clash.clientId) || {}).name || 'a booking'} at ${clash.start}.`);
      if (problems.length && !msg.dataset.ack){ msg.hidden = false; msg.innerHTML = esc(problems.join(' ')) + ' Press save again to book anyway.'; msg.dataset.ack = '1'; return; }
      let client = D.clients.find(c => c.name.toLowerCase() === name.toLowerCase());
      const phone = $('#mPhone2', modal).value.trim(), email = $('#mEmail2', modal).value.trim();
      if (!client) client = await api.insert('clients', { name, phone, email, notes: '', marketing: false, created: U.today() });
      else if ((phone && phone !== client.phone) || (email && email !== client.email)) await api.update('clients', client.id, { phone: phone || client.phone, email: email || client.email });
      const row = Object.assign(data, { clientId: client.id, duration: s.duration, price: s.price });
      if (isNew) await api.insert('bookings', Object.assign(row, { source: 'dashboard', created: U.today() }));
      else await api.update('bookings', b.id, row);
      modal.close(); toast(isNew ? 'Booking created.' : 'Booking saved.');
      ui.cal.date = data.date; route();
    });
  }

  /* ---------------- staff ---------------- */
  R.staff = () => {
    tools.innerHTML = `<button class="dbtn pri" data-act="add-staff">+ Add stylist</button>`;
    view.innerHTML = `<p class="note" style="margin-top:0">Photos you upload here show on the Team page, each profile and the booking flow. Best: a 4:5 portrait, shoulders up, plain background. Rota and specialities are samples until the salon confirms them.</p>
      <div class="staff-grid">${D.staff.map(s => `<article class="staff-card" ${s.active === false ? 'style="opacity:.55"' : ''}>
        ${api.portrait(s, { alt: s.photo ? 'Photo of ' + s.name : '' })}
        <div class="meta">${['tue', 'wed', 'thu', 'fri', 'sat'].filter(d => s.hours && s.hours[d]).map(d => d.slice(0, 1).toUpperCase() + d.slice(1, 3)).join(' · ') || 'No days set'}${s.active === false ? ' · hidden' : ''}</div>
        <div class="row">
          <label class="dbtn sm" for="up-${s.id}">${s.photo ? 'Change photo' : 'Upload photo'}</label><input class="sr" type="file" accept="image/*" id="up-${s.id}" data-act="upload" data-id="${s.id}">
          ${s.photo ? `<button class="dbtn sm" data-act="rm-photo" data-id="${s.id}">Remove</button>` : ''}
          <button class="dbtn sm pri" data-act="edit-staff" data-id="${s.id}">Edit</button>
        </div></article>`).join('')}</div>`;
  };
  function staffModal(s){
    const isNew = !s;
    s = s || { name: '', role: 'Senior Stylist', specialities: [], bio: '', cats: ['cutting', 'styling', 'treatments'], hours: JSON.parse(JSON.stringify(D.settings.salonHours)), active: true, order: D.staff.length + 1 };
    const off = D.timeOff.filter(t => t.staffId === s.id);
    modal.innerHTML = `<form id="stForm" novalidate><h2 id="modalTitle">${isNew ? 'Add stylist' : 'Edit ' + esc(s.name)}</h2>
      <div class="form">
        <div class="field"><label for="sName">Name</label><input id="sName" value="${esc(s.name)}" required><span class="err" id="sName-err"></span></div>
        <div class="field"><label for="sRole">Role</label><select id="sRole">${['Owner', 'Senior Stylist', 'Stylist', 'Junior Stylist', 'Apprentice', 'Educator'].map(r => `<option ${r === s.role ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
        <div class="field full"><label for="sSpec">Specialities <span class="hint">(comma separated)</span></label><input id="sSpec" value="${esc((s.specialities || []).join(', '))}"></div>
        <div class="field full"><label for="sBio">Short bio</label><textarea id="sBio">${esc(s.bio || '')}</textarea></div>
        <fieldset class="checks full"><legend>Services they do</legend>${D.categories.filter(c => c.id !== 'addons').map(c => `<label><input type="checkbox" name="cats" value="${c.id}" ${s.cats.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</fieldset>
        <div class="full"><span class="lbl" style="font-weight:600;font-size:13px;color:var(--ink)">Working hours</span>
          <table class="tbl hours-tbl"><tbody>${U.DAYS.slice(1).concat('sun').map(d => { const sh = D.settings.salonHours[d], h = s.hours[d]; return `<tr><td><label class="check"><input type="checkbox" data-day="${d}" ${h ? 'checked' : ''} ${sh ? '' : 'disabled'}> ${U.DAY_NAMES[d]}</label></td><td>${sh ? `<label class="sr" for="hs-${d}">${U.DAY_NAMES[d]} start</label><input type="time" id="hs-${d}" value="${(h || sh)[0]}" step="900"> – <label class="sr" for="he-${d}">${U.DAY_NAMES[d]} end</label><input type="time" id="he-${d}" value="${(h || sh)[1]}" step="900">` : '<span class="note">Salon closed</span>'}</td></tr>`; }).join('')}</tbody></table></div>
        ${isNew ? '' : `<div class="full"><span class="lbl" style="font-weight:600;font-size:13px;color:var(--ink)">Time off</span>
          <ul style="list-style:none;padding:0;margin:6px 0">${off.map(t => `<li style="display:flex;gap:8px;align-items:center;margin:4px 0">${U.fmtDate(t.from)} – ${U.fmtDate(t.to)} · ${esc(t.reason)} <button type="button" class="dbtn sm warn" data-m="rm-off" data-id="${t.id}">Remove</button></li>`).join('') || '<li class="note">None booked.</li>'}</ul>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:end"><div class="field"><label for="toFrom">From</label><input type="date" id="toFrom"></div><div class="field"><label for="toTo">To</label><input type="date" id="toTo"></div><div class="field"><label for="toWhy">Reason</label><input id="toWhy" value="Holiday"></div><button type="button" class="dbtn" data-m="add-off">Add time off</button></div></div>`}
        <label class="toggle full"><input type="checkbox" id="sActive" ${s.active !== false ? 'checked' : ''}> Show on the website and in booking</label>
      </div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-m="close">Close</button><button class="dbtn pri" type="submit">${isNew ? 'Add stylist' : 'Save'}</button></div></div></form>`;
    modal.showModal();
    const f = $('#stForm', modal);
    f.addEventListener('click', async e => {
      const m = e.target.dataset.m;
      if (m === 'close') modal.close();
      if (m === 'rm-off'){ await api.remove('timeOff', e.target.dataset.id); e.target.closest('li').remove(); toast('Time off removed.'); await load(); }
      if (m === 'add-off'){
        const fr = $('#toFrom', modal).value, to = $('#toTo', modal).value || fr;
        if (!fr){ $('#toFrom', modal).focus(); return; }
        await api.insert('timeOff', { staffId: s.id, from: fr, to: to < fr ? fr : to, reason: $('#toWhy', modal).value || 'Time off' });
        await load(); modal.close(); staffModal(staffBy(s.id)); toast('Time off added.');
      }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('#sName', modal).value.trim();
      if (!name){ $('#sName', modal).setAttribute('aria-invalid', 'true'); $('#sName-err', modal).textContent = 'Name is needed.'; $('#sName', modal).focus(); return; }
      const hours = {}; ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach(d => { const cb = f.querySelector(`[data-day="${d}"]`); hours[d] = cb && cb.checked ? [$('#hs-' + d, modal).value, $('#he-' + d, modal).value] : null; });
      const row = { name, role: $('#sRole', modal).value, specialities: $('#sSpec', modal).value.split(',').map(x => x.trim()).filter(Boolean), bio: $('#sBio', modal).value.trim(), cats: $$('[name=cats]:checked', f).map(x => x.value), hours, active: $('#sActive', modal).checked };
      if (isNew){ row.id = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || U.uid('st'); if (staffBy(row.id)) row.id += '-' + Math.random().toString(36).slice(2, 5); row.photo = ''; row.order = s.order; await api.insert('staff', row); }
      else await api.update('staff', s.id, row);
      modal.close(); toast(isNew ? name + ' added.' : 'Saved.'); route();
    });
  }

  /* ---------------- services ---------------- */
  R.services = () => {
    tools.innerHTML = `<a class="dbtn" href="book.html#book" target="_blank" rel="noopener">See booking page</a><button class="dbtn" data-act="csv" data-what="services">Export CSV</button>`;
    view.innerHTML = `<p class="note" style="margin-top:0">Edit a name, length or price and it saves at once. The booking page and the home-page menu read from this list. Prices start from the salon's Shortcuts page (read 19 Dec 2026). Leave the price empty for "Ask the salon".</p>
      ${D.categories.map(c => `<section class="panel"><h2>${esc(c.name)} <small>${D.services.filter(s => s.cat === c.id).length} items</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Service</th><th>Minutes</th><th>Price (€, from)</th><th>Online</th><th>Shown</th><th></th></tr></thead><tbody>
        ${D.services.filter(s => s.cat === c.id).map(s => `<tr data-sid="${s.id}"><td><label class="sr" for="n-${s.id}">Name</label><input id="n-${s.id}" data-f="name" value="${esc(s.name)}" style="width:100%;min-width:220px"></td>
          <td><label class="sr" for="d-${s.id}">Minutes for ${esc(s.name)}</label><input class="num" id="d-${s.id}" data-f="duration" type="number" min="0" step="5" value="${s.duration}"></td>
          <td><label class="sr" for="p-${s.id}">Price for ${esc(s.name)}</label><input class="num" id="p-${s.id}" data-f="price" type="number" min="0" step="0.01" value="${s.price == null ? '' : s.price}" placeholder="Ask"><span data-smart-price="${s.id}"></span></td>
          <td><label class="toggle"><input type="checkbox" data-f="bookable" ${s.bookable ? 'checked' : ''}><span class="sr">Bookable online</span></label></td>
          <td><label class="toggle"><input type="checkbox" data-f="active" ${s.active !== false ? 'checked' : ''}><span class="sr">Shown on site</span></label></td>
          <td><button class="dbtn sm warn" data-act="del-svc" data-id="${s.id}" aria-label="Delete ${esc(s.name)}">Delete</button></td></tr>`).join('')}
        </tbody></table></div><button class="dbtn sm" data-act="add-svc" data-cat="${c.id}" style="margin-top:10px">+ Add to ${esc(c.name)}</button></section>`).join('')}`;
  };

  /* ---------------- clients ---------------- */
  R.clients = () => {
    tools.innerHTML = `<button class="dbtn pri" data-act="new-client">+ New client</button><button class="dbtn" data-act="csv" data-what="clients">Export CSV</button>`;
    const q = ui.clientQ.toLowerCase();
    const list = D.clients.filter(c => !q || (c.name + ' ' + c.email + ' ' + c.phone).toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    if (!ui.client || !clientBy(ui.client)) ui.client = (list[0] || {}).id;
    const c = clientBy(ui.client);
    const hist = c ? D.bookings.filter(b => b.clientId === c.id).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? 1 : -1) : [];
    const spend = hist.filter(b => b.status === 'done').reduce((s, b) => s + (b.price || 0), 0);
    view.innerHTML = `<div class="client-layout">
      <section class="panel" style="padding:12px"><label class="sr" for="cq">Search clients</label><input id="cq" class="dbtn" style="width:100%;margin-bottom:8px" type="search" placeholder="Search name, phone, email" value="${esc(ui.clientQ)}">
        <div class="client-list" role="list">${list.map(x => `<button role="listitem" data-act="pick-client" data-id="${x.id}" aria-current="${x.id === ui.client}"><span class="cl-n">${esc(x.name)}<span class="cl-c" data-chips="${esc(x.id)}">${chips(x.id, 3)}</span></span><small>${D.bookings.filter(b => b.clientId === x.id && b.status === 'done').length} visits</small></button>`).join('') || '<p class="note">No match.</p>'}</div></section>
      ${c ? `<section class="panel"><h2>${esc(c.name)} <small>${c.sample ? 'Sample client (fictional)' : 'Client since ' + U.fmtDate(c.created || U.today())}</small></h2>
        <form class="form" id="clForm" novalidate>
          <div class="field"><label for="cName">Name</label><input id="cName" value="${esc(c.name)}"></div>
          <div class="field"><label for="cPhone">Phone</label><input id="cPhone" type="tel" value="${esc(c.phone)}"></div>
          <div class="field full"><label for="cEmail">Email</label><input id="cEmail" type="email" value="${esc(c.email)}"></div>
          <div class="field full"><label for="cNotes">Notes (allergies, patch tests, formulas)</label><textarea id="cNotes">${esc(c.notes || '')}</textarea></div>
          <label class="toggle full"><input type="checkbox" id="cMkt" ${c.marketing ? 'checked' : ''}> Agreed to offers and news</label>
          <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button class="dbtn pri" type="submit">Save client</button><button class="dbtn" type="button" data-act="new-booking" data-client="${c.id}">Book for ${esc(c.name.split(' ')[0])}</button></div>
        </form>
        <div class="kpis" style="margin-top:16px;grid-template-columns:repeat(3,1fr)"><div class="kpi"><div class="k">Visits</div><div class="v">${hist.filter(b => b.status === 'done').length}</div></div><div class="kpi"><div class="k">Spend (est.)</div><div class="v">€${Math.round(spend)}</div></div><div class="kpi"><div class="k">No-shows</div><div class="v">${hist.filter(b => b.status === 'no-show').length}</div></div></div>
        <h2 style="margin-top:6px">History</h2>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Service</th><th>Stylist</th><th>Status</th><th class="num">Price</th></tr></thead><tbody>
        ${hist.map(b => `<tr><td class="num" style="text-align:left"><button class="dbtn sm" style="border:0;background:none;padding:0;text-decoration:underline" data-act="edit-booking" data-id="${b.id}">${U.fmtDate(b.date)} ${b.start}</button></td><td>${esc((svcBy(b.serviceId) || {}).name || '')}</td><td>${esc((staffBy(b.staffId) || {}).name || '')}</td><td>${pill(b.status)}</td><td class="num">${U.money(b.price)}</td></tr>`).join('') || '<tr><td colspan="5" class="note">No bookings yet.</td></tr>'}
        </tbody></table></div></section>` : '<section class="panel"><p>No clients yet.</p></section>'}
    </div>`;
    const cq = $('#cq'); cq.addEventListener('input', () => { ui.clientQ = cq.value; const pos = cq.selectionStart; R.clients(); const n = $('#cq'); n.focus(); n.setSelectionRange(pos, pos); });
    const f = $('#clForm'); f && f.addEventListener('submit', async e => { e.preventDefault(); await api.update('clients', c.id, { name: $('#cName').value.trim() || c.name, phone: $('#cPhone').value.trim(), email: $('#cEmail').value.trim(), notes: $('#cNotes').value.trim(), marketing: $('#cMkt').checked }); toast('Client saved.'); await load(); R.clients(); });
  };

  /* ---------------- settings ---------------- */
  R.settings = () => {
    const s = D.settings;
    const sample = { first: 'Aoife', service: 'Wash, cut & blowdry', stylist: 'Isolde', time: '11:30' };
    const fill = t => t.replace(/\{(\w+)\}/g, (_, k) => sample[k === 'first_name' ? 'first' : k] || '{' + k + '}');
    // reminders are written in notify.html; show what is set there, or the starting values before anyone has opened it
    let rem = s.reminders; try { const t = JSON.parse(localStorage.getItem('botanica.notify.v1')).triggers; rem = { r24: { on: t.r24.on, channel: t.r24.ch, text: t.r24.tpl }, r2: { on: t.r2.on, channel: t.r2.ch, text: t.r2.tpl } }; } catch (e) {}
    tools.innerHTML = `<button class="dbtn" data-act="csv" data-what="bookings">Bookings CSV</button><button class="dbtn" data-act="csv" data-what="clients">Clients CSV</button>`;
    view.innerHTML = `
      <div class="two">
      <section class="panel"><h2>Opening hours <small>used by every stylist's diary</small></h2>
        <table class="tbl hours-tbl"><tbody>${['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(d => { const h = s.salonHours[d]; return `<tr><td><label class="check"><input type="checkbox" data-hday="${d}" ${h ? 'checked' : ''}> ${U.DAY_NAMES[d]}</label></td><td><label class="sr" for="sh-${d}">${U.DAY_NAMES[d]} opens</label><input type="time" id="sh-${d}" step="900" value="${h ? h[0] : '10:00'}" ${h ? '' : 'disabled'}> – <label class="sr" for="se-${d}">${U.DAY_NAMES[d]} closes</label><input type="time" id="se-${d}" step="900" value="${h ? h[1] : '18:00'}" ${h ? '' : 'disabled'}></td></tr>`; }).join('')}</tbody></table>
        <button class="dbtn pri" data-act="save-hours" style="margin-top:10px">Save hours</button>
        <p class="note">From the salon's Shortcuts page: Mon closed, Tue–Thu 10–18, Fri 9:30–19, Sat 9–16:30, Sun closed.</p></section>
      <section class="panel"><h2>Deposits &amp; policy</h2>
        <p style="margin-top:0">Deposit when clients book online: <b>${s.deposit.on ? 'on' : 'off'}</b>${s.deposit.on && s.deposit.percent ? ', ' + esc(s.deposit.percent) + '% of the price' : ''}. <a href="payments.html#rules">Change the deposit rule</a></p>
        <div class="field"><label for="cxl">Cancellation policy (shown before the client confirms)</label><textarea id="cxl">${esc(s.cancellation)}</textarea></div>
        <div class="field" style="margin-top:10px;max-width:220px"><label for="step">Booking time step</label><select id="step">${[10, 15, 20, 30].map(v => `<option value="${v}" ${v === (s.slotStep || 15) ? 'selected' : ''}>Every ${v} minutes</option>`).join('')}</select></div>
        <button class="dbtn pri" data-act="save-policy" style="margin-top:12px">Save</button></section>
      </div>
      <section class="panel" id="remPanel"><h2>Reminders <small>written and switched on in Messages</small></h2>
        ${[['r24', '24 hours before'], ['r2', '2 hours before']].map(([k, l]) => `<p style="margin:0 0 6px"><b>${l}:</b> ${rem[k].on ? 'on, by ' + esc({ sms: 'text message', email: 'email', whatsapp: 'WhatsApp' }[rem[k].channel] || rem[k].channel) : 'off'}</p><p class="note" style="background:var(--paper);border-radius:4px;padding:10px;margin:0 0 12px">${esc(fill(rem[k].text))}</p>`).join('')}
        <a class="dbtn" href="notify.html#triggers">Change reminders</a></section>
      <section class="panel"><h2>Data</h2>
        <p style="margin-top:0">Backend: <b>${api.mode === 'demo' ? 'Demo (this browser only)' : 'Supabase'}</b>. To go live, follow README.md: Supabase (free tier) for data and sign-in, Resend for email reminders, Twilio for SMS (optional), Stripe for deposits.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${['bookings', 'clients', 'enrolments', 'models', 'services'].map(w => `<button class="dbtn" data-act="csv" data-what="${w}">${w[0].toUpperCase() + w.slice(1)} CSV</button>`).join('')}<button class="dbtn warn" data-act="reset">Reset demo data</button></div></section>`;
    view.querySelectorAll('[data-hday]').forEach(cb => cb.addEventListener('change', () => { const d = cb.dataset.hday; $('#sh-' + d).disabled = $('#se-' + d).disabled = !cb.checked; }));
  };

  /* ---------------- CSV ---------------- */
  function exportCSV(what){
    const name = id => (staffBy(id) || {}).name || '';
    const map = {
      bookings: [D.bookings.slice().sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1), [{ label: 'Date', get: 'date' }, { label: 'Start', get: 'start' }, { label: 'Minutes', get: 'duration' }, { label: 'Stylist', get: b => name(b.staffId) }, { label: 'Service', get: b => (svcBy(b.serviceId) || {}).name }, { label: 'Client', get: b => (clientBy(b.clientId) || {}).name }, { label: 'Phone', get: b => (clientBy(b.clientId) || {}).phone }, { label: 'Status', get: 'status' }, { label: 'Price from (EUR)', get: 'price' }, { label: 'Source', get: b => b.sample ? 'sample' : b.source }, { label: 'Notes', get: 'notes' }]],
      clients: [D.clients, [{ label: 'Name', get: 'name' }, { label: 'Phone', get: 'phone' }, { label: 'Email', get: 'email' }, { label: 'Marketing OK', get: c => c.marketing ? 'yes' : 'no' }, { label: 'Notes', get: 'notes' }, { label: 'Visits', get: c => D.bookings.filter(b => b.clientId === c.id && b.status === 'done').length }, { label: 'Sample', get: c => c.sample ? 'yes' : '' }]],
      services: [D.services, [{ label: 'Category', get: s => (D.categories.find(c => c.id === s.cat) || {}).name }, { label: 'Service', get: 'name' }, { label: 'Minutes', get: 'duration' }, { label: 'Price from (EUR)', get: 'price' }, { label: 'Bookable', get: s => s.bookable ? 'yes' : 'no' }, { label: 'Shown', get: s => s.active !== false ? 'yes' : 'no' }]]
    };
    const [rows, cols] = map[what];
    api.download(`botanica-${what}-${U.today()}.csv`, '﻿' + api.csv(rows, cols), 'text/csv');
    toast(`Exported ${rows.length} ${what}.`);
  }

  /* ---------------- delegated actions ---------------- */
  document.addEventListener('click', async e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    if (t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
    const act = t.dataset.act, id = t.dataset.id;
    if (act === 'edit-booking'){ if ($('#calWrap') && $('#calWrap').dataset.justDragged) return; const b = D.bookings.find(x => x.id === id); if (b) bookingModal(b); }
    else if (act === 'new-booking'){ const p = {}; if (t.dataset.client){ p.clientId = t.dataset.client; } bookingModal(null, p); }
    else if (act === 'slot'){ const col = columns()[+t.dataset.col]; bookingModal(null, { date: col.date, staffId: col.staffId, start: t.dataset.t }); }
    else if (act === 'cal-mode'){ ui.cal.mode = t.dataset.v; R.calendar(); }
    else if (act === 'cal-shift'){ ui.cal.date = U.addDays(ui.cal.date, (+t.dataset.v) * (ui.cal.mode === 'day' ? 1 : 7)); R.calendar(); }
    else if (act === 'cal-today'){ ui.cal.date = U.today(); R.calendar(); }
    else if (act === 'csv') exportCSV(t.dataset.what);
    else if (act === 'reset'){ if (confirm('Reset all demo data to the starting sample? Bookings, photos and edits made in this browser will be lost.')){ await api.reset(); toast('Demo data reset.'); route(); } }
    else if (act === 'logout'){ sessionStorage.removeItem('sb-dash'); location.reload(); }
    else if (act === 'edit-staff') staffModal(staffBy(id));
    else if (act === 'add-staff') staffModal(null);
    else if (act === 'rm-photo'){ await api.update('staff', id, { photo: '' }); toast('Photo removed.'); route(); }
    else if (act === 'add-svc'){ await api.insert('services', { id: U.uid('svc'), cat: t.dataset.cat, name: 'New service', duration: 30, price: null, bookable: t.dataset.cat !== 'addons', active: true }); await api.saveSettings({ servicesEdited: true }); toast('Service added. Rename it below.'); route(); }
    else if (act === 'del-svc'){ const s = svcBy(id); if (confirm(`Delete "${s.name}"? Past bookings keep their record.`)){ await api.remove('services', id); await api.saveSettings({ servicesEdited: true }); toast('Deleted.'); route(); } }
    else if (act === 'pick-client'){ ui.client = id; R.clients(); const b = $(`[data-act="pick-client"][data-id="${id}"]`); b && b.focus(); }
    else if (act === 'new-client'){ const c = await api.insert('clients', { name: 'New client', phone: '', email: '', notes: '', marketing: false, created: U.today() }); ui.client = c.id; ui.clientQ = ''; await load(); R.clients(); $('#cName').select(); }
    else if (act === 'save-hours'){
      const h = {}; ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].forEach(d => { h[d] = $(`[data-hday="${d}"]`).checked ? [$('#sh-' + d).value, $('#se-' + d).value] : null; });
      await api.saveSettings({ salonHours: h }); toast('Opening hours saved.'); await load();
    }
    else if (act === 'save-policy'){ await api.saveSettings({ cancellation: $('#cxl').value.trim(), slotStep: +$('#step').value }); toast('Saved.'); await load(); }
  });
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.act === 'upload'){
      const file = t.files[0]; if (!file) return;
      try { const url = await api.imageToDataURL(file, 640, 800, 0.82); await api.update('staff', t.dataset.id, { photo: url }); toast('Photo saved. It now shows on the site.'); route(); }
      catch (err){ toast(err.message); }
      return;
    }
    const row = t.closest('tr[data-sid]');
    if (row && t.dataset.f){
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.f === 'duration') v = Math.max(0, parseInt(v, 10) || 0);
      if (t.dataset.f === 'price') v = v === '' ? null : Math.round(parseFloat(v) * 100) / 100;
      await api.update('services', row.dataset.sid, { [t.dataset.f]: v }); await api.saveSettings({ servicesEdited: true });
      const SP = window.BotanicaSmartPrice, wait = t.dataset.f === 'price' && v != null && SP && SP.held && SP.held(row.dataset.sid, v) < v; // a raise waits an hour (smart-pricing.js)
      toast(wait ? 'Saved. Clients see the higher price in an hour, so nobody pays more than they just saw.' : 'Saved. The booking page now shows this.'); await load(); return;
    }
  });
  modal.addEventListener('close', () => { modal.innerHTML = ''; });
})();
