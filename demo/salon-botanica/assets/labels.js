/* Salon Botanica: client labels, "at a glance" facts and one timeline per client (v14 demo).
   Load after api.js and roles.js. With mod-crm.js on the page the automatic labels are worked out fresh; without it
   (inbox, calendar) the last result is used, so chips still show.
   window.BotanicaLabels
     .ready()                         Promise. Call once before the rest.
     .list({ retired })               every label: { id, name, tone, mark, group, desc }
     .forClient(clientId)             [{ id, name, tone, mark, group, source: 'manual'|'auto', why, until, by, at }]
     .add(clientId | [ids], labelId, { until })      -> { ok, n, reason }
     .remove(clientId | [ids], labelId)              -> { ok, n, reason }   an automatic label stays off after this
     .restore(clientId, labelId)      let the rule decide again
     .rules() / .rules.save(rule) / .rules.toggle(id, on) / .rules.remove(id) / .rules.reset()
     .define(label) / .retire(id)     create, change or retire a label.  .checkName(text) -> { ok, reason }
     .chip(label, { why, remove }) / .chips(clientId, { max })   HTML strings, styles included
     .glance(clientId)  .timeline(clientId)  .contacts(clientId)  .reasonOf(text)
     .addNote .pinNote .removeNote .addContact .setReason .markHandled .addFollowUp .doneFollowUp .followUps()
     .exportFor(clientId, { self })   labels, notes and history for the client's own data download
     .eraseFor(clientId, { self })    removes all of it
   Event: window "botanica:labels" after every change.
   Rules of the house: a label a person added or removed always beats a rule. A label taken off because of one message or
   one unfinished booking can come back only when there is a NEW message or booking.
   Clients can ask to see their data, so insulting names are refused, and so are labels about health, origin, religion,
   sexuality or politics. Allergies and patch tests live in the hair passport only.
   Storage: localStorage "botanica.labels.v1". LIVE: supabase/labels.sql (row level security is the real boundary). */
(function(){
  'use strict';
  if (window.BotanicaLabels) return;
  const KEY = 'botanica.labels.v1', VER = 1, DAY = 864e5, MIN = 6e4;
  const RL = () => window.BotanicaRoles || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const parse = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const daysTo = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
  const noon = d => parse(d).getTime() + 12 * 36e5;
  const tsOf = v => typeof v === 'number' ? v : /T/.test(String(v || '')) ? Date.parse(v) : v ? noon(v) : 0;
  const first = n => String(n || '').trim().split(/\s+/)[0];
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const arr = v => Array.isArray(v) ? v : [];
  const fmt = (d, o) => parse(d).toLocaleDateString('en-IE', Object.assign({ day: 'numeric', month: 'short' }, o || {}));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  /* ---------------- groups, tones, marks ---------------- */
  // one: true = a client has one label from this group at a time
  const GROUPS = [
    { id: 'stage', name: 'Stage', one: true, hint: 'How well we know each other. One at a time.' },
    { id: 'follow', name: 'Follow-up', hint: 'Something for the salon to do.' },
    { id: 'interest', name: 'Interest', hint: 'What they come for or asked about.' },
    { id: 'care', name: 'Care', hint: 'How they like their visit. Never health details.' },
    { id: 'source', name: 'Source', hint: 'How they found the salon.' }
  ];
  const TONES = { sage: ['#DCE6D8', '#24402F'], brass: ['#F3E4C3', '#5F420C'], sky: ['#DFE8F2', '#223C58'], rose: ['#F6E1E6', '#6A2340'], clay: ['#FBE3CF', '#74380D'], plum: ['#E8E1F6', '#3F2C69'], stone: ['#E6E3DC', '#45463F'], ink: ['#24382C', '#F1EEE6'] };
  const TONE_NAMES = { sage: 'Sage', brass: 'Brass', sky: 'Sky', rose: 'Rose', clay: 'Clay', plum: 'Plum', stone: 'Stone', ink: 'Deep green' };
  const MARKS = {
    star: '<path d="M8 2.2l1.7 3.7 4 .5-3 2.7.8 4L8 11.1l-3.5 2 .8-4-3-2.7 4-.5z"/>',
    leaf: '<path d="M3 13c0-6 4-9.500 10-10 0 6-3.500 10-10 10zM3 13l5-5"/>',
    drop: '<path d="M8 2.200c2.600 3 4 5.200 4 7.100a4 4 0 0 1-8 0c0-1.900 1.400-4.100 4-7.100z"/>',
    clock: '<circle cx="8" cy="8" r="5.600"/><path d="M8 4.800V8l2.200 1.500"/>',
    phone: '<path d="M4 2.800h2l1 3-1.300 1a7 7 0 0 0 3.500 3.500l1-1.300 3 1v2c0 .8-.6 1.300-1.300 1.200A10.500 10.500 0 0 1 2.800 4.100C2.700 3.400 3.200 2.800 4 2.800z"/>',
    ring: '<circle cx="8" cy="10" r="3.700"/><path d="M6.200 3h3.600L8 6z"/>',
    ticket: '<path d="M2.500 5h11v2a1.200 1.200 0 0 0 0 2.200V11h-11V9.200a1.200 1.200 0 0 0 0-2.200zM9.500 5v6"/>',
    cap: '<path d="M1.800 6.500L8 3.800l6.200 2.700L8 9.200zM4.500 8v3c2 1.400 5 1.400 7 0V8"/>',
    flag: '<path d="M4 14V2.800M4 3.200h7.500L10 6l1.500 2.800H4"/>',
    heart: '<path d="M8 13S2.700 9.800 2.700 6.200A2.800 2.800 0 0 1 8 5a2.800 2.800 0 0 1 5.300 1.200C13.300 9.800 8 13 8 13z"/>',
    eye: '<path d="M1.800 8S4 4 8 4s6.200 4 6.200 4S12 12 8 12 1.800 8 1.800 8z"/><circle cx="8" cy="8" r="1.700"/>',
    euro: '<path d="M11.800 4.300A4.600 4.600 0 0 0 5 8a4.600 4.600 0 0 0 6.800 3.700M3.200 7h5.600M3.200 9.200h5"/>',
    cart: '<path d="M2 3.200h2l1.300 6.600h6.400L13 5H4.500"/><circle cx="6.200" cy="12.300" r="1"/><circle cx="11" cy="12.300" r="1"/>',
    chat: '<path d="M2.500 3.500h11v7H7l-3 2.500v-2.500H2.500z"/>'
  };
  const MARK_NAMES = { star: 'Star', leaf: 'Leaf', drop: 'Drop', clock: 'Clock', phone: 'Phone', ring: 'Ring', ticket: 'Ticket', cap: 'Course', flag: 'Flag', heart: 'Heart', eye: 'Eye', euro: 'Euro', cart: 'Basket', chat: 'Message' };
  const markSVG = m => MARKS[m] ? `<svg viewBox="0 0 16 16" aria-hidden="true">${MARKS[m]}</svg>` : '';

  /* ---------------- ready-made labels ---------------- */
  const D0 = (id, name, group, tone, mark, desc) => ({ id, name, group, tone, mark: mark || '', desc: desc || '', builtin: true });
  const DEFS = [
    D0('vip', 'VIP', 'stage', 'brass', 'star', 'One of the salon\'s most loyal clients.'),
    D0('new', 'New', 'stage', 'sky', 'leaf', 'First visits.'),
    D0('regular', 'Regular', 'stage', 'sage', '', 'Comes back regularly.'),
    D0('away', 'Been a while', 'stage', 'stone', '', 'No visit for about half a year.'),
    D0('due', 'Due a visit', 'follow', 'clay', 'clock', 'Overdue: past their usual return date.'),
    D0('confirm', 'Confirm the day before', 'follow', 'clay', 'phone', 'No-show risk: missed visits before, so a call or text helps.'),
    D0('unfinished', 'Booking not finished', 'follow', 'rose', 'cart', 'Abandoned booking: started online and stopped.'),
    D0('put-right', 'Complaint open', 'follow', 'rose', 'flag', 'Something went wrong and it is not closed yet.'),
    D0('voucher', 'Voucher to use', 'follow', 'plum', 'ticket', 'Holds a gift voucher with money left on it.'),
    D0('colour', 'Colour client', 'interest', 'sage', 'drop', 'Mostly comes for colour or balayage.'),
    D0('tryon', 'Tried colours online', 'interest', 'plum', 'eye', 'Try-on lead: looked at shades and has not booked.'),
    D0('price', 'Asked about price', 'interest', 'brass', 'euro', 'Asked what something costs.'),
    D0('event', 'Debs or wedding', 'interest', 'rose', 'ring', 'Has a debs or wedding coming up.'),
    D0('academy', 'Academy or model', 'interest', 'sky', 'cap', 'Applied for a course or as a hair model.'),
    D0('quiet', 'Quiet appointment', 'care', 'stone', '', 'Prefers little conversation.'),
    D0('early', 'Prefers mornings', 'care', 'stone', 'clock', ''),
    D0('longer', 'Book extra time', 'care', 'stone', 'clock', 'Thick or long hair: leave a gap after the slot.'),
    D0('referred', 'Referred by a friend', 'source', 'sage', 'heart', 'Came with a referral code.'),
    D0('social', 'Found us on Instagram', 'source', 'sky', 'chat', ''),
    D0('walkin', 'Walked in', 'source', 'sky', 'leaf', '')
  ];

  /* ---------------- why they got in touch ---------------- */
  const REASONS = [['complaint', 'Complaint'], ['change', 'Change or cancel'], ['late', 'Running late'], ['passport', 'Hair passport question'], ['voucher', 'Gift voucher'], ['event', 'Debs or wedding'], ['course', 'Course or model'], ['price', 'Price question'], ['booking', 'Booking'], ['colour', 'Colour idea'], ['product', 'Product question'], ['thanks', 'Thank you'], ['question', 'General question'], ['other', 'Something else']];
  const RNAME = Object.fromEntries(REASONS);
  // First match wins, so order matters: a complaint that mentions a price is still a complaint.
  const RX = [
    ['complaint', /complain\w*|disappoint\w*|unhappy|not happy|refund|went wrong|ruined|terrible|awful|patchy|brassy|uneven|overcharged|fix my|put (?:it|this) right|faded (?:after|already|so)|(?:appointment|you)\b.{0,30}(?:started|ran|were).{0,24}late/i],
    ['change', /re-?schedul\w*|postpone|cancel\w*|(?:move|change|swap) (?:my|the|our) (?:appointment|booking|time|slot|\w+day)|change my time|(?:move|change) it to/i],
    ['late', /running (?:a bit |\d+ ?min\w* |a little )?late|(?:\d+|few) min\w* late|stuck in traffic|be late/i],
    ['passport', /patch test|allerg\w*|reaction to/i],
    ['voucher', /gift ?(?:card|voucher)s?|vouchers?/i],
    ['event', /wedding|bridal|bride|married|debs|graduation|formal event\w*|hen party/i],
    ['course', /course|academy|apprentic\w*|hair model|(?:be|become) a model|training/i],
    ['price', /how much|prices?|price list|cost|quote|expensive|rates|€ ?\d+/i],
    ['booking', /book\w*|availab\w*|anything free|free (?:on|for|this|next|in|a)|is \w+(?: \w+)? free|slot|appointment|cancellation|fit me in|openings?|next week\?/i],
    ['colour', /balayage|toner|gloss|shade|colou?r|blonde|highlights?|copper|brunette|root/i],
    ['product', /shampoo|conditioner|what product|which product|mask|serum|hair oil/i],
    ['thanks', /thank\w*|love (?:it|this|my)|obsessed|amazing|stunning|gorgeous|brilliant|beautiful|lovely|recommend/i],
    ['question', /\?|do you|can i|are you/i]
  ];
  function reasonOf(text, o){
    if (o && o.rating && o.rating <= 3) return { id: 'complaint', label: RNAME.complaint, guess: true, from: o.rating + '-star review' };
    const s = String(text || '');
    for (const [id, rx] of RX){ const m = rx.exec(s); if (m) return { id, label: RNAME[id], guess: true, from: m[0].trim() }; }
    return { id: 'other', label: RNAME.other, guess: true, from: '' };
  }

  /* ---------------- rules: plain conditions the owner can edit ---------------- */
  // each field: label, kind (num | days | yes | cat | asked | says), what it reads from the facts, and the sentence it gives
  const FIELDS = {
    visits12:  { label: 'Visits in the last 12 months', kind: 'num', get: f => f.m && f.m.visits12, say: v => plural(v, 'visit') + ' in 12 months' },
    visits:    { label: 'Visits in total', kind: 'num', get: f => f.m && f.m.visits, say: v => plural(v, 'visit') + ' in total' },
    spend:     { label: 'Spend in total (€)', kind: 'num', get: f => f.m && f.m.spend, say: v => '€' + Math.round(v).toLocaleString('en-IE') + ' spent' },
    known:     { label: 'Days since the first visit', kind: 'num', get: f => f.known, say: v => v ? 'first visit ' + plural(v, 'day') + ' ago' : 'joined today' },
    since:     { label: 'Days since the last visit', kind: 'num', get: f => f.m && f.m.sinceLast, say: v => 'last visit ' + plural(v, 'day') + ' ago' },
    overdue:   { label: 'Days past the usual return', kind: 'num', get: f => f.m && f.m.overdueDays, say: v => plural(v, 'day') + ' past the usual return' },
    missed12:  { label: 'Missed visits in 12 months', kind: 'num', get: f => f.missed12, say: v => plural(v, 'missed visit') + ' in 12 months' },
    referrals: { label: 'Friends referred', kind: 'num', get: f => f.m && f.m.refs.length, say: v => plural(v, 'friend') + ' referred' },
    booked:    { label: 'Has a visit booked', kind: 'yes', get: f => !!(f.m && f.m.upcoming), say: v => v ? 'visit booked' : 'nothing booked' },
    category:  { label: 'Mostly comes for', kind: 'cat', get: f => f.m && f.m.favCatId, say: (v, c) => 'mostly comes for ' + catLabel(c.v) },
    asked:     { label: 'Got in touch about', kind: 'asked', get: (f, c) => { const x = f.contacts.find(k => k.reason.id === c.v && (Date.now() - k.ts) <= (+c.days || 30) * DAY); return x || null; }, say: v => `${v.reason.label.toLowerCase()} ${v.chIn}, ${fmt(iso(new Date(v.ts)))}${v.reason.guess ? ' (guess)' : ''}`, sig: v => v.key },
    says:      { label: 'Message contains', kind: 'says', get: (f, c) => { const w = String(c.v || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean); if (!w.length) return null; return f.contacts.find(k => (Date.now() - k.ts) <= (+c.days || 60) * DAY && w.some(x => k.text.toLowerCase().includes(x))) || null; }, say: v => 'said it ' + v.chIn + ', ' + fmt(iso(new Date(v.ts))), sig: v => v.key },
    openIssue: { label: 'Complaint not closed', kind: 'yes', get: f => f.issue || false, say: v => v ? `told us ${v.chIn}, ${fmt(iso(new Date(v.ts)))}` : 'no open complaint', sig: v => v ? v.key : '' },
    tryon:     { label: 'Tried colours in the last days', kind: 'days', get: f => f.tryon, say: v => 'tried ' + (v.shade || 'shades') + ' on ' + fmt(iso(new Date(v.ts))), sig: v => v.key },
    left:      { label: 'Left a booking unfinished in the last days', kind: 'days', get: f => f.left, say: v => 'stopped at ' + (v.what || 'the booking') + ' on ' + fmt(iso(new Date(v.ts))), sig: v => v.key },
    eventIn:   { label: 'Debs or wedding within days', kind: 'days', get: f => f.event, say: v => v.label.toLowerCase() + ' on ' + fmt(v.date, { year: 'numeric' }), sig: v => v.key },
    member:    { label: 'In the Gloss Club', kind: 'yes', get: f => !!(f.m && f.m.member && f.m.member.status === 'active'), say: v => v ? 'Gloss Club member' : 'not in the club' },
    referred:  { label: 'Came with a referral code', kind: 'yes', get: f => !!(f.m && f.m.profile.referredBy), say: v => v ? 'used a friend\'s code' : 'no code' },
    voucher:   { label: 'Holds a voucher', kind: 'yes', get: f => f.voucher || false, say: v => v ? 'voucher' + (v.amount ? ' for €' + v.amount : '') + (v.sample ? ' (sample)' : '') : 'no voucher', sig: v => v ? v.key : '' },
    academy:   { label: 'Applied for a course or as a model', kind: 'yes', get: f => f.academy || false, say: v => v ? v.what + ', ' + fmt(iso(new Date(v.ts))) : 'no application', sig: v => v ? v.key : '' }
  };
  const CATN = { colour: 'colour', balayage: 'balayage and highlights', cutting: 'cutting', styling: 'styling', treatments: 'treatments' };
  const catLabel = v => String(v || '').split(',').map(x => CATN[x.trim()] || x).join(' or ');
  const R0 = (labelId, match, conds) => ({ id: 'r-' + labelId, labelId, on: true, match, conds, builtin: true });
  // Order matters inside "Stage": the first rule that fits wins.
  const RULES = [
    R0('away', 'all', [{ f: 'since', op: '>=', v: 180 }]),
    R0('new', 'all', [{ f: 'known', op: '<=', v: 60 }, { f: 'visits', op: '<=', v: 2 }]),
    R0('vip', 'any', [{ f: 'visits12', op: '>=', v: 7 }, { f: 'spend', op: '>=', v: 1000 }, { f: 'member', v: 'yes' }]),
    R0('regular', 'all', [{ f: 'visits12', op: '>=', v: 3 }]),
    R0('due', 'all', [{ f: 'overdue', op: '>=', v: 8 }, { f: 'booked', v: 'no' }]),
    R0('confirm', 'all', [{ f: 'missed12', op: '>=', v: 1 }]),
    R0('unfinished', 'all', [{ f: 'left', days: 14 }, { f: 'booked', v: 'no' }]),
    R0('put-right', 'all', [{ f: 'openIssue', v: 'yes' }]),
    R0('voucher', 'all', [{ f: 'voucher', v: 'yes' }]),
    R0('colour', 'all', [{ f: 'category', v: 'colour,balayage' }]),
    R0('tryon', 'all', [{ f: 'tryon', days: 60 }, { f: 'booked', v: 'no' }]),
    R0('price', 'all', [{ f: 'asked', v: 'price', days: 30 }]),
    R0('event', 'all', [{ f: 'eventIn', days: 240 }]),
    R0('academy', 'all', [{ f: 'academy', v: 'yes' }]),
    R0('referred', 'all', [{ f: 'referred', v: 'yes' }])
  ];
  const VIEWS = [
    { id: 'v-price', name: 'Asked about price, not booked', labels: ['price'], booked: 'no', sort: 'contact', builtin: true },
    { id: 'v-wait', name: 'Waiting for our answer', waiting: true, sort: 'contact', builtin: true },
    { id: 'v-due', name: 'Due a visit, nothing booked', labels: ['due'], booked: 'no', sort: 'score', builtin: true },
    { id: 'v-lead', name: 'Tried colours, not booked', labels: ['tryon'], booked: 'no', sort: 'contact', builtin: true },
    { id: 'v-left', name: 'Booking not finished', labels: ['unfinished'], booked: 'no', sort: 'contact', builtin: true },
    { id: 'v-event', name: 'Debs and weddings', labels: ['event'], sort: 'contact', builtin: true }
  ];

  /* ---------------- respectful wording ---------------- */
  const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[@4](?=[a-z])/g, 'a').replace(/0(?=[a-z])/g, 'o').replace(/[1!](?=[a-z])/g, 'i').replace(/3(?=[a-z])/g, 'e').replace(/[$5](?=[a-z])/g, 's').replace(/['’]/g, '').replace(/[^a-z0-9€]+/g, ' ').trim();
  const RUDE = /\b(rude|annoying|nightmare|idiots?|stupid|dumb|thick client|crazy|psycho|mental case|head ?case|nut ?(?:job|case)|karen|bitch\w*|cow|wagon|geebag|gobshite|eejits?|fuck\w*|shit\w*|arse\w*|asshole|dick(?:head)?|cunts?|slut|whore|trash|cheap(?:skate)?|stingy|tight ?fisted|mean|moan(?:er|y|s|ing)?|whing\w*|time ?wasters?|pain in|problem client|avoid|do not book|hate\w*|ugly|fat|old bag|hag|dirty|smelly|smells|lazy|liar|lies|thief|dodgy|scabby|snob\w*|diva|fussy|picky|high maintenance client|weirdo|creep\w*|loser|difficult(?: (?:client|person|woman|lady|girl|man|customer))?$)\b/;
  const PRIVATE = [
    [/\b(allerg\w*|patch tests?|ppd|sensitive scalp|sensitiv\w*)\b/, 'Allergies and patch tests belong in the hair passport, where the stylist checks them before colour.'],
    [/\b(pregnan\w*|cancer|chemo\w*|alopecia|hair loss|disab\w*|wheelchair|autis\w*|adhd|depress\w*|anxiety|anxious|mental health|bipolar|diabet\w*|epilep\w*|asthma|eczema|psoriasis|surgery|illness|sick|medical|medication|hiv|menopaus\w*|miscarriage|addict\w*|alcoholic|dementia)\b/, 'Labels cannot hold health details. If the stylist must know, it goes in the hair passport.'],
    [/\b(ethnic\w*|race|racial|african|asian|arab\w*|travell?ers?|roma|gypsy|immigrants?|foreign(?:er|ers)?|refugee|nationality|skin colou?r)\b/, 'Labels cannot say where someone is from or what they look like.'],
    [/\b(black|white|brown|polish|irish|brazilian|romanian|ukrainian|nigerian|indian|chinese|english|african) (?:client|woman|women|lady|ladies|girls?|man|men|guy|person|people)\b/, 'Labels cannot say where someone is from or what they look like.'],
    [/\b(relig\w*|muslim\w*|islam\w*|hijab\w*|catholic|protestant|christian|jewish|jew|hindu|sikh|buddhist|atheist|jehovah\w*)\b/, 'Labels cannot hold religion.'],
    [/\b(gay|lesbian|bisexual|queer|lgbt\w*|trans|transgender|sexuality|sexual)\b/, 'Labels cannot hold anything about sexuality or gender identity.'],
    [/\b(sinn fein|fianna fail|fine gael|politic\w*|trade union|union member|left ?wing|right ?wing)\b/, 'Labels cannot hold political views.'],
    [/\b(on benefits|social welfare|broke|bankrupt|divorc\w*|criminal|prison)\b/, 'That is private. Choose a label about visits or hair.']
  ];
  function checkText(text){
    const s = flat(text);
    if (RUDE.test(s)) return { ok: false, kind: 'rude', reason: 'Clients can ask to read this. Choose words you would say to their face.' };
    const p = PRIVATE.find(x => x[0].test(s)); if (p) return { ok: false, kind: 'private', reason: p[1] };
    return { ok: true };
  }
  // Notes and logged calls hold normal sentences, so only real insults are refused there; private facts ask first.
  const INSULT = /\b(idiots?|stupid|dumb|psycho|nut ?(?:job|case)|head ?case|bitch\w*|geebag|gobshite|eejits?|fuck\w*|cunts?|slut|whore|asshole|dick(?:head)?|cheapskate|time ?wasters?|nightmare client|old bag|scabby|weirdo|creep|loser|ugly|smelly)\b/;
  function checkNote(text, quoting){
    const s = flat(text); if (INSULT.test(s)) return { ok: false, kind: quoting ? 'quote' : 'rude', reason: quoting ? 'This may read as an insult, and clients can ask to read it. Save it only if these were the client\'s own words.' : 'Clients can ask to read this. Choose words you would say to their face.' };
    const p = PRIVATE.find(x => x[0].test(s)); return p ? { ok: false, kind: 'private', reason: p[1].replace(/^Labels cannot/, 'Notes should not') } : { ok: true };
  }
  function checkName(name, ownId){
    const n = String(name || '').trim();
    if (n.length < 2) return { ok: false, reason: 'Give the label a name.' };
    if (n.length > 32) return { ok: false, reason: 'Keep it to 32 characters so it fits on a chip.' };
    const t = checkText(n); if (!t.ok) return t;
    if (S.defs.some(d => !d.retired && d.id !== ownId && flat(d.name) === flat(n))) return { ok: false, reason: 'There is already a label with that name.' };
    return { ok: true };
  }

  /* ---------------- state ---------------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const blank = () => ({ v: VER, defs: clone(DEFS), rules: clone(RULES), views: clone(VIEWS), manual: {}, hide: {}, auto: {}, autoAt: 0, notes: [], contacts: [], signals: [], follow: [], reasons: {}, handled: {}, dismissed: {}, log: [], seen: [], snap: {}, changes: [], seeded: false });
  const load = () => { const v = lsGet(KEY, null); return v && v.v === VER ? Object.assign(blank(), v) : blank(); };
  let S = load(), D = null, C = null, IX = null, own = null, facts = new Map();
  function save(){
    S.log = S.log.slice(0, 1500); S.seen = S.seen.slice(0, 1000); S.changes = S.changes.slice(-400);
    try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { console.warn('labels storage full', e); return false; }
  }
  const tell = what => { try { window.dispatchEvent(new CustomEvent('botanica:labels', { detail: { what } })); } catch (e) {} };
  const me = () => { const r = RL(); return r ? { id: r.me().id, name: r.me().name, role: r.role().name } : { id: '', name: 'Client', role: '' }; };
  const can = (area, a) => { const r = RL(); return r ? r.can(area, a || 'view') : false; };
  const canEdit = () => can('clients', 'edit');
  function canSee(cid){ if (!can('clients', 'view')) return false; return own ? own.has(cid) : true; }
  function record(cid, what, detail){
    const u = me(); S.log.unshift({ id: uid('g'), at: Date.now(), by: u.name, role: u.role, cid, what, detail: detail || '' });
    const r = RL(); if (r) r.log(what, 'client ' + cid + (detail ? ': ' + detail : '')); // the id, not the name: the shared audit log outlives a deleted client
  }
  // who opened a client's record: one line per person per client every 15 minutes
  function seen(cid){
    if (!canSee(cid)) return; const u = me(), t = Date.now();
    if (S.seen.some(x => x.cid === cid && x.uid === u.id && t - x.at < 15 * MIN)) return;
    S.seen.unshift({ at: t, uid: u.id, by: u.name, role: u.role, cid }); save();
  }

  /* ---------------- sample history (fictional; only for the sample clients) ---------------- */
  // ib: also seeded by the social inbox. Once the inbox has its own messages these are left out, so nothing shows twice.
  const SAMPLE = [
    [0, 'ig', 'dm', 'Hi! Do you have anything free for a balayage before Christmas? Last time was with Emma.', 25, 1],
    [1, 'ig', 'comment', 'That colour is unreal! How much would something like this be?', 95, 1],
    [2, 'ig', 'comment', 'Is this a full head or a half head?', 140, 1],
    [3, 'wa', 'dm', 'Hi, I need to move my appointment on Thursday please. Is there anything free on Friday?', 12, 1],
    [4, 'fb', 'dm', 'Hi there, do you do kids cuts? My daughter is 6.', 300, 1],
    [5, 'gbp', 'review', 'Brilliant colour and a really relaxed salon. Would recommend to anyone.', 1200, 1, 0, 0, 5],
    [6, 'mail', 'email', 'Hello, do you sell gift vouchers for a birthday? Thanks, Gráinne', 180, 1],
    [7, 'ig', 'dm', 'Can I get Isolde for a root touch-up next week?', 180, 1, 'Isolde', 60],
    [9, 'fb', 'comment', 'Do you have a Saturday slot in January?', 240, 1],
    [10, 'wa', 'dm', 'Thanks for today! Photos attached.', 1500, 1, 'Emma', 20],
    [11, 'mail', 'email', 'Hi, I saw the short course on balayage on your site. Is there a date yet, and what does it cost?', 1560, 1],
    [12, 'ig', 'dm', 'Hi! I\'m getting married in March. Do you do bridal trials?', 300, 1],
    [13, 'wa', 'dm', 'Running 10 mins late for my 3pm, sorry!', 40, 1, 'Emma', 6],
    [14, 'ig', 'comment', 'Needing this blowdry for Christmas Day! Is Katie free?', 55, 1],
    [16, 'ig', 'dm', 'Hey! What\'s the difference between a gloss and a toner?', 120, 1],
    [17, 'mail', 'email', 'Could I move my Wednesday 10am to the following week, please?', 360, 1],
    [18, 'fb', 'dm', 'Do you do hair for formal events? Graduation in June.', 2940, 1, 'Jen', 60],
    [19, 'phone', 'call', 'Rang to ask how much a full head of foils costs. Will think about it.', 6 * 1440, 0, 'Front desk (sample)', 0],
    [21, 'phone', 'call', 'Asked for a price on copper all over, and whether it fades quickly.', 3 * 1440, 0, 'Lou', 0],
    [22, 'phone', 'call', 'Said the toner faded after two weeks and she was a bit disappointed. Wants a call back.', 4 * 1440, 0],
    [24, 'desk', 'walk-in', 'Dropped in to ask about a fringe trim appointment.', 9 * 1440, 0, 'Katie', 0],
    [26, 'phone', 'call', 'Moved the appointment by a week.', 11 * 1440, 0, 'Front desk (sample)', 0],
    [27, 'phone', 'call', 'Asked how far ahead debs upstyles book out.', 13 * 1440, 0, 'Jen', 0],
    [29, 'desk', 'walk-in', 'Asked which shampoo suits a cool blonde.', 5 * 1440, 0, 'Isolde', 0]
  ];
  function seedSample(){
    S.seeded = true;
    const cl = D.clients.filter(c => c.sample), at = i => cl[i] && cl[i].id, now = Date.now(); if (!cl.length) return;
    SAMPLE.forEach(([i, ch, kind, text, mins, ib, by, after, rating]) => { if (!at(i)) return; const ts = now - mins * MIN;
      S.contacts.push({ id: uid('ct'), cid: at(i), ch, kind, text, at: ts, answer: by ? { by, ts: ts + (after || 0) * MIN, text: '' } : null, rating: rating || 0, ib: !!ib, sample: true }); });
    [[8, 'left', { what: 'the time step, balayage' }, 2], [23, 'left', { what: 'the details step, colour' }, 5], [20, 'tryon', { shade: 'Honey balayage' }, 3], [12, 'tryon', { shade: 'Soft beige' }, 1], [28, 'tryon', { shade: 'Copper' }, 12], [6, 'voucher', { amount: 50 }, 20], [25, 'voucher', { amount: 100 }, 34]]
      .forEach(([i, type, o, ago]) => { if (at(i)) S.signals.push(Object.assign({ id: uid('sg'), cid: at(i), type, at: now - ago * DAY - 3 * 36e5, sample: true }, o)); });
    const by = 'Emma Sophie (sample)', t = today();
    const lab = (i, id, ago) => { if (at(i)) (S.manual[at(i)] = S.manual[at(i)] || []).push({ id, at: now - ago * DAY, by, until: '', sample: true }); };
    lab(0, 'quiet', 60); lab(5, 'quiet', 48); lab(6, 'early', 30); lab(2, 'longer', 21); lab(14, 'social', 90); lab(17, 'social', 40); lab(24, 'walkin', 9);
    const note = (i, text, ago, pin) => { if (at(i)) S.notes.push({ id: uid('nt'), cid: at(i), text, at: now - ago * DAY, by, pin: !!pin, sample: true }); };
    note(0, 'Likes the chair by the window and tea with oat milk. (sample)', 58, true); note(2, 'Bringing her sister to the trial. (sample)', 6); note(22, 'Offer a free toner refresh with whoever did the colour. (sample)', 3, true);
    const fu = (i, text, due) => { if (at(i)) S.follow.push({ id: uid('fu'), cid: at(i), text, due: addDays(t, due), at: now - 2 * DAY, by, done: false, sample: true }); };
    fu(22, 'Call back about the toner (sample)', -1); fu(19, 'Send the foils price and two free times (sample)', 0); fu(12, 'Send trial dates for February (sample)', 2);
  }

  /* ---------------- sources: gather once, then read per client ---------------- */
  const CHN = { ig: 'Instagram', fb: 'Facebook', wa: 'WhatsApp', tt: 'TikTok', gbp: 'Google', mail: 'email', phone: 'the phone', desk: 'the desk', web: 'the website', whatsapp: 'WhatsApp', sms: 'SMS', email: 'email', push: 'push', other: 'another channel' };
  const ONCH = { phone: 'by phone', desk: 'at the desk', mail: 'by email', email: 'by email', sms: 'by SMS', web: 'on the website', push: 'by push', other: 'another way' };
  const digits = s => String(s || '').replace(/\D/g, '').slice(-9);
  function index(){
    const by = {}; D.clients.forEach(c => { by[c.id] = { threads: [], inter: [], colour: [], tryon: [], sent: [], pay: [], subs: [], inv: [], rev: [], enrol: [], models: [], co: [], orders: [], member: null }; });
    const mail = {}, tel = {}, nm = {};
    D.clients.forEach(c => { if (c.email) mail[c.email.toLowerCase()] = c.id; if (c.phone && digits(c.phone).length > 6) tel[digits(c.phone)] = c.id; const k = c.name.toLowerCase(); nm[k] = k in nm ? null : c.id; });
    const who = (o, names) => (o.clientId && by[o.clientId] ? { id: o.clientId } : null) || (o.email && mail[String(o.email).toLowerCase()] ? { id: mail[String(o.email).toLowerCase()] } : null) || (o.phone && tel[digits(o.phone)] ? { id: tel[digits(o.phone)] } : null) || (names && o.name && nm[String(o.name).toLowerCase()] ? { id: nm[String(o.name).toLowerCase()], byName: true } : null);
    const handles = lsGet('botanica.inbox.handles', {}), threads = arr(lsGet('botanica.inbox.threads', []));
    threads.forEach(t => { const h = t.handle && handles[t.channel + ':' + String(t.handle).toLowerCase()]; const w = t.clientId && by[t.clientId] ? { id: t.clientId } : h && by[h] ? { id: h } : who({ email: t.email, phone: t.phone }); if (w) by[w.id].threads.push(t); });
    arr(lsGet('botanica.inbox.interactions', [])).forEach(x => { if (x.clientId && by[x.clientId] && !x.threadId && x.type !== 'like') by[x.clientId].inter.push(x); });
    const put = (list, key, f, names) => arr(list).forEach(o => { const w = who(f ? f(o) : o, names); if (w) by[w.id][key].push(w.byName ? Object.assign({ byName: true }, o) : o); });
    const members = arr(lsGet('botanica.member.members', [])), memCid = {};
    members.forEach(m => { const w = who(m); if (w){ by[w.id].member = m; memCid[m.id] = w.id; } });
    put(lsGet('botanica.colourref.v1', []), 'colour'); put(lsGet('botanica.tryon.v1', []), 'tryon');
    put((lsGet('botanica.notify.v1', {}) || {}).sent, 'sent', o => ({ clientId: o.cid }));
    put(lsGet('botanica.pay.payments', []), 'pay'); put(lsGet('botanica.member.reviews', []), 'rev');
    const filler = new Set(D.bookings.filter(b => b.sample).map(b => b.id));
    put(arr(lsGet('botanica.fin.inv', [])).filter(i => i.cl && !(i.bk && filler.has(i.bk)) && !/sample/i.test(i.note || '')), 'inv', o => ({ clientId: o.cl }));
    put(D.enrolments, 'enrol', null, true); put(D.models, 'models', null, true);
    put(lsGet('botanica.member.checkouts', []), 'co', o => ({ clientId: o.clientId || (o.notify && o.notify.cid) || memCid[o.memberId], email: o.email, phone: o.phone }));
    // shop orders appear as soon as the shop module writes any key like "botanica.shop.orders"
    try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (/^botanica\.shop\b.*orders/.test(k || '')){ const v = lsGet(k, []); put(Array.isArray(v) ? v : v && v.orders, 'orders', o => Object.assign({ clientId: o.clientId, email: o.email, phone: o.phone }, o.customer || {})); } } } catch (e) {}
    IX = { by, inbox: threads.length > 0 };
  }
  // the diary keeps no history of moves, so a change is noticed by comparing with what was seen last time
  function watchDiary(){
    const next = {};
    D.bookings.filter(b => !b.sample && b.clientId).forEach(b => {
      const n = { d: b.date, t: b.start, s: b.staffId, st: b.status, c: b.clientId }, o = S.snap[b.id]; next[b.id] = n; if (!o) return;
      const sn = id => (D.staff.find(x => x.id === id) || {}).name || 'the team', push = (what, detail) => S.changes.push({ id: uid('ch'), cid: b.clientId, at: Date.now(), what, detail, bid: b.id });
      if (o.d !== n.d || o.t !== n.t) push('Visit moved', `${fmt(o.d)} ${o.t} to ${fmt(n.d)} ${n.t}`);
      if (o.s !== n.s) push('Stylist changed', sn(o.s) + ' to ' + sn(n.s));
      if (o.st !== n.st && n.st === 'cancelled') push('Visit cancelled', `${fmt(n.d)} ${n.t} with ${sn(n.s)}`);
    });
    S.snap = next;
  }
  const WAITS = { dm: 1, comment: 1, review: 1, qa: 1, email: 1 };
  function contactsOf(cid){
    const X = IX.by[cid]; if (!X) return []; const out = [], staff = id => (D.staff.find(s => s.id === id) || {}).name || id;
    const add = o => { const r = S.reasons[o.key]; o.reason = r ? { id: r.id, label: RNAME[r.id], guess: false, by: r.by, ai: r.ai } : (o.reason || reasonOf(o.text, o)); o.chName = CHN[o.ch] || o.ch; o.chIn = ONCH[o.ch] || 'on ' + o.chName; o.text = String(o.text || ''); if (S.handled[o.key]){ o.waiting = false; o.handledBy = S.handled[o.key].by; } out.push(o); };
    X.threads.forEach(t => (t.messages || []).forEach((m, i) => {
      if (m.dir !== 'in') return; const a = t.messages.slice(i + 1).find(x => x.dir === 'out');
      add({ key: 'm:' + m.id, ts: m.ts, ch: t.channel, kind: t.kind, text: m.text, rating: t.rating, answer: a ? { by: staff(a.by) || 'The team', ts: a.ts, text: a.text } : null, waiting: !a && t.status !== 'done' && !!WAITS[t.kind], threadId: t.id, sample: t.sample });
    }));
    S.contacts.filter(k => k.cid === cid && !(k.ib && IX.inbox)).forEach(k => add({ key: 'c:' + k.id, id: k.id, ts: k.at, ch: k.ch, kind: k.kind, text: k.text, rating: k.rating, answer: k.answer, waiting: !k.answer && k.kind !== 'mention', sample: k.sample, logged: k.by }));
    D.bookings.filter(b => b.clientId === cid && !b.sample).forEach(b => { const s = D.services.find(x => x.id === b.serviceId) || {}; const web = b.source === 'online' || !b.source;
      add({ key: 'b:' + b.id, ts: Math.min(Date.now(), noon(b.created || b.date)), day: true, ch: web ? 'web' : b.source === 'phone' ? 'phone' : 'desk', kind: 'booking', text: `Booked ${s.name || 'a visit'} for ${fmt(b.date)} at ${b.start}`, reason: { id: 'booking', label: RNAME.booking, guess: false }, answer: { by: web ? 'Booked online' : 'The desk', ts: 0, auto: true }, waiting: false }); });
    (C ? arr(C.state.events) : []).filter(e => e.clientId === cid && e.source === 'website').forEach(e => add({ key: 'e:' + e.id, ts: Math.min(Date.now(), noon(e.created || today())), day: true, ch: 'web', kind: 'enquiry', text: `${e.title} on ${fmt(e.date, { year: 'numeric' })}`, reason: { id: 'event', label: RNAME.event, guess: false }, answer: null, waiting: true }));
    X.enrol.concat(X.models.map(m => Object.assign({ model: true }, m))).forEach(e => add({ key: 'a:' + e.id, ts: Math.min(Date.now(), noon(e.created || today())), day: true, ch: 'web', kind: 'application', text: e.model ? 'Applied to be a hair model: ' + (e.wants || '') : 'Applied for a course' + (e.message ? ': ' + e.message : ''), reason: { id: 'course', label: RNAME.course, guess: false }, answer: e.status !== 'pending' ? { by: 'The academy', ts: 0, auto: true } : null, waiting: e.status === 'pending', sample: e.sample, byName: e.byName }));
    return out.sort((a, b) => b.ts - a.ts);
  }
  function factsFor(cid){
    if (facts.has(cid)) return facts.get(cid);
    const c = D.clients.find(x => x.id === cid); if (!c) return null;
    const X = IX.by[cid], m = C ? C.metrics(c) : null, t = today(), now = Date.now(), contacts = contactsOf(cid), sig = S.signals.filter(s => s.cid === cid);
    const lastOf = l => l.sort((a, b) => b.ts - a.ts)[0] || null;
    const f = { c, m, contacts };
    f.known = m ? (m.firstV ? daysTo(m.firstV, t) : c.created ? daysTo(c.created, t) : null) : null;
    f.missed12 = m ? m.all.filter(v => v.status === 'no-show' && v.date >= addDays(t, -365)).length : 0;
    // a person can also put "complaint" on a contact by hand; closing it means answering AND marking it sorted
    f.issue = contacts.find(k => k.reason.id === 'complaint' && !S.handled[k.key] && now - k.ts < 120 * DAY && !(k.threadId && (X.threads.find(x => x.id === k.threadId) || {}).status === 'done')) || null;
    f.tryon = lastOf(X.tryon.map(r => ({ key: 't:' + r.id, ts: tsOf(r.created), shade: r.profileName || r.shadeName })).concat(sig.filter(s => s.type === 'tryon').map(s => ({ key: 's:' + s.id, ts: s.at, shade: s.shade, sample: true }))));
    f.left = lastOf(X.co.filter(r => r.status === 'abandoned' && !r.recovered).map(r => ({ key: 'o:' + r.id, ts: tsOf(r.abandonedAt || r.started), what: 'the ' + (r.notify && r.notify.what || r.kind || 'booking') + ' step' })).concat(sig.filter(s => s.type === 'left').map(s => ({ key: 's:' + s.id, ts: s.at, what: s.what, sample: true }))));
    const pv = X.pay.find(p => p.purpose === 'voucher' && p.status === 'paid'), sv = sig.find(s => s.type === 'voucher');
    f.voucher = pv ? { key: 'p:' + pv.id, amount: pv.amount } : sv ? { key: 's:' + sv.id, amount: sv.amount, sample: true } : null;
    const ap = contacts.find(k => k.kind === 'application'); f.academy = ap ? { key: ap.key, ts: ap.ts, what: /model/.test(ap.text) ? 'applied as a model' : 'applied for a course' } : null;
    f.event = null;
    if (C){ const ev = arr(C.state.occasions).filter(o => o.clientId === cid && (o.type === 'wedding' || o.type === 'debs') && o.date >= t).map(o => ({ key: 'x:' + o.id, date: o.date, label: o.type === 'debs' ? 'Debs' : 'Wedding' })).concat(arr(C.state.events).filter(e => e.clientId === cid && e.date >= t).map(e => ({ key: 'e:' + e.id, date: e.date, label: e.title }))).sort((a, b) => a.date < b.date ? -1 : 1)[0]; if (ev) f.event = ev; }
    facts.set(cid, f); return f;
  }
  function test(c, f){
    const F = FIELDS[c.f]; if (!F) return { ok: false };
    const v = F.get(f, c); let ok = false;
    if (F.kind === 'num'){ if (v == null) return { ok: false }; ok = c.op === '<=' ? v <= +c.v : v >= +c.v; }
    else if (F.kind === 'yes') ok = (c.v !== 'no') === !!v;
    else if (F.kind === 'cat') ok = !!v && String(c.v).split(',').map(s => s.trim()).includes(v);
    else if (F.kind === 'days'){ if (!v) return { ok: false }; ok = v.date ? daysTo(today(), v.date) <= +c.days : (Date.now() - v.ts) <= +c.days * DAY; }
    else ok = !!v;
    return { ok, why: ok ? F.say(v, c) : '', sig: ok && F.sig ? F.sig(v) : '' };
  }
  function runRule(r, f){
    if (!r.conds.length) return null;
    const res = r.conds.map(c => test(c, f)), hit = res.filter(x => x.ok);
    if (r.match === 'any' ? !hit.length : hit.length < res.length) return null;
    return { id: r.labelId, rule: r.id, why: hit.map(x => x.why).filter(Boolean).join(', '), sig: hit.map(x => x.sig).filter(Boolean).join('+') };
  }
  function autoFor(f){
    const out = []; S.rules.filter(r => r.on && S.defs.some(d => d.id === r.labelId && !d.retired)).forEach(r => { const h = runRule(r, f); if (h && !out.some(o => o.id === h.id)) out.push(h); });
    return out;
  }
  function recompute(only){
    if (!C || !D) return;
    const firstRun = !S.autoAt;
    (only || D.clients.map(c => c.id)).forEach(cid => {
      const f = factsFor(cid); if (!f || f.c.erased) return; const next = autoFor(f), prev = S.auto[cid] || [];
      if (!firstRun){
        next.filter(n => !prev.some(p => p.id === n.id)).forEach(n => S.log.unshift({ id: uid('g'), at: Date.now(), by: 'Rule', cid, what: 'Label on', detail: (def(n.id) || {}).name + ', because ' + n.why }));
        prev.filter(p => !next.some(n => n.id === p.id) && def(p.id)).forEach(p => S.log.unshift({ id: uid('g'), at: Date.now(), by: 'Rule', cid, what: 'Label off', detail: def(p.id).name + ': no longer fits the rule' }));
      }
      S.auto[cid] = next;
    });
    S.autoAt = Date.now();
  }
  const def = id => S.defs.find(d => d.id === id);
  const group = id => GROUPS.find(g => g.id === id) || GROUPS[0];

  /* ---------------- load ---------------- */
  // Records of people who are gone from the client list go too. Only in the demo store: live, the database cascades.
  function prune(){
    if (!D.clients.length || (window.SBAPI && window.SBAPI.mode !== 'demo')) return;
    const live = new Set(D.clients.filter(c => !c.erased).map(c => c.id)), dead = new Set();
    ['manual', 'hide', 'auto', 'dismissed'].forEach(k => Object.keys(S[k]).forEach(id => { if (!live.has(id)) dead.add(id); }));
    ['notes', 'contacts', 'signals', 'follow', 'log', 'seen', 'changes'].forEach(k => S[k].forEach(x => { if (x.cid && !live.has(x.cid)) dead.add(x.cid); }));
    dead.forEach(wipe);
  }
  function wipe(cid){
    S.contacts.filter(k => k.cid === cid).forEach(k => { delete S.reasons['c:' + k.id]; delete S.handled['c:' + k.id]; });
    if (IX && IX.by[cid]) contactsOf(cid).forEach(k => { delete S.reasons[k.key]; delete S.handled[k.key]; });
    ['manual', 'hide', 'auto', 'dismissed'].forEach(k => { delete S[k][cid]; });
    ['notes', 'contacts', 'signals', 'follow', 'log', 'seen', 'changes'].forEach(k => { S[k] = S[k].filter(x => x.cid !== cid); });
    Object.keys(S.snap).forEach(b => { if (S.snap[b].c === cid) delete S.snap[b]; });
    facts.delete(cid);
  }
  function endDates(){
    const t = today(); Object.keys(S.manual).forEach(cid => { S.manual[cid] = S.manual[cid].filter(x => { if (!x.until || x.until >= t) return true; S.log.unshift({ id: uid('g'), at: Date.now(), by: 'End date', cid, what: 'Label off', detail: (def(x.id) || {}).name + ' ended on ' + fmt(x.until) }); return false; }); });
  }
  let readyP = null;
  // o: { D, tools } from mod-crm.js so nothing is loaded twice
  async function refresh(o){
    const api = window.SBAPI; if (!api) return false;
    S = load(); D = (o && o.D) || await api.snapshot(); C = (o && o.tools) || null;
    if (!C && window.BotanicaCRM){ try { C = await window.BotanicaCRM.tools(); } catch (e) { C = null; } }
    const r = RL(), me0 = r && r.scopeStaffId();
    own = me0 ? new Set(D.bookings.filter(b => b.staffId === me0).map(b => b.clientId).concat(C ? arr(C.state.visits).filter(v => v.staffId === me0).map(v => v.clientId) : [])) : null;
    facts = new Map(); if (!S.seeded) seedSample();
    index(); prune(); endDates(); watchDiary(); recompute(); save();
    return true;
  }
  const ready = () => readyP || (readyP = refresh());

  /* ---------------- labels ---------------- */
  function resolve(cid){
    const t = today(), man = (S.manual[cid] || []).filter(x => def(x.id) && !def(x.id).retired && (!x.until || x.until >= t)), hid = S.hide[cid] || {};
    const oneTaken = new Set(man.map(x => def(x.id).group).filter(g => group(g).one)), out = man.map(x => ({ x, auto: false }));
    (S.auto[cid] || []).forEach(a => { const d = def(a.id); if (!d || d.retired || man.some(x => x.id === a.id)) return; if (hid[a.id] && hid[a.id].sig === a.sig) return; if (group(d.group).one){ if (oneTaken.has(d.group)) return; oneTaken.add(d.group); } out.push({ x: a, auto: true }); });
    const gi = g => GROUPS.findIndex(q => q.id === g), di = id => S.defs.findIndex(d => d.id === id);
    return out.map(({ x, auto }) => { const d = def(x.id); return { id: d.id, name: d.name, tone: d.tone, mark: d.mark, group: d.group, desc: d.desc, source: auto ? 'auto' : 'manual', why: auto ? x.why : 'Added by ' + x.by + ' on ' + fmt(iso(new Date(x.at))), until: x.until || '', by: x.by || 'Rule', at: x.at || S.autoAt }; }).sort((a, b) => gi(a.group) - gi(b.group) || di(a.id) - di(b.id));
  }
  const forClient = cid => D && canSee(cid) ? resolve(cid) : [];
  const switchedOff = cid => !canSee(cid) ? [] : Object.keys(S.hide[cid] || {}).filter(id => def(id) && (S.auto[cid] || []).some(a => a.id === id && a.sig === S.hide[cid][id].sig)).map(id => Object.assign({ id, name: def(id).name }, S.hide[cid][id]));
  const NO = { ok: false, n: 0, reason: 'Your role can look at labels but not change them.' };
  const ids = c => (Array.isArray(c) ? c : [c]).filter(canSee);
  function add(cids, id, o){
    if (!canEdit()) return NO; const d = def(id); if (!d || d.retired) return { ok: false, n: 0, reason: 'That label no longer exists.' };
    const until = (o && o.until) || ''; if (until && until < today()) return { ok: false, n: 0, reason: 'The end date has passed.' };
    let n = 0; ids(cids).forEach(cid => {
      const l = S.manual[cid] = S.manual[cid] || [], cur = l.find(x => x.id === id);
      if (S.hide[cid]) delete S.hide[cid][id];
      if (cur){ if (cur.until !== until){ cur.until = until; n++; } return; }
      if (group(d.group).one) S.manual[cid] = l.filter(x => (def(x.id) || {}).group !== d.group);
      S.manual[cid].push({ id, at: Date.now(), by: me().name, until }); n++; record(cid, 'Label added', d.name + (until ? ' until ' + fmt(until) : ''));
    });
    save(); tell('add'); return { ok: true, n };
  }
  function remove(cids, id){
    if (!canEdit()) return NO; const d = def(id) || { name: id }; let n = 0;
    ids(cids).forEach(cid => {
      const had = (S.manual[cid] || []).some(x => x.id === id), a = (S.auto[cid] || []).find(x => x.id === id); if (!had && !a) return;
      S.manual[cid] = (S.manual[cid] || []).filter(x => x.id !== id);
      if (a) (S.hide[cid] = S.hide[cid] || {})[id] = { sig: a.sig, at: Date.now(), by: me().name };
      n++; record(cid, 'Label removed', d.name);
    });
    save(); tell('remove'); return { ok: true, n };
  }
  function restore(cid, id){ if (!canEdit() || !canSee(cid)) return NO; if (S.hide[cid]) delete S.hide[cid][id]; record(cid, 'Label back to automatic', (def(id) || {}).name); save(); tell('restore'); return { ok: true, n: 1 }; }
  function define(o){
    if (!canEdit()) return NO; const k = checkName(o.name, o.id); if (!k.ok) return k;
    const dd = checkText(o.desc || ''); if (!dd.ok) return dd;
    const row = { name: String(o.name).trim(), group: GROUPS.some(g => g.id === o.group) ? o.group : 'interest', tone: TONES[o.tone] ? o.tone : 'sage', mark: MARKS[o.mark] ? o.mark : '', desc: String(o.desc || '').trim().slice(0, 120) };
    let d = o.id && def(o.id); if (d) Object.assign(d, row); else { d = Object.assign({ id: uid('l') }, row); S.defs.push(d); }
    const r = RL(); if (r) r.log('Label saved', d.name); save(); tell('define'); return { ok: true, label: clone(d) };
  }
  function retire(id){ if (!canEdit()) return NO; const d = def(id); if (!d) return NO; d.retired = true; S.rules.forEach(r => { if (r.labelId === id) r.on = false; }); Object.keys(S.manual).forEach(c => { S.manual[c] = S.manual[c].filter(x => x.id !== id); }); const r = RL(); if (r) r.log('Label retired', d.name); if (C) recompute(); save(); tell('retire'); return { ok: true }; }
  const rules = () => clone(S.rules);
  rules.fields = () => Object.keys(FIELDS).map(id => ({ id, label: FIELDS[id].label, kind: FIELDS[id].kind }));
  rules.save = r => {
    if (!canEdit()) return NO; if (!def(r.labelId)) return { ok: false, reason: 'Choose a label.' };
    const conds = arr(r.conds).filter(c => FIELDS[c.f]).map(c => { const k = FIELDS[c.f].kind, o = { f: c.f }; if (k === 'num'){ o.op = c.op === '<=' ? '<=' : '>='; o.v = Math.max(0, +c.v || 0); } else if (k === 'days') o.days = Math.max(1, +c.days || 30); else o.v = String(c.v || (k === 'yes' ? 'yes' : '')).trim(); if (k === 'asked' || k === 'says') o.days = Math.max(1, +c.days || 30); return o; });
    if (!conds.length) return { ok: false, reason: 'Add at least one condition.' };
    if (conds.some(c => FIELDS[c.f].kind === 'says' && !c.v)) return { ok: false, reason: 'Type the words to look for.' };
    const bad = conds.filter(c => c.f === 'says').map(c => checkText(c.v)).find(x => !x.ok); if (bad) return bad; // a word search must not become a way round the wording rules
    const row = { labelId: r.labelId, match: r.match === 'any' ? 'any' : 'all', on: r.on !== false, conds }; let x = r.id && S.rules.find(q => q.id === r.id);
    if (x) Object.assign(x, row); else { x = Object.assign({ id: uid('r') }, row); S.rules.push(x); }
    const l = RL(); if (l) l.log('Label rule saved', def(r.labelId).name); recompute(); save(); tell('rules'); return { ok: true, rule: clone(x) };
  };
  rules.toggle = (id, on) => { if (!canEdit()) return NO; const x = S.rules.find(q => q.id === id); if (!x) return NO; x.on = !!on; const l = RL(); if (l) l.log('Label rule ' + (on ? 'on' : 'off'), (def(x.labelId) || {}).name); recompute(); save(); tell('rules'); return { ok: true }; };
  rules.remove = id => { if (!canEdit()) return NO; S.rules = S.rules.filter(q => q.id !== id); recompute(); save(); tell('rules'); return { ok: true }; };
  rules.reset = () => { if (!canEdit()) return NO; S.rules = clone(RULES).concat(S.rules.filter(r => !r.builtin)); recompute(); save(); tell('rules'); return { ok: true }; };
  const SAYN = { visits12: 'visits in the last 12 months', visits: 'visits in total', spend: 'euro spent in total', known: 'days since the first visit', since: 'days since the last visit', overdue: 'days past the usual return', missed12: 'missed visits in 12 months', referrals: 'friends referred' };
  const SAYY = { booked: ['a visit is booked', 'nothing is booked'], openIssue: ['a complaint is not closed', 'no complaint is open'], referred: ['they came with a referral code', 'they came without a code'], voucher: ['they hold a voucher', 'they hold no voucher'], academy: ['they applied for a course or as a model', 'they did not apply for a course'], member: ['they are in the Gloss Club', 'they are not in the Gloss Club'] };
  const SAYD = { tryon: n => `they tried colours in the last ${n} days`, left: n => `they left a booking unfinished in the last ${n} days`, eventIn: n => `a debs or wedding is within ${n} days` };
  rules.say = r => r.conds.map(c => { const F = FIELDS[c.f]; if (!F) return ''; return F.kind === 'num' ? `there are at ${c.op === '<=' ? 'most' : 'least'} ${c.v} ${SAYN[c.f]}` : F.kind === 'yes' ? SAYY[c.f][c.v === 'no' ? 1 : 0] : F.kind === 'days' ? SAYD[c.f](c.days) : F.kind === 'cat' ? 'they mostly come for ' + catLabel(c.v) : F.kind === 'asked' ? `they got in touch about "${(RNAME[c.v] || c.v).toLowerCase()}" in the last ${c.days} days` : `a message says "${c.v}" in the last ${c.days} days`; }).join(r.match === 'any' ? ', or ' : ', and ');

  /* ---------------- notes, contacts, follow-ups ---------------- */
  const gate = cid => canEdit() && canSee(cid);
  function addNote(cid, text, o){ if (!gate(cid)) return NO; text = String(text || '').trim(); if (!text) return { ok: false, reason: 'Write the note first.' };
    const k = checkNote(text); if (!k.ok && (k.kind === 'rude' || !(o && o.sure))) return Object.assign({ canForce: k.kind !== 'rude' }, k);
    const n = { id: uid('nt'), cid, text: text.slice(0, 1000), at: Date.now(), by: me().name, pin: !!(o && o.pin) }; S.notes.push(n); record(cid, 'Note added'); save(); tell('note'); return { ok: true, note: n }; }
  function pinNote(id, on){ const n = S.notes.find(x => x.id === id); if (!n || !gate(n.cid)) return NO; n.pin = !!on; save(); tell('note'); return { ok: true }; }
  function removeNote(id){ const n = S.notes.find(x => x.id === id); if (!n || !gate(n.cid)) return NO; S.notes = S.notes.filter(x => x.id !== id); record(n.cid, 'Note deleted'); save(); tell('note'); return { ok: true }; }
  function addContact(cid, o){ if (!gate(cid)) return NO; const text = String(o.text || '').trim(); if (!text) return { ok: false, reason: 'Write what was said.' };
    const k = checkNote(text, true); if (!k.ok && !o.sure) return Object.assign({ canForce: k.kind !== 'rude' }, k);
    const c = { id: uid('ct'), cid, ch: CHN[o.ch] ? o.ch : 'other', kind: o.ch === 'phone' ? 'call' : o.ch === 'desk' ? 'walk-in' : 'dm', text: text.slice(0, 1000), at: Date.now(), by: me().name, answer: o.answered === false ? null : { by: me().name, ts: Date.now(), text: '' } }; S.contacts.push(c);
    if (o.reason) S.reasons['c:' + c.id] = { id: o.reason, by: me().name, at: Date.now() };
    record(cid, 'Contact logged', CHN[c.ch]); facts.delete(cid); recompute([cid]); save(); tell('contact'); return { ok: true, contact: c }; }
  function setReason(cid, key, id, o){ if (!gate(cid) || !RNAME[id]) return NO; S.reasons[key] = { id, by: (o && o.ai) ? 'Salon AI' : me().name, at: Date.now(), ai: !!(o && o.ai) }; if (!(o && o.ai)) record(cid, 'Reason set', RNAME[id]); facts.delete(cid); recompute([cid]); save(); tell('reason'); return { ok: true }; }
  function markHandled(cid, key){ if (!gate(cid)) return NO; S.handled[key] = { by: me().name, at: Date.now() }; record(cid, 'Marked as sorted'); facts.delete(cid); recompute([cid]); save(); tell('handled'); return { ok: true }; }
  function addFollowUp(cid, text, due, o){ if (!gate(cid)) return NO; text = String(text || '').trim(); if (!text) return { ok: false, reason: 'Write what to do.' }; if (!due) return { ok: false, reason: 'Pick a day.' }; const k = checkNote(text); if (!k.ok && (k.kind === 'rude' || !(o && o.sure))) return Object.assign({ canForce: k.kind !== 'rude' }, k);
    const f = { id: uid('fu'), cid, text: text.slice(0, 300), due, at: Date.now(), by: me().name, done: false, sig: (o && o.sig) || '' }; S.follow.push(f); record(cid, 'Follow-up set', fmt(due)); save(); tell('follow'); return { ok: true, follow: f }; }
  function doneFollowUp(id, done){ const f = S.follow.find(x => x.id === id); if (!f || !gate(f.cid)) return NO; f.done = done !== false; f.doneAt = Date.now(); f.doneBy = me().name; record(f.cid, f.done ? 'Follow-up done' : 'Follow-up reopened'); save(); tell('follow'); return { ok: true }; }
  const followUps = o => S.follow.filter(f => canSee(f.cid) && (!o || !o.cid || f.cid === o.cid) && (o && o.all || !f.done)).sort((a, b) => a.due < b.due ? -1 : 1).map(f => Object.assign({ late: !f.done && f.due < today(), dueToday: !f.done && f.due === today() }, f));
  const dismiss = (cid, sig) => { if (!gate(cid)) return NO; (S.dismissed[cid] = S.dismissed[cid] || {})[sig] = Date.now(); record(cid, 'Suggestion dismissed'); save(); tell('suggest'); return { ok: true }; };

  /* ---------------- at a glance ---------------- */
  const say = k => `${k.reason.label.toLowerCase()}, ${k.chIn}`;
  function minPrice(cat){ const p = D.services.filter(s => s.cat === cat && s.bookable !== false && s.price != null).map(s => s.price); return p.length ? '€' + Math.min(...p).toFixed(2) : ''; }
  const ABOUT = { booking: 'a booking', price: 'the price', change: 'moving the visit', late: 'running late', passport: 'the patch test', voucher: 'a gift voucher', event: 'the debs or wedding', course: 'the course or model application', colour: 'the colour question', product: 'the product', thanks: 'the kind words', question: 'the question' };
  function suggestions(f){
    const m = f.m, c = f.c, n = first(c.name), out = [], t = today(), up = m && m.upcoming, st = (m && m.favStylist) || 'the team', ago = k => fmt(iso(new Date(k.ts)));
    const push = (id, sig, text, why, o) => out.push(Object.assign({ id, sig: id + ':' + sig, text, why, due: t, draft: '' }, o || {}));
    if (f.issue) push('issue', f.issue.key, `Call ${n} and put it right`, `From ${ago(f.issue)}: "${f.issue.text.slice(0, 90)}"`, { draft: `Hi ${n}, thank you for telling us. I'm sorry it wasn't right. When would suit you for a quick call, so we can sort it out?` });
    const w = f.contacts.find(k => k.waiting && k !== f.issue && k.reason.id !== 'complaint');
    if (w){ const cat = /balayage|blonde|highlight|foil|face.?fram/i.test(w.text) ? 'balayage' : /cut|trim|fringe/i.test(w.text) ? 'cutting' : /blow|curl|upstyle|bridal|debs|wedding/i.test(w.text) ? 'styling' : /tint|root|colou?r|copper|gloss|toner/i.test(w.text) ? 'colour' : '', p = w.reason.id === 'price' && cat ? minPrice(cat) : '';
      const D1 = { price: p ? `Hi ${n}, our ${CATN[cat]} services start from ${p}. The final price depends on your length and the look you want, and ${st} will tell you before starting. Shall I find you a time?` : `Hi ${n}, thanks for asking. Tell me which service you have in mind and I'll send the from price and a few free times.`, booking: `Hi ${n}, thanks for getting in touch. Which days suit you best? I'll send you the free times${m && m.favStylist ? ' with ' + st : ''}.`, change: `Hi ${n}, no problem. Which day would suit you instead? I'll check what's free.`, event: `Hi ${n}, congratulations! Tell me the date and the look you have in mind, and we'll find a time for a trial.` };
      push('reply', w.key, `Answer ${n} about ${ABOUT[w.reason.id] || 'the message'}`, `Waiting since ${ago(w)}, ${w.chIn}.`, { href: w.threadId ? 'inbox.html#thread=' + encodeURIComponent(w.threadId) : '', draft: D1[w.reason.id] || '' }); }
    if (up && m.patchDue && ['colour', 'balayage'].includes((D.services.find(s => s.id === up.serviceId) || {}).cat)) push('passport', up.id, `Check the hair passport before ${fmt(up.date)}`, 'Colour is booked and the passport needs a look first.', { jump: '#ppForm' });
    if (f.left && !up && Date.now() - f.left.ts < 14 * DAY) push('left', f.left.key, `Help ${n} finish the booking`, `Stopped at ${f.left.what || 'the booking'} on ${ago(f.left)}.`, { marketing: true, draft: `Hi ${n}, I saw you were looking at a time with us. Nothing is held yet. Would you like me to book it for you?` });
    const pr = f.contacts.find(k => k.reason.id === 'price' && !k.waiting && Date.now() - k.ts < 30 * DAY); if (pr && !up) push('price', pr.key, `Send ${n} two free times`, `Asked about price on ${ago(pr)}, nothing booked since.`, { marketing: true, draft: `Hi ${n}, you asked about prices the other day. If you'd like to go ahead, tell me which days suit and I'll send two free times.` });
    if (f.tryon && !up && Date.now() - f.tryon.ts < 60 * DAY) push('tryon', f.tryon.key, `Offer ${n} a colour consultation`, `Tried ${f.tryon.shade || 'shades'} on ${ago(f.tryon)}, nothing booked since.`, { marketing: true, draft: `Hi ${n}, I saw you tried ${f.tryon.shade || 'a few shades'} on our site. Would you like to come in and talk it through? We'll look at your hair in daylight and tell you honestly if it would suit.` });
    if (m && m.overdue && !up) push('due', String(m.nextExpected), `Invite ${n} back for ${(m.favService || 'the next visit').split(',')[0].toLowerCase()}`, `Usually comes every ${m.avgDays || '?'} days, now ${m.overdueDays} days past that.`, { marketing: true, draft: `Hi ${n}, it's been a little while. ${m.favStylist ? st + ' has some free times' : 'We have some free times'} over the next couple of weeks. Would you like one?` });
    if (f.event && daysTo(t, f.event.date) < 90) push('event', f.event.key, `Check the trial and times for ${n}'s ${/debs/i.test(f.event.label) ? 'debs' : 'big day'}`, `${f.event.label} on ${fmt(f.event.date, { year: 'numeric' })}.`, { href: 'crm.html#events' });
    const lv = m && m.all[m.all.length - 1]; if (lv && lv.status === 'no-show' && !up) push('missed', lv.id, `Offer ${n} another time`, `Missed the visit on ${fmt(lv.date)}.`, { draft: `Hi ${n}, we missed you on ${fmt(lv.date)} and hope all is well. Would you like another time?` });
    if (f.voucher && !up) push('voucher', f.voucher.key, `Remind ${n} about the voucher`, 'There is a voucher to use and nothing booked.', { marketing: true, draft: `Hi ${n}, you still have a voucher to use with us. Tell me what you'd like and I'll find a time.` });
    const dm = S.dismissed[c.id] || {}, open = S.follow.filter(x => x.cid === c.id);
    return out.filter(s => !dm[s.sig] && !open.some(x => x.sig === s.sig)).map(s => Object.assign(s, { noConsent: !!s.marketing && !consent(c) }));
  }
  function consent(c){ const n = (lsGet('botanica.notify.v1', {}) || {}).consent || {}; const k = n[c.id]; return k && k.marketing != null ? !!k.marketing : !!c.marketing; }
  function glance(cid){
    if (!D || !canSee(cid)) return null; const f = factsFor(cid); if (!f) return null;
    const last = f.contacts[0] || null, tl = timeline(cid), did = tl.find(x => x.act) || null, waits = [];
    f.contacts.filter(k => k.waiting).slice(0, 3).forEach(k => waits.push({ key: k.key, text: `Reply needed: ${say(k)}`, ts: k.ts, href: k.threadId ? 'inbox.html#thread=' + encodeURIComponent(k.threadId) : '', can: true }));
    if (f.issue && !f.issue.waiting) waits.push({ key: f.issue.key, text: 'Complaint to close, ' + f.issue.chIn, ts: f.issue.ts, href: '', can: true });
    followUps({ cid }).filter(x => x.late || x.dueToday).forEach(x => waits.push({ fid: x.id, text: x.text, ts: noon(x.due), late: x.late }));
    if (C) arr(C.state.waitlist).filter(w => w.clientId === cid && w.status === 'offered').forEach(w => waits.push({ text: 'Waitlist offer to confirm for ' + fmt(w.offer.date) + ' ' + w.offer.start, ts: tsOf(w.offer.at), href: '#waitlist' }));
    const sg = suggestions(f);
    return { last, did, waiting: waits, next: f.m ? f.m.upcoming : null, event: f.event, suggest: sg[0] || null, more: Math.max(0, sg.length - 1) };
  }
  // The salon's own AI, only when the owner connected it and pressed the button. The answer still shows as a guess until someone confirms it.
  const aiOn = () => { const A = window.BotanicaAI; try { return !!(A && A.settings().mode === 'live'); } catch (e) { return false; } };
  async function askAI(cid, key){
    if (!gate(cid) || !aiOn()) return NO; const k = contactsOf(cid).find(x => x.key === key); if (!k) return NO;
    const A = window.BotanicaAI, task = A.TASKS.contact_reason ? 'contact_reason' : 'client_summary';
    const r = await A.run(task, { instruction: 'Choose the one id that best says why the client wrote. Answer with the id only.', ids: REASONS.map(x => x[0]), message: k.text }, { clientId: cid, source: 'crm' });
    const id = REASONS.map(x => x[0]).find(x => new RegExp('\\b' + x + '\\b', 'i').test(r.text || '')); if (!id) return { ok: false, reason: 'The AI gave no clear answer. The guess stays.' };
    return setReason(cid, key, id, { ai: true });
  }

  /* ---------------- timeline ---------------- */
  // the same rule as perms() in colour-memory.js: who may read a formula
  function seeFormula(cid){ const R = RL(); if (!R) return true; const view = R.can('clients', 'view') && canSee(cid); return !!(view && (R.can('clients', 'edit') || R.scopeStaffId())); }
  const TYPES = [['all', 'Everything'], ['visit', 'Visits'], ['msg', 'Messages'], ['colour', 'Colour'], ['money', 'Money'], ['sent', 'Sent by us'], ['notes', 'Notes and labels']];
  function timeline(cid){
    if (!D || !canSee(cid)) return []; const f = factsFor(cid); if (!f) return [];
    const X = IX.by[cid], out = [], t = today(), svc = id => (D.services.find(s => s.id === id) || {}).name || 'Visit', st = id => (D.staff.find(s => s.id === id) || {}).name || '', seeMsg = can('inbox') || !RL(), seePay = can('payments') || can('finance');
    const add = (type, ts, title, text, o) => { if (ts) out.push(Object.assign({ key: type + ':' + ts + ':' + out.length, type, ts, title, text: text || '' }, o || {})); };
    if (f.m) f.m.all.forEach(v => add('visit', noon(v.date), v.status === 'no-show' ? 'Missed a visit' : svc(v.serviceId), v.status === 'no-show' ? svc(v.serviceId) + ' with ' + st(v.staffId) : 'with ' + st(v.staffId) + (v.price != null ? ', from €' + Number(v.price).toFixed(2) : ''), { day: true, act: true, mark: v.status === 'no-show' ? 'clock' : 'leaf', sample: v.sample, href: v.src === 'diary' ? 'dashboard.html#calendar' : '', link: 'Diary' }));
    D.bookings.filter(b => b.clientId === cid && !b.sample).forEach(b => { if (b.status === 'cancelled') add('visit', noon(b.date), 'Visit cancelled', svc(b.serviceId) + ' with ' + st(b.staffId), { day: true, act: true, mark: 'clock', href: 'dashboard.html#calendar', link: 'Diary' }); else if (b.date >= t && b.status !== 'done') add('visit', noon(b.date), 'Booked: ' + svc(b.serviceId), b.start + ' with ' + st(b.staffId), { day: true, ahead: b.date > t, mark: 'leaf', href: 'dashboard.html#calendar', link: 'Diary' }); });
    S.changes.filter(x => x.cid === cid).forEach(x => add('visit', x.at, x.what, x.detail, { act: true, mark: 'clock', href: 'dashboard.html#calendar', link: 'Diary' }));
    f.contacts.forEach(k => { const link = k.threadId ? { href: 'inbox.html#thread=' + encodeURIComponent(k.threadId), link: 'Open in inbox' } : k.kind === 'application' ? { href: 'dashboard.html#courses', link: 'Courses' } : k.kind === 'enquiry' ? { href: '#events', link: 'Debs and weddings' } : k.kind === 'booking' ? { href: 'dashboard.html#calendar', link: 'Diary' } : {};
      add('msg', k.ts, k.kind === 'review' ? `Google review${k.rating ? ', ' + k.rating + ' stars' : ''}` : k.kind === 'booking' ? 'Booked ' + (k.ch === 'web' ? 'online' : k.ch === 'phone' ? 'by phone' : 'at the desk') : k.kind === 'call' ? 'Phone call' : k.kind === 'walk-in' ? 'Came to the desk' : k.kind === 'application' || k.kind === 'enquiry' ? k.reason.label : (k.kind === 'comment' ? 'Comment on ' : k.kind === 'mention' ? 'Mentioned us on ' : 'Message ') + (k.kind === 'comment' || k.kind === 'mention' ? k.chName : k.chIn), seeMsg || k.logged ? k.text : 'Your role does not include reading messages.',
        Object.assign({ act: ['booking', 'application', 'enquiry', 'review'].includes(k.kind), day: k.day, mark: k.kind === 'call' ? 'phone' : k.kind === 'application' ? 'cap' : 'chat', reason: k.reason, ckey: k.key, waiting: k.waiting, who: k.answer && k.kind !== 'booking' ? 'Answered by ' + k.answer.by : k.handledBy ? 'Sorted by ' + k.handledBy : '', sample: k.sample, byName: k.byName }, link)); });
    X.threads.forEach(h => (h.messages || []).filter(m => m.dir === 'out').forEach(m => add('sent', m.ts, 'We answered ' + (ONCH[h.channel] || 'on ' + CHN[h.channel]), seeMsg ? m.text : '', { mark: 'chat', who: st(m.by) || m.by, sample: h.sample, href: 'inbox.html#thread=' + encodeURIComponent(h.id), link: 'Open in inbox' })));
    X.inter.forEach(x => add('msg', x.ts, x.type === 'mention' ? 'Mentioned us on ' + CHN[x.channel] : x.type === 'review' ? 'Left a Google review' : 'Commented on ' + CHN[x.channel], '', { act: true, mark: 'heart', href: 'inbox.html', link: 'Inbox' }));
    X.tryon.forEach(r => add('colour', tsOf(r.created), 'Tried colours online', `${r.profileName || ''}${r.shadeName ? ', last shade ' + r.shadeName : ''}${arr(r.tried).length > 1 ? ', ' + r.tried.length + ' shades in all' : ''}`, { act: true, mark: 'eye', hex: r.shadeHex, jump: 'tryon', link: 'See the details' }));
    S.signals.filter(s => s.cid === cid).forEach(s => add(s.type === 'tryon' ? 'colour' : s.type === 'voucher' ? 'money' : 'visit', s.at, { tryon: 'Tried colours online', left: 'Started a booking and stopped', voucher: 'Received a gift voucher' }[s.type], s.shade || s.what || (seePay && s.amount ? '€' + s.amount : ''), { act: s.type !== 'voucher', mark: { tryon: 'eye', left: 'cart', voucher: 'ticket' }[s.type], sample: true }));
    X.co.filter(r => r.status === 'abandoned').forEach(r => add('visit', tsOf(r.abandonedAt || r.started), 'Started a ' + (r.notify && r.notify.what || r.kind) + ' and stopped', (r.notify && r.notify.service || '') + (r.recovered ? ' (finished later)' : ''), { act: true, mark: 'cart', href: 'members.html', link: 'Members' }));
    X.colour.forEach(r => add('colour', tsOf(r.created), 'Sent a colour idea', [r.tone, r.desc || arr(r.chips).join(', '), arr(r.photos).length ? plural(r.photos.length, 'photo') : ''].filter(Boolean).join('. '), { act: true, day: !/T/.test(r.created || ''), mark: 'drop', jump: 'colour', link: 'See the photos' }));
    if (f.m) f.m.passport.filter(p => !p.sample).forEach(p => add('colour', noon(p.date), seeFormula(cid) ? 'Colour formula added' : 'Colour visit recorded', seeFormula(cid) ? p.formula : '', { day: true, mark: 'drop', jump: 'passport', link: 'Hair passport' }));
    X.sent.forEach(s => add('sent', tsOf(s.at), s.label || 'Message', s.text, { mark: 'chat', who: 'by ' + (CHN[s.channel] || s.channel), href: 'notify.html', link: 'Notifications' }));
    if (C) arr(C.state.outbox).filter(n => n.clientId === cid).forEach(n => add('sent', tsOf(n.at), 'Waitlist offer ' + (n.status === 'draft' ? 'drafted' : 'sent'), n.text, { mark: 'chat', href: '#waitlist', link: 'Waitlist' }));
    if (seePay){
      X.pay.forEach(p => add('money', tsOf(p.created || p.at || p.ts || p.d), ({ voucher: 'Bought a gift voucher', deposit: 'Paid a deposit', membership: 'Gloss Club payment' }[p.purpose] || 'Payment') + (p.status === 'refunded' ? ' (refunded)' : p.status === 'paid' ? '' : ' (' + String(p.status).replace(/_/g, ' ') + ')'), '€' + Number(p.amount || 0).toFixed(2) + (p.ref ? ', ' + p.ref : ''), { act: p.status === 'paid', mark: p.purpose === 'voucher' ? 'ticket' : 'euro', sample: p.sample, href: 'payments.html', link: 'Payments' }));
      X.inv.forEach(i => add('money', tsOf(i.d + 'T' + (i.t || '12:00')), 'Paid at the till', i.no + ', €' + arr(i.pay).reduce((s, p) => s + (+p.a || 0), 0).toFixed(2), { act: true, mark: 'euro', href: 'finance.html#invoices', link: 'Invoice' }));
      if (C) arr(C.state.ledger).filter(l => l.clientId === cid).forEach(l => add('money', noon(l.date), l.amount < 0 ? 'Used credit' : 'Credit added', '€' + Math.abs(l.amount) + ', ' + l.note, { day: true, mark: 'euro', href: '#referrals', link: 'Referrals' }));
    }
    X.orders.forEach(o => add('money', tsOf(o.created || o.at || o.ts || o.date), 'Shop order' + (o.status ? ', ' + o.status : ''), arr(o.items || o.lines).map(i => (i.qty > 1 ? i.qty + ' x ' : '') + (i.name || i.title || '')).filter(Boolean).join(', ') + (seePay && o.total != null ? ' (€' + Number(o.total).toFixed(2) + ')' : ''), { act: true, mark: 'cart', sample: o.sample }));
    X.rev.forEach(r => add('msg', tsOf(r.ts || r.created || r.date), 'Rated the visit' + (r.rating || r.stars ? ', ' + (r.rating || r.stars) + ' of 5' : ''), r.text || r.comment || '', { act: true, mark: 'star', sample: r.sample, href: 'members.html', link: 'Reviews' }));
    if (C){
      arr(C.state.referrals).forEach(r => { if (r.referrerId === cid) add('visit', noon(r.date), 'Referred a friend', first(r.newName) + ', ' + r.status, { day: true, act: true, mark: 'heart', sample: r.sample, href: '#referrals', link: 'Referrals' }); else if (r.newClientId === cid) add('visit', noon(r.date), 'Came through a friend', 'Code ' + r.code, { day: true, mark: 'heart', sample: r.sample, href: '#referrals', link: 'Referrals' }); });
      arr(C.state.members).filter(m => m.clientId === cid).forEach(m => add('money', noon(m.started), 'Joined ' + ((arr(C.state.plans).find(p => p.id === m.planId) || {}).name || 'the club'), m.status, { day: true, mark: 'star', sample: m.sample, href: '#club', link: 'Gloss Club' }));
    }
    if (X.member && X.member.created) add('visit', tsOf(X.member.created), 'Opened an account', X.member.source ? 'from ' + X.member.source : '', { act: true, mark: 'leaf', sample: X.member.sample, href: 'members.html', link: 'Members' });
    S.notes.filter(n => n.cid === cid).forEach(n => add('notes', n.at, 'Note', n.text, { mark: 'flag', who: n.by, nid: n.id, pin: n.pin, sample: n.sample }));
    S.follow.filter(x => x.cid === cid && x.done).forEach(x => add('notes', x.doneAt, 'Follow-up done', x.text, { mark: 'clock', who: x.doneBy }));
    S.log.filter(l => l.cid === cid && /^Label/.test(l.what)).forEach(l => add('notes', l.at, l.what, l.detail, { mark: 'star', who: l.by, label: true }));
    (S.manual[cid] || []).filter(x => x.sample && def(x.id)).forEach(x => add('notes', x.at, 'Label added', def(x.id).name, { mark: 'star', who: x.by, sample: true, label: true }));
    return out.sort((a, b) => b.ts - a.ts).map((x, i) => Object.assign(x, { key: 'i' + i }));
  }

  /* ---------------- the client's own copy, and erasing it ---------------- */
  function exportFor(cid, o){
    const self = o && o.self; if (!D || !cid || (!self && !canSee(cid))) return null; const f = factsFor(cid); if (!f) return null;
    const dt = ts => new Date(ts).toISOString();
    return {
      labels: resolve(cid).map(l => ({ label: l.name, meaning: l.desc, added_by: l.source === 'auto' ? 'a rule' : 'a person', why: l.why, ends: l.until || null })),
      notes: S.notes.filter(n => n.cid === cid).map(n => ({ at: dt(n.at), text: n.text })),
      follow_ups: S.follow.filter(n => n.cid === cid).map(n => ({ due: n.due, text: n.text, done: n.done })),
      contacts: f.contacts.map(k => ({ at: dt(k.ts), channel: k.chName, reason: k.reason.label, reason_is_a_guess: k.reason.guess, text: k.text })),
      label_history: S.log.filter(l => l.cid === cid && /^Label/.test(l.what)).map(l => ({ at: dt(l.at), what: l.what, detail: l.detail })),
      history: self ? undefined : timeline(cid).map(x => ({ at: dt(x.ts), what: x.title, detail: x.text, by: x.who || undefined }))
    };
  }
  function eraseFor(cid, o){
    const self = o && o.self; if (!cid || (!self && !(can('clients', 'approve') && canSee(cid)))) return { ok: false, reason: 'Only the owner or a manager can erase this.' };
    wipe(cid); save(); const r = RL(); if (r && !self) r.log('Labels and notes erased', 'record ' + cid); tell('erase'); return { ok: true };
  }
  const access = cid => !canSee(cid) || !can('clients', 'approve') ? [] : S.seen.filter(x => x.cid === cid).map(x => ({ at: x.at, by: x.by, role: x.role, what: 'Opened the record' })).concat(S.log.filter(x => x.cid === cid && x.by !== 'Rule' && x.by !== 'End date').map(x => ({ at: x.at, by: x.by, role: x.role, what: x.what + (x.detail ? ': ' + x.detail : '') }))).sort((a, b) => b.at - a.at).slice(0, 60);

  /* ---------------- chips ---------------- */
  function css(){
    if (document.getElementById('bl-css')) return; const s = document.createElement('style'); s.id = 'bl-css';
    s.textContent = `.bl-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;font:500 12px/1.25 var(--tight,system-ui,sans-serif);border-radius:6px;padding:3px 8px;white-space:nowrap;vertical-align:middle;text-align:left}.bl-chip svg{width:12px;height:12px;flex:none;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}.bl-chip>span{overflow:hidden;text-overflow:ellipsis}.bl-chip small{font:inherit;opacity:.85}.bl-chip.auto{box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 28%,transparent)}.bl-chip button{all:unset;cursor:pointer;display:grid;place-items:center;width:24px;height:24px;margin:-5px -7px -5px -2px;font-size:15px;line-height:1;border-radius:5px}.bl-chip button:hover{background:rgba(0,0,0,.1)}.bl-chip button:focus-visible{outline:2px solid currentColor;outline-offset:-2px}.bl-chips{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;max-width:100%}.bl-more{font:500 12px/1 var(--tight,system-ui,sans-serif);opacity:.8}` +
      Object.keys(TONES).map(k => `.bl-chip.t-${k}{background:${TONES[k][0]};color:${TONES[k][1]}}`).join('');
    document.head.appendChild(s);
  }
  function chip(l, o){
    css(); o = o || {}; const tip = [l.source === 'auto' ? 'Automatic: ' + l.why : l.why, l.until ? 'ends ' + fmt(l.until) : ''].filter(Boolean).join(', ');
    return `<span class="bl-chip t-${esc(TONES[l.tone] ? l.tone : 'sage')} ${l.source === 'auto' ? 'auto' : ''}" data-label="${esc(l.id)}"${tip ? ` title="${esc(tip)}"` : ''}>${markSVG(l.mark)}<span>${esc(l.name)}${l.until && !o.short ? ` <small>until ${esc(fmt(l.until))}</small>` : ''}</span>${o.remove ? `<button type="button" data-act="lb-off" data-label="${esc(l.id)}" aria-label="Remove ${esc(l.name)}">×</button>` : ''}</span>`;
  }
  function chips(cid, o){ o = o || {}; const l = forClient(cid), max = o.max || l.length; return l.length ? `<span class="bl-chips">${l.slice(0, max).map(x => chip(x, { short: true })).join('')}${l.length > max ? `<span class="bl-more" title="${esc(l.slice(max).map(x => x.name).join(', '))}">+${l.length - max}</span>` : ''}</span>` : ''; }
  function counts(){ const o = {}; if (D) D.clients.forEach(c => { if (!c.erased && canSee(c.id)) resolve(c.id).forEach(l => { o[l.id] = (o[l.id] || 0) + 1; }); }); return o; }

  /* ---------------- saved views ---------------- */
  const views = () => clone(S.views);
  views.save = v => { if (!canEdit()) return NO; const n = String(v.name || '').trim(); if (n.length < 2) return { ok: false, reason: 'Give the view a name.' }; const k = checkText(n); if (!k.ok) return k; const row = Object.assign({}, v, { id: uid('v'), name: n.slice(0, 50), builtin: false }); S.views.push(row); save(); return { ok: true, view: row }; };
  views.remove = id => { if (!canEdit()) return NO; S.views = S.views.filter(v => v.id !== id); save(); return { ok: true }; };

  window.BotanicaLabels = {
    version: 1, ready, refresh, GROUPS, TONES, TONE_NAMES, MARK_NAMES, REASONS, TYPES, markSVG,
    list: o => S.defs.filter(d => (o && o.retired) || !d.retired).map(clone), forClient, add, remove, restore, switchedOff, rules, define, retire, checkName, checkText, counts, chip, chips, views,
    glance, timeline, contacts: cid => D && canSee(cid) ? contactsOf(cid) : [], reasonOf, setReason, markHandled, askAI, aiOn, dismiss,
    notes: cid => canSee(cid) ? S.notes.filter(n => n.cid === cid).map(clone) : [], addNote, pinNote, removeNote, addContact, addFollowUp, doneFollowUp, followUps,
    exportFor, eraseFor, access, seen, canSee, canEdit, canErase: () => can('clients', 'approve'), marketingOK: cid => { const c = D && D.clients.find(x => x.id === cid); return !!c && consent(c); },
    reset(){ localStorage.removeItem(KEY); S = blank(); readyP = null; }
  };
})();
