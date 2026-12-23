/* Public pages that read from the data layer: team, stylist, academy, course, plus small syncs on home/book. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc;
  const page = document.body.dataset.page || '';
  const $ = (s, r) => (r || document).querySelector(s);
  const qs = new URLSearchParams(location.search);
  const reveal = root => (root || document).querySelectorAll('.reveal:not(.in)').forEach(el => el.classList.add('in'));
  const sortStaff = a => a.filter(s => s.active !== false).sort((x, y) => (x.order || 0) - (y.order || 0));
  const workDays = st => ['tue', 'wed', 'thu', 'fri', 'sat'].filter(d => st.hours && st.hours[d]);

  /* Prices on the page come from the data layer, so printed copy cannot drift from the menu. Hooks listen for botanica:prices. */
  const priceHTML = s => `<span data-price-service="${esc(s.id)}">${U.money(s.price)}</span>`;
  async function fillPrices(){
    const els = document.querySelectorAll('[data-price-service]'); if (!els.length) return;
    const map = Object.fromEntries((await api.list('services')).map(s => [s.id, s]));
    els.forEach(el => { const s = map[el.dataset.priceService]; if (!s) return; const t = U.money(s.price); if (!window.BotanicaPricing && el.textContent !== t && !el.children.length) el.textContent = t; const ln = el.closest('.receipt .ln'); if (ln && s.price != null) ln.dataset.p = Number(s.price).toFixed(2); });
    dispatchEvent(new CustomEvent('botanica:prices', { detail: { root: document } }));
    if (page === 'home') dispatchEvent(new Event('resize'));
  }
  window.SBFillPrices = fillPrices;
  api.settings().then(s => document.querySelectorAll('[data-hold]').forEach(el => { el.hidden = !(s && s.showHold); }));
  api.settings().then(s => document.querySelectorAll('[data-proof]').forEach(li => { const v = String(((s && s.proof) || {})[li.dataset.proof] || '').trim(); li.hidden = !v; li.querySelector('b').textContent = v; }));
  /* home menu: tap a service name to read what it is */
  if (page === 'home') api.list('services').then(list => {
    const by = Object.fromEntries(list.map(x => [x.id, x]));
    document.querySelectorAll('#menu td.p [data-price-service]').forEach(el => { const s = by[el.dataset.priceService], td = el.closest('tr').cells[0]; if (!s || !s.desc || td.querySelector('details')) return; td.innerHTML = `<details class="svc-more"><summary>${esc(s.name)}</summary><p>${esc(s.desc)}</p><p class="note">${esc(s.choose || '')}</p></details>`; });
  });
  if (document.querySelector('[data-deposit]')) api.settings().then(c => { const d = (window.BotanicaPay && window.BotanicaPay.settings().deposit) || null, el = document.querySelector('[data-deposit]'); if (d && d.on && d.kind === 'pct') el.textContent = 'Booking online, colour and balayage services' + (d.minPrice ? ' from €' + d.minPrice : '') + ' ask for a ' + d.value + '% deposit. It is shown before you pay.'; });
  api.settings().then(s => {
    const list = ((s && s.closures) || []).filter(c => c.date >= U.today());
    if (!list.length) return;
    document.querySelectorAll('[data-closures]').forEach(el => { el.hidden = false; el.textContent = 'Also closed: ' + api.closedText(list.map(c => c.date)) + '.'; });
  });
  if (page !== 'book') fillPrices();

  /* season override from the dashboard (Offers > Seasonal module). ?season= in the URL still wins. */
  api.settings().then(s => {
    if (!s) return;
    const box = document.querySelectorAll('[data-season]');
    if (!box.length) return;
    if (!qs.get('season') && s.season && s.season !== 'auto') box.forEach(el => { el.hidden = el.dataset.season !== s.season; });
    const o = s.offers || {};
    box.forEach(el => {
      const cfg = o[el.dataset.season]; if (!cfg) return;
      if (cfg.on === false) el.hidden = true;
      const h = el.querySelector('h2'), p = el.querySelector('.txt > p');
      if (h && cfg.title){ const parts = cfg.title.split(/,\s*/); h.innerHTML = parts.length > 1 ? esc(parts[0]) + ', <em>' + esc(parts.slice(1).join(', ')) + '</em>' : esc(cfg.title); }
      if (p && cfg.text) p.textContent = cfg.text;
    });
  });

  /* A stylist without a portrait is shown by hair they are credited with on the salon's own posts; with no credited photo, by the chair. */
  const WORK = { 'emma-sophie': ['hair-result-29', 'Dark bob with a French gloss, by Emma Sophie'], emma: ['hair-result-01', 'Toned-down balayage in long brunette curls, by Emma'], isolde: ['hair-result-13', 'Honey blonde waves, by Isolde'], katie: ['hair-result-11', 'Copper hair in loose waves, by Katie'], tegan: ['hair-result-15', 'Balayage in soft waves, by Tegan'], louise: ['interior-stations-plants', 'A chair by the palms at Salon Botanica'], philip: ['interior-mirrors-sun', 'Round mirrors in the sun at Salon Botanica'] };
  const MORE = { 'emma-sophie': ['hair-result-29', 'hair-result-20', 'hair-result-30'], emma: ['hair-result-01', 'hair-result-23', 'hair-result-12'], isolde: ['hair-result-13', 'hair-result-17'], katie: ['hair-result-11', 'hair-result-18', 'hair-result-07'], tegan: ['hair-result-15', 'hair-result-05', 'hair-result-03'] };
  let shown = null;
  const canShow = () => shown || (shown = new Promise(r => window.BotanicaDemoContent || document.readyState === 'complete' ? r() : addEventListener('DOMContentLoaded', () => r(), { once: true })).then(() => window.BotanicaDemoContent ? window.BotanicaDemoContent.visible() : []).then(l => new Set(l.flatMap(x => [x.file, x.before, x.after]).filter(Boolean).map(f => String(f).split('/').pop().replace(/\.\w+$/, '')))));
  const pic = (n, alt, sizes) => `<img src="assets/media/demo-content/${n}.jpg" srcset="assets/media/real-360/${n}.webp 360w, assets/media/demo-content/${n}.jpg 640w" sizes="${sizes || '(max-width:767px) 46vw, 330px'}" alt="${esc(alt || '')}" loading="lazy" decoding="async">`;
  async function tile(st, sizes){
    const ok = await canShow(), w = WORK[st.id];
    if (w && ok.has(w[0]) && !(st.photo && /^data:|^https?:/.test(st.photo))) return `<span class="tile" data-staff="${esc(st.id)}">${pic(w[0], w[1], sizes)}${st.photo ? `<img class="face" src="${st.photo}" alt="${esc(st.name)}" loading="lazy" decoding="async">` : ''}</span>`;
    return st.photo ? `<span class="tile" data-staff="${esc(st.id)}"><img src="${st.photo}" alt="${esc(st.name)}" loading="lazy" decoding="async"></span>` : api.portrait(st, { alt: '', caption: false, size: 'card' });
  }

  /* ---------- home: team strip links + menu sync when prices were edited in the dashboard ---------- */
  if (page === 'home'){
    api.list('staff').then(async list => { await Promise.all([...document.querySelectorAll('.team li a.nm-link')].map(async a => { const st = list.find(x => a.getAttribute('href').endsWith('id=' + x.id)); if (st && !a.querySelector('.portrait,.tile')) a.insertAdjacentHTML('afterbegin', await tile(st)); })); dispatchEvent(new CustomEvent('botanica:prices', { detail: { root: document } })); });
    api.settings().then(async s => {
      if (!s || !s.servicesEdited) return;
      const [cats, svcs] = await Promise.all([api.list('categories'), api.list('services')]);
      const menu = $('#menu'); if (!menu) return;
      menu.querySelectorAll('details').forEach((d, i) => {
        const c = cats[i]; if (!c) return;
        const rows = svcs.filter(x => x.cat === c.id && x.active !== false);
        const sm = d.querySelector('summary small'); if (sm) sm.textContent = rows.length + (c.id === 'addons' ? ' extras' : ' services');
        const t = d.querySelector('table'); if (!t) return;
        t.innerHTML = rows.map(r => `<tr><td>${esc(r.name)}</td><td class="d">${r.duration ? U.fmtDur(r.duration) : '—'}</td><td class="p">${priceHTML(r)}</td></tr>`).join('');
      });
    });
  }

  /* ---------- team.html ---------- */
  if (page === 'team'){
    api.list('staff').then(async all => {
      const ul = $('#teamGrid'), list = sortStaff(all), tiles = await Promise.all(list.map((s, i) => tile(s, i ? '' : '(max-width:767px) 92vw, 620px')));
      ul.innerHTML = list.map((s, i) => `
        <li class="${i === 0 ? 'owner-card' : ''}">
          <a class="ph" href="stylist.html?id=${esc(s.id)}" aria-label="${esc(s.name)}, ${esc(s.role)}: profile">${tiles[i]}</a>
          <div><h2>${esc(s.name)}</h2><span class="role">${esc(s.role)}</span>${i === 0 && s.bio ? `<p class="bio">${esc(s.bio)}</p>` : ''}</div>
          ${s.specialitiesConfirmed && (s.specialities || []).length ? `<p class="known">Known for ${esc(s.specialities.join(', '))}</p>` : ''}
          <div class="staff-clip" data-staff-clip="welcome" data-staff="${esc(s.id)}" hidden></div>
          <div class="acts"><a class="btn ${i === 0 ? 'btn-ink' : 'btn-line'}" href="book.html?stylist=${esc(s.id)}">Book with ${esc(s.name)}</a><a class="link-arrow" href="stylist.html?id=${esc(s.id)}">See profile</a></div>
        </li>`).join('') + `<li class="any-card"><a class="any" href="book.html?stylist=any#book"><b>Whoever’s free first</b><span>No favourite? Usually the quickest way in.</span></a></li>`;
      requestAnimationFrame(() => reveal(ul));
      staffClips();
      ownerPick(ul);
    });
  }

  /* ---------- stylist.html?id= ---------- */
  if (page === 'stylist'){
    (async () => {
      const id = qs.get('id') || 'emma-sophie';
      const [st, svcs, cats] = await Promise.all([api.get('staff', id), api.list('services'), api.list('categories')]);
      const main = $('#stylist');
      if (!st){ main.innerHTML = `<div class="app-top"><h1>We can’t find that stylist</h1><p><a class="link-arrow" href="team.html">See everyone</a></p></div>`; return; }
      document.title = st.name + ' | Salon Botanica team (Demo)';
      const mine = svcs.filter(s => s.bookable && s.active !== false && st.cats.includes(s.cat));
      const firstName = st.name, okPics = await canShow(), work = (MORE[st.id] || []).filter(n => okPics.has(n) && n !== (WORK[st.id] || [])[0]);
      main.innerHTML = `
        <section class="stylist-hero">
          <div class="sty-pic">${await tile(st, '(max-width:767px) 92vw, 560px')}</div>
          <div>
            <a class="link-arrow" href="team.html">All the team</a>
            <h1>${esc(st.name)}</h1>
            <span class="role">${esc(st.role)} at Salon Botanica, Swords</span>
            ${st.specialitiesConfirmed && (st.specialities || []).length ? `<p class="known">Known for ${esc(st.specialities.join(', '))}</p>` : ''}
            ${st.bio ? `<p style="max-width:560px;margin-top:18px">${esc(st.bio)}</p>` : ''}
            <div class="staff-clip" data-staff-clip="welcome" data-staff="${esc(st.id)}" hidden></div>
            <div class="staff-clip" data-staff-clip="explain" data-staff="${esc(st.id)}" hidden></div>
            <div data-staff-reviews="${esc(st.id)}" data-name="${esc(st.name)}" hidden></div>
            <div class="row" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px"><a class="btn btn-ink" href="book.html?stylist=${esc(st.id)}">Book with ${esc(firstName)}</a><a class="btn btn-line" href="tel:+35315590783">Call 01 559 0783</a></div>
            ${work.length ? `<h2>Hair by ${esc(firstName)}</h2><ul class="sty-work">${work.map(n => `<li>${pic(n, 'Hair by ' + firstName + ' at Salon Botanica', '(max-width:767px) 30vw, 230px')}</li>`).join('')}</ul>` : ''}
            <h2 id="nextTitle">Next free times</h2>
            <div class="next-slots" id="nextSlots"><span class="note">Checking the diary…</span></div>
            <h2>What to book with ${esc(firstName)}</h2>
            <div>${cats.filter(c => st.cats.includes(c.id)).map(c => `<details ${c.id === st.cats[0] ? 'open' : ''}><summary>${esc(c.name)}</summary><table class="svc-list">${mine.filter(s => s.cat === c.id).map(s => `<tr><td><a href="book.html?stylist=${esc(st.id)}&amp;service=${esc(s.id)}">${esc(s.name)}</a></td><td class="d">${U.fmtDur(s.duration)}</td><td class="p">${s.price == null ? 'Ask' : 'from ' + priceHTML(s)}</td></tr>`).join('')}</table></details>`).join('')}</div>
          </div>
        </section>`;
      staffClips();
      ownerPick(main.querySelector('h1'), st.id);
      window.BotanicaDemoContent && window.BotanicaDemoContent.render();
      // next 4 free slots for a common service
      const svc = mine.find(s => s.id === 'cut-wcb') || mine.find(s => s.cat === 'styling') || mine[0];
      $('#nextTitle').insertAdjacentHTML('afterend', `<p class="note">For a ${esc(svc.name.charAt(0).toLowerCase() + svc.name.slice(1))}. Tap one to start from there.</p>`);
      const out = [];
      for (let i = 0; i < 21 && out.length < 4; i++){
        const d = U.addDays(U.today(), i);
        const sl = await api.availability(svc.id, st.id, d);
        sl.slice(0, 2).forEach(s => out.length < 4 && out.push({ d, t: s.time }));
      }
      $('#nextSlots').innerHTML = out.length ? out.map(o => `<a href="book.html?stylist=${esc(st.id)}&amp;service=${esc(svc.id)}&amp;date=${o.d}&amp;time=${o.t}"><b>${o.t}</b><span>${U.fmtDate(o.d)}</span></a>`).join('') : '<span class="note">Booked solid for three weeks. Try someone else, or ring and ask about cancellations.</span>';
    })();
  }

  /* ---------- academy.html: catalogue + model form ---------- */
  if (page === 'academy'){
    (async () => {
      const [courses, sessions, enr] = await Promise.all([api.list('courses'), api.list('sessions'), api.list('enrolments')]);
      const ul = $('#courseGrid');
      ul.innerHTML = courses.map(c => {
        const next = sessions.filter(s => s.courseId === c.id && !s.sampleDate && s.date >= U.today()).sort((a, b) => a.date < b.date ? -1 : 1)[0];
        const left = next ? Math.max(0, next.seats - enr.filter(e => e.sessionId === next.id && !['declined', 'cancelled'].includes(e.status)).length) : 0;
        return `<li class="reveal"><span class="no">${esc(c.no)} · ${esc(c.kind)}</span><h3><a href="course.html?id=${esc(c.id)}">${esc(c.title)}</a></h3><p>${esc(c.summary)}</p>
          <div class="meta"><span class="next">${next ? `Next: <b>${U.fmtDate(next.date)}</b> · ${left} seats left` : 'Date to be set'}</span><span>Ask for the fee</span></div></li>`;
      }).join('');
      requestAnimationFrame(() => reveal(ul));
    })();
    modelForm($('#modelForm'));
  }

  /* ---------- course.html?id= ---------- */
  if (page === 'course'){
    (async () => {
      const id = qs.get('id') || 'short';
      const c = await api.get('courses', id);
      const main = $('#course');
      if (!c){ main.innerHTML = `<div class="app-top"><h1>We can’t find that course</h1><p><a class="link-arrow" href="academy.html">All courses</a></p></div>`; return; }
      document.title = c.title + ' | Botanica Academy (Demo)';
      const render = async () => {
        const [sessions, enr] = await Promise.all([api.list('sessions'), api.list('enrolments')]);
        const mine = sessions.filter(s => s.courseId === c.id && !s.sampleDate && s.date >= U.today()).sort((a, b) => a.date < b.date ? -1 : 1);
        const left = s => Math.max(0, s.seats - enr.filter(e => e.sessionId === s.id && !['declined', 'cancelled'].includes(e.status)).length);
        $('#sessList').innerHTML = mine.length ? mine.map(s => `<li><span class="dt">${U.fmtDate(s.date, { weekday: 'short' })}<small>${s.start}–${s.end}</small></span><span class="ttl">${esc(s.title || c.title)}</span><span class="seats ${left(s) ? '' : 'full'}"><b>${left(s) ? left(s) + ' seats left' : 'Full'}</b>of ${s.seats}</span></li>`).join('') : '<li><span class="ttl">Date to be set.</span></li>';
        const sel = $('#enSession');
        sel.innerHTML = mine.map(s => `<option value="${s.id}" ${left(s) ? '' : 'disabled'}>${U.fmtDate(s.date)} · ${esc(s.title || c.title)} · ${left(s) ? left(s) + ' seats left' : 'full'}</option>`).join('') + '<option value="">Whenever the next one is</option>';
      };
      main.innerHTML = `
        <header class="app-top">
          <a class="link-arrow" href="academy.html" style="border:0;padding:0">← All courses</a>
          <div class="eyebrow" style="margin-top:22px">Botanica Academy · ${esc(c.kind)}</div>
          <h1>${esc(c.title.split(' ')[0])} <em>${esc(c.title.split(' ').slice(1).join(' ') || '')}</em></h1>
          <p class="lede">${esc(c.summary)}</p>
        </header>
        <div class="course-body">
          <div>
            <dl class="facts-dl">
              <dt>Format</dt><dd>${esc(c.format)}</dd>
              <dt>Length</dt><dd>${esc(c.length)}</dd>
              <dt>For</dt><dd>${esc(c.who)}</dd>
              <dt>Price</dt><dd>On request <span class="note">(ask when you enquire)</span></dd>
              <dt>Where</dt><dd>Salon Botanica, North St, Swords</dd>
            </dl>
            <h2>What you’ll do</h2>
            <ul class="covers">${c.covers.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
            <h2>Dates</h2>
            <ul class="sessions" id="sessList"></ul>
          </div>
          <aside class="enrol-box" aria-labelledby="enTitle">
            <h2 id="enTitle">Put your name down</h2>
            <p class="note" style="margin:0 0 14px">You’ll get an email with the date, the fee and what to bring. You’re not committed to anything by sending this.</p>
            <form class="form" id="enrolForm" novalidate>
              <div class="field full"><label for="enSession">Session</label><select id="enSession" name="session"></select></div>
              <div class="field"><label for="enName">Full name</label><input id="enName" name="name" autocomplete="name" required><span class="err" id="enName-err"></span></div>
              <div class="field"><label for="enPhone">Phone</label><input id="enPhone" name="phone" type="tel" autocomplete="tel" required><span class="err" id="enPhone-err"></span></div>
              <div class="field full"><label for="enEmail">Email</label><input id="enEmail" name="email" type="email" autocomplete="email" required><span class="err" id="enEmail-err"></span></div>
              <div class="field full"><label for="enLevel">Experience</label><select id="enLevel" name="level"><option>Beginner</option><option>Student</option><option>Second-year student</option><option>Qualified stylist</option><option>Returning to hairdressing</option></select></div>
              <div class="field full"><label for="enMsg">Anything we should know? <span class="hint">(optional)</span></label><textarea id="enMsg" name="message"></textarea></div>
              <label class="check full"><input type="checkbox" name="consent" required id="enConsent"> <span>The academy can contact me about this course.</span></label>
              <div class="full"><button class="btn btn-ink" type="submit" style="width:100%">Send my details</button></div>
              <div class="form-msg" role="status" aria-live="polite" hidden></div>
            </form>
          </aside>
        </div>`;
      await render();
      const f = $('#enrolForm');
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!validate(f)) return;
        const fd = new FormData(f);
        const msg = f.querySelector('.form-msg');
        try {
          if (fd.get('session')){ const left = await api.seatsLeft(fd.get('session')); if (!left) throw new Error('That one has just filled up. Pick another, or choose "Whenever the next one is".'); }
          await api.insert('enrolments', { sessionId: fd.get('session') || '', courseId: c.id, name: fd.get('name').trim(), email: fd.get('email').trim(), phone: fd.get('phone').trim(), level: fd.get('level'), message: fd.get('message').trim(), status: 'pending', created: U.today() });
          msg.hidden = false; msg.className = 'form-msg ok'; msg.textContent = `Thank you, ${fd.get('name').trim().split(' ')[0]}. That’s in. The academy will email you about dates and the fee.`;
          f.reset(); await render();
        } catch (err){ msg.hidden = false; msg.className = 'form-msg bad'; msg.textContent = err.message; }
      });
    })();
  }

  /* Welcome and "how I can help" clips come from assets/staff-media.js when it is there; the portrait stays as the fallback. */
  function staffClips(tries){
    const M = window.BotanicaStaffMedia;
    if (!M){ if ((tries || 0) < 5) setTimeout(() => staffClips((tries || 0) + 1), 500); return; }
    document.querySelectorAll('[data-staff-clip]').forEach(async el => {
      try { const tmp = document.createElement('div'); const r = await M.render(tmp, el.dataset.staff, el.dataset.staffClip); if (r !== 'clip') return; el.hidden = false; await M.render(el, el.dataset.staff, el.dataset.staffClip); } catch (e) { el.hidden = true; }
    });
  }

  /* The owner's own suggestion (assets/recommend.js). Shown only when a salon rule decided it, never as if it came from the client. */
  async function ownerPick(anchor, onlyId){
    const M = window.BotanicaRecommend; if (!M || !anchor) return;
    try {
      const r = await M.pick({}); if (!r || r.source !== 'owner' || !r.staffId || (onlyId && r.staffId !== onlyId)) return;
      const s = await api.get('staff', r.staffId); const p = document.createElement('p'); p.className = 'rec-line';
      p.innerHTML = onlyId ? esc(r.reasons[0] || 'The salon suggests ' + s.name) : `${esc(r.reasons[0] || 'The salon suggests ' + s.name)} <a href="stylist.html?id=${esc(s.id)}">See ${esc(s.name)}</a>`;
      anchor.insertAdjacentElement(onlyId ? 'afterend' : 'beforebegin', p);
    } catch (e) {}
  }

  /* ---------- shared form helpers ---------- */
  function validate(f){
    let ok = true, first = null;
    f.querySelectorAll('input[required],select[required],textarea[required]').forEach(el => {
      let bad = el.type === 'checkbox' ? !el.checked : !el.value.trim();
      if (!bad && el.type === 'email') bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim());
      if (!bad && el.type === 'tel') bad = el.value.replace(/\D/g, '').length < 7;
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      const er = f.querySelector('#' + el.id + '-err');
      if (er){ er.textContent = bad ? (el.type === 'email' ? 'That email doesn’t look right. Check for a missing @ or a typo.' : el.type === 'tel' ? 'We need a phone number with at least seven digits.' : 'This one’s still empty.') : ''; el.setAttribute('aria-describedby', er.id); }
      if (bad){ ok = false; first = first || el; }
    });
    if (first) first.focus();
    return ok;
  }
  window.SBForms = { validate };

  function modelForm(f){
    if (!f) return;
    let photo = '';
    const inp = f.querySelector('#mPhoto'), prev = f.querySelector('.prev');
    inp && inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      try { photo = await api.imageToDataURL(file, 360, 450, 0.78); prev.style.backgroundImage = `url(${photo})`; prev.setAttribute('aria-label', 'Photo added'); }
      catch (err){ alert(err.message); inp.value = ''; }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!validate(f)) return;
      const fd = new FormData(f), msg = f.querySelector('.form-msg');
      try {
        await api.insert('models', { name: fd.get('name').trim(), email: fd.get('email').trim(), phone: fd.get('phone').trim(), hairType: fd.get('hairType'), length: fd.get('length'), wants: fd.get('wants').trim(), days: fd.getAll('days'), photo, status: 'pending', created: U.today() });
        msg.hidden = false; msg.className = 'form-msg ok'; msg.textContent = 'You’re on the list. The academy will be in touch when there’s a slot for your kind of hair.';
        f.reset(); photo = ''; prev.style.backgroundImage = '';
      } catch (err){ msg.hidden = false; msg.className = 'form-msg bad'; msg.textContent = err.message; }
    });
  }
})();
