/* book.html: 5-step booking flow on the data layer. Availability rules live in api.js (diary, availability, createBooking). Deep links: ?stylist=isolde&service=colour|<serviceId>&date=YYYY-MM-DD&time=HH:MM */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const root = $('#bk'); if (!root) return;
  const qs = new URLSearchParams(location.search);
  const STEPS = ['Service', 'Stylist', 'Day and time', 'Your details', 'Booked'];
  const st = { step: 0, cat: null, serviceId: null, staffId: null, date: null, time: null, booking: null, ref: (qs.get('ref') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) };
  let D = null; // data snapshot
  const PHONE = '<a href="tel:+35315590783">01 559 0783</a>';
  const span = () => { const a = []; for (let i = 0; i < 42; i++) a.push(U.addDays(U.today(), i)); return a; };
  const long = d => U.fmtDate(d, { weekday: 'long', month: 'long' }).replace(',', '');
  const short = d => U.fmtDate(d).replace(',', '');
  const nameOf = id => (D.staff.find(s => s.id === id) || {}).name || '';

  async function load(){
    const [staff, services, cats, settings, timeOff] = await Promise.all([api.list('staff'), api.list('services'), api.list('categories'), api.settings(), api.list('timeOff')]);
    D = { staff: staff.filter(s => s.active !== false).sort((a, b) => (a.order || 0) - (b.order || 0)), services: services.filter(s => s.bookable && s.active !== false), cats: cats.filter(c => c.id !== 'addons'), settings, timeOff };
  }
  const svc = () => D.services.find(s => s.id === st.serviceId);
  // a service and the same one with a cut are shown once, with a tick; what gets booked is always the real menu item, so price, time and deposit follow
  const byId = id => D.services.find(s => s.id === id), cutOf = s => s && s.withCut ? byId(s.withCut) || null : null, baseOf = s => s ? D.services.find(b => b.withCut === s.id) || s : null;
  const GOALS = { grey: ['Cover grey', ['col-tint-bd', 'col-semi-bd', 'col-root-curly']], light: ['Go lighter', ['bal-face-bd', 'bal-tbar-bd', 'bal-half-bd', 'bal-hh-bd', 'bal-bot-full-bd', 'bal-fh-bd']], shine: ['Get the shine back', ['col-gloss-bd', 'tr-gloss', 'tr-mask', 'tr-olaplex', 'tr-detox']], know: ['I know what I want', null] };
  const stylist = id => D.staff.find(s => s.id === (id || st.staffId));
  const canDo = (person, s) => person && s && person.cats.includes(s.cat);

  // a picked stylist who does not do the picked service is dropped, and the stylist step says why
  function checkStylist(){
    if (!st.staffId || st.staffId === 'any' || !svc() || canDo(stylist(), svc())) return;
    st.notice = `${stylist().name} doesn’t do ${svc().name}.`; st.staffId = null; st.time = null; st.from = null;
  }
  function applyDeepLink(){
    const sty = qs.get('stylist'), sv = qs.get('service');
    if (sty && (sty === 'any' || stylist(sty))) st.staffId = sty;
    else if (sty) st.notice = 'That stylist isn’t taking online bookings.';
    if (sv){
      const byId = D.services.find(s => s.id === sv);
      if (byId){ st.serviceId = byId.id; st.cat = byId.cat; }
      else if (D.cats.find(c => c.id === sv)) st.cat = sv;
    }
    checkStylist();
    // nobody does it: stop at the stylist step, which gives the phone number
    if (st.serviceId && !D.staff.some(p => canDo(p, svc()))) st.staffId = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(qs.get('date') || '')){ st.date = qs.get('date'); st.picked = true; }   // links are untrusted: only a real date or time gets in
    if (/^\d{1,2}:\d{2}$/.test(qs.get('time') || '')) st.time = qs.get('time');
    if (st.serviceId && st.staffId) st.step = 2; else if (st.serviceId) st.step = 1;
    if (!st.cat) st.cat = st.staffId && st.staffId !== 'any' ? stylist().cats[0] : D.cats[0].id;
  }
  function syncURL(){
    const p = new URLSearchParams();
    if (st.staffId) p.set('stylist', st.staffId);
    if (st.serviceId) p.set('service', st.serviceId);
    if (qs.get('season')) p.set('season', qs.get('season'));
    if (st.ref) p.set('ref', st.ref);
    history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + '#book');
  }

  /* ---------- rendering ---------- */
  function steps(){
    return `<ol class="bk-steps">${STEPS.map((n, i) => `<li class="${i < st.step ? 'done' : ''} ${i === st.step ? 'cur' : ''}" ${i === st.step ? 'aria-current="step"' : ''}>${i < st.step && st.step < 4 ? `<button type="button" data-go="${i}">${n}<span class="sr"> (completed, edit)</span></button>` : n}</li>`).join('')}</ol>`;
  }
  function summary(){
    const s = svc(), p = stylist();
    const dep = D.settings.deposit && D.settings.deposit.on && s && s.price ? s.price * D.settings.deposit.percent / 100 : 0;
    return `<aside class="bk-sum" aria-label="Your booking so far"><h3>Your booking</h3><dl>
      <dt>Service</dt><dd>${s ? esc(s.name) + `<br><small class="note">${U.fmtDur(s.duration)}</small>` : 'Not picked yet'}</dd>
      <dt>Stylist</dt><dd>${p ? esc(p.name) + (st.from && st.from !== st.staffId ? `<br><small class="note">Changed from ${esc(st.from === 'any' ? 'Any available' : nameOf(st.from))}</small>` : '') : st.step >= 1 && st.staffId === 'any' ? 'Any available' : 'Not picked yet'}</dd>
      <dt>When</dt><dd>${st.date && st.time ? U.fmtDate(st.date, { weekday: 'long' }) + ', ' + st.time : 'Not picked yet'}</dd></dl>
      <div class="tot"><span>From</span><b>${s ? `<span data-price-service="${s.id}">${U.money(s.price)}</span>` : 'Not picked yet'}</b></div>
      ${dep ? `<div class="note" style="margin-top:8px">Deposit ${D.settings.deposit.percent}%: ${U.money(dep)} (taken at booking when live)</div>` : ''}
      <p class="alt">This is a "from" price. Hair length and the consultation decide the final one. Prefer the salon's current system? <a href="https://home.shortcutssoftware.com/salonbotanica" target="_blank" rel="noopener">Book on Shortcuts</a>.</p></aside>`;
  }

  function render(focus){
    let body = '';
    if (st.step === 0) body = stepService();
    if (st.step === 1) body = stepStylist();
    if (st.step === 2) body = stepWhen();
    if (st.step === 3) body = stepDetails();
    if (st.step === 4) body = stepDone();
    root.innerHTML = steps() + (st.step === 4 ? body : `<div class="bk-grid"><div class="bk-panel">${body}</div>${summary()}</div>`);
    if (st.step === 2) loadSlots();
    dispatchEvent(new CustomEvent('botanica:prices', { detail: { root } }));
    if (st.step === 3){ colourWire(); restoreForm(); } // v6: optional colour idea block
    if (focus){ const h = root.querySelector('h2'); if (h){ h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } const top = root.getBoundingClientRect().top + scrollY - 90; if (Math.abs(scrollY - top) > 200) window.scrollTo({ top, behavior: 'auto' }); }
  }

  function stepService(){
    const p = st.staffId ? stylist() : null;
    const cats = D.cats.filter(c => !p || p.cats.includes(c.id));
    if (!cats.find(c => c.id === st.cat)) st.cat = cats[0].id;
    const goal = GOALS[st.goal] || GOALS.know, folded = new Set(D.services.map(s => cutOf(s) && cutOf(s).id).filter(Boolean)), on = baseOf(svc());
    const list = goal[1] ? goal[1].map(byId).filter(s => s && (!p || p.cats.includes(s.cat))) : D.services.filter(s => s.cat === st.cat && !folded.has(s.id));
    return `<h2>Choose a service</h2><p class="sub">${p ? `Services with <b>${esc(p.name)}</b>. <button type="button" class="link-arrow" data-clear-stylist style="background:none;border:0;border-bottom:1px solid;cursor:pointer;padding:0">Show all stylists</button>` : 'All "from" prices. Tap one to see what it involves.'}</p>
      <p class="goal-q" id="goalQ">Not sure which? Tell us what you want it to do.</p>
      <div class="goals" role="group" aria-labelledby="goalQ">${Object.keys(GOALS).map(k => `<button type="button" data-goal="${k}" aria-pressed="${k === (st.goal || 'know')}">${GOALS[k][0]}</button>`).join('')}</div>
      <div class="cat-tabs" role="group" aria-label="Service category" ${goal[1] ? 'hidden' : ''}>${cats.map(c => `<button type="button" data-cat="${c.id}" aria-pressed="${c.id === st.cat}">${esc(c.name)}</button>`).join('')}</div>
      <fieldset class="opt-list"><legend class="sr">${esc((D.cats.find(c => c.id === st.cat) || {}).name)}</legend>
      ${list.map(s => `<label class="opt"><input type="radio" name="svc" value="${s.id}" ${on && s.id === on.id ? 'checked' : ''}><span class="nm">${esc(s.name)}</span><span class="mt"><b><span data-price-service="${s.id}">${s.price == null ? 'Ring for price' : U.money(s.price)}</span></b>${U.fmtDur(s.duration)}</span></label>`).join('')}
      </fieldset>
      <div class="svc-desc" aria-live="polite">${descHTML(svc())}</div>
      <div class="bk-nav"><span></span><button class="btn btn-ink" type="button" data-next ${st.serviceId ? '' : 'disabled aria-disabled="true"'}>Next: stylist</button></div>`;
  }

  const descHTML = v => {
    const s = baseOf(v), c = cutOf(s); if (!s || (!(GOALS[st.goal] || GOALS.know)[1] && s.cat !== st.cat)) return '';
    const more = c && s.price != null && c.price != null ? Math.round((c.price - s.price) * 100) / 100 : 0;
    return `${s.desc ? `<p>${esc(s.desc)}</p>` : ''}${s.choose ? `<p class="note">${esc(s.choose)}</p>` : ''}${s.skip ? `<p class="noif"><b>We’d say no if</b> ${esc(s.skip)}</p>` : ''}${more > 0 ? `<label class="check addcut"><input type="checkbox" name="addcut" ${v.id === c.id ? 'checked' : ''}> <span>Add a cut (€${more % 1 ? more.toFixed(2) : more})${c.duration > s.duration ? `, ${c.duration - s.duration} minutes more` : ''}</span></label>` : ''}`;
  };

  function stepStylist(){
    const s = svc();
    const people = D.staff.filter(p => canDo(p, s));
    const notice = st.notice ? `<p class="bk-flash" role="status">${esc(st.notice)} ${people.length ? 'Pick one of these, or any available.' : ''}</p>` : '';
    if (!people.length) return `<h2>Choose your stylist</h2>${notice}<div class="slots-empty"><p><b>${esc(s.name)} can’t be booked online just now.</b></p><p>Ring us on ${PHONE} and we’ll sort it.</p></div>
      <div class="bk-nav"><button class="btn btn-line" type="button" data-back>Back</button></div>`;
    return `<h2>Choose your stylist</h2><p class="sub">Pick a name, or take whoever’s free first.</p>${notice}
      <fieldset class="opt-list opt-staff"><legend class="sr">Stylist</legend>
      <label class="opt opt-any"><input type="radio" name="sty" value="any" ${st.staffId === 'any' ? 'checked' : ''}><span class="nm">Any available</span><span class="mt">Usually the quickest way in</span></label>
      ${people.map(p => `<label class="opt"><input type="radio" name="sty" value="${p.id}" ${p.id === st.staffId ? 'checked' : ''}>${api.portrait(p, { size: 'sm', alt: '' })}<span class="nm">${esc(p.name)}</span><span class="mt">${esc(p.role)}</span></label>`).join('')}
      </fieldset>
      <div class="bk-nav"><button class="btn btn-line" type="button" data-back>Back</button><button class="btn btn-ink" type="button" data-next ${st.staffId ? '' : 'disabled aria-disabled="true"'}>Next: day and time</button></div>`;
  }

  /* ---------- day and time ---------- */
  const salonOpen = date => !!D.settings.salonHours[U.dayKey(date)] && !api.closureFor(D.settings, date);
  const closedWhy = date => { const c = api.closureFor(D.settings, date); return c ? 'closed, ' + c.label : 'closed'; };
  function stepWhen(){
    const days = span();
    if (!st.date || !days.includes(st.date) || !salonOpen(st.date)){
      if (st.date && days.includes(st.date)) st.flash = `The salon is ${closedWhy(st.date)} on ${long(st.date)}. Here is the next day with free times.`;
      st.date = days.find(salonOpen); st.time = null; st.picked = false; st.autoDate = true;
    } else if (!st.picked && !st.time) st.autoDate = true; // a day nobody picked follows the stylist
    const who = st.staffId === 'any' ? 'any stylist' : stylist().name;
    return `<h2>Pick a day and time</h2><p class="sub">Free times for <b>${esc(svc().name)}</b> (${U.fmtDur(svc().duration)}) with ${esc(who)}. We’re closed Sundays and Mondays${closedNote(days)}.</p>
      <div class="dates" role="group" aria-label="Day">${days.map(d => { const dt = U.parseISO(d), ok = salonOpen(d); return `<button type="button" data-date="${d}" aria-pressed="${d === st.date}" ${ok ? '' : `disabled title="${esc(closedWhy(d))}"`} aria-label="${esc(long(d) + (ok ? '' : ', ' + closedWhy(d)))}"><small>${dt.toLocaleDateString('en-IE', { weekday: 'short' })}</small><b>${dt.getDate()}</b><small>${dt.toLocaleDateString('en-IE', { month: 'short' })}</small><small class="st">${ok ? '&nbsp;' : 'Closed'}</small></button>`; }).join('')}</div>
      <p class="sr" role="status" id="bkLive"></p>
      <div id="slots"><p class="note">Checking the diary…</p></div>
      <div class="bk-nav"><button class="btn btn-line" type="button" data-back>Back</button><button class="btn btn-ink" type="button" data-next ${st.time ? '' : 'disabled aria-disabled="true"'}>Next: your details</button></div>`;
  }
  function closedNote(days){
    const c = (D.settings.closures || []).filter(x => days.includes(x.date));
    return c.length ? ', and also on ' + api.closedText(c.map(x => x.date)) : '';
  }

  const DAYTAG = { free: ['Free', 'free times'], full: ['Full', 'fully booked'], off: ['Not in', 'not in'], late: ['Too late', 'no time left today'], short: ['No gap', 'no gap long enough'], long: ['No gap', 'no gap long enough'], none: ['No times', 'no times'] };
  function paintDays(dy){
    root.querySelectorAll('[data-date]').forEach(b => {
      const d = b.dataset.date; b.setAttribute('aria-pressed', d === st.date);
      if (b.disabled) return;
      const r = dy.day(st.staffId, d), tag = DAYTAG[r.state] || DAYTAG.none;
      const others = st.staffId !== 'any' && r.state !== 'free' && dy.day('any', d).state === 'free';
      b.classList.toggle('is-no', r.state !== 'free');
      b.querySelector('.st').textContent = tag[0];
      b.setAttribute('aria-label', `${long(d)}, ${tag[1]}${st.staffId !== 'any' ? ' with ' + nameOf(st.staffId) : ''}${others ? ', other stylists free' : ''}`);
    });
  }
  // why there is no time, in plain words. Never says why someone is away.
  function reason(dy, date){
    const any = st.staffId === 'any', n = any ? '' : nameOf(st.staffId), when = date === U.today() ? 'today' : 'on ' + long(date);
    const state = dy.day(st.staffId, date).state, s = svc();
    if (state === 'phone') return `${long(date)} can’t be booked online. Ring us on 01 559 0783.`;
    if (state === 'off') return any ? `Nobody who does this is in ${when}.` : `${n} isn’t in ${when}.`;
    if (state === 'late') return `There’s no time left today${any ? '' : ' with ' + n}. Online bookings need an hour’s notice.`;
    if (state === 'long') return `${s.name} takes ${U.fmtDur(s.duration)}, longer than ${any ? 'the working day' : n + '’s day'} ${when}.`;
    if (state === 'short') return `${any ? 'There’s' : n + ' has'} no gap long enough for ${s.name} (${U.fmtDur(s.duration)}) ${when}.`;
    return any ? `${date === U.today() ? 'Today' : long(date)} is fully booked.` : `${n} is fully booked ${when}.`;
  }
  const timeGroups = times => {
    const g = { Morning: [], Afternoon: [], Evening: [] };
    times.forEach(t => { const m = U.toMin(t); (m < 720 ? g.Morning : m < 1020 ? g.Afternoon : g.Evening).push(t); });
    return Object.keys(g).filter(k => g[k].length).map(k => `<div class="slot-group" id="sg-${k}">${k}</div><div class="slots" role="group" aria-labelledby="sg-${k}">${g[k].map(t => `<button type="button" data-time="${t}" aria-pressed="${t === st.time}">${t}</button>`).join('')}</div>`).join('');
  };
  // other stylists' times, one named row each. data-pick, not data-time, so picking one is always a visible change of stylist
  function otherRows(rows, date, title, openFirst){
    if (!rows.length) return '';
    return `<div class="bk-also"><h3>${esc(title)}</h3>${rows.map((r, i) => `<details ${openFirst && !i ? 'open' : ''}><summary><span class="who">Free with <b>${esc(nameOf(r.id))}</b></span><span class="from">from ${r.times[0]}</span></summary><div class="slots" role="group" aria-label="Times with ${esc(nameOf(r.id))}">${r.times.map(t => `<button type="button" data-pick="${date}|${t}|${r.id}" aria-label="${t} with ${esc(nameOf(r.id))}">${t}</button>`).join('')}</div></details>`).join('')}</div>`;
  }
  // first free time after a date (or from today if nothing later), for one stylist or anyone
  function nextFree(dy, who, after){
    const days = span(), find = list => list.find(d => dy.day(who, d).times.length);
    const d = find(days.filter(x => x > after)) || find(days.filter(x => x !== after));
    if (!d) return null;
    const time = dy.day(who, d).times[0];
    const staff = who !== 'any' ? who : (st.staffId !== 'any' && dy.day(st.staffId, d).times.includes(time)) ? st.staffId : (dy.people.find(p => dy.day(p.id, d).times.includes(time)) || {}).id;
    return { date: d, time, staff };
  }
  const jump = (x, label) => x ? `<button type="button" class="btn btn-line bk-jump" data-pick="${x.date}|${x.time}|${st.staffId === 'any' ? 'any' : x.staff}"><span>${esc(label)}</span><b>${esc(short(x.date))}, ${x.time}${st.staffId !== 'any' && x.staff !== st.staffId ? ' with ' + esc(nameOf(x.staff)) : ''}</b></button>` : '';

  function waitBlock(dy){
    if (st.waitDone) return `<div class="bk-wait done" tabindex="-1"><h3>You’re on the waitlist</h3><p>${esc(st.waitDone)}</p><p class="note">This is a demo, so nothing is sent to you or to the salon. The entry is saved in this browser and shows on the salon’s waitlist screen.</p></div>`;
    if (!st.waitOpen) return `<p class="bk-wait-open"><button type="button" class="btn btn-ink" data-wait>Join the waitlist for ${esc(short(st.date))}</button></p>`;
    const w = st.wait || (st.wait = { name: '', phone: '', email: '', staffId: st.staffId }), days = span().filter(salonOpen);
    const field = (k, label, type, auto) => `<div class="field"><label for="w_${k}">${label}</label><input id="w_${k}" name="${k}" type="${type}" autocomplete="${auto}" value="${esc(w[k])}"></div>`;
    return `<form class="form bk-wait" id="wlForm" novalidate><h3 class="full">Join the waitlist</h3><p class="full">For <b>${esc(svc().name)}</b>. We need your name and a phone number or an email.</p>
      ${field('name', 'Name', 'text', 'name')}${field('phone', 'Mobile', 'tel', 'tel')}${field('email', 'Email', 'email', 'email')}
      <div class="field"><label for="w_date">Day</label><select id="w_date" name="date">${days.map(d => `<option value="${d}" ${d === st.date ? 'selected' : ''}>${esc(long(d))}</option>`).join('')}</select></div>
      <div class="field"><label for="w_staff">Stylist</label><select id="w_staff" name="staffId"><option value="any">Any stylist</option>${dy.people.map(p => `<option value="${p.id}" ${p.id === w.staffId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
      <div class="form-msg full" role="alert" hidden></div>
      <p class="note full">Demo: nothing is sent. The entry is saved in this browser only.</p>
      <div class="full"><button class="btn btn-ink" type="submit">Add me to the list</button></div></form>`;
  }

  let loadSeq = 0, diary = null;
  async function loadSlots(){
    const box = $('#slots'); if (!box || !st.date) return;
    const seq = ++loadSeq;
    const dy = await api.diary(st.serviceId);
    if (seq !== loadSeq || !box.isConnected) return;
    diary = dy;
    const days = span(), any = st.staffId === 'any';
    if (st.autoDate){
      // first visit to this step: land on the first day the chosen stylist is free, and say so if others are free sooner
      st.autoDate = false;
      const mineDay = days.find(d => dy.day(st.staffId, d).times.length), anyDay = days.find(d => dy.day('any', d).times.length);
      st.date = mineDay || anyDay || days.find(salonOpen);
      if (!any && mineDay && anyDay && anyDay < mineDay && !st.flash) st.flash = `${nameOf(st.staffId)}’s first free day is ${long(mineDay)}. Others are free sooner: tap an earlier day to see who.`;
      const sel = root.querySelector(`[data-date="${st.date}"]`); if (sel) sel.parentNode.scrollLeft = Math.max(0, sel.offsetLeft - sel.parentNode.offsetLeft - (sel.parentNode.clientWidth - sel.offsetWidth) / 2);
    }
    // api.availability for the day on show: offers that need a longer gap filter it
    const all = await api.availability(st.serviceId, 'any', st.date);
    if (seq !== loadSeq || !box.isConnected) return;
    const timesOf = id => all.filter(x => x.staff.includes(id)).map(x => x.time);
    const mine = any ? all.map(x => x.time) : timesOf(st.staffId);
    if (st.time && !mine.includes(st.time)){ st.flash = st.flash || `${st.time} on ${long(st.date)} isn’t free any more. Pick another time.`; st.time = null; }
    paintDays(dy);
    const btn = root.querySelector('[data-next]');
    if (btn){ btn.disabled = !st.time; btn.toggleAttribute('aria-disabled', !st.time); }
    const sm = root.querySelector('.bk-sum'); if (sm) sm.outerHTML = summary();

    const rows = any ? [] : dy.people.filter(p => p.id !== st.staffId).map(p => ({ id: p.id, times: timesOf(p.id).filter(t => !mine.includes(t)) })).filter(r => r.times.length).sort((a, b) => b.times.length - a.times.length);
    const back = st.from && st.from !== st.staffId ? ` <button type="button" class="link-arrow" data-switchback>Go back to ${esc(st.from === 'any' ? 'Any available' : nameOf(st.from))}</button>` : '';
    const flash = st.flash || back ? `<p class="bk-flash">${esc(st.flash || `You’re now booking with ${nameOf(st.staffId)}.`)}${back}</p>` : '';
    let html = '', said = '';
    if (mine.length){
      said = `${mine.length} times on ${long(st.date)}`;
      html = timeGroups(mine) + otherRows(rows, st.date, `Also free with other stylists on ${short(st.date)}`, false);
    } else {
      const nobody = !days.some(d => dy.day('any', d).times.length);
      const noneMine = !any && !days.some(d => dy.day(st.staffId, d).times.length);
      const state = dy.day(st.staffId, st.date).state;
    if (st.picked && window.BotanicaCapacity) BotanicaCapacity.noteUnmet({ date: st.date, serviceId: st.serviceId, staffId: st.staffId, why: state });
      let why = reason(dy, st.date);
      if (!any && !rows.length && !nobody && dy.day('any', st.date).state !== 'free') why += ' Nobody else has a time that day either.';
      if (nobody) why = `Every day in the next six weeks is full for ${svc().name}.`;
      else if (noneMine) why += ` ${nameOf(st.staffId)} has no free time in the next six weeks.`;
      said = why;
      // "anyone" is offered beside hers only when it is sooner than hers, or she has nothing
      const hers = any || nobody ? null : nextFree(dy, st.staffId, st.date), anyNext = nobody ? null : nextFree(dy, 'any', st.date);
      const sooner = anyNext && (!hers || (anyNext.date !== hers.date && anyNext.date > st.date && (anyNext.date < hers.date || hers.date < st.date)));
      const next = nobody ? '' : any ? jump(anyNext, 'Next free time')
        : jump(hers, nameOf(st.staffId) + '’s next free time') + (!rows.length && sooner ? jump(anyNext, 'Next time anyone is free') : '');
      // the waitlist is for a full day, not for a day someone simply isn't in (unless nobody at all has a time)
      const wait = nobody || state === 'full' || state === 'short' || (state !== 'late' && dy.day('any', st.date).state !== 'free') ? waitBlock(dy) : '';
      html = `<div class="slots-empty"><p class="why">${esc(why)}</p>${nobody ? `<p>Ring us on ${PHONE}. A cancellation can come up.</p>` : ''}${next ? `<div class="bk-next">${next}</div>` : ''}</div>`
        + otherRows(rows, st.date, `Others free on ${short(st.date)}`, true) + wait;
    }
    box.innerHTML = flash + html;
    const live = $('#bkLive'); if (live) live.textContent = (st.flash ? st.flash + ' ' : '') + said;
  }

  // one tap on another day or another stylist's time. A change of stylist is always written out.
  function pick(value){
    const [date, time, who] = value.split('|');
    const switched = who !== st.staffId;
    if (switched){ st.from = st.from || st.staffId; st.flash = `You’re now booking with ${nameOf(who)} instead of ${nameOf(st.staffId)}.`; st.staffId = who; if (st.from === who) st.from = null; syncURL(); }
    else st.flash = '';
    st.date = date; st.time = time; st.picked = true; st.waitOpen = false; st.waitDone = '';
    if (switched){ const h = root.querySelector('.bk-panel .sub'); if (h) h.innerHTML = `Free times for <b>${esc(svc().name)}</b> (${U.fmtDur(svc().duration)}) with ${esc(nameOf(who))}. We’re closed Sundays and Mondays${closedNote(span())}.`; }
    loadSlots().then(() => { const b = root.querySelector(`#slots [data-time="${time}"]`); if (b){ b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); } const sel = root.querySelector(`[data-date="${date}"]`); if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  }

  // value, label, needs the salon's yes first (settings.showHold)
  const TICKS = [['first', 'This is my first time here'], ['new', 'I’ve never had colour with you'], ['boxdye', 'There’s box dye in it'], ['quiet', 'I’d like a quiet one', true], ['nervous', 'I’m a bit nervous']];
  function stepDetails(){
    const set = D.settings;
    const s = svc();
    const dep = set.deposit && set.deposit.on && s.price ? s.price * set.deposit.percent / 100 : 0;
    return `<h2>Your details</h2><p class="sub">So we can confirm it and remind you. We don’t pass them on.</p>
      <form class="form" id="detForm" novalidate>
        <div class="field"><label for="dFirst">First name</label><input id="dFirst" name="first" autocomplete="given-name" required><span class="err" id="dFirst-err"></span></div>
        <div class="field"><label for="dLast">Last name</label><input id="dLast" name="last" autocomplete="family-name" required><span class="err" id="dLast-err"></span></div>
        <div class="field"><label for="dPhone">Mobile</label><input id="dPhone" name="phone" type="tel" autocomplete="tel" inputmode="tel" required><span class="err" id="dPhone-err"></span></div>
        <div class="field"><label for="dEmail">Email</label><input id="dEmail" name="email" type="email" autocomplete="email" required><span class="err" id="dEmail-err"></span></div>
        ${colourBlock()}
        <fieldset class="ticks full"><legend>Tick anything that’s true</legend>
          ${TICKS.filter(t => !t[2] || set.showHold).map(t => `<label class="check"><input type="checkbox" name="tick" value="${t[0]}"> <span>${t[1]}</span></label>`).join('')}
          <p class="tick-note" data-for="new" hidden>You’ll need a patch test 48 hours before. Ring <a href="tel:+35315590783">01 559 0783</a> to arrange it.</p>
          <p class="tick-note" data-for="nervous" hidden>Thanks for saying. Your stylist will see this before you arrive and take it slowly.</p>
        </fieldset>
        <div class="field full"><label for="dNotes">Anything your stylist should know? <span class="hint">(optional: allergies, a lot of hair, what went wrong last time)</span></label><textarea id="dNotes" name="notes"></textarea></div>
        <div class="field full"><label for="dVoucher">Gift voucher or offer code <span class="hint">(optional)</span></label><input id="dVoucher" name="voucher" autocomplete="off" style="text-transform:uppercase" value="${esc((qs.get('code') || '').toUpperCase())}"><span class="err" id="dVoucher-err" aria-live="polite"></span></div>
        ${window.BotanicaCRM ? `<div class="field full"><label for="dRef">Referral code <span class="hint">(optional: if a friend gave you one)</span></label><input id="dRef" name="ref" autocomplete="off" style="text-transform:uppercase" value="${esc(st.ref)}"><span class="err" id="dRef-err" aria-live="polite"></span></div>` : ''}
        <label class="check full"><input type="checkbox" name="remind" checked> <span>Email me a reminder the day before${set.reminders && set.reminders.r2 && set.reminders.r2.on ? ', and a text 2 hours before' : ''}.</span></label>
        <label class="check full"><input type="checkbox" name="marketing"> <span>Send me offers and academy news too. (Optional.)</span></label>
        <div class="full note" style="background:var(--paper);border:1px solid var(--line);border-radius:4px;padding:12px 14px"><b style="color:var(--ink)">Cancellation policy.</b> ${esc(set.cancellation)}</div>
        ${dep ? `<div class="full demo-banner"><b>Deposit</b> When live, a ${set.deposit.percent}% deposit (${U.money(dep)}) is paid by card here through Stripe. Demo: no payment is taken.</div>` : ''}
        <label class="check full"><input type="checkbox" name="agree" id="dAgree" required> <span>I have read the cancellation policy.</span></label>
        <span class="err full" id="dAgree-err"></span>
        <div class="form-msg" role="alert" hidden></div>
        ${set.showHold ? '<p class="full note">Booking this doesn’t lock you in to a colour. You can change your mind when you’ve talked to us.</p>' : ''}
        <div class="bk-nav full" style="margin-top:6px"><button class="btn btn-line" type="button" data-back>Back</button><button class="btn btn-brass" type="submit">Confirm booking</button></div>
      </form>`;
  }

  function saveForm(){
    const f = $('#detForm'); if (!f) return;
    st.form = [...f.elements].filter(e => e.name && !/^(submit|button|file)$/.test(e.type)).map(e => ({ name: e.name, value: e.value, check: /^(checkbox|radio)$/.test(e.type), on: e.checked }));
  }
  function restoreForm(){
    const f = $('#detForm'); if (!f || !st.form) return;
    st.form.forEach(v => { const el = [...f.elements].find(e => e.name === v.name && (!v.check || e.value === v.value)); if (!el) return; if (v.check){ el.checked = v.on; if (v.name === 'tick'){ const n = f.querySelector(`.tick-note[data-for="${el.value}"]`); if (n) n.hidden = !v.on; } } else el.value = v.value; });
    const c = f.querySelector('#dVoucher'); if (c && c.value) c.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function stepDone(){
    const b = st.booking, s = svc(), p = stylist(b.staffId);
    return `<section class="bk-done" aria-labelledby="doneT"><h2 id="doneT">You’re booked.</h2>
      <p>Thank you, ${esc(b.first)}. On the real site a confirmation would go to <b>${esc(b.email)}</b>.</p>${b.firstVisit ? '<p>When you get here, come in and sit on the blue sofa. Someone will come and get you.</p>' : ''}
      <dl><dt>Service</dt><dd>${esc(s.name)} · ${U.fmtDur(s.duration)} · from <span data-price-service="${s.id}">${U.money(s.price)}</span></dd>
        <dt>Stylist</dt><dd>${esc(p ? p.name : 'Any available')}${b.anyStylist ? ' (picked for you)' : ''}</dd>
        <dt>When</dt><dd>${U.fmtDate(b.date, { weekday: 'long', month: 'long', year: 'numeric' })} at ${b.start}</dd>
        <dt>Where</dt><dd>Salon Botanica, Saint Fintan's, Unit 6, North Street, Swords, K67 FP63</dd>
        <dt>Ref</dt><dd style="font-family:var(--mono)">${esc(b.id.slice(-8).toUpperCase())}</dd>${b.ref ? `<dt>Referral</dt><dd>Code ${esc(b.ref)} added. Your welcome credit shows after your first visit.</dd>` : ''}</dl>
      <div id="bkDeposit"></div>
      <div class="remind"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/></svg><span>${b.remind ? 'We’ll remind you <b>the day before.</b>' : 'No reminder for this one, as you asked.'} The calendar file has its own alert.</span></div>
      <div class="row"><button class="btn btn-brass" type="button" data-ics>Add to my calendar</button><a class="btn btn-ghost" href="index.html">Back to the home page</a><button class="btn btn-ghost" type="button" data-again>Book another appointment</button></div>
      <p class="note" style="color:rgba(241,238,230,.7);margin-top:18px">Demo: this booking is saved in this browser only and shows in the owner dashboard. No real appointment was made.</p></section>`;
  }

  /* ---------- v6: "Your colour idea" (self-contained; logic lives in assets/mod-colour.js) ---------- */
  function colourBlock(){ return window.BotanicaColour ? window.BotanicaColour.blockHTML() : ''; }
  function colourWire(){ if (window.BotanicaColour) window.BotanicaColour.wire(root.querySelector('[data-colour-idea]')); }
  function colourNotes(){ return window.BotanicaColour ? window.BotanicaColour.notesSuffix() : ''; }
  async function colourAttach(b, name){ if (window.BotanicaColour){ try { await window.BotanicaColour.attach(b, { name }); window.BotanicaColour.reset(); } catch (e) { console.warn('colour idea not saved', e); } } }

  /* ---------- events ---------- */
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.go != null){ saveForm(); st.step = +t.dataset.go; render(true); }
    else if (t.dataset.goal){ st.goal = t.dataset.goal; render(); root.querySelector(`[data-goal="${st.goal}"]`).focus(); }
    else if (t.dataset.cat){ st.cat = t.dataset.cat; render(); root.querySelector(`[data-cat="${st.cat}"]`).focus(); }
    else if (t.hasAttribute('data-clear-stylist')){ st.staffId = null; syncURL(); render(); }
    else if (t.hasAttribute('data-next') && !t.disabled){ st.step++; if (st.step > 1) st.notice = ''; st.flash = ''; syncURL(); render(true); }
    else if (t.hasAttribute('data-back')){ saveForm(); st.step--; render(true); }
    else if (t.dataset.date){ st.autoDate = false; st.picked = true; st.date = t.dataset.date; st.time = null; st.flash = ''; st.waitOpen = false; st.waitDone = ''; root.querySelectorAll('[data-date]').forEach(b => b.setAttribute('aria-pressed', b === t)); root.querySelector('.bk-sum').outerHTML = summary(); loadSlots(); }
    else if (t.dataset.pick){ pick(t.dataset.pick); }
    else if (t.hasAttribute('data-switchback')){ const back = st.from; st.from = null; st.staffId = back; st.time = null; st.flash = ''; syncURL(); render(true); }
    else if (t.hasAttribute('data-wait')){ st.waitOpen = true; loadSlots().then(() => { const n = root.querySelector('#w_name'); if (n) n.focus(); }); }
    else if (t.dataset.time){ st.time = t.dataset.time; st.picked = true; root.querySelectorAll('[data-time]').forEach(b => b.setAttribute('aria-pressed', b === t)); const n = root.querySelector('[data-next]'); n.disabled = false; n.removeAttribute('aria-disabled'); root.querySelector('.bk-sum').outerHTML = summary(); }
    else if (t.hasAttribute('data-ics')){ const b = st.booking, s = svc(), p = stylist(b.staffId); api.download('salon-botanica-' + b.date + '.ics', api.ics({ id: b.id, date: b.date, start: b.start, duration: b.duration, title: s.name + ' at Salon Botanica', description: 'With ' + (p ? p.name : 'your stylist') + '. Need to change it? Call 01 559 0783.' }), 'text/calendar'); }
    else if (t.hasAttribute('data-again')){ if (window.BotanicaColour) window.BotanicaColour.reset(); Object.assign(st, { step: 0, serviceId: null, staffId: null, date: null, time: null, booking: null, picked: false, from: null, form: null, flash: '', notice: '', wait: null, waitOpen: false, waitDone: '' }); syncURL(); render(true); }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'svc'){ st.serviceId = t.value; st.time = null; st.notice = ''; checkStylist(); const n = root.querySelector('[data-next]'); n.disabled = false; n.removeAttribute('aria-disabled'); root.querySelector('.bk-sum').outerHTML = summary(); const dd = root.querySelector('.svc-desc'); if (dd) dd.innerHTML = descHTML(svc()); }
    if (t.name === 'addcut'){ const b = baseOf(svc()), c = cutOf(b); st.serviceId = t.checked && c ? c.id : b.id; st.time = null; root.querySelector('.bk-sum').outerHTML = summary(); dispatchEvent(new CustomEvent('botanica:prices', { detail: { root } })); }
    if (t.name === 'tick'){ const n = root.querySelector(`.tick-note[data-for="${t.value}"]`); if (n) n.hidden = !t.checked; }
    if (t.form && t.form.id === 'wlForm' && st.wait){ st.wait[t.name] = t.value; }
    if (t.name === 'sty'){ st.staffId = t.value; st.time = null; st.from = null; st.notice = ''; const n = root.querySelector('[data-next]'); n.disabled = false; n.removeAttribute('aria-disabled'); root.querySelector('.bk-sum').outerHTML = summary(); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.form && t.form.id === 'wlForm' && st.wait) st.wait[t.name] = t.value; });
  let sending = false; // set before the first await, so a double click sends once
  root.addEventListener('submit', async e => {
    e.preventDefault();
    if (sending) return;
    sending = true;
    try { if (e.target.id === 'wlForm') await sendWait(e.target); else if (e.target.id === 'detForm') await sendBooking(e.target); }
    finally { sending = false; }
  });

  async function sendWait(f){
    const v = k => (f.elements[k].value || '').trim(), msg = f.querySelector('.form-msg');
    const w = { name: v('name'), phone: v('phone'), email: v('email'), date: v('date'), staffId: v('staffId'), serviceId: st.serviceId };
    const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w.email), telOk = w.phone.replace(/\D/g, '').length >= 7;
    const bad = !w.name ? ['name', 'Add your name.'] : !w.phone && !w.email ? ['phone', 'Add a phone number or an email.'] : w.phone && !telOk ? ['phone', 'We need a phone number with at least seven digits.'] : w.email && !mailOk ? ['email', 'That email doesn’t look right.'] : null;
    f.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    if (bad){ msg.hidden = false; msg.className = 'form-msg bad full'; msg.textContent = bad[1]; const x = f.elements[bad[0]]; x.setAttribute('aria-invalid', 'true'); x.focus(); return; }
    try {
      await api.joinWaitlist(w);
      st.waitOpen = false;
      st.waitDone = `${long(w.date)}, ${svc().name}, ${w.staffId === 'any' ? 'with any stylist' : 'with ' + nameOf(w.staffId)}.`;
      st.date = w.date; st.time = null;
      await loadSlots();
      // the chosen day may have free times of its own, so put the confirmation where it can be seen
      let done = root.querySelector('.bk-wait.done');
      if (!done){ const box = $('#slots'); box.insertAdjacentHTML('afterbegin', waitBlock(diary)); done = box.querySelector('.bk-wait.done'); }
      done.focus();
    } catch (err){ msg.hidden = false; msg.className = 'form-msg bad full'; msg.textContent = err.message; }
  }

  async function sendBooking(f){
    if (!window.SBForms.validate(f)) { const a = f.querySelector('#dAgree'); if (a && !a.checked) f.querySelector('#dAgree-err').textContent = 'Tick this so we know you’ve seen it.'; return; }
    const fd = new FormData(f), msg = f.querySelector('.form-msg');
    const code = (fd.get('voucher') || '').trim().toUpperCase();
    let offer = null;
    if (code){
      const v = (await api.list('vouchers')).find(x => x.code === code);
      const er = f.querySelector('#dVoucher-err');
      if (!v){
        const M = window.BotanicaMember || (window.SB && SB.memberReady ? await SB.memberReady : null);
        offer = M ? await M.validateCode(code, { serviceId: st.serviceId, email: fd.get('email'), phone: fd.get('phone') }) : null;
        if (!offer || !offer.ok){ er.textContent = offer ? offer.reason : 'We can’t find that code. Check it against the voucher, or leave this blank and bring the voucher in.'; f.querySelector('#dVoucher').setAttribute('aria-invalid', 'true'); f.querySelector('#dVoucher').focus(); return; }
      } else if (v.status !== 'active'){ er.textContent = 'That voucher has been used. If that’s news to you, ring 01 559 0783.'; f.querySelector('#dVoucher').setAttribute('aria-invalid', 'true'); f.querySelector('#dVoucher').focus(); return; }
    }
    const ref = (fd.get('ref') || '').trim().toUpperCase();
    if (ref && window.BotanicaCRM){
      const rv = await window.BotanicaCRM.referral.validate(ref, { email: fd.get('email'), phone: fd.get('phone') });
      if (!rv.ok){ f.querySelector('#dRef-err').textContent = rv.reason; f.querySelector('#dRef').setAttribute('aria-invalid', 'true'); f.querySelector('#dRef').focus(); return; }
    }
    const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Booking…';
    try {
      const ticked = TICKS.filter(t => fd.getAll('tick').includes(t[0]));
      const first = fd.get('first').trim(), last = fd.get('last').trim();
      const b = await api.createBooking({ serviceId: st.serviceId, staffId: st.staffId, date: st.date, start: st.time, name: first + ' ' + last, phone: fd.get('phone').trim(), email: fd.get('email').trim(), notes: [ticked.map(t => t[1] + '.').join(' '), (fd.get('notes').trim() + colourNotes()).trim()].filter(Boolean).join('\n'), voucher: offer ? '' : code, code: offer ? code : '', marketing: !!fd.get('marketing'), source: 'online' });
      await colourAttach(b, first + ' ' + last);
      st.booking = Object.assign(b, { first, email: fd.get('email').trim(), remind: !!fd.get('remind'), firstVisit: ticked.some(t => t[0] === 'first') });
      if (offer && offer.ok && window.BotanicaMember){ try { await window.BotanicaMember.redeemCode(code, { clientId: b.clientId, bookingId: b.id, serviceId: st.serviceId }); st.booking.offer = offer.label + (offer.discount ? ' (' + api.util.money(offer.discount) + ' off)' : ''); } catch (er) {} }
      if (ref && window.BotanicaCRM){ try { await window.BotanicaCRM.referral.record({ code: ref, clientId: b.clientId, name: first + ' ' + last, bookingId: b.id }); st.booking.ref = ref; } catch (er) {} }
      st.form = null; st.flash = ''; st.step = 4; render(true);
      if (window.BotanicaPay) BotanicaPay.depositStep(root.querySelector('#bkDeposit'), Object.assign({}, st.booking, { name: first + ' ' + last }));
    } catch (err){
      if (err.code === 'taken' || /needs a little more time/.test(err.message)){
        // back to the times with a fresh diary; everything typed is kept
        saveForm();
        st.flash = err.code === 'taken' ? `Sorry, ${st.time} on ${long(st.date)} was taken while you were filling this in. Pick another time. What you typed is kept.` : err.message;
        st.time = null; st.step = 2; render(true);
        return;
      }
      msg.hidden = false; msg.className = 'form-msg bad'; msg.textContent = err.message;
      btn.disabled = false; btn.textContent = 'Confirm booking';
    }
  }

  load().then(() => { applyDeepLink(); render(location.hash === '#book' || qs.has('stylist') || qs.has('service')); });
})();
