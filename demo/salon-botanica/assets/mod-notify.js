/* Salon Botanica: Notifications centre (notify.html, v6 demo).
   Builds today's suggested notifications from the diary (SBAPI) and the CRM (window.BotanicaCRM.tools()). The owner edits, approves and "sends":
   in this demo "send" only logs the message and opens a wa.me / sms: / mailto: link with the text filled in. Nothing is sent by the app.
   State: localStorage "botanica.notify.v1" (trigger settings, quiet hours, queue statuses, consent, sent log, broadcasts, demo clock).
   Live version: see README v6 and supabase/notify.sql. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api || !document.getElementById('ntShell')) return;
  const U = api.util, esc = U.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const KEY = 'botanica.notify.v1', VER = 1;
  const CH = [['whatsapp', 'WhatsApp'], ['sms', 'SMS'], ['email', 'Email'], ['push', 'Push']];
  const CHN = Object.fromEntries(CH);
  const VARS = [['first_name', 'client first name'], ['stylist', 'stylist'], ['time', 'appointment time'], ['service', 'service'], ['link', 'booking link'], ['date', 'date'], ['delay', 'minutes late'], ['amount', 'deposit or voucher amount'], ['code', 'voucher code'], ['expiry', 'expiry date']];
  const first = n => String(n || '').trim().split(/\s+/)[0] || 'there';
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const intl = ph => { let d = String(ph || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '353' + d.slice(1); return d; };
  const bookURL = () => { try { return new URL('book.html', location.href).href; } catch (e) { return 'book.html'; } };

  /* ---------------- triggers: defaults ---------------- */
  const OCC_LINE = {
    birthday: v => `happy birthday! Everyone at Botanica hopes you have a lovely day. If you fancy a blowdry or a gloss this month, ${v.stylist} would love to see you: ${v.link}`,
    wedding: v => `not long now until the big day! A hair trial a few weeks before keeps the morning calm. Reply and we'll find a time with ${v.stylist}.`,
    debs: v => `debs season is coming! Upstyles book up fast. Tell us your date and we'll hold a trial and a morning slot.`,
    graduation: v => `congratulations on graduating! If you'd like your hair done for the ceremony, ${v.stylist} has a few morning slots. Reply with your date.`,
    anniversary: v => `happy anniversary! If you're heading out to celebrate, a blowdry or curls takes about 30 minutes: ${v.link}`,
    custom: v => `we hear something special is coming up. If you'd like your hair done for it, reply and we'll find a time.`
  };
  const TRIGGERS = [
    { id: 'late_client', name: 'Client is late for today\'s appointment', kind: 'service', critical: true, ch: 'whatsapp', timing: 10, unit: 'minutes after the start time', hint: 'Client has not arrived',
      tpl: 'Hi {first_name}, it\'s Salon Botanica. Your {service} with {stylist} was due to start at {time}. Are you on your way? If you\'re running late, just let us know and we\'ll do our best to fit you in.',
      alts: ['Hi {first_name}, we\'re ready for you! Your {service} with {stylist} was booked for {time}. Is everything okay? Let us know when you\'ll be here.'] },
    { id: 'late_salon', name: 'Salon is running late (tell the next clients)', kind: 'service', critical: true, ch: 'sms', timing: 0, unit: '', hint: 'You set the delay for a stylist; the next clients get a message',
      tpl: 'Hi {first_name}, {stylist} is running about {delay} minutes behind today, so your {service} will start around {time}. Sorry for the wait, and thank you for bearing with us.',
      alts: ['Hi {first_name}, a quick heads-up: {stylist} is about {delay} minutes behind, so we\'ll take you at around {time} for your {service}. Thank you for your patience.'] },
    { id: 'stylist_change', name: 'Stylist changed by the salon', kind: 'service', ch: 'whatsapp', timing: 0, unit: '', hint: 'Drafted when the owner moves a booking to another stylist (never sent by itself)',
      tpl: 'Hi {first_name}, it\'s Salon Botanica. A small change to your {service} on {date} at {time}: {stylist} will look after you this time. If you\'d rather keep your usual stylist or move the time, just reply and we\'ll sort it.',
      alts: ['Hi {first_name}, quick note from Salon Botanica: your {service} on {date} at {time} will now be with {stylist}. Happy with that? If not, reply and we\'ll find another option.'] },
    { id: 'noshow', name: 'No-show follow-up', kind: 'service', ch: 'whatsapp', timing: 60, unit: 'minutes after the missed start', hint: 'Booked client did not come',
      tpl: 'Hi {first_name}, we missed you at {time} for your {service}. We hope everything is okay. If you\'d like to rebook, you can pick a time here: {link}',
      alts: ['Hi {first_name}, we had your {service} booked for {time} and didn\'t see you. No worries if something came up. You can rebook any time here: {link}'] },
    { id: 'overdue', name: 'Overdue for their usual visit', kind: 'marketing', ch: 'whatsapp', timing: 7, unit: 'days past the expected visit', hint: 'From the CRM: average gap between visits',
      tpl: 'Hi {first_name}, it\'s been a little while since your last {last_service} with {stylist}. Shall we find you a time? You can book here: {link}',
      alts: ['Hi {first_name}, we\'ve been thinking of you! It\'s about time for your next {last_service}. {stylist} has some free spots: {link}'] },
    { id: 'r24', name: 'Appointment reminder, 24 hours', kind: 'service', ch: 'sms', timing: 24, unit: 'hours before', hint: 'Booked appointments',
      tpl: 'Hi {first_name}, a reminder of your {service} with {stylist} tomorrow at {time}. Need to change it? Call 01 559 0783 (24 hours notice please).',
      alts: ['Hi {first_name}, see you tomorrow at {time} for your {service} with {stylist}! If anything changes, please call 01 559 0783.'] },
    { id: 'r2', name: 'Appointment reminder, 2 hours', kind: 'service', critical: true, ch: 'sms', timing: 2, unit: 'hours before', hint: 'Booked appointments',
      tpl: 'Hi {first_name}, see you at {time} today for your {service} with {stylist}. We\'re at Saint Fintan\'s, Unit 6, North Street, Swords.',
      alts: ['Hi {first_name}, your {service} with {stylist} is at {time} today. Saint Fintan\'s, Unit 6, North Street, Swords. See you soon!'] },
    { id: 'deposit', name: 'Deposit due', kind: 'service', ch: 'email', timing: 7, unit: 'days before', hint: 'Needs the deposit switched on in dashboard settings, or an event with a deposit',
      tpl: 'Hi {first_name}, a deposit is needed to hold your {service} on {date}. You can pay it here: {link}',
      alts: ['Hi {first_name}, to keep your {service} slot on {date} we need a deposit first. Pay here when you\'re ready: {link}'] },
    { id: 'patch', name: 'Patch test due', kind: 'service', ch: 'whatsapp', timing: 5, unit: 'days before the colour', hint: 'Colour booked and the hair passport says a patch test is due',
      tpl: 'Hi {first_name}, before your {service} on {date} we need a patch test at least 48 hours ahead. Could you pop in for 10 minutes this week? Reply or call 01 559 0783.',
      alts: ['Hi {first_name}, a quick one: your {service} on {date} needs a patch test 48 hours before. It only takes a few minutes. When suits you?'] },
    { id: 'voucher', name: 'Voucher expiring', kind: 'marketing', ch: 'email', timing: 30, unit: 'days before expiry', hint: 'Active gift vouchers; expiry = created date + validity months',
      tpl: 'Hi {first_name}, your Salon Botanica gift voucher ({code}, {amount}) is valid until {expiry}. Book your treat here: {link}',
      alts: ['Hi {first_name}, a reminder that your voucher {code} for {amount} runs until {expiry}. Pick a time here: {link}'] },
    { id: 'occasion', name: 'Birthday and special occasions', kind: 'marketing', ch: 'whatsapp', timing: 7, unit: 'days before', hint: 'From the CRM (birthdays only with consent)',
      tpl: 'Hi {first_name}, {occasion_line}', alts: ['Hi {first_name}, thinking of you for your special day. {occasion_line}'] },
    { id: 'waitlist', name: 'Waitlist: a slot opened', kind: 'service', ch: 'whatsapp', timing: 0, unit: '', hint: 'A cancellation matched someone on the smart waitlist',
      tpl: 'Hi {first_name}, good news from Salon Botanica: a slot just opened with {stylist} on {date} at {time}. You\'re first on our waitlist. Reply to grab it.',
      alts: ['Hi {first_name}, a time has come up with {stylist} on {date} at {time} and you\'re top of our waitlist. Want it? Just reply.'] },
    { id: 'review', name: 'Review request', kind: 'marketing', ch: 'whatsapp', timing: 3, unit: 'hours after the visit', hint: 'Same Google link for everyone, no review gating',
      tpl: 'Hi {first_name}, thanks for visiting {stylist} today. If you enjoyed it, a short Google review helps a small salon a lot: {link}. No pressure at all.',
      alts: ['Hi {first_name}, lovely to see you today! If you have a minute, we\'d really appreciate an honest review: {link}. Thank you!'] },
    // v8 (assets/member.js): a signed-up member with marketing consent left the booking details, deposit or voucher payment
    { id: 'abandoned', name: 'Abandoned booking / checkout', kind: 'marketing', ch: 'whatsapp', timing: 30, unit: 'minutes after they left', hint: 'Members with consent only (members.html, Abandoned checkout). WhatsApp for mobile members, email for email members',
      tpl: 'Hi {first_name}, it\'s Salon Botanica. You were nearly booked in for {service}. Nothing is held yet, but you can pick up where you left off here: {link}{offer_line}',
      alts: ['Hi {first_name}, we saved your choices for {service}. When you\'re ready, you can finish booking here: {link}{offer_line} Any questions, just reply.'] }
  ];
  const TRIG = Object.fromEntries(TRIGGERS.map(t => [t.id, t]));
  const SHOP = { shop_download: 'Shop: download links', shop_update: 'Shop: new version', shop_review_ask: 'Review request', course: 'Academy' };
  const SEGMENTS = [['all', 'Everyone'], ['VIP', 'VIP'], ['Regular', 'Regular'], ['New', 'New'], ['At risk', 'At risk'], ['Lost', 'Lost'], ['overdue', 'Overdue for a visit'], ['colour', 'Colour and balayage clients'], ['club', 'Gloss Club members'], ['debs27', 'Debs 2027'], ['wedding27', 'Weddings 2027']];

  /* ---------------- state ---------------- */
  function defaults(){
    const trg = {}; TRIGGERS.forEach(t => trg[t.id] = { on: true, ch: t.ch, timing: t.timing, tpl: t.tpl, subject: 'Salon Botanica' });
    trg.deposit.on = true;
    return { version: VER, triggers: trg, quiet: { on: true, from: '21:00', to: '08:00' }, items: {}, sent: [], consent: {}, delays: {}, broadcasts: [], clock: { on: false, date: '', time: '10:40' }, voucherMonths: 12, lateNext: 4 };
  }
  function read(){ try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.version === VER ? v : null; } catch (e) { return null; } }
  const FRESH = !read(); let S = read() || defaults();
  { const d = defaults(); Object.keys(d.triggers).forEach(k => { S.triggers[k] = Object.assign({}, d.triggers[k], S.triggers[k] || {}); }); S = Object.assign(d, S); }
  // v20: this page is the one home of the two appointment reminders. When one changes here, the booking page (settings.reminders) is told.
  const remSig = () => JSON.stringify([S.triggers.r24, S.triggers.r2]); let remWas = remSig(), remT = 0;
  const syncRem = () => { const one = t => ({ on: !!t.on, channel: t.ch, text: String(t.tpl || '').replace(/\{first_name\}/g, '{first}') }); return api.saveSettings({ reminders: { r24: one(S.triggers.r24), r2: one(S.triggers.r2) } }); };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('notify storage full', e); }
    if (remSig() !== remWas){ remWas = remSig(); clearTimeout(remT); remT = setTimeout(() => syncRem().catch(e => console.warn('reminders', e)), 250); } };

  /* ---------------- data + clock ---------------- */
  let D = null, T = null, NOW = null;
  const clientBy = id => D.clients.find(c => c.id === id);
  const staffBy = id => D.staff.find(s => s.id === id);
  const svcBy = id => D.services.find(s => s.id === id);
  function setNow(){
    if (S.clock.on && S.clock.date) NOW = { date: S.clock.date, min: U.toMin(S.clock.time || '10:40'), demo: true };
    else { const d = new Date(); NOW = { date: U.today(), min: d.getHours() * 60 + d.getMinutes(), demo: false }; }
  }
  const dayNum = d => Math.round((U.parseISO(d) - U.parseISO(NOW.date)) / 864e5);
  const absMin = (d, m) => dayNum(d) * 1440 + m;
  const delta = b => absMin(b.date, U.toMin(b.start)) - NOW.min; // minutes until start (negative = started)
  const nowStamp = () => NOW.demo ? NOW.date + 'T' + U.toTime(NOW.min) : new Date().toISOString().slice(0, 16);
  function inQuiet(){
    if (!S.quiet.on) return false;
    const a = U.toMin(S.quiet.from), b = U.toMin(S.quiet.to), n = NOW.min;
    return a > b ? (n >= a || n < b) : (n >= a && n < b);
  }
  const marketingOK = c => { const k = S.consent[c.id]; return k && k.marketing != null ? !!k.marketing : !!c.marketing; };
  const optedOut = (c, ch) => !!(S.consent[c.id] && S.consent[c.id].optOut && S.consent[c.id].optOut[ch]);
  const hasContact = (c, ch) => ch === 'email' ? !!c.email : ch === 'push' ? true : !!intl(c.phone);

  /* ---------------- templates ---------------- */
  const fill = (tpl, v) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
  const fmtD = d => U.fmtDate(d, { weekday: 'short', month: 'short' });
  function bookVars(b, c, extra){
    const sv = svcBy(b.serviceId) || {}, st = staffBy(b.staffId) || {};
    return Object.assign({ first_name: first(c.name), stylist: st.name || 'your stylist', time: b.start, service: sv.name || 'appointment', link: bookURL(), date: fmtD(b.date), last_service: sv.name || 'visit' }, extra || {});
  }
  const reviewLink = () => (T && T.state && T.state.review && T.state.review.link) || '[add your Google review link in the CRM, Reviews]';

  /* ---------------- build today's suggestions ---------------- */
  function build(){
    const out = [], cfg = id => S.triggers[id];
    const add = (trigger, key, c, vars, o) => out.push(Object.assign({ trigger, key, cid: c ? c.id : '', vars, kind: (TRIG[trigger] || {}).kind || 'marketing', critical: !!(TRIG[trigger] || {}).critical, tag: '', cls: '', when: '' }, o));
    const live = D.bookings.filter(b => b.status !== 'cancelled' && clientBy(b.clientId));
    // 1 client late
    if (cfg('late_client').on) live.filter(b => b.date === NOW.date && b.status === 'booked').forEach(b => {
      const late = NOW.min - U.toMin(b.start); if (late < +cfg('late_client').timing || late > 150) return;
      const c = clientBy(b.clientId); add('late_client', 'late_client:' + b.id, c, bookVars(b, c), { tag: 'Client late: ' + late + ' min', cls: 'late', tagCls: 'warn', when: (svcBy(b.serviceId) || {}).name + ' with ' + (staffBy(b.staffId) || {}).name + ' · was ' + b.start, sort: 0 });
    });
    // 2 salon late
    if (cfg('late_salon').on) Object.keys(S.delays).forEach(k => {
      const d = S.delays[k]; if (d.date !== NOW.date) return;
      live.filter(b => b.date === NOW.date && b.staffId === d.staffId && b.status === 'booked' && U.toMin(b.start) >= NOW.min - 5).sort((a, b) => a.start < b.start ? -1 : 1).slice(0, S.lateNext).forEach(b => {
        const c = clientBy(b.clientId), nt = U.toTime(U.toMin(b.start) + d.min);
        add('late_salon', 'late_salon:' + b.id + ':' + d.min, c, bookVars(b, c, { delay: d.min, time: nt }), { tag: (staffBy(d.staffId) || {}).name + ' +' + d.min + ' min', cls: 'late', tagCls: 'warn', when: 'Was ' + b.start + ', now about ' + nt, sort: 1 });
      });
    });
    // 3 no-show follow-up
    if (cfg('noshow').on) live.filter(b => b.status === 'no-show' && (b.date === NOW.date || b.date === U.addDays(NOW.date, -1))).forEach(b => {
      const c = clientBy(b.clientId); add('noshow', 'noshow:' + b.id, c, bookVars(b, c), { tag: 'No-show', tagCls: 'bad', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date) + ' ' + b.start, sort: 3 });
    });
    // 4 overdue (CRM)
    if (cfg('overdue').on && T){
      // like the CRM, ignore the random sample diary bookings when deciding whether someone has already rebooked
      const booked = new Set(live.filter(b => !b.sample && b.status === 'booked' && b.date >= NOW.date).map(b => b.clientId));
      D.clients.map(c => T.metrics(c)).filter(m => m.nextExpected && m.last && !booked.has(m.client.id) && dayNum(m.nextExpected) * -1 >= +cfg('overdue').timing && m.sinceLast <= 400)
        .sort((a, b) => (a.segment === 'Lost') - (b.segment === 'Lost') || b.overdueDays - a.overdueDays).slice(0, 14).forEach(m => {
          const c = m.client, od = -dayNum(m.nextExpected);
          const lv = m.lastV && svcBy(m.lastV.serviceId);
          add('overdue', 'overdue:' + c.id + ':' + m.last, c, { first_name: first(c.name), stylist: m.favStylist || 'the team', last_service: lv ? lv.name.toLowerCase() : 'visit', link: bookURL(), service: lv ? lv.name : 'visit' },
            { tag: 'Overdue ' + od + ' days', tagCls: m.segment === 'Lost' ? 'bad' : 'ok', cls: 'over', when: 'Usual visit every ' + (m.avgDays || '?') + ' days · last ' + U.fmtDate(m.last, { month: 'short', day: 'numeric' }) + ' · ' + m.segment, sort: 4 });
        });
    }
    // 5/6 reminders
    live.filter(b => b.status === 'booked' && delta(b) > 0).forEach(b => {
      const dl = delta(b), c = clientBy(b.clientId), h2 = +cfg('r2').timing * 60, h24 = +cfg('r24').timing * 60;
      if (cfg('r2').on && dl <= h2) add('r2', 'r2:' + b.id, c, bookVars(b, c), { tag: 'Reminder ' + cfg('r2').timing + 'h', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date) + ' ' + b.start, sort: 5 });
      else if (cfg('r24').on && dl <= h24 && dl > h2) add('r24', 'r24:' + b.id, c, bookVars(b, c), { tag: 'Reminder ' + cfg('r24').timing + 'h', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date) + ' ' + b.start, sort: 5 });
    });
    // 7 deposit
    if (cfg('deposit').on){
      const dep = D.settings && D.settings.deposit;
      if (dep && dep.on) live.filter(b => b.status === 'booked' && !b.depositPaid && b.price && dayNum(b.date) >= 0 && dayNum(b.date) <= +cfg('deposit').timing).slice(0, 12).forEach(b => {
        const c = clientBy(b.clientId); add('deposit', 'deposit:' + b.id, c, bookVars(b, c, { amount: U.money(b.price * dep.percent / 100) }), { tag: 'Deposit due', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date), sort: 6 });
      });
      ((T && T.state.events) || []).filter(e => e.deposit && !e.depositPaid && clientBy(e.clientId) && dayNum(e.date) >= 0 && dayNum(e.date) <= 120).forEach(e => {
        const c = clientBy(e.clientId); add('deposit', 'deposit:ev:' + e.id, c, { first_name: first(c.name), service: e.title, date: fmtD(e.date), link: bookURL(), stylist: 'the team', time: e.startTime || '' }, { tag: 'Deposit due', when: e.title + ' · ' + fmtD(e.date) + ' (events)', sort: 6 });
      });
    }
    // 8 patch test
    if (cfg('patch').on && T){
      const seen = new Set();
      live.filter(b => b.status === 'booked' && dayNum(b.date) >= 2 && dayNum(b.date) <= +cfg('patch').timing && ['colour', 'balayage'].includes((svcBy(b.serviceId) || {}).cat)).forEach(b => {
        if (seen.has(b.clientId)) return; const c = clientBy(b.clientId), m = T.metrics(c); if (!m.patchDue) return; seen.add(b.clientId);
        add('patch', 'patch:' + b.id, c, bookVars(b, c), { tag: 'Patch test due', tagCls: 'warn', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date), sort: 6 });
      });
    }
    // 9 voucher expiring
    if (cfg('voucher').on) (D.vouchers || []).filter(v => v.status === 'active').forEach(v => {
      const ex = v.expires || U.iso(new Date(U.parseISO(v.created).setMonth(U.parseISO(v.created).getMonth() + (+S.voucherMonths || 12))));
      if (dayNum(ex) < 0 || dayNum(ex) > +cfg('voucher').timing) return;
      const c = clientBy(v.clientId || v.buyerId || ''); add('voucher', 'voucher:' + v.id, c, { first_name: c ? first(c.name) : 'there', code: v.code, amount: U.money(v.amount), expiry: fmtD(ex), link: bookURL(), stylist: 'the team' }, { tag: 'Voucher expiring', when: v.code + ' · ' + U.money(v.amount) + ' · expires ' + fmtD(ex), sort: 7 });
    });
    // 10 occasions (CRM)
    if (cfg('occasion').on && T) T.occasions(+cfg('occasion').timing).forEach(o => {
      const c = clientBy(o.clientId); if (!c) return; const m = T.metrics(c);
      const v = { first_name: first(c.name), stylist: m.favStylist || 'the team', link: bookURL(), service: '' };
      v.occasion_line = (OCC_LINE[o.type] || OCC_LINE.custom)(v);
      add('occasion', 'occasion:' + o.key, c, v, { tag: o.label + ' in ' + o.away + ' days', tagCls: 'ok', when: o.label + ' · ' + U.fmtDate(o.date, { weekday: 'short', month: 'short', day: 'numeric' }) + (o.note ? ' · ' + o.note : ''), sort: 8, occ: o.type });
    });
    // 11 waitlist offers (CRM outbox drafts)
    if (cfg('waitlist').on && T) (T.state.outbox || []).filter(n => n.kind === 'waitlist' && n.status === 'draft' && clientBy(n.clientId)).slice(0, 6).forEach(n => {
      const c = clientBy(n.clientId); add('waitlist', 'waitlist:' + n.id, c, { first_name: first(c.name), stylist: '', date: '', time: '' }, { tag: 'Slot offer', tagCls: 'ok', when: 'Smart waitlist', sort: 2, fixed: n.text });
    });
    // v10: stylist changes drafted from the desk ("Change stylist"; localStorage "botanica.notify.drafts"); always waits for approval
    if (cfg('stylist_change').on){ let dr = []; try { dr = JSON.parse(localStorage.getItem('botanica.notify.drafts')) || []; } catch (e) {}
      dr.filter(n => n.kind === 'stylist_change').slice(0, 20).forEach(n => { const b = D.bookings.find(x => x.id === n.bookingId), c = b && clientBy(b.clientId); if (!b || !c || b.status === 'cancelled') return;
        add('stylist_change', 'stylist_change:' + n.id, c, bookVars(b, c), { tag: 'Stylist changed', tagCls: 'ok', when: (n.fromName ? n.fromName + ' → ' : '') + ((staffBy(b.staffId) || {}).name || '') + ' · ' + fmtD(b.date) + ' ' + b.start, sort: 2 }); }); }
    // v20: shop emails drafted by assets/shop-digital.js (download links after an order, new versions of a file). Service messages; always wait for approval.
    { let dr = []; try { dr = JSON.parse(localStorage.getItem('botanica.notify.drafts')) || []; } catch (e) {}
      dr.filter(n => SHOP[n.kind] && n.text).slice(0, 60).forEach(n => { const c = clientBy(n.clientId);
        out.push({ trigger: n.kind, key: n.kind + ':' + n.id, cid: c ? c.id : '', who: { id: c ? c.id : '', name: n.name || (c && c.name) || (n.kind === 'course' ? 'Student' : 'Shop customer'), email: n.email || (c && c.email) || '', phone: n.phone || (c && c.phone) || '' }, vars: {}, kind: 'service', critical: false, cls: '', tag: n.kind === 'course' && n.about ? 'Academy: ' + n.about : SHOP[n.kind], tagCls: 'ok', when: (n.orderNo ? 'Order ' + n.orderNo + ' · ' : '') + (n.email || ''), sort: 2, fixed: n.text, subject: n.subject }); }); }
    // 12 review request
    if (cfg('review').on) live.filter(b => b.status === 'done' && (b.date === NOW.date || b.date === U.addDays(NOW.date, -1)) && !(T && T.state.reviewed && T.state.reviewed[b.clientId])).forEach(b => {
      const end = absMin(b.date, U.toMin(b.start) + (b.duration || 60)); if (NOW.min - end < +cfg('review').timing * 60) return;
      const c = clientBy(b.clientId); add('review', 'review:' + b.id, c, bookVars(b, c, { link: reviewLink() }), { tag: 'Review request', when: (svcBy(b.serviceId) || {}).name + ' · ' + fmtD(b.date), sort: 9 });
    });
    // manual broadcasts
    S.broadcasts.forEach(bc => bc.cids.forEach(cid => {
      const c = clientBy(cid); if (!c) return; const m = T ? T.metrics(c) : null;
      add('broadcast', 'bc:' + bc.id + ':' + cid, c, { first_name: first(c.name), stylist: (m && m.favStylist) || 'the team', link: bookURL(), service: (m && m.favService) || '', last_service: (m && m.favService) || '' },
        { tag: 'Broadcast: ' + bc.name, when: 'Sent to a segment by you', sort: 10, fixed: null, bcText: bc.text, bcChannel: bc.channel, kind: 'marketing' });
    }));
    out.forEach(it => {
      if (it.trigger === 'broadcast'){ it.tpl = it.bcText; it.defCh = it.bcChannel; }
      else if (SHOP[it.trigger]){ it.tpl = it.fixed; it.defCh = 'email'; }
      else { it.tpl = S.triggers[it.trigger].tpl; it.defCh = S.triggers[it.trigger].ch; }
    });
    // v8 (additive): abandoned booking / checkout from assets/member.js (localStorage "botanica.member.checkouts"); same consent, quiet-hours, opt-out and approval rules as every trigger
    if (cfg('abandoned').on){
      let co = []; try { co = JSON.parse(localStorage.getItem('botanica.member.checkouts')) || []; } catch (e) {}
      co.filter(r => r.status === 'abandoned' && !r.recovered && r.notify && r.abandonedAt && Date.now() - Date.parse(r.abandonedAt) >= +cfg('abandoned').timing * 60000 && Date.now() - Date.parse(r.abandonedAt) < 7 * 864e5).forEach(r => {
        const c = clientBy(r.notify.cid), n = r.notify; if (!c) return;
        out.push({ trigger: 'abandoned', key: 'abandoned:' + r.id, cid: c.id, kind: 'marketing', critical: false, cls: 'aband', tag: 'Left ' + n.what, tagCls: 'warn', when: n.service + (n.stylist ? ' with ' + n.stylist : '') + ' · left ' + r.abandonedAt.slice(0, 16).replace('T', ' '), sort: 7,
          vars: { first_name: first(c.name), service: n.service, stylist: n.stylist || 'the team', link: n.link, code: n.code || '', offer_line: n.code ? ' Your code ' + n.code + ' (' + n.offer + ') still works.' : '' }, tpl: S.triggers.abandoned.tpl, defCh: n.ch || S.triggers.abandoned.ch });
      });
    }
    // v8 (additive): members rate the visit in their account first; that page always shows the Google button (no review gating)
    try { const mm = JSON.parse(localStorage.getItem('botanica.member.members')) || [], mc = JSON.parse(localStorage.getItem('botanica.member.cfg')) || {};
      if (!mc.reviews || mc.reviews.on !== false) out.filter(it => it.trigger === 'review').forEach(it => { if (mm.some(m => m.clientId === it.cid)) it.vars = Object.assign({}, it.vars, { link: new URL('account.html#review=' + it.key.split(':')[1], location.href).href }); });
    } catch (e) {}
    return out.sort((a, b) => a.sort - b.sort);
  }
  const OVR = k => S.items[k] || (S.items[k] = {});
  function resolve(it){
    const o = S.items[it.key] || {}, c = it.who || clientBy(it.cid || o.rcpt);
    let ch = o.channel || it.defCh, switched = '';
    if (c && !o.channel){ // pick a usable channel when the default is unusable
      const ok = x => hasContact(c, x) && !optedOut(c, x);
      if (!ok(ch)){ const alt = ['whatsapp', 'sms', 'email'].find(ok); if (alt){ switched = CHN[ch] + ' not usable, using ' + CHN[alt]; ch = alt; } }
    }
    const text = o.text != null ? o.text : it.fixed != null ? it.fixed : fill(o.alt != null ? (TRIG[it.trigger] ? [it.tpl].concat(TRIG[it.trigger].alts)[o.alt % (1 + TRIG[it.trigger].alts.length)] : it.tpl) : it.tpl, Object.assign({}, it.vars, c ? { first_name: first(c.name) } : {}));
    const holds = [];
    if (!c) holds.push({ k: 'rcpt', t: 'Choose who this is for.' });
    else {
      if (!hasContact(c, ch)) holds.push({ k: 'contact', t: 'No ' + (ch === 'email' ? 'email address' : 'mobile number') + ' on file.' });
      if (!o.override){
        if (optedOut(c, ch)) holds.push({ k: 'optout', t: c.name + ' opted out of ' + CHN[ch] + ' messages.' });
        if (it.kind === 'marketing' && !marketingOK(c)) holds.push({ k: 'consent', t: 'No marketing consent on file (GDPR). Service messages are fine.' });
        if (!it.critical && inQuiet()) holds.push({ k: 'quiet', t: 'Quiet hours: ready at ' + S.quiet.to + '.' });
      }
    }
    return { c, ch, text, holds, status: o.status || 'suggested', switched, o };
  }
  function linkFor(ch, c, text, subject){
    const enc = encodeURIComponent;
    if (ch === 'whatsapp') return 'https://wa.me/' + intl(c.phone) + '?text=' + enc(text);
    if (ch === 'sms') return 'sms:+' + intl(c.phone) + '?body=' + enc(text);
    if (ch === 'email') return 'mailto:' + enc(c.email || '') + '?subject=' + enc(subject || 'Salon Botanica') + '&body=' + enc(text);
    return '';
  }
  function openLink(url){
    if (!url) return; const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  }
  function doSend(it){
    const r = resolve(it); if (!r.c) return false;
    const o = OVR(it.key);
    const entry = { id: uid('s'), at: nowStamp(), cid: r.c.id, name: r.c.name, channel: r.ch, trigger: it.trigger, label: it.tag || TRIG[it.trigger] && TRIG[it.trigger].name || 'Message', text: r.text, status: 'sent' };
    S.sent.unshift(entry); S.sent = S.sent.slice(0, 300);
    o.status = 'sent'; o.sentId = entry.id; save();
    if (r.ch === 'push') toast('Logged as a push notification (demo: nothing is pushed).');
    else { openLink(linkFor(r.ch, r.c, r.text, it.subject || (S.triggers[it.trigger] || {}).subject)); toast('Logged as sent. Press send in the app that opened.'); }
    return true;
  }

  /* ---------------- AI rewrite (live AI when switched on, otherwise another wording of the template) ---------------- */
  async function aiText(task, input, cid){
    const AI = window.BotanicaAI; if (!AI || AI.settings().mode !== 'live') return null;
    try { const c = AI.canUse(task, cid); if (!c.ok){ toast(c.reason); return null; } const r = await AI.run(task, input, { clientId: cid }); return r.text || null; } catch (e) { toast('AI: ' + e.message); return null; }
  }
  async function rewriteItem(it){
    const r = resolve(it), o = OVR(it.key);
    const task = it.trigger === 'occasion' ? 'occasion_message' : 'reply';
    const input = task === 'reply' ? { name: r.c ? r.c.name : '', message: 'Rewrite this salon notification in a warm Irish salon voice. Keep every time, name and link unchanged: ' + r.text }
      : { name: r.c ? r.c.name : '', occasion: it.occ || 'birthday', stylist: it.vars.stylist, offer: '' };
    const t = await aiText(task, input, r.c && r.c.id);
    if (t){ o.text = t; toast('Rewritten with AI. Check it before you send.'); }
    else if (TRIG[it.trigger] && !it.fixed){ o.text = null; o.alt = ((o.alt || 0) + 1); toast('AI is in demo mode: showing another wording of the template.'); }
    else toast('AI is in demo mode: the template text is kept.');
    save();
  }

  /* ---------------- ui ---------------- */
  const ui = { tab: 'queue', filter: 'all', editing: null, sel: new Set(), q: '', showDismissed: false, expanded: new Set() };
  const TABS = [['queue', 'Queue'], ['triggers', 'Triggers and templates'], ['broadcast', 'Broadcast'], ['log', 'Sent log'], ['consent', 'Consent']];
  let ITEMS = [];

  function counts(){
    const rs = ITEMS.map(it => ({ it, r: resolve(it) }));
    const live = rs.filter(x => x.r.status === 'suggested' || x.r.status === 'approved');
    const wk = S.sent.filter(s => s.at.slice(0, 10) >= U.addDays(NOW.date, -7)).length;
    return { rs, live, late: live.filter(x => x.it.trigger === 'late_client' || x.it.trigger === 'late_salon').length, over: live.filter(x => x.it.trigger === 'overdue').length, ready: live.filter(x => x.r.status === 'suggested' && !x.r.holds.length), approved: live.filter(x => x.r.status === 'approved'), held: live.filter(x => x.r.holds.length), wk };
  }
  function renderTop(){
    const c = counts();
    $('#ntWhen').textContent = U.fmtDate(NOW.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + U.toTime(NOW.min) + (NOW.demo ? ' (demo clock)' : '') + ' · quiet hours ' + (S.quiet.on ? S.quiet.from + ' to ' + S.quiet.to : 'off');
    $('#ntKpis').innerHTML = [[c.live.length, 'suggested today'], [c.late, 'running-late alerts'], [c.over, 'overdue for a visit'], [c.wk, 'sent in the last 7 days']].map(([n, l]) => `<div class="nt-card"><b>${n}</b>${l}</div>`).join('');
    $('#ntTools').innerHTML = `<button type="button" class="nt-btn" data-act="goto-bc">Broadcast to a segment</button><button type="button" class="nt-btn b" data-act="approve-ready" ${c.ready.length ? '' : 'disabled'}>Approve all ready (${c.ready.length})</button>`;
    $('#ntTabs').innerHTML = TABS.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" aria-selected="${ui.tab === k}" data-tab="${k}">${l}${k === 'queue' ? ' (' + c.live.length + ')' : ''}</button>`).join('');
  }
  function render(){
    renderTop();
    const v = $('#ntView');
    v.innerHTML = ({ queue: viewQueue, triggers: viewTriggers, broadcast: viewBroadcast, log: viewLog, consent: viewConsent })[ui.tab]();
    if (ui.tab === 'triggers') $$('[data-tpl]', v).forEach(t => preview(t));
  }

  /* --- queue --- */
  function itemHTML(x){
    const { it, r } = x, c = r.c, st = r.status, held = r.holds.length && st !== 'sent';
    const chSel = `<select data-act="ch" data-key="${esc(it.key)}" aria-label="Channel">${CH.map(([k, l]) => `<option value="${k}" ${k === r.ch ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const rc = !it.cid && !it.who ? `<select data-act="rcpt" data-key="${esc(it.key)}" aria-label="Recipient"><option value="">Choose a client…</option>${D.clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map(k => `<option value="${k.id}" ${r.o.rcpt === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>` : '';
    const editing = ui.editing === it.key;
    const canSel = st === 'suggested' && !r.holds.length;
    const prim = !c ? '' : st === 'sent' ? `<span class="nt-tag ok">Sent</span>` : st === 'dismissed' ? `<button type="button" class="nt-btn s" data-act="restore" data-key="${esc(it.key)}">Restore</button>`
      : r.holds.some(h => h.k === 'rcpt' || h.k === 'contact') ? '' : held ? `<button type="button" class="nt-btn s" data-act="override" data-key="${esc(it.key)}">Send anyway</button>`
      : st === 'approved' ? `<button type="button" class="nt-btn s" data-act="unapprove" data-key="${esc(it.key)}">Unapprove</button><button type="button" class="nt-btn s p" data-act="send" data-key="${esc(it.key)}">Send (open ${esc(CHN[r.ch])})</button>`
      : `<button type="button" class="nt-btn s" data-act="approve" data-key="${esc(it.key)}">Approve</button><button type="button" class="nt-btn s p" data-act="approve-send" data-key="${esc(it.key)}">Approve and open ${esc(CHN[r.ch])}</button>`;
    return `<article class="nt-item ${it.cls || ''} ${held ? 'held' : ''} ${st === 'sent' || st === 'dismissed' ? 'done' : ''}" data-key="${esc(it.key)}">
      <div>${canSel ? `<input type="checkbox" data-sel="${esc(it.key)}" ${ui.sel.has(it.key) ? 'checked' : ''} aria-label="Select ${esc(c ? c.name : 'item')}">` : ''}<div class="nt-av" aria-hidden="true">${esc(initials(c ? c.name : '?'))}</div></div>
      <div style="min-width:0"><h3>${esc(c ? c.name : 'No recipient yet')} ${it.tag ? `<span class="nt-tag ${it.tagCls || ''}">${esc(it.tag)}</span>` : ''}${st === 'approved' ? '<span class="nt-tag ok">Approved</span>' : ''}<span class="nt-note">${esc(it.when)}</span></h3>${c && c.id && window.BotanicaLabels ? `<div style="margin:0 0 6px">${window.BotanicaLabels.chips(c.id, { max: 3 })}</div>` : ''}
        ${editing ? `<textarea rows="4" data-edit="${esc(it.key)}" aria-label="Message text">${esc(r.text)}</textarea><div class="nt-row"><button type="button" class="nt-btn s p" data-act="edit-save" data-key="${esc(it.key)}">Save text</button><button type="button" class="nt-btn s" data-act="edit-cancel">Cancel</button></div>` : `<div class="nt-msg">${esc(r.text)}</div>`}
        ${r.holds.map(h => `<div class="nt-hold">${esc(h.t)}</div>`).join('')}${r.switched ? `<div class="nt-note">${esc(r.switched)}.</div>` : ''}
        <div class="nt-row">${chSel}${rc}<span class="nt-grow"></span>${editing || st === 'sent' ? '' : `<button type="button" class="nt-btn s" data-act="edit" data-key="${esc(it.key)}">Edit</button><button type="button" class="nt-btn s" data-act="rewrite" data-key="${esc(it.key)}">AI rewrite</button>`}${prim}${st === 'suggested' || st === 'approved' ? `<button type="button" class="nt-btn s" data-act="dismiss" data-key="${esc(it.key)}" aria-label="Dismiss">Dismiss</button>` : ''}</div></div></article>`;
  }
  // long days: show the first 5 of each trigger, with a button for the rest (bulk approve still covers every ready item)
  function capList(list){
    const n = {}, out = [], hidden = {};
    list.forEach(x => { const t = x.it.trigger; n[t] = (n[t] || 0) + 1; if (n[t] <= 5 || ui.expanded.has(t) || ui.filter === 'sent' || ui.filter === 'dismissed') out.push(x); else hidden[t] = (hidden[t] || 0) + 1; });
    Object.keys(hidden).forEach(t => out.push({ more: hidden[t], t, it: { sort: 99 } }));
    return out;
  }
  function viewQueue(){
    const c = counts();
    const F = [['all', 'All'], ['ready', 'Ready (' + c.ready.length + ')'], ['held', 'Held (' + c.held.length + ')'], ['approved', 'Approved (' + c.approved.length + ')'], ['sent', 'Sent'], ['dismissed', 'Dismissed']];
    let list = c.rs.filter(x => ui.filter === 'all' ? ['suggested', 'approved'].includes(x.r.status) : ui.filter === 'ready' ? x.r.status === 'suggested' && !x.r.holds.length : ui.filter === 'held' ? x.r.holds.length && ['suggested', 'approved'].includes(x.r.status) : ui.filter === 'approved' ? x.r.status === 'approved' : x.r.status === ui.filter);
    const todayBooked = D.bookings.filter(b => b.date === NOW.date && b.status !== 'cancelled').length;
    const banner = !NOW.demo && !todayBooked ? `<div class="nt-banner">No bookings in the diary today (the salon is closed Sundays and Mondays). <button type="button" class="nt-btn s" data-act="preview-day">Preview a busy day at 10:40</button></div>` : '';
    const delays = Object.keys(S.delays).map(k => S.delays[k]).filter(d => d.date === NOW.date);
    const recent = S.sent.slice(0, 4);
    return `${banner}<div class="nt-grid"><div class="nt-q">
      <div class="nt-filters" role="group" aria-label="Filter">${F.map(([k, l]) => `<button type="button" class="nt-chip" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`).join('')}
        <span class="nt-grow"></span><button type="button" class="nt-btn s" data-act="approve-sel" ${ui.sel.size ? '' : 'disabled'}>Approve selected (${ui.sel.size})</button><button type="button" class="nt-btn s p" data-act="send-next" ${c.approved.filter(x => !x.r.holds.length).length ? '' : 'disabled'}>Send next approved (${c.approved.filter(x => !x.r.holds.length).length})</button></div>
      ${list.length ? capList(list).map(x => x.more ? `<button type="button" class="nt-btn s" data-act="expand" data-id="${x.t}">Show ${x.more} more: ${esc(TRIG[x.t] ? TRIG[x.t].name : SHOP[x.t] || 'Broadcast')}</button>` : itemHTML(x)).join('') : `<div class="nt-card">Nothing here${ui.filter === 'all' ? ' right now. Triggers add suggestions as the day goes on' : ''}.</div>`}
    </div><div class="nt-side">
      <div class="nt-card"><h3 style="font-size:15px;margin-bottom:6px">Running late today</h3><p class="nt-note" style="margin:0 0 8px">Pick a stylist and the delay. The next ${S.lateNext} clients get a message to approve.</p>
        <div class="nt-row"><select id="dlStaff" aria-label="Stylist">${D.staff.filter(s => s.active !== false).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select><select id="dlMin" aria-label="Minutes late">${[10, 15, 20, 30, 45, 60].map(m => `<option ${m === 20 ? 'selected' : ''}>${m}</option>`).join('')}</select><span class="nt-note">min</span><button type="button" class="nt-btn s p" data-act="delay">Create alerts</button></div>
        ${delays.map(d => `<p class="nt-note" style="margin:8px 0 0">${esc((staffBy(d.staffId) || {}).name)} +${d.min} min <button type="button" class="nt-btn s" data-act="delay-clear" data-id="${d.staffId}:${d.date}">Clear</button></p>`).join('')}</div>
      <div class="nt-card"><h3 style="font-size:15px;margin-bottom:6px">Demo clock and quiet hours</h3>
        <div class="nt-sw"><span>Use a demo clock<small>Preview a busy day at a chosen time</small></span><input type="checkbox" class="nt-tg" data-act="clock-on" ${S.clock.on ? 'checked' : ''} aria-label="Use a demo clock"></div>
        <div class="nt-row" style="margin:8px 0"><input type="date" id="ckDate" value="${esc(S.clock.date || NOW.date)}" aria-label="Demo date"><input type="time" id="ckTime" value="${esc(S.clock.time)}" aria-label="Demo time"></div>
        <div class="nt-sw"><span>Quiet hours<small>Held until morning. Late and 2-hour alerts still go.</small></span><input type="checkbox" class="nt-tg" data-act="quiet-on" ${S.quiet.on ? 'checked' : ''} aria-label="Quiet hours"></div>
        <div class="nt-row" style="margin-top:8px"><input type="time" id="qFrom" value="${S.quiet.from}" aria-label="Quiet from"><span class="nt-note">to</span><input type="time" id="qTo" value="${S.quiet.to}" aria-label="Quiet until"></div></div>
      <div class="nt-card"><h3 style="font-size:15px;margin-bottom:6px">Latest sent</h3>${recent.length ? `<table><tr><th>When</th><th>To</th><th>Via</th><th>Status</th></tr>${recent.map(s => `<tr><td>${esc(s.at.slice(11) || s.at.slice(5, 10))}</td><td>${esc(first(s.name))}</td><td>${esc(CHN[s.channel])}</td><td><span class="nt-tag ok">${esc(s.status)}</span></td></tr>`).join('')}</table>` : '<p class="nt-note">Nothing sent yet.</p>'}</div>
    </div></div>`;
  }

  /* --- triggers --- */
  function preview(ta){
    const t = TRIG[ta.dataset.tpl], el = $('[data-prev="' + ta.dataset.tpl + '"]');
    const sample = { first_name: 'Aoife', stylist: 'Isolde', time: '10:30', service: 'Balayage', link: bookURL(), date: 'Sat 9 Jan', delay: 20, amount: '€30.00', code: 'BOT-GIFT-4MZP', expiry: 'Mon 18 Jan', last_service: 'colour', occasion_line: OCC_LINE.birthday({ stylist: 'Isolde', link: bookURL() }) };
    if (el) el.textContent = fill(ta.value, sample);
  }
  function viewTriggers(){
    const ai = window.BotanicaAI && window.BotanicaAI.settings().mode === 'live';
    return `<p class="nt-note">Each trigger can be switched on or off, timed, sent by WhatsApp, SMS, email or push, and has its own message. Variables in curly brackets are filled in per client. AI rewrite ${ai ? 'uses the salon\'s own AI' : 'shows another wording while AI is in demo mode'}.</p>
      <div class="nt-q">${TRIGGERS.map(t => { const s = S.triggers[t.id]; return `<section class="nt-card nt-trg" data-trg="${t.id}">
        <h3>${esc(t.name)} <span class="nt-tag ${t.kind === 'marketing' ? 'warn' : ''}">${t.kind === 'marketing' ? 'needs marketing consent' : 'service message'}</span><span class="nt-grow"></span><input type="checkbox" class="nt-tg" data-act="trg-on" data-id="${t.id}" ${s.on ? 'checked' : ''} aria-label="${esc(t.name)} on or off"></h3>
        <p class="nt-note" style="margin:0">${esc(t.hint)}</p>
        <div class="nt-row">${t.unit ? `<label style="margin:0">Timing <input type="number" min="0" style="width:84px" data-act="trg-timing" data-id="${t.id}" value="${s.timing}"> ${esc(t.unit)}</label>` : ''}
          <span class="nt-row" role="group" aria-label="Channel">${CH.map(([k, l]) => `<button type="button" class="nt-chip" data-act="trg-ch" data-id="${t.id}" data-ch="${k}" aria-pressed="${s.ch === k}">${l}</button>`).join('')}</span></div>
        <div class="nt-two"><div><label for="tp-${t.id}">Message</label><textarea id="tp-${t.id}" rows="4" data-tpl="${t.id}">${esc(s.tpl)}</textarea>
          <p style="margin:6px 0 4px">${VARS.map(([k, d]) => `<button type="button" class="nt-var" data-act="ins-var" data-id="${t.id}" data-v="${k}" title="${esc(d)}">{${k}}</button>`).join('')}</p>
          <div class="nt-row"><button type="button" class="nt-btn s" data-act="trg-rewrite" data-id="${t.id}">AI rewrite</button><button type="button" class="nt-btn s" data-act="trg-reset" data-id="${t.id}">Reset to default</button></div></div>
          <div><label>Preview with sample values</label><div class="nt-prev" data-prev="${t.id}"></div>
            ${s.ch === 'email' ? `<label for="sj-${t.id}" style="margin-top:8px">Email subject</label><input id="sj-${t.id}" data-act="trg-subject" data-id="${t.id}" value="${esc(s.subject)}">` : ''}
            ${t.id === 'voucher' ? `<label for="vm" style="margin-top:8px">Voucher validity (months, the salon sets this)</label><input id="vm" type="number" min="1" style="width:90px" data-act="voucher-months" value="${S.voucherMonths}">` : ''}</div></div></section>`; }).join('')}</div>`;
  }

  /* --- broadcast --- */
  function segmentClients(seg){
    const ms = D.clients.map(c => T.metrics(c)), yr = '2027';
    const evs = (T.state.events || []), occ = (T.state.occasions || []);
    const inEv = (type, c) => evs.some(e => e.clientId === c.id && e.type === type && String(e.date).startsWith(yr)) || occ.some(o => o.clientId === c.id && o.type === type && String(o.date).startsWith(yr));
    return ms.filter(m => seg === 'all' ? true : ['VIP', 'Regular', 'New', 'At risk', 'Lost'].includes(seg) ? m.segment === seg : seg === 'overdue' ? m.overdue : seg === 'colour' ? ['colour', 'balayage'].includes(m.favCatId) : seg === 'club' ? !!m.member : seg === 'debs27' ? inEv('debs', m.client) : seg === 'wedding27' ? inEv('wedding', m.client) : false).map(m => m.client);
  }
  const bcUI = { seg: 'At risk', ch: 'whatsapp', text: 'Hi {first_name}, it\'s Salon Botanica. We have a few free spots this month with {stylist}. If you\'d like a time, you can book here: {link}' };
  function bcStats(){
    const cl = T ? segmentClients(bcUI.seg) : [];
    const ok = c => hasContact(c, bcUI.ch) && !optedOut(c, bcUI.ch) && marketingOK(c);
    return { cl, ready: cl.filter(ok).length, held: cl.filter(c => !ok(c)).length };
  }
  function viewBroadcast(){
    if (!T) return '<div class="nt-card">The CRM module did not load, so segments are not available.</div>';
    const st = bcStats(), c0 = st.cl[0];
    const sample = c0 ? fill(bcUI.text, { first_name: first(c0.name), stylist: T.metrics(c0).favStylist || 'the team', link: bookURL(), service: T.metrics(c0).favService || '', last_service: T.metrics(c0).favService || '' }) : '';
    return `<div class="nt-two"><div class="nt-card nt-trg"><h3>New broadcast</h3>
      <div class="nt-f"><label for="bcSeg">Segment</label><select id="bcSeg" data-act="bc-seg">${SEGMENTS.map(([k, l]) => `<option value="${esc(k)}" ${k === bcUI.seg ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="nt-f"><label for="bcCh">Channel</label><select id="bcCh" data-act="bc-ch">${CH.filter(x => x[0] !== 'push').map(([k, l]) => `<option value="${k}" ${k === bcUI.ch ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="nt-f"><label for="bcText">Message</label><textarea id="bcText" rows="5" data-act="bc-text">${esc(bcUI.text)}</textarea></div>
      <p>${['first_name', 'stylist', 'service', 'link'].map(k => `<button type="button" class="nt-var" data-act="bc-var" data-v="${k}">{${k}}</button>`).join('')}</p>
      <div class="nt-row"><button type="button" class="nt-btn s" data-act="bc-rewrite">AI rewrite</button><button type="button" class="nt-btn p" data-act="bc-add" ${st.cl.length ? '' : 'disabled'}>Add ${st.cl.length} to the queue</button></div></div>
      <div class="nt-card nt-trg"><h3>Who gets it</h3><p style="font-size:22px;margin:0;font-family:var(--wide)" id="bcCount">${st.cl.length} client${st.cl.length === 1 ? '' : 's'}</p>
        <p class="nt-note" id="bcSplit" style="margin:0">${st.ready} ready (consent and contact on file) · ${st.held} held. Held ones appear in the queue with the reason, and you decide.</p>
        <label>Preview for the first client${c0 ? ' (' + esc(c0.name) + ')' : ''}</label><div class="nt-prev" id="bcPrev">${esc(sample) || 'No one in this segment.'}</div>
        <label style="margin-top:8px">Earlier broadcasts</label>${S.broadcasts.length ? S.broadcasts.slice().reverse().map(b => `<p class="nt-note" style="margin:0">${esc(b.name)} · ${b.cids.length} clients · ${esc(b.created)}</p>`).join('') : '<p class="nt-note" style="margin:0">None yet.</p>'}</div></div>`;
  }
  function bcRefresh(){
    const st = bcStats(), c0 = st.cl[0];
    $('#bcCount').textContent = st.cl.length + ' client' + (st.cl.length === 1 ? '' : 's');
    $('#bcSplit').textContent = st.ready + ' ready (consent and contact on file) · ' + st.held + ' held. Held ones appear in the queue with the reason, and you decide.';
    $('#bcPrev').textContent = c0 ? fill(bcUI.text, { first_name: first(c0.name), stylist: T.metrics(c0).favStylist || 'the team', link: bookURL(), service: T.metrics(c0).favService || '' }) : 'No one in this segment.';
    const b = $('[data-act="bc-add"]'); if (b){ b.disabled = !st.cl.length; b.textContent = 'Add ' + st.cl.length + ' to the queue'; }
  }

  /* --- sent log --- */
  const STATUSES = ['sent', 'delivered', 'replied', 'booked', 'failed'];
  function viewLog(){
    return `<div class="nt-card"><div class="nt-row" style="margin-bottom:8px"><h3 style="font-size:15px">Sent log</h3><span class="nt-grow"></span><button type="button" class="nt-btn s" data-act="log-csv" ${S.sent.length ? '' : 'disabled'}>Download CSV</button></div>
      <p class="nt-note" style="margin:0 0 8px">"Sent" means you opened the message and pressed send. Update the status when you see a reply or a booking.</p>
      ${S.sent.length ? `<div class="nt-tw"><table><tr><th>When</th><th>To</th><th>Channel</th><th>Why</th><th>Message</th><th>Status</th></tr>${S.sent.map(s => `<tr><td>${esc(s.at.replace('T', ' '))}</td><td>${esc(s.name)}</td><td>${esc(CHN[s.channel])}</td><td>${esc(s.label)}</td><td style="min-width:220px">${esc(s.text)}</td><td><select data-act="log-status" data-id="${s.id}" aria-label="Status">${STATUSES.map(x => `<option ${x === s.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td></tr>`).join('')}</table></div>` : '<p>Nothing sent yet. Approve a message in the Queue and press Send.</p>'}</div>`;
  }

  /* --- consent --- */
  function viewConsent(){
    const q = ui.q.toLowerCase(), cl = D.clients.filter(c => !q || c.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
    return `<div class="nt-card"><div class="nt-row" style="margin-bottom:8px"><h3 style="font-size:15px">Consent and opt-outs</h3><span class="nt-grow"></span><input type="search" id="cq" placeholder="Search clients" value="${esc(ui.q)}" aria-label="Search clients"></div>
      <p class="nt-note" style="margin:0 0 8px">Service messages (reminders, running late, deposits, waitlist) go to people with a booking. Marketing messages (overdue, vouchers, occasions, reviews, broadcasts) need a yes. Tick a channel under "Opted out" when a client says stop: those messages are held and show a warning. Sample consent values come from the demo clients.</p>
      <div class="nt-tw"><table class="nt-cons"><tr><th>Client</th><th>Contact</th><th>Marketing yes</th>${CH.map(([k, l]) => `<th>Opted out: ${l}</th>`).join('')}</tr>
      ${cl.map(c => { const k = S.consent[c.id] || {}; return `<tr><td>${esc(c.name)}</td><td class="nt-note">${esc(c.phone || '')}<br>${esc(c.email || '')}</td><td><input type="checkbox" data-act="cons-mk" data-id="${c.id}" ${marketingOK(c) ? 'checked' : ''} aria-label="Marketing consent for ${esc(c.name)}"></td>${CH.map(([ch]) => `<td><input type="checkbox" data-act="cons-out" data-id="${c.id}" data-ch="${ch}" ${k.optOut && k.optOut[ch] ? 'checked' : ''} aria-label="${esc(c.name)} opted out of ${CHN[ch]}"></td>`).join('')}</tr>`; }).join('')}</table></div></div>`;
  }

  /* ---------------- events ---------------- */
  const itemBy = key => ITEMS.find(i => i.key === key);
  async function refresh(keepScroll){
    const y = scrollY; setNow(); ITEMS = build(); render(); if (keepScroll) scrollTo(0, y);
  }
  document.addEventListener('click', async e => {
    const tabB = e.target.closest('[data-tab]'); if (tabB){ ui.tab = tabB.dataset.tab; location.hash = ui.tab; render(); return; }
    const fl = e.target.closest('[data-filter]'); if (fl){ ui.filter = fl.dataset.filter; render(); return; }
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT' && b.type !== 'button') return;
    const a = b.dataset.act, key = b.dataset.key, it = key ? itemBy(key) : null;
    const ch = f => { f(); save(); refresh(true); };
    if (a === 'logout'){ sessionStorage.removeItem('sb-dash'); location.reload(); }
    else if (a === 'expand'){ ui.expanded.add(b.dataset.id); render(); }
    else if (a === 'goto-bc'){ ui.tab = 'broadcast'; render(); }
    else if (a === 'approve-ready'){ counts().ready.forEach(x => OVR(x.it.key).status = 'approved'); ui.sel.clear(); save(); refresh(true); toast('Approved. Press "Send next approved" to open them one at a time.'); }
    else if (a === 'approve-sel'){ ui.sel.forEach(k => { const x = itemBy(k); if (x && !resolve(x).holds.length) OVR(k).status = 'approved'; }); ui.sel.clear(); save(); refresh(true); }
    else if (a === 'send-next'){ const x = counts().approved.find(y => !y.r.holds.length); if (x){ doSend(x.it); refresh(true); } }
    else if (a === 'approve') ch(() => OVR(key).status = 'approved');
    else if (a === 'unapprove') ch(() => OVR(key).status = 'suggested');
    else if (a === 'approve-send'){ if (doSend(it)) refresh(true); }
    else if (a === 'send'){ if (doSend(it)) refresh(true); }
    else if (a === 'dismiss') ch(() => OVR(key).status = 'dismissed');
    else if (a === 'restore') ch(() => OVR(key).status = 'suggested');
    else if (a === 'override'){ const r = resolve(it); if (r.holds.some(h => h.k === 'optout') && !confirm(r.c.name + ' asked not to get ' + CHN[r.ch] + ' messages. Send anyway?')) return; ch(() => { OVR(key).override = true; OVR(key).status = 'approved'; }); }
    else if (a === 'edit'){ ui.editing = key; render(); const t = $('[data-edit]'); if (t) t.focus(); }
    else if (a === 'edit-cancel'){ ui.editing = null; render(); }
    else if (a === 'edit-save'){ const t = $('[data-edit="' + CSS.escape(key) + '"]'); OVR(key).text = t.value; ui.editing = null; save(); refresh(true); }
    else if (a === 'rewrite'){ b.disabled = true; await rewriteItem(it); refresh(true); }
    else if (a === 'preview-day'){ const d = D.bookings.filter(x => x.date >= NOW.date && x.status === 'booked').map(x => x.date).sort().find((d0, i, arr) => arr.filter(z => z === d0).length >= 3) || NOW.date; S.clock = { on: true, date: d, time: '10:40' }; save(); refresh(); }
    else if (a === 'delay'){ const sid = $('#dlStaff').value, mn = +$('#dlMin').value; S.delays[sid + ':' + NOW.date] = { staffId: sid, date: NOW.date, min: mn, ts: nowStamp() }; save(); refresh(true); toast('Alerts created for the next clients. Approve to send.'); }
    else if (a === 'delay-clear'){ delete S.delays[b.dataset.id]; save(); refresh(true); }
    else if (a === 'trg-ch'){ S.triggers[b.dataset.id].ch = b.dataset.ch; save(); refresh(true); }
    else if (a === 'ins-var'){ const t = $('#tp-' + b.dataset.id), v = '{' + b.dataset.v + '}', p = t.selectionStart; t.value = t.value.slice(0, p) + v + t.value.slice(t.selectionEnd); t.focus(); t.setSelectionRange(p + v.length, p + v.length); S.triggers[b.dataset.id].tpl = t.value; save(); preview(t); }
    else if (a === 'trg-reset'){ S.triggers[b.dataset.id].tpl = TRIG[b.dataset.id].tpl; save(); refresh(true); }
    else if (a === 'trg-rewrite'){
      const id = b.dataset.id, t = TRIG[id], cur = S.triggers[id];
      const ai = await aiText('reply', { name: 'client', message: 'Rewrite this salon message template in a warm Irish salon voice. Keep every {variable} exactly as written: ' + cur.tpl }, null);
      if (ai && ai.includes('{')) cur.tpl = ai; else { const all = [t.tpl].concat(t.alts), i = all.indexOf(cur.tpl); cur.tpl = all[(i + 1) % all.length]; toast('AI is in demo mode: showing another wording.'); }
      save(); refresh(true);
    }
    else if (a === 'bc-var'){ const t = $('#bcText'), v = '{' + b.dataset.v + '}', p = t.selectionStart; t.value = t.value.slice(0, p) + v + t.value.slice(t.selectionEnd); bcUI.text = t.value; bcRefresh(); }
    else if (a === 'bc-rewrite'){ const ai = await aiText('reply', { name: 'client', message: 'Rewrite this salon message warmly, keep every {variable}: ' + bcUI.text }, null); if (ai){ bcUI.text = ai; } else { bcUI.text = bcUI.text.startsWith('Hi {first_name}, we') ? 'Hi {first_name}, it\'s Salon Botanica. We have a few free spots this month with {stylist}. If you\'d like a time, you can book here: {link}' : 'Hi {first_name}, we have a few free spots this month and {stylist} would love to see you. Book here if you\'d like one: {link}'; toast('AI is in demo mode: showing another wording.'); } render(); }
    else if (a === 'bc-add'){ const cl = segmentClients(bcUI.seg); const seg = SEGMENTS.find(s => s[0] === bcUI.seg)[1]; S.broadcasts.push({ id: uid('bc'), name: seg, segment: bcUI.seg, channel: bcUI.ch, text: bcUI.text, created: NOW.date, cids: cl.map(c => c.id) }); save(); ui.tab = 'queue'; ui.filter = 'all'; await refresh(); toast(cl.length + ' added to the queue. Held ones show the reason.'); }
    else if (a === 'log-csv'){ const rows = [['When', 'Client', 'Channel', 'Why', 'Message', 'Status']].concat(S.sent.map(s => [s.at, s.name, CHN[s.channel], s.label, s.text, s.status])); const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'); api.download('botanica-sent-log.csv', csv, 'text/csv'); }
  });
  document.addEventListener('change', e => {
    const t = e.target, a = t.dataset.act;
    if (t.dataset.sel){ t.checked ? ui.sel.add(t.dataset.sel) : ui.sel.delete(t.dataset.sel); const b = $('[data-act="approve-sel"]'); if (b){ b.disabled = !ui.sel.size; b.textContent = 'Approve selected (' + ui.sel.size + ')'; } return; }
    if (t.id === 'ckDate' || t.id === 'ckTime'){ S.clock.date = $('#ckDate').value; S.clock.time = $('#ckTime').value || '10:40'; save(); refresh(true); return; }
    if (t.id === 'qFrom' || t.id === 'qTo'){ S.quiet.from = $('#qFrom').value || '21:00'; S.quiet.to = $('#qTo').value || '08:00'; save(); refresh(true); return; }
    if (!a) return;
    if (a === 'ch'){ OVR(t.dataset.key).channel = t.value; save(); refresh(true); }
    else if (a === 'rcpt'){ OVR(t.dataset.key).rcpt = t.value; save(); refresh(true); }
    else if (a === 'clock-on'){ S.clock.on = t.checked; if (!S.clock.date) S.clock.date = NOW.date; save(); refresh(true); }
    else if (a === 'quiet-on'){ S.quiet.on = t.checked; save(); refresh(true); }
    else if (a === 'trg-on'){ S.triggers[t.dataset.id].on = t.checked; save(); refresh(true); }
    else if (a === 'trg-timing'){ S.triggers[t.dataset.id].timing = +t.value || 0; save(); }
    else if (a === 'trg-subject'){ S.triggers[t.dataset.id].subject = t.value; save(); }
    else if (a === 'voucher-months'){ S.voucherMonths = Math.max(1, +t.value || 12); save(); }
    else if (a === 'bc-seg'){ bcUI.seg = t.value; bcRefresh(); }
    else if (a === 'bc-ch'){ bcUI.ch = t.value; bcRefresh(); }
    else if (a === 'log-status'){ const s = S.sent.find(x => x.id === t.dataset.id); if (s){ s.status = t.value; save(); } }
    else if (a === 'cons-mk'){ (S.consent[t.dataset.id] = S.consent[t.dataset.id] || {}).marketing = t.checked; save(); }
    else if (a === 'cons-out'){ const k = (S.consent[t.dataset.id] = S.consent[t.dataset.id] || {}); k.optOut = k.optOut || {}; k.optOut[t.dataset.ch] = t.checked; save(); }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.tpl){ S.triggers[t.dataset.tpl].tpl = t.value; save(); preview(t); }
    else if (t.dataset.act === 'bc-text'){ bcUI.text = t.value; bcRefresh(); }
    else if (t.id === 'cq'){ ui.q = t.value; const p = t.selectionStart; $('#ntView').innerHTML = viewConsent(); const n = $('#cq'); n.focus(); n.setSelectionRange(p, p); }
    else if (t.dataset.act === 'trg-timing'){ S.triggers[t.dataset.id].timing = +t.value || 0; save(); }
  });

  /* ---------------- boot ---------------- */
  async function start(){
    D = await api.snapshot();
    if (FRESH) ['r24', 'r2'].forEach(k => { const r = D.settings.reminders && D.settings.reminders[k]; if (r){ S.triggers[k].on = !!r.on; if (r.channel) S.triggers[k].ch = r.channel; } }); // first visit: start from what bookings already use
    if (window.BotanicaCRM){ try { T = await window.BotanicaCRM.tools(); } catch (e) { console.warn('CRM not available', e); } }
    if (window.BotanicaLabels) await window.BotanicaLabels.ready().catch(e => console.warn('labels', e)); // chips on each card
    const h = location.hash.replace('#', ''); if (TABS.some(x => x[0] === h)) ui.tab = h;
    $('#login').hidden = true; $('#ntShell').hidden = false;
    await refresh();
  }
  window.addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (D && h !== ui.tab && TABS.some(x => x[0] === h)){ ui.tab = h; render(); } });
  const login = $('#login');
  if (sessionStorage.getItem('sb-dash') === '1') start();
  else {
    $('#loginForm').addEventListener('submit', e => {
      e.preventDefault(); const p = $('#lgPass');
      if (!p.value){ $('#lgPass-err').textContent = 'Enter any password for the demo.'; return; }
      sessionStorage.setItem('sb-dash', '1'); start();
    });
  }
  window.BotanicaNotify = { state: () => S, items: () => ITEMS, refresh };
})();
