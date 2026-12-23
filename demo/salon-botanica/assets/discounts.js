/* Botanica desk: discounts screen (discounts.html). All rules, prices and saving live in assets/pricing.js; this file is the form and the list. */
(function(){
  'use strict';
  const P = window.BotanicaPricing, RL = window.BotanicaRoles, view = document.getElementById('view'); if (!P || !view || document.body.dataset.page !== 'offers') return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)], modal = $('#modal'), eur = P.eur;
  const toast = m => { const t = $('#cmsToast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
  const DN = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
  const day = s => new Date(s + 'T12:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
  let on = false; // shown only while the Discounts tab is open
  const edit = P.canEdit(), dis = edit ? '' : 'disabled';
  let L = null;

  function was(id, d){ // what a visitor would see for this service with this discount alone
    const s = P.service(id), b = P.before(id, d), f = Math.max(0, Math.round((s.price - Math.min(s.price, d.kind === 'percent' ? s.price * d.value / 100 : +d.value)) * 100) / 100);
    const old = P.settings().showBefore && d.showBefore !== false && b > f + .004; return `<div><span>${esc(s.name)}</span><span>${old ? `<span class="bp"><span class="bp-sr">Was ${eur(b)}, now ${eur(f)}</span><s class="bp-was" aria-hidden="true">${eur(b)}</s><span class="bp-now" aria-hidden="true">${eur(f)}</span></span>` : `<b>${eur(f)}</b>`}</span></div>`;
  }
  function render(){
    const list = P.discounts(), s = P.settings(); if (!on) return; $('#viewTools').innerHTML = `<button class="dbtn pri" type="button" data-act="d-new" ${dis}>New discount</button>`;
    const rank = { live: 0, scheduled: 1, paused: 2, 'used up': 3, ended: 4 }; list.sort((a, b) => rank[P.state(a)] - rank[P.state(b)]);
    view.innerHTML = `${edit ? '' : '<p class="ce-note">You can see discounts here. Changing them needs the owner, a manager or marketing.</p>'}<div class="di-top">
      <div class="di-set"><label class="toggle"><input type="checkbox" id="diShow" ${s.showBefore ? 'checked' : ''} ${dis}> Show the old price next to the new one</label><span class="hint">On: visitors see the old price crossed out, the new price and what they save. Off: only the new price, everywhere. Each discount also has its own switch.</span></div>
      <div class="ce-two"><div class="field"><label for="diRule">When two discounts fit</label><select id="diRule" ${dis}><option value="best">Use the best one</option><option value="priority">Use the one ranked first</option><option value="stack">Add up those that may combine</option></select></div>
      <div class="field"><label for="diCodes">When a client adds a code</label><select id="diCodes" ${dis}><option value="best">Use the better of the two</option><option value="stack">Take both off</option><option value="off">Do not accept the code</option></select></div></div></div>
      ${list.length ? `<ul class="di-list">${list.map(item).join('')}</ul>` : `<div class="di-it" style="display:block"><h3>No discounts yet</h3><p>Take a percentage or an amount off a service, a category, a stylist or your quiet hours. The new price shows on the website, in the booking, in the deposit and at the till.</p></div>`}
      <details class="ce-g"><summary>Price history</summary><p class="ce-note">Every change to a menu price is kept. The crossed-out price is the lowest one you charged in the 30 days before the discount began.</p><div class="field" style="max-width:360px;margin:12px 0"><label for="diHs">Service</label><select id="diHs">${L.services.filter(x => x.price != null).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div id="diHist"></div></details>`;
    $('#diRule').value = s.rule; $('#diCodes').value = s.codes; hist();
  }
  function hist(){ const id = $('#diHs').value, h = P.history(id).slice().reverse(); $('#diHist').innerHTML = `<table class="di-hist"><tr><th>From</th><th>Price</th></tr>${h.map((x, i) => `<tr><td>${i === h.length - 1 ? 'First recorded ' : ''}${new Date(x.from).toLocaleString('en-IE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>${x.price == null ? 'Ask the salon' : eur(x.price)}</td></tr>`).join('')}</table>`; }
  function item(d){
    const st = P.state(d), n = P.stats(d.id), ids = P.covered(d), why = ids.map(id => P.explain(id, d)).filter(Boolean), dates = d.start || d.end ? (d.start ? 'From ' + day(d.start) : 'Until') + (d.end ? (d.start ? ' to ' : ' ') + day(d.end) : '') + (d.basis === 'booking' ? ', by the day they book' : ', by the day of the visit') : 'No end date';
    return `<li class="di-it"><div><span class="di-st ${st}">${st[0].toUpperCase() + st.slice(1)}</span><h3>${esc(d.name)}</h3><p>${esc(P.summary(d))}</p><p class="hint">${dates}${d.cap ? '. First ' + d.cap + ' bookings' : ''}${d.showBefore === false ? '. Old price hidden' : ''}${d.stack ? '. May combine' : ''}</p></div>
      <dl class="di-nums"><dd>${n.views}</dd><dt>Views</dt><dd>${n.bookings}</dd><dt>Bookings</dt><dd>${eur(n.revenue)}</dd><dt>Booked value</dt><dd>${eur(n.given)}</dd><dt>Given away</dt></dl>
      ${d.offerId ? `<div class="di-act"><span class="hint">Part of an offer</span> <a class="dbtn sm" href="#offer/${esc(d.offerId)}">Open the offer</a></div>` : `<div class="di-act"><button type="button" class="dbtn sm" data-act="edit" data-id="${d.id}" ${dis}>Edit</button>${['ended', 'used up'].includes(st) ? '' : `<button type="button" class="dbtn sm" data-act="${d.status === 'active' ? 'pause' : 'start'}" data-id="${d.id}" ${dis}>${d.status === 'active' ? 'Pause' : 'Turn on'}</button>`}<button type="button" class="dbtn sm warn" data-act="del" data-id="${d.id}" ${dis}>Delete</button></div>`}
      ${why.length ? `<div class="di-why">${why.slice(0, 3).map(w => `<p>${esc(w)}</p>`).join('')}${why.length > 3 ? `<p>The same goes for ${why.length - 3} more.</p>` : ''}</div>` : ''}</li>`;
  }

  /* ---------------- form ---------------- */
  function form(d){
    d = Object.assign({ name: '', kind: 'percent', value: 20, scope: 'services', cats: [], services: [], staff: [], days: [], from: '', to: '', clients: 'all', start: '', end: '', basis: 'visit', cap: 0, priority: 5, stack: false, showBefore: true, status: 'active' }, d);
    const chip = (n, v, l, on, t) => `<label><input type="${t || 'checkbox'}" name="${n}" value="${esc(v)}" ${on ? 'checked' : ''}><span>${esc(l)}</span></label>`, more = d.days.length || d.from || d.to || d.staff.length || d.clients !== 'all' || d.cap || d.stack || d.priority !== 5;
    modal.className = 'modal di';
    modal.innerHTML = `<form novalidate><h2 id="modalTitle">${d.id ? 'Edit discount' : 'New discount'}</h2>
      <div class="field"><label for="dfName">Name, shown to clients</label><input id="dfName" name="name" maxlength="60" value="${esc(d.name)}" placeholder="December balayage" required></div>
      <div class="ce-two"><fieldset><legend>Type</legend><div class="di-chips">${chip('kind', 'percent', '% off', d.kind === 'percent', 'radio')}${chip('kind', 'amount', '€ off', d.kind === 'amount', 'radio')}</div></fieldset><div class="field"><label for="dfVal">How much</label><input id="dfVal" name="value" type="number" min="0.5" step="0.5" value="${d.value}"></div></div>
      <fieldset><legend>What it covers</legend><div class="di-chips">${chip('scope', 'services', 'Chosen services', d.scope === 'services', 'radio')}${chip('scope', 'cats', 'A category', d.scope === 'cats', 'radio')}${chip('scope', 'all', 'Everything', d.scope === 'all', 'radio')}</div></fieldset>
      <div class="di-svcs" data-for="services">${L.cats.concat(L.services.some(x => x.cat === 'shop') ? [{ id: 'shop', name: 'Shop products' }] : []).map(c => `<h4>${esc(c.name)}</h4>${L.services.filter(s => s.cat === c.id && s.price != null && s.active !== false).map(s => `<label><input type="checkbox" name="services" value="${esc(s.id)}" ${d.services.includes(s.id) ? 'checked' : ''}> ${esc(s.name)} <b>${eur(s.price)}</b></label>`).join('')}`).join('')}</div>
      <div class="di-chips" data-for="cats">${L.cats.map(c => chip('cats', c.id, c.name, d.cats.includes(c.id))).join('')}</div>
      <div class="ce-two"><div class="field"><label for="dfStart">First day (optional)</label><input id="dfStart" name="start" type="date" value="${d.start}"></div><div class="field"><label for="dfEnd">Last day (optional)</label><input id="dfEnd" name="end" type="date" value="${d.end}"></div></div>
      <div class="field"><label for="dfBasis">These dates are</label><select id="dfBasis" name="basis"><option value="visit">the day of the appointment</option><option value="booking" ${d.basis === 'booking' ? 'selected' : ''}>the day the client books</option></select></div>
      <details ${more ? 'open' : ''}><summary>Quiet hours, stylist, clients and limits</summary>
        <fieldset><legend>Only on these days (none means every day)</legend><div class="di-chips">${P.DAYS.map(k => chip('days', k, DN[k], d.days.includes(k))).join('')}</div></fieldset>
        <div class="ce-two"><div class="field"><label for="dfFrom">Start time from</label><input id="dfFrom" name="from" type="time" step="900" value="${d.from}"></div><div class="field"><label for="dfTo">Start time before</label><input id="dfTo" name="to" type="time" step="900" value="${d.to}"></div></div>
        <fieldset><legend>Only with (none means everyone)</legend><div class="di-chips">${L.staff.filter(s => s.active !== false).map(s => chip('staff', s.id, s.name, d.staff.includes(s.id))).join('')}</div></fieldset>
        <div class="ce-two"><div class="field"><label for="dfCl">For</label><select id="dfCl" name="clients"><option value="all">All clients</option><option value="new" ${d.clients === 'new' ? 'selected' : ''}>First visit only</option><option value="returning" ${d.clients === 'returning' ? 'selected' : ''}>Returning clients only</option></select></div>
        <div class="field"><label for="dfCap">Stop after (bookings, 0 for no limit)</label><input id="dfCap" name="cap" type="number" min="0" step="1" value="${d.cap}"></div></div>
        <div class="field"><label for="dfPr">Rank, 1 goes first</label><input id="dfPr" name="priority" type="number" min="1" max="9" value="${d.priority}"></div>
        <label class="toggle"><input type="checkbox" name="stack" ${d.stack ? 'checked' : ''}> May combine with other discounts and codes</label></details>
      <label class="toggle"><input type="checkbox" name="showBefore" ${d.showBefore !== false ? 'checked' : ''}> Show the old price for this discount</label>
      <div class="di-prev" id="dfPrev" aria-live="polite"></div>
      <div class="form-msg bad" role="alert" hidden></div>
      <div class="acts"><button class="dbtn" type="button" data-act="cancel">Cancel</button><div><button class="dbtn" type="submit" value="paused">Save as paused</button><button class="dbtn pri" type="submit" value="active">Save and turn on</button></div></div></form>`;
    const f = $('form', modal), val = () => { const x = new FormData(f), g = k => x.get(k) || ''; return { id: d.id, name: g('name'), kind: g('kind'), value: +g('value'), scope: g('scope'), services: x.getAll('services'), cats: x.getAll('cats'), staff: x.getAll('staff'), days: x.getAll('days'), from: g('from'), to: g('to'), clients: g('clients'), start: g('start'), end: g('end'), basis: g('basis'), cap: g('cap'), priority: g('priority'), stack: x.has('stack'), showBefore: x.has('showBefore') }; };
    const old = d.id ? P.get(d.id) : null;
    const sync = () => { const v = val(); $$('[data-for]', f).forEach(b => { b.hidden = b.dataset.for !== v.scope; b.style.display = b.hidden ? 'none' : ''; }); const t = Object.assign({ runs: old ? old.runs : [] }, v), ids = v.value > 0 ? P.covered(t) : [], why = ids.map(i => P.explain(i, t)).filter(Boolean);
      $('#dfPrev').innerHTML = ids.length ? '<b>What clients will see</b>' + ids.slice(0, 4).map(i => was(i, t)).join('') + (ids.length > 4 ? `<span class="ce-note">and ${ids.length - 4} more</span>` : '') + why.slice(0, 2).map(w => `<p class="ce-note">${esc(w)}</p>`).join('') : '<span class="ce-note">Pick what it covers to see the prices.</span>'; };
    f.oninput = sync; sync();
    f.onsubmit = async e => { e.preventDefault(); const m = $('.form-msg', f); try { await P.save(Object.assign(val(), { status: e.submitter && e.submitter.value === 'paused' ? 'paused' : 'active' })); modal.close(); toast(e.submitter && e.submitter.value === 'paused' ? 'Saved. It is paused.' : 'Saved. The new prices are on the website.'); } catch (x) { m.hidden = false; m.textContent = x.message; m.scrollIntoView({ block: 'nearest' }); } };
    modal.showModal(); $('#dfName').focus();
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!on || !b || b.disabled) return; const id = b.dataset.id, d = id && P.get(id);
    try {
      if (b.dataset.act === 'd-new') form({}); if (b.dataset.act === 'edit') form(d); if (b.dataset.act === 'cancel') modal.close();
      if (b.dataset.act === 'pause'){ await P.setStatus(id, 'paused'); toast('Paused. Prices are back to normal.'); } if (b.dataset.act === 'start'){ await P.setStatus(id, 'active'); toast('Turned on.'); }
      if (b.dataset.act === 'del'){ modal.className = 'modal'; modal.innerHTML = `<form><h2 id="modalTitle">Delete “${esc(d.name)}”?</h2><p>Prices go back to normal at once. Bookings already made keep the price the client agreed to.</p><div class="acts"><button class="dbtn" type="button" data-act="cancel">Keep it</button><button class="dbtn warn" type="submit">Delete</button></div></form>`; $('form', modal).onsubmit = async x => { x.preventDefault(); await P.remove(id); modal.close(); toast('Discount deleted.'); }; modal.showModal(); }
    } catch (x) { toast(x.message); }
  });
  view.addEventListener('change', async e => { if (!on) return; const t = e.target; try { if (t.id === 'diShow'){ await P.saveSettings({ showBefore: t.checked }); toast(t.checked ? 'Old prices show again.' : 'Only the new price shows now.'); } if (t.id === 'diRule') await P.saveSettings({ rule: t.value }); if (t.id === 'diCodes') await P.saveSettings({ codes: t.value }); if (t.id === 'diHs') hist(); } catch (x) { toast(x.message); } });
  document.addEventListener('botanica:pricing', () => { if (L && on){ L = P.lists(); render(); } });
  window.BotanicaDiscountsUI = { async open(){ await P.ready; on = true; L = P.lists(); render(); const q = new URLSearchParams(location.search), n = q.get('new'); if (n && edit && P.service(n)){ history.replaceState(null, '', location.pathname + location.hash); form({ services: [n] }); } }, close(){ on = false; } };
})();
