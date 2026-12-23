/* Salon Botanica: client CRM, loyalty and the public colour try-on (demo).
   Reads clients, bookings, staff and services from SBAPI (assets/api.js). Keeps its own data in localStorage "botanica.crm.v1".
   Public helper for other pages: window.BotanicaCRM = { ready(), referral: { validate(code, who), record(o) }, metrics(clientId) }.
   v14: labels, "at a glance", history and follow-ups come from window.BotanicaLabels (assets/labels.js, load it before this file).
   Rule: sample diary bookings in api.js are random filler, so the CRM ignores them. Client history = the CRM's own seeded
   visit log (fictional, flagged sample) + every non-sample booking made on book.html or in the dashboard diary.
   Nothing is ever sent: every message is a draft with Copy, WhatsApp and email links the owner opens herself. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc;
  const KEY = 'botanica.crm.v1', VER = 1;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  let S = null, D = null, SOC = null;

  /* ---------------- helpers ---------------- */
  function rng(seed){ let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(s){ let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  const asciiUp = s => String(s).normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
  const refCode = c => asciiUp(c.name.split(' ')[0]).slice(0, 8) + '-' + (Math.abs(hash(c.id + ':botanica')).toString(36).toUpperCase() + 'K7Q').slice(0, 3);
  const days = (a, b) => Math.round((U.parseISO(b) - U.parseISO(a)) / 864e5);
  const first = n => String(n || '').trim().split(/\s+/)[0];
  const mode = arr => { const m = {}; let best = null, n = 0; arr.forEach(x => { if (x == null) return; m[x] = (m[x] || 0) + 1; if (m[x] > n){ n = m[x]; best = x; } }); return best; };
  const eur = v => '€' + (Math.round(v * 100) / 100).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const absURL = p => { try { return new URL(p, location.href).href; } catch (e) { return p; } };
  const waLink = (phone, text) => { let d = String(phone || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '353' + d.slice(1); return 'https://wa.me/' + d + '?text=' + encodeURIComponent(text); };
  const mailLink = (email, subject, text) => 'mailto:' + encodeURIComponent(email || '') + '?subject=' + encodeURIComponent(subject || 'Salon Botanica') + '&body=' + encodeURIComponent(text);
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && v.version === VER ? v : null; } catch (e) { return null; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { console.warn('CRM storage full', e); return false; } };
  // colour memory (assets/colour-memory.js): re-read before writing so other writers of this key are kept; all or nothing
  const mutate = fn => { const prev = read() || S; S = JSON.parse(JSON.stringify(prev)); fn(S); if (save()) return true; S = prev; return false; };
  const svcBy = id => D.services.find(s => s.id === id);
  const staffBy = id => D.staff.find(s => s.id === id);
  const clientBy = id => D.clients.find(c => c.id === id);
  const cats = () => D.categories.filter(c => c.id !== 'addons');
  const catName = id => (D.categories.find(c => c.id === id) || {}).name || id;

  /* ---------------- seed (fictional, consistent with the api.js clients) ---------------- */
  const ARCH = ['vip', 'regular-colour', 'regular-cut', 'at-risk', 'new', 'regular-colour', 'vip', 'lost', 'occasional', 'regular-cut', 'at-risk', 'regular-colour', 'new'];
  const MALE = /^(Conor|Seán|Darragh|Cian|Eoin)\b/;
  const PROFILE = {
    vip:              { cad: 42,  n: [10, 14], last: [3, 30],    cats: ['balayage', 'colour'] },
    'regular-colour': { cad: 50,  n: [6, 9],   last: [8, 40],    cats: ['colour'] },
    'regular-cut':    { cad: 63,  n: [4, 7],   last: [10, 50],   cats: ['cutting'] },
    'at-risk':        { cad: 45,  n: [4, 6],   last: [95, 140],  cats: ['colour', 'balayage'] },
    lost:             { cad: 70,  n: [2, 4],   last: [200, 320], cats: ['cutting', 'styling'] },
    'new':            { cad: 26,  n: [1, 2],   last: [2, 34],    cats: ['balayage', 'cutting'] },
    occasional:       { cad: 120, n: [2, 4],   last: [40, 90],   cats: ['styling', 'treatments'] }
  };
  const FORMULA = {
    colour: ['Roots: 6/0 + 6/3 (1:1), 20 vol, 35 min. Gloss 8/03 on mids and ends, 10 min.', 'Roots: 5/0 + 5/7 (2:1), 20 vol, 35 min. Ends refreshed with 6/07 gloss.', 'Roots: 7/1 ammonia-free, 9 vol, 30 min. Toner 9/16 on ends.'],
    balayage: ['Freehand lightener + 20 vol, off at 40 min. Toner 9/16 + 10/16 (1:1), 10 min.', 'Foils, face frame + crown, lightener 20 vol, 45 min. Root smudge 7/1. Toner 9/03.', 'Babylights + balayage, lightener 15 vol, 50 min. Toner 10/65 + clear, 12 min.']
  };
  function seed(){
    const r = rng(19122026), t = U.today();
    const rint = (a, b) => a + Math.floor(r() * (b - a + 1));
    const pick = a => a[Math.floor(r() * a.length)];
    const priced = D.services.filter(s => s.bookable && s.price != null);
    const st = { version: VER, seeded: t, profiles: {}, visits: [], passport: [], occasions: [], referrals: [], ledger: [], sent: {},
      refCfg: { on: true, give: 10, get: 10, rule: 'after the friend\'s first completed visit' },
      plans: [
        { id: 'gloss', name: 'Gloss Club', price: 29, period: 'month', perks: 'One gloss treatment every month\n10% off treatments and add-ons\nFirst in line on the waitlist', example: true },
        { id: 'colour', name: 'Colour Club', price: 69, period: 'month', perks: 'Root tint and blowdry every 6 weeks\nA gloss with every colour visit\nA birthday blowdry', example: true }
      ],
      members: [], waitlist: [], outbox: [], processedCancels: [],
      rebook: { colour: 42, balayage: 84, cutting: 56, treatments: 42, styling: 0 },
      review: { link: '', note: '' }, reviewed: {}, events: [], social: [] };
    D.clients.forEach((c, i) => {
      const P = (st.profiles[c.id] = { dob: '', dobConsent: false, allergies: '', patchTest: '', products: '', hairType: '', notes: '', code: refCode(c), referredBy: '' });
      if (!c.sample) return;
      let arch = ARCH[i % ARCH.length]; if (MALE.test(c.name)) arch = i % 2 ? 'regular-cut' : 'lost';
      P.arch = arch;
      const pr = PROFILE[arch];
      const favCat = pr.cats[0];
      const able = D.staff.filter(s => s.cats.includes(favCat));
      const fav = able[(i * 5 + 2) % able.length].id;
      const n = rint(pr.n[0], pr.n[1]);
      let d = U.addDays(t, -rint(pr.last[0], pr.last[1]));
      for (let k = 0; k < n; k++){
        while (['mon', 'sun'].includes(U.dayKey(d))) d = U.addDays(d, -1);
        if (d < U.addDays(t, -560)) break;
        const cat = k % 3 === 2 && pr.cats[1] ? pr.cats[1] : favCat;
        const sv = pick(priced.filter(s => s.cat === cat));
        const who = r() < 0.78 ? fav : pick(D.staff.filter(s => s.cats.includes(cat))).id;
        const status = arch !== 'new' && r() < 0.05 ? 'no-show' : 'done';
        const v = { id: uid('v'), clientId: c.id, date: d, staffId: who, serviceId: sv.id, price: sv.price, status, sample: true };
        st.visits.push(v);
        if (status === 'done' && FORMULA[cat]) st.passport.push({ id: uid('p'), clientId: c.id, date: d, visitId: v.id, staffId: who, serviceId: sv.id, formula: pick(FORMULA[cat]), products: cat === 'balayage' ? 'Bond builder in lightener' : '', notes: 'Sample formula', sample: true });
        d = U.addDays(d, -(pr.cad + rint(-7, 9)));
      }
      // profile details (fictional)
      const by = rint(1968, 2006), bm = rint(1, 12), bd = rint(1, 28);
      P.dob = by + '-' + U.pad(bm) + '-' + U.pad(bd); P.dobConsent = r() > 0.25;
      if (i % 6 === 1){ const soon = U.parseISO(U.addDays(t, rint(3, 26))); P.dob = by + '-' + U.pad(soon.getMonth() + 1) + '-' + U.pad(soon.getDate()); P.dobConsent = true; }
      P.hairType = pick(['Fine, straight', 'Medium, wavy', 'Thick, wavy', 'Curly', 'Coarse, straight', 'Fine, wavy']);
      if (i % 9 === 2) P.allergies = 'PPD sensitivity: ammonia-free colour only (sample)';
      else if (i % 11 === 4) P.allergies = 'Sensitive scalp (sample)';
      const lastCol = st.passport.filter(p => p.clientId === c.id).map(p => p.date).sort().pop();
      if (lastCol) P.patchTest = arch === 'at-risk' || i % 5 === 0 ? U.addDays(lastCol, -rint(200, 320)) : U.addDays(lastCol, -rint(2, 40));
      if (favCat === 'balayage') P.products = 'Purple shampoo, bond-building mask';
      else if (favCat === 'colour') P.products = 'Colour-safe shampoo';
    });
    const C = D.clients.filter(c => c.sample);
    const at = i => C[i] && C[i].id;
    // occasions (fictional)
    [[2, 'wedding', 38, 'Wedding at Clontarf Castle (sample)'], [15, 'wedding', 96, ''], [24, 'wedding', 150, ''], [18, 'debs', 28, 'School debs (sample)'], [27, 'debs', 250, ''], [21, 'graduation', 12, 'DCU conferring (sample)'], [9, 'anniversary', 20, '10th anniversary'], [4, 'custom', 6, 'Starting a new job']].forEach(([i, type, off, note]) => {
      if (!at(i)) return; st.occasions.push({ id: uid('o'), clientId: at(i), type, date: U.addDays(t, off), yearly: type === 'anniversary', label: type === 'custom' ? note : '', note: type === 'custom' ? '' : note, sample: true });
    });
    // referrals: VIPs referred new clients (fictional)
    [[0, 4], [0, 17], [6, 12], [1, 30], [6, 25]].forEach(([a, b]) => {
      if (!at(a) || !at(b)) return;
      const code = st.profiles[at(a)].code; st.profiles[at(b)].referredBy = code;
      st.referrals.push({ id: uid('r'), code, referrerId: at(a), newClientId: at(b), newName: clientBy(at(b)).name, bookingId: '', date: U.addDays(t, -60), status: 'pending', sample: true });
    });
    if (at(10)) st.referrals.push({ id: uid('r'), code: st.profiles[at(10)].code, referrerId: at(10), newClientId: '', newName: 'Ruth Gilmore (first visit booked by phone, sample)', bookingId: '', date: U.addDays(t, -4), status: 'pending', sample: true });
    // Gloss Club members
    [0, 6, 1, 5, 13, 19, 11].forEach((i, k) => {
      if (!at(i)) return; const since = U.addDays(t, -rint(25, 320));
      st.members.push({ id: uid('m'), clientId: at(i), planId: k % 3 === 1 ? 'colour' : 'gloss', started: since, renews: nextRenew(since), status: k === 4 ? 'paused' : 'active', payments: [], sample: true });
    });
    // waitlist
    [[3, 'colour', 'any', 1, 12], [11, 'balayage', null, 2, 16], [20, 'cutting', 'any', 1, 9], [29, 'styling', 'jen', 3, 20]].forEach(([i, cat, who, a, z], k) => {
      if (!at(i)) return; const p = clientBy(at(i));
      const fav = who === null ? (mode(st.visits.filter(v => v.clientId === p.id).map(v => v.staffId)) || 'any') : who;
      st.waitlist.push({ id: uid('w'), clientId: p.id, cat, staffId: fav, from: U.addDays(t, a), to: U.addDays(t, z), created: U.addDays(t, -(4 - k)), status: 'waiting', sample: true });
    });
    // debs and weddings hub
    const ups = D.services.find(s => s.id === 'sty-upstyle');
    if (at(2)) st.events.push({ id: uid('e'), type: 'wedding', title: 'Wedding party', clientId: at(2), date: U.addDays(t, 38), party: ['Bride', 'Bridesmaid: Aoibhinn', 'Bridesmaid: Jess', 'Bridesmaid: Clare', 'Mother of the bride'], serviceId: 'sty-upstyle', perHead: ups ? ups.price : null, trialDate: U.addDays(t, 10), trialBooked: false, deposit: true, depositPaid: false, startTime: '07:30', notes: 'Venue 20 min from the salon. Bride wants soft, low bun (sample).', sample: true });
    if (at(18)) st.events.push({ id: uid('e'), type: 'debs', title: 'Debs group of 4', clientId: at(18), date: U.addDays(t, 28), party: ['Hannah', 'Ella', 'Sophie', 'Ava'], serviceId: 'sty-upstyle', perHead: ups ? ups.price : null, trialDate: '', trialBooked: false, deposit: true, depositPaid: true, startTime: '13:00', notes: 'Photos at 6 pm. Two upstyles, two GHD curls (sample).', sample: true });
    if (at(15)) st.events.push({ id: uid('e'), type: 'wedding', title: 'Small wedding', clientId: at(15), date: U.addDays(t, 96), party: ['Bride', 'Sister', 'Mother'], serviceId: 'sty-upstyle', perHead: ups ? ups.price : null, trialDate: U.addDays(t, 60), trialBooked: true, deposit: false, depositPaid: false, startTime: '09:00', notes: '', sample: true });
    // social interactions (fictional, used only when the inbox module has none)
    C.forEach((c, i) => {
      const a = st.profiles[c.id].arch;
      const n = a === 'vip' ? rint(10, 24) : a === 'new' ? rint(2, 8) : a === 'at-risk' ? rint(0, 3) : a === 'lost' ? rint(0, 1) : rint(2, 11);
      for (let k = 0; k < n; k++) st.social.push({ clientId: c.id, type: pick(['like', 'like', 'like', 'comment', 'comment', 'dm', 'share', 'tag']), platform: pick(['instagram', 'instagram', 'facebook', 'tiktok']), at: U.addDays(t, -rint(1, 120)) });
    });
    return st;
  }
  function nextRenew(since){ const t = U.today(); let d = U.parseISO(since); while (U.iso(d) <= t) d.setMonth(d.getMonth() + 1); return U.iso(d); }

  /* ---------------- load + automatic steps ---------------- */
  function ensureProfile(c){
    if (!S.profiles[c.id]) S.profiles[c.id] = { dob: '', dobConsent: false, allergies: '', patchTest: '', products: '', hairType: '', notes: '', code: refCode(c), referredBy: '' };
    return S.profiles[c.id];
  }
  // a deleted client keeps an empty row so old bookings still add up; the CRM never lists it
  const snap = async () => { D = await api.snapshot(); D.clients = D.clients.filter(c => !c.erased); };
  async function load(){
    await snap();
    S = read();
    if (!S){ S = seed(); save(); }
    D.clients.forEach(ensureProfile);
    if (window.BotanicaColourMemory) window.BotanicaColourMemory.seedSamples(S);
    SOC = socialIndex();
    processAuto();
    save();
  }
  // referrals qualify after the first completed visit; cancellations in the diary offer the slot to the waitlist (draft only)
  function processAuto(){
    const t = U.today();
    S.referrals.filter(r => r.status === 'pending' && r.newClientId).forEach(r => {
      const firstDone = visitsOf(r.newClientId).find(v => v.status === 'done' && v.date <= t);
      if (!firstDone || !S.refCfg.on) return;
      r.status = 'rewarded'; r.qualified = firstDone.date;
      S.ledger.push({ id: uid('l'), date: firstDone.date, clientId: r.newClientId, amount: +S.refCfg.give, kind: 'friend credit', referralId: r.id, note: 'Welcome credit (code ' + r.code + ')' });
      S.ledger.push({ id: uid('l'), date: firstDone.date, clientId: r.referrerId, amount: +S.refCfg.get, kind: 'referrer credit', referralId: r.id, note: 'Thank-you credit for referring ' + first(r.newName) });
    });
    if (S.seeded && !S.redeemSeeded){ S.redeemSeeded = true; const r0 = S.referrals.find(r => r.status === 'rewarded'); if (r0) S.ledger.push({ id: uid('l'), date: U.addDays(t, -9), clientId: r0.referrerId, amount: -10, kind: 'redeemed', referralId: '', note: 'Used on a gloss treatment (sample)' }); }
    D.bookings.filter(b => b.status === 'cancelled' && b.date >= t && !S.processedCancels.includes(b.id)).forEach(b => { S.processedCancels.push(b.id); offerSlot(b, 'diary'); });
  }

  /* ---------------- metrics ---------------- */
  function visitsOf(id){
    const t = U.today();
    const crm = S.visits.filter(v => v.clientId === id).map(v => Object.assign({ src: 'crm' }, v));
    const diary = D.bookings.filter(b => b.clientId === id && !b.sample && b.date <= t && (b.status === 'done' || b.status === 'no-show')).map(b => ({ id: b.id, clientId: id, date: b.date, staffId: b.staffId, serviceId: b.serviceId, price: b.price, status: b.status, src: 'diary' }));
    return crm.concat(diary).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  const upcomingOf = id => D.bookings.filter(b => b.clientId === id && !b.sample && b.date >= U.today() && (b.status === 'booked' || b.status === 'arrived')).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1)[0] || null;
  const creditOf = id => S.ledger.filter(l => l.clientId === id).reduce((s, l) => s + l.amount, 0);
  function metrics(c){
    if (typeof c === 'string') c = clientBy(c);
    const t = U.today(), P = ensureProfile(c), all = visitsOf(c.id);
    const done = all.filter(v => v.status === 'done'), noShows = all.length - done.length;
    const dates = [...new Set(done.map(v => v.date))];
    let avg = 0; if (dates.length > 1) avg = Math.round(days(dates[0], dates[dates.length - 1]) / (dates.length - 1));
    const last = dates[dates.length - 1] || null, firstV = dates[0] || null;
    const favCatId = mode(done.map(v => (svcBy(v.serviceId) || {}).cat));
    const lastV = done[done.length - 1];
    const lastCat = lastV ? (svcBy(lastV.serviceId) || {}).cat : null;
    const interval = avg || (S.rebook[favCatId] || 0);
    const nextExpected = last && interval ? U.addDays(last, interval) : null;
    const upcoming = upcomingOf(c.id);
    const sinceLast = last ? days(last, t) : null;
    const overdueDays = nextExpected && !upcoming ? Math.max(0, days(nextExpected, t)) : 0;
    const spend = done.reduce((s, v) => s + (v.price || 0), 0);
    const visits12 = done.filter(v => v.date >= U.addDays(t, -365)).length;
    const favStylistId = mode(done.map(v => v.staffId));
    const svcCount = {}; done.forEach(v => { svcCount[v.serviceId] = (svcCount[v.serviceId] || 0) + 1; });
    const favServices = Object.keys(svcCount).sort((a, b) => svcCount[b] - svcCount[a]).slice(0, 3).map(id => ({ id, name: (svcBy(id) || {}).name || id, n: svcCount[id] }));
    const refs = S.referrals.filter(r => r.referrerId === c.id);
    const social = (SOC.by[c.id] || []).length;
    const member = S.members.find(m => m.clientId === c.id && m.status !== 'cancelled') || null;
    let segment;
    if (!last) segment = (c.created && c.created >= U.addDays(t, -60)) || upcoming ? 'New' : 'Lost';
    else if (sinceLast > 180) segment = 'Lost';
    else if (firstV >= U.addDays(t, -60) && dates.length <= 2) segment = 'New';
    else if (overdueDays > Math.max(21, interval * 0.5)) segment = 'At risk';
    else if (spend >= 1000 || visits12 >= 7 || (member && member.status === 'active')) segment = 'VIP';
    else segment = 'Regular';
    const score = Math.min(100, Math.round(Math.min(40, visits12 * 5) + Math.min(20, refs.length * 10) + Math.min(20, social) + (member && member.status === 'active' ? 10 : 0) + (last ? (sinceLast <= Math.max(interval, 60) ? 10 : sinceLast <= 120 ? 4 : 0) : 0)));
    const pass = S.passport.filter(p => p.clientId === c.id).sort((a, b) => a.date < b.date ? -1 : 1);
    const colourClient = ['colour', 'balayage'].includes(favCatId);
    const patchDue = colourClient && (!P.patchTest || days(P.patchTest, t) > 180);
    return { client: c, profile: P, all, done, visits: done.length, noShows, avgDays: avg, last, firstV, sinceLast, nextExpected, upcoming, overdue: overdueDays > 7, overdueDays, spend, visits12,
      favStylistId, favStylist: favStylistId ? (staffBy(favStylistId) || {}).name : '', favCatId, lastCat, lastV, favServices, favService: favServices[0] ? favServices[0].name : '', refs, social, member, segment, score,
      passport: pass, lastFormula: pass.length ? pass[pass.length - 1].formula : '', patchDue, allergies: P.allergies, credit: creditOf(c.id) };
  }

  /* social interactions: the inbox module's data (localStorage "botanica.inbox.*") if it has any for our clients, else the CRM sample */
  function socialIndex(){
    const by = {}, names = D.clients.map(c => ({ id: c.id, n: c.name.toLowerCase(), e: (c.email || '').toLowerCase() }));
    let found = 0;
    const match = o => {
      if (!o || typeof o !== 'object') return null;
      if (o.clientId && clientBy(o.clientId)) return o.clientId;
      const cand = [o.name, o.from, o.author, o.sender, o.customer, o.contact, o.client, o.email, o.handleName].map(v => v && typeof v === 'object' ? (v.name || v.email) : v).filter(v => typeof v === 'string').map(v => v.toLowerCase().trim());
      for (const s of cand){ const hit = names.find(x => x.n === s || (x.e && x.e === s)); if (hit) return hit.id; }
      return null;
    };
    const walk = (v, depth) => {
      if (depth > 3 || !v) return;
      if (Array.isArray(v)) v.forEach(o => { const id = match(o); if (id){ (by[id] = by[id] || []).push({ type: o.type || o.kind || o.channel || 'message', platform: o.platform || o.channel || 'inbox', at: String(o.at || o.date || o.created || o.time || '').slice(0, 10) }); found++; } else walk(o, depth + 1); });
      else if (typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], depth + 1));
    };
    try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.indexOf('botanica.inbox.') === 0){ try { walk(JSON.parse(localStorage.getItem(k)), 0); } catch (e) {} } } } catch (e) {}
    if (found) return { source: 'inbox', by };
    const s = {}; (S.social || []).forEach(x => { (s[x.clientId] = s[x.clientId] || []).push(x); });
    return { source: 'sample', by: s };
  }

  /* ---------------- occasions, rebooking, waitlist ---------------- */
  const OCC = { birthday: 'Birthday', wedding: 'Wedding', debs: 'Debs', graduation: 'Graduation', anniversary: 'Anniversary', custom: 'Custom' };
  function nextOf(date, yearly){
    const t = U.today(); if (!yearly) return date;
    const md = date.slice(5); let y = +t.slice(0, 4); let d = y + '-' + md;
    if (md === '02-29' && !(y % 4 === 0)) d = y + '-02-28';
    if (d < t) d = (y + 1) + '-' + md;
    return d;
  }
  function occasions(within){
    const t = U.today(), lim = U.addDays(t, within == null ? 60 : within), out = [];
    D.clients.forEach(c => { const P = ensureProfile(c); if (P.dob && P.dobConsent){ const d = nextOf(P.dob, true); out.push({ key: 'bd:' + c.id + ':' + d.slice(0, 4), clientId: c.id, type: 'birthday', label: 'Birthday', date: d, yearly: true, note: '' }); } });
    S.occasions.forEach(o => { const d = nextOf(o.date, o.yearly); out.push({ key: o.id + ':' + d.slice(0, 4), id: o.id, clientId: o.clientId, type: o.type, label: o.type === 'custom' ? (o.label || 'Custom') : OCC[o.type], date: d, yearly: o.yearly, note: o.note || '' }); });
    return out.filter(o => o.date >= t && o.date <= lim && clientBy(o.clientId)).map(o => Object.assign(o, { away: days(t, o.date) })).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  function rebookList(){
    const t = U.today(), out = [];
    D.clients.forEach(c => {
      const m = metrics(c); if (!m.lastV || m.upcoming || m.segment === 'Lost') return;
      const cat = m.lastCat, gap = +S.rebook[cat] || 0; if (!gap) return;
      const due = U.addDays(m.last, gap);
      if (due > U.addDays(t, 14)) return;
      out.push({ m, cat, gap, due, away: days(t, due) });
    });
    return out.sort((a, b) => a.due < b.due ? -1 : 1);
  }
  function offerSlot(b, origin){
    const sv = svcBy(b.serviceId) || {}, st = staffBy(b.staffId) || {};
    const q = S.waitlist.filter(w => w.status === 'waiting' && b.date >= w.from && b.date <= w.to && (w.staffId === 'any' || w.staffId === b.staffId) && (w.cat === sv.cat || (svcBy(w.serviceId || '') || { duration: 999 }).duration <= b.duration) && clientBy(w.clientId))
      .sort((x, y) => x.created < y.created ? -1 : 1);
    const w = q[0];
    if (!w){ S.outbox.unshift({ id: uid('n'), at: new Date().toISOString(), kind: 'waitlist', clientId: '', text: `No one on the waitlist matches ${U.fmtDate(b.date)} ${b.start} with ${st.name || 'the team'}. The slot stays open online.`, origin, status: 'none' }); return null; }
    const c = clientBy(w.clientId);
    w.status = 'offered'; w.offer = { bookingId: b.id, date: b.date, start: b.start, staffId: b.staffId, at: new Date().toISOString() };
    const text = `Hi ${first(c.name)}, good news from Salon Botanica: a ${U.fmtDur(b.duration)} slot just opened with ${st.name || 'one of our stylists'} on ${U.fmtDate(b.date, { weekday: 'long', month: 'long' })} at ${b.start}. You're first on our waitlist for ${catName(w.cat).toLowerCase()}. Reply YES and we'll book you in. If we don't hear back in 2 hours we'll offer it to the next person.`;
    const n = { id: uid('n'), at: new Date().toISOString(), kind: 'waitlist', clientId: c.id, waitId: w.id, text, origin, status: 'draft' };
    S.outbox.unshift(n); S.outbox = S.outbox.slice(0, 40);
    return n;
  }

  /* ---------------- public helper (booking page) ---------------- */
  let readyP = null;
  const BotanicaCRM = window.BotanicaCRM = {
    ready(){ return readyP || (readyP = load()); },
    async metrics(id){ await this.ready(); const c = clientBy(id); return c ? metrics(c) : null; },
    async tools(){ await this.ready(); await snap(); S = read() || S; return { metrics, occasions, rebookList, state: S, clients: D.clients }; },
    referral: {
      async validate(code, who){
        await BotanicaCRM.ready();
        code = String(code || '').trim().toUpperCase(); if (!code) return { ok: true, empty: true };
        if (!S.refCfg.on) return { ok: false, reason: 'Referral codes are paused at the moment. You can still book.' };
        const id = Object.keys(S.profiles).find(k => S.profiles[k].code === code);
        const ref = id && clientBy(id);
        if (!ref) return { ok: false, reason: 'We could not find that referral code. Check it with your friend, or leave it blank.' };
        if (who){ const me = await api.findClient('', who.email, who.phone); if (me && me.id === ref.id) return { ok: false, reason: 'That is your own code. Share it with a friend instead.' }; if (me && visitsOf(me.id).some(v => v.status === 'done')) return { ok: false, reason: 'Referral codes are for a first visit. Welcome back, though!' }; }
        return { ok: true, code, referrerFirst: first(ref.name), give: +S.refCfg.give };
      },
      async record(o){
        await BotanicaCRM.ready(); S = read() || S;
        const code = String(o.code || '').trim().toUpperCase();
        const id = Object.keys(S.profiles).find(k => S.profiles[k].code === code); if (!id) return null;
        const r = { id: uid('r'), code, referrerId: id, newClientId: o.clientId || '', newName: o.name || '', bookingId: o.bookingId || '', date: U.today(), status: 'pending' };
        S.referrals.push(r);
        if (o.clientId){ if (!S.profiles[o.clientId]) S.profiles[o.clientId] = { dob: '', dobConsent: false, allergies: '', patchTest: '', products: '', hairType: '', notes: '', code: refCode({ id: o.clientId, name: o.name || 'Friend' }), referredBy: '' }; S.profiles[o.clientId].referredBy = code; }
        save(); return r;
      }
    }
  };

  /* =====================================================================
     OWNER AREA (crm.html)
     ===================================================================== */
  function crmApp(){
    const shell = $('#crmShell'); if (!shell) return;
    // v7 payments: BotanicaPay (assets/pay.js) takes the first Gloss Club payment and keeps the subscription.
    if (!window.BotanicaPay && !document.querySelector('script[src$="assets/pay.js"]')){ const ps = document.createElement('script'); ps.src = 'assets/pay.js'; document.head.appendChild(ps); }
    const view = $('#view'), tools = $('#viewTools'), title = $('#viewTitle'), modal = $('#modal'), login = $('#login');
    const AI = window.BotanicaAI, BL = window.BotanicaLabels || null, RL = window.BotanicaRoles || null, CM = window.BotanicaColourMemory || null;
    const VIEWS = { clients: 'Client story', labels: 'Labels & follow-ups', occasions: 'Occasions', referrals: 'Referrals', engagement: 'Engagement', club: 'Gloss Club', waitlist: 'Smart waitlist', rebook: 'Rebooking reminders', reviews: 'Review requests', events: 'Debs & weddings', ai: 'AI settings' };
    const SEG = ['VIP', 'Regular', 'New', 'At risk', 'Lost'];
    const ui = { client: null, q: '', seg: '', engSeg: '' };
    const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); };
    const segPill = s => `<span class="pill seg seg-${s.toLowerCase().replace(/\s+/g, '-')}">${esc(s)}</span>`;
    const opt = (v, l, sel) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`;
    const clientOpts = sel => D.clients.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => opt(c.id, c.name, sel)).join('');
    const sampleTag = x => x && x.sample ? ' <span class="tbc">sample</span>' : '';
    const drafts = {};

    // A message composer. Nothing sends: Copy, or open WhatsApp / email with the text filled in.
    function composer(key, o){
      drafts[key] = o;
      const c = clientBy(o.clientId) || {};
      return `<div class="cmp" data-cmp="${esc(key)}">
        <label class="sr" for="cmp-${esc(key)}">Message to ${esc(c.name || 'client')}</label>
        <textarea id="cmp-${esc(key)}" rows="${o.rows || 4}" data-cmp-text>${esc(o.text || '')}</textarea>
        <div class="cmp-acts">
          ${o.task ? `<button type="button" class="dbtn sm brass" data-act="ai-draft" data-key="${esc(key)}">${o.text ? 'Redraft with AI' : 'Draft with AI'}</button>` : ''}
          <button type="button" class="dbtn sm" data-act="copy" data-key="${esc(key)}">Copy</button>
          ${c.phone ? `<a class="dbtn sm" data-wa target="_blank" rel="noopener" href="${esc(waLink(c.phone, o.text || ''))}">WhatsApp</a>` : ''}
          ${c.email ? `<a class="dbtn sm" data-mail href="${esc(mailLink(c.email, o.subject, o.text || ''))}">Email</a>` : ''}
          ${o.sentKey ? `<button type="button" class="dbtn sm" data-act="mark-sent" data-key="${esc(key)}">${S.sent[o.sentKey] ? 'Sent ' + U.fmtDate(S.sent[o.sentKey]) : 'Log as sent'}</button>` : ''}
          <span class="cmp-note" aria-live="polite"></span>
        </div></div>`;
    }
    function syncLinks(box){
      const o = drafts[box.dataset.cmp], c = clientBy(o.clientId) || {}, txt = $('[data-cmp-text]', box).value;
      o.text = txt;
      const wa = $('[data-wa]', box); if (wa) wa.href = waLink(c.phone, txt);
      const ml = $('[data-mail]', box); if (ml) ml.href = mailLink(c.email, o.subject, txt);
    }
    async function copyText(txt){
      try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
        const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
        let ok = false; try { ok = document.execCommand('copy'); } catch (er) {} ta.remove(); return ok;
      }
    }
    function openModal(html){ modal.innerHTML = html; if (modal.showModal) modal.showModal(); else modal.setAttribute('open', ''); const f = modal.querySelector('h2'); if (f){ f.setAttribute('tabindex', '-1'); f.focus(); } }
    function closeModal(){ if (modal.close) modal.close(); else modal.removeAttribute('open'); }

    /* ---------- login (same demo session as the dashboard) ---------- */
    function enter(){ login.hidden = true; shell.hidden = false; route(); }
    if (sessionStorage.getItem('sb-dash') === '1') enter();
    $('#loginForm').addEventListener('submit', e => {
      e.preventDefault(); const p = $('#lgPass');
      if (!p.value){ p.setAttribute('aria-invalid', 'true'); $('#lgPass-err').textContent = 'Type any password (demo).'; p.focus(); return; }
      sessionStorage.setItem('sb-dash', '1'); enter();
    });

    async function route(focus){
      const key = (location.hash || '#clients').slice(1).split('?')[0];
      if (RL && !RL.pageAllowed()) return; // roles.js shows its "no access" card; nothing about clients is put on the page
      const scoped = !!(RL && RL.scopeStaffId()); // a stylist sees Client 360 for her own clients and none of the salon-wide lists
      if (/^client=/.test(key)){ applyView({}); ui.view = ''; ui.client = decodeURIComponent(key.slice(7)); } // link from the inbox
      const v = VIEWS[key] && !scoped ? key : 'clients';
      await load();
      if (BL) await BL.refresh({ D, tools: { metrics, occasions, rebookList, state: S, clients: D.clients } });
      if (scoped) $$('.dash-side nav a[href^="#"]').forEach(a => { if (a.getAttribute('href') !== '#clients') a.style.display = 'none'; });
      $$('.dash-side nav a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      const occ = occasions(14).length, wl = S.outbox.filter(n => n.status === 'draft').length;
      const b1 = $('#ctOcc'); b1.hidden = !occ; b1.textContent = occ;
      const b2 = $('#ctWait'); b2.hidden = !wl; b2.textContent = wl;
      badge(); title.textContent = VIEWS[v]; tools.innerHTML = '';
      document.title = VIEWS[v] + ' | Botanica CRM (Demo)';
      R[v]();
      if (focus) title.focus();
    }
    window.addEventListener('hashchange', () => { if (!shell.hidden) route(true); });
    const R = {};
    if (CM) CM.mount({ el: view, mutate, toast, current: () => ui.client,
      refresh: () => { const y = window.scrollY; R.clients(); window.scrollTo(0, y); },
      go: cid => { ui.client = cid; ui.q = ''; applyView({}); R.clients(); const h = $('.c360 h2'); if (h){ h.setAttribute('tabindex', '-1'); h.focus(); h.scrollIntoView(); } },
      all: () => S.passport.map(p => ({ p, name: (clientBy(p.clientId) || {}).name })).filter(x => x.name),
      info: cid => { const c = clientBy(cid), m = metrics(c); return { client: c, entries: S.passport.filter(p => p.clientId === cid), services: D.services, staff: D.staff, favStaffId: m.favStylistId || '', lastServiceId: m.lastV ? m.lastV.serviceId : '', allergies: m.profile.allergies, patchTest: m.profile.patchTest }; } });

    /* ---------- Client 360 ---------- */
    R.clients = () => {
      tools.innerHTML = `<a class="dbtn" href="dashboard.html#clients">Edit contact details in the dashboard</a>`;
      const { all, list } = rows();
      if (!ui.client || !all.some(x => x.c.id === ui.client)) ui.client = (list[0] || all[0] || {}).c ? (list[0] || all[0]).c.id : null;
      const m = ui.client ? metrics(clientBy(ui.client)) : null;
      if (m && BL) BL.seen(m.client.id);
      view.innerHTML = `<div class="client-layout">
        ${listHTML(all, list)}
        ${m ? profileHTML(m) : '<section class="panel"><p>No clients yet.</p></section>'}
      </div>`;
      const cq = $('#cq'); cq.addEventListener('input', () => { ui.q = cq.value; const pos = cq.selectionStart; R.clients(); const n = $('#cq'); n.focus(); n.setSelectionRange(pos, pos); });
    };
    // v6: colour ideas the client sent with a booking (written by assets/mod-colour.js, same browser)
    function colourRefsHTML(id){
      let list = []; try { list = (JSON.parse(localStorage.getItem('botanica.colourref.v1')) || []).filter(r => r.clientId === id).sort((a, b) => a.created < b.created ? 1 : -1); } catch (e) {}
      if (!list.length) return '';
      return `<h3 class="h3" id="c360-colour">Past colour references</h3><div class="cr-mini">${list.map(r => `<figure>${r.photos[0] ? `<img src="${r.photos[0].url}" alt="Colour reference from ${esc(r.created)}">` : ''}<figcaption>${U.fmtDate(r.created, { year: '2-digit' })}${r.tone ? ' · ' + esc(r.tone) : ''}<br>${esc((r.desc || (r.chips || []).join(', ')).slice(0, 60))}</figcaption></figure>`).join('')}</div>`;
    }
    // v9: colour try-on profiles (written by assets/tryon2.js, localStorage "botanica.tryon.v1", same browser)
    function tryonHTML(id){
      let list = []; try { list = (JSON.parse(localStorage.getItem('botanica.tryon.v1')) || []).filter(r => r.clientId === id).sort((a, b) => a.created < b.created ? 1 : -1); } catch (e) {}
      if (!list.length) return '';
      return `<h3 class="h3" id="c360-tryon">Colour try-on <small class="note">source: try-on</small></h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Profile</th><th>Answers</th><th>Marketing</th></tr></thead><tbody>${list.map(r => `<tr><td class="num" style="text-align:left">${U.fmtDate(r.created.slice(0, 10), { year: '2-digit' })}</td><td><span style="display:inline-block;width:12px;height:12px;border-radius:50%;vertical-align:-1px;margin-right:6px;background:${esc(r.shadeHex || '#999')}"></span><b>${esc(r.profileName)}</b><br><small class="note">Last shade: ${esc(r.shadeName || '')} · ${esc(r.style || '')} · ${r.segmentation === 'mediapipe' ? 'hair found in photo' : r.segmentation === 'none' ? 'no photo' : 'approximate preview'}</small>${r.stylist ? `<br><small>Suggested: <b>${esc(r.stylist.name)}</b> <span class="note">(${{ owner: 'your rule', 'client-choice': 'she picked', match: 'automatic match' }[r.stylist.source] || ''}${r.stylist.specialitiesConfirmed ? '' : ', specialities not confirmed yet'})</span></small>` : ''}</td><td><small>${esc(Object.values(r.answerLabels || {}).join(' · '))}</small></td><td>${r.consent && r.consent.marketing ? '<span class="pill st-active">yes</span>' : '<span class="pill st-pending">no</span>'}</td></tr>`).join('')}</tbody></table></div>`;
    }
    function profileHTML(m){
      const c = m.client, P = m.profile, t = U.today();
      const occs = occasions(400).filter(o => o.clientId === c.id);
      const bookHref = `book.html?${m.favStylistId ? 'stylist=' + m.favStylistId + '&' : ''}service=${m.lastV ? m.lastV.serviceId : 'colour'}`;
      const hist = m.all.slice().reverse();
      return `<section class="panel c360">
        <div class="c360-head">
          <div><h2 style="margin:0">${esc(c.name)}</h2>
            <p class="note" style="margin:4px 0 0">${esc(c.phone || '')}${c.email ? ' · ' + esc(c.email) : ''}${c.sample ? ' · sample client (fictional)' : ''}</p></div>
          <div class="c360-tags">${BL && BL.forClient(c.id).some(l => l.group === 'stage') ? '' : segPill(m.segment)}<span class="pill score" title="Interaction score">Score ${m.score}</span>${m.member ? `<span class="pill st-active">${esc((S.plans.find(p => p.id === m.member.planId) || {}).name || 'Member')}${m.member.status === 'paused' ? ' (paused)' : ''}</span>` : ''}<span class="pill code" title="Referral code">${esc(P.code)}</span></div>
        </div>
        ${CM ? CM.lastHTML(m) : ''}
        ${BL ? labelsHTML(c.id) + glanceHTML(m) : ''}
        <div class="kpis k5">
          <div class="kpi"><div class="k">Visits</div><div class="v">${m.visits}</div><div class="s">${m.visits12} in the last 12 months</div></div>
          <div class="kpi"><div class="k">Comes back every</div><div class="v">${m.avgDays ? m.avgDays + 'd' : '—'}</div><div class="s">average days between visits</div></div>
          <div class="kpi ${m.overdue ? 'warn' : ''}"><div class="k">Next expected</div><div class="v sm">${m.upcoming ? 'Booked' : m.nextExpected ? U.fmtDate(m.nextExpected) : '—'}</div><div class="s">${m.upcoming ? U.fmtDate(m.upcoming.date) + ' ' + m.upcoming.start + ' with ' + esc((staffBy(m.upcoming.staffId) || {}).name || '') : m.overdue ? '<b>Overdue by ' + m.overdueDays + ' days</b>' : m.last ? 'last visit ' + U.fmtDate(m.last) : 'no visits yet'}</div></div>
          <div class="kpi"><div class="k">Lifetime spend</div><div class="v">€${Math.round(m.spend).toLocaleString('en-IE')}</div><div class="s">from "from" prices${m.credit ? ' · credit ' + eur(m.credit) : ''}</div></div>
          <div class="kpi"><div class="k">No-shows</div><div class="v">${m.noShows}</div><div class="s">${m.visits + m.noShows ? Math.round(m.noShows / (m.visits + m.noShows) * 100) : 0}% of bookings</div></div>
        </div>
        <div class="two c360-two">
          <div>
            <h3 class="h3">Favourites</h3>
            <dl class="facts-dl sm"><dt>Stylist</dt><dd>${esc(m.favStylist || '—')}</dd><dt>Services</dt><dd>${m.favServices.map(s => esc(s.name) + ' <small class="note">×' + s.n + '</small>').join('<br>') || '—'}</dd>
              <dt>Referrals</dt><dd>${m.refs.length ? m.refs.map(r => esc(first(r.newName)) + ' ' + `<span class="pill st-${r.status === 'rewarded' ? 'active' : 'pending'}">${esc(r.status)}</span>`).join(' ') : 'None yet'}${P.referredBy ? `<br><small class="note">Was referred with code ${esc(P.referredBy)}</small>` : ''}</dd>
              <dt>Social</dt><dd>${m.social} interactions <small class="note">(${SOC.source === 'inbox' ? 'from the inbox' : 'sample data'})</small></dd></dl>
            <p style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 0"><a class="dbtn pri sm" href="${esc(bookHref)}" target="_blank" rel="noopener">Book again</a><a class="dbtn sm" href="#occasions" data-act="occ-for" data-id="${c.id}">Add an occasion</a></p>
          </div>
          <div class="ai-box">
            <h3 class="h3">AI summary <small class="note">client_summary</small></h3>
            <div id="aiSum" class="ai-out" aria-live="polite">${esc(S.sumCache && S.sumCache[c.id] || 'One click writes a short brief for the stylist: habits, risks and what to offer next.')}</div>
            <button type="button" class="dbtn brass sm" data-act="ai-summary" data-id="${c.id}">Summarise with AI</button> <span class="note" id="aiSumMeta"></span>
          </div>
        </div>
        ${BL ? historyHTML(m) : ''}
        <h3 class="h3" id="c360-passport">Hair passport</h3>
        <form class="form passport" id="ppForm" novalidate>
          <div class="field"><label for="pAll">Allergies and sensitivities</label><input id="pAll" value="${esc(P.allergies)}" placeholder="None noted"></div>
          <div class="field"><label for="pPatch">Patch test date ${m.patchDue ? '<span class="pill st-no-show">due</span>' : ''}</label><input id="pPatch" type="date" value="${esc(P.patchTest)}"><span class="hint">A patch test is needed 48 h before colour. Flagged after 6 months.</span></div>
          <div class="field"><label for="pType">Hair type</label><input id="pType" value="${esc(P.hairType)}"></div>
          <div class="field"><label for="pProd">Products at home</label><input id="pProd" value="${esc(P.products)}"></div>
          <div class="field"><label for="pDob">Birthday</label><input id="pDob" type="date" value="${esc(P.dob)}"></div>
          <label class="check" style="align-self:end"><input type="checkbox" id="pDobOk" ${P.dobConsent ? 'checked' : ''}> <span>Client is happy to get a birthday message</span></label>
          <div class="field full"><label for="pNotes">CRM notes</label><textarea id="pNotes" rows="2">${esc(P.notes)}</textarea>${c.notes ? `<span class="hint">Dashboard note: ${esc(c.notes)}</span>` : ''}</div>
          <div class="full"><button class="dbtn pri" type="submit">Save passport</button></div>
        </form>
        ${CM ? CM.sectionHTML(m) : '<p class="note">Colour memory did not load. Reload the page.</p>'}
        ${colourRefsHTML(c.id)}
        ${tryonHTML(c.id)}${window.BotanicaTryOnDesk ? BotanicaTryOnDesk.html(c.id) : ''}
        ${occs.length ? `<h3 class="h3">Occasions</h3><ul class="mini">${occs.map(o => `<li><b>${esc(o.label)}</b> ${U.fmtDate(o.date, { year: 'numeric' })} <span class="note">in ${o.away} days</span></li>`).join('')}</ul>` : ''}
        <h3 class="h3">Visit history</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Service</th><th>Stylist</th><th>Status</th><th class="num">Price</th></tr></thead><tbody>
          ${hist.map(v => `<tr><td class="num" style="text-align:left">${U.fmtDate(v.date, { year: '2-digit' })}</td><td>${esc((svcBy(v.serviceId) || {}).name || '')}</td><td>${esc((staffBy(v.staffId) || {}).name || '')}</td><td><span class="pill st-${v.status}">${esc(v.status)}</span> <small class="note">${v.src === 'diary' ? 'diary' : 'sample'}</small></td><td class="num">${U.money(v.price)}</td></tr>`).join('') || '<tr><td colspan="5" class="note">No visits yet.</td></tr>'}
        </tbody></table></div>
        ${BL ? dataHTML(m) : ''}
      </section>`;
    }

    /* ---------- v14: labels, at a glance, one timeline, follow-ups (data and rules in assets/labels.js) ---------- */
    Object.assign(ui, { view: '', labels: [], match: 'any', booked: '', waiting: false, sort: 'score', filters: false, sel: null, pick: false, tl: { type: 'all', q: '', n: 12 }, form: null, draftOpen: false });
    const ago = (ts, day) => { const d = Date.now() - ts, dd = days(U.iso(new Date(ts)), U.today()); if (day || d > 864e5 * 1.5) return dd === 0 ? 'today' : dd === 1 ? 'yesterday' : dd > 0 && dd < 14 ? dd + ' days ago' : U.fmtDate(U.iso(new Date(ts)), { weekday: undefined, year: Math.abs(dd) > 300 ? 'numeric' : undefined }); const m = Math.max(1, Math.round(d / 6e4)); return m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
    const reasonOpts = sel => BL.REASONS.map(r => opt(r[0], r[1], sel)).join('');
    const labelOpts = (sel, none) => (none ? opt('', none, sel) : '') + BL.GROUPS.map(g => { const l = BL.list().filter(x => x.group === g.id); return l.length ? `<optgroup label="${esc(g.name)}">${l.map(x => opt(x.id, x.name, sel)).join('')}</optgroup>` : ''; }).join('');
    const say = r => { if (r && r.ok === false) toast(r.reason || 'Not saved.'); return !!(r && r.ok); };
    function redraw(focusSel){
      const l = $('.client-list'), y = l ? l.scrollTop : 0; R.clients(); const n = $('.client-list'); if (n) n.scrollTop = y;
      const f = focusSel && $(focusSel); if (f) f.focus({ preventScroll: true });
    }
    function currentView(){ return { labels: ui.labels.slice(), match: ui.match, booked: ui.booked, waiting: ui.waiting, seg: ui.seg, sort: ui.sort, q: ui.q }; }
    function applyView(v){ v = v || {}; Object.assign(ui, { labels: (v.labels || []).slice(), match: v.match || 'any', booked: v.booked || '', waiting: !!v.waiting, seg: v.seg || '', sort: v.sort || 'score', q: v.q || '' }); }
    const filtersOn = () => ui.labels.length + (ui.booked ? 1 : 0) + (ui.waiting ? 1 : 0);
    // every client with the facts the list needs; labels and contacts only when labels.js is there
    function rows(){
      const q = ui.q.trim().toLowerCase();
      const all = D.clients.filter(c => !c.erased && (!BL || BL.canSee(c.id))).map(c => { const k = BL ? BL.contacts(c.id) : []; return { c, m: metrics(c), l: BL ? BL.forClient(c.id) : [], k: k[0] || null, w: k.some(x => x.waiting) }; });
      const list = all.filter(x => (!q || (x.c.name + ' ' + x.c.email + ' ' + x.c.phone + ' ' + x.m.profile.code + ' ' + x.l.map(l => l.name).join(' ')).toLowerCase().includes(q)) && (!ui.seg || x.m.segment === ui.seg)
        && (!ui.labels.length || (ui.match === 'all' ? ui.labels.every(id => x.l.some(l => l.id === id)) : ui.labels.some(id => x.l.some(l => l.id === id))))
        && (!ui.booked || !!x.m.upcoming === (ui.booked === 'yes')) && (!ui.waiting || x.w));
      const by = { score: (a, b) => b.m.score - a.m.score, contact: (a, b) => (b.k ? b.k.ts : 0) - (a.k ? a.k.ts : 0), name: () => 0, visit: (a, b) => (a.m.last || '') < (b.m.last || '') ? 1 : (a.m.last || '') > (b.m.last || '') ? -1 : 0 }[ui.sort] || (() => 0);
      return { all, list: list.sort((a, b) => by(a, b) || a.c.name.localeCompare(b.c.name)) };
    }
    function listHTML(all, list){
      const ct = BL ? BL.counts() : {}, edit = BL && BL.canEdit(), n = filtersOn(), used = BL ? BL.list().filter(l => ct[l.id] || ui.labels.includes(l.id)) : [];
      return `<section class="panel crm-list" style="padding:12px">
          <label class="sr" for="cq">Search clients</label><input id="cq" class="dbtn" style="width:100%;margin-bottom:8px" type="search" placeholder="Search name, phone, email, code${BL ? ' or label' : ''}" value="${esc(ui.q)}">
          ${BL ? `<div class="lb-views"><label class="sr" for="lbView">Saved views</label><select id="lbView" class="dbtn sm">${opt('', 'All clients', ui.view)}${BL.views().map(v => opt(v.id, v.name, ui.view)).join('')}${ui.view === '*' ? opt('*', 'Your own filter', '*') : ''}</select>${edit && (n || ui.seg) && ui.view === '*' ? '<button type="button" class="dbtn sm" data-act="lb-view-keep">Keep this view</button>' : ''}</div>` : ''}
          <div class="seg-filter" role="group" aria-label="Segment">${['', ...SEG].map(s => `<button type="button" class="dbtn sm" data-act="seg" data-v="${s}" aria-pressed="${ui.seg === s}">${s || 'All'}</button>`).join('')}</div>
          ${BL ? `<details class="lb-filter" ${ui.filters ? 'open' : ''}><summary>Labels and filters${n ? ` <b>${n} on</b>` : ''}</summary>
            <div class="lb-toggles" role="group" aria-label="Filter by label">${used.map(l => `<button type="button" data-act="lb-filter" data-id="${esc(l.id)}" aria-pressed="${ui.labels.includes(l.id)}">${BL.chip(l)}<span class="lb-n">${ct[l.id] || 0}</span></button>`).join('')}</div>
            <div class="lb-selects">
              <label>Match<select id="lbMatch" class="dbtn sm">${opt('any', 'any of them', ui.match)}${opt('all', 'all of them', ui.match)}</select></label>
              <label>Next visit<select id="lbBooked" class="dbtn sm">${opt('', 'any', ui.booked)}${opt('no', 'not booked', ui.booked)}${opt('yes', 'booked', ui.booked)}</select></label>
              <label>Sort by<select id="lbSort" class="dbtn sm">${opt('score', 'score', ui.sort)}${opt('contact', 'last contact', ui.sort)}${opt('visit', 'last visit', ui.sort)}${opt('name', 'name', ui.sort)}</select></label>
            </div>
            <label class="check"><input type="checkbox" id="lbWaiting" ${ui.waiting ? 'checked' : ''}> <span>Waiting for our answer</span></label></details>
          <div class="lb-bar"><span>${list.length === all.length ? all.length + ' clients' : list.length + ' of ' + all.length + ' clients'}</span>${n || ui.seg || ui.q ? '<button type="button" class="linkbtn" data-act="lb-clear">Clear</button>' : ''}<span class="grow"></span>${edit ? `<button type="button" class="linkbtn" data-act="lb-sel">${ui.sel ? 'Stop selecting' : 'Select'}</button><button type="button" class="linkbtn" data-act="lb-csv">Export CSV</button>` : ''}</div>
          ${ui.sel ? `<div class="lb-bulk"><div><b id="lbSelN">${ui.sel.size} selected</b> <button type="button" class="linkbtn" data-act="lb-sel-all">Select all ${list.length} shown</button></div>
            <div class="lb-selects"><label>Label<select id="lbBulk" class="dbtn sm">${labelOpts('', 'Choose a label')}</select></label><label>Until (optional)<input id="lbBulkEnd" class="dbtn sm" type="date" min="${U.today()}"></label></div>
            <div class="lb-acts"><button type="button" class="dbtn sm pri" data-act="lb-bulk-add">Add label</button><button type="button" class="dbtn sm" data-act="lb-bulk-del">Remove label</button></div></div>` : ''}` : ''}
          <div class="client-list" role="list">${list.map(x => `<div class="lb-row" role="listitem">${ui.sel ? `<label class="lb-tick"><input type="checkbox" data-sel="${x.c.id}" ${ui.sel.has(x.c.id) ? 'checked' : ''}><span class="sr">Select ${esc(x.c.name)}</span></label>` : ''}<button data-act="pick-client" data-id="${x.c.id}" aria-current="${x.c.id === ui.client}"><span>${esc(x.c.name)}<br><small>${esc(x.m.segment)}${x.m.overdue ? ' · overdue' : ''}</small>${BL ? BL.chips(x.c.id, { max: 2 }).replace('class="bl-chips"', 'class="bl-chips lb-in"') : ''}${x.k ? `<em class="lb-last${x.w ? ' wait' : ''}">${esc(x.k.reason.label)}, ${esc(ago(x.k.ts, x.k.day))}${x.w ? ', not answered' : ''}</em>` : ''}</span><small class="sc" aria-label="Score ${x.m.score}">${x.m.score}</small></button></div>`).join('') || '<p class="note">Nobody fits this filter. <button type="button" class="linkbtn" data-act="lb-clear">Show everyone</button></p>'}</div>
        </section>`;
    }
    function exportCSV(){
      const { list } = rows(), pick = ui.sel && ui.sel.size ? list.filter(x => ui.sel.has(x.c.id)) : list;
      const safe = v => { v = v == null ? '' : String(v); return /^[=@\t\r]|^[+-](?![\d\s]+$)/.test(v) ? "'" + v : v; }; // stops a name typed as a formula from running in Excel
      const cols = [['Name', x => x.c.name], ['Phone', x => x.c.phone], ['Email', x => x.c.email], ['Segment', x => x.m.segment], ['Labels', x => x.l.map(l => l.name).join('; ')], ['Last contact', x => x.k ? U.iso(new Date(x.k.ts)) : ''], ['Channel', x => x.k ? x.k.chName : ''], ['Reason', x => x.k ? x.k.reason.label + (x.k.reason.guess ? ' (guess)' : '') : ''], ['Waiting for us', x => x.w ? 'yes' : 'no'], ['Last visit', x => x.m.last || ''], ['Next visit', x => x.m.upcoming ? x.m.upcoming.date + ' ' + x.m.upcoming.start : ''], ['Visits', x => x.m.visits], ['Marketing consent', x => BL.marketingOK(x.c.id) ? 'yes' : 'no']];
      api.download('botanica-clients-' + U.today() + '.csv', '\ufeff' + api.csv(pick, cols.map(c => ({ label: c[0], get: x => safe(c[1](x)) }))), 'text/csv');
      if (RL) RL.log('Client list exported', pick.length + ' rows'); toast(pick.length + ' clients exported.');
    }

    /* the top of a profile */
    function labelsHTML(cid){
      const l = BL.forClient(cid), off = BL.switchedOff(cid), edit = BL.canEdit(), has = new Set(l.map(x => x.id));
      return `<div class="lb-line">${l.map(x => BL.chip(x, { remove: edit })).join('') || '<span class="note">No labels yet.</span>'}${edit ? `<button type="button" class="lb-plus" data-act="lb-pick" aria-expanded="${ui.pick}">${ui.pick ? 'Close' : '+ Label'}</button>` : ''}</div>
        ${l.some(x => x.source === 'auto') ? `<details class="lb-why"><summary>Why these labels?</summary><ul class="mini">${l.map(x => `<li><b>${esc(x.name)}</b>: ${esc(x.why)}${x.source === 'auto' ? ' <span class="note">automatic</span>' : ''}</li>`).join('')}</ul></details>` : ''}
        ${off.length ? `<p class="note lb-off">Taken off by hand: ${off.map(x => `${esc(x.name)} (${esc(x.by)})${edit ? ` <button type="button" class="linkbtn" data-act="lb-restore" data-label="${esc(x.id)}">use the rule again</button>` : ''}`).join(', ')}</p>` : ''}
        ${ui.pick && edit ? `<div class="lb-pick">${BL.GROUPS.map(g => { const o = BL.list().filter(x => x.group === g.id && !has.has(x.id)); return o.length ? `<div><h4>${esc(g.name)} <small>${esc(g.hint)}</small></h4><div class="lb-toggles">${o.map(x => `<button type="button" data-act="lb-on" data-label="${esc(x.id)}" aria-label="Add ${esc(x.name)}">${BL.chip(x)}</button>`).join('')}</div></div>` : ''; }).join('')}
          <div class="lb-acts"><label>End date (optional)<input id="lbEnd" class="dbtn sm" type="date" min="${U.today()}"></label><button type="button" class="dbtn sm" data-act="lb-def-new">Make your own label</button></div></div>` : ''}`;
    }
    function glanceHTML(m){
      const cid = m.client.id, g = BL.glance(cid); if (!g) return ''; const k = g.last, edit = BL.canEdit(), up = g.next, s = g.suggest, seeMsg = !RL || RL.can('inbox', 'view') || (k && k.logged);
      const last = k ? `<p class="lb-big">${esc(ago(k.ts, k.day))} <span>${esc(k.chIn)}</span></p>${seeMsg && k.text ? `<p class="lb-q">${esc(k.text.slice(0, 160))}${k.text.length > 160 ? '…' : ''}</p>` : ''}
          <div class="lb-reason"><label for="lbReason">Reason</label>${edit ? `<select id="lbReason" class="dbtn sm" data-key="${esc(k.key)}">${reasonOpts(k.reason.id)}</select>` : `<b>${esc(k.reason.label)}</b>`}${k.reason.guess ? `<span class="lb-guess">${k.reason.from ? `Guess, from “${esc(k.reason.from.toLowerCase())}”` : 'Guess'}</span>${edit ? `<button type="button" class="linkbtn" data-act="lb-confirm" data-key="${esc(k.key)}" data-v="${esc(k.reason.id)}">That's right</button>` : ''}${edit && BL.aiOn() ? `<button type="button" class="linkbtn" data-act="lb-ai" data-key="${esc(k.key)}">Ask our AI</button>` : ''}` : k.reason.by ? `<span class="note">${k.reason.ai ? 'Suggested by our AI' : 'Set by ' + esc(k.reason.by)}</span>` : ''}</div>
          <p class="note">${k.answer ? (k.answer.auto ? esc(k.answer.by) : 'Answered by ' + esc(k.answer.by)) : k.handledBy ? 'Sorted by ' + esc(k.handledBy) : k.waiting ? '<b class="neg">Not answered yet</b>' : 'No answer needed'}${k.sample ? ' <span class="tbc">sample</span>' : ''}</p>` : '<p class="lb-big">No contact on file</p><p class="note">Log a call or a visit to the desk below and it shows here.</p>';
      return `<div class="lb-glance" aria-label="At a glance">
          <div class="lb-cell"><h3>Last contact</h3>${last}</div>
          <div class="lb-cell"><h3>Last thing they did</h3>${g.did ? `<p class="lb-big">${esc(ago(g.did.ts, g.did.day))}</p><p>${esc(g.did.title)}${g.did.text && g.did.type !== 'msg' ? `<br><span class="note">${esc(g.did.text)}</span>` : ''}</p>` : '<p class="lb-big">Nothing yet</p>'}</div>
          <div class="lb-cell"><h3>Waiting on us</h3>${g.waiting.length ? `<ul class="lb-wait">${g.waiting.map(w => `<li>${w.href ? `<a href="${esc(w.href)}">${esc(w.text)}</a>` : esc(w.text)} <span class="note">${w.fid ? (w.late ? 'late, was due ' + U.fmtDate(U.iso(new Date(w.ts))) : 'due today') : esc(ago(w.ts))}</span>${edit ? (w.fid ? ` <button type="button" class="linkbtn" data-act="lb-fu-done" data-id="${esc(w.fid)}">Done</button>` : w.can ? ` <button type="button" class="linkbtn" data-act="lb-sorted" data-key="${esc(w.key)}">Sorted</button>` : '') : ''}</li>`).join('')}</ul>` : '<p class="lb-big">Nothing</p><p class="note">All answered.</p>'}</div>
          <div class="lb-cell"><h3>Next visit</h3>${up ? `<p class="lb-big">${U.fmtDate(up.date)}, ${esc(up.start)}</p><p>${esc((svcBy(up.serviceId) || {}).name || '')}<br><span class="note">with ${esc((staffBy(up.staffId) || {}).name || 'the team')}</span></p>` : `<p class="lb-big">Not booked</p><p class="note">${m.nextExpected ? 'Usually back around ' + U.fmtDate(m.nextExpected) + '.' : 'No pattern yet.'}</p>`}${g.event ? `<p class="note">${esc(g.event.label)}: ${U.fmtDate(g.event.date, { year: 'numeric' })}</p>` : ''}</div>
        </div>
        ${s ? `<div class="lb-next"><div><h3>Suggested next step</h3><p class="lb-big">${esc(s.text)}</p><p class="note">${esc(s.why)}${g.more ? ` ${g.more} more after this one.` : ''}</p>${s.noConsent ? '<p class="note"><b>No marketing consent on file.</b> Keep this for the next time they get in touch or come in.</p>' : ''}</div>
          <div class="lb-acts">${s.href ? `<a class="dbtn sm" href="${esc(s.href)}">Open</a>` : ''}${s.jump ? `<button type="button" class="dbtn sm" data-act="lb-jump" data-to="${esc(s.jump)}">Open</button>` : ''}${edit ? `<button type="button" class="dbtn sm pri" data-act="lb-accept" data-sig="${esc(s.sig)}">Do this today</button><button type="button" class="dbtn sm" data-act="lb-dismiss" data-sig="${esc(s.sig)}">Not now</button>` : ''}</div>
          ${edit && s.draft && !s.noConsent ? `<details class="lb-draft" ${ui.draftOpen ? 'open' : ''}><summary>Message you could send</summary>${composer('next:' + cid, { clientId: cid, text: s.draft, rows: 4 })}</details>` : ''}</div>` : ''}`;
    }
    const KINDS = [['note', 'Staff note'], ['phone', 'Phone call'], ['desk', 'Came to the desk'], ['wa', 'WhatsApp'], ['other', 'Other contact']];
    function historyHTML(m){
      const cid = m.client.id, edit = BL.canEdit(), fu = BL.followUps({ cid }), pins = BL.notes(cid).filter(n => n.pin), F = ui.form || { kind: 'note', text: '', due: '', pin: false, open: false };
      return `<h3 class="h3" id="c360-history">History</h3>
        ${pins.length ? `<div class="lb-pins">${pins.map(n => `<p>${BL.markSVG('flag')}<span>${esc(n.text)} <span class="note">${esc(n.by)}, ${esc(ago(n.at))}</span></span>${edit ? `<button type="button" class="linkbtn" data-act="lb-unpin" data-id="${esc(n.id)}">Unpin</button>` : ''}</p>`).join('')}</div>` : ''}
        ${fu.length ? `<ul class="lb-fu">${fu.map(f => `<li class="${f.late ? 'late' : ''}">${edit ? `<button type="button" class="lb-check" data-act="lb-fu-done" data-id="${esc(f.id)}" aria-label="Mark as done: ${esc(f.text)}"></button>` : ''}<span>${esc(f.text)}</span><span class="note">${f.late ? 'was due ' : f.dueToday ? 'today, ' : ''}${U.fmtDate(f.due)}</span></li>`).join('')}</ul>` : ''}
        ${edit ? `<form id="lbForm" class="lb-form" novalidate><div class="lb-kinds" role="radiogroup" aria-label="What to add">${KINDS.map(k => `<label><input type="radio" name="kind" value="${k[0]}" ${F.kind === k[0] ? 'checked' : ''}><span>${k[1]}</span></label>`).join('')}</div>
          <label class="sr" for="lbText">Text</label><textarea id="lbText" rows="2" placeholder="${F.kind === 'note' ? 'Clients can ask to read notes, so write what you would say to them.' : 'What did they want?'}">${esc(F.text)}</textarea>
          <div class="lb-acts"><label>Remind us on (optional)<input id="lbDue" type="date" class="dbtn sm" min="${U.today()}" value="${esc(F.due)}"></label>
            ${F.kind === 'note' ? `<label class="check"><input type="checkbox" id="lbPin" ${F.pin ? 'checked' : ''}> <span>Pin to the top</span></label>` : `<label>Reason<select id="lbWhy" class="dbtn sm">${opt('', 'Work it out', F.why || '')}${reasonOpts(F.why || '')}</select></label><label class="check"><input type="checkbox" id="lbOpen" ${F.open ? 'checked' : ''}> <span>Still needs an answer</span></label>`}
            <button class="dbtn sm pri" type="submit">${F.kind === 'note' ? 'Save note' : 'Log contact'}</button>${F.sure ? '<button class="dbtn sm" type="button" data-act="lb-sure-save">Save anyway</button>' : ''}</div><p class="err" id="lbErr" role="alert">${esc(F.err || '')}</p></form>` : ''}
        <div class="lb-tlbar"><div class="lb-tabs" role="group" aria-label="Show">${BL.TYPES.map(t => `<button type="button" class="dbtn sm" data-act="lb-tl" data-v="${t[0]}" aria-pressed="${ui.tl.type === t[0]}">${t[1]}</button>`).join('')}</div><label class="sr" for="lbTq">Search the history</label><input id="lbTq" class="dbtn sm" type="search" placeholder="Search the history" value="${esc(ui.tl.q)}"></div>
        <div id="lbTl">${tlHTML(cid)}</div>`;
    }
    function tlHTML(cid){
      const q = ui.tl.q.trim().toLowerCase(), edit = BL.canEdit(), all = BL.timeline(cid).filter(x => (ui.tl.type === 'all' || x.type === ui.tl.type) && (!q || (x.title + ' ' + x.text + ' ' + (x.who || '') + ' ' + (x.reason ? x.reason.label : '')).toLowerCase().includes(q)));
      if (!all.length) return `<p class="note">${q ? 'Nothing matches that search.' : 'Nothing here yet.'}</p>`;
      return `<ol class="lb-tl">${all.slice(0, ui.tl.n).map(x => `<li class="ty-${x.type}${x.ahead ? ' ahead' : ''}"><span class="lb-ico"${x.hex && /^#[0-9a-f]{3,8}$/i.test(x.hex) ? ` style="background:${x.hex};color:#fff"` : ''}>${BL.markSVG(x.mark)}</span><div><p><b>${esc(x.title)}</b>${x.reason && !['booking', 'application', 'enquiry'].includes(x.kind) && x.reason.label !== x.title ? ` <span class="lb-tag">${esc(x.reason.label)}${x.reason.guess ? '?' : ''}</span>` : ''}${x.waiting ? ' <span class="lb-tag wait">not answered</span>' : ''}${x.sample ? ' <span class="tbc">sample</span>' : ''}</p>${x.text ? `<p class="lb-t">${esc(x.text)}</p>` : ''}<p class="note">${x.ahead ? U.fmtDate(U.iso(new Date(x.ts))) : esc(ago(x.ts, x.day))}${x.who ? ', ' + esc(x.who) : ''}${x.byName ? ', matched by name only, please check' : ''}${x.href ? ` <a href="${esc(x.href)}">${esc(x.link || 'Open')}</a>` : ''}${x.jump ? ` <button type="button" class="linkbtn" data-act="lb-jump" data-to="#c360-${esc(x.jump)}">${esc(x.link)}</button>` : ''}${x.nid && edit ? ` <button type="button" class="linkbtn" data-act="${x.pin ? 'lb-unpin' : 'lb-pin'}" data-id="${esc(x.nid)}">${x.pin ? 'Unpin' : 'Pin'}</button> <button type="button" class="linkbtn" data-act="lb-note-del" data-id="${esc(x.nid)}">Delete</button>` : ''}</p></div></li>`).join('')}</ol>${all.length > ui.tl.n ? `<button type="button" class="dbtn sm" data-act="lb-more">Show ${Math.min(20, all.length - ui.tl.n)} more of ${all.length}</button>` : ''}`;
    }
    function dataHTML(m){
      const cid = m.client.id, log = BL.access(cid);
      return `<details class="lb-data"><summary>Client's data and access</summary><p class="note">The download holds what this desk keeps about ${esc(first(m.client.name))}: contact details, hair passport, visits, labels with the reason for each, notes, messages, payments and photos sent for colour. Course applications are kept under Courses.</p>
        <div class="lb-acts">${BL.canEdit() ? '<button type="button" class="dbtn sm" data-act="lb-export">Download their data</button>' : ''}${BL.canErase() ? '<button type="button" class="dbtn sm warn" data-act="lb-erase">Erase labels and notes</button><button type="button" class="dbtn sm warn" data-act="lb-erase-client">Delete this client</button>' : ''}</div>
        ${BL.canErase() ? `<h4>Who opened or changed this record</h4>${log.length ? `<ul class="mini">${log.slice(0, 15).map(x => `<li>${esc(x.what)} <span class="note">${esc(x.by)}${x.role ? ' (' + esc(x.role) + ')' : ''}, ${esc(ago(x.at))}</span></li>`).join('')}</ul>` : '<p class="note">Nobody yet.</p>'}` : ''}</details>`;
    }
    function clientData(cid){
      const c = clientBy(cid), P = S.profiles[cid] || {}, get = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } }, mine = k => get(k).filter(r => r.clientId === cid);
      return Object.assign({ made: new Date().toISOString(), salon: 'Salon Botanica', contact: { name: c.name, phone: c.phone, email: c.email, notes: c.notes, marketing_consent: BL.marketingOK(cid), on_file_since: c.created },
        hair_passport: { allergies: P.allergies, patch_test: P.patchTest, hair_type: P.hairType, products: P.products, birthday: P.dob, birthday_messages: P.dobConsent, crm_notes: P.notes, formulas: S.passport.filter(p => p.clientId === cid).map(p => ({ date: p.date, service: (svcBy(p.serviceId) || {}).name, formula: p.formula })) },
        visits: visitsOf(cid).map(v => ({ date: v.date, service: (svcBy(v.serviceId) || {}).name, stylist: (staffBy(v.staffId) || {}).name, status: v.status, price: v.price })),
        bookings: D.bookings.filter(b => b.clientId === cid && !b.sample).map(b => ({ date: b.date, time: b.start, service: (svcBy(b.serviceId) || {}).name, status: b.status, notes: b.notes })),
        occasions: S.occasions.filter(o => o.clientId === cid).map(o => ({ type: o.type, date: o.date, note: o.note || o.label })), waitlist: S.waitlist.filter(o => o.clientId === cid), club: S.members.filter(o => o.clientId === cid), credit: creditOf(cid), group_bookings: S.events.filter(o => o.clientId === cid),
        referrals: S.referrals.filter(r => r.referrerId === cid || r.newClientId === cid).map(r => ({ date: r.date, code: r.code, role: r.referrerId === cid ? 'referred a friend' : 'came through a friend', status: r.status })),
        colour_memory: CM ? CM.exportFor(cid, S.passport.filter(p => p.clientId === cid)) : undefined,
        ai_summary: (S.sumCache || {})[cid] || '', colour_ideas: mine('botanica.colourref.v1'), colour_try_ons: mine('botanica.tryon.v1'), colour_questions: mine('botanica.tryon.requests') }, BL.exportFor(cid));
    }
    // Deletes the person. Bookings and payments stay for the tax records, without a name.
    async function eraseClient(cid){
      const c = clientBy(cid); if (!c || !BL.canErase()) return;
      const lsj = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      const threads = new Set(BL.contacts(cid).map(k => k.threadId).filter(Boolean)); BL.eraseFor(cid);
      ['visits', 'passport', 'occasions', 'waitlist', 'members', 'events', 'social', 'outbox', 'ledger'].forEach(k => { S[k] = (S[k] || []).filter(x => x.clientId !== cid); });
      S.referrals = S.referrals.filter(r => r.referrerId !== cid).map(r => r.newClientId === cid ? Object.assign(r, { newClientId: '', newName: 'Deleted client' }) : r);
      delete S.profiles[cid]; if (S.sumCache) delete S.sumCache[cid]; save();
      if (CM) CM.eraseFor(cid);
      ['botanica.colourref.v1', 'botanica.tryon.v1', 'botanica.tryon.requests', 'botanica.inbox.interactions', 'botanica.member.members'].forEach(k => { const v = lsj(k); if (Array.isArray(v)) put(k, v.filter(r => r.clientId !== cid)); });
      const th = lsj('botanica.inbox.threads'); if (Array.isArray(th)) put('botanica.inbox.threads', th.filter(t => !threads.has(t.id) && t.clientId !== cid));
      const hd = lsj('botanica.inbox.handles'); if (hd){ Object.keys(hd).forEach(k => { if (hd[k] === cid) delete hd[k]; }); put('botanica.inbox.handles', hd); }
      const nt = lsj('botanica.notify.v1'); if (nt){ nt.sent = (nt.sent || []).filter(x => x.cid !== cid); if (nt.consent) delete nt.consent[cid]; put('botanica.notify.v1', nt); }
      ['payments', 'subs', 'links'].forEach(k => { const v = lsj('botanica.pay.' + k); if (Array.isArray(v)) put('botanica.pay.' + k, v.map(x => x.clientId === cid ? Object.assign(x, { clientName: 'Deleted client', email: '' }) : x)); });
      const co = lsj('botanica.member.checkouts'); if (Array.isArray(co)) put('botanica.member.checkouts', co.filter(x => x.clientId !== cid && !(x.notify && x.notify.cid === cid)));
      if (D.bookings.some(b => b.clientId === cid)) await api.update('clients', cid, { name: 'Deleted client', phone: '', email: '', notes: '', marketing: false, erased: true }); else await api.remove('clients', cid);
      if (RL) RL.log('Client deleted', 'record ' + cid); ui.client = null; toast('Client deleted.'); route(true);
    }

    /* ---------- Labels & follow-ups ---------- */
    R.labels = () => {
      if (!BL){ view.innerHTML = '<section class="panel"><p>assets/labels.js did not load.</p></section>'; return; }
      const ct = BL.counts(), edit = BL.canEdit(), fu = BL.followUps(), rl = BL.rules();
      view.innerHTML = `<section class="panel"><h2>Follow-ups <small>${fu.length ? fu.length + ' open' : 'none open'}</small></h2>${fu.length ? `<ul class="lb-fu">${fu.map(f => `<li class="${f.late ? 'late' : ''}">${edit ? `<button type="button" class="lb-check" data-act="lb-fu-done" data-id="${esc(f.id)}" aria-label="Mark as done: ${esc(f.text)}"></button>` : ''}<span><button type="button" class="linkbtn" data-act="open-client" data-id="${esc(f.cid)}">${esc((clientBy(f.cid) || {}).name || '')}</button>: ${esc(f.text)}</span><span class="note">${f.late ? 'was due ' : f.dueToday ? 'today, ' : ''}${U.fmtDate(f.due)}</span></li>`).join('')}</ul>` : '<p class="note">Set one from any client with "Remind us on".</p>'}</section>
        <section class="panel"><h2>Automatic labels ${edit ? '<button type="button" class="dbtn sm" data-act="lb-rule-new">New rule</button>' : ''}</h2><p class="note" style="margin-top:0">A rule puts the label on and takes it off again. If you add or remove a label by hand, your choice stays.</p>
          <ul class="lb-rules">${rl.map(r => { const l = BL.list({ retired: true }).find(x => x.id === r.labelId); if (!l || l.retired) return ''; return `<li class="${r.on ? '' : 'off'}"><label class="toggle"><input type="checkbox" data-rule="${esc(r.id)}" ${r.on ? 'checked' : ''} ${edit ? '' : 'disabled'} aria-label="${esc(l.name)} rule on"></label><div>${BL.chip(l)}<p>When ${esc(BL.rules.say(r))}.</p></div><button type="button" class="linkbtn" data-act="lb-show" data-id="${esc(l.id)}">${ct[l.id] || 0} client${ct[l.id] === 1 ? '' : 's'}</button>${edit ? `<button type="button" class="dbtn sm" data-act="lb-rule-edit" data-id="${esc(r.id)}">Change</button>` : ''}</li>`; }).join('')}</ul>${edit ? '<button type="button" class="linkbtn" data-act="lb-rules-reset">Put the ready-made rules back</button>' : ''}</section>
        <section class="panel"><h2>All labels ${edit ? '<button type="button" class="dbtn sm" data-act="lb-def-new">New label</button>' : ''}</h2>
          ${BL.GROUPS.map(g => { const l = BL.list().filter(x => x.group === g.id); return `<h3 class="h3">${esc(g.name)} <small>${esc(g.hint)}</small></h3><ul class="lb-lib">${l.map(x => `<li>${BL.chip(x)}<span class="note">${esc(x.desc)}</span><button type="button" class="linkbtn" data-act="lb-show" data-id="${esc(x.id)}">${ct[x.id] || 0}<span class="sr"> clients with ${esc(x.name)}</span></button>${edit ? `<button type="button" class="linkbtn" data-act="lb-def-edit" data-id="${esc(x.id)}">Edit</button>` : ''}</li>`).join('') || '<li class="note">None yet.</li>'}</ul>`; }).join('')}
          <p class="note">Clients can ask to see their labels. Insults, health, origin, religion, sexuality and politics are refused. Allergies and patch tests go in the hair passport.</p></section>
        <section class="panel"><h2>Saved views</h2><ul class="lb-lib">${BL.views().map(v => `<li><button type="button" class="linkbtn" data-act="lb-open-view" data-id="${esc(v.id)}">${esc(v.name)}</button><span></span>${edit ? `<button type="button" class="linkbtn" data-act="lb-view-del" data-id="${esc(v.id)}">Delete</button>` : ''}</li>`).join('')}</ul></section>`;
    };
    function defModal(l){
      l = l || { name: '', group: 'interest', tone: 'sage', mark: '', desc: '' };
      openModal(`<form id="lbDefForm" data-id="${esc(l.id || '')}" novalidate><h2>${l.id ? 'Edit label' : 'New label'}</h2>
        <div class="field"><label for="ldName">Name</label><input id="ldName" maxlength="32" value="${esc(l.name)}" autocomplete="off"><span class="err" id="ldErr" role="alert"></span></div>
        <div class="field"><label for="ldGroup">Group</label><select id="ldGroup">${BL.GROUPS.map(g => opt(g.id, g.name, l.group)).join('')}</select></div>
        <fieldset class="lb-tones"><legend>Colour</legend>${Object.keys(BL.TONES).map(t => `<label><input type="radio" name="tone" value="${t}" ${l.tone === t ? 'checked' : ''}><span class="bl-chip t-${t}">${esc(BL.TONE_NAMES[t])}</span></label>`).join('')}</fieldset>
        <div class="field"><label for="ldMark">Small mark (optional)</label><select id="ldMark">${opt('', 'None', l.mark)}${Object.keys(BL.MARK_NAMES).map(k => opt(k, BL.MARK_NAMES[k], l.mark)).join('')}</select></div>
        <div class="field"><label for="ldDesc">What it means (optional)</label><input id="ldDesc" maxlength="120" value="${esc(l.desc)}"></div>
        <p>Looks like this: <span id="ldPrev">${BL.chip(Object.assign({}, l, { id: 'x', name: l.name || 'Your label' }))}</span></p>
        <div class="acts"><div>${l.id ? '<button type="button" class="dbtn warn" data-act="lb-def-del">Retire label</button>' : ''}</div><div><button type="button" class="dbtn" data-act="lb-close">Cancel</button><button class="dbtn pri" type="submit">Save label</button></div></div></form>`); const n = $('#ldName'); if (n) n.focus();
    }
    const FK = id => (BL.rules.fields().find(f => f.id === id) || {}).kind;
    function condHTML(c, i){
      const k = FK(c.f), id = 'lc' + i;
      return `<div class="lb-cond" data-i="${i}"><label class="sr" for="${id}f">Condition ${i + 1}</label><select id="${id}f" data-c="f">${BL.rules.fields().map(f => opt(f.id, f.label, c.f)).join('')}</select>
        ${k === 'num' ? `<select data-c="op" aria-label="Compare">${opt('>=', 'at least', c.op)}${opt('<=', 'at most', c.op)}</select><input data-c="v" type="number" min="0" value="${esc(c.v == null ? 1 : c.v)}" aria-label="Number">` : k === 'yes' ? `<select data-c="v" aria-label="Yes or no">${opt('yes', 'yes', c.v)}${opt('no', 'no', c.v)}</select>` : k === 'cat' ? `<select data-c="v" aria-label="Service">${opt('colour,balayage', 'Colour or balayage', c.v)}${cats().map(x => opt(x.id, x.name, c.v)).join('')}</select>` : k === 'asked' ? `<select data-c="v" aria-label="Reason">${reasonOpts(c.v)}</select>` : k === 'says' ? `<input data-c="v" type="text" value="${esc(c.v || '')}" placeholder="words, separated by commas" aria-label="Words">` : ''}
        ${['days', 'asked', 'says'].includes(k) ? `<label class="lb-days"><input data-c="days" type="number" min="1" value="${esc(c.days || 30)}"> days</label>` : ''}<button type="button" class="linkbtn" data-act="lb-cond-del" data-i="${i}" aria-label="Remove condition ${i + 1}">Remove</button></div>`;
    }
    function ruleModal(r){
      ui.rule = JSON.parse(JSON.stringify(r || { labelId: BL.list()[0].id, match: 'all', on: true, conds: [{ f: 'asked', v: 'price', days: 30 }] }));
      openModal(`<form id="lbRuleForm" novalidate><h2>${r ? 'Change rule' : 'New rule'}</h2><div class="field"><label for="lrLabel">Put this label on</label><select id="lrLabel">${labelOpts(ui.rule.labelId)}</select></div>
        <div class="field"><label for="lrMatch">When</label><select id="lrMatch">${opt('all', 'all of these are true', ui.rule.match)}${opt('any', 'any of these is true', ui.rule.match)}</select></div><div id="lrConds">${ui.rule.conds.map(condHTML).join('')}</div>
        <div><button type="button" class="dbtn sm" data-act="lb-cond-add">Add a condition</button></div><p class="err" id="lrErr" role="alert"></p>
        <div class="acts"><div>${r && !r.builtin ? '<button type="button" class="dbtn warn" data-act="lb-rule-del">Delete rule</button>' : ''}</div><div><button type="button" class="dbtn" data-act="lb-close">Cancel</button><button class="dbtn pri" type="submit">Save rule</button></div></div></form>`);
    }
    function askModal(title, text, act, btn){ openModal(`<form method="dialog"><h2>${esc(title)}</h2><p>${text}</p><div class="acts"><span></span><div><button class="dbtn" value="no">Keep it</button><button type="button" class="dbtn warn" data-act="${act}">${esc(btn)}</button></div></div></form>`); }
    function saveForm(sure){
      const f = $('#lbForm'), kind = f.elements.kind.value, text = $('#lbText').value, due = $('#lbDue').value, cid = ui.client, why = $('#lbWhy') ? $('#lbWhy').value : '', open = $('#lbOpen') ? $('#lbOpen').checked : false, pin = $('#lbPin') ? $('#lbPin').checked : false;
      const r = kind === 'note' ? BL.addNote(cid, text, { pin, sure }) : BL.addContact(cid, { ch: kind, text, reason: why, answered: !open, sure });
      if (!r.ok){ ui.form = { kind, text, due, pin, why, open, err: r.reason, sure: !!r.canForce || r.kind === 'quote' }; redraw('#lbText'); return; }
      if (due) BL.addFollowUp(cid, text.trim().slice(0, 140), due, { sure: true });
      ui.form = null; toast(kind === 'note' ? 'Note saved.' : 'Contact logged.'); redraw('#lbText');
    }
    const LB = {
      'lb-pick': () => { ui.pick = !ui.pick; redraw('[data-act="lb-pick"]'); },
      'lb-on': t => { const e = $('#lbEnd'); if (say(BL.add(ui.client, t.dataset.label, { until: e ? e.value : '' }))) toast('Label added.'); redraw('[data-act="lb-pick"]'); },
      'lb-off': t => { if (say(BL.remove(ui.client, t.dataset.label))) toast('Label removed.'); redraw('[data-act="lb-pick"]'); },
      'lb-restore': t => { say(BL.restore(ui.client, t.dataset.label)); redraw('[data-act="lb-pick"]'); },
      'lb-filter': t => { const id = t.dataset.id; ui.labels = ui.labels.includes(id) ? ui.labels.filter(x => x !== id) : ui.labels.concat(id); ui.view = '*'; ui.filters = true; ui.client = null; redraw(`[data-act="lb-filter"][data-id="${id}"]`); },
      'lb-clear': () => { applyView({}); ui.view = ''; redraw('#cq'); },
      'lb-sel': () => { ui.sel = ui.sel ? null : new Set(); redraw('[data-act="lb-sel"]'); },
      'lb-sel-all': () => { ui.sel = new Set(rows().list.map(x => x.c.id)); redraw('#lbBulk'); },
      'lb-bulk-add': () => bulk('add'), 'lb-bulk-del': () => bulk('remove'),
      'lb-csv': exportCSV,
      'lb-view-keep': () => openModal(`<form id="lbViewForm" novalidate><h2>Keep this view</h2><div class="field"><label for="lvName">Name</label><input id="lvName" maxlength="50"><span class="err" id="lvErr" role="alert"></span></div><div class="acts"><span></span><div><button type="button" class="dbtn" data-act="lb-close">Cancel</button><button class="dbtn pri" type="submit">Save view</button></div></div></form>`),
      'lb-view-del': t => { BL.views.remove(t.dataset.id); toast('View deleted.'); R.labels(); },
      'lb-open-view': t => { ui.view = t.dataset.id; applyView(BL.views().find(v => v.id === ui.view)); ui.client = null; location.hash = '#clients'; },
      'lb-show': t => { applyView({ labels: [t.dataset.id] }); ui.view = '*'; ui.filters = true; ui.client = null; location.hash = '#clients'; },
      'lb-confirm': t => { if (say(BL.setReason(ui.client, t.dataset.key, t.dataset.v))) toast('Reason confirmed.'); redraw('#lbReason'); },
      'lb-ai': async t => { t.disabled = true; t.textContent = 'Asking…'; try { say(await BL.askAI(ui.client, t.dataset.key)); } catch (err){ toast(err.message); } redraw('#lbReason'); },
      'lb-sorted': t => { if (say(BL.markHandled(ui.client, t.dataset.key))) toast('Marked as sorted.'); redraw('.c360 h2'); },
      'lb-accept': t => { const g = BL.glance(ui.client), s = g && g.suggest; if (!s || s.sig !== t.dataset.sig) return; if (say(BL.addFollowUp(ui.client, s.text, s.due, { sig: s.sig, sure: true }))) toast('Added to today\'s follow-ups.'); badge(); redraw('.c360 h2'); },
      'lb-dismiss': t => { say(BL.dismiss(ui.client, t.dataset.sig)); redraw('.c360 h2'); },
      'lb-fu-done': t => { if (say(BL.doneFollowUp(t.dataset.id))) toast('Follow-up done.'); badge(); if ($('.c360')) redraw('.c360 h2'); else R.labels(); },
      'lb-tl': t => { ui.tl.type = t.dataset.v; ui.tl.n = 12; $$('[data-act="lb-tl"]').forEach(b => b.setAttribute('aria-pressed', b === t)); $('#lbTl').innerHTML = tlHTML(ui.client); },
      'lb-more': () => { const n = ui.tl.n; ui.tl.n += 20; $('#lbTl').innerHTML = tlHTML(ui.client); const li = $$('.lb-tl > li')[n]; if (li){ li.tabIndex = -1; li.focus({ preventScroll: true }); } },
      'lb-pin': t => { say(BL.pinNote(t.dataset.id, true)); redraw('#lbTq'); }, 'lb-unpin': t => { say(BL.pinNote(t.dataset.id, false)); redraw('#lbTq'); },
      'lb-note-del': t => { ui.delNote = t.dataset.id; askModal('Delete this note?', 'It goes for good, for everyone.', 'lb-note-del2', 'Delete note'); },
      'lb-note-del2': () => { closeModal(); if (say(BL.removeNote(ui.delNote))) toast('Note deleted.'); redraw('#lbTq'); },
      'lb-sure-save': () => saveForm(true),
      'lb-jump': t => { const e = $(t.dataset.to); if (e){ e.scrollIntoView({ block: 'start' }); const f = e.matches('form') ? e.querySelector('input') : e; f.tabIndex = f.tabIndex < 0 ? -1 : f.tabIndex; f.focus({ preventScroll: true }); } },
      'lb-export': () => { const c = clientBy(ui.client); api.download('botanica-data-' + asciiUp(c.name).toLowerCase() + '.json', JSON.stringify(clientData(c.id), null, 2), 'application/json'); if (RL) RL.log('Client data downloaded', 'client ' + c.id); toast('Data downloaded.'); },
      'lb-erase': () => askModal('Erase labels and notes?', `This removes every label, note, logged contact and follow-up for <b>${esc(clientBy(ui.client).name)}</b>. Visits and the hair passport stay. It cannot be undone.`, 'lb-erase2', 'Erase'),
      'lb-erase2': () => { closeModal(); if (say(BL.eraseFor(ui.client))) toast('Labels and notes erased.'); route(); },
      'lb-erase-client': () => askModal('Delete this client?', `<b>${esc(clientBy(ui.client).name)}</b> goes from the client list with the passport, photos, messages, labels and notes. Bookings and payments stay for the tax records, without a name. Course applications stay under Courses. It cannot be undone.`, 'lb-erase-client2', 'Delete client'),
      'lb-erase-client2': () => { closeModal(); eraseClient(ui.client); },
      'lb-close': closeModal,
      'lb-def-new': () => defModal(), 'lb-def-edit': t => defModal(BL.list().find(x => x.id === t.dataset.id)),
      'lb-def-del': () => { const id = $('#lbDefForm').dataset.id; ui.delLabel = id; const n = BL.counts()[id] || 0; closeModal(); askModal('Retire this label?', `It comes off ${n} client${n === 1 ? '' : 's'} and its rule stops.`, 'lb-def-del2', 'Retire label'); },
      'lb-def-del2': () => { closeModal(); if (say(BL.retire(ui.delLabel))) toast('Label retired.'); R.labels(); },
      'lb-rule-new': () => ruleModal(), 'lb-rule-edit': t => ruleModal(BL.rules().find(r => r.id === t.dataset.id)),
      'lb-rule-del': () => { BL.rules.remove(ui.rule.id); closeModal(); toast('Rule deleted.'); R.labels(); },
      'lb-rules-reset': () => { say(BL.rules.reset()); toast('Ready-made rules are back.'); R.labels(); },
      'lb-cond-add': () => { readConds(); ui.rule.conds.push({ f: 'visits12', op: '>=', v: 3 }); drawConds(); },
      'lb-cond-del': t => { readConds(); ui.rule.conds.splice(+t.dataset.i, 1); drawConds(); }
    };
    function bulk(what){ const id = $('#lbBulk').value, l = BL.list().find(x => x.id === id); if (!id){ toast('Choose a label first.'); $('#lbBulk').focus(); return; } if (!ui.sel.size){ toast('Select at least one client.'); return; } const r = what === 'add' ? BL.add([...ui.sel], id, { until: $('#lbBulkEnd').value }) : BL.remove([...ui.sel], id); if (say(r)) toast(`${l.name} ${what === 'add' ? 'added to' : 'removed from'} ${r.n} client${r.n === 1 ? '' : 's'}.`); redraw('#lbBulk'); }
    function readConds(){ ui.rule.conds = $$('.lb-cond', modal).map(d => { const o = {}; $$('[data-c]', d).forEach(e => { o[e.dataset.c] = e.value; }); return o; }); }
    const drawConds = () => { $('#lrConds').innerHTML = ui.rule.conds.map(condHTML).join(''); };
    function badge(){ const b = $('#ctFollow'); if (!b || !BL) return; const n = BL.followUps().filter(f => f.late || f.dueToday).length; b.hidden = !n; b.textContent = n; }
    if (BL){
      document.addEventListener('change', e => {
        if (shell.hidden) return; const t = e.target, id = t.id;
        if (id === 'lbView'){ ui.view = t.value; if (t.value !== '*') applyView(BL.views().find(v => v.id === t.value)); ui.client = null; redraw('#lbView'); }
        else if (id === 'lbMatch' || id === 'lbBooked' || id === 'lbSort'){ ui[{ lbMatch: 'match', lbBooked: 'booked', lbSort: 'sort' }[id]] = t.value; if (id !== 'lbSort') ui.view = '*'; redraw('#' + id); }
        else if (id === 'lbWaiting'){ ui.waiting = t.checked; ui.view = '*'; redraw('#lbWaiting'); }
        else if (id === 'lbReason'){ if (say(BL.setReason(ui.client, t.dataset.key, t.value))) toast('Reason saved.'); redraw('#lbReason'); }
        else if (t.dataset.sel){ t.checked ? ui.sel.add(t.dataset.sel) : ui.sel.delete(t.dataset.sel); $('#lbSelN').textContent = ui.sel.size + ' selected'; }
        else if (t.name === 'kind' && t.form && t.form.id === 'lbForm'){ ui.form = { kind: t.value, text: $('#lbText').value, due: $('#lbDue').value }; redraw(`#lbForm [value="${t.value}"]`); }
        else if (t.dataset.rule){ say(BL.rules.toggle(t.dataset.rule, t.checked)); toast('Rule ' + (t.checked ? 'on.' : 'off.')); R.labels(); }
        else if (t.dataset.c === 'f'){ readConds(); const i = +t.closest('.lb-cond').dataset.i, k = FK(t.value); ui.rule.conds[i] = { f: t.value, op: '>=', v: k === 'num' ? 1 : k === 'yes' ? 'yes' : k === 'asked' ? 'price' : k === 'cat' ? 'colour,balayage' : '', days: 30 }; drawConds(); const n = $(`#lc${i}f`); if (n) n.focus(); }
      });
      document.addEventListener('input', e => {
        if (e.target.id === 'lbTq'){ ui.tl.q = e.target.value; ui.tl.n = 12; $('#lbTl').innerHTML = tlHTML(ui.client); }
        const f = e.target.closest && e.target.closest('#lbDefForm'); if (f){ $('#ldPrev').innerHTML = BL.chip({ id: 'x', name: $('#ldName').value.trim() || 'Your label', tone: f.elements.tone.value, mark: $('#ldMark').value }); if (e.target.id === 'ldName'){ const v = e.target.value.trim(), k = v.length > 1 ? BL.checkName(v, f.dataset.id) : { ok: true }; $('#ldErr').textContent = k.ok ? '' : k.reason; } }
      });
      view.addEventListener('toggle', e => { if (e.target.matches('.lb-filter')) ui.filters = e.target.open; if (e.target.matches('.lb-draft')) ui.draftOpen = e.target.open; }, true);
      modal.addEventListener('submit', e => {
        const f = e.target;
        if (f.id === 'lbDefForm'){ e.preventDefault(); const r = BL.define({ id: f.dataset.id || undefined, name: $('#ldName').value, group: $('#ldGroup').value, tone: f.elements.tone.value, mark: $('#ldMark').value, desc: $('#ldDesc').value }); if (!r.ok){ $('#ldErr').textContent = r.reason; $('#ldName').focus(); return; } closeModal(); toast('Label saved.'); $('.c360') ? redraw('[data-act="lb-pick"]') : R.labels(); }
        else if (f.id === 'lbRuleForm'){ e.preventDefault(); readConds(); const r = BL.rules.save(Object.assign({}, ui.rule, { labelId: $('#lrLabel').value, match: $('#lrMatch').value })); if (!r.ok){ $('#lrErr').textContent = r.reason; return; } closeModal(); toast('Rule saved.'); R.labels(); }
        else if (f.id === 'lbViewForm'){ e.preventDefault(); const r = BL.views.save(Object.assign(currentView(), { name: $('#lvName').value })); if (!r.ok){ $('#lvErr').textContent = r.reason; return; } ui.view = r.view.id; closeModal(); toast('View saved.'); redraw('#lbView'); }
      });
    }

    /* ---------- Occasions ---------- */
    R.occasions = () => {
      const list = occasions(60);
      tools.innerHTML = `<span class="note">Next 60 days · nothing is sent automatically</span>`;
      view.innerHTML = `
        <section class="panel"><h2>Upcoming <small>${list.length} in the next 60 days · birthdays only for clients who said yes</small></h2>
          <div class="occ-list">${list.map(o => { const c = clientBy(o.clientId), m = metrics(c); return `<article class="occ-card">
            <header><span class="occ-date"><b>${U.parseISO(o.date).getDate()}</b>${U.parseISO(o.date).toLocaleDateString('en-IE', { month: 'short' })}</span>
              <div><h3>${esc(c.name)} <span class="pill occ-${o.type}">${esc(o.label)}</span></h3><p class="note">${o.away === 0 ? 'Today' : 'In ' + o.away + ' day' + (o.away === 1 ? '' : 's')}${o.note ? ' · ' + esc(o.note) : ''}${m.favStylist ? ' · usually with ' + esc(m.favStylist) : ''}</p></div></header>
            ${composer('occ-' + o.key, { clientId: c.id, task: 'occasion_message', input: { name: c.name, occasion: o.type === 'custom' ? o.label : o.type, date: o.date, stylist: m.favStylist }, subject: o.label + ' from Salon Botanica', text: '', sentKey: o.key, rows: 3 })}
          </article>`; }).join('') || '<p class="note">Nothing coming up.</p>'}</div>
        </section>
        <section class="panel"><h2>Add an occasion</h2>
          <form class="form" id="occForm" novalidate>
            <div class="field"><label for="oc">Client</label><select id="oc" required>${clientOpts(ui.occFor || '')}</select></div>
            <div class="field"><label for="ot">Occasion</label><select id="ot">${Object.keys(OCC).filter(k => k !== 'birthday').map(k => opt(k, OCC[k])).join('')}</select></div>
            <div class="field"><label for="od">Date</label><input id="od" type="date" required value="${U.addDays(U.today(), 30)}"><span class="err" id="od-err"></span></div>
            <div class="field"><label for="ol">Label (for custom) or note</label><input id="ol" placeholder="e.g. Communion, new job"></div>
            <label class="check"><input type="checkbox" id="oy"> <span>Every year (anniversaries)</span></label>
            <div class="full"><button class="dbtn pri" type="submit">Add occasion</button></div>
          </form>
          <p class="note" style="margin:10px 0 0">Birthdays come from the hair passport. Only clients who agreed get a message.</p>
        </section>`;
    };

    /* ---------- Referrals ---------- */
    R.referrals = () => {
      const cfg = S.refCfg, rs = S.referrals;
      const rewarded = rs.filter(r => r.status === 'rewarded').length;
      const issued = S.ledger.filter(l => l.amount > 0).reduce((s, l) => s + l.amount, 0), used = -S.ledger.filter(l => l.amount < 0).reduce((s, l) => s + l.amount, 0);
      const top = {}; rs.forEach(r => { (top[r.referrerId] = top[r.referrerId] || []).push(r); });
      const bal = {}; S.ledger.forEach(l => { bal[l.clientId] = (bal[l.clientId] || 0) + l.amount; });
      tools.innerHTML = `<span class="note">Share link: book.html?ref=CODE</span>`;
      view.innerHTML = `
        <div class="kpis"><div class="kpi"><div class="k">Codes issued</div><div class="v">${D.clients.length}</div><div class="s">one per client</div></div>
          <div class="kpi"><div class="k">Referrals</div><div class="v">${rs.length}</div><div class="s">${rewarded} rewarded · ${rs.length - rewarded} pending</div></div>
          <div class="kpi"><div class="k">Credit issued</div><div class="v">${eur(issued)}</div><div class="s">${eur(used)} used so far</div></div>
          <div class="kpi"><div class="k">The offer</div><div class="v sm">Give ${eur(+cfg.give)} · get ${eur(+cfg.get)}</div><div class="s">${cfg.on ? 'On' : 'Paused'}, ${esc(cfg.rule)}</div></div></div>
        <div class="two">
          <section class="panel"><h2>Referral tree</h2>
            <ul class="tree">${Object.keys(top).filter(id => clientBy(id)).map(id => { const c = clientBy(id); return `<li><b>${esc(c.name)}</b> <span class="pill code">${esc(S.profiles[id].code)}</span>
              <ul>${top[id].map(r => `<li>${esc(r.newName || 'Friend')} <span class="pill st-${r.status === 'rewarded' ? 'active' : 'pending'}">${r.status === 'rewarded' ? 'rewarded' : 'waiting for first visit'}</span>${r.bookingId ? ' <small class="note">booked online</small>' : ''}</li>`).join('')}</ul></li>`; }).join('') || '<li class="note">No referrals yet.</li>'}</ul>
          </section>
          <section class="panel"><h2>Settings</h2>
            <form class="form" id="refForm">
              <label class="toggle full"><input type="checkbox" id="rOn" ${cfg.on ? 'checked' : ''}> Referral codes are on</label>
              <div class="field"><label for="rGive">New client gets (€)</label><input id="rGive" type="number" min="0" step="1" value="${+cfg.give}"></div>
              <div class="field"><label for="rGet">Referrer gets (€)</label><input id="rGet" type="number" min="0" step="1" value="${+cfg.get}"></div>
              <div class="field full"><label for="rRule">When the reward is given</label><input id="rRule" value="${esc(cfg.rule)}"></div>
              <div class="full"><button class="dbtn pri" type="submit">Save</button></div>
            </form>
            <p class="note">Credit is held on the client's profile and taken off a later bill. It is not cash and is set by the salon.</p>
          </section>
        </div>
        <section class="panel"><h2>Rewards ledger</h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Client</th><th>Type</th><th>Note</th><th class="num">Amount</th></tr></thead><tbody>
          ${S.ledger.slice().sort((a, b) => a.date < b.date ? 1 : -1).map(l => `<tr><td class="num" style="text-align:left">${U.fmtDate(l.date)}</td><td>${esc((clientBy(l.clientId) || {}).name || '')}</td><td>${esc(l.kind)}</td><td>${esc(l.note)}</td><td class="num ${l.amount < 0 ? 'neg' : ''}">${l.amount < 0 ? '−' : '+'}${eur(Math.abs(l.amount))}</td></tr>`).join('') || '<tr><td colspan="5" class="note">No rewards yet.</td></tr>'}
          </tbody></table></div>
          <h3 class="h3">Balances</h3>
          <div class="tbl-wrap"><table class="tbl"><tbody>${Object.keys(bal).filter(id => bal[id] > 0 && clientBy(id)).map(id => `<tr><td>${esc(clientBy(id).name)}</td><td class="num">${eur(bal[id])}</td><td style="text-align:right"><button class="dbtn sm" data-act="redeem" data-id="${id}">Use ${eur(Math.min(bal[id], 10))} on a bill</button></td></tr>`).join('') || '<tr><td class="note">No open balances.</td></tr>'}</tbody></table></div>
        </section>`;
    };

    /* ---------- Engagement ---------- */
    R.engagement = () => {
      const rows = D.clients.map(c => metrics(c));
      const counts = {}; SEG.forEach(s => counts[s] = rows.filter(r => r.segment === s).length);
      const list = rows.filter(r => !ui.engSeg || r.segment === ui.engSeg).sort((a, b) => b.score - a.score);
      tools.innerHTML = `<span class="note">Social data: ${SOC.source === 'inbox' ? 'from the inbox module' : 'sample (the inbox has no data for these clients yet)'}</span>`;
      view.innerHTML = `
        <div class="seg-cards">${SEG.map(s => `<button type="button" class="seg-card" data-act="eng-seg" data-v="${s}" aria-pressed="${ui.engSeg === s}"><span class="k">${segPill(s)}</span><span class="v">${counts[s]}</span><span class="bar"><i style="width:${Math.round(counts[s] / rows.length * 100)}%"></i></span><span class="s">${{ VIP: '€1,000+ spent, 7+ visits a year or an active member', Regular: 'coming back on their own rhythm', New: 'first visit in the last 60 days', 'At risk': 'well past their usual return date', Lost: 'no visit for 6 months or more' }[s]}</span></button>`).join('')}</div>
        <section class="panel"><h2>Clients by interaction score <small>visits (12 months) + referrals + social + membership + recency, out of 100${ui.engSeg ? ' · ' + esc(ui.engSeg) + ' only <button class="dbtn sm" data-act="eng-seg" data-v="">Show all</button>' : ''}</small></h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Client</th><th>Segment</th><th>Score</th><th class="num hide-m">Visits 12m</th><th class="num hide-m">Referrals</th><th class="num hide-m">Social</th><th class="hide-m">Last visit</th><th></th></tr></thead><tbody>
          ${list.map(r => `<tr><td><button class="linkbtn" data-act="open-client" data-id="${r.client.id}">${esc(r.client.name)}</button></td><td>${segPill(r.segment)}</td><td><span class="scorebar" role="img" aria-label="${r.score} of 100"><i style="width:${r.score}%"></i></span> <span class="num">${r.score}</span></td><td class="num hide-m">${r.visits12}</td><td class="num hide-m">${r.refs.length}</td><td class="num hide-m">${r.social}</td><td class="hide-m">${r.last ? U.fmtDate(r.last, { year: '2-digit' }) : '—'}</td><td style="text-align:right"><button class="dbtn sm brass" data-act="ai-summary-modal" data-id="${r.client.id}">AI summary</button></td></tr>`).join('')}
          </tbody></table></div></section>`;
    };

    /* ---------- Gloss Club ---------- */
    R.club = () => {
      const act = S.members.filter(m => m.status === 'active' && clientBy(m.clientId));
      const mrr = act.reduce((s, m) => s + (+(S.plans.find(p => p.id === m.planId) || {}).price || 0), 0);
      const soon = S.members.filter(m => m.status === 'active' && m.renews <= U.addDays(U.today(), 14));
      tools.innerHTML = `<span class="note">When live: Stripe subscriptions take the monthly payment</span>`;
      view.innerHTML = `
        <div class="kpis"><div class="kpi"><div class="k">Active members</div><div class="v">${act.length}</div><div class="s">${S.members.filter(m => m.status === 'paused').length} paused</div></div>
          <div class="kpi"><div class="k">Monthly income</div><div class="v">${eur(mrr)}</div><div class="s">at the example prices below</div></div>
          <div class="kpi"><div class="k">Renewals · 14 days</div><div class="v">${soon.length}</div><div class="s">${soon.map(m => esc(first(clientBy(m.clientId).name))).join(', ') || 'none'}</div></div>
          <div class="kpi"><div class="k">Plans</div><div class="v">${S.plans.length}</div><div class="s">example plans for the salon to set</div></div></div>
        <section class="panel"><h2>Plans <small>Example names, perks and prices: the salon decides the real offer</small></h2>
          <div class="plans">${S.plans.map(p => `<form class="plan" data-plan="${p.id}">
            <div class="field"><label for="pn-${p.id}">Name</label><input id="pn-${p.id}" name="name" value="${esc(p.name)}"></div>
            <div class="field"><label for="pp-${p.id}">Price per month (€) <span class="tbc">example</span></label><input id="pp-${p.id}" name="price" type="number" min="0" step="1" value="${+p.price}"></div>
            <div class="field"><label for="pk-${p.id}">Perks, one per line</label><textarea id="pk-${p.id}" name="perks" rows="3">${esc(p.perks)}</textarea></div>
            <button class="dbtn sm pri" type="submit">Save plan</button></form>`).join('')}</div>
        </section>
        <section class="panel"><h2>Members</h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Client</th><th>Plan</th><th class="hide-m">Since</th><th>Renews</th><th>Status</th><th></th></tr></thead><tbody>
          ${S.members.filter(m => clientBy(m.clientId)).map(m => `<tr><td>${esc(clientBy(m.clientId).name)}</td><td>${esc((S.plans.find(p => p.id === m.planId) || {}).name || '')}</td><td class="hide-m">${U.fmtDate(m.started, { year: '2-digit' })}</td><td>${U.fmtDate(m.renews)}${m.status === 'active' && m.renews <= U.addDays(U.today(), 14) ? ' <span class="pill st-pending">soon</span>' : ''}</td><td><span class="pill st-${m.status === 'active' ? 'active' : m.status === 'paused' ? 'pending' : 'declined'}">${esc(m.status)}</span></td>
            <td style="text-align:right;white-space:nowrap">${m.status === 'active' ? `<button class="dbtn sm" data-act="renew" data-id="${m.id}">Record renewal</button> <button class="dbtn sm" data-act="mstat" data-v="paused" data-id="${m.id}">Pause</button>` : m.status === 'paused' ? `<button class="dbtn sm" data-act="mstat" data-v="active" data-id="${m.id}">Resume</button>` : ''} ${m.status !== 'cancelled' ? `<button class="dbtn sm warn" data-act="mstat" data-v="cancelled" data-id="${m.id}">Cancel</button>` : ''}</td></tr>`).join('')}
          </tbody></table></div>
          <form class="inline-form" id="memForm"><label class="sr" for="mc">Client</label><select id="mc" class="dbtn sm">${clientOpts()}</select><label class="sr" for="mp">Plan</label><select id="mp" class="dbtn sm">${S.plans.map(p => opt(p.id, p.name)).join('')}</select><button class="dbtn sm pri" type="submit">Add member</button><button class="dbtn sm brass" type="button" data-act="pay-sub">Start membership (card)</button></form>
          <p class="note" style="margin:6px 0 0">"Add member" records a member who pays in the salon. "Start membership (card)" takes the first month through the salon's gateway and sets up the monthly billing (see Payments &gt; Gloss Club billing).</p>
        </section>`;
    };

    /* ---------- Smart waitlist ---------- */
    R.waitlist = () => {
      const t = U.today(), lim = U.addDays(t, 21);
      const up = D.bookings.filter(b => b.date >= t && b.date <= lim && b.status === 'booked').sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1).slice(0, 80);
      tools.innerHTML = `<span class="note">When live: a cancellation in the diary triggers this automatically</span>`;
      const offers = S.outbox.filter(n => n.kind === 'waitlist').slice(0, 6);
      view.innerHTML = `
        <div class="two">
          <section class="panel"><h2>Simulate a cancellation <small>demo: the diary is not changed</small></h2>
            <form id="simForm" class="inline-form"><label class="sr" for="simB">Appointment</label><select id="simB" class="dbtn sm grow">${up.map(b => opt(b.id, `${U.fmtDate(b.date)} ${b.start} · ${(staffBy(b.staffId) || {}).name} · ${(svcBy(b.serviceId) || {}).name}`)).join('')}</select><button class="dbtn sm brass" type="submit">Cancel it and offer the slot</button></form>
            <p class="note">The first person in line whose dates, stylist and service fit gets a draft message. The next person is offered it if there is no reply.</p>
            <h3 class="h3">Offers and drafts</h3>
            ${offers.length ? offers.map(n => n.clientId ? `<div class="offer"><p class="note" style="margin:0 0 6px">${new Date(n.at).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · to ${esc(clientBy(n.clientId).name)}${n.origin === 'diary' ? ' · from a real cancellation' : ''}</p>${composer('wl-' + n.id, { clientId: n.clientId, text: n.text, subject: 'A slot just opened at Salon Botanica', rows: 3 })}</div>` : `<p class="note">${esc(n.text)}</p>`).join('') : '<p class="note">No offers yet.</p>'}
          </section>
          <section class="panel"><h2>Add to the waitlist</h2>
            <form class="form" id="wlForm" novalidate>
              <div class="field"><label for="wc">Client</label><select id="wc">${clientOpts()}</select></div>
              <div class="field"><label for="wcat">Service</label><select id="wcat">${cats().map(c => opt(c.id, c.name)).join('')}</select></div>
              <div class="field"><label for="ws">Stylist</label><select id="ws">${opt('any', 'Any stylist')}${D.staff.map(s => opt(s.id, s.name)).join('')}</select></div>
              <div class="field"><label for="wf">From</label><input id="wf" type="date" value="${U.addDays(t, 1)}"></div>
              <div class="field"><label for="wt">To</label><input id="wt" type="date" value="${U.addDays(t, 14)}"></div>
              <div class="full"><button class="dbtn pri" type="submit">Add to waitlist</button></div>
            </form>
          </section>
        </div>
        <section class="panel"><h2>In line <small>first come, first offered</small></h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Client</th><th>Service</th><th>Stylist</th><th>Dates</th><th>Status</th><th></th></tr></thead><tbody>
          ${S.waitlist.filter(w => clientBy(w.clientId)).sort((a, b) => a.created < b.created ? -1 : 1).map((w, i) => `<tr><td class="num" style="text-align:left">${i + 1}</td><td>${esc(clientBy(w.clientId).name)}</td><td>${esc(catName(w.cat))}</td><td>${w.staffId === 'any' ? 'Any' : esc((staffBy(w.staffId) || {}).name || '')}</td><td>${U.fmtDate(w.from)} – ${U.fmtDate(w.to)}</td><td><span class="pill st-${w.status === 'waiting' ? 'pending' : w.status === 'offered' ? 'booked' : 'active'}">${esc(w.status)}</span>${w.offer ? ` <small class="note">${U.fmtDate(w.offer.date)} ${w.offer.start}</small>` : ''}</td><td style="text-align:right;white-space:nowrap">${w.status === 'offered' ? `<button class="dbtn sm" data-act="wl" data-v="booked" data-id="${w.id}">Took it</button> <button class="dbtn sm" data-act="wl" data-v="waiting" data-id="${w.id}">Declined</button>` : ''} <button class="dbtn sm warn" data-act="wl-del" data-id="${w.id}">Remove</button></td></tr>`).join('') || '<tr><td colspan="7" class="note">Nobody is waiting.</td></tr>'}
          </tbody></table></div></section>`;
    };

    /* ---------- Rebooking reminders ---------- */
    R.rebook = () => {
      const list = rebookList();
      tools.innerHTML = `<span class="note">Due in the next 14 days or overdue, with nothing booked</span>`;
      view.innerHTML = `
        <section class="panel"><h2>Rules <small>days after a visit before the reminder</small></h2>
          <form id="rbForm" class="rules">${cats().map(c => `<div class="field"><label for="rb-${c.id}">${esc(c.name)}</label><input id="rb-${c.id}" name="${c.id}" type="number" min="0" step="7" value="${+S.rebook[c.id] || 0}"><span class="hint">${+S.rebook[c.id] ? 'about ' + Math.round(S.rebook[c.id] / 7) + ' weeks' : 'off'}</span></div>`).join('')}<button class="dbtn pri sm" type="submit">Save rules</button></form>
        </section>
        <section class="panel"><h2>Ready to remind <small>${list.length} clients</small></h2>
          <div class="occ-list">${list.map(x => { const c = x.m.client, st = x.m.lastV ? staffBy(x.m.lastV.staffId) : null, sv = svcBy(x.m.lastV.serviceId) || {};
            const link = absURL(`book.html?${st ? 'stylist=' + st.id + '&' : ''}service=${sv.id || x.cat}`);
            const when = x.away < 0 ? 'now' : x.away === 0 ? 'today' : 'in ' + x.away + ' days';
            const text = `Hi ${first(c.name)}, it's been ${Math.round(days(x.m.last, U.today()) / 7)} weeks since your ${String(sv.name || catName(x.cat)).toLowerCase()}${st ? ' with ' + st.name : ''}. Your ${catName(x.cat).toLowerCase()} is due ${when}. Want us to hold a time for you? Pick one here: ${link}`;
            return `<article class="occ-card"><header><span class="occ-date ${x.away < 0 ? 'late' : ''}"><b>${x.away < 0 ? -x.away : x.away}</b>${x.away < 0 ? 'days late' : 'days'}</span>
              <div><h3>${esc(c.name)} ${segPill(x.m.segment)}</h3><p class="note">${esc(catName(x.cat))} due ${U.fmtDate(x.due)} (rule: ${Math.round(x.gap / 7)} weeks) · last visit ${U.fmtDate(x.m.last)}</p></div></header>
              ${composer('rb-' + c.id, { clientId: c.id, text, subject: 'Time for your ' + catName(x.cat).toLowerCase() + '?', rows: 3, sentKey: 'rb:' + c.id + ':' + x.due })}</article>`; }).join('') || '<p class="note">Nobody is due.</p>'}</div>
        </section>`;
    };

    /* ---------- Review requests ---------- */
    R.reviews = () => {
      const t = U.today(), from = U.addDays(t, -7), seen = {};
      const recent = D.clients.map(c => visitsOf(c.id).filter(v => v.status === 'done' && v.date >= from && v.date <= t).pop()).filter(Boolean).sort((a, b) => a.date < b.date ? 1 : -1);
      recent.forEach(v => seen[v.clientId] = 1);
      const link = S.review.link || '';
      tools.innerHTML = `<span class="note">Visits in the last 7 days</span>`;
      view.innerHTML = `
        <section class="panel"><h2>Google review link</h2>
          <form id="rvForm" class="inline-form"><label class="sr" for="rvLink">Review link</label><input id="rvLink" class="dbtn sm grow" type="url" placeholder="https://g.page/r/…/review" value="${esc(link)}"><button class="dbtn sm pri" type="submit">Save link</button></form>
          <p class="note">Get it from Google Business Profile, "Ask for reviews". ${link ? '' : '<b>Not set yet:</b> messages show [your review link].'}</p>
          <div class="demo-banner" role="note"><b>No gating</b><span>Every client gets the same message and the same link, happy or not. Filtering who is asked breaks Google's review rules.</span></div>
        </section>
        <section class="panel"><h2>Ask after the visit <small>${recent.length} recent visits</small></h2>
          <div class="occ-list">${recent.map(v => { const c = clientBy(v.clientId), st = staffBy(v.staffId) || {};
            const text = `Hi ${first(c.name)}, thank you for coming in to see ${st.name || 'us'}${v.date === t ? ' today' : ''}. If you have a minute, a Google review helps a small salon like ours a lot: ${link || '[your review link]'}. Thank you! Salon Botanica`;
            return `<article class="occ-card"><header><span class="occ-date"><b>${U.parseISO(v.date).getDate()}</b>${U.parseISO(v.date).toLocaleDateString('en-IE', { month: 'short' })}</span><div><h3>${esc(c.name)}</h3><p class="note">${esc((svcBy(v.serviceId) || {}).name || '')} with ${esc(st.name || '')}${v.src === 'diary' ? ' · from the diary' : ' · sample visit'}</p></div></header>
            ${composer('rv-' + v.id, { clientId: c.id, text, subject: 'Thank you from Salon Botanica', rows: 3, sentKey: 'rv:' + v.id })}</article>`; }).join('') || '<p class="note">No visits in the last 7 days.</p>'}</div>
        </section>`;
    };

    /* ---------- Debs & weddings ---------- */
    R.events = () => {
      const ev = S.events.slice().sort((a, b) => a.date < b.date ? -1 : 1);
      tools.innerHTML = `<span class="note">Group bookings, trials and deposits</span>`;
      view.innerHTML = `<div class="ev-list">${ev.map(e => { const c = clientBy(e.clientId) || {}; const value = e.perHead ? e.perHead * e.party.length : null; const away = days(U.today(), e.date);
          return `<article class="panel ev-card"><h2>${esc(e.title)} <small>${esc(c.name || '')} · ${U.fmtDate(e.date, { weekday: 'long', month: 'long', year: 'numeric' })} · ${away >= 0 ? 'in ' + away + ' days' : 'done'}</small></h2>
          <div class="ev-grid">
            <div><h3 class="h3">Party of ${e.party.length}</h3><ul class="mini">${e.party.map(p => `<li>${esc(p)}</li>`).join('')}</ul><p class="note">First chair ${esc(e.startTime || '')}. ${esc((svcBy(e.serviceId) || {}).name || '')}${value ? ', from ' + U.money(e.perHead) + ' each ≈ ' + eur(value) : ''}.</p></div>
            <div><h3 class="h3">Trial</h3>${e.trialDate ? `<p>${U.fmtDate(e.trialDate, { weekday: 'long', month: 'long' })} ${e.trialBooked ? '<span class="pill st-active">booked</span>' : '<span class="pill st-pending">not booked</span>'}</p>` : '<p class="note">No trial planned.</p>'}
              <p style="display:flex;gap:6px;flex-wrap:wrap"><a class="dbtn sm" target="_blank" rel="noopener" href="book.html?service=sty-upstyle${e.trialDate ? '&date=' + e.trialDate : ''}">Book the trial</a>${e.trialDate && !e.trialBooked ? `<button class="dbtn sm" data-act="ev-trial" data-id="${e.id}">Mark trial booked</button>` : ''}</p></div>
            <div><h3 class="h3">Deposit</h3>
              <label class="toggle"><input type="checkbox" data-act="ev-dep" data-id="${e.id}" ${e.deposit ? 'checked' : ''}> Deposit required</label><br>
              ${e.deposit ? `<label class="toggle" style="margin-top:8px"><input type="checkbox" data-act="ev-paid" data-id="${e.id}" ${e.depositPaid ? 'checked' : ''}> Deposit paid</label>` : ''}
              ${e.deposit && !e.depositPaid ? '<p class="note">Flag: chairs are held, deposit not in yet.</p>' : ''}</div>
          </div>${e.notes ? `<p class="note" style="margin:10px 0 0">${esc(e.notes)}</p>` : ''}
          <p style="margin:12px 0 0"><button class="dbtn sm warn" data-act="ev-del" data-id="${e.id}">Remove</button></p></article>`; }).join('') || '<p class="note">No group bookings yet.</p>'}</div>
        <section class="panel"><h2>New group booking</h2>
          <form class="form" id="evForm" novalidate>
            <div class="field"><label for="et">Type</label><select id="et">${opt('wedding', 'Wedding')}${opt('debs', 'Debs')}${opt('graduation', 'Graduation')}${opt('other', 'Other event')}</select></div>
            <div class="field"><label for="ec">Main contact</label><select id="ec">${clientOpts()}</select></div>
            <div class="field"><label for="ed">Event date</label><input id="ed" type="date" value="${U.addDays(U.today(), 60)}"></div>
            <div class="field"><label for="es">First chair</label><input id="es" type="time" value="08:00"></div>
            <div class="field"><label for="etr">Trial date (optional)</label><input id="etr" type="date"></div>
            <div class="field"><label for="ep">People, one per line</label><textarea id="ep" rows="3" placeholder="Bride&#10;Bridesmaid: Ann"></textarea></div>
            <label class="check"><input type="checkbox" id="edep" checked> <span>Deposit required</span></label>
            <div class="field full"><label for="en">Notes</label><input id="en"></div>
            <div class="full"><button class="dbtn pri" type="submit">Add group booking</button></div>
          </form></section>`;
    };

    /* ---------- AI settings ---------- */
    R.ai = () => {
      const s = AI.settings(), cnt = AI.counters(), P = AI.PROVIDERS;
      const log = AI.usage().slice(-40).reverse();
      tools.innerHTML = `<button class="dbtn warn" data-act="ai-reset">Reset usage counters</button>`;
      view.innerHTML = `
        <div class="demo-banner" role="note" style="margin-bottom:14px"><b>${s.mode === 'live' ? 'Live mode' : 'Demo mode'}</b><span>${s.mode === 'live' ? 'Calls go to your proxy URL. Your provider bills your own subscription.' : 'Every AI button returns a template answer. No network calls, no cost.'}</span></div>
        <div class="two">
          <section class="panel"><h2>Connection</h2>
            <form class="form" id="aiForm" novalidate>
              <div class="field"><label for="aMode">Mode</label><select id="aMode">${opt('demo', 'Demo (no calls)', s.mode)}${opt('live', 'Live (through my proxy)', s.mode)}</select></div>
              <div class="field"><label for="aProv">Text provider</label><select id="aProv">${['openai', 'anthropic', 'gemini', 'compatible'].map(k => opt(k, P[k].label, s.provider)).join('')}</select></div>
              <div class="field"><label for="aImg">Image provider (try-on)</label><select id="aImg">${['fal', 'replicate', 'openai', 'gemini', 'compatible'].map(k => opt(k, P[k].label, s.imageProvider)).join('')}</select></div>
              <div class="field"><label for="aBase">Base URL <span class="hint">(OpenAI-compatible only)</span></label><input id="aBase" type="url" value="${esc(s.baseUrl)}" placeholder="${esc(P.compatible.base)}"></div>
              <div class="field full"><label for="aProxy">Proxy URL (Supabase Edge Function)</label><input id="aProxy" type="url" value="${esc(s.proxyUrl)}" placeholder="https://YOUR-PROJECT.supabase.co/functions/v1/ai-proxy"></div>
              <div class="field full"><label for="aKey">API key <span class="hint">(demo only: kept in this browser, never sent anywhere)</span></label><input id="aKey" type="password" autocomplete="off" value="${esc(s.apiKey)}" placeholder="Leave empty in the demo"><span class="hint">In production the key goes into the proxy's secrets: <code>supabase secrets set AI_API_KEY=…</code>. It must never live in the browser.</span></div>
              <div class="field full"><label for="aTone">House voice</label><input id="aTone" value="${esc(s.tone)}"></div>
              <div class="full"><button class="dbtn pri" type="submit">Save connection</button></div>
            </form>
          </section>
          <section class="panel"><h2>Try a task</h2>
            <form id="aiTest" class="form" novalidate>
              <div class="field"><label for="tTask">Task</label><select id="tTask">${Object.keys(AI.TASKS).filter(k => k !== 'tryon_image').map(k => opt(k, AI.TASKS[k].label)).join('')}</select></div>
              <div class="field"><label for="tIn">Input</label><input id="tIn" value="Ciara asked: how much is a half head balayage?"></div>
              <div class="full"><button class="dbtn brass" type="submit">Run</button></div>
              <div class="full ai-out" id="tOut" aria-live="polite">The answer shows here. Try-on images are tested on the public try-on page.</div>
            </form>
          </section>
        </div>
        <section class="panel"><h2>Tasks, models and limits <small>${esc(AI.monthKey())} · per-client limits stop one person using the whole allowance</small></h2>
          <form id="taskForm"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Task</th><th>On</th><th>Model</th><th class="num">Monthly cap</th><th class="num">Per client</th><th>Used this month</th></tr></thead><tbody>
          ${Object.keys(AI.TASKS).map(k => { const T = AI.TASKS[k], cf = s.tasks[k], u = cnt[k]; const pv = T.kind === 'image' ? P[s.imageProvider] : P[s.provider];
            return `<tr data-task="${k}"><td><b>${esc(T.label)}</b><br><small class="note">${k} · ${T.who === 'public' ? 'public page' : 'staff only'}</small></td>
            <td><label class="toggle"><input type="checkbox" name="on" ${cf.on ? 'checked' : ''} aria-label="${esc(T.label)} on"></label></td>
            <td><input name="model" value="${esc(cf.model)}" placeholder="${esc((pv && (T.kind === 'image' ? pv.image : pv.text)) || 'model name')}" aria-label="${esc(T.label)} model"></td>
            <td class="num"><input class="num" name="monthCap" type="number" min="0" value="${+cf.monthCap}" style="width:84px" aria-label="${esc(T.label)} monthly cap"></td>
            <td class="num"><input class="num" name="clientCap" type="number" min="0" value="${+cf.clientCap}" style="width:70px" aria-label="${esc(T.label)} per-client cap"></td>
            <td><span class="scorebar" role="img" aria-label="${u.used} of ${u.cap || 'unlimited'}"><i style="width:${u.cap ? Math.min(100, Math.round(u.used / u.cap * 100)) : 0}%"></i></span> <span class="num">${u.used}/${u.cap || '∞'}</span></td></tr>`; }).join('')}
          </tbody></table></div><p class="note">0 means no limit. Model left empty uses the suggestion shown. Check your provider's current model names before going live.</p><button class="dbtn pri" type="submit">Save tasks and limits</button></form>
        </section>
        <section class="panel"><h2>Usage log <small>last 40 calls, this browser</small></h2>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Task</th><th>Client</th><th>Mode</th><th class="num">Tokens</th><th>Result</th></tr></thead><tbody>
          ${log.map(u => `<tr><td class="num" style="text-align:left">${new Date(u.at).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(u.task)}</td><td>${esc(u.clientId ? ((clientBy(u.clientId) || {}).name || u.clientId) : '—')}</td><td>${esc(u.mode)}</td><td class="num">${(u.tokensIn || 0) + (u.tokensOut || 0)}</td><td>${u.ok ? '<span class="pill st-active">ok</span>' : `<span class="pill st-no-show">${esc(u.error || 'error')}</span>`}</td></tr>`).join('') || '<tr><td colspan="6" class="note">No calls yet.</td></tr>'}
          </tbody></table></div></section>`;
    };

    /* ---------- events ---------- */
    async function aiDraft(key, btn){
      const o = drafts[key]; if (!o) return;
      const box = btn.closest('[data-cmp]'), note = $('.cmp-note', box);
      btn.disabled = true; const lbl = btn.textContent; btn.textContent = 'Drafting…';
      try { const r = await AI.run(o.task, o.input, { clientId: o.clientId, source: 'crm' }); $('[data-cmp-text]', box).value = r.text; syncLinks(box); note.textContent = r.demo ? 'Demo draft (template). Edit before sending.' : 'AI draft. Check it before sending.'; }
      catch (err){ note.textContent = err.message; }
      btn.disabled = false; btn.textContent = lbl === 'Draft with AI' ? 'Redraft with AI' : lbl;
    }
    async function summary(id, target, meta){
      const c = clientBy(id), m = metrics(c);
      target.textContent = 'Writing…';
      try {
        const r = await AI.run('client_summary', { client: { name: c.name }, metrics: { segment: m.segment, visits: m.visits, spend: m.spend, avgDays: m.avgDays, favStylist: m.favStylist, favService: m.favService, overdue: m.overdue, overdueDays: m.overdueDays, nextExpected: m.nextExpected ? U.fmtDate(m.nextExpected) : '', allergies: m.allergies, patchDue: m.patchDue, referrals: m.refs.length, noShows: m.noShows, lastFormula: m.lastFormula } }, { clientId: id, source: 'crm' });
        target.textContent = r.text; S.sumCache = S.sumCache || {}; S.sumCache[id] = r.text; save();
        if (meta) meta.textContent = (r.demo ? 'Demo template' : r.usage.model) + ' · ' + ((r.usage.tokensIn || 0) + (r.usage.tokensOut || 0)) + ' tokens';
      } catch (err){ target.textContent = err.message; }
    }
    view.addEventListener('input', e => { const box = e.target.closest('[data-cmp]'); if (box && e.target.matches('[data-cmp-text]')) syncLinks(box); });
    document.addEventListener('click', async e => {
      const t = e.target.closest('[data-act]'); if (!t || shell.hidden) return;
      const a = t.dataset.act, id = t.dataset.id;
      if (BL && LB[a]){ LB[a](t); return; }
      if (a === 'pick-client'){ ui.client = id; ui.pick = false; ui.form = null; ui.tl = { type: 'all', q: '', n: 12 }; const y = $('.client-list').scrollTop; requestAnimationFrame(() => { const l = $('.client-list'); if (l) l.scrollTop = y; }); R.clients(); const h = $('.c360 h2'); if (h){ h.setAttribute('tabindex', '-1'); h.focus(); } if (innerWidth < 1100) $('.c360').scrollIntoView(); }
      else if (a === 'seg'){ ui.seg = t.dataset.v; ui.view = ui.seg || filtersOn() ? '*' : ''; R.clients(); }
      else if (a === 'open-client'){ if (modal.open) closeModal(); ui.client = id; ui.view = ''; applyView({}); location.hash = '#clients'; }
      else if (a === 'occ-for'){ ui.occFor = id; }
      else if (a === 'eng-seg'){ ui.engSeg = ui.engSeg === t.dataset.v ? '' : t.dataset.v; R.engagement(); }
      else if (a === 'ai-draft'){ aiDraft(t.dataset.key, t); }
      else if (a === 'copy'){ const box = t.closest('[data-cmp]'); const ok = await copyText($('[data-cmp-text]', box).value); $('.cmp-note', box).textContent = ok ? 'Copied.' : 'Select the text and copy it.'; }
      else if (a === 'mark-sent'){ const o = drafts[t.dataset.key]; S.sent[o.sentKey] = U.today(); save(); t.textContent = 'Sent ' + U.fmtDate(U.today()); toast('Logged as sent. Nothing was sent by the app.'); }
      else if (a === 'ai-summary'){ summary(id, $('#aiSum'), $('#aiSumMeta')); }
      else if (a === 'ai-summary-modal'){ const c = clientBy(id); openModal(`<form method="dialog"><h2>${esc(c.name)}</h2><div class="ai-out" id="mSum">Writing…</div><p class="note" id="mMeta"></p><div class="acts"><span></span><div><button type="button" class="dbtn" data-act="open-client" data-id="${id}">Open profile</button><button class="dbtn pri" value="close">Close</button></div></div></form>`); summary(id, $('#mSum'), $('#mMeta')); }
      else if (a === 'redeem'){ const amt = Math.min(creditOf(id), 10); S.ledger.push({ id: uid('l'), date: U.today(), clientId: id, amount: -amt, kind: 'redeemed', referralId: '', note: 'Taken off a bill' }); save(); toast(eur(amt) + ' credit used.'); R.referrals(); }
      else if (a === 'pay-sub'){
        const P = window.BotanicaPay; if (!P){ toast('The payments module is still loading. Try again in a second.'); return; }
        const cid = $('#mc').value, pid = $('#mp').value, plan = S.plans.find(p => p.id === pid), c = clientBy(cid);
        if (!c || !plan) return;
        if (S.members.find(m => m.clientId === cid && m.status !== 'cancelled')){ toast('Already a member.'); return; }
        const r = await P.subscribe(pid, cid, { planName: plan.name, amount: +plan.price, clientName: c.name });
        if (r.status === 'paid'){ S.members.push({ id: uid('m'), clientId: cid, planId: pid, started: U.today(), renews: nextRenew(U.today()), status: 'active', payments: [{ date: U.today(), amount: +plan.price, ref: r.paymentId }], fee: +plan.price, subId: r.subscriptionId, provider: r.provider }); save(); toast('Membership started: first month paid via ' + P.label(r.provider) + '.'); R.club(); }
        else toast(r.status === 'pending' ? 'Finishing on the gateway page.' : 'Not started: ' + (r.reason === 'cancelled' ? 'checkout closed' : (r.reason || 'payment failed')) + '.');
      }
      else if (a === 'renew'){ const m = S.members.find(x => x.id === id); m.payments.push({ date: U.today(), amount: (S.plans.find(p => p.id === m.planId) || {}).price }); const d = U.parseISO(m.renews); d.setMonth(d.getMonth() + 1); m.renews = U.iso(d); save(); toast('Renewal recorded. Next: ' + U.fmtDate(m.renews)); R.club(); }
      else if (a === 'mstat'){ const m = S.members.find(x => x.id === id); m.status = t.dataset.v; if (m.status === 'active') m.renews = nextRenew(m.renews < U.today() ? U.today() : m.renews); save(); R.club(); }
      else if (a === 'wl'){ const w = S.waitlist.find(x => x.id === id); w.status = t.dataset.v; if (w.status === 'waiting') w.offer = null; save(); R.waitlist(); }
      else if (a === 'wl-del'){ S.waitlist = S.waitlist.filter(x => x.id !== id); save(); R.waitlist(); }
      else if (a === 'ev-trial'){ S.events.find(x => x.id === id).trialBooked = true; save(); R.events(); }
      else if (a === 'ev-del'){ S.events = S.events.filter(x => x.id !== id); save(); R.events(); }
      else if (a === 'ai-reset'){ AI.resetUsage(); toast('Usage counters reset.'); R.ai(); }
      else if (a === 'crm-reset'){ localStorage.removeItem(KEY); if (CM) CM.reset(); if (BL) BL.reset(); ui.view = ''; applyView({}); toast('CRM demo data reset.'); route(); }
      else if (a === 'logout'){ sessionStorage.removeItem('sb-dash'); location.reload(); }
    });
    view.addEventListener('change', e => {
      const t = e.target; if (!t.dataset.act) return;
      const ev = S.events.find(x => x.id === t.dataset.id); if (!ev) return;
      if (t.dataset.act === 'ev-dep') ev.deposit = t.checked;
      if (t.dataset.act === 'ev-paid') ev.depositPaid = t.checked;
      save(); R.events();
    });
    view.addEventListener('submit', async e => {
      const f = e.target; e.preventDefault();
      if (f.id === 'lbForm') saveForm();
      else if (f.id === 'ppForm'){ const P = S.profiles[ui.client]; Object.assign(P, { allergies: $('#pAll').value.trim(), patchTest: $('#pPatch').value, hairType: $('#pType').value.trim(), products: $('#pProd').value.trim(), dob: $('#pDob').value, dobConsent: $('#pDobOk').checked, notes: $('#pNotes').value.trim() }); save(); toast('Passport saved.'); R.clients(); }
      else if (f.id === 'occForm'){ const d = $('#od').value; if (!d){ $('#od').setAttribute('aria-invalid', 'true'); $('#od-err').textContent = 'Pick a date.'; return; } const type = $('#ot').value; S.occasions.push({ id: uid('o'), clientId: $('#oc').value, type, date: d, yearly: $('#oy').checked, label: type === 'custom' ? ($('#ol').value.trim() || 'Custom') : '', note: type === 'custom' ? '' : $('#ol').value.trim() }); ui.occFor = ''; save(); toast('Occasion added.'); R.occasions(); }
      else if (f.id === 'refForm'){ Object.assign(S.refCfg, { on: $('#rOn').checked, give: Math.max(0, +$('#rGive').value || 0), get: Math.max(0, +$('#rGet').value || 0), rule: $('#rRule').value.trim() || S.refCfg.rule }); save(); toast('Referral settings saved.'); R.referrals(); }
      else if (f.dataset.plan){ const p = S.plans.find(x => x.id === f.dataset.plan), fd = new FormData(f); Object.assign(p, { name: fd.get('name').trim() || p.name, price: Math.max(0, +fd.get('price') || 0), perks: fd.get('perks') }); save(); toast('Plan saved.'); R.club(); }
      else if (f.id === 'memForm'){ const cid = $('#mc').value; if (S.members.find(m => m.clientId === cid && m.status !== 'cancelled')){ toast('Already a member.'); return; } S.members.push({ id: uid('m'), clientId: cid, planId: $('#mp').value, started: U.today(), renews: nextRenew(U.today()), status: 'active', payments: [] }); save(); toast('Member added.'); R.club(); }
      else if (f.id === 'simForm'){ const b = D.bookings.find(x => x.id === $('#simB').value); if (!b) return; const n = offerSlot(b, 'simulated'); save(); toast(n ? 'Offered to ' + first(clientBy(n.clientId).name) + '. Draft ready.' : 'Nobody matches. The slot stays open online.'); R.waitlist(); }
      else if (f.id === 'wlForm'){ const fr = $('#wf').value, to = $('#wt').value; if (!fr || !to || to < fr){ toast('Check the dates.'); return; } S.waitlist.push({ id: uid('w'), clientId: $('#wc').value, cat: $('#wcat').value, staffId: $('#ws').value, from: fr, to, created: new Date().toISOString().slice(0, 19), status: 'waiting' }); save(); toast('Added to the waitlist.'); R.waitlist(); }
      else if (f.id === 'rbForm'){ cats().forEach(c => { S.rebook[c.id] = Math.max(0, +f.elements[c.id].value || 0); }); save(); toast('Rules saved.'); R.rebook(); }
      else if (f.id === 'rvForm'){ S.review.link = $('#rvLink').value.trim(); save(); toast('Review link saved.'); R.reviews(); }
      else if (f.id === 'evForm'){ const party = $('#ep').value.split('\n').map(s => s.trim()).filter(Boolean); const ups = svcBy('sty-upstyle'); const type = $('#et').value; S.events.push({ id: uid('e'), type, title: { wedding: 'Wedding party', debs: 'Debs group', graduation: 'Graduation group', other: 'Group booking' }[type] + (party.length ? ' of ' + party.length : ''), clientId: $('#ec').value, date: $('#ed').value || U.today(), party: party.length ? party : ['Main contact'], serviceId: 'sty-upstyle', perHead: ups ? ups.price : null, trialDate: $('#etr').value, trialBooked: false, deposit: $('#edep').checked, depositPaid: false, startTime: $('#es').value, notes: $('#en').value.trim() }); save(); toast('Group booking added.'); R.events(); }
      else if (f.id === 'aiForm'){ AI.saveSettings({ mode: $('#aMode').value, provider: $('#aProv').value, imageProvider: $('#aImg').value, baseUrl: $('#aBase').value.trim(), proxyUrl: $('#aProxy').value.trim(), apiKey: $('#aKey').value, tone: $('#aTone').value.trim() }); toast('Connection saved.'); R.ai(); }
      else if (f.id === 'taskForm'){ const patch = {}; $$('tr[data-task]', f).forEach(tr => { patch[tr.dataset.task] = { on: tr.querySelector('[name=on]').checked, model: tr.querySelector('[name=model]').value.trim(), monthCap: Math.max(0, +tr.querySelector('[name=monthCap]').value || 0), clientCap: Math.max(0, +tr.querySelector('[name=clientCap]').value || 0) }; }); AI.saveSettings({ tasks: patch }); toast('Tasks and limits saved.'); R.ai(); }
      else if (f.id === 'aiTest'){ const task = $('#tTask').value, txt = $('#tIn').value, out = $('#tOut'); out.textContent = 'Running…';
        const input = { caption: { topic: txt, service: 'balayage', platform: 'instagram' }, reply: { name: 'Ciara', message: txt }, client_summary: { client: { name: 'Aoife Byrne' }, metrics: { segment: 'VIP', visits: 12, spend: 1900, avgDays: 42 } }, occasion_message: { name: 'Aoife', occasion: 'birthday', stylist: 'Isolde' }, consult: { question: txt, goal: txt } }[task];
        try { const r = await AI.run(task, input, { source: 'settings-test' }); out.textContent = r.text; } catch (err){ out.textContent = err.message; } }
    });
  }

  /* =====================================================================
     PUBLIC COLOUR TRY-ON (tryon.html)
     ===================================================================== */
  function tryon(){
    const root = $('#toForm'); if (!root) return;
    const AI = window.BotanicaAI;
    const SHADES = [
      { id: 'honey', name: 'Honey blonde', hex: '#C99A5B' }, { id: 'champagne', name: 'Champagne', hex: '#E0C9A2' },
      { id: 'copper', name: 'Copper', hex: '#B5542A' }, { id: 'auburn', name: 'Auburn', hex: '#7E2F22' },
      { id: 'rose', name: 'Rose gold', hex: '#C98A7E' }, { id: 'chestnut', name: 'Chestnut', hex: '#6B4329' },
      { id: 'mocha', name: 'Mocha', hex: '#4A3428' }, { id: 'ash', name: 'Ash brown', hex: '#6E6458' }
    ];
    const STYLES = [
      { id: 'balayage', name: 'Balayage', book: 'balayage', note: 'Hand-painted, lighter through the lengths' },
      { id: 'all-over', name: 'All-over colour', book: 'colour', note: 'One shade from root to tip' },
      { id: 'face-framing', name: 'Face framing', book: 'bal-face-bd', note: 'Brighter pieces around the face' },
      { id: 'ombre', name: 'Ombré', book: 'balayage', note: 'Darker roots melting into lighter ends' },
      { id: 'gloss', name: 'Gloss', book: 'col-gloss-bd', note: 'A sheer tint and shine' }
    ];
    const st = { photo: '', shade: SHADES[0], style: STYLES[0], who: sessionStorage.getItem('sb-tryon-who') || '' };
    const f = $('#toForm'), out = $('#toResult'), quota = $('#toQuota');
    $('#toShades').innerHTML = SHADES.map((s, i) => `<label class="swatch"><input type="radio" name="shade" value="${s.id}" ${i === 0 ? 'checked' : ''}><span class="dot" style="--c:${s.hex}"></span><span>${esc(s.name)}</span></label>`).join('');
    $('#toStyles').innerHTML = STYLES.map((s, i) => `<label class="opt"><input type="radio" name="style" value="${s.id}" ${i === 0 ? 'checked' : ''}><span class="nm">${esc(s.name)}<br><small class="note">${esc(s.note)}</small></span></label>`).join('');
    if (st.who) $('#toWho').value = st.who;

    // v6: inspiration photo or words -> closest shade (logic in assets/mod-colour.js)
    const BC = window.BotanicaColour;
    function pickShade(sh, why){
      st.shade = sh; const r = $('#toShades input[value="' + sh.id + '"]'); if (r) r.checked = true;
      $('#toInspoMsg').textContent = why + ' Closest shade: ' + sh.name + '.';
    }
    if (BC && $('#toInspo')){
      $('#toInspo').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return; const er = $('#toInspo-err'); er.textContent = '';
        try {
          const url = await BC.downscale(file, 800, 0.72), c = await BC.avgColour(url);
          BC.draft.photos = [{ url, hex: c.hex }].concat(BC.draft.photos.slice(1, 3)); BC.saveDraft();
          pickShade(BC.nearestShade(c.hex, SHADES), 'Average colour of your photo ' + c.hex + '.');
        } catch (err){ er.textContent = err.message; e.target.value = ''; }
      });
      $('#toIdea').addEventListener('change', e => {
        const t = e.target.value.trim(); BC.draft.desc = t; BC.saveDraft();
        const sh = BC.shadeFromText(t, SHADES); if (sh) pickShade(sh, 'From your words.'); else if (t) $('#toInspoMsg').textContent = 'Saved for your stylist. Pick the nearest shade below.';
      });
      if (BC.draft.desc) $('#toIdea').value = BC.draft.desc;
    }
    async function clientKey(){
      const v = $('#toWho').value.trim(); if (!v) return null;
      const email = /@/.test(v) ? v.toLowerCase() : '', phone = email ? '' : v;
      const c = await api.findClient('', email, phone);
      return c ? c.id : 'guest:' + Math.abs(hash(email || phone.replace(/\D/g, ''))).toString(36);
    }
    async function showQuota(){
      const k = await clientKey();
      const q = AI.canUse('tryon_image', k);
      quota.textContent = !k ? `Each person gets ${q.clientCap || 'a few'} try-ons a month.` : q.ok ? `${q.left} of ${q.clientCap} try-ons left this month.` : q.reason;
      return { k, q };
    }
    $('#toWho').addEventListener('change', showQuota);
    showQuota();
    $('#toPhoto').addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return;
      const er = $('#toPhoto-err'); er.textContent = '';
      try { st.photo = await api.imageToDataURL(file, 600, 750, 0.86); $('#toPrev').style.backgroundImage = `url(${st.photo})`; $('#toPrev').classList.add('has'); $('#toPrev').setAttribute('aria-label', 'Your photo is added'); }
      catch (err){ er.textContent = err.message; e.target.value = ''; }
    });
    f.addEventListener('change', e => {
      if (e.target.name === 'shade') st.shade = SHADES.find(s => s.id === e.target.value);
      if (e.target.name === 'style') st.style = STYLES.find(s => s.id === e.target.value);
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const ok = window.SBForms ? window.SBForms.validate(f) : true;
      if (!ok) return;
      if (!st.photo){ $('#toPhoto-err').textContent = 'Add a photo of yourself first.'; $('#toPhoto').focus(); return; }
      sessionStorage.setItem('sb-tryon-who', $('#toWho').value.trim());
      const { k, q } = await showQuota();
      if (!q.ok){ out.hidden = false; out.innerHTML = `<div class="form-msg bad">${esc(q.reason)} You can still <a href="book.html?service=colour#book">book a colour consultation</a>.</div>`; return; }
      const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Working on it…';
      try {
        const r = await AI.run('tryon_image', { image: st.photo, shade: st.shade, style: st.style.id, inspiration: BC && BC.has() ? { text: BC.draft.desc, hex: (BC.draft.photos[0] || {}).hex || '' } : null }, { clientId: k, source: 'tryon' });
        out.hidden = false;
        out.innerHTML = `<div class="compare" style="--pos:50%"><img src="${st.photo}" alt="Your photo before"><div class="after"><img src="${r.imageUrl}" alt="Preview: ${esc(st.shade.name)} ${esc(st.style.name.toLowerCase())}"></div><span class="lbl l">Before</span><span class="lbl r">${esc(st.shade.name)}</span>
            <label class="sr" for="cmpR">Compare before and after</label><input id="cmpR" type="range" min="0" max="100" value="50"></div>
          <div class="to-cta"><h3>${esc(st.shade.name)}, <em>${esc(st.style.name.toLowerCase())}</em></h3>
            <p>${r.demo ? 'This is a quick colour preview on your photo, not a promise of the final result. Your stylist checks your hair\'s history and condition first.' : 'An AI preview on your photo. Your stylist checks your hair\'s history and condition before any colour.'}</p>
            <div class="row"><a class="btn btn-brass" href="book.html?service=${st.style.book}#book">Book this with a stylist</a><a class="btn btn-line" href="tryon.html#tryon" data-native data-again>Try another shade</a></div>
            <p class="note">${r.limits && r.limits.left != null ? r.limits.left + ' try-on' + (r.limits.left === 1 ? '' : 's') + ' left this month.' : ''} New to colour at Botanica? A patch test is needed 48 hours before.</p></div>`;
        const rng = $('#cmpR'), cmp = $('.compare');
        rng.addEventListener('input', () => cmp.style.setProperty('--pos', rng.value + '%'));
        $('[data-again]', out).addEventListener('click', ev => { ev.preventDefault(); $('#toShades').scrollIntoView({ block: 'center' }); $('#toShades input').focus(); });
        out.scrollIntoView({ block: 'start' });
        showQuota();
      } catch (err){ out.hidden = false; out.innerHTML = `<div class="form-msg bad">${esc(err.message)}</div>`; }
      btn.disabled = false; btn.textContent = 'Show me';
    });
  }

  // v15: looks, questions and colour labels from the try-on (assets/tryon-desk.js)
  async function boot(){ if (document.body.classList.contains('dash') && !window.BotanicaTryOnDesk) await new Promise(r => { const s = document.createElement('script'); s.src = 'assets/tryon-desk.js'; s.onload = s.onerror = () => r(); document.head.appendChild(s); }); crmApp(); tryon(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
