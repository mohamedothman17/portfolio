/* Salon Botanica Academy: academy.html and course.html. Load after api.js, pricing.js and courses.js (courses.js is optional).
   Where the words and numbers come from:
   1. SBAPI: courses, sessions (dates, seats), enrolments, models. The dashboard's Courses page reads and writes the same tables.
   2. window.BotanicaCourses (courses.js), when it is there: landing(id) fills any section it has data for, order() takes the enrolment,
      access() and progress() decide "Continue learning". A studio course made from one of the five below (course.from) replaces its text.
   3. OUTLINE below: sample outlines for the five courses, used only where 1 and 2 have nothing.
   Nothing here states a fee, a date, a pass rate or a qualification unless the data has one. A missing fact becomes a question the visitor can send. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc, page = document.body.dataset.page;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const BC = () => window.BotanicaCourses || null;
  const qs = new URLSearchParams(location.search);
  const D = 'assets/media/demo-content/', S = 'assets/media/real-360/';
  const FIVE = ['in-salon', 'college', 'short', 'apprenticeship', 'competitions'];
  const KIND = { salon: 'In the salon', online: 'Online', mixed: 'Online and in the salon' };

  /* a trial photo: hidden or replaced by the owner's switch in demo-content.js */
  const pic = (f, alt, sizes, extra) => `<img src="${D + f}.jpg" srcset="${S + f}.webp 360w, ${D + f}.jpg 512w" sizes="${sizes}" alt="${esc(alt)}" data-demo-photo="${f}.jpg" loading="lazy" decoding="async" ${extra || ''}>`;
  const repaint = () => { try { window.BotanicaDemoContent && window.BotanicaDemoContent.render(); } catch (e) {} };

  const OUTLINE = {
    'in-salon': { bring: ['Shoes you can stand in all day', 'You’ll find out why by lunchtime.'], photo: 'academy-education-day', alt: 'Foils being painted at an education day in the salon', pos: '50% 62%', hook: 'Work beside the stylists, then have a go yourself.',
      lead: 'Stand beside people who do this every day, until you’re the one holding the brush.',
      yes: ['You’re new to salon work, or coming back after a few years out.', 'You learn faster by doing than by reading.', 'You don’t mind starting at the basin.'],
      wait: ['You want the full trade from the start, cutting included.', 'college', 'Look at the college course'],
      steps: [['Consultation and client care', 'You sit in while a stylist asks the questions. What’s been on the hair before? How often do you want to be back? Then you ask them.'], ['Shampoo, blowdry and finishing', 'Washing well, drying in sections, and leaving a finish that lasts past the front door.'], ['Colour application under supervision', 'Mixing, sectioning, painting. Someone who does it every day is standing next to you while you do.'], ['Salon routine and hygiene', 'Clean stations, clean tools, a tidy colour bench. Everybody does this part, and it never stops.']],
      assessed: 'There’s no exam listed for this one. You’re watched, corrected and trusted with a bit more. Ask what you leave with on paper.' },
    college: { bring: ['Shoes you can stand in all day', 'And a notebook. You’ll want the colour theory written down.'], photo: 'academy-training-session', alt: 'Highlighting practice at an academy training session', pos: '50% 40%', hook: 'Cutting, colour theory and styling, in order.',
      lead: 'The whole trade in the right order: cutting, colour theory, then styling.',
      yes: ['You’re starting from scratch and want the full grounding.', 'You want to know why a colour works, as well as how to put it on.', 'You can commit to a course with a beginning and an end.'],
      wait: ['You already work behind a chair and only want one new skill.', 'short', 'Look at the short courses'],
      steps: [['Cutting foundations', 'Sections, tension, angles. The slow part, and the part everything else sits on.'], ['Colour theory', 'Depth and tone, what lifts and what stains, and why the same tube looks different on two heads.'], ['Styling and upstyles', 'Blowdries, curls and pinned hair that stays up all night.'], ['Assessments on live models', 'A real person in the chair, with their own hair and their own opinions about it.']],
      assessed: 'You’re assessed on live models. Which college and which award it leads to isn’t confirmed on this page yet, so ask before you decide.' },
    short: { bring: ['A photo of hair you couldn’t get right', 'It’s the best question you can bring.'], photo: 'hair-result-15', alt: 'Long summer balayage by Tegan at Salon Botanica', pos: '50% 40%', hook: 'One skill, worked on until it’s easier.',
      lead: 'Bring the one thing you keep avoiding. Spend the session on that and nothing else.',
      yes: ['You already work as a stylist.', 'There’s one service you’d love to stop passing to somebody else.', 'You’d rather do one thing well than hear about ten.'],
      wait: ['You haven’t coloured a head of hair yet.', 'in-salon', 'Start with in-salon training'],
      steps: [['Balayage and freehand painting', 'Where to place it, how much to pick up, and when to leave a piece alone.'], ['Glossing and toning', 'Reading what’s left in the hair, choosing the tone, and stopping at the right minute.'], ['Occasion upstyles', 'Prep, padding and pins, for hair that has a long day ahead of it.'], ['Blowdry and GHD finishing', 'Bends, waves and a proper bounce, with a finish that photographs well.']],
      stepsNote: 'Each session covers one of these. Tell the academy which.', assessed: 'No test at the end. You work on the skill and someone tells you honestly how it went. Ask whether you get anything in writing.' },
    apprenticeship: { bring: ['Shoes you can stand in all day', 'You’ll find out why by lunchtime.'], long: 'Three years at least, nationally', feeLine: 'It’s a paid job. Ask if there’s a place open', fee: ['Pay', 'It’s a job, so you’re paid', 'Ask the academy what the rate is and whether there’s a place open.'], photo: 'interior-05-team-at-work', alt: 'The team at work on the salon floor', pos: '50% 60%', h1: 'Hairdressing apprenticeship', hook: 'A paid job in a salon while you train.',
      lead: 'A paid job in a salon, and a trade at the end of it.',
      yes: ['You’re leaving school, or you’ve had enough of the office.', 'You want to earn while you learn.', 'You can give it three years or more.'],
      wait: ['You want to try the work before you sign up for years of it.', 'in-salon', 'Try in-salon training first'],
      steps: [['Four days in five in the salon', 'A working week with clients, a team and a boss. You’re paid for it.'], ['The rest in college', 'College days with the national hairdressing apprenticeship programme.'], ['A senior stylist to learn from', 'Somebody to ask, and somebody who’ll notice when you’ve got it.'], ['Three years, at least', 'That’s the national minimum. The apprenticeship leads to a QQI Level 6.']],
      stepsNote: 'How the national scheme works, from Qualifax. The academy will tell you if it has an apprentice place open.', assessed: 'Through the national apprenticeship, which leads to a QQI Level 6 award.' },
    competitions: { bring: ['The entry form, and your model if you have one', 'The rules decide the look, so everyone should read them.'], photo: 'hair-result-29', alt: 'Dark French bob with a gloss, by Emma Sophie', pos: '50% 40%', hook: 'Practise against the clock before a judge sees it.',
      lead: 'Pick the look, find the model, and run it against the clock until your hands know it.',
      yes: ['You’ve an entry form, or you’re thinking about one.', 'You have a model, or you want help finding one.', 'You’d like honest notes before the judges give you theirs.'],
      wait: ['You’re still learning to colour and cut.', 'college', 'Get the grounding first'],
      steps: [['Choosing a look and a model', 'What suits the brief, what suits the hair, and what you can finish in the time.'], ['Practice sessions and timing', 'The full look, start to finish, with a clock running. Then again.'], ['Photography and presentation', 'How it looks from the front, from behind, and to somebody holding a score sheet.']],
      assessed: 'The competition does that part. Before it, you get notes from someone at the academy. Emma Sophie was a judge at the IHF Championships in 2026.' }
  };
  const DAY = {
    'in-salon': [['Set up', 'Stations, towels, the colour bench. Then a look at who’s booked.'], ['Watch', 'You’re beside a stylist for the consultation and the first part of the work.'], ['Do', 'Your turn: a wash, a dry, a section of colour. Whatever you’re ready for.'], ['Talk it over', 'One thing that went well and one thing to do differently tomorrow.']],
    college: [['The idea', 'Today’s subject, shown on one head and explained out loud.'], ['Practice', 'You try it, slowly, with somebody coming round to correct your hands.'], ['A model', 'The same thing on a real person when you’re ready.'], ['Look back', 'You compare your work with where you started that morning.']],
    short: [['Look', 'You see it done once from start to finish, with questions as it goes.'], ['Try', 'You do a section. Then the next one, better.'], ['Do it', 'The full thing on a model, with the academy finding models every week.'], ['Notes', 'What to keep doing and what to practise on Tuesday.']],
    apprenticeship: [['Open up', 'You’re part of the team from the first job of the day.'], ['Clients', 'You wash, assist, mix and watch. A bit more every month.'], ['Practice', 'Time on models, with a senior beside you.'], ['College', 'On college days you learn the theory behind what you did at work.']],
    competitions: [['The look', 'What you’re making, on whom, and what the judges are asked to score.'], ['The clock', 'A full run against the time you’ll have on the day.'], ['The mirror', 'You check it from every side, then in a photo.'], ['Again', 'Fix one thing and run it once more.']]
  };
  /* The studio offers these to the owner as a starting draft (Page step, "Use the draft from the old page"). */
  window.BotanicaAcademy = { drafts: id => { const o = OUTLINE[id]; return o ? { bring: o.bring ? [{ t: o.bring[0], d: o.bring[1] }] : null, day: DAY[id] ? DAY[id].map(([t, d]) => ({ t, d })) : null, wait: o.wait ? { text: o.wait[0], course: o.wait[1] } : null } : null; } };
  const JOB = [['place', 'Is there an apprentice place open?'], ['pay', 'What does it pay?'], ['college', 'Which college, and which days?'], ['kit', 'Do I need my own kit?'], ['trial', 'Can I come in and see a day first?']];
  const ASKS = [['fee', 'What does it cost, and is anything extra?'], ['kit', 'Do I need my own kit?'], ['parts', 'Can I pay in parts?'], ['paper', 'Do I get anything in writing at the end?'], ['days', 'Which days does it run?']];

  /* ---------- data ---------- */
  const taken = (s, enr) => enr.filter(e => e.sessionId === s.id && !['declined', 'cancelled'].includes(e.status)).length;
  const live = (sessions, enr, ids) => sessions.filter(s => (!ids || ids.includes(s.courseId)) && !s.sampleDate && s.date >= U.today()).sort((a, b) => a.date < b.date ? -1 : 1)
    .map(s => Object.assign({}, s, { left: Math.max(0, (+s.seats || 0) - taken(s, enr)) }));
  const seatWord = s => s.left ? s.left + (s.left === 1 ? ' seat left' : ' seats left') : 'Full';
  const kindOf = m => ({ 'in-salon': 'salon', blended: 'mixed' }[m] || (KIND[m] ? m : 'salon'));

  /* One shape for both pages: the salon's own table, the studio on top, the sample outline underneath. */
  async function course(id){
    const M = BC(); let L = null, base = null;
    if (M) try { await M.ready; L = await M.landing(id); } catch (e) { L = null; }
    const from = L && M.get(L.id) ? M.get(L.id).from : '', key = FIVE.includes(id) ? id : FIVE.includes(from) ? from : '';
    if (key || !L) base = await api.get('courses', key || id).catch(() => null);
    if (!L && !base) return null;
    const o = OUTLINE[key] || {}, c = { id: L ? L.id : base.id, key, studio: L, kind: L ? kindOf(L.kind) : kindOf(base.mode) };
    c.title = (L && L.title) || base.title; c.h1 = L ? L.title : o.h1 || base.title;
    c.lead = L && L.headline && L.headline !== L.title ? L.headline : o.lead || ''; c.text = (L && (L.intro || L.summary)) || (base && base.summary) || '';
    c.photo = L && L.cover ? { src: L.cover, alt: L.coverAlt, pos: L.coverPos } : o.photo ? { f: o.photo, alt: o.alt, pos: o.pos } : null;
    c.length = L && L.counts.minutes ? L.counts.length : o.long || (base && base.length) || ''; c.bring = L ? L.bring || [] : o.bring ? [o.bring] : []; c.feeLine = L ? '' : o.feeLine || ''; c.feeCard = L ? null : o.fee || null; c.lessons = L ? L.counts.lessons : 0;
    c.yes = L && L.who ? [L.who] : o.yes || (base && base.who ? [base.who] : []); c.wait = L ? L.wait || null : o.wait || null; c.need = (L && L.need) || '';
    c.outcomes = L ? L.outcomes : []; c.parts = L && L.modules.some(m => m.lessons.length) ? L.modules.map(m => ({ t: m.title || 'Lessons', after: m.after, lessons: m.lessons })) : (o.steps || ((base && base.covers) || []).map(x => [x, ''])).map(([t, d]) => ({ t, d }));
    c.partsNote = L ? '' : o.stepsNote || ''; c.day = c.kind === 'online' ? [] : L ? L.day || [] : DAY[key] || []; c.assessed = L ? '' : o.assessed || ''; c.certificate = !!(L && L.certificate); c.bundle = L ? L.bundle : null;
    c.teacher = L ? L.teacher : null; c.price = L ? L.price : { type: 'ask', label: '' }; c.faq = L ? L.faq : []; c.access = L ? L.access : ''; c.sample = !!(L && L.sample); c.prereq = L ? L.prereq : []; c.learnUrl = L ? L.learnUrl : '';
    c.ids = [...new Set([c.id, key].filter(Boolean))]; return c;
  }

  /* ---------- shared behaviour ---------- */
  function validate(f){
    let first = null;
    $$('input[required],select[required]', f).forEach(el => {
      if (el.type === 'radio') return;
      const v = el.value.trim(); let bad = el.type === 'checkbox' ? !el.checked : !v;
      if (!bad && el.type === 'email') bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
      if (!bad && el.type === 'tel') bad = v.replace(/\D/g, '').length < 7;
      el.setAttribute('aria-invalid', String(bad)); const er = document.getElementById(el.id + '-err');
      if (er){ er.textContent = !bad ? '' : el.type === 'checkbox' ? 'Tick this so the academy can reply to you.' : el.type === 'email' ? 'That email doesn’t look right. Check for a missing @ or a typo.' : el.type === 'tel' ? 'We need a phone number with at least seven digits.' : 'This one’s still empty.'; el.setAttribute('aria-describedby', er.id); }
      if (bad) first = first || el;
    });
    if (first) first.focus(); return !first;
  }
  const field = (id, name, label, type, auto, cls) => `<div class="field ${cls || ''}"><label for="${id}">${label}</label><input id="${id}" name="${name}" type="${type}" autocomplete="${auto}" required><span class="err" id="${id}-err"></span></div>`;
  const say = (f, ok, t) => { const m = $('.form-msg', f); m.hidden = false; m.className = 'form-msg ' + (ok ? 'ok' : 'bad'); m.textContent = t; };
  const tellTrack = id => { try { document.dispatchEvent(new CustomEvent('botanica:enrol', { bubbles: true, detail: { course: id } })); } catch (e) {} };
  async function enrol(c, v){ // -> true when it is in the dashboard
    if (v.sessionId && !(await api.seatsLeft(v.sessionId))) throw new Error('That one has just filled up. Pick another, or choose “Whenever the next one is”.');
    if (c.studio && BC()){
      const r = await BC().order({ courseId: c.id, sessionId: v.sessionId, name: v.name, email: v.email, phone: v.phone });
      if (r.status === 'already') return 'You’ve already asked about this one with that email. The academy has your details.';
      if (r.enrolment) await api.update('enrolments', r.enrolment.id, { level: v.level || '', message: v.message || '' });
    } else await api.insert('enrolments', { sessionId: v.sessionId || '', courseId: c.id, name: v.name, email: v.email, phone: v.phone, level: v.level || '', message: v.message || '', status: 'pending', created: U.today() });
    tellTrack(c.id); return '';
  }
  /* tabs: arrows move, Home and End jump */
  function tabs(list, on){
    const t = $$('[role=tab]', list); const pick = (i, focus) => { t.forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); b.tabIndex = k === i ? 0 : -1; }); if (focus) t[i].focus(); on(t[i], i); };
    list.addEventListener('click', e => { const b = e.target.closest('[role=tab]'); if (b) pick(t.indexOf(b)); });
    list.addEventListener('keydown', e => { const i = t.indexOf(document.activeElement), n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: t.length - 1 }[e.key]; if (i < 0 || n == null) return; e.preventDefault(); pick((n + t.length) % t.length, true); });
    return pick;
  }
  /* native <details>, opened and closed smoothly; one press, no height reading for people who asked for less motion */
  document.addEventListener('click', e => {
    const s = e.target.closest('.ac-qa summary'); if (!s || RM.matches || !s.parentElement.animate) return;
    e.preventDefault(); const d = s.parentElement, a = d.offsetHeight, opening = !d.open || d.dataset.closing; if (d._an) d._an.cancel();
    if (opening) d.open = true; delete d.dataset.closing; const b = opening ? d.scrollHeight : s.offsetHeight + 1; if (!opening) d.dataset.closing = '1';
    d.style.overflow = 'hidden'; d._an = d.animate({ height: [a + 'px', b + 'px'] }, { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
    d._an.onfinish = () => { if (!opening) d.open = false; delete d.dataset.closing; d.style.overflow = ''; d._an = null; };
  });
  /* the photo a course link starts from becomes the photo of the course page (browsers with cross-page view transitions) */
  addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="course.html"]'); if (!a) return; const box = a.closest('.cc, .rel'), im = box && $('.ph', box); $$('.ph').forEach(x => { x.style.viewTransitionName = ''; }); if (im) im.style.viewTransitionName = 'course-photo'; }, true);

  async function resume(L){ // what this signed-in person already has
    const M = BC(); if (!M || !L) return null; try { await Promise.race([window.SB && SB.memberReady, new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
    const m = M.member(); if (!m) return null; const a = await M.access(L.id, m); if (!a.ok) return a.reason === 'pending' ? { pending: true } : null; return Object.assign({ url: L.learnUrl }, await M.progress(L.id, m));
  }

  /* ================================================== academy.html ================================================== */
  if (page === 'academy') (async () => {
    /* the colour chart: one lock open at a time */
    const chart = $('#chart'); if (chart){ const all = $$('button', chart), open = b => all.forEach(x => { x.setAttribute('aria-pressed', String(x === b)); x.parentElement.classList.toggle('open', x === b); });
      chart.addEventListener('click', e => { const b = e.target.closest('button'); if (b) open(b); }); chart.addEventListener('focusin', e => { const b = e.target.closest('button'); if (b && b.matches(':focus-visible')) open(b); });
      if (matchMedia('(hover:hover)').matches) chart.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b) open(b); }); }

    /* which path is yours */
    let level = ''; const levels = { new: 'Beginner', apprentice: 'Beginner', stylist: 'Qualified stylist', model: '' };
    const paths = $('#paths'); if (paths) tabs(paths, b => { const id = b.dataset.path; level = levels[id]; $$('.path-panel').forEach(p => { p.hidden = p.id !== 'path-' + id; }); $$('#pathPics img, #pathPics .im').forEach(i => i.classList.toggle('on', i.dataset.for === id)); const s = $('#dLevel'); if (s && level) s.value = level; });

    /* the skills map */
    const stages = $('#stages'); if (stages){ const rows = $$('#strands li'), cap = $('#stageSay'); const show = n => { rows.forEach(r => { const st = +r.dataset.stage; r.style.setProperty('--len', st <= n ? (n - st + 1) / (5 - st) : 0); r.classList.toggle('new', st === n); r.classList.toggle('off', st > n); $('.sr', r).textContent = st > n ? 'comes later' : st === n ? 'new at this stage' : 'still practising'; }); };
      const pick = tabs(stages, (b, i) => { show(i + 1); cap.textContent = b.dataset.say; }); if (RM.matches || !('IntersectionObserver' in window)) pick(1); else { show(0); const io = new IntersectionObserver(es => { if (es[0].isIntersecting){ io.disconnect(); pick(1); } }, { threshold: .35 }); io.observe($('#strands')); } }

    /* a day on the floor: the picture follows the step you're reading */
    const steps = $$('#dayList > li'), views = $$('#dayPics > *'); if (steps.length && 'IntersectionObserver' in window){ const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const i = steps.indexOf(e.target); steps.forEach((s, k) => s.classList.toggle('on', k === i)); views.forEach((v, k) => v.classList.toggle('on', k === i)); }), { rootMargin: '-45% 0px -45% 0px' }); steps.forEach(s => io.observe(s)); }

    /* courses */
    const [table, sessions, enr] = await Promise.all([api.list('courses'), api.list('sessions'), api.list('enrolments')]);
    let ids = table.map(c => c.id); const M = BC();
    if (M) try { await M.ready; M.list().forEach(c => { const g = M.get(c.id); if (!(g && ids.includes(g.from))) ids.push(c.id); }); } catch (e) {}
    const cs = (await Promise.all(ids.map(course))).filter(Boolean), dates = live(sessions, enr), grid = $('#courseGrid');
    const nextOf = c => dates.filter(s => c.ids.includes(s.courseId))[0];
    const feeWord = c => c.price.type === 'ask' ? 'Ask for the fee' : c.price.label;
    const when = c => { const n = nextOf(c); return c.kind === 'online' ? c.access || 'Any time' : n ? U.fmtDate(n.date) + ', ' + seatWord(n) : 'Ask for the next date'; };
    const photo = (c, sizes) => c.photo ? c.photo.f ? pic(c.photo.f, c.photo.alt, sizes, `style="object-position:${c.photo.pos}"`) : `<img src="${esc(c.photo.src)}" alt="${esc(c.photo.alt)}" loading="lazy" style="object-position:${esc(c.photo.pos)}">` : '';
    const href = c => 'course.html?id=' + encodeURIComponent(c.key || (c.studio && c.studio.slug) || c.id);
    grid.innerHTML = cs.map(c => `<li class="cc" id="c-${esc(c.key || c.id)}"><div class="ph">${photo(c, '(max-width:767px) 92vw, 45vw')}</div>
      <div class="tx"><h3><button type="button" aria-expanded="false" aria-controls="cx-${esc(c.id)}">${esc(c.title)}</button></h3>
        <p class="hook">${esc((OUTLINE[c.key] || {}).hook && !c.studio ? OUTLINE[c.key].hook : c.lead || c.text)}</p>
        <p class="tags"><span>${c.sample ? 'Sample, online' : KIND[c.kind]}</span><span>${esc(when(c))}</span></p>
        <div class="more" id="cx-${esc(c.id)}" hidden><p>${esc(c.text)}</p>
          <ol class="inside">${c.parts.slice(0, 4).map(p => `<li>${esc(p.t)}</li>`).join('')}</ol>
          <dl><div><dt>Who it’s for</dt><dd>${esc(c.yes[0] || '')}</dd></div>${c.length ? `<div><dt>How long</dt><dd>${esc(c.length)}</dd></div>` : ''}<div><dt>${c.feeCard ? c.feeCard[0] : 'Fee'}</dt><dd>${esc(c.feeCard ? c.feeCard[1] : c.price.type === 'ask' ? 'You’ll get it with the date, before you agree to anything' : c.price.label)}</dd></div></dl>
          <a class="btn btn-ink" href="${href(c)}">See the full course</a></div></div>
      <span class="plus" aria-hidden="true"></span></li>`).join('');
    grid.dataset.n = cs.length; repaint();
    const toggle = (li, on) => { const run = () => { $$('.cc.open', grid).forEach(x => { if (x !== li) shut(x); }); on ? openCard(li) : shut(li); const top = li.getBoundingClientRect().top; if (on && (top < 70 || top > innerHeight * .55)) scrollTo({ top: scrollY + top - 90, behavior: 'instant' }); };
      if (!document.startViewTransition || RM.matches) return run();
      const cards = $$('.cc', grid); cards.forEach((x, i) => { x.style.viewTransitionName = 'cc-' + i; }); const p = $('.ph', li), h = $('h3', li); p.style.viewTransitionName = 'cc-photo'; h.style.viewTransitionName = 'cc-title';
      const t = document.startViewTransition(run); t.finished.finally(() => { cards.forEach(x => { x.style.viewTransitionName = ''; }); p.style.viewTransitionName = h.style.viewTransitionName = ''; }); };
    const openCard = li => { li.classList.add('open'); $('.more', li).hidden = false; $('h3 button', li).setAttribute('aria-expanded', 'true'); }, shut = li => { li.classList.remove('open'); $('.more', li).hidden = true; $('h3 button', li).setAttribute('aria-expanded', 'false'); };
    grid.addEventListener('click', e => { const li = e.target.closest('.cc'); if (!li || e.target.closest('a')) return; if (li.classList.contains('open') && !e.target.closest('h3, .plus, .ph')) return; toggle(li, !li.classList.contains('open')); });
    grid.addEventListener('keydown', e => { const li = e.key === 'Escape' && e.target.closest('.cc.open'); if (li){ toggle(li, false); $('h3 button', li).focus(); } });
    $$('[data-open-course]').forEach(a => a.addEventListener('click', e => { const li = document.getElementById('c-' + a.dataset.openCourse); if (!li) return; e.preventDefault(); e.stopPropagation(); if (!li.classList.contains('open')) toggle(li, true); setTimeout(() => { li.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' }); $('h3 button', li).focus({ preventScroll: true }); }, 60); }));

    /* dates, or the ask-for-a-date card */
    const list = $('#dateList'), box = $('#dates'); box.classList.toggle('has-dates', dates.length > 0); const byId = Object.fromEntries(cs.flatMap(c => c.ids.map(i => [i, c])));
    list.innerHTML = dates.filter(s => byId[s.courseId]).map(s => { const c = byId[s.courseId]; return `<li><span class="d"><b>${esc(U.fmtDate(s.date, { day: 'numeric' }).replace(/\D/g, '') || s.date.slice(8))}</b>${esc(new Date(s.date + 'T12:00').toLocaleDateString('en-IE', { month: 'short' }))}</span><span class="t"><b>${esc(s.title || c.title)}</b>${esc(new Date(s.date + 'T12:00').toLocaleDateString('en-IE', { weekday: 'long' }))}, ${esc(s.start)} to ${esc(s.end)}</span><span class="s ${s.left ? '' : 'full'}">${seatWord(s)}</span>${s.left ? `<a class="btn btn-ink" href="${href(c)}&session=${encodeURIComponent(s.id)}">Take a seat</a>` : '<span class="s">Ask for the next</span>'}</li>`; }).join(''); list.hidden = !dates.length;
    $$('[data-if-dates]').forEach(x => { x.hidden = (x.dataset.ifDates === 'yes') !== dates.length > 0; });
    const df = $('#dateForm'), chips = $('#dCourse'), ask = cs.filter(c => c.kind !== 'online' && c.price.type === 'ask');
    chips.innerHTML = ask.map((c, i) => `<label class="chip"><input type="radio" name="course" value="${esc(c.id)}" ${i ? '' : 'checked'}><span>${esc(c.title)}</span></label>`).join('');
    const pencil = () => { const c = ask.find(x => x.id === (new FormData(df).get('course'))); $$('#diary [data-pencil]').forEach(p => { p.textContent = c ? c.title : ''; }); const p = $('#diary .pencil'); if (p && !RM.matches && p.animate) p.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0 -10% 0 0)'] }, { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' }); }; chips.addEventListener('change', pencil); if (ask.length) $$('#diary [data-pencil]').forEach(p => { p.textContent = ask[0].title; });
    df.addEventListener('submit', async e => { e.preventDefault(); if (!validate(df)) return; const v = new FormData(df), c = ask.find(x => x.id === v.get('course')), b = $('[type=submit]', df); b.disabled = true;
      try { const note = await enrol(c, { name: v.get('name').trim(), email: v.get('email').trim(), phone: v.get('phone').trim(), level: v.get('level'), message: 'Asked for the next date.' }); say(df, true, note || `Thank you, ${v.get('name').trim().split(' ')[0]}. That’s in. The academy will write to you about ${c.title} with a date and the fee.`); if (!note){ df.reset(); pencil(); $('#diary').classList.add('sent'); } } catch (x){ say(df, false, x.message); } b.disabled = false; });

    /* the wall: this salon's own work, minus anything the owner took down */
    const wall = $('#wall'); if (wall && window.BotanicaDemoContent) try { const vis = await BotanicaDemoContent.visible(), by = Object.fromEntries(vis.map(x => [x.file.split('/').pop(), x])); $$('li', wall).forEach(li => { const x = by[li.dataset.f]; li.hidden = !x; }); wall.closest('section').hidden = !$$('li', wall).some(l => !l.hidden); } catch (e) {}

    modelForm();
    /* someone already on a course gets one quiet line under the opening */
    if (M) (async () => { for (const c of cs.filter(x => x.studio)){ const r = await resume(c.studio); if (r && !r.pending){ const b = $('#resume'); b.innerHTML = `<a href="${esc(r.url)}"><b>Continue learning</b><span>${esc(c.title)}</span><i style="--p:${r.pct}%"></i><em>${r.done} of ${r.total}</em></a>`; b.hidden = false; return; } } })();
  })();

  function modelForm(){
    const f = $('#modelForm'); if (!f) return; let photo = ''; const card = $('#casting'), inp = $('#mPhoto'), cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
    const sync = () => { const v = new FormData(f); $('[data-c=name]', card).textContent = v.get('name').trim() || 'Your name'; $('[data-c=hair]', card).textContent = v.get('hairType') || ''; $('[data-c=length]', card).textContent = v.get('length') || ''; $('[data-c=days]', card).textContent = v.getAll('days').map(cap).join(', ') || 'Any day'; $('[data-c=wants]', card).textContent = v.get('wants').trim() || 'Still deciding'; };
    f.addEventListener('input', sync); f.addEventListener('change', sync); sync();
    inp.addEventListener('change', async () => { const file = inp.files[0]; if (!file) return; const er = $('#mPhoto-err'); er.textContent = ''; try { photo = await api.imageToDataURL(file, 360, 450, .78); const p = $('.shot', card); p.style.backgroundImage = `url(${photo})`; p.classList.add('has'); $('#mPhotoName').textContent = 'Photo added'; } catch (e){ er.textContent = e.message; inp.value = ''; } });
    f.addEventListener('submit', async e => { e.preventDefault(); if (!validate(f)) return; const v = new FormData(f), b = $('[type=submit]', f); b.disabled = true;
      try { await api.insert('models', { name: v.get('name').trim(), email: v.get('email').trim(), phone: v.get('phone').trim(), hairType: v.get('hairType'), length: v.get('length'), wants: v.get('wants').trim(), days: v.getAll('days'), photo, status: 'pending', created: U.today() });
        say(f, true, 'You’re on the list. The academy will be in touch when there’s a slot for your kind of hair.'); f.reset(); photo = ''; const p = $('.shot', card); p.style.backgroundImage = ''; p.classList.remove('has'); $('#mPhotoName').textContent = 'Add a photo of your hair'; sync(); card.classList.add('sent'); setTimeout(() => card.classList.remove('sent'), 1600); } catch (x){ say(f, false, x.message); } b.disabled = false; });
  }

  /* ================================================== course.html ================================================== */
  if (page === 'course') (async () => {
    const id = qs.get('id') || 'short', c = await course(id), main = $('#course'), hero = $('#cHero');
    if (!c){ hero.hidden = true; main.innerHTML = '<div class="ac-wrap gone"><h1>We can’t find that course</h1><p>It may have finished or changed its name.</p><a class="btn btn-ink" href="academy.html#courses">See the courses</a></div>'; return; }
    const k = c.key || c.id, cms = s => `data-cms="course.${esc(k)}.${s}"`, buy = c.studio && c.price.type !== 'ask';
    const load = async () => { const [s, e] = await Promise.all([api.list('sessions'), api.list('enrolments')]); return live(s, e, c.ids); };
    let dates = c.kind === 'online' ? [] : await load(); const next = () => dates.filter(s => s.left)[0];

    /* head: title, description, structured data */
    const name = c.studio ? c.title : k === 'apprenticeship' ? 'Hairdressing Apprenticeship' : c.title, DESC = { apprenticeship: 'Train as a hairdresser in a working salon in Swords, Co. Dublin. How the national apprenticeship works, who it suits and how to ask.' };
    document.title = (c.studio && c.studio.seo && c.studio.seo.title) ? c.studio.seo.title + ' | Botanica Academy (Demo)' : name + ' in Swords | Botanica Academy (Demo)';
    const desc = (c.studio && c.studio.seo && c.studio.seo.desc) || DESC[k] || (c.text.length > 150 ? c.text.slice(0, 147).replace(/\s\S*$/, '') + '…' : c.text); $('meta[name=description]').content = 'Demo concept: ' + desc;
    const url = 'https://DOMAIN/course.html?id=' + encodeURIComponent(c.key || (c.studio && c.studio.slug) || c.id), ld = o => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = JSON.stringify(o); document.head.appendChild(s); };
    const bc = $$('script[type="application/ld+json"]').find(s => s.textContent.includes('BreadcrumbList')); if (bc) bc.remove();
    ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', 'https://DOMAIN/'], ['Academy', 'https://DOMAIN/academy.html'], [name, url]].map(([n, item], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item })) });
    ld(Object.assign({ '@context': 'https://schema.org', '@type': 'Course', name, description: desc }, c.studio && BC() ? BC().jsonld(c.studio) : dates.length ? { hasCourseInstance: dates.map(s => ({ '@type': 'CourseInstance', courseMode: 'Onsite', startDate: s.date + 'T' + s.start, endDate: s.date + 'T' + s.end, location: 'Salon Botanica, Swords' })) } : {}, { url, provider: { '@type': 'Organization', name: 'Salon Botanica Academy', url: 'https://DOMAIN/academy.html', sameAs: 'https://www.instagram.com/salonbotanicaacademy/', parentOrganization: { '@id': 'https://DOMAIN/#salon' } } }));

    /* hero (already on the page, so the photo is there on first paint) */
    const him = $('#cPhoto'); if (c.photo && c.photo.src){ him.removeAttribute('srcset'); delete him.dataset.demoPhoto; him.src = c.photo.src; him.alt = c.photo.alt || ''; him.style.objectPosition = c.photo.pos; }
    $('#cTitle').textContent = c.h1; const cta = buy ? (c.price.type === 'free' ? 'Start the course' : 'Join the course') : 'Put your name down', goto = buy ? '<button type="button" class="btn btn-brass" data-join>' + cta + '</button>' : `<a class="btn btn-brass" href="#join">${cta}</a>`;
    const feeLine = c.feeLine ? c.feeLine : c.price.type === 'ask' ? 'The fee comes with the date' : c.price.label + (c.price.deposit ? ', ' + BC().util.eur(c.price.deposit) + ' now' : '');
    $('#cLead').innerHTML = `<p class="lead" ${cms('lead')}>${esc(c.lead)}</p>${c.text && c.text !== c.lead ? `<p ${cms('text')}>${esc(c.text)}</p>` : ''}`;
    $('#cFacts').innerHTML = [['Where', c.kind === 'salon' ? 'Salon Botanica, North Street, Swords' : c.kind === 'online' ? 'Online, on your phone or computer' : 'Online, with time in the salon in Swords'], ['How long', c.studio && c.lessons ? c.lessons + (c.lessons === 1 ? ' lesson' : ' lessons') + (c.length ? ', ' + c.length.charAt(0).toLowerCase() + c.length.slice(1) : '') : c.length], [c.kind === 'online' ? 'Start' : 'Next date', c.kind === 'online' ? (c.studio && c.studio.opens ? 'Opens ' + U.fmtDate(c.studio.opens) : 'When you like') : next() ? U.fmtDate(next().date) + ', ' + seatWord(next()) : 'Being planned. Ask and you’ll hear']].filter(x => x[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
    $('#cGo').innerHTML = goto + `<span>${esc(feeLine)}</span>`; $('#cSample').hidden = !c.sample;

    /* body: a section appears only when there is something true to put in it */
    const H = (t, key, id) => `<h2 ${id ? `id="${id}"` : ''} ${key ? cms('h-' + key) : ''}>${t}</h2>`, sec = (cls, html, label) => html ? `<section class="cs ${cls}"${label ? ` aria-labelledby="${label}"` : ''}><div class="ac-wrap">${html}</div></section>` : '';
    const lessonRow = l => { const open = l.free; return `<li><span>${esc(l.title || 'Lesson')}<small>${esc([l.typeLabel, l.length].filter(Boolean).join(', '))}</small></span>${open ? `<button type="button" class="ln" data-preview="${esc(l.id)}">${l.type === 'video' ? 'Watch' : 'Open'} it free</button>` : ''}</li>`; };
    const free = c.studio ? c.studio.modules.flatMap(m => m.lessons).find(l => l.free) : null;
    const pics = [c.photo && c.photo.f, 'interior-stations-plants', 'academy-training-session', 'academy-education-day', 'interior-mirrors-sun'].filter((x, i, a) => x && a.indexOf(x) === i).slice(1, 3);
    const own = s => c.studio ? '' : cms(s), needs = c.need || c.prereq.length; // words written in the studio are changed in the studio, not in the website editor
    const depth = ['in-salon', 'college', 'short'].includes(k) && !free;
    main.innerHTML = [
      sec('fit', c.yes.length || c.wait ? `${H('Is this one yours?', 'fit', 'hFit')}<div class="fit-two">${c.yes.length ? `<div class="yes"><h3>Come along if</h3><ul>${c.yes.map((x, i) => `<li ${cms('yes' + (i + 1))}>${esc(x)}</li>`).join('')}</ul></div>` : ''}${c.wait || needs ? `<div class="wait">${c.wait ? `<h3>Wait a while if</h3><p ${own('wait')}>${esc(c.wait[0])}</p>${c.wait[1] ? `<a class="ln" href="course.html?id=${encodeURIComponent(c.wait[1])}">${esc(c.wait[2])}</a>` : ''}` : ''}${needs ? `<h3>You’ll need</h3>${c.need ? `<p>${esc(c.need)}</p>` : ''}${c.prereq.length ? `<p>Finish first: ${c.prereq.map(p => `<a href="course.html?id=${encodeURIComponent(p.slug || p.id)}">${esc(p.title)}</a>`).join(', ')}</p>` : ''}` : ''}</div>` : ''}</div>` : '', 'hFit'),
      sec('outs', c.outcomes.length ? `${H('What you’ll be able to do', 'outs', 'hOut')}<ul>${c.outcomes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '', 'hOut'),
      sec('syl', c.parts.length ? `<div class="syl-head">${H(c.studio && c.lessons ? 'Inside the course' : 'What you’ll do', 'syl', 'hSyl')}${c.partsNote ? `<p ${cms('syl-note')}>${esc(c.partsNote)}</p>` : ''}</div><div class="syl-grid"><ol class="syl-list" id="syl">${c.parts.map((p, i) => `<li class="${i ? '' : 'open'}"><h3><button type="button" aria-expanded="${!i}" aria-controls="sy-${i}"><span class="n">${i + 1}</span><span ${cms('s' + (i + 1))}>${esc(p.t)}</span></button></h3><div class="syl-body" id="sy-${i}"><div>${p.d ? `<p ${cms('s' + (i + 1) + '-text')}>${esc(p.d)}</p>` : ''}${p.after ? `<p class="soft">Opens ${p.after} ${p.after === 1 ? 'day' : 'days'} after you join.</p>` : ''}${p.lessons ? `<ul class="lessons">${p.lessons.map(lessonRow).join('')}</ul>` : ''}</div></div></li>`).join('')}</ol><div class="syl-pic" id="sylPic" aria-hidden="true">${c.parts.map((p, i) => `<img src="assets/media/academy/strand-${[2, 4, 6, 8, 9, 3, 5, 7, 1][i % 9]}.webp" alt="" class="${i ? '' : 'on'}" loading="lazy" style="--i:${i}">`).join('')}</div></div>` : '', 'hSyl'),
      sec('try', free ? `<div class="try-two"><div>${H('Try a lesson first', 'try', 'hTry')}<p>“${esc(free.title)}” is open to everyone. Have a look before you decide.</p><button type="button" class="btn btn-ink" data-preview="${esc(free.id)}">Open the free lesson</button></div><div id="preview" class="screen"></div></div>` : depth ? `<div class="try-two depth"><div>${H('Try a minute of it', 'try', 'hTry')}<p ${cms('try-text')}>Before anyone picks up a brush, they learn to read depth: how light or dark the hair is, whatever the shade. Put these five in order, darkest first. Tap two to swap them.</p><p class="verdict" id="verdict" role="status" aria-live="polite"></p><button type="button" class="btn btn-ink" id="depthCheck">Check my order</button></div><ol class="deck" id="deck"></ol></div>` : '', 'hTry'),
      sec('dayc', c.day.length ? `${H('How a day goes', 'day', 'hDay')}<ol>${c.day.map(([t, d], i) => `<li><h3 ${own('day' + (i + 1))}>${esc(t)}</h3>${d ? `<p ${own('day' + (i + 1) + '-text')}>${esc(d)}</p>` : ''}</li>`).join('')}</ol>${c.studio ? '' : `<p class="soft" ${cms('day-note')}>That’s the usual shape. The academy sends the real timetable with your date.</p>`}` : '', 'hDay'),
      sec('kit', c.studio && c.kind !== 'online' && !c.bring.length && !c.bundle ? '' : `<div class="kit-two"><div class="kit-pic">${pics.map(p => `<div class="im">${pic(p, p.startsWith('academy') ? 'Training at Salon Botanica Academy' : 'Stations and round mirrors in the salon', '(max-width:767px) 45vw, 24vw')}</div>`).join('')}</div><div>${c.studio ? `${H(c.kind === 'online' ? 'What you need' : c.bring.length ? 'What to bring' : 'What goes with it', 'kit', 'hKit')}${c.kind === 'online' ? `<p>${esc(c.need || 'A phone or a computer.')}</p>` : ''}${c.bring.length ? `<ul class="kit">${c.bring.map(([t, d]) => `<li><b>${esc(t)}</b>${d ? `<span>${esc(d)}</span>` : ''}</li>`).join('')}</ul>` : ''}` : c.kind === 'online' ? `${H('What you need', 'kit', 'hKit')}<p>${esc(c.need || 'A phone or a computer.')}</p>` : `${H('What to bring', 'kit', 'hKit')}<ul class="kit">${c.bring.length ? `<li><b ${cms('bring')}>${c.bring[0][0]}</b><span ${cms('bring-text')}>${c.bring[0][1]}</span></li>` : c.need ? `<li><b>${esc(c.need)}</b></li>` : ''}<li><b ${cms('given')}>There’s a chair and a mirror for you</b><span>You train in the salon itself, and the academy looks for hair models every week.</span></li><li><b ${cms('kit')}>Don’t buy a kit yet</b><span>The academy will say what’s supplied and what isn’t when it writes to you.</span></li></ul>`}${c.bundle ? `<p class="soft">${c.bundle.how === 'in' ? `<b>${esc(c.bundle.name)}</b> is included in the price. Collect it at the salon.` : `<a href="${esc(c.bundle.url)}">${esc(c.bundle.name)}</a> goes with it. You don’t have to buy it to take the course.`}</p>` : ''}</div></div>`, 'hKit'),
      sec('who', `<div class="who-two${c.kind === 'online' && !c.teacher ? ' solo' : ''}"><div>${H('How you’re assessed', 'assess', 'hAss')}<p class="big" ${cms('assessed')}>${esc(c.assessed || (c.certificate ? 'You get a Botanica Academy certificate when you’ve finished every part. It shows you completed this course. It isn’t a state or accredited qualification.' : 'There’s no certificate with this one. You keep what you learned.'))}</p></div>${c.kind === 'online' && !c.teacher ? '' : '<div class="teach-c">'}${c.kind === 'online' && !c.teacher ? '' : c.teacher ? `${c.teacher.photo ? `<img src="${esc(c.teacher.photo)}" alt="${esc(c.teacher.name)}" loading="lazy">` : ''}<div><h2>Your teacher</h2><p class="big">${esc(c.teacher.name)}</p><p>${esc(c.teacher.bio || c.teacher.role)}</p><a class="ln" href="stylist.html?id=${esc(c.teacher.id)}">See ${esc(c.teacher.name.split(' ')[0])}’s page</a></div>` : `<div class="mirror"><img src="assets/media/staff/emma-sophie.jpg" alt="Emma Sophie, owner of Salon Botanica" loading="lazy" width="480" height="600"></div><div><h2 ${cms('h-teach')}>Who’s in the room</h2><p ${cms('teach')}>This is Emma Sophie’s salon. In 2026 she was a judge at the IHF Championships, so she looks closely. The academy will tell you who’s teaching on your date.</p><a class="ln" href="team.html">Meet the team</a></div>`}${c.kind === 'online' && !c.teacher ? '' : '</div>'}</div>`, 'hAss'),
      `<section class="cs join" id="join" aria-labelledby="hJoin"><div class="ac-wrap join-two"><div class="join-l"><h2 id="hJoin" ${cms('h-join')}>${c.kind === 'online' && buy ? 'Start when you like' : buy ? 'Dates and price' : 'Put your name down'}</h2><div id="dBox"></div>
        <div class="ticket"><span class="tk-t">${c.feeCard ? c.feeCard[0] : 'Fee'}</span><b ${cms('fee')}>${c.feeCard ? c.feeCard[1] : c.price.type === 'ask' ? 'Ask, and it comes with the date' : esc(c.price.label)}</b>${c.price.deposit ? `<span>${esc(BC().util.eur(c.price.deposit))} now, the rest in the salon</span>` : ''}<span ${cms('fee-note')}>${c.feeCard ? c.feeCard[2] : c.price.type === 'ask' ? 'You see it before you agree to anything.' : c.access ? esc(c.access) : ''}</span></div></div>
        <div class="join-r">${buy ? `<div class="paper"><h3>${cta}</h3><p>${c.price.type === 'free' ? 'Your name and email, and it’s yours.' : 'Pick a date if there is one, then your name and email. You see the total before you pay.'}</p><button type="button" class="btn btn-ink wide-b" data-join>${cta}</button></div>` : `<form class="form paper" id="enrolForm" novalidate><div class="field full"><label for="enSession">When suits you?</label><select id="enSession" name="session"></select></div>${field('enName', 'name', 'Full name', 'text', 'name')}${field('enPhone', 'phone', 'Phone', 'tel', 'tel')}${field('enEmail', 'email', 'Email', 'email', 'email', 'full')}
          <div class="field full"><label for="enLevel">Where are you now?</label><select id="enLevel" name="level"><option>Beginner</option><option>Student</option><option>Second-year student</option><option>Qualified stylist</option><option>Returning to hairdressing</option></select></div>
          <fieldset class="full asks"><legend>Ask while you’re here</legend>${(k === 'apprenticeship' ? JOB : ASKS).map(([v, t], i) => `<label class="chip"><input type="checkbox" name="ask" value="${esc(t)}" ><span>${esc(t)}</span></label>`).join('')}</fieldset>
          <div class="field full"><label for="enMsg">Anything else? <span class="hint">(optional)</span></label><textarea id="enMsg" name="message" rows="2"></textarea></div>
          <div class="full"><label class="check"><input type="checkbox" name="consent" required id="enConsent"> <span>The academy can contact me about this course.</span></label><span class="err" id="enConsent-err"></span></div>
          <div class="full"><button class="btn btn-ink wide-b" type="submit">Send my details</button><p class="soft">You’re not committed to anything by sending this.</p></div><div class="form-msg full" role="status" aria-live="polite" hidden></div></form>`}</div></div></section>`,
      sec('ac-qa', c.studio && !c.faq.length && (c.kind === 'online' || c.price.type !== 'ask') ? '' : `${H('Before you ask', 'qa', 'hQa')}<div class="qs">${(c.faq.length ? c.faq.map(f => [f.q, f.a]) : [['When does the next one start?', 'If a date is set it’s listed above with the seats left. If not, send your details and the academy will write to you when there’s one.'], k === 'apprenticeship' ? ['Do I pay, or do I get paid?', 'You’re an employee, so you’re paid. Ask the academy for the rate and for any costs, such as a kit or college fees.'] : ['What does it cost?', 'The fee isn’t published yet. It comes with your date, and you can say no.'], k === 'apprenticeship' ? ['How do I get a place?', 'An apprenticeship needs an employer, so the first question is whether the academy has a place open. Send your details and ask.'] : ['What if I pick the wrong course?', 'Say what you’ve done so far in the form. If another course would suit you better, the academy can tell you before you book.'], ['Who do I practise on?', 'Hair models. The academy looks for them every week.']]).map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`, 'hQa'),
      `<section class="cs rels" aria-labelledby="hRel"><div class="ac-wrap"><h2 id="hRel">Or one of these</h2><ul id="rel"></ul></div></section>`
    ].join('');
    const bar = $('#enrolBar'); bar.innerHTML = `<p><b>${esc(c.title)}</b><span>${esc(next() ? U.fmtDate(next().date) + ', ' + seatWord(next()) : feeLine)}</span></p>${goto.replace('btn-brass', 'btn-ink')}`;

    /* related */
    (async () => { const ids = FIVE.filter(x => x !== k), first = c.wait ? c.wait[1] : '', order = [first].concat(ids).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 3), rs = (await Promise.all(order.map(course))).filter(Boolean);
      $('#rel').innerHTML = rs.map(r => `<li class="rel"><a href="course.html?id=${encodeURIComponent(r.key || r.id)}"><div class="ph">${r.photo && r.photo.f ? pic(r.photo.f, r.photo.alt, '(max-width:767px) 60vw, 30vw', `style="object-position:${r.photo.pos}"`) : r.photo ? `<img src="${esc(r.photo.src)}" alt="${esc(r.photo.alt)}" loading="lazy">` : ''}</div><b>${esc(r.title)}</b><span>${esc((OUTLINE[r.key] || {}).hook || r.lead)}</span></a></li>`).join(''); repaint(); })();

    /* dates */
    const paintDates = () => { $('#dBox').innerHTML = c.kind === 'online' ? `<p class="big">Go at your own pace, and stop where you like.</p>` : dates.length ? `<ul class="cdates">${dates.map(s => `<li><b>${esc(U.fmtDate(s.date))}</b><span>${esc(s.title || '')} ${esc(s.start)} to ${esc(s.end)}</span><span class="seats" aria-label="${seatWord(s)}">${Array.from({ length: Math.min(+s.seats || 0, 14) }, (_, i) => `<i class="${i < s.seats - s.left ? 'x' : ''}"></i>`).join('')}<em>${seatWord(s)}</em></span></li>`).join('')}</ul>` : `<p class="big" ${cms('no-date')}>The next date isn’t set. Leave your details and you’ll hear when it is.</p>`;
      const p = $('#enSession'); if (p){ const want = qs.get('session'); p.innerHTML = dates.map(s => `<option value="${esc(s.id)}" ${s.left ? '' : 'disabled'} ${s.id === want && s.left ? 'selected' : ''}>${esc(U.fmtDate(s.date))}${s.title ? ', ' + esc(s.title) : ''}, ${seatWord(s).toLowerCase()}</option>`).join('') + `<option value="" ${want ? '' : 'selected'}>Whenever the next one is</option>`; } };
    paintDates();

    /* interactive outline */
    const syl = $('#syl'); if (syl) syl.addEventListener('click', e => { const b = e.target.closest('h3 button'); if (!b) return; const li = b.closest('li'), i = [...syl.children].indexOf(li), on = !li.classList.contains('open'); [...syl.children].forEach(x => { const o = x === li && on; x.classList.toggle('open', o); $('h3 button', x).setAttribute('aria-expanded', String(o)); $('.syl-body', x).inert = !o; }); if (on) $$('#sylPic img').forEach((m, n) => m.classList.toggle('on', n <= i)); }); if (syl) [...syl.children].forEach((x, i) => { $('.syl-body', x).inert = i > 0; });

    if (depth) depthLesson();
    /* free lesson from the studio: shown here when it is a video, otherwise opened in the player */
    async function preview(lid){ const M = BC(), g = M.get(c.id), l = g && M.lessonOf(g.live, lid), box = $('#preview'); if (!l || !box) return; if (l.type !== 'video' || !l.media){ location.href = c.learnUrl + '&l=' + encodeURIComponent(lid); return; }
      const src = await M.url(l.media), poster = await M.url(l.poster), vtt = l.captions && l.captions.vtt ? URL.createObjectURL(new Blob([l.captions.vtt], { type: 'text/vtt' })) : ''; box.innerHTML = `<video controls playsinline ${poster ? `poster="${esc(poster)}"` : ''} src="${esc(src)}">${vtt ? `<track kind="captions" src="${vtt}" srclang="en" label="English" default>` : ''}</video>`; box.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' }); $('video', box).play().catch(() => {}); }
    if (free) (async () => { const M = BC(), l = M.lessonOf(M.get(c.id).live, free.id), p = l && await M.url(l.poster || M.get(c.id).live.cover); if (p) $('#preview').innerHTML = `<button type="button" data-preview="${esc(free.id)}" aria-label="Open the free lesson: ${esc(free.title)}"><img src="${esc(p)}" alt="">${free.type === 'video' ? '<span class="play" aria-hidden="true"></span>' : ''}</button>`; })();
    document.addEventListener('click', async e => { const p = e.target.closest('[data-preview]'); if (p) return preview(p.dataset.preview); const j = e.target.closest('[data-join]'); if (!j) return; if (c.price.type === 'once' && !window.BotanicaPay) await new Promise(r => { const s = document.createElement('script'); s.src = 'assets/pay.js'; s.onload = s.onerror = r; document.head.appendChild(s); }); BC().enrol(c.id, { onDone: () => location.reload() }); });

    /* enrol */
    const f = $('#enrolForm'); if (f) f.addEventListener('submit', async e => { e.preventDefault(); if (!validate(f)) return; const v = new FormData(f), b = $('[type=submit]', f), asks = v.getAll('ask'), msg = [v.get('message').trim(), asks.length ? 'Asked: ' + asks.join(' ') : ''].filter(Boolean).join(' | '); b.disabled = true;
      try { const note = await enrol(c, { sessionId: v.get('session') || '', name: v.get('name').trim(), email: v.get('email').trim(), phone: v.get('phone').trim(), level: v.get('level'), message: msg }); say(f, true, note || `Thank you, ${v.get('name').trim().split(' ')[0]}. That’s in. The academy will email you about dates and the fee.`); if (!note){ f.reset(); dates = await load(); paintDates(); } } catch (x){ say(f, false, x.message); } b.disabled = false; });

    /* the bar: there after the hero, gone while the form is on screen */
    const join = $('#join'), tick = () => { const h = hero.getBoundingClientRect().bottom, j = join.getBoundingClientRect(), typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName); const on = h < 90 && !(j.top < innerHeight * .8 && j.bottom > 80) && !typing && !$('.mb-cookie, .mb-layer'); bar.classList.toggle('on', on); bar.inert = !on; };
    addEventListener('scroll', tick, { passive: true }); addEventListener('resize', tick); setInterval(tick, 800); tick(); repaint();
    if (location.hash === '#join' || qs.get('session')) join.scrollIntoView();

    if (c.studio){ BC().view(c.id); const r = await resume(c.studio); if (r && r.pending) $('#cGo').innerHTML = '<p class="big">The academy has your details. They’ll confirm by email.</p>'; else if (r){ const go = `<a class="btn btn-brass" href="${esc(r.url)}">${r.complete ? 'Open the course' : r.done ? 'Continue learning' : 'Start learning'}</a>`; $('#cGo').innerHTML = go + `<span class="prog" style="--p:${r.pct}%"><i></i>${r.done} of ${r.total} lessons done</span>`; bar.innerHTML = `<p><b>${esc(c.title)}</b><span>${r.done} of ${r.total} lessons done</span></p>${go.replace('btn-brass', 'btn-ink')}`; $$('[data-join]', main).forEach(b => { b.outerHTML = `<a class="btn btn-ink wide-b" href="${esc(r.url)}">Continue learning</a>`; }); } }
  })();

  /* A real first lesson: depth. The order was measured from the photos (average lightness of the hair), so the answer is checked, not guessed. */
  function depthLesson(){
    const ANSWER = [['hair-result-01', 'Deep ash brown'], ['hair-result-18', 'Bronze'], ['hair-result-05', 'Brown with soft light'], ['hair-result-34', 'Beige blonde'], ['hair-result-09', 'Light blonde']], deck = $('#deck'), out = $('#verdict'); let o = [3, 1, 4, 0, 2], picked = -1;
    const draw = (mark) => { deck.innerHTML = o.map((n, i) => `<li><button type="button" aria-pressed="${picked === i}" aria-label="Place ${i + 1}: ${ANSWER[n][1]}${picked === i ? ', picked up' : mark ? (n === i ? ', right place' : ', not here') : ''}" class="${mark ? (n === i ? 'ok' : 'no') : ''}" data-i="${i}">${pic(ANSWER[n][0], '', '(max-width:767px) 20vw, 11vw')}</button></li>`).join(''); };
    deck.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; out.textContent = '';
      if (picked < 0){ picked = i; draw(); } else { const a = picked; picked = -1; [o[a], o[i]] = [o[i], o[a]]; const run = () => draw(); if (a !== i && document.startViewTransition && !RM.matches){ const name = () => $$('button', deck).forEach((x, k) => { x.style.viewTransitionName = 'dk-' + o[k]; }); [o[a], o[i]] = [o[i], o[a]]; name(); [o[a], o[i]] = [o[i], o[a]]; const t = document.startViewTransition(() => { run(); name(); }); t.finished.finally(() => $$('button', deck).forEach(x => { x.style.viewTransitionName = ''; })); } else run(); }
      const n = $(`[data-i="${i}"]`, deck); if (n) n.focus({ preventScroll: true }); });
    $('#depthCheck').addEventListener('click', () => { picked = -1; const right = o.filter((n, i) => n === i).length; draw(true); out.textContent = right === 5 ? 'All five. You read depth and ignored the tone, which is the hard bit.' : right > 2 ? `${right} of 5 in the right place. Squint at the two you’re unsure of. The colour goes and the depth stays.` : `${right} of 5 so far. Warm shades fool people: they look lighter than they are. Squint and look again.`; });
    draw(); repaint();
  }
})();
