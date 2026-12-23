/* Botanica desk: stylist recommendations and "Change stylist" (v10, additive). Loaded by desk-fx.js on owner pages.
   1. Staff view: a "Recommendations" panel for the Owner and Managers only (roles.js), built on window.BotanicaRecommend
      (assets/recommend.js: settings(), saveSettings(patch), pick({serviceId, answers, clientId, date}), setForClient(clientId, staffId, note)).
      Automatic or manual, always one person, by service or by category, boost / normal / lower / never per stylist with their
      current load beside it, from/to dates, a live preview and the log of recent recommendations with what decided each one.
      recommend.js is checked at call time; it is requested only when assets/desk-pages.json says "recommend": true (no 404s).
   2. Booking dialog: "Change stylist" lists who can take the slot (hours and clash checks), moves the booking and drafts a
      message to the client in Notifications (localStorage "botanica.notify.drafts"); nothing is sent by itself.
   3. Clients & AI, try-on leads: "Change stylist" sets who is recommended to that client (setForClient), with a note. */
(function(){
  'use strict';
  if (window.DeskRecommend) return;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const page = document.body.dataset.page || '';
  const RL = () => window.BotanicaRoles, REC = () => window.BotanicaRecommend, api = () => window.SBAPI;
  const face = (s, c) => (window.DESK && window.DESK.face) ? window.DESK.face(s, c) : '';
  const say = m => { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => t.classList.remove('on'), 3200); };
  const isLead = () => { const r = RL(); if (!r) return true; const me = r.me(); return ['owner', 'manager'].includes(me.role) || r.can('settings', 'approve'); };
  const canMove = () => { const r = RL(); return !r || r.can('calendar', 'edit'); };
  const log = (w, d) => { const r = RL(); r && r.log && r.log(w, d); };
  const BASE = new URL('.', (document.querySelector('script[src$="desk-recommend.js"]') || {}).src || location.href.replace(/[^/]*$/, 'assets/')).href;

  let asked = false;
  function loadRec(){
    if (REC() || asked) return; asked = true;
    fetch(BASE + 'desk-pages.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).then(on => {
      if (on.recommend !== true || document.querySelector('script[src$="/recommend.js"],script[src="assets/recommend.js"]')) return;
      const sc = document.createElement('script'); sc.src = BASE + 'recommend.js'; sc.onload = () => { $$('.rc-panel').forEach(x => x.remove()); run(); }; document.head.appendChild(sc);
    }).catch(() => {});
  }

  /* ---------- load per stylist: booked ÷ rota hours, next 7 days ---------- */
  async function loads(){
    const A = api(); if (!A) return {};
    const D = await A.snapshot(), U = A.util, t = U.today(), days = [...Array(7)].map((_, i) => U.addDays(t, i)), out = {};
    D.staff.filter(s => s.active !== false).forEach(s => { let work = 0, booked = 0;
      days.forEach(d => { const h = A.staffDayHours(s, D.settings, d, D.timeOff); if (h) work += h[1] - h[0]; });
      D.bookings.filter(b => b.staffId === s.id && days.includes(b.date) && !['cancelled', 'no-show'].includes(b.status)).forEach(b => booked += b.duration);
      out[s.id] = { pct: work ? Math.min(100, Math.round(booked / work * 100)) : null, hrs: Math.round(booked / 6) / 10 }; });
    return { D, L: out };
  }
  const reasonOf = p => p ? (p.reason || p.why || p.because || (Array.isArray(p.reasons) ? p.reasons.join('; ') : '') || '') : '';
  const sourceOf = p => { const x = String(p && (p.source || p.decidedBy || p.by) || '').toLowerCase();
    return /client/.test(x) ? 'Client\'s choice' : /owner|rule|manual|boost|fixed/.test(x) ? 'Owner rule' : x ? 'Match' : 'Match'; };

  /* ---------- 1. Recommendations panel (Staff view) ---------- */
  // recommend.js keeps one list of rules: { type: always | service | category | never | boost | lower, staffId, serviceId?, category?, amount?, from?, to?, note? }.
  // The panel reads them into simple controls and writes the whole list back (saveSettings({ rules })). "Choose by" is a view choice only.
  const UIK = 'botanica.recommend.ui';
  const ui = () => { try { return JSON.parse(localStorage.getItem(UIK)) || {}; } catch (e) { return {}; } };
  const setUi = p => { try { localStorage.setItem(UIK, JSON.stringify(Object.assign(ui(), p))); } catch (e) {} };
  // pick() writes to the log; previews put the log back as it was
  const RKEY = 'botanica.recommend.v1';
  async function quietPick(o){ let before = null; try { before = JSON.parse(localStorage.getItem(RKEY)); } catch (e) {}
    const r = await Promise.resolve(REC().pick(o)).catch(() => null);
    try { const now = JSON.parse(localStorage.getItem(RKEY)); if (now && before){ now.log = before.log || []; localStorage.setItem(RKEY, JSON.stringify(now)); } } catch (e) {}
    return r; }
  let building = false;
  async function panel(){
    const grid = $('#view .staff-grid'); if (!grid || $('#view .rc-panel') || building || !isLead()) return;
    if (!REC()) { loadRec(); return; }
    building = true;
    try {
      const { D, L } = await loads(); if (!grid.isConnected || $('#view .rc-panel')) return;
      const S = (await Promise.resolve(REC().settings())) || {}, rules = (S.rules || []).filter(r => r.on !== false);
      const U = ui(), by = U.by || (rules.some(r => r.type === 'category') ? 'category' : 'service');
      const fixedRules = rules.filter(r => r.type === 'service' || r.type === 'category');
      const mode = U.mode || (fixedRules.length ? 'manual' : 'auto');
      const alw = rules.find(r => r.type === 'always');
      const dated = rules.find(r => r.from || r.to) || {};
      const weightOf = id => { const r = rules.find(x => x.staffId === id && ['boost', 'lower', 'never'].includes(x.type)); return r ? r.type : 'normal'; };
      const staff = D.staff.filter(s => s.active !== false || rules.some(r => r.staffId === s.id));
      const svcs = D.services.filter(s => s.active !== false && s.cat !== 'addons');
      const cats = D.categories.filter(c => c.id !== 'addons');
      const W = [['boost', 'Boost'], ['normal', 'Normal'], ['lower', 'Lower'], ['never', 'Never']];
      const keys = by === 'category' ? cats.map(c => [c.id, c.name]) : svcs.map(s => [s.id, s.name]);
      const fixedFor = k => (fixedRules.find(r => by === 'category' ? r.type === 'category' && r.category === k : r.type === 'service' && r.serviceId === k) || {}).staffId || '';
      const noteOf = id => (rules.find(r => r.staffId === id && r.note) || {}).note || '';
      const opts = sel => staff.filter(s => s.active !== false).map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
      const el = document.createElement('section'); el.className = 'panel rc-panel'; el.setAttribute('aria-labelledby', 'rcH');
      el.innerHTML = `<h2 id="rcH">Recommendations <small>who the site suggests to a client (try-on, booking, team page). Owner and managers only.</small></h2>
        <div class="rc-grid">
          <div class="rc-col">
            <fieldset class="rc-set"><legend>How</legend>
              <label><input type="radio" name="rcMode" value="auto" ${mode !== 'manual' ? 'checked' : ''}> Automatic <small>best match from skills, answers and free chairs</small></label>
              <label><input type="radio" name="rcMode" value="manual" ${mode === 'manual' ? 'checked' : ''}> Manual <small>you choose the person below</small></label></fieldset>
            <fieldset class="rc-set"><legend>Always recommend one person</legend>
              <label class="rc-chk"><input type="checkbox" id="rcAlways" ${alw ? 'checked' : ''}> Always suggest <select id="rcAlwaysSt" aria-label="Person to always suggest">${opts(alw ? alw.staffId : '')}</select></label>
              <small>Unless the client chose someone, or you set someone for that client.</small></fieldset>
            ${mode === 'manual' ? `<fieldset class="rc-set"><legend>Choose by</legend>
              <label><input type="radio" name="rcBy" value="service" ${by !== 'category' ? 'checked' : ''}> Service</label>
              <label><input type="radio" name="rcBy" value="category" ${by === 'category' ? 'checked' : ''}> Category</label></fieldset>
            <div class="rc-fixed"><b>Who to recommend</b>${keys.map(([k, n]) => `<label><span>${esc(n)}</span><select data-rc-fixed="${esc(k)}"><option value="">Automatic</option>${opts(fixedFor(k))}</select></label>`).join('')}</div>` : ''}
            <fieldset class="rc-set rc-dates"><legend>Dates the rules apply</legend>
              <label>From <input type="date" id="rcFrom" value="${esc(dated.from || '')}"></label><label>To <input type="date" id="rcTo" value="${esc(dated.to || '')}"></label>
              <small>Leave empty for always. Useful for a launch week or while someone builds their book.</small></fieldset>
          </div>
          <div class="rc-col">
            <b class="rc-lbl">Each stylist <small>load = booked ÷ rota hours, next 7 days</small></b>
            <ul class="rc-staff">${staff.map(s => { const l = L[s.id] || {}, w = weightOf(s.id), nt = noteOf(s.id);
              return `<li${nt ? ` title="${esc(nt)}"` : ''}>${face(s, 'xs')}<span class="nm">${esc(s.name)}${nt ? ' <small>(note)</small>' : ''}</span><span class="rc-load" title="${l.hrs || 0} h booked"><i style="width:${l.pct || 0}%" class="${(l.pct || 0) >= 85 ? 'hi' : ''}"></i><em>${l.pct == null ? 'off' : l.pct + '%'}</em></span>
                <label class="sr" for="rcw-${s.id}">${esc(s.name)}: recommend</label><select id="rcw-${s.id}" data-rc-w="${s.id}">${W.map(([v, n]) => `<option value="${v}" ${v === w ? 'selected' : ''}>${n}</option>`).join('')}</select></li>`; }).join('')}</ul>
          </div>
          <div class="rc-col">
            <b class="rc-lbl">Live preview</b>
            <label class="rc-pvq">A client asking for <select id="rcPvSvc">${svcs.map(s => `<option value="${s.id}" ${/balayage/i.test(s.name) && !svcs.slice(0, svcs.indexOf(s)).some(x => /balayage/i.test(x.name)) ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
            <div class="rc-pv" id="rcPv" aria-live="polite"></div>
            <b class="rc-lbl" style="margin-top:14px">Recent recommendations</b>
            <ol class="rc-log" id="rcLog"></ol>
          </div>
        </div>`;
      grid.before(el);
      // write every control back as one list of rules (notes on existing rules are kept)
      function collect(){
        const from = $('#rcFrom', el).value || undefined, to = $('#rcTo', el).value || undefined, out = [];
        const keep = (type, staffId, extra) => { const old = rules.find(r => r.type === type && r.staffId === staffId && (!extra || Object.keys(extra).every(k => r[k] === extra[k]))) || {};
          out.push(Object.assign({ type, staffId, from, to }, extra || {}, old.id ? { id: old.id } : {}, old.note ? { note: old.note } : {}, type === 'boost' || type === 'lower' ? { amount: old.amount || 2 } : {})); };
        $$('[data-rc-w]', el).forEach(x => { if (x.value !== 'normal') keep(x.value, x.dataset.rcW); });
        if ($('#rcAlways', el).checked) keep('always', $('#rcAlwaysSt', el).value);
        const manual = $('input[name=rcMode]:checked', el).value === 'manual';
        if (manual) $$('[data-rc-fixed]', el).forEach(x => { if (!x.value) return; by === 'category' ? keep('category', x.value, { category: x.dataset.rcFixed }) : keep('service', x.value, { serviceId: x.dataset.rcFixed }); });
        else fixedRules.forEach(r => {}); // automatic: owner picks per service/category are dropped
        // rules the panel does not show (switched off ones) are kept as they were
        (S.rules || []).filter(r => r.on === false).forEach(r => out.push(r));
        return out.map(r => { Object.keys(r).forEach(k => r[k] === undefined && delete r[k]); return r; });
      }
      async function save(rebuild){
        try { await Promise.resolve(REC().saveSettings({ rules: collect() })); log('Recommendation rules changed', collect().map(r => r.type + ':' + r.staffId).join(', ').slice(0, 160)); say('Recommendation rules saved.'); }
        catch (e) { say('Could not save: ' + (e && e.message || 'try again')); }
        if (rebuild){ el.remove(); panel(); } else { preview(); history(); }
      }
      el.addEventListener('change', e => { const t = e.target;
        if (t.name === 'rcMode'){ setUi({ mode: t.value }); save(true); }
        else if (t.name === 'rcBy'){ setUi({ by: t.value }); el.remove(); panel(); }
        else if (t.id === 'rcPvSvc') preview();
        else if (t.id === 'rcAlwaysSt' && !$('#rcAlways', el).checked) return;
        else save(false); });
      async function preview(){
        const box = $('#rcPv', el), sv = svcs.find(s => s.id === $('#rcPvSvc', el).value); if (!box || !sv) return;
        const p = await quietPick({ serviceId: sv.id, answers: {}, clientId: null, date: null });
        const st = p && D.staff.find(s => s.id === p.staffId);
        const why = p && (p.reasons || []).filter(Boolean).slice(0, 2).join('; ');
        box.innerHTML = st ? `<span class="rc-who">${face(st, 'sm')}<span>A client asking for <b>${esc(sv.name)}</b> would now see: <b>${esc(st.name)}</b>${why ? `, because ${esc(why.replace(/^because\s+/i, '').replace(/\.$/, ''))}` : ''}.</span></span><small>Decided by: ${esc(sourceOf(p))}${p.alternativeId ? ` · next in line: ${esc((D.staff.find(s => s.id === p.alternativeId) || {}).name || '')}` : ''}</small>`
          : `<span>A client asking for <b>${esc(sv.name)}</b> would see no single recommendation right now (nobody free who does it).</span>`;
      }
      async function history(){
        const ol = $('#rcLog', el); if (!ol) return;
        let items = []; try { const R = REC(); items = (typeof R.log === 'function' ? await Promise.resolve(R.log(8)) : []) || []; } catch (e) {}
        ol.innerHTML = items.length ? items.slice(0, 8).map(x => { const st = D.staff.find(s => s.id === x.staffId) || {}, sv = D.services.find(s => s.id === x.serviceId) || {};
          return `<li><span class="rc-src">${esc(sourceOf(x))}</span><span><b>${esc(st.name || 'Nobody free')}</b>${sv.name ? ' for ' + esc(sv.name) : ''}${x.note ? ` · <small>${esc(x.note)}</small>` : ''}</span><time>${x.at ? esc(String(x.at).slice(5, 16).replace('T', ' ')) : ''}</time></li>`; }).join('')
          : '<li class="none">No recommendations yet. They appear here as clients use try-on and booking.</li>';
      }
      preview(); history();
    } catch (e) { console.warn('recommend panel', e); } finally { building = false; }
  }

  /* ---------- 2. Booking dialog: Change stylist ---------- */
  async function changeInDialog(){
    const f = $('#modal[open] #bkForm'); if (!f || !f.dataset.booking || $('.rc-move', f) || !canMove()) return;
    const A = api(); if (!A) return;
    const host = $('#mStaff', f) && $('#mStaff', f).closest('.field'); if (!host) return;
    const box = document.createElement('div'); box.className = 'field full rc-move';
    box.innerHTML = `<button type="button" class="dbtn sm" data-rc="open" aria-expanded="false">Change stylist…</button><div class="rc-move-list" hidden></div>`;
    host.after(box);
    box.addEventListener('click', async e => {
      const b0 = e.target.closest('[data-rc]'); if (!b0) return;
      if (b0.dataset.rc === 'open'){ const ls = $('.rc-move-list', box); const open = ls.hidden; ls.hidden = !open; b0.setAttribute('aria-expanded', open); if (open) ls.innerHTML = await options(f.dataset.booking); return; }
      if (b0.dataset.rc === 'move') move(f.dataset.booking, b0.dataset.to);
    });
  }
  async function check(D, b, staffId){
    const A = api(), U = A.util, s = D.staff.find(x => x.id === staffId); if (!s) return 'Not found';
    const h = A.staffDayHours(s, D.settings, b.date, D.timeOff), s0 = U.toMin(b.start), s1 = s0 + b.duration;
    if (!h) return 'Off that day';
    if (s0 < h[0] || s1 > h[1]) return `Works ${U.toTime(h[0])}–${U.toTime(h[1])}`;
    if (b.serviceId){ const sv = D.services.find(x => x.id === b.serviceId); if (sv && s.cats && !s.cats.includes(sv.cat)) return 'Does not do this service'; }
    const clash = D.bookings.find(x => x.id !== b.id && x.staffId === staffId && x.date === b.date && !['cancelled', 'no-show'].includes(x.status) && U.toMin(x.start) < s1 && U.toMin(x.start) + x.duration > s0);
    if (clash) return `Busy ${clash.start}`;
    return '';
  }
  async function options(id){
    const A = api(), D = await A.snapshot(), b = D.bookings.find(x => x.id === id); if (!b) return '<p class="note">Save the booking first.</p>';
    const rows = [];
    for (const s of D.staff.filter(x => x.active !== false && x.id !== b.staffId)){ const why = await check(D, b, s.id);
      rows.push(`<li class="${why ? 'no' : 'ok'}">${face(s, 'xs')}<span>${esc(s.name)}</span>${why ? `<small>${esc(why)}</small>` : `<button type="button" class="dbtn sm pri" data-rc="move" data-to="${s.id}">Move to ${esc(s.name.split(' ')[0])}</button>`}</li>`); }
    return `<p class="note" style="margin:6px 0">Same time, ${esc(b.start)}. Hours and clashes checked. A message to the client is drafted in Notifications for you to approve; nothing is sent by itself.</p><ul>${rows.join('')}</ul>`;
  }
  async function move(id, to){
    const A = api(), D = await A.snapshot(), b = D.bookings.find(x => x.id === id); if (!b) return;
    const why = await check(D, b, to); if (why) return say('Cannot move: ' + why + '.');
    const from = D.staff.find(x => x.id === b.staffId) || {}, st = D.staff.find(x => x.id === to) || {};
    await A.update('bookings', id, { staffId: to });
    try { const k = 'botanica.notify.drafts', all = JSON.parse(localStorage.getItem(k) || '[]'); all.unshift({ id: 'sc_' + Date.now().toString(36), kind: 'stylist_change', bookingId: id, clientId: b.clientId, from: from.id, fromName: from.name, to, at: new Date().toISOString() }); localStorage.setItem(k, JSON.stringify(all.slice(0, 40))); } catch (e) {}
    log('Stylist changed', `${b.date} ${b.start}: ${from.name || '?'} → ${st.name}`);
    const m = $('#modal'); m && m.open && m.close();
    say(`Moved to ${st.name}. A message to the client is drafted in Notifications, not sent.`);
    dispatchEvent(new HashChangeEvent('hashchange'));
  }

  /* ---------- 3. Clients & AI: try-on leads ---------- */
  async function tryonLeads(){
    const R = REC(); if (!R || typeof R.setForClient !== 'function'){ loadRec(); return; }
    if (!isLead() && !canMove()) return;
    const h3 = $$('.c360 h3').find(h => /Colour try-on/.test(h.textContent)); if (!h3 || h3.nextElementSibling && h3.nextElementSibling.classList.contains('rc-lead')) return;
    const A = api(); if (!A) return; const D = await A.snapshot();
    const name = ($('.c360 h2') || {}).textContent || '', c = D.clients.find(x => x.name === name.trim()); if (!c) return;
    const row = document.createElement('div'); row.className = 'rc-lead';
    row.innerHTML = `<label for="rcLeadSt">Recommended stylist for ${esc(c.name.split(' ')[0])}</label><select id="rcLeadSt">${D.staff.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      <input id="rcLeadNote" type="text" maxlength="120" placeholder="Note (optional), e.g. best with lived-in blonde"><button type="button" class="dbtn sm pri" id="rcLeadGo">Change stylist</button>`;
    h3.after(row);
    $('#rcLeadGo', row).addEventListener('click', async () => { const sid = $('#rcLeadSt', row).value, st = D.staff.find(s => s.id === sid) || {};
      try { await Promise.resolve(R.setForClient(c.id, sid, $('#rcLeadNote', row).value.trim())); log('Recommended stylist set', c.name + ' → ' + st.name); say(`${c.name.split(' ')[0]} will now be recommended ${st.name}.`); } catch (e) { say('Could not change: ' + (e && e.message || 'try again')); } });
  }

  function run(){ if (page === 'dashboard'){ panel(); changeInDialog(); } if (page === 'crm') tryonLeads(); }
  const view = $('#view'), modal = $('#modal');
  let q = 0; const tick = () => { if (q) return; q = setTimeout(() => { q = 0; run(); }, 120); };
  if (view) new MutationObserver(tick).observe(view, { childList: true, subtree: true });
  if (modal) new MutationObserver(tick).observe(modal, { childList: true, attributes: true, attributeFilter: ['open'] });
  tick();
  window.DeskRecommend = { panel, changeInDialog, options, move, tryonLeads, check };
})();
