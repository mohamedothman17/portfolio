/* Salon Botanica: who to recommend (v13 demo). One place for the logic, shared by the try-on, booking, team pages and the dashboard.
   Load after api.js. window.BotanicaRecommend
     .pick({ serviceId, answers, clientId, date, chosen, avoid })  Promise ->
        { staffId, reasons[], alternativeId, source: 'match' | 'owner' | 'client-choice', slot: {date,time}|null, work: [{file,url,service}], ruleId, note }
        chosen = the stylist the client picked on the page. date = only people free that day. staffId is null when nobody fits.
        answers.family: copper | red | blonde | brunette | pink | silver | vivid | pastel (the colour she has settled on in the try-on)
     .settings()              { rules: [...] , horizonDays }
     .saveSettings(patch)     merges and returns the settings. patch.rules replaces the whole list.
     .setForClient(clientId, staffId, note)   the owner's choice for one client. staffId '' or null clears it.  .forClient(clientId) reads it.
     .setClientChoice(clientId, staffId)      the client's own standing choice. Clears the same way.
     .log(n)  .clearLog()     what decided each recommendation, newest first (owner's view)
   Rule: { id, type, staffId, serviceId?, category?, amount?, from?, to?, on?, note? }   from/to are YYYY-MM-DD, both optional
     type 'always'    always recommend staffId              'service'   recommend staffId for serviceId
          'category'  recommend staffId for a category      'never'     never recommend staffId
          'boost' / 'lower'   move staffId up or down in the automatic match by amount (1 a little, 2 clearly, 4 a lot; default 2)
     No active rule = automatic.
   Order: client's own choice > owner's choice for that client > owner rules (service, then category, then always) > automatic match.
   Anyone inactive, unable to do the service, or with no free chair is skipped and the next in line is used.
   Reasons are written for the client and only state facts: services, credited work in the salon's own posts, free chairs.
   When an owner rule decided it, the first line says "The salon suggests ..." and nothing claims it came from her answers.
   Specialities in api.js are unconfirmed: they carry a small weight, are marked in the log, and never reach the client.
   Client reviews: only the fact that a stylist is named, never a quote (the collected texts are paraphrases).
   Data: localStorage "botanica.recommend.v1". Event: window "botanica:recommend" when settings or a choice change.
   LIVE: supabase/recommend.sql. The rules and log are staff-only; run pick() in an edge function so clients never receive the rules. */
(function(){
  'use strict';
  if (window.BotanicaRecommend) return;
  const KEY = 'botanica.recommend.v1', DIR = 'assets/media/demo-content/';
  const TYPES = ['always', 'service', 'category', 'never', 'boost', 'lower'];
  const DEF = { v: 1, settings: { horizonDays: 28, rules: [{ id: 'r_lou', type: 'never', staffId: 'lou', on: true, note: 'May have left: the latest credit seen is from 2025. Confirm with the salon.' }] }, owner: {}, choice: {}, log: [] };
  const clone = o => JSON.parse(JSON.stringify(o));
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.v === 1) return Object.assign(clone(DEF), v); } catch (e) {} return clone(DEF); };
  const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { s.log = s.log.slice(0, 40); try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (x) { return false; } } };
  const tell = () => { try { dispatchEvent(new CustomEvent('botanica:recommend')); } catch (e) {} };
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9);

  function settings(){ return clone(load().settings); }
  function saveSettings(patch){
    const s = load(); Object.assign(s.settings, clone(patch || {}));
    s.settings.rules = (s.settings.rules || []).map(r => {
      if (!TYPES.includes(r.type)) throw new Error('Unknown rule type: ' + r.type);
      if (!r.staffId) throw new Error('Choose a stylist for this rule.');
      if (r.type === 'service' && !r.serviceId) throw new Error('Choose a service for this rule.');
      if (r.type === 'category' && !r.category) throw new Error('Choose a category for this rule.');
      if (r.from && r.to && r.to < r.from) throw new Error('The end date is before the start date.');
      return Object.assign({ on: true }, r, { id: r.id || uid('r') });
    });
    store(s); tell(); return clone(s.settings);
  }
  function put(map, clientId, val){ if (!clientId) throw new Error('Choose a client first.'); const s = load(); if (val) s[map][clientId] = val; else delete s[map][clientId]; store(s); tell(); return val || null; }
  const setForClient = (clientId, staffId, note) => put('owner', clientId, staffId ? { staffId, note: String(note || '').slice(0, 200), at: new Date().toISOString() } : null);
  const setClientChoice = (clientId, staffId) => put('choice', clientId, staffId ? { staffId, at: new Date().toISOString() } : null);
  const forClient = id => load().owner[id] || null;

  /* ---------- real signals ---------- */
  // Work the salon credited to a stylist on its own Instagram (manifest.json). "Emma King" is Emma on the booking list.
  const ALIAS = { 'emma king': 'emma', 'lou green': 'lou' };
  let WORK = null;
  async function work(api, staff){
    if (!WORK) WORK = fetch(DIR + 'manifest.json').then(r => r.ok ? r.json() : []).then(m => Array.isArray(m) ? m : m.items || []).catch(() => { WORK = null; return []; });
    const list = await WORK, s = await api.settings().catch(() => ({})), own = (s && s.demoMedia) || {}, out = {};
    if (s && s.demoContent === false) return out;
    list.forEach(x => {
      if (x.type !== 'result' || !x.stylist || !x.service || (own[x.file] || {}).removed) return;
      const parts = x.stylist.split(/,| and /).map(t => t.trim()), roles = parts.some(t => /\(colour\)/i.test(t));
      parts.filter(t => !roles || /\(colour\)/i.test(t)).forEach(t => {
        const n = t.replace(/\(.*\)/, '').trim().toLowerCase(), id = ALIAS[n] || (staff.find(p => p.name.toLowerCase() === n) || {}).id; if (!id) return;
        (out[id] = out[id] || []).push({ file: DIR + x.file, url: x.source_url || '', service: x.service, face: !!x.contains_client_face });
      });
    });
    return out;
  }
  // Google reviews tied to a named stylist in DEMO-CONTENT-SOURCES.md. Topics only: the wording there is a paraphrase.
  const NAMED = { tegan: ['cutting', 'styling', 'balayage'], katie: ['cutting'] };
  const CATWORD = { balayage: /balayage|highlight|babylight|light pieces|face frame|blonde/i, colour: /gloss|colour|copper|ton(e|ing)|brown/i, cutting: /cut|bob|fringe/i, styling: /blow|wave|bouncy/i };
  const DOES = { balayage: 'highlights and balayage', colour: 'colour and glossing', cutting: 'cuts and restyles', styling: 'blowdries and upstyles', treatments: 'hair treatments' };

  async function diary(api, svc, date, horizon){
    const U = api.util, out = {}, days = date ? 1 : horizon; let d = date || U.today();
    for (let k = 0; k < days; k++, d = U.addDays(d, 1)){ const sl = await api.availability(svc.id, 'any', d); sl.forEach(x => x.staff.forEach(id => { if (!out[id]) out[id] = { date: d, time: x.time, away: k }; })); }
    return out;
  }
  // answers.family (from the try-on): which credited work counts as "this kind of colour"
  const FAMILY = { copper: ['copper', 'ginger'], red: ['copper', 'red', 'cherry'], blonde: ['blonde', 'icy', 'babylights', 'honey', 'creamy'], brunette: ['chocolate', 'bronze', 'brown', 'gloss', 'toned down'], pink: ['pink', 'rose'], silver: ['icy', 'babylights'], vivid: ['colour correction', 'bespoke colour'], pastel: ['colour correction', 'babylights'] };
  const words = a => [].concat((a && a.family && FAMILY[a.family]) || (a && a.keywords) || []).filter(Boolean).map(w => new RegExp(String(w).replace(/[^\w ]/g, ''), 'i'));

  async function pick(o){
    o = o || {}; const api = window.SBAPI; if (!api) throw new Error('recommend.js needs api.js');
    const S = load(), U = api.util, [staff, services, bookings] = await Promise.all([api.list('staff'), api.list('services'), api.list('bookings').catch(() => [])]);
    let svc = services.find(s => s.id === o.serviceId) || services.find(s => s.cat === o.serviceId && s.bookable !== false);
    if (!svc) return { staffId: null, reasons: [], alternativeId: null, source: 'match', slot: null, work: [] };
    const today = o.date || U.today(), live = r => r.on !== false && (!r.from || today >= r.from) && (!r.to || today <= r.to), rules = (S.settings.rules || []).filter(live);
    const never = new Set(rules.filter(r => r.type === 'never').map(r => r.staffId)), avoid = new Set([].concat(o.avoid || []));
    const [made, free] = await Promise.all([work(api, staff), diary(api, svc, o.date, S.settings.horizonDays || 28)]);
    const able = s => s && s.active !== false && (s.cats || []).includes(svc.cat) && !!free[s.id];
    const kw = words(o.answers), rows = staff.filter(s => able(s) && !never.has(s.id)).map(s => {
      const mine = (made[s.id] || []).filter(w => (CATWORD[svc.cat] || /./).test(w.service)), hit = mine.filter(w => kw.some(k => k.test(w.service)));
      const seen = {}; bookings.forEach(b => { if (!b.sample && b.staffId === s.id && b.clientId && !/cancel|no-show/.test(b.status || '')) seen[b.clientId] = (seen[b.clientId] || 0) + 1; });
      const back = Object.values(seen).filter(n => n > 1).length, spec = (s.specialities || []).some(x => (CATWORD[svc.cat] || /^$/).test(x)), named = (NAMED[s.id] || []).includes(svc.cat);
      const why = { credited: Math.min(2, mine.length * .8), matchesLook: hit.length ? 2 : 0, namedInReview: named ? 1 : 0, rebooked: Math.min(1.5, back * .5), soon: Math.max(0, 1.5 - free[s.id].away / 7), speciality: spec ? .5 : 0 };
      const tilt = rules.filter(r => (r.type === 'boost' || r.type === 'lower') && r.staffId === s.id && (!r.serviceId || r.serviceId === svc.id) && (!r.category || r.category === svc.cat)).reduce((t, r) => t + (r.type === 'boost' ? 1 : -1) * Math.abs(+r.amount || 2), 0);
      const auto = Object.values(why).reduce((a, b) => a + b, 0);
      return { s, slot: free[s.id], work: hit.concat(mine.filter(w => !hit.includes(w))), hit: hit.length, back, named, why, tilt, auto, total: auto + tilt };
    });
    const ord = (k) => rows.slice().sort((a, b) => b[k] - a[k] || (a.s.order || 0) - (b.s.order || 0)), auto = ord('auto'), all = ord('total');
    const row = id => rows.find(r => r.s.id === id) || null;
    // One line per level of the order; the first that is really available wins.
    const line = []; const add = (id, source, rule, note, force) => id && line.push({ id, source, rule, note, force });
    add(o.chosen, 'client-choice', '', '', true); if (o.clientId && S.choice[o.clientId]) add(S.choice[o.clientId].staffId, 'client-choice', '', '', true);
    const own = o.clientId && S.owner[o.clientId]; if (own) add(own.staffId, 'owner', 'client', own.note, true);
    rules.filter(r => r.type === 'service' && r.serviceId === svc.id).forEach(r => add(r.staffId, 'owner', r.id, r.note));
    rules.filter(r => r.type === 'category' && r.category === svc.cat).forEach(r => add(r.staffId, 'owner', r.id, r.note));
    rules.filter(r => r.type === 'always').forEach(r => add(r.staffId, 'owner', r.id, r.note));
    let best = null, how = null; const skipped = [];
    for (const l of line){
      if (avoid.has(l.id)) continue; let r = row(l.id);
      if (!r && l.force && never.has(l.id) && able(staff.find(s => s.id === l.id))) r = { s: staff.find(s => s.id === l.id), slot: free[l.id], work: (made[l.id] || []).filter(w => (CATWORD[svc.cat] || /./).test(w.service)), hit: 0, back: 0, why: {}, tilt: 0, total: 0 }; // a personal choice beats "never recommend"
      if (r){ best = r; how = l; break; } skipped.push(l.id);
    }
    if (!best){ best = all.find(r => !avoid.has(r.s.id)) || null; if (best) how = { source: auto[0] && best.s.id !== auto.find(r => !avoid.has(r.s.id)).s.id ? 'owner' : 'match', rule: best.tilt ? 'boost' : '' }; }
    const alt = best ? all.find(r => r.s.id !== best.s.id && !avoid.has(r.s.id)) || null : null;
    const res = { staffId: best ? best.s.id : null, reasons: best ? reasons(best, how, svc, U, ['vivid', 'pastel'].includes((o.answers || {}).family)) : [], alternativeId: alt ? alt.s.id : null, source: how ? how.source : 'match', slot: best ? { date: best.slot.date, time: best.slot.time } : null, work: best ? best.work.slice(0, 3) : [], ruleId: (how && how.rule) || '', note: (how && how.note) || '' };
    const L = load(); L.log.unshift({ at: new Date().toISOString(), serviceId: svc.id, clientId: o.clientId || '', date: o.date || '', staffId: res.staffId, alternativeId: res.alternativeId, source: res.source, ruleId: res.ruleId, note: res.note, skipped,
      scores: all.slice(0, 5).map(r => ({ staffId: r.s.id, total: Math.round(r.total * 10) / 10, tilt: r.tilt, why: r.why })), unconfirmed: all.some(r => r.why.speciality) ? ['specialities'] : [] }); L.log = L.log.slice(0, 200); store(L);
    return res;
  }
  function reasons(r, how, svc, U, off){
    const n = r.s.name, out = [];
    out.push(how.source === 'client-choice' ? `You picked ${n}.` : how.source === 'owner' ? `The salon suggests ${n} for this.` : off ? `${n} does colour here, so ${n} would be the one to ask about this.` : `${n} does ${DOES[svc.cat] || svc.name.toLowerCase()}, which is what this look needs.`);
    if (r.work.length){ const w = r.work[0].service.replace(/\s*\(.*?\)/g, ''); out.push(`${n}’s work on our Instagram includes ${/^(French|Botanica|American)/.test(w) ? w : w[0].toLowerCase() + w.slice(1)}.`); }
    if (r.named) out.push(`${n} is named in our Google reviews.`);
    if (r.back > 1) out.push(`${r.back} clients have booked ${n} again.`);
    out.push(`Next free chair with ${n}: ${U.fmtDate(r.slot.date, { weekday: 'long', month: 'long' })} at ${r.slot.time}.`);
    return out;
  }
  window.BotanicaRecommend = { pick, settings, saveSettings, setForClient, forClient, setClientChoice, log: n => load().log.slice(0, n || 200), clearLog: () => { const s = load(); s.log = []; store(s); }, TYPES };
})();
