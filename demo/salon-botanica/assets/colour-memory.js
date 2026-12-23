/* Salon Botanica: colour memory (demo). Every client's formula, photos and result, built on the CRM "hair passport".
   Entries stay in S.passport (assets/mod-crm.js, localStorage "botanica.crm.v1"): old ones {date, service, stylist, formula} still work,
   new ones add rows, free, target, result, nextNote, fade, before, after.
   Photos, permissions and the two owner settings live here (localStorage "botanica.colourmem.v1"), so a full browser never blocks a formula.
   The system records what the stylist did. It never suggests a formula, and patch test lines are reminders, not medical advice.
   DEMO: hiding formulas from a client is interface only, because everything is in one browser. Live rules are in supabase/crm.sql. */
(function(){
  'use strict';
  if (window.BotanicaColourMemory) return;
  const KEY = 'botanica.colourmem.v1';
  const AREAS = [['roots', 'Roots'], ['mid', 'Mid-lengths'], ['ends', 'Ends'], ['toner', 'Toner'], ['gloss', 'Gloss']];
  const AREA = Object.fromEntries(AREAS);
  const RESULT = { exact: 'Exactly right', nearly: 'Nearly', change: 'Change next time' };
  const COLOUR_CATS = ['colour', 'balayage', 'treatments'];
  const SIDE = 1000, PROBE = 200000;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmt = iso => { try { return new Date(iso + 'T12:00').toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return iso; } };
  const weeks = iso => Math.max(0, Math.floor((new Date(todayISO() + 'T12:00') - new Date(iso + 'T12:00')) / 6048e5));
  const byDate = list => list.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); // stable: same day keeps the order entered

  /* ---------------- the side store ---------------- */
  const blank = () => ({ v: 1, photos: {}, consent: {}, showFormula: false, stylistsAdd: false, seededFor: '' });
  function store(){ try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.v === 1) return Object.assign(blank(), v); } catch (e) {} return blank(); }
  function put(st){ try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; } }
  // a photo is only kept if there is still room afterwards for the salon's everyday records
  function putWithRoom(st){
    const old = localStorage.getItem(KEY);
    if (!put(st)) return false;
    try { localStorage.setItem(KEY + '.probe', 'x'.repeat(PROBE)); localStorage.removeItem(KEY + '.probe'); return true; }
    catch (e) { try { old == null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, old); } catch (er) {} return false; }
  }
  const consentOf = cid => store().consent[cid] || { record: false, public: false };
  // a photo reference is "p:<id>" (kept in this browser) or a site asset path (sample strands)
  function srcOf(ref, st){ if (!ref) return ''; if (ref.indexOf('p:') === 0){ const p = (st || store()).photos[ref.slice(2)]; return p ? p.url : ''; } return /^assets\//.test(ref) ? ref : ''; }
  function dropPhotos(st, refs){ refs.forEach(r => { if (r && r.indexOf('p:') === 0) delete st.photos[r.slice(2)]; }); }

  /* ---------------- formula text ---------------- */
  function rowText(r){
    const bits = [r.shade, r.grams ? r.grams + ' g' : '', r.vol ? r.vol + ' vol' : '', r.ratio ? 'ratio ' + r.ratio : '', r.mins ? r.mins + ' min' : ''].filter(Boolean);
    return (AREA[r.area] || r.area) + ': ' + bits.join(', ');
  }
  const compose = (rows, free) => [(rows || []).map(rowText).join('. '), free || ''].filter(Boolean).join('. ');

  /* ---------------- sample data: strand photos from the academy pages, clearly labelled ---------------- */
  const strand = n => 'assets/media/academy/strand-' + n + '.webp';
  const SAMPLES = [
    [{ target: 'Cool beige blonde (sample)', result: 'exact', nextNote: 'Client happy with the tone. (sample)', before: strand(7), after: strand(8), rows: [['mid', 'Lightener', 45, 20, '1:2', 40], ['toner', '9/16 + 10/16', 40, 6, '1:2', 10]] },
     { target: 'Cool beige blonde (sample)', result: 'change', nextNote: 'Faded warm by week 4. (sample)', before: strand(5), after: strand(9), rows: [['toner', '9/03', 40, 6, '1:2', 12]] }],
    [{ target: 'Warm chestnut (sample)', result: 'nearly', nextNote: 'A touch warm on the ends. Look at the gloss timing. (sample)', before: strand(1), after: strand(4), rows: [['roots', '6/0 + 6/3', 40, 20, '1:1', 35], ['gloss', '8/03', 30, 6, '1:2', 10]] },
     { target: 'Warm chestnut (sample)', result: 'exact', nextNote: 'Keep as it is. (sample)', fade: 'Held well for 6 weeks. (sample)', before: strand(5), after: strand(7), rows: [['roots', '6/0 + 6/3', 40, 20, '1:1', 35], ['ends', '7/43', 30, 6, '1:2', 15]] }],
    [{ target: 'Copper (sample)', result: 'exact', nextNote: 'Loved the depth. (sample)', before: strand(1), after: strand(4), rows: [['roots', '7/43', 40, 20, '1:1.5', 35], ['ends', '8/34', 30, 9, '1:2', 20]] }]
  ];
  // decorates the CRM's own sample entries once per seed; real entries are never touched
  function seedSamples(S){
    const st = store(); if (!S || !S.passport || st.seededFor === S.seeded) return false;
    const done = {}; (S.visits || []).forEach(v => { if (v.status === 'done') done[v.clientId] = (done[v.clientId] || 0) + 1; });
    const mine = {}; S.passport.filter(p => p.sample).forEach(p => { (mine[p.clientId] = mine[p.clientId] || []).push(p); });
    const picks = Object.keys(mine).filter(id => mine[id].length >= 2).sort((a, b) => (b === 'c1') - (a === 'c1') || (done[b] || 0) - (done[a] || 0)).slice(0, SAMPLES.length);
    let changed = false;
    picks.forEach((cid, i) => {
      const latest = byDate(mine[cid]).slice(-SAMPLES[i].length);
      latest.forEach((p, k) => {
        const s = SAMPLES[i][k]; if (p.rows) return;
        const rows = s.rows.map(r => ({ area: r[0], shade: r[1], grams: String(r[2]), vol: String(r[3]), ratio: r[4], mins: String(r[5]) }));
        Object.assign(p, { rows, free: '', formula: compose(rows), target: s.target, result: s.result, nextNote: s.nextNote || '', fade: s.fade || '', before: s.before, after: s.after });
        changed = true;
      });
      st.consent[cid] = { record: true, public: false, date: todayISO(), by: 'Sample', sample: true };
    });
    st.seededFor = S.seeded; put(st);
    return changed;
  }

  /* ---------------- roles (the browser check is for the interface; live rules are in the database) ---------------- */
  function perms(cid){
    const R = window.BotanicaRoles, st = store();
    if (!R) return { add: true, del: true, formula: true, owner: true };
    const L = window.BotanicaLabels, sees = !cid || !L || L.canSee(cid);
    const view = R.can('clients', 'view') && sees, edit = view && R.can('clients', 'edit'), own = !!R.scopeStaffId();
    return { add: edit || (view && own && st.stylistsAdd), del: edit && !own, formula: edit || (view && own), owner: R.me().role === 'owner' };
  }

  /* ---------------- shared bits of markup ---------------- */
  function figure(ref, label, st){
    const src = srcOf(ref, st);
    return `<figure class="cm-ph">${src ? `<img src="${esc(src)}" alt="${label} photo${/^assets\//.test(ref) ? ' (sample hair strand)' : ''}" loading="lazy">` : '<span class="cm-none">No photo</span>'}<figcaption>${label}${src && /^assets\//.test(ref) ? ' · sample strand' : ''}</figcaption></figure>`;
  }
  const pill = r => r && RESULT[r] ? `<span class="cm-pill cm-${r}">${RESULT[r]}</span>` : '';
  function rowsHTML(p){
    const rows = p.rows || [];
    if (!rows.length) return `<p class="cm-formula">${esc(p.formula || p.free || 'No formula noted')}</p>`;
    return `<ul class="cm-rows">${rows.map(r => `<li><b>${esc(AREA[r.area] || r.area)}</b> <span>${esc(r.shade)}</span><small>${esc([r.grams ? r.grams + ' g' : '', r.vol ? r.vol + ' vol' : '', r.ratio, r.mins ? r.mins + ' min' : ''].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>${p.free ? `<p class="cm-formula">${esc(p.free)}</p>` : ''}`;
  }

  /* =====================================================================
     SALON SIDE (crm.html). host: { el, info(cid), mutate(fn), refresh(), toast(msg), go(cid), download(name, text, type) }
     ===================================================================== */
  let host = null, cmp = [];
  const info = cid => host.info(cid);
  const nameOf = (list, id) => (list.find(x => x.id === id) || {}).name || '';

  // "Last time": the short panel at the top of a profile
  function lastHTML(m){
    const cid = m.client.id, P = m.profile, pm = perms(cid), list = byDate(m.passport), p = list[list.length - 1];
    const colour = ['colour', 'balayage'].includes(m.favCatId);
    if (!p && !P.allergies && !colour) return '';
    const I = info(cid);
    const patch = !P.patchTest ? 'No patch test date on file.' : 'Patch test on file: ' + fmt(P.patchTest) + (m.patchDue ? ', more than 6 months ago.' : '.');
    const warn = `<div class="cm-warn ${P.allergies || m.patchDue ? 'on' : ''}" role="note">${P.allergies ? `<p><b>Allergy or sensitivity:</b> ${esc(P.allergies)}</p>` : ''}<p><b>Patch test reminder:</b> ${esc(patch)}</p><small>From the salon record. A reminder, not medical advice.</small></div>`;
    if (!p) return `<section class="cm-last" aria-labelledby="cmLastT"><h3 id="cmLastT">Last time</h3>${warn}<p class="note">No colour entries yet.</p></section>`;
    const w = weeks(p.date);
    return `<section class="cm-last" aria-labelledby="cmLastT">
      <div class="cm-last-head"><h3 id="cmLastT">Last time</h3><p><b>${w === 0 ? 'This week' : w + (w === 1 ? ' week ago' : ' weeks ago')}</b> · ${esc(fmt(p.date))} · ${esc(nameOf(I.services, p.serviceId) || 'Colour')}${p.staffId ? ' · ' + esc(nameOf(I.staff, p.staffId)) : ''}${p.sample ? ' <span class="tbc">sample</span>' : ''}</p></div>
      ${warn}
      ${p.target || p.result ? `<p class="cm-tline">${p.target ? '<b>' + esc(p.target) + '</b>' : ''} ${pill(p.result)}</p>` : ''}
      ${pm.formula ? rowsHTML(p) : '<p class="note">Formulas are shown to stylists, the front desk, managers and the owner.</p>'}
      ${p.nextNote ? `<p class="cm-next"><b>For next time:</b> ${esc(p.nextNote)}</p>` : ''}
      ${p.fade ? `<p class="cm-next"><b>How it faded:</b> ${esc(p.fade)}</p>` : pm.add && w >= 1 ? `<div class="cm-fade"><label for="cmFade">How did it fade? Ask her today.</label><div><input id="cmFade" type="text" maxlength="200"><button type="button" class="dbtn" data-cm="fade" data-id="${esc(p.id)}">Save</button></div></div>` : ''}
      ${pm.add ? `<div class="cm-acts"><button type="button" class="cm-big cm-main" data-cm="same" data-cid="${esc(cid)}">Same as last time</button><button type="button" class="cm-big" data-cm="new" data-cid="${esc(cid)}">New entry</button></div>` : ''}
    </section>`;
  }

  // the timeline: one card per visit
  function sectionHTML(m){
    const cid = m.client.id, pm = perms(cid), st = store(), con = consentOf(cid), I = info(cid), list = byDate(m.passport).reverse();
    cmp = cmp.filter(id => list.some(p => p.id === id));
    return `<section class="cm" aria-labelledby="c360-passport-t">
      <div class="cm-head"><h3 class="h3" id="c360-passport-t">Colour memory</h3>
        <div class="cm-tools">${pm.add ? `<button type="button" class="dbtn brass" data-cm="new" data-cid="${esc(cid)}">Add colour entry</button>` : ''}<button type="button" class="dbtn" data-cm="search">Search formulas</button>${list.length > 1 ? `<button type="button" class="dbtn" data-cm="compare" ${cmp.length === 2 ? '' : 'disabled'}>Compare ${cmp.length}/2</button>` : ''}${list.length ? '<button type="button" class="dbtn" data-cm="print">Print record</button>' : ''}</div></div>
      <fieldset class="cm-consent" ${pm.add ? '' : 'disabled'}><legend>Photo permission</legend>
        <label class="check"><input type="checkbox" data-cm="consent-record" data-cid="${esc(cid)}" ${con.record ? 'checked' : ''}> <span>Client agrees we keep photos on the salon record</span></label>
        <label class="check"><input type="checkbox" data-cm="consent-public" data-cid="${esc(cid)}" ${con.public ? 'checked' : ''} ${con.record ? '' : 'disabled'}> <span>Client also agrees we may show them publicly <small>(separate, off unless asked)</small></span></label>
        ${con.date ? `<p class="note">Recorded ${esc(fmt(con.date))}${con.by ? ' by ' + esc(con.by) : ''}${con.sample ? ' (sample)' : ''}.</p>` : ''}</fieldset>
      ${pm.owner ? `<details class="cm-set"><summary>Owner settings</summary>
        <label class="check"><input type="checkbox" data-cm="set-showFormula" ${st.showFormula ? 'checked' : ''}> <span>Show the exact formula in the client's account</span></label>
        <label class="check"><input type="checkbox" data-cm="set-stylistsAdd" ${st.stylistsAdd ? 'checked' : ''}> <span>Stylists may add colour entries for their own clients</span></label></details>` : ''}
      ${list.length ? `<ol class="cm-tl">${list.map(p => `<li class="cm-card" data-entry="${esc(p.id)}">
          <div class="cm-card-head"><b>${esc(fmt(p.date))}</b><span>${esc(nameOf(I.services, p.serviceId) || 'Colour')}${p.staffId ? ' · ' + esc(nameOf(I.staff, p.staffId)) : ''}</span>${p.sample ? '<span class="tbc">sample</span>' : ''}</div>
          ${p.before || p.after ? `<div class="cm-pair">${figure(p.before, 'Before', st)}${figure(p.after, 'After', st)}</div>` : '<p class="note">No photos for this visit.</p>'}
          <p class="cm-tline">${p.target ? '<b>Target: ' + esc(p.target) + '</b>' : ''} ${pill(p.result)}</p>
          ${pm.formula ? rowsHTML(p) : ''}
          ${p.products ? `<p class="note">${esc(p.products)}</p>` : ''}
          ${p.nextNote ? `<p class="cm-next"><b>For next time:</b> ${esc(p.nextNote)}</p>` : ''}
          ${p.fade ? `<p class="cm-next"><b>Faded:</b> ${esc(p.fade)}</p>` : ''}
          <div class="cm-card-acts">${list.length > 1 ? `<label class="check"><input type="checkbox" data-cm="pick" data-id="${esc(p.id)}" ${cmp.includes(p.id) ? 'checked' : ''}> <span>Compare</span></label>` : ''}<span class="grow"></span>${pm.add ? `<button type="button" class="dbtn" data-cm="edit" data-cid="${esc(cid)}" data-id="${esc(p.id)}">Edit</button>` : ''}${pm.del ? `<button type="button" class="dbtn warn" data-cm="del" data-cid="${esc(cid)}" data-id="${esc(p.id)}">Delete</button>` : ''}</div>
        </li>`).join('')}</ol>` : '<p class="note">No colour entries yet.</p>'}
    </section>`;
  }

  /* ---------------- dialog ---------------- */
  let dlg = null;
  function openDlg(html, label){
    if (!dlg){
      dlg = document.createElement('dialog'); dlg.className = 'modal cm-dlg'; dlg.id = 'cmDlg'; document.body.appendChild(dlg);
      dlg.addEventListener('click', onClick); dlg.addEventListener('change', onChange);
      dlg.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'cmForm') saveEntry(); });
      dlg.addEventListener('input', e => { if (e.target.id === 'cmQ') results(); });
      dlg.addEventListener('close', () => { form = null; dlg.innerHTML = ''; });
    }
    dlg.innerHTML = html; dlg.setAttribute('aria-label', label);
    if (!dlg.open) dlg.showModal();
    const h = $('h2', dlg); if (h){ h.tabIndex = -1; h.focus(); }
  }
  const closeDlg = () => { if (dlg && dlg.open) dlg.close(); };
  const head = t => `<div class="cm-dlg-head"><h2>${esc(t)}</h2><button type="button" class="dbtn" data-cm="close">Close</button></div>`;

  /* ---------------- fast entry ---------------- */
  let form = null; // { cid, id (when editing), rows, photos: {before, after}: {ref} | {url} | null }
  const emptyRow = area => ({ area: area || 'roots', shade: '', grams: '', vol: '', ratio: '', mins: '' });
  function openForm(cid, mode, id){
    if (!perms(cid).add) return;
    const I = info(cid), list = byDate(I.entries), last = list[list.length - 1];
    const old = mode === 'edit' ? list.find(p => p.id === id) : mode === 'same' ? last : null;
    if (mode === 'same' && !old){ mode = 'new'; }
    const R = window.BotanicaRoles, mineId = R && R.scopeStaffId();
    const base = { date: todayISO(), serviceId: I.lastServiceId || '', staffId: mineId || I.favStaffId || '', target: '', result: '', nextNote: '', fade: '', free: '' };
    const v = mode === 'edit' ? Object.assign(base, old, { free: old.rows && old.rows.length ? old.free || '' : old.formula || '' })
      : mode === 'same' ? Object.assign(base, { serviceId: old.serviceId || base.serviceId, target: old.target || '', free: old.rows && old.rows.length ? old.free || '' : old.formula || '' }) : base;
    form = { cid, id: mode === 'edit' ? id : '', rows: old && old.rows && old.rows.length ? old.rows.map(r => Object.assign({}, r)) : mode === 'new' ? [emptyRow()] : [],
      photos: { before: mode === 'edit' && old.before ? { ref: old.before } : null, after: mode === 'edit' && old.after ? { ref: old.after } : null }, removed: [] };
    const svcs = I.services.filter(s => COLOUR_CATS.includes(s.cat) || s.id === v.serviceId);
    const opt = (val, label, sel) => `<option value="${esc(val)}" ${val === sel ? 'selected' : ''}>${esc(label)}</option>`;
    openDlg(`${head(mode === 'edit' ? 'Edit entry' : mode === 'same' ? 'Same as last time' : 'New colour entry')}
      <form id="cmForm" novalidate>
        <p class="note">${esc(I.client.name)}${mode === 'same' ? ' · copied from ' + esc(fmt(old.date)) + '. Change what is different today.' : ''}</p>
        ${I.allergies ? `<div class="cm-warn on"><p><b>Allergy or sensitivity:</b> ${esc(I.allergies)}</p></div>` : ''}
        <div class="cm-grid">
          <label>Date<input type="date" id="cmDate" value="${esc(v.date)}" required></label>
          <label>Service<select id="cmSvc">${svcs.map(s => opt(s.id, s.name, v.serviceId)).join('')}</select></label>
          <label>Stylist<select id="cmStaff" ${mineId ? 'disabled' : ''}>${opt('', 'Not noted', v.staffId)}${I.staff.map(s => opt(s.id, s.name, v.staffId)).join('')}</select></label>
          <label>Target shade<input type="text" id="cmTarget" value="${esc(v.target)}" maxlength="80" placeholder="e.g. warm chestnut"></label>
        </div>
        <h3>Formula</h3>
        <div id="cmRows"></div>
        <div class="cm-add" role="group" aria-label="Add a formula row">${AREAS.map(a => `<button type="button" data-cm="addrow" data-area="${a[0]}">+ ${a[1]}</button>`).join('')}</div>
        <label>Anything else<textarea id="cmFree" rows="2" maxlength="600">${esc(v.free)}</textarea></label>
        <h3>Photos</h3>
        <label class="check cm-ok"><input type="checkbox" id="cmOk" ${consentOf(cid).record ? 'checked' : ''}> <span>Client agrees we keep photos on the salon record</span></label>
        <div class="cm-pair" id="cmPhotos"></div>
        <h3>How did it turn out?</h3>
        <div class="cm-seg" role="radiogroup" aria-label="Result">${[['', 'Not yet'], ...Object.entries(RESULT)].map(([k, l]) => `<label><input type="radio" name="cmRes" value="${k}" ${v.result === k || (!v.result && !k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        <label>Note for next time<textarea id="cmNext" rows="2" maxlength="400">${esc(v.nextNote)}</textarea></label>
        ${mode === 'edit' ? `<label>How it faded<input type="text" id="cmFadeF" maxlength="200" value="${esc(v.fade)}"></label>` : ''}
        <p class="cm-err" id="cmErr" role="alert"></p>
        <div class="cm-save"><button type="submit" class="cm-big cm-main">Save entry</button></div>
      </form>`, 'Colour entry');
    drawRows(); drawPhotos();
  }
  function readRows(){
    $$('.cm-row', dlg).forEach((el, i) => { const r = form.rows[i]; if (!r) return; ['area', 'shade', 'grams', 'vol', 'ratio', 'mins'].forEach(k => { r[k] = $('[data-f="' + k + '"]', el).value.trim(); }); });
  }
  function drawRows(){
    const chip = (i, k, list) => `<div class="cm-chips">${list.map(x => `<button type="button" data-cm="chip" data-i="${i}" data-f="${k}" data-v="${x}">${x}</button>`).join('')}</div>`;
    $('#cmRows', dlg).innerHTML = form.rows.map((r, i) => `<fieldset class="cm-row"><legend class="sr">Formula row ${i + 1}</legend>
      <div class="cm-row-top"><select data-f="area" aria-label="Area">${AREAS.map(a => `<option value="${a[0]}" ${a[0] === r.area ? 'selected' : ''}>${a[1]}</option>`).join('')}</select><button type="button" class="dbtn" data-cm="delrow" data-i="${i}" aria-label="Remove row ${i + 1}">Remove</button></div>
      <label>Shade code<input data-f="shade" value="${esc(r.shade)}" autocomplete="off" autocapitalize="characters" placeholder="e.g. 7/43"></label>
      <div class="cm-nums"><label>Grams<input data-f="grams" inputmode="decimal" value="${esc(r.grams)}"></label><label>Vol<input data-f="vol" inputmode="numeric" value="${esc(r.vol)}"></label><label>Ratio<input data-f="ratio" value="${esc(r.ratio)}" placeholder="1:1"></label><label>Minutes<input data-f="mins" inputmode="numeric" value="${esc(r.mins)}"></label></div>
      <div class="cm-quick">${chip(i, 'vol', ['6', '9', '20', '30'])}${chip(i, 'ratio', ['1:1', '1:1.5', '1:2'])}</div></fieldset>`).join('') || '<p class="note">No rows. Add one below, or write it in "Anything else".</p>';
  }
  function drawPhotos(){
    const ok = $('#cmOk', dlg).checked, st = store();
    $('#cmPhotos', dlg).innerHTML = [['before', 'Before'], ['after', 'After']].map(([k, l]) => {
      const ph = form.photos[k], src = ph ? ph.url || srcOf(ph.ref, st) : '';
      return `<div class="cm-slot"><b>${l}</b>${src ? `<img src="${esc(src)}" alt="${l} photo"><button type="button" class="dbtn warn" data-cm="rmphoto" data-k="${k}">Remove photo</button>`
        : ok ? `<label class="cm-file">Take photo<input type="file" accept="image/*" capture="environment" data-cm="file" data-k="${k}"></label><label class="cm-file alt">Choose from phone<input type="file" accept="image/*" data-cm="file" data-k="${k}"></label>`
        : '<p class="note">Tick the permission first.</p>'}</div>`;
    }).join('');
  }
  const err = t => { const e = $('#cmErr', dlg); if (e){ e.textContent = t; if (t) e.scrollIntoView({ block: 'nearest' }); } };
  async function takePhoto(k, file){
    const C = window.BotanicaColour, f = form; if (!file) return;
    try { if (!C) throw new Error('Photo tools did not load. Reload the page.'); const url = await C.downscale(file, SIDE, 0.72); if (form !== f) return; f.photos[k] = { url, file }; err(''); drawPhotos(); }
    catch (e) { err(e.message); }
  }
  // store one new photo, trying a smaller copy before giving up
  async function keepPhoto(cid, ph){
    let url = ph.url;
    for (let attempt = 0; attempt < 2; attempt++){
      const st = store(), id = uid('ph'); st.photos[id] = { clientId: cid, url, at: todayISO() };
      if (putWithRoom(st)) return 'p:' + id;
      if (attempt === 0 && ph.file && window.BotanicaColour){ try { url = await window.BotanicaColour.downscale(ph.file, 640, 0.6); } catch (e) { break; } }
    }
    return '';
  }
  let saving = false;
  async function saveEntry(){
    if (saving || !form) return;
    const f = form, pm = perms(f.cid); if (!pm.add) return;
    readRows();
    const rows = f.rows.filter(r => r.shade), free = $('#cmFree', dlg).value.trim();
    if (!rows.length && !free){ err('Add a shade code to a row, or write the formula in "Anything else".'); return; }
    const hasNew = ['before', 'after'].some(k => f.photos[k] && f.photos[k].url), ok = $('#cmOk', dlg).checked;
    if (hasNew && !ok){ err('Photos need the client\'s permission. Tick the box or remove them.'); return; }
    saving = true;
    try {
      if (ok !== consentOf(f.cid).record && ok && !setConsent(f.cid, 'record', true)){ err('Could not record the permission: this browser\'s storage is full.'); return; }
      const R = window.BotanicaRoles, mineId = R && R.scopeStaffId();
      const data = { date: $('#cmDate', dlg).value || todayISO(), serviceId: $('#cmSvc', dlg).value, staffId: mineId || $('#cmStaff', dlg).value, rows, free, formula: compose(rows, free),
        target: $('#cmTarget', dlg).value.trim(), result: ($('input[name="cmRes"]:checked', dlg) || {}).value || '', nextNote: $('#cmNext', dlg).value.trim(), by: R ? R.me().name : '', updated: todayISO() };
      const fadeEl = $('#cmFadeF', dlg); if (fadeEl) data.fade = fadeEl.value.trim();
      const id = f.id || uid('p');
      const saved = host.mutate(S => {
        let p = S.passport.find(x => x.id === id);
        if (!p){ p = { id, clientId: f.cid, products: '', notes: '' }; S.passport.push(p); }
        Object.assign(p, data);
      });
      if (!saved){ err('Not saved: this browser\'s storage is full. Delete some old photos, then save again. Your typing is still here.'); return; }
      // the formula is safe; now the photos
      const refs = {}, dropped = []; let failed = 0;
      for (const k of ['before', 'after']){
        const ph = f.photos[k];
        if (ph && ph.url){ const ref = await keepPhoto(f.cid, ph); if (ref) refs[k] = ref; else failed++; }
        else refs[k] = ph ? ph.ref : '';
      }
      host.mutate(S => { const p = S.passport.find(x => x.id === id); if (!p) return; Object.keys(refs).forEach(k => { if (p[k] && p[k] !== refs[k]) dropped.push(p[k]); p[k] = refs[k]; }); });
      if (dropped.length){ const st = store(); dropPhotos(st, dropped); put(st); }
      closeDlg(); host.refresh();
      host.toast(failed ? 'Formula saved. ' + (failed > 1 ? 'Photos' : 'One photo') + ' not saved: storage is full.' : 'Colour entry saved.');
    } finally { saving = false; }
  }

  /* ---------------- permission, delete, fade ---------------- */
  function setConsent(cid, kind, on){
    const st = store(), c = st.consent[cid] || { record: false, public: false };
    c[kind] = on; if (kind === 'record' && !on) c.public = false;
    if (!c.record) c.public = false;
    const R = window.BotanicaRoles; c.date = todayISO(); c.by = R ? R.me().name : ''; delete c.sample;
    st.consent[cid] = c; return put(st);
  }
  function removeAllPhotos(cid){
    const st = store(), refs = [];
    host.mutate(S => S.passport.filter(p => p.clientId === cid).forEach(p => { ['before', 'after'].forEach(k => { if (p[k]){ refs.push(p[k]); p[k] = ''; } }); }));
    dropPhotos(st, refs); Object.keys(st.photos).forEach(id => { if (st.photos[id].clientId === cid) delete st.photos[id]; }); put(st);
  }
  function deleteEntry(cid, id){
    if (!perms(cid).del || !confirm('Delete this colour entry and its photos? This cannot be undone.')) return;
    const refs = [];
    if (!host.mutate(S => { const p = S.passport.find(x => x.id === id); if (p) refs.push(p.before, p.after); S.passport = S.passport.filter(x => x.id !== id); })){ host.toast('Not deleted: storage is full.'); return; }
    const st = store(); dropPhotos(st, refs); put(st); cmp = cmp.filter(x => x !== id); host.refresh(); host.toast('Entry deleted.');
  }

  /* ---------------- compare + search + print ---------------- */
  function compare(cid){
    const I = info(cid), pm = perms(cid), st = store(), list = byDate(I.entries).filter(p => cmp.includes(p.id)); if (list.length !== 2) return;
    openDlg(`${head('Compare two visits')}<div class="cm-cmp">${list.map(p => `<article><h3>${esc(fmt(p.date))}</h3><p class="note">${esc(nameOf(I.services, p.serviceId))}${p.staffId ? ' · ' + esc(nameOf(I.staff, p.staffId)) : ''}</p>
      <div class="cm-pair">${figure(p.before, 'Before', st)}${figure(p.after, 'After', st)}</div><p class="cm-tline">${p.target ? '<b>' + esc(p.target) + '</b>' : ''} ${pill(p.result)}</p>${pm.formula ? rowsHTML(p) : ''}
      ${p.nextNote ? `<p class="cm-next"><b>For next time:</b> ${esc(p.nextNote)}</p>` : ''}${p.fade ? `<p class="cm-next"><b>Faded:</b> ${esc(p.fade)}</p>` : ''}</article>`).join('')}</div>`, 'Compare visits');
  }
  const reQ = q => { const e = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp((/^\d/.test(q) ? '(^|[^\\d/])' : '') + e + (/\d$/.test(q) ? '(?![\\d])' : ''), 'i'); };
  function search(){
    if (!window.BotanicaRoles || window.BotanicaRoles.can('clients', 'view')) openDlg(`${head('Search formulas')}
      <div class="cm-grid"><label>Shade code or shade name<input type="search" id="cmQ" autocomplete="off" placeholder="e.g. 7/43"></label>
      <label>Result<select id="cmR"><option value="">Any result</option>${Object.entries(RESULT).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div>
      <div id="cmHits" aria-live="polite"></div>`, 'Search formulas');
    results();
  }
  function results(){
    const box = dlg && $('#cmHits', dlg); if (!box) return;
    const q = $('#cmQ', dlg).value.trim(), res = $('#cmR', dlg).value;
    if (!q && !res){ box.innerHTML = '<p class="note">Type a shade code, or choose a result.</p>'; return; }
    const re = q ? reQ(q) : null;
    const hits = host.all().filter(x => { const pm = perms(x.p.clientId); if (!(window.BotanicaLabels ? window.BotanicaLabels.canSee(x.p.clientId) : true)) return false;
      if (res && x.p.result !== res) return false;
      return !re || (pm.formula && (re.test(x.p.formula || '') || (x.p.rows || []).some(r => re.test(r.shade)))) || re.test(x.p.target || ''); })
      .sort((a, b) => a.p.date < b.p.date ? 1 : -1);
    const clients = new Set(hits.map(h => h.p.clientId)).size;
    box.innerHTML = `<p><b>${clients} client${clients === 1 ? '' : 's'}</b>, ${hits.length} ${hits.length === 1 ? 'entry' : 'entries'}</p><ul class="cm-hits">${hits.slice(0, 60).map(h => `<li><button type="button" data-cm="open" data-cid="${esc(h.p.clientId)}"><b>${esc(h.name)}</b><span>${esc(fmt(h.p.date))}${h.p.target ? ' · ' + esc(h.p.target) : ''}</span>${pill(h.p.result)}${perms(h.p.clientId).formula ? `<small>${esc(h.p.formula || '')}</small>` : ''}</button></li>`).join('')}</ul>${hits.length > 60 ? '<p class="note">First 60 shown.</p>' : ''}`;
  }
  function printRecord(cid){
    const I = info(cid), pm = perms(cid), st = store(), list = byDate(I.entries).reverse(), con = consentOf(cid);
    let box = $('#cmPrint'); if (box) box.remove();
    box = document.createElement('div'); box.id = 'cmPrint';
    box.innerHTML = `<h1>Salon Botanica · colour record</h1><p><b>${esc(I.client.name)}</b> · printed ${esc(fmt(todayISO()))}</p>
      <p>${I.allergies ? 'Allergy or sensitivity: ' + esc(I.allergies) + '. ' : ''}${I.patchTest ? 'Patch test on file: ' + esc(fmt(I.patchTest)) + '.' : 'No patch test date on file.'}</p>
      <p>Photo permission: salon record ${con.record ? 'yes' : 'no'}, public use ${con.public ? 'yes' : 'no'}.</p>
      ${list.map(p => `<article><h2>${esc(fmt(p.date))} · ${esc(nameOf(I.services, p.serviceId))}${p.staffId ? ' · ' + esc(nameOf(I.staff, p.staffId)) : ''}${p.sample ? ' (sample)' : ''}</h2>
        ${con.record && (p.before || p.after) ? `<div class="cm-pair">${figure(p.before, 'Before', st)}${figure(p.after, 'After', st)}</div>` : ''}
        <p>${[p.target ? 'Target: ' + esc(p.target) : '', RESULT[p.result] || ''].filter(Boolean).join(' · ')}</p>${pm.formula ? rowsHTML(p) : ''}
        ${p.nextNote ? `<p>For next time: ${esc(p.nextNote)}</p>` : ''}${p.fade ? `<p>Faded: ${esc(p.fade)}</p>` : ''}</article>`).join('')}`;
    document.body.appendChild(box); document.body.classList.add('cm-printing');
    const done = () => { document.body.classList.remove('cm-printing'); box.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    const imgs = $$('img', box); Promise.all(imgs.map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); })).then(() => window.print());
  }

  /* ---------------- events ---------------- */
  function onClick(e){
    const b = e.target.closest('button[data-cm]'); if (!b) return;
    const a = b.dataset.cm, cid = b.dataset.cid, id = b.dataset.id;
    if (a === 'close') closeDlg();
    else if (a === 'new' || a === 'same') openForm(cid, a);
    else if (a === 'edit') openForm(cid, 'edit', id);
    else if (a === 'del') deleteEntry(cid, id);
    else if (a === 'search') search();
    else if (a === 'compare') compare(host.current());
    else if (a === 'print') printRecord(host.current());
    else if (a === 'open'){ closeDlg(); cmp = []; host.go(cid); }
    else if (a === 'addrow'){ readRows(); form.rows.push(emptyRow(b.dataset.area)); drawRows(); const rows = $$('.cm-row', dlg); $('[data-f="shade"]', rows[rows.length - 1]).focus(); }
    else if (a === 'delrow'){ readRows(); form.rows.splice(+b.dataset.i, 1); drawRows(); }
    else if (a === 'chip'){ const el = $$('.cm-row', dlg)[+b.dataset.i]; $('[data-f="' + b.dataset.f + '"]', el).value = b.dataset.v; }
    else if (a === 'rmphoto'){ const ph = form.photos[b.dataset.k]; if (ph && ph.ref && !confirm('Remove this photo? It is deleted when you save.')) return; form.photos[b.dataset.k] = null; drawPhotos(); }
    else if (a === 'fade'){
      const v = $('#cmFade').value.trim(); if (!v){ $('#cmFade').focus(); return; }
      if (!perms(host.current()).add) return;
      const ok = host.mutate(S => { const p = S.passport.find(x => x.id === id); if (p){ p.fade = v; p.fadeDate = todayISO(); } });
      host.toast(ok ? 'Fade note saved.' : 'Not saved: storage is full.'); if (ok) host.refresh();
    }
  }
  function onChange(e){
    const t = e.target, a = t.dataset.cm;
    if (t.id === 'cmR'){ results(); return; }
    if (t.id === 'cmOk'){
      if (!t.checked && consentOf(form.cid).record){ if (!withdraw(form.cid)){ t.checked = true; return; } form.photos = { before: null, after: null }; host.refresh(); }
      else if (!t.checked){ form.photos = { before: null, after: null }; }
      drawPhotos(); return;
    }
    if (a === 'file'){ takePhoto(t.dataset.k, t.files[0]); return; }
    if (a === 'pick'){
      cmp = cmp.filter(x => x !== t.dataset.id); if (t.checked) cmp = cmp.concat(t.dataset.id).slice(-2);
      $$('[data-cm="pick"]', host.el).forEach(x => { x.checked = cmp.includes(x.dataset.id); });
      const c = $('[data-cm="compare"]', host.el); if (c){ c.disabled = cmp.length !== 2; c.textContent = 'Compare ' + cmp.length + '/2'; }
      return;
    }
    if (a === 'consent-record' || a === 'consent-public'){
      const cid = t.dataset.cid; if (!perms(cid).add){ t.checked = !t.checked; return; }
      const kind = a === 'consent-record' ? 'record' : 'public';
      if (kind === 'record' && !t.checked){ if (!withdraw(cid)){ t.checked = true; return; } host.toast('Permission withdrawn. Photos deleted.'); }
      else if (!setConsent(cid, kind, t.checked)){ host.toast('Not saved: storage is full.'); }
      else host.toast('Permission recorded.');
      host.refresh(); return;
    }
    if (a === 'set-showFormula' || a === 'set-stylistsAdd'){
      if (!perms().owner) return; const st = store(); st[a.slice(4)] = t.checked; host.toast(put(st) ? 'Setting saved.' : 'Not saved: storage is full.');
    }
  }
  function withdraw(cid){
    const has = byDate(info(cid).entries).some(p => p.before || p.after) || Object.values(store().photos).some(p => p.clientId === cid);
    if (has && !confirm('Withdraw permission? Every before and after photo on this record is deleted. This cannot be undone.')) return false;
    if (has) removeAllPhotos(cid);
    return setConsent(cid, 'record', false);
  }
  function mount(h){
    host = h;
    h.el.addEventListener('click', onClick);
    h.el.addEventListener('change', onChange);
  }

  /* =====================================================================
     DATA: export and erase
     ===================================================================== */
  function exportFor(cid, entries, o){
    const st = store(), formula = !o || o.formula !== false, c = st.consent[cid];
    return { photo_permission: c ? { salon_record: !!c.record, public_use: !!c.public, date: c.date, recorded_by: o && o.client ? undefined : c.by } : { salon_record: false, public_use: false },
      entries: byDate(entries).map(p => ({ date: p.date, target_shade: p.target || '', result: RESULT[p.result] || '',
        formula: formula ? p.formula : undefined, formula_rows: formula ? p.rows : undefined,
        note_for_next_time: o && o.client ? undefined : p.nextNote || '', how_it_faded: o && o.client ? undefined : p.fade || '',
        before_photo: c && c.record ? srcOf(p.before, st) : '', after_photo: c && c.record ? srcOf(p.after, st) : '', sample: !!p.sample })) };
  }
  // removes a client's photos and permission (entries themselves belong to the CRM store)
  function eraseFor(cid){
    const st = store(); Object.keys(st.photos).forEach(id => { if (st.photos[id].clientId === cid) delete st.photos[id]; }); delete st.consent[cid]; put(st);
  }
  const reset = () => { try { localStorage.removeItem(KEY); } catch (e) {} };

  /* =====================================================================
     CLIENT SIDE (account.html)
     ===================================================================== */
  function accountHTML(o){ // { cid, entries, staff, services }
    const st = store(), con = consentOf(o.cid), list = byDate(o.entries).reverse().slice(0, 6);
    if (!list.length) return '<p class="note">After a colour visit, your shade, the date and your stylist are kept here.</p>';
    return `<ol class="cm-mine">${list.map(p => {
      const sv = o.services.find(s => s.id === p.serviceId), who = o.staff.find(s => s.id === p.staffId);
      const before = con.record ? srcOf(p.before, st) : '', after = con.record ? srcOf(p.after, st) : '';
      const q = new URLSearchParams(); if (who) q.set('stylist', who.id); if (sv) q.set('service', sv.id);
      return `<li>${before || after ? `<div class="cm-pair">${figure(before ? p.before : '', 'Before', st)}${figure(after ? p.after : '', 'After', st)}</div>` : ''}
        <h3>${esc(p.target || (sv ? sv.name : 'Colour visit'))}</h3>
        <p class="cm-meta">${esc(fmt(p.date))}${who ? ' · with ' + esc(who.name) : ''}${p.target && sv ? ' · ' + esc(sv.name) : ''}${p.sample ? ' <span class="mb-sample">sample</span>' : ''}</p>
        ${p.result ? `<p>${pill(p.result)}</p>` : ''}
        ${st.showFormula ? rowsHTML(p) : ''}
        ${sv ? `<a class="btn btn-line cm-again" href="book.html?${esc(q.toString())}#book">Book the same again</a>` : ''}</li>`;
    }).join('')}</ol>`;
  }

  window.BotanicaColourMemory = { KEY, RESULT, mount, lastHTML, sectionHTML, accountHTML, seedSamples, exportFor, eraseFor, reset, compose, consentOf, store };
})();
