/* Salon Botanica: members, sign-up popup, owner offers, surprise perks and abandoned-checkout recovery (v8 demo).
   Loaded on public pages by a dynamic import in assets/site.js, and directly by members.html.
   Public API: window.BotanicaMember = {
     validateCode(code, {clientId, serviceId, email, phone}) -> Promise<{ok, reason?, code, offerId, label, discount, priceAfter, ...}>
     redeemCode(code, {clientId, bookingId, serviceId}) -> Promise<redemption|null>
     stats() -> plain object for the owner dashboard (members, sign-ups, offers, checkouts, perks)
     current(), signOut(), checkEmail(email), checkPhone(cc, number), completeVisit(memberId, {visitKey, date}), simulateOdds(n, seed) ... }
   Data: localStorage "botanica.member.*" (cfg, members, session, offers, codes, redemptions, perklog, events, checkouts, coActive, visitor).
   DEMO mode: no email, SMS or Google call is made. The one-time code is shown on screen. LIVE notes: README v8 + supabase/members.sql.
   Hooks (additive, read-only towards other modules):
     book.html     MutationObserver on the page: "#detForm" present = details step reached; ".bk-done" = finished.
                   SBAPI.createBooking is wrapped (call passes through unchanged) to record the finished booking and price.
     pay.html      "#ppPay" present = payment step reached. BotanicaPay.checkout / markPaid wrapped: status "paid" = finished.
     vouchers.html first input inside "#vcForm" = details step reached; "#vcDone" present or a paid checkout = finished.
   A started checkout that is still open when the visitor loads a different page is marked abandoned. */
(function(){
  'use strict';
  if (window.BotanicaMember) return;

  /* ================= helpers ================= */
  const KP = 'botanica.member.';
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KP + k)); return v == null ? d : v; } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(KP + k, JSON.stringify(v)); return true; } catch (e) { console.warn('member storage full', e); return false; } };
  const sget = k => { try { return sessionStorage.getItem(KP + k); } catch (e) { return null; } };
  const sput = (k, v) => { try { sessionStorage.setItem(KP + k, v); } catch (e) {} };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const parseISO = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
  const nowISO = () => new Date().toISOString();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => (p || 'id') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
  const eur = v => '€' + (Math.round(v * 100) / 100).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const r2 = v => Math.round(v * 100) / 100;
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const initials = n => String(n || '?').trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
  const fmtD = (s, o) => parseISO(s).toLocaleDateString('en-IE', Object.assign({ weekday: 'short', day: 'numeric', month: 'short' }, o || {}));
  const fmtDY = s => parseISO(s).toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = () => window.matchMedia ? matchMedia('(max-width: 767px), (pointer: coarse)').matches : innerWidth < 768;
  const ASSETS = (() => { try { return new URL('assets/', location.href).href; } catch (e) { return 'assets/'; } })();
  const code4 = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
  const normCode = c => String(c || '').trim().toUpperCase().replace(/\s+/g, '');
  const otp6 = () => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1000000).padStart(6, '0'); } catch (e) { return String(Math.floor(Math.random() * 1e6)).padStart(6, '0'); } };
  const waitFor = async (fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 4000)){ try { const v = fn(); if (v) return v; } catch (e) {} await sleep(60); } return null; };
  function loadScript(file){
    return new Promise(res => { if ($(`script[src$="${file}"]`)){ res(true); return; } const s = document.createElement('script'); s.src = ASSETS + file; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
  }
  async function apiReady(){
    if (window.SBAPI) return window.SBAPI;
    let a = await waitFor(() => window.SBAPI, 1500);
    if (!a){ await loadScript('api.js'); a = await waitFor(() => window.SBAPI, 3000); }
    return a;
  }
  async function crmReady(){
    const A = await apiReady(); if (!A) return null;
    if (!window.BotanicaCRM){ if (!$('script[src$="mod-crm.js"]')) await loadScript('mod-crm.js'); await waitFor(() => window.BotanicaCRM, 3000); }
    if (!window.BotanicaCRM) return null;
    try { await window.BotanicaCRM.ready(); } catch (e) { return null; }
    return window.BotanicaCRM;
  }
  const emit = (name, detail) => { try { dispatchEvent(new CustomEvent('botanica:' + name, { detail: detail || {} })); } catch (e) {} };
  const toast = m => { let t = $('#toast'); if (!t){ t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); } t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); };

  /* ================= config ================= */
  const CONSENT_TEXT = 'Send me news and offers from Salon Botanica by email. I can stop at any time.';
  function defCfg(){
    return {
      version: 1, mode: 'demo',
      signup: { on: true, delaySec: 35, scrollPct: 50, secondPage: true, minDelaySec: 6, snoozeDays: 14,
        title: 'We’ll remember your colour.',
        text: 'Make an account and your colour notes, your stylist and your last visit are all kept in one place. Next time you can just press “same again”.',
        welcomeOn: false, welcome: '€5 off your next visit', birthday: 'A gloss upgrade in your birthday month' },
      offerSnoozeDays: 7,
      recover: { on: true, delaySec: 4, offerId: '', title: 'Pick up where you *left off.*', text: 'You were nearly booked in. Nothing is held yet, but your choices are saved on this link.' },
      perks: { on: true, budget: 60, cooldownDays: 42, seed: 'botanica',
        list: [
          { id: 'fringe', name: 'Free fringe trim', odds: 10, cost: 5.5, active: true },
          { id: 'gloss', name: 'Deluxe gloss upgrade', odds: 5, cost: 25, active: true },
          { id: 'credit5', name: '€5 credit on your next visit', odds: 10, cost: 5, active: true },
          { id: 'saturday', name: 'Priority Saturday slot', odds: 10, cost: 0, active: true }
        ] },
      streak: { weeks: 6, graceDays: 7 },
      reviews: { on: true, delayHours: 2, googleLink: '', handle: '', lowStars: 3, maxAgeDays: 30 },
      live: { googleClientId: '', mxEndpoint: '', otpEndpoint: '' }
    };
  }
  function cfg(){
    const d = defCfg(), c = get('cfg', null);
    if (!c) return d;
    ['signup', 'recover', 'perks', 'streak', 'reviews', 'live'].forEach(k => { d[k] = Object.assign(d[k], c[k] || {}); });
    d.mode = c.mode || d.mode; d.offerSnoozeDays = c.offerSnoozeDays != null ? c.offerSnoozeDays : d.offerSnoozeDays;
    return d;
  }
  const saveCfg = c => put('cfg', c);
  const titleHTML = t => esc(t).replace(/\*([^*]+)\*/g, '<em>$1</em>');

  /* sample offers (paused: the owner switches them on) */
  function offers(){
    let o = get('offers', null);
    if (!o){
      const t = today();
      o = [
        { id: 'of_colour10', title: '10% off your first colour', text: 'New to Botanica? Take 10% off your first colour or gloss service.', kind: 'percent', value: 10, freebie: '', cats: ['colour'], target: 'new', start: t, end: addDays(t, 41), codeMode: 'single', code: '', cap: 40, status: 'paused', mobileDelay: 20, created: t, sample: true },
        { id: 'of_glossbal', title: 'Free gloss with balayage', text: 'Book any balayage and we add a gloss (worth €25 on the menu) on the day.', kind: 'freebie', value: 25, freebie: 'Gloss add-on', cats: ['balayage'], target: 'everyone', start: t, end: addDays(t, 30), codeMode: 'shared', code: 'GLOSS-BAL', cap: 25, status: 'paused', mobileDelay: 20, created: t, sample: true }
      ];
      put('offers', o);
    }
    return o;
  }
  const saveOffers = o => put('offers', o);
  const offerBy = id => offers().find(o => o.id === id);
  const CAT_NAMES = { colour: 'colour', balayage: 'highlights & balayage', cutting: 'cutting', styling: 'styling', treatments: 'treatment' };
  function offerLabel(o){
    if (o.kind === 'percent') return o.value + '% off';
    if (o.kind === 'amount') return eur(+o.value) + ' off';
    return (o.freebie || 'A free extra') + ' included';
  }
  function offerTerms(o){
    const bits = [];
    if (o.cats && o.cats.length) bits.push('For ' + o.cats.map(c => CAT_NAMES[c] || c).join(' or ') + ' services');
    bits.push({ new: 'first visits only', signed: 'Botanica members', lapsed: 'clients we have not seen for 8+ weeks', everyone: 'everyone' }[o.target] || '');
    if (o.end) bits.push('book by ' + fmtD(o.end, { weekday: undefined }));
    bits.push(o.codeMode === 'single' ? 'one code per client, used once' : 'one use per client');
    return bits.filter(Boolean).join(' · ');
  }

  /* ================= events + stats ================= */
  function event(t, data){ const ev = get('events', []); ev.push(Object.assign({ t, ts: nowISO() }, data || {})); put('events', ev.slice(-3000)); }
  function stats(){
    const ev = get('events', []), ms = members(), os = offers(), reds = get('redemptions', []), co = get('checkouts', []), log = get('perklog', []);
    const cnt = (t, f) => ev.filter(e => e.t === t && (!f || f(e))).length;
    const month = today().slice(0, 7);
    const won = log.filter(l => l.status === 'won' && l.ts.slice(0, 7) === month);
    const sShown = cnt('signup_shown'), sDone = cnt('signup', e => e.source === 'popup');
    const abandoned = co.filter(c => c.status === 'abandoned' || c.recovered), recovered = co.filter(c => c.recovered);
    return {
      members: ms.length, consent: ms.filter(m => m.consent && m.consent.marketing).length,
      byMethod: { google: ms.filter(m => m.method === 'google').length, email: ms.filter(m => m.method === 'email').length, phone: ms.filter(m => m.method === 'phone').length },
      signupPopup: { shown: sShown, signups: sDone, rate: sShown ? Math.round(sDone / sShown * 100) : 0 },
      offers: os.map(o => { const r = reds.filter(x => x.offerId === o.id); return { id: o.id, title: o.title, status: o.status, shown: cnt('offer_shown', e => e.offerId === o.id), signups: cnt('signup', e => e.offerId === o.id), redemptions: r.length, revenue: r2(r.reduce((s, x) => s + (x.revenue || 0), 0)), discount: r2(r.reduce((s, x) => s + (x.discount || 0), 0)) }; }),
      checkout: { started: co.length, abandoned: abandoned.length, recovered: recovered.length, revenueRecovered: r2(recovered.reduce((s, c) => s + (c.recoveredRevenue || 0), 0)), recoverShown: cnt('recover_shown') },
      perks: { month, won: won.length, spent: r2(won.reduce((s, l) => s + (l.cost || 0), 0)), budget: +cfg().perks.budget, cards: log.filter(l => l.ts.slice(0, 7) === month).length },
      reviews: reviewStats(),
      updated: nowISO()
    };
  }

  /* ================= validation ================= */
  const FRIENDLY = 'Please use a personal email like Gmail, Outlook or Yahoo, or your mobile number.';
  const FALLBACK_DISPOSABLE = ['mailinator.com', 'yopmail.com', 'guerrillamail.com', 'sharklasers.com', '10minutemail.com', 'temp-mail.org', 'tempmail.com', 'trashmail.com', 'getnada.com', 'maildrop.cc', 'dispostable.com', 'throwawaymail.com', 'mohmal.com', 'emailondeck.com', 'mailnesia.com'];
  const DISPOSABLE_WORDS = /(temp-?mail|tmp-?mail|tempinbox|10-?minute|minutemail|minuteinbox|throwaway|trash-?mail|guerril+a|mailinator|yopmail|disposable|fake-?mail|fakeinbox|spamgourmet|burnermail|discardmail|getnada|sharklasers|maildrop|mailnesia|mohmal|spambox|jetable|wegwerf)/;
  const TYPO = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.con': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.co': 'outlook.com', 'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'icloud.co': 'icloud.com', 'iclod.com': 'icloud.com' };
  let DISPOSABLE = null;
  async function disposableSet(){
    if (DISPOSABLE) return DISPOSABLE;
    try { const r = await fetch(ASSETS + 'disposable-domains.json', { cache: 'force-cache' }); const j = await r.json(); DISPOSABLE = new Set((j.domains || []).concat(FALLBACK_DISPOSABLE)); }
    catch (e) { DISPOSABLE = new Set(FALLBACK_DISPOSABLE); }
    return DISPOSABLE;
  }
  async function checkEmail(raw){
    const e = String(raw || '').trim().toLowerCase();
    if (!e) return { ok: false, code: 'empty', reason: 'Enter your email address, or switch to your mobile number.' };
    const m = /^([a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64})@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(e);
    if (!m || m[1].startsWith('.') || m[1].endsWith('.') || e.includes('..')) return { ok: false, code: 'format', reason: 'That email address does not look complete. Check it, for example name@gmail.com.' };
    const dom = m[2], labels = dom.split('.');
    if (labels.some(l => !l || l.startsWith('-') || l.endsWith('-')) || !/^[a-z]{2,24}$/.test(labels[labels.length - 1])) return { ok: false, code: 'format', reason: 'That email address does not look complete. Check the part after the @.' };
    if (TYPO[dom]) return { ok: false, code: 'typo', reason: 'Did you mean ' + m[1] + '@' + TYPO[dom] + '?', suggest: m[1] + '@' + TYPO[dom] };
    const set = await disposableSet();
    for (let i = 0; i < labels.length - 1; i++) if (set.has(labels.slice(i).join('.'))) return { ok: false, code: 'disposable', reason: FRIENDLY };
    if (DISPOSABLE_WORDS.test(dom)) return { ok: false, code: 'disposable', reason: FRIENDLY };
    const c = cfg();
    if (c.mode === 'live' && c.live.mxEndpoint){
      // LIVE: the check-email edge function (supabase/members.sql) looks up MX records. Demo skips this.
      try { const r = await fetch(c.live.mxEndpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain: dom }) }); const j = await r.json(); if (j && j.mx === false) return { ok: false, code: 'no-mx', reason: 'We could not find a mail server for ' + dom + '. ' + FRIENDLY }; } catch (err) {}
    }
    return { ok: true, email: e, domain: dom };
  }
  const COUNTRIES = [['+353', 'Ireland', 'IE'], ['+44', 'United Kingdom', 'UK'], ['+1', 'US / Canada', 'US'], ['+33', 'France', 'FR'], ['+34', 'Spain', 'ES'], ['+351', 'Portugal', 'PT'], ['+39', 'Italy', 'IT'], ['+49', 'Germany', 'DE'], ['+48', 'Poland', 'PL'], ['+370', 'Lithuania', 'LT'], ['+40', 'Romania', 'RO'], ['+55', 'Brazil', 'BR'], ['+91', 'India', 'IN'], ['+61', 'Australia', 'AU']];
  const PHONE_RULES = { '+353': /^8[35679]\d{7}$/, '+44': /^7\d{9}$/, '+1': /^[2-9]\d{9}$/ };
  function checkPhone(cc, raw){
    let s = String(raw || '').replace(/[\s().\-/]/g, '');
    if (!s) return { ok: false, code: 'empty', reason: 'Enter your mobile number.' };
    if (s.startsWith('00')) s = '+' + s.slice(2);
    let code = cc || '+353', nat;
    if (s.startsWith('+')){ const hit = COUNTRIES.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => s.startsWith(c)); if (hit){ code = hit; nat = s.slice(hit.length); } else { code = ''; nat = s.slice(1); } }
    else nat = s.replace(/^0/, '');
    if (!/^\d+$/.test(nat)) return { ok: false, code: 'format', reason: 'Use digits only, for example 087 123 4567.' };
    if (code && PHONE_RULES[code] && !PHONE_RULES[code].test(nat)) return { ok: false, code: 'format', reason: code === '+353' ? 'That does not look like an Irish mobile. Irish mobiles start 083, 085, 086, 087 or 089 and have 10 digits.' : 'That does not look like a mobile number for ' + (COUNTRIES.find(c => c[0] === code) || [0, 'that country'])[1] + '. Check the number and the country code.' };
    const full = (code ? code.slice(1) : '') + nat;
    if (full.length < 8 || full.length > 15) return { ok: false, code: 'length', reason: 'That number is too short or too long. Check it and the country code.' };
    return { ok: true, e164: '+' + full, digits: full, cc: code };
  }
  const phoneDigits = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '353' + d.slice(1); return d; };
  const phoneLocal = e164 => e164 && e164.startsWith('+353') ? '0' + e164.slice(4).replace(/^(\d{2})(\d{3})(\d+)$/, '$1 $2 $3') : (e164 || '');

  /* ================= members + session ================= */
  const members = () => get('members', []);
  const saveMembers = m => put('members', m);
  const memberBy = id => members().find(m => m.id === id);
  function current(){ const s = get('session', null); return s && s.memberId ? memberBy(s.memberId) || null : null; }
  function signOut(){ localStorage.removeItem(KP + 'session'); }
  function findMember(o){ const ms = members(), e = (o.email || '').toLowerCase(), p = o.phone ? phoneDigits(o.phone) : ''; return ms.find(m => (e && m.email && m.email.toLowerCase() === e) || (p && m.phone && phoneDigits(m.phone) === p)) || null; }
  async function linkClient(m){
    const A = await apiReady(); if (!A) return m;
    const cls = await A.list('clients');
    const e = (m.email || '').toLowerCase(), p = m.phone ? phoneDigits(m.phone) : '';
    let c = cls.find(x => (e && x.email && x.email.toLowerCase() === e) || (p && x.phone && phoneDigits(x.phone) === p));
    if (!c){
      const name = m.name || (m.email ? first(m.email.split('@')[0].replace(/[._-]+/g, ' ')).replace(/^./, x => x.toUpperCase()) : 'Botanica member');
      c = await A.insert('clients', { name, phone: m.phone ? phoneLocal(m.phone) : '', email: m.email || '', notes: 'Joined online (members)', marketing: !!(m.consent && m.consent.marketing), created: today(), source: 'member' });
    } else if (m.consent && m.consent.marketing && !c.marketing){ try { await A.update('clients', c.id, { marketing: true }); } catch (err) {} }
    m.clientId = c.id; if (!m.name) m.name = c.name;
    return m;
  }
  async function upsertMember(o){
    const ms = members();
    let m = ms.find(x => (o.email && x.email && x.email.toLowerCase() === o.email.toLowerCase()) || (o.phone && x.phone && phoneDigits(x.phone) === phoneDigits(o.phone)));
    const isNew = !m, c = cfg();
    if (!m){
      m = { id: uid('mb'), created: nowISO(), method: o.method, methods: [o.method], name: o.name || '', email: o.email || '', phone: o.phone || '', avatar: o.avatar || '', birthday: o.birthday || '',
        consent: { marketing: !!o.marketing, at: nowISO(), text: CONSENT_TEXT, source: o.source || 'account' },
        prefs: { channel: o.phone ? 'whatsapp' : 'email', reminders: true, mEmail: !!o.marketing && !!o.email, mSms: false, mWhatsapp: !!o.marketing && !!o.phone },
        welcome: { text: c.signup.welcome, status: 'ready' }, source: o.source || 'account', offerId: o.offerId || '', sample: !!o.sample, clientId: '' };
      ms.push(m);
    } else {
      if (!m.methods) m.methods = [m.method];
      if (!m.methods.includes(o.method)) m.methods.push(o.method);
      if (o.name && !m.name) m.name = o.name;
      if (o.birthday) m.birthday = o.birthday;
      if (o.avatar) m.avatar = o.avatar;
      if (o.marketing && !m.consent.marketing){ m.consent = { marketing: true, at: nowISO(), text: CONSENT_TEXT, source: o.source || 'account' }; m.prefs.mEmail = !!m.email; m.prefs.mWhatsapp = !!m.phone; }
    }
    m.lastSeen = nowISO();
    saveMembers(ms);
    try { await linkClient(m); } catch (err) { console.warn('member: client link failed', err); }
    const all = members(); const i = all.findIndex(x => x.id === m.id); all[i] = m; saveMembers(all);
    if (!o.noSession) put('session', { memberId: m.id, at: nowISO() }); // v9: noSession = save the contact without signing in (no code was checked)
    event(isNew ? 'signup' : 'signin', { method: o.method, source: o.source || 'account', offerId: o.offerId || '', memberId: m.id });
    if (isNew) emit('signup', { method: o.method, source: o.source || 'account' });
    return { member: m, isNew };
  }
  function updateMember(id, patch){ const ms = members(); const m = ms.find(x => x.id === id); if (!m) return null; Object.assign(m, patch); saveMembers(ms); return m; }

  /* ================= one-time codes (demo: shown on screen) ================= */
  function startOtp(target, channel){
    const c = cfg(), code = otp6();
    sput('otp', JSON.stringify({ target, channel, code, exp: Date.now() + 10 * 60000, tries: 0 }));
    if (c.mode === 'live' && c.live.otpEndpoint){
      // LIVE: Supabase Auth signInWithOtp({ email }) or ({ phone }) sends the code; the browser never sees it.
      fetch(c.live.otpEndpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ target, channel }) }).catch(() => {});
      return { demo: false };
    }
    return { demo: true, code };
  }
  function verifyOtp(input){
    let o; try { o = JSON.parse(sget('otp')); } catch (e) { o = null; }
    if (!o) return { ok: false, reason: 'Ask for a new code first.' };
    if (Date.now() > o.exp) return { ok: false, reason: 'That code has expired. Ask for a new one.' };
    if (o.tries >= 5) return { ok: false, reason: 'Too many tries. Ask for a new code.' };
    o.tries++; sput('otp', JSON.stringify(o));
    if (String(input || '').replace(/\D/g, '') !== o.code) return { ok: false, reason: 'That code does not match. Check the 6 digits and try again.' };
    sput('otp', '');
    return { ok: true, target: o.target, channel: o.channel };
  }

  /* ================= Google sign-in ================= */
  const G_ICON = '<svg class="gsi-ic" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/><path fill="none" d="M0 0h48v48H0z"/></svg>';
  const DEMO_GOOGLE = [
    { name: 'Niamh Gallagher', email: 'niamh.gallagher.demo@gmail.com', note: 'New to Botanica (sample profile)' },
    { name: 'Cara Doherty', email: 'cara.doherty.demo@gmail.com', note: 'New to Botanica (sample profile)' }
  ];
  function googleSignIn(){
    const c = cfg();
    if (c.mode === 'live' && c.live.googleClientId && window.google && google.accounts && google.accounts.id){
      // LIVE (Google Identity Services): the ID token goes to the server (Supabase signInWithIdToken), never trusted in the browser alone.
      return new Promise(res => {
        google.accounts.id.initialize({ client_id: c.live.googleClientId, callback: r => { try { const p = JSON.parse(atob(r.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); res({ name: p.name, email: p.email, avatar: p.picture || '', idToken: r.credential }); } catch (e) { res(null); } } });
        google.accounts.id.prompt();
      });
    }
    return demoChooser();
  }
  function demoChooser(){
    return new Promise(res => {
      const wrap = document.createElement('div');
      wrap.className = 'mb-gchoose';
      wrap.innerHTML = `<div class="mb-gc-card" role="dialog" aria-modal="true" aria-labelledby="mbGcT">
        <p class="mb-gc-demo">Demo: simulated Google sign-in. Nothing is sent to Google.</p>
        <h3 id="mbGcT">${G_ICON}<span>Choose an account</span></h3>
        <p class="mb-gc-sub">to continue to Salon Botanica</p>
        <ul>${DEMO_GOOGLE.map((a, i) => `<li><button type="button" data-i="${i}"><span class="mb-av" aria-hidden="true">${esc(initials(a.name))}</span><span><b>${esc(a.name)}</b><small>${esc(a.email)}</small><small class="mb-gc-note">${esc(a.note)}</small></span></button></li>`).join('')}</ul>
        <p class="mb-gc-fine">Google will share the name, email address and profile picture with Salon Botanica. Live version: Google Identity Services with the salon's own client ID.</p>
        <button type="button" class="mb-link" data-x>Cancel</button></div>`;
      document.body.appendChild(wrap);
      const done = v => { wrap.remove(); document.removeEventListener('keydown', key); res(v); };
      const key = e => { if (e.key === 'Escape'){ e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', key);
      wrap.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) done(Object.assign({ demo: true }, DEMO_GOOGLE[+b.dataset.i])); else if (e.target.closest('[data-x]') || e.target === wrap) done(null); });
      setTimeout(() => { const b = $('[data-i]', wrap); if (b) b.focus(); }, 30);
    });
  }

  /* ================= sign-up form (popup and account page) ================= */
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let FORM_N = 0;
  function gdprText(){ return 'We use your email or mobile to sign you in and to show your visits. Marketing only if you tick the box. Change it or delete your account any time in Your account. Demo: saved in this browser only, nothing is sent.'; }
  function birthdayFields(p){
    return `<details class="mb-more"><summary>Add your birthday for a birthday treat <span>(optional)</span></summary>
      <div class="mb-bday"><div class="field"><label for="${p}bd">Day</label><select id="${p}bd" name="bd"><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>
      <div class="field"><label for="${p}bm">Month</label><select id="${p}bm" name="bm"><option value="">Month</option>${MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></div></div>
      <p class="note">Day and month only. We use it for one birthday treat a year.</p></details>`;
  }
  const readBday = f => { const d = f.querySelector('[name=bd]'), m = f.querySelector('[name=bm]'); return d && m && d.value && m.value ? pad(m.value) + '-' + pad(d.value) : ''; };
  function signupForm(box, opt){
    opt = opt || {};
    const p = 'mbf' + (++FORM_N) + '-';
    const st = { tab: 'email', who: null };
    const startView = () => {
      if (opt.compact){
        box.innerHTML = `<div class="mb-auth">
          <button type="button" class="gsi-btn" data-mb="google">${G_ICON}<span>Continue with Google</span></button>
          <form class="mb-form" novalidate>
            <div class="field"><label for="${p}e">Email or mobile</label><input id="${p}e" name="email" type="text" autocomplete="email" placeholder="name@gmail.com or 087 123 4567"></div>
            <p class="mb-err" role="alert" id="${p}err"></p>
            <label class="check mb-consent"><input type="checkbox" name="mkt"><span>${esc(CONSENT_TEXT)}</span></label>
            <button class="btn btn-ink mb-submit" type="submit">Send my code</button>
            <details class="mb-more"><summary>Your data</summary><p class="mb-gdpr">${esc(gdprText())}</p></details>
          </form></div>`;
        return;
      }
      box.innerHTML = `<div class="mb-auth">
        <button type="button" class="gsi-btn" data-mb="google">${G_ICON}<span>Continue with Google</span></button>
        <button type="button" class="mb-apple" data-mb="apple" hidden>Continue with Apple</button>
        <div class="mb-or"><span>or use</span></div>
        <div class="mb-tabs" role="tablist" aria-label="Sign up with">
          <button type="button" role="tab" id="${p}te" aria-selected="${st.tab === 'email'}" data-tab="email">Email</button>
          <button type="button" role="tab" id="${p}tp" aria-selected="${st.tab === 'phone'}" data-tab="phone">Mobile</button></div>
        <form class="mb-form" novalidate>
          <div class="field"><label for="${p}n">First name <span class="hint">(optional)</span></label><input id="${p}n" name="name" autocomplete="given-name"></div>
          <div class="field" data-for="email" ${st.tab === 'email' ? '' : 'hidden'}><label for="${p}e">Email</label><input id="${p}e" name="email" type="email" inputmode="email" autocomplete="email" placeholder="name@gmail.com"></div>
          <div class="field" data-for="phone" ${st.tab === 'phone' ? '' : 'hidden'}><label for="${p}ph">Mobile number</label>
            <div class="mb-phone"><select id="${p}cc" name="cc" aria-label="Country code">${COUNTRIES.map(c => `<option value="${c[0]}" aria-label="${c[1]} ${c[0]}">${c[2]} ${c[0]}</option>`).join('')}</select><input id="${p}ph" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="087 123 4567"></div></div>
          <p class="mb-err" role="alert" id="${p}err"></p>
          ${birthdayFields(p)}
          <label class="check mb-consent"><input type="checkbox" name="mkt"><span>${esc(CONSENT_TEXT)}</span></label>
          <p class="mb-gdpr">${esc(gdprText())}</p>
          <button class="btn btn-ink mb-submit" type="submit">Send my code</button>
        </form></div>`;
    };
    const err = t => { const e = $('.mb-err', box); if (e){ e.textContent = t || ''; } };
    const codeView = (o, demoCode) => {
      box.innerHTML = `<form class="mb-form mb-codeform" novalidate>
        <p class="mb-sent">${o.channel === 'sms' ? 'We sent a 6-digit code by SMS to' : 'We sent a 6-digit code to'} <b>${esc(o.label)}</b>.</p>
        ${demoCode ? `<div class="mb-demo-code" role="note"><b>Demo</b><span>No ${o.channel === 'sms' ? 'SMS' : 'email'} was sent. Your code is <code id="${p}dc">${demoCode}</code></span></div>` : ''}
        <div class="field"><label for="${p}c">6-digit code</label><input id="${p}c" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]*"></div>
        <p class="mb-err" role="alert"></p>
        <button class="btn btn-ink mb-submit" type="submit">Verify and continue</button>
        <button type="button" class="mb-link" data-mb="back">Use a different ${o.channel === 'sms' ? 'number' : 'email'}</button></form>`;
      $('input', box).focus();
    };
    const googleConsentView = g => {
      box.innerHTML = `<form class="mb-form mb-gform" novalidate>
        <div class="mb-gwho"><span class="mb-av" aria-hidden="true">${esc(initials(g.name))}</span><span><b>${esc(g.name)}</b><small>${esc(g.email)} · Google${g.demo ? ' (demo)' : ''}</small></span></div>
        ${opt.compact ? '' : birthdayFields(p)}
        <label class="check mb-consent"><input type="checkbox" name="mkt"><span>${esc(CONSENT_TEXT)}</span></label>
        <p class="mb-gdpr">${esc(gdprText())}</p>
        <button class="btn btn-ink mb-submit" type="submit">Continue</button>
        <button type="button" class="mb-link" data-mb="back">Use another way</button></form>`;
    };
    const finish = async (o) => {
      const r = await upsertMember(Object.assign({ source: opt.source || 'account', offerId: opt.offerId || '' }, o));
      if (opt.onDone) opt.onDone(r);
    };
    startView();
    box.addEventListener('click', async e => {
      const t = e.target.closest('[data-tab],[data-mb]'); if (!t) return;
      if (t.dataset.tab){ st.tab = t.dataset.tab; $$('[data-tab]', box).forEach(b => b.setAttribute('aria-selected', String(b === t))); $$('[data-for]', box).forEach(f => { f.hidden = f.dataset.for !== st.tab; }); err(''); const inp = $(`[data-for="${st.tab}"] input`, box); if (inp) inp.focus(); return; }
      if (t.dataset.mb === 'google'){
        const g = await googleSignIn(); if (!g) return;
        st.who = { method: 'google', name: g.name, email: g.email.toLowerCase(), avatar: g.avatar || '', sample: !!g.demo };
        googleConsentView(g); const b = $('.mb-submit', box); if (b) b.focus();
      }
      if (t.dataset.mb === 'back'){ st.who = null; startView(); }
    });
    box.addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      const btn = $('.mb-submit', f);
      if (f.classList.contains('mb-gform')){
        btn.disabled = true;
        await finish(Object.assign({}, st.who, { birthday: readBday(f), marketing: !!f.querySelector('[name=mkt]').checked }));
        return;
      }
      if (f.classList.contains('mb-codeform')){
        const v = verifyOtp(f.querySelector('[name=code]').value);
        if (!v.ok){ $('.mb-err', f).textContent = v.reason; f.querySelector('[name=code]').setAttribute('aria-invalid', 'true'); return; }
        btn.disabled = true; btn.textContent = 'Signing you in…';
        await finish(st.who);
        return;
      }
      err('');
      const name = (f.querySelector('[name=name]') || { value: '' }).value.trim(), bday = readBday(f), mkt = !!f.querySelector('[name=mkt]').checked;
      const one = opt.compact ? f.querySelector('[name=email]').value.trim() : '';
      if (opt.compact && !/[a-z@]/i.test(one)){
        const r = checkPhone('+353', one), inp = f.querySelector('[name=email]');
        if (!r.ok){ err(r.reason); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
        st.who = { method: 'phone', name, phone: r.e164, birthday: bday, marketing: mkt };
        const o = startOtp(r.e164, 'sms'); codeView({ channel: 'sms', label: r.e164 }, o.demo ? o.code : '');
      } else if (opt.compact || st.tab === 'email'){
        const inp = f.querySelector('[name=email]');
        const r = await checkEmail(inp.value);
        if (!r.ok){ err(r.reason); inp.setAttribute('aria-invalid', 'true'); inp.focus(); if (r.suggest){ const el = $('.mb-err', f); el.innerHTML = esc(r.reason) + ` <button type="button" class="mb-link" data-fix="${esc(r.suggest)}">Use it</button>`; $('[data-fix]', el).onclick = ev => { inp.value = ev.target.dataset.fix; err(''); inp.removeAttribute('aria-invalid'); }; } return; }
        inp.removeAttribute('aria-invalid');
        st.who = { method: 'email', name, email: r.email, birthday: bday, marketing: mkt };
        const o = startOtp(r.email, 'email'); codeView({ channel: 'email', label: r.email }, o.demo ? o.code : '');
      } else {
        const inp = f.querySelector('[name=phone]');
        const r = checkPhone(f.querySelector('[name=cc]').value, inp.value);
        if (!r.ok){ err(r.reason); inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
        inp.removeAttribute('aria-invalid');
        st.who = { method: 'phone', name, phone: r.e164, birthday: bday, marketing: mkt };
        const o = startOtp(r.e164, 'sms'); codeView({ channel: 'sms', label: r.e164 }, o.demo ? o.code : '');
      }
    });
    box.addEventListener('input', e => { if (e.target.matches('input[aria-invalid]')){ e.target.removeAttribute('aria-invalid'); err(''); } });
  }

  /* ================= popup layer ================= */
  let LAYER = null;
  function openLayer(kind, inner, o){
    if (LAYER) return null;
    o = o || {};
    if (window.BotanicaPopups && BotanicaPopups.knows(kind)) return LAYER = BotanicaPopups.openLayer(kind, inner, o, { emit, done: () => { LAYER = null; } });
    const prevFocus = document.activeElement;
    const L = document.createElement('div');
    L.className = 'mb-layer' + (o.slim ? ' slim' : '');
    L.dataset.kind = kind;
    L.innerHTML = `<div class="mb-scrim" data-close></div><div class="mb-sheet" role="dialog" aria-modal="true" aria-labelledby="mbT-${kind}"><span class="mb-grab" aria-hidden="true"></span><button type="button" class="mb-x" data-close aria-label="Close">×</button>${inner}</div>`;
    document.body.appendChild(L); LAYER = L;
    const pid = o.pid || kind; emit('popup', { action: 'shown', id: pid });
    document.documentElement.classList.add('mb-open');
    requestAnimationFrame(() => requestAnimationFrame(() => L.classList.add('on')));
    const close = why => {
      if (!LAYER) return; LAYER = null;
      L.classList.remove('on'); document.documentElement.classList.remove('mb-open');
      document.removeEventListener('keydown', key, true);
      setTimeout(() => L.remove(), RM() ? 0 : 420);
      if (o.onClose) o.onClose(why || 'close');
      emit('popup', { action: L.converted ? 'converted' : 'closed', id: pid });
      if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    };
    const key = e => {
      if (e.key === 'Escape' && !$('.mb-gchoose')){ close('esc'); }
      if (e.key === 'Tab'){ const f = $$('a[href],button:not([disabled]),input:not([type=hidden]),select,textarea,summary', L).filter(x => x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } }
    };
    document.addEventListener('keydown', key, true);
    L.addEventListener('click', e => { if (e.target.closest('[data-close]')) close('close'); });
    setTimeout(() => { const f = $('.mb-sheet h2', L); if (f){ f.setAttribute('tabindex', '-1'); f.focus({ preventScroll: true }); } }, 60);
    L.closeLayer = close;
    return L;
  }
  const snooze = (k, days) => { const v = get('visitor', {}); v.snooze = v.snooze || {}; v.snooze[k] = addDays(today(), +days || 0); put('visitor', v); };
  const snoozed = k => { const v = get('visitor', {}); return !!(v.snooze && v.snooze[k] && v.snooze[k] > today()); };

  function showSignup(force){
    const c = cfg(); if (!force && (current() || snoozed('signup'))) return false;
    const L = openLayer('signup', `<div class="mb-media"><img src="assets/media/demo-content/hair-result-01.jpg" alt="" loading="lazy"></div>
      <div class="mb-body mb-short">
        <h2 id="mbT-signup">We’ll remember <em>your colour.</em></h2>
        <p class="mb-lede">Your colour notes, stylist and last visit, in one place.${c.signup.welcomeOn ? ' ' + esc(c.signup.welcome) + '.' : ''}</p>
        <div class="mb-formbox"></div>
        <button type="button" class="mb-link mb-later" data-close>Not now</button></div>`,
      { onClose: why => { if (why !== 'done') snooze('signup', c.signup.snoozeDays); event('signup_dismiss'); } });
    if (!L) return false;
    sput('shown', '1'); event('signup_shown');
    signupForm($('.mb-formbox', L), { source: 'popup', compact: true, onDone: r => doneView(L, r) });
    return true;
  }
  function doneView(L, r, extra){
    L.converted = true; emit('popup', { action: 'converted', id: L.dataset.kind });
    const c = cfg(), m = r.member;
    const body = $('.mb-body', L) || $('.mb-sheet', L);
    body.innerHTML = `<span class="mb-eyebrow">You're in</span><h2 id="mbT-${L.dataset.kind}">Welcome, <em>${esc(first(m.name) || 'friend')}.</em></h2>
      <p class="mb-lede">${r.isNew ? (c.signup.welcomeOn ? 'Your welcome reward is saved in your account: ' + esc(c.signup.welcome) + '.' : 'Your account is ready.') : 'Welcome back. You are signed in.'}</p>
      ${r.isNew && !m.name ? `<form class="mb-form mb-after" novalidate><div class="field"><label for="mbAfterN">First name <span class="hint">(optional)</span></label><input id="mbAfterN" name="name" autocomplete="given-name"></div>${birthdayFields('mba-')}<button class="btn btn-line" type="submit">Save</button></form>` : ''}
      ${extra || ''}
      <div class="mb-row"><a class="btn btn-ink" href="account.html">Go to your account</a><button type="button" class="btn btn-line" data-close>Keep browsing</button></div>`;
    const after = $('.mb-after', body);
    if (after) after.addEventListener('submit', async e => { e.preventDefault(); e.stopPropagation(); await upsertMember({ method: m.method, email: m.email, phone: m.phone, name: after.querySelector('[name=name]').value.trim(), birthday: readBday(after) }); after.innerHTML = '<p class="note" role="status">Saved.</p>'; });
    L.closeLayer && (L.querySelector('[data-close].btn').onclick = () => L.closeLayer('done'));
    const h = $('h2', body); h.setAttribute('tabindex', '-1'); h.focus();
  }

  /* ================= offers: targeting, codes, validation ================= */
  async function visitFacts(clientId){
    if (!clientId) return { done: 0, last: null };
    const C = window.BotanicaCRM ? await crmReady() : null;
    if (C){ const m = await C.metrics(clientId); if (m) return { done: m.visits, last: m.last }; }
    const A = await apiReady(); if (!A) return { done: 0, last: null };
    const b = (await A.list('bookings')).filter(x => x.clientId === clientId && !x.sample && x.status === 'done' && x.date <= today()).map(x => x.date).sort();
    return { done: b.length, last: b[b.length - 1] || null };
  }
  const offerLive = o => o.status === 'active' && (!o.start || o.start <= today()) && (!o.end || o.end >= today()) && !(o.cap && get('redemptions', []).filter(r => r.offerId === o.id).length >= o.cap);
  async function offerFits(o, m){
    if (o.target === 'everyone') return true;
    if (o.target === 'signed') return !!m;
    const vf = m ? await visitFacts(m.clientId) : { done: 0, last: null };
    if (o.target === 'new'){ if (m) return vf.done === 0; return !get('checkouts', []).some(c => c.status === 'done' && c.kind === 'booking'); }
    if (o.target === 'lapsed') return !!(m && vf.last && daysBetween(vf.last, today()) >= 56);
    return false;
  }
  async function eligibleOffer(){
    const m = current(), reds = get('redemptions', []);
    for (const o of offers()){
      if (!offerLive(o) || snoozed('offer:' + o.id)) continue;
      if (m && reds.some(r => r.offerId === o.id && r.clientId === m.clientId)) continue;
      if (await offerFits(o, m)) return o;
    }
    return null;
  }
  function issueCode(o, m){
    if (o.codeMode !== 'single') return o.code;
    const codes = get('codes', []);
    let c = codes.find(x => x.offerId === o.id && x.memberId === m.id);
    if (!c){
      const pre = (o.title.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4) || 'BOT');
      let k; do { k = pre + '-' + code4() + code4().slice(0, 2); } while (codes.some(x => x.code === k));
      c = { code: k, offerId: o.id, memberId: m.id, clientId: m.clientId || '', created: nowISO(), used: false };
      codes.push(c); put('codes', codes);
    }
    return c.code;
  }
  async function serviceOf(id){ if (!id) return null; const A = await apiReady(); return A ? await A.get('services', id) : null; }
  async function validateCode(raw, ctx){
    ctx = ctx || {};
    const code = normCode(raw); if (!code) return { ok: false, reason: 'Enter a code, or leave it blank.' };
    const os = offers(), rec = get('codes', []).find(c => c.code === code);
    const o = rec ? os.find(x => x.id === rec.offerId) : os.find(x => x.codeMode === 'shared' && normCode(x.code) === code);
    if (!o) return { ok: false, code, reason: 'We could not find that code. Check it, or leave it blank.' };
    const t = today(), reds = get('redemptions', []).filter(r => r.offerId === o.id);
    if (o.status !== 'active') return { ok: false, code, reason: 'This offer is paused at the moment. You can still book at the usual price.' };
    if (o.start && t < o.start) return { ok: false, code, reason: 'This offer starts on ' + fmtD(o.start) + '.' };
    if (o.end && t > o.end) return { ok: false, code, reason: 'This offer ended on ' + fmtD(o.end) + '.' };
    if (o.cap && reds.length >= o.cap) return { ok: false, code, reason: 'This offer has been fully used. You can still book at the usual price.' };
    let clientId = ctx.clientId || '';
    if (!clientId && (ctx.email || ctx.phone)){ const A = await apiReady(); if (A){ const cls = await A.list('clients'); const e = (ctx.email || '').toLowerCase(), p = ctx.phone ? phoneDigits(ctx.phone) : ''; const c = cls.find(x => (e && x.email && x.email.toLowerCase() === e) || (p && x.phone && phoneDigits(x.phone) === p)); if (c) clientId = c.id; } }
    if (rec){
      if (rec.used) return { ok: false, code, reason: 'That code has already been used.' };
      if (rec.clientId && clientId && rec.clientId !== clientId) return { ok: false, code, reason: 'This code belongs to another client. Use the email or mobile number you got it with.' };
      if (!clientId) clientId = rec.clientId;
    }
    if (clientId && reds.some(r => r.clientId === clientId)) return { ok: false, code, reason: 'You have already used this offer. Thank you for coming back!' };
    const svc = await serviceOf(ctx.serviceId);
    if (o.cats && o.cats.length && svc && !o.cats.includes(svc.cat)) return { ok: false, code, reason: 'This code is for ' + o.cats.map(c => CAT_NAMES[c] || c).join(' or ') + ' services. Pick one of those, or leave the code blank.' };
    if (o.target === 'new' && clientId){ const vf = await visitFacts(clientId); if (vf.done > 0) return { ok: false, code, reason: 'This offer is for a first visit. Welcome back, though!' }; }
    if (o.target === 'lapsed'){ const vf = await visitFacts(clientId); if (!clientId || !vf.last || daysBetween(vf.last, t) < 56) return { ok: false, code, reason: 'This offer is for clients we have not seen for 8 weeks or more. Use the email or mobile we have on file.' }; }
    if (o.target === 'signed' && !clientId && !current()) return { ok: false, code, reason: 'This offer is for Botanica members. Join or sign in first: it takes a minute.' };
    const price = svc && svc.price != null ? +svc.price : null;
    let discount = 0;
    if (price != null){ if (o.kind === 'percent') discount = r2(price * (+o.value) / 100); else if (o.kind === 'amount') discount = Math.min(+o.value, price); }
    return { ok: true, code, offerId: o.id, title: o.title, kind: o.kind, value: +o.value, label: offerLabel(o), freebie: o.kind === 'freebie' ? o.freebie : '', discount, price, priceAfter: price != null ? r2(price - discount) : null, clientId, note: 'Taken off in the salon when you pay.' };
  }
  async function redeemCode(raw, ctx){
    ctx = ctx || {};
    const v = await validateCode(raw, ctx); if (!v.ok) return null;
    const red = { id: uid('rd'), code: v.code, offerId: v.offerId, clientId: ctx.clientId || v.clientId || '', bookingId: ctx.bookingId || '', serviceId: ctx.serviceId || '', discount: v.discount, revenue: v.priceAfter != null ? v.priceAfter : 0, ts: nowISO() };
    const reds = get('redemptions', []); reds.push(red); put('redemptions', reds);
    const codes = get('codes', []); const c = codes.find(x => x.code === v.code); if (c){ c.used = true; c.usedAt = red.ts; c.bookingId = red.bookingId; put('codes', codes); }
    return red;
  }

  function showOffer(o){
    const m = current();
    const L = openLayer('offer', `<div class="mb-body"><span class="mb-eyebrow">Offer from Salon Botanica</span>
      <h2 id="mbT-offer">${esc(o.title)}</h2><p class="mb-lede">${esc(o.text)}</p>
      <p class="mb-terms">${esc(offerTerms(o))}</p>
      <div class="mb-offerbox"></div>
      <button type="button" class="mb-link mb-later" data-close>Close</button>
      <p class="mb-fine">${o.sample ? 'Sample offer: the salon sets its own. ' : ''}<span class="demo-flag">Demo mode</span></p></div>`,
      { slim: true, pid: 'offer:' + o.id, onClose: why => { if (why !== 'done') snooze('offer:' + o.id, cfg().offerSnoozeDays); } });
    if (!L) return false;
    sput('shown', '1'); event('offer_shown', { offerId: o.id });
    const box = $('.mb-offerbox', L);
    const showCode = (code, who) => {
      if (!L.converted && (who || o.codeMode === 'shared')){ if (who){ L.converted = true; emit('popup', { action: 'converted', id: 'offer:' + o.id }); } }
      box.innerHTML = `<div class="mb-code"><span>Your code${who ? ' (just for you)' : ''}</span><code>${esc(code)}</code><button type="button" class="dbtn sm" data-copy="${esc(code)}">Copy</button></div>
        <div class="mb-row"><a class="btn btn-ink" href="book.html?${o.cats && o.cats.length === 1 ? 'service=' + o.cats[0] + '&' : ''}code=${encodeURIComponent(code)}#book">Book with this code</a></div>
        <p class="mb-fine">Enter it in the voucher box when you book. It is taken off in the salon when you pay.</p>`;
      $('[data-copy]', box).onclick = e => { try { navigator.clipboard.writeText(e.target.dataset.copy); } catch (err) {} e.target.textContent = 'Copied'; };
    };
    if (o.codeMode === 'shared') showCode(o.code);
    else if (m) showCode(issueCode(o, m), true);
    else {
      box.innerHTML = `<p class="mb-sub">Join with your email or mobile to get your own code.</p><div class="mb-formbox"></div>`;
      signupForm($('.mb-formbox', box), { source: 'offer', offerId: o.id, onDone: r => { showCode(issueCode(o, r.member), true); toast('Signed in. Your code is saved in your account.'); } });
    }
    return true;
  }

  /* ================= abandoned checkout ================= */
  const coAll = () => get('checkouts', []);
  const coSave = a => put('checkouts', a.slice(-500));
  const coActiveId = () => get('coActive', '');
  function coStart(kind, info){
    const all = coAll(), page = document.body.dataset.page || '';
    let a = all.find(c => c.id === coActiveId());
    if (a && a.status === 'started' && a.kind === kind){ Object.assign(a, info || {}); coSave(all); return a; }
    const m = current();
    a = Object.assign({ id: uid('co'), kind, page, started: nowISO(), status: 'started', link: location.href, memberId: m ? m.id : '' }, info || {});
    all.push(a); coSave(all); put('coActive', a.id);
    return a;
  }
  function coDone(kind, info){
    const all = coAll();
    let a = all.find(c => c.id === coActiveId() && c.status === 'started');
    if (!a){ a = { id: uid('co'), kind, page: document.body.dataset.page || '', started: nowISO(), status: 'started', link: location.href, memberId: (current() || {}).id || '' }; all.push(a); }
    if (a.status === 'done') return a;
    Object.assign(a, info || {}, { status: 'done', done: nowISO() });
    const since = Date.now() - 7 * 864e5;
    all.filter(c => c.status === 'abandoned' && !c.recovered && Date.parse(c.abandonedAt) >= since && (c.kind === kind || (c.memberId && c.memberId === a.memberId)))
      .forEach(c => { c.recovered = true; c.recoveredAt = nowISO(); c.recoveredBy = a.id; c.recoveredRevenue = +(info && info.amount) || 0; emit('checkout', { state: 'recovered', kind: c.kind, value: c.recoveredRevenue }); });
    coSave(all); put('coActive', '');
    return a;
  }
  async function coAbandon(a){
    a.status = 'abandoned'; a.abandonedAt = nowISO(); a.popupPending = true;
    emit('checkout', { state: 'abandon', kind: a.kind });
    const m = a.memberId ? memberBy(a.memberId) : (a.memberHint ? memberBy(a.memberHint) : null);
    if (m && m.consent && m.consent.marketing && m.clientId && (m.phone || m.email)){
      const c = cfg(), o = c.recover.offerId ? offerBy(c.recover.offerId) : null;
      const A = await apiReady();
      let svc = null, sty = null; try { svc = a.serviceId && A ? await A.get('services', a.serviceId) : null; sty = a.staffId && A ? await A.get('staff', a.staffId) : null; } catch (e) {}
      a.notify = { cid: m.clientId, memberId: m.id, ch: m.phone ? 'whatsapp' : 'email', what: { booking: 'booking', payment: 'deposit / payment', voucher: 'gift voucher checkout' }[a.kind] || 'checkout',
        service: svc ? svc.name : a.kind === 'voucher' ? 'gift voucher' : a.kind === 'payment' ? 'payment' : 'appointment', stylist: sty ? sty.name : '', link: a.link,
        code: o && offerLive(o) ? issueCode(o, m) : '', offer: o ? offerLabel(o) : '' };
    }
    return a;
  }
  async function coOnLoad(page){
    const all = coAll(), a = all.find(c => c.id === coActiveId());
    if (a && a.status === 'started' && a.page !== page){ await coAbandon(a); put('coActive', ''); coSave(all); }
  }
  function bookLink(){
    const q = new URLSearchParams(location.search), p = new URLSearchParams();
    ['stylist', 'service', 'date', 'time', 'ref'].forEach(k => { if (q.get(k)) p.set(k, q.get(k)); });
    const sum = $('.bk-sum'); // book.js does not keep date/time in the URL: read them from the summary if it shows ISO-like values
    if (sum && !p.get('time')){ const tm = /\b(\d{2}:\d{2})\b/.exec(sum.textContent); if (tm) p.set('time', tm[1]); }
    return new URL('book.html' + (p.toString() ? '?' + p : '') + '#book', location.href).href;
  }
  async function hookCheckout(page){
    if (page === 'book'){
      const q = () => new URLSearchParams(location.search);
      const watchContact = f => {
        if (f.dataset.mbHook) return; f.dataset.mbHook = '1';
        f.addEventListener('change', e => { if (!/email|phone/.test(e.target.name || '')) return; const fd = new FormData(f); const m = findMember({ email: fd.get('email'), phone: fd.get('phone') }); if (m){ const all = coAll(); const a = all.find(c => c.id === coActiveId()); if (a){ a.memberHint = m.id; coSave(all); } } });
      };
      const check = () => {
        const f = $('#detForm');
        if (f){ coStart('booking', { link: bookLink(), serviceId: q().get('service') || '', staffId: q().get('stylist') || '' }); watchContact(f); }
        if ($('.bk-done')){ const a = coAll().find(c => c.id === coActiveId()); if (a && a.status === 'started') coDone('booking', {}); }
      };
      new MutationObserver(check).observe(document.body, { childList: true, subtree: true }); check();
      const A = await apiReady();
      if (A && !A.createBooking.__mb){
        const orig = A.createBooking;
        A.createBooking = async function(){ const b = await orig.apply(this, arguments); try { coDone('booking', { amount: +b.price || 0, bookingId: b.id, serviceId: b.serviceId, staffId: b.staffId }); } catch (e) {} return b; };
        A.createBooking.__mb = true;
      }
    }
    if (page === 'pay' || page === 'vouchers'){
      const check = () => {
        if (page === 'pay' && $('#ppPay')) coStart('payment', { link: location.href });
        if (page === 'vouchers' && $('#vcDone')){ const a = coAll().find(c => c.id === coActiveId()); if (a && a.status === 'started') coDone('voucher', {}); }
      };
      new MutationObserver(check).observe(document.body, { childList: true, subtree: true }); check();
      if (page === 'vouchers') document.addEventListener('input', e => { if (e.target.closest('#vcForm')) coStart('voucher', { link: location.href }); }, true);
      const P = await waitFor(() => window.BotanicaPay, 4000);
      if (P && !P.checkout.__mb){
        const oc = P.checkout;
        P.checkout = async function(o){ const kind = o && o.purpose === 'voucher' ? 'voucher' : 'payment'; coStart(kind, { amount: +(o && o.amount) || 0 }); const r = await oc.apply(this, arguments); try { if (r && r.status === 'paid') coDone(kind, { amount: +(o && o.amount) || 0 }); } catch (e) {} return r; };
        P.checkout.__mb = true;
        const om = P.markPaid;
        if (typeof om === 'function'){ P.markPaid = function(){ const r = om.apply(this, arguments); try { const a = coAll().find(c => c.id === coActiveId()); if (a && a.status === 'started') coDone(a.kind, {}); } catch (e) {} return r; }; }
      }
    }
  }
  function showRecover(a){
    const c = cfg(), o = c.recover.offerId ? offerBy(c.recover.offerId) : null, m = current();
    const useOffer = o && offerLive(o);
    const code = useOffer ? (o.codeMode === 'shared' ? o.code : m ? issueCode(o, m) : '') : '';
    const L = openLayer('recover', `<div class="mb-body"><span class="mb-eyebrow">Your ${a.kind === 'voucher' ? 'gift voucher' : a.kind === 'payment' ? 'payment' : 'booking'}</span>
      <h2 id="mbT-recover">${titleHTML(c.recover.title)}</h2><p class="mb-lede">${esc(c.recover.text)}</p>
      ${useOffer ? `<div class="mb-code"><span>${esc(o.title)}</span>${code ? `<code>${esc(code)}</code>` : `<small>Join or sign in on the next page to get your own code.</small>`}</div><p class="mb-terms">${esc(offerTerms(o))}</p>` : ''}
      <div class="mb-row"><a class="btn btn-ink" href="${esc(a.link)}" data-back>Back to where I was</a><button type="button" class="btn btn-line" data-close>Not now</button></div>
      <p class="mb-fine"><span class="demo-flag">Demo mode</span></p></div>`, { slim: true, onClose: () => {} });
    if (!L) return false;
    $('[data-back]', L).addEventListener('click', () => { L.converted = true; emit('popup', { action: 'converted', id: 'recover' }); });
    const all = coAll(), x = all.find(c => c.id === a.id); if (x){ x.popupPending = false; x.popupShown = nowISO(); coSave(all); }
    sput('shown', '1'); event('recover_shown', { checkoutId: a.id, offerId: useOffer ? o.id : '' });
    return true;
  }

  /* ================= surprise perks + streaks ================= */
  function perkRoll(memberId, visitKey, P, spentSoFar, lastWonISO, dateISO){
    const r = rng(hash(P.seed + ':' + memberId + ':' + visitKey))() * 100;
    if (!P.on) return { status: 'off', roll: r };
    if (lastWonISO && daysBetween(lastWonISO.slice(0, 10), dateISO) < +P.cooldownDays) return { status: 'cooldown', roll: r };
    let acc = 0;
    for (const p of P.list.filter(x => x.active !== false)){
      acc += +p.odds || 0;
      if (r < acc){ if (spentSoFar + (+p.cost || 0) > +P.budget) return { status: 'budget', roll: r, perkId: p.id, name: p.name }; return { status: 'won', roll: r, perkId: p.id, name: p.name, cost: +p.cost || 0 }; }
    }
    return { status: 'none', roll: r };
  }
  function completeVisit(memberId, o){
    o = o || {};
    const m = memberBy(memberId); if (!m) return null;
    const P = cfg().perks, log = get('perklog', []);
    const visitKey = o.visitKey || ('checkin:' + today());
    const had = log.find(l => l.memberId === memberId && l.visitKey === visitKey); if (had) return had;
    const date = o.date || today(), month = date.slice(0, 7);
    if (!/^visit:/.test(visitKey)){ // a check-in / simulated visit: keep it so the review popup can ask about it
      const ci = get('checkins', []); ci.push({ visitKey, memberId, clientId: m.clientId || '', date, staffId: o.staffId || '', serviceId: o.serviceId || '', ts: nowISO() }); put('checkins', ci.slice(-500));
    }
    const spent = log.filter(l => l.status === 'won' && l.ts.slice(0, 7) === month).reduce((s, l) => s + (l.cost || 0), 0);
    const lastWon = log.filter(l => l.memberId === memberId && l.status === 'won').map(l => l.ts).sort().pop();
    const res = perkRoll(memberId, visitKey, P, spent, lastWon, date);
    const e = Object.assign({ id: uid('pk'), memberId, clientId: m.clientId || '', visitKey, ts: date + 'T12:00:00.000Z', cost: 0, revealed: false, redeemed: false, perkId: '', name: '' }, res);
    if (e.status !== 'won'){ e.cost = 0; }
    if (res.status === 'off' || res.status === 'cooldown') e.revealed = true; // no card: nothing to reveal
    log.push(e); put('perklog', log);
    return e;
  }
  function simulateOdds(n, seed, budget){
    const P = Object.assign({}, cfg().perks, { seed: seed || 'odds-check' }); if (budget != null) P.budget = budget;
    const out = { n, won: 0, none: 0, budget: 0, spent: 0, by: {} };
    P.list.forEach(p => out.by[p.id] = 0);
    for (let i = 0; i < n; i++){
      const r = perkRoll('sim', 'v' + i, P, out.spent, null, today());
      if (r.status === 'won'){ out.won++; out.by[r.perkId]++; out.spent += r.cost; } else if (r.status === 'budget') out.budget++; else out.none++;
    }
    out.spent = r2(out.spent); out.expectedWinPct = P.list.filter(p => p.active !== false).reduce((s, p) => s + (+p.odds || 0), 0);
    return out;
  }
  function streakOf(dates){
    const c = cfg().streak, lim = +c.weeks * 7 + (+c.graceDays || 0);
    const ds = [...new Set(dates)].sort(); if (!ds.length) return { run: 0, badges: [] };
    let run = 1; for (let i = ds.length - 1; i > 0; i--){ if (daysBetween(ds[i - 1], ds[i]) <= lim) run++; else break; }
    if (daysBetween(ds[ds.length - 1], today()) > lim) run = 0;
    const B = [[2, 'On rhythm'], [3, 'Three on time'], [5, 'Botanica regular'], [10, 'Ten in rhythm']];
    return { run, badges: B.map(([n, name]) => ({ n, name, got: run >= n })), next: (B.find(b => b[0] > run) || [null])[0] };
  }

  /* ================= reviews (no gating: the Google button is shown to every client) ================= */
  const REVIEW_TAGS = [['colour', 'Colour result'], ['stylist', 'Stylist'], ['atmosphere', 'Atmosphere'], ['timing', 'Timing'], ['value', 'Value']];
  const reviews = () => get('reviews', []);
  const saveReviews = r => put('reviews', r.slice(-2000));
  const shortName = n => { const p = String(n || '').trim().split(/\s+/); return p[0] ? p[0] + (p[1] ? ' ' + p[1][0].toUpperCase() + '.' : '') : 'A client'; };
  const starsTxt = n => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  function reviewStats(){
    const rs = reviews().filter(r => r.stars);
    const avg = a => a.length ? Math.round(a.reduce((s, r) => s + r.stars, 0) / a.length * 10) / 10 : 0;
    const by = {};
    rs.forEach(r => { const k = r.staffId || 'unknown'; (by[k] = by[k] || { staffId: k, name: r.staffName || 'Unknown', list: [] }).list.push(r); });
    return { count: rs.length, avg: avg(rs), public: rs.filter(r => r.status === 'approved' && r.publish).length, waiting: rs.filter(r => r.status === 'pending').length, private: rs.filter(r => r.privateNote).length,
      googleClicks: get('events', []).filter(e => e.t === 'review_google').length,
      byStylist: Object.values(by).map(x => ({ staffId: x.staffId, name: x.name, count: x.list.length, avg: avg(x.list) })).sort((a, b) => b.count - a.count) };
  }
  async function reviewCandidates(m, opts){
    opts = opts || {};
    if (!m) return [];
    const R = cfg().reviews, done = new Set(reviews().filter(r => r.memberId === m.id).map(r => r.visitKey)), skip = get('reviewSkip', {});
    const out = [];
    get('checkins', []).filter(c => c.memberId === m.id).forEach(c => out.push({ visitKey: c.visitKey, date: c.date, staffId: c.staffId, serviceId: c.serviceId, endMs: parseISO(c.date).getTime() + 18 * 3600e3 }));
    const C = m.clientId ? await crmReady() : null;
    if (C){ const met = await C.metrics(m.clientId); if (met) met.done.forEach(v => out.push({ visitKey: 'visit:' + v.id, date: v.date, staffId: v.staffId, serviceId: v.serviceId, sample: !!v.sample, endMs: parseISO(v.date).getTime() + 18 * 3600e3 })); }
    const minDate = addDays(today(), -(+R.maxAgeDays || 30));
    return out.filter(v => v.date >= minDate && !done.has(v.visitKey) && (opts.any || !skip[v.visitKey]) && (opts.any || Date.now() >= v.endMs + (+R.delayHours || 0) * 3600e3 || v.date < today()))
      .sort((a, b) => a.date < b.date ? 1 : -1);
  }
  async function showReview(v, o){
    o = o || {};
    const m = current(); if (!m || !v) return false;
    const A = await apiReady(), R = cfg().reviews;
    const sty = A && v.staffId ? await A.get('staff', v.staffId) : null, svc = A && v.serviceId ? await A.get('services', v.serviceId) : null;
    const L = openLayer('review', `<div class="mb-body"><span class="mb-eyebrow">After your visit</span>
      <h2 id="mbT-review">How was your <em>${esc(svc ? svc.name.toLowerCase() : 'visit')}?</em></h2>
      <p class="mb-lede">${esc(fmtDY(v.date))}${sty ? ' · with ' + esc(sty.name) : ''}${v.sample ? ' · sample visit' : ''}</p>
      <form class="mb-form mb-review" novalidate>
        <fieldset class="mb-stars"><legend>Your rating</legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="stars" id="mbS${n}" value="${n}"><label for="mbS${n}" title="${n} star${n > 1 ? 's' : ''}"><span class="sr">${n} star${n > 1 ? 's' : ''}</span>★</label>`).join('')}</fieldset>
        <p class="mb-err" role="alert"></p>
        <fieldset class="mb-tags"><legend>What stood out? <span class="hint">(optional)</span></legend>${REVIEW_TAGS.map(([k, l]) => `<label><input type="checkbox" name="tag" value="${k}"><span>${l}</span></label>`).join('')}</fieldset>
        <div class="field"><label for="mbRc">Anything to add? <span class="hint">(optional)</span></label><textarea id="mbRc" name="comment" maxlength="600" rows="3"></textarea></div>
        <label class="check"><input type="checkbox" name="publish"><span>Salon Botanica may show my rating and comment on its website with my first name and initial.</span></label>
        <button class="btn btn-ink mb-submit" type="submit">Send my review</button>
      </form>
      <button type="button" class="mb-link mb-later" data-close>Not now</button></div>`,
      { slim: true, onClose: why => { if (why !== 'done'){ const s = get('reviewSkip', {}); s[v.visitKey] = today(); put('reviewSkip', s); } } });
    if (!L) return false;
    if (!o.manual) sput('shown', '1');
    event('review_shown', { visitKey: v.visitKey });
    $('.mb-review', L).onsubmit = e => {
      e.preventDefault(); const f = e.target, fd = new FormData(f);
      const stars = +fd.get('stars'); if (!stars){ $('.mb-err', f).textContent = 'Choose 1 to 5 stars.'; $('.mb-stars input', f).focus(); return; }
      const rv = { id: uid('rv'), memberId: m.id, clientId: m.clientId || '', name: shortName(m.name), visitKey: v.visitKey, bookingId: v.visitKey.replace(/^visit:/, ''), date: v.date, staffId: v.staffId || '', staffName: sty ? sty.name : '', serviceId: v.serviceId || '', serviceName: svc ? svc.name : '',
        stars, tags: fd.getAll('tag'), comment: String(fd.get('comment') || '').trim(), publish: !!fd.get('publish'), status: 'pending', created: nowISO(), sample: !!v.sample };
      const all = reviews(); all.push(rv); saveReviews(all); event('review', { stars, staffId: rv.staffId });
      L.converted = true; emit('popup', { action: 'converted', id: 'review' }); emit('review', { stars });
      reviewThanks(L, rv, m, svc, sty);
    };
    return true;
  }
  function reviewThanks(L, rv, m, svc, sty){
    const R = cfg().reviews, low = rv.stars <= (+R.lowStars || 3);
    const body = $('.mb-body', L);
    body.innerHTML = `<span class="mb-eyebrow">Thank you</span><h2 id="mbT-review">Thanks, <em>${esc(first(m.name) || 'friend')}.</em></h2>
      <p class="mb-lede">${low ? 'We are sorry it was not better. Your review is saved and the salon will read it.' : 'Your review is saved. It means a lot to a small salon.'}</p>
      <div class="mb-google">${R.googleLink ? `<a class="btn btn-line mb-gbtn" href="${esc(R.googleLink)}" target="_blank" rel="noopener" data-rv="google">Share on Google</a>` : `<button type="button" class="btn btn-line mb-gbtn" data-rv="google" disabled>Share on Google</button><small class="note">The salon has not added its Google review link yet (demo).</small>`}
        <small class="note">Everyone sees this button, whatever their rating.</small></div>
      ${low ? `<details class="mb-private" open><summary>Tell the owner privately</summary><form class="mb-form mb-privform" novalidate><div class="field"><label for="mbPn">What went wrong, and how can we put it right?</label><textarea id="mbPn" rows="3" maxlength="800"></textarea></div><button class="dbtn pri" type="submit">Send to the owner</button><p class="note">Only the salon sees this. It does not replace your Google review.</p></form></details>` : ''}
      <details class="mb-share"><summary>Share your new look (optional)</summary><div class="mb-sharebox"></div></details>
      <div class="mb-row"><button type="button" class="btn btn-ink" data-close>Done</button></div>`;
    $('[data-close].btn', body).onclick = () => L.closeLayer('done');
    const g = $('[data-rv="google"]', body); if (g) g.addEventListener('click', () => event('review_google', { reviewId: rv.id, stars: rv.stars }));
    const pf = $('.mb-privform', body);
    if (pf) pf.onsubmit = e => { e.preventDefault(); const t = $('#mbPn', pf).value.trim(); if (!t){ $('#mbPn', pf).focus(); return; } const all = reviews(); const x = all.find(r => r.id === rv.id); if (x){ x.privateNote = t; x.privateAt = nowISO(); saveReviews(all); } pf.innerHTML = '<p class="form-msg ok">Sent to the owner (demo: saved in this browser). Thank you for telling us.</p>'; };
    shareKit($('.mb-sharebox', body), { m, svc, sty });
    const h = $('h2', body); h.setAttribute('tabindex', '-1'); h.focus();
  }
  async function shareKit(box, o){
    const R = cfg().reviews, C = o.m.clientId ? await crmReady() : null;
    let ref = ''; if (C){ try { const met = await C.metrics(o.m.clientId); ref = met && met.profile ? met.profile.code : ''; } catch (e) {} }
    const link = new URL('book.html' + (ref ? '?ref=' + encodeURIComponent(ref) : '') + '#book', location.href).href;
    const who = o.sty ? o.sty.name : 'the team';
    const caption = `Fresh ${o.svc ? o.svc.name.toLowerCase() : 'hair'} by ${who} at ${R.handle ? R.handle : 'Salon Botanica, Swords'}. Book here${ref ? ' with my code ' + ref : ''}: ${link}`;
    box.innerHTML = `<div class="field"><label for="mbSp">Add your photo <span class="hint">(optional: only if you want to share it)</span></label><input id="mbSp" type="file" accept="image/*"></div>
      <div class="field"><label for="mbSc">Caption</label><textarea id="mbSc" rows="3">${esc(caption)}</textarea></div>
      <div class="mb-sharebtns">
        <button type="button" class="dbtn" data-sh="native">Share…</button>
        <button type="button" class="dbtn" data-sh="ig">Instagram Story</button>
        <a class="dbtn" data-sh="fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}">Facebook</a>
        <a class="dbtn" data-sh="wa" target="_blank" rel="noopener" href="#">WhatsApp</a>
        <a class="dbtn" data-sh="x" target="_blank" rel="noopener" href="#">X</a>
        <button type="button" class="dbtn" data-sh="tt">TikTok</button></div>
      <p class="mb-fine">Nothing is posted for you. Instagram and TikTok have no web share link, so these buttons save the picture and copy the caption for you to paste in the app.</p>`;
    let photo = null;
    const capt = () => $('#mbSc', box).value;
    const upd = () => { $('[data-sh="wa"]', box).href = 'https://wa.me/?text=' + encodeURIComponent(capt()); $('[data-sh="x"]', box).href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(capt()); };
    upd(); $('#mbSc', box).addEventListener('input', upd);
    $('#mbSp', box).onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { photo = im; }; im.src = rd.result; }; rd.readAsDataURL(f); };
    const card = () => new Promise(res => {
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const x = cv.getContext('2d');
      x.fillStyle = '#2F4A3A'; x.fillRect(0, 0, 1080, 1920);
      if (photo){ const s = Math.max(1080 / photo.width, 1500 / photo.height); const w = photo.width * s, h = photo.height * s; x.drawImage(photo, (1080 - w) / 2, (1500 - h) / 2, w, h); }
      else { x.strokeStyle = 'rgba(210,166,90,.5)'; x.lineWidth = 3; for (let i = 0; i < 12; i++){ const cx = 90 + (i * 173) % 900, cy = 160 + (i * 211) % 1200; x.beginPath(); x.moveTo(cx, cy + 50); x.quadraticCurveTo(cx - 34, cy, cx, cy - 50); x.quadraticCurveTo(cx + 34, cy, cx, cy + 50); x.stroke(); } }
      x.fillStyle = '#F1EEE6'; x.fillRect(0, 1500, 1080, 420);
      x.fillStyle = '#16201A'; x.font = '900 64px Archivo, Arial, sans-serif'; x.fillText('SALON BOTANICA', 70, 1610);
      x.font = 'italic 54px "Instrument Serif", Georgia, serif'; x.fillStyle = '#2F4A3A'; x.fillText((o.svc ? o.svc.name : 'Fresh hair') + ' by ' + who, 70, 1690);
      x.font = '32px "DM Mono", monospace'; x.fillStyle = '#3A4A3F'; x.fillText((R.handle || 'North Street, Swords') + (ref ? '  ·  code ' + ref : ''), 70, 1770);
      cv.toBlob(b => res(b), 'image/jpeg', 0.9);
    });
    const save = async () => { const b = await card(); const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = 'botanica-story.jpg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); try { await navigator.clipboard.writeText(capt()); } catch (e) {} };
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-sh]'); if (!b) return;
      event('share', { via: b.dataset.sh });
      if (b.dataset.sh === 'native'){
        const blob = await card(); const file = new File([blob], 'botanica.jpg', { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })){ try { await navigator.share({ files: [file], text: capt() }); } catch (er) {} }
        else if (navigator.share){ try { await navigator.share({ text: capt() }); } catch (er) {} }
        else { await save(); toast('Picture saved and caption copied.'); }
      }
      if (b.dataset.sh === 'ig' || b.dataset.sh === 'tt'){ e.preventDefault(); await save(); toast('Picture saved and caption copied. Open ' + (b.dataset.sh === 'ig' ? 'Instagram and add it to your Story.' : 'TikTok and post it.')); }
    });
  }
  function renderReviews(el, o){
    o = o || {}; if (!el) return 0;
    const list = reviews().filter(r => r.status === 'approved' && r.publish && r.stars).sort((a, b) => a.created < b.created ? 1 : -1).slice(0, o.limit || 6);
    if (!list.length){ el.innerHTML = ''; el.hidden = true; return 0; }
    el.hidden = false;
    el.innerHTML = `<section class="mb-testi" aria-labelledby="mbTestiT"><div class="mb-testi-head"><span class="serif-i">In their words</span><h2 id="mbTestiT">Client reviews</h2><p class="note">Shared by clients who agreed to show them here. Every client is also invited to review us on Google.</p></div>
      <ul>${list.map(r => `<li><p class="mb-testi-stars" aria-label="${r.stars} out of 5 stars">${starsTxt(r.stars)}</p>${r.comment ? `<blockquote>${esc(r.comment)}</blockquote>` : ''}<p class="mb-testi-who">${esc(r.name)}${r.serviceName ? ' · ' + esc(r.serviceName.toLowerCase()) : ''}${r.staffName ? ' with ' + esc(r.staffName) : ''}${r.sample ? ' <span class="mb-sample">demo</span>' : ''}</p></li>`).join('')}</ul></section>`;
    return list.length;
  }

  /* ================= cookie / consent banner (before any popup; no pixels before a choice) ================= */
  const CKEY = 'botanica.consent';
  const consentRead = () => { try { const c = JSON.parse(localStorage.getItem(CKEY)); return c && typeof c.analytics === 'boolean' ? c : null; } catch (e) { return null; } };
  let consentWait = null;
  function consentSave(analytics, marketing){
    const c = { analytics: !!analytics, marketing: !!marketing, ts: Date.now() };
    try { localStorage.setItem(CKEY, JSON.stringify(c)); } catch (e) {}
    emit('consent', { kind: 'analytics', value: c.analytics }); emit('consent', { kind: 'marketing', value: c.marketing });
    if (consentWait){ consentWait(c); consentWait = null; }
    return c;
  }
  function consentBanner(open){
    if ($('.mb-cookie')) return;
    const cur = consentRead() || { analytics: false, marketing: false };
    const b = document.createElement('section');
    b.className = 'mb-cookie'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Cookie and privacy choices');
    b.innerHTML = `<p class="mb-ck-t"><b>Your privacy, your choice.</b> We keep what the site needs to work (your booking, sign-in). With your OK we also count visits to improve the site (analytics) and let ad platforms see that you booked (marketing). <a href="account.html">Your account</a> · Demo: nothing is sent.</p>
      <form class="mb-ck-choose" ${open ? '' : 'hidden'}>
        <label class="check"><input type="checkbox" checked disabled> <span><b>Essential</b> · booking, sign-in, your choices (always on)</span></label>
        <label class="check"><input type="checkbox" name="analytics" ${cur.analytics ? 'checked' : ''}> <span><b>Analytics</b> · count visits and steps, no ads</span></label>
        <label class="check"><input type="checkbox" name="marketing" ${cur.marketing ? 'checked' : ''}> <span><b>Marketing</b> · ad platform pixels (Meta, Google, TikTok…)</span></label>
        <button type="submit" class="mb-ck-btn">Save my choices</button></form>
      <div class="mb-ck-row"><button type="button" class="mb-ck-btn" data-ck="all">Accept all</button><button type="button" class="mb-ck-btn" data-ck="none">Reject non-essential</button><button type="button" class="mb-link" data-ck="choose" aria-expanded="${open ? 'true' : 'false'}">Choose</button></div>`;
    document.body.appendChild(b);
    requestAnimationFrame(() => b.classList.add('on'));
    const done = () => { b.classList.remove('on'); setTimeout(() => b.remove(), RM() ? 0 : 350); };
    b.addEventListener('click', e => {
      const t = e.target.closest('[data-ck]'); if (!t) return;
      if (t.dataset.ck === 'all'){ consentSave(true, true); done(); }
      if (t.dataset.ck === 'none'){ consentSave(false, false); done(); }
      if (t.dataset.ck === 'choose'){ const f = $('.mb-ck-choose', b); f.hidden = !f.hidden; t.setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) $('[name=analytics]', f).focus(); }
    });
    $('.mb-ck-choose', b).addEventListener('submit', e => { e.preventDefault(); const f = e.target; consentSave(f.analytics.checked, f.marketing.checked); done(); });
  }
  function cookieLink(){
    if ($('[data-cookie-settings]')) return;
    const host = $('.foot .cols') || $('footer') || document.body;
    const a = document.createElement('button'); a.type = 'button'; a.className = 'mb-ck-link'; a.dataset.cookieSettings = ''; a.textContent = 'Cookie settings';
    a.addEventListener('click', () => consentBanner(true));
    host.appendChild(a);
  }
  function consentReady(){
    const c = consentRead(); if (c) return Promise.resolve(c);
    consentBanner(false);
    return new Promise(res => { consentWait = res; });
  }

  /* ================= public page boot ================= */
  const NO_POPUP = ['book', 'pay', 'payments', 'vouchers', 'account', 'members', 'tryon', 'learn']; // tryon: the try-on has its own email step (v9)
  /* never over a form (v21): no popup while a field has focus or was typed in, or while a form is on her screen;
     none at all in a visit where a form was sent. The layer's own forms do not count. Shared as BotanicaMember.formBusy() / .formSent() */
  const FIELD = 'input:not([type=hidden]):not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]', OURS = '.mb-layer,.pu-root,.mb-cookie,[role=search]';
  let typed = false;
  const formOf = e => e && e.closest && !e.closest(OURS) ? e.closest('form') : null;
  document.addEventListener('input', e => { if (e.isTrusted !== false && e.target.matches && e.target.matches(FIELD) && !e.target.closest(OURS)) typed = true; }, true);
  document.addEventListener('submit', e => { if (formOf(e.target)) sput('formsent', '1'); }, true);
  const formSent = () => sget('formsent') === '1';
  function formBusy(){
    const a = document.activeElement; if (typed || (a && a.matches && a.matches(FIELD) && !a.closest(OURS))) return true;
    return [...document.forms].some(f => { if (f.closest(OURS) || !f.querySelector(FIELD)) return false; const r = f.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && (!f.checkVisibility || f.checkVisibility({ checkVisibilityCSS: true })); });
  }
  async function initPublic(){
    const page = document.body.dataset.page || '';
    const dash = document.body.classList.contains('dash');
    const v = get('visitor', {}); if (!v.first){ v.first = nowISO(); put('visitor', v); }
    const pv = (+sget('pv') || 0) + 1; sput('pv', String(pv));
    try { await coOnLoad(page); } catch (e) {}
    hookCheckout(page).catch(() => {});
    $$('[data-botanica-reviews]').forEach(el => renderReviews(el, { limit: +el.dataset.limit || 6 }));
    if (!dash){ cookieLink(); await consentReady(); } // the consent banner always comes first; popups are armed only after a choice
    if (dash || NO_POPUP.includes(page) || /\/(book|pay|payments|vouchers|account|members)\.html$/.test(location.pathname)) return;
    if (!window.BotanicaPopups) await loadScript('popups.js').catch(() => {});
    if (sget('shown') === '1' || formSent()) return; // one popup per visit, none after a form was sent
    const c = cfg(), t0 = Date.now();
    let fired = false;
    // never over the colour try-on: wait while it is on her screen or in use (v15)
    const trying = () => { const t = document.getElementById('tryon'); if (!t) return false; if (t.querySelector('[data-open="1"]')) return true; const r = t.getBoundingClientRect(); return r.top < innerHeight * .8 && r.bottom > innerHeight * .2; };
    if (window.BotanicaPopups) return BotanicaPopups.drive({ page, pv, cfg, current, snoozed, trying, openLayer, sput, open: () => LAYER, shown: () => sget('shown') === '1', pending: () => coAll().filter(a => a.status === 'abandoned' && a.popupPending && !a.recovered).pop(), eligibleOffer, reviewCandidates, showSignup, showOffer, showRecover, showReview });
    const fire = fn => { if (fired || LAYER || sget('shown') === '1' || formSent()) return; if (formBusy()){ setTimeout(() => fire(fn), 4000); return; } if (trying()){ setTimeout(() => fire(fn), 15000); return; } if (fn() !== false) fired = true; };
    // 1) recovery after an abandoned checkout (once per abandoned checkout)
    const pend = coAll().filter(a => a.status === 'abandoned' && a.popupPending && !a.recovered).pop();
    if (pend && c.recover.on){ setTimeout(() => fire(() => showRecover(pend)), Math.max(1.5, +c.recover.delaySec || 0) * 1000); return; }
    // 1b) review popup for a signed-in client after a completed visit
    if (c.reviews.on && current()){
      const rc = (await reviewCandidates(current()))[0];
      if (rc){ setTimeout(() => { fire(() => { showReview(rc); }); }, Math.max(2, +c.signup.minDelaySec || 6) * 1000); return; }
    }
    // 2) owner offer: exit intent on desktop, timed on mobile
    const o = await eligibleOffer();
    if (o){
      if (isMobile()) setTimeout(() => fire(() => showOffer(o)), Math.max(2, +o.mobileDelay || 20) * 1000);
      else document.addEventListener('mouseout', e => { if (!e.relatedTarget && e.clientY <= 0 && Date.now() - t0 > 3000) fire(() => showOffer(o)); });
    }
    // 3) sign-up popup after engagement
    if (c.signup.on && !current() && !snoozed('signup')){
      const min = Math.max(pv < 2 ? 30 : 2, +c.signup.minDelaySec || 6) * 1000;
      const ok = () => Date.now() - t0 >= min;
      const go = () => fire(() => showSignup());
      setTimeout(go, Math.max(min, (+c.signup.delaySec || 35) * 1000));
      if (c.signup.secondPage && pv >= 2) setTimeout(go, min);
      const pct = +c.signup.scrollPct || 0;
      if (pct){ const onS = () => { const h = document.documentElement.scrollHeight - innerHeight; if (h > 0 && scrollY / h * 100 >= pct){ removeEventListener('scroll', onS); if (ok()) go(); else setTimeout(go, min - (Date.now() - t0)); } }; addEventListener('scroll', onS, { passive: true }); }
    }
  }

  /* ================= account page ================= */
  async function renderAccount(root){
    const m = current();
    if (!m) return renderSignIn(root);
    root.innerHTML = '<p class="note">Loading your account…</p>';
    const A = await apiReady(), C = await crmReady();
    const [staff, services, bookings] = A ? await Promise.all([A.list('staff'), A.list('services'), A.list('bookings')]) : [[], [], []];
    const staffBy = id => staff.find(s => s.id === id), svcBy = id => services.find(s => s.id === id);
    let met = null, refCfg = null;
    if (C && m.clientId){ try { met = await C.metrics(m.clientId); const tl = await C.tools(); refCfg = tl.state && tl.state.refCfg; } catch (e) {} }
    // perks: a card for each completed visit after joining (max 3, seeded, owner odds)
    if (met && met.done){ met.done.filter(v => v.status === 'done' && v.date >= m.created.slice(0, 10)).slice(-3).forEach(v => completeVisit(m.id, { visitKey: 'visit:' + v.id, date: v.date })); }
    const upcoming = bookings.filter(b => b.clientId === m.clientId && !b.sample && b.date >= today() && (b.status === 'booked' || b.status === 'arrived')).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1);
    const done = met ? met.done.slice().reverse() : [];
    const last = done[0] || null;
    const lastSty = last && staffBy(last.staffId), lastSvc = last && svcBy(last.serviceId);
    const portrait = st => A && st ? A.portrait(st, { size: 'sm', caption: false }) : '';
    const myCodes = get('codes', []).filter(c => c.memberId === m.id);
    const log = get('perklog', []).filter(l => l.memberId === m.id && (l.status === 'won' || l.status === 'none' || l.status === 'budget'));
    const P = cfg().perks, S = cfg().signup;
    const streak = streakOf(done.map(v => v.date));
    const pass = met ? met.passport : [];
    const CM = window.BotanicaColourMemory;
    const code = met && met.profile ? met.profile.code : '';
    const credit = met ? met.credit : 0;
    const shareURL = code ? new URL('book.html?ref=' + encodeURIComponent(code) + '#book', location.href).href : '';
    const shareText = 'I go to Salon Botanica in Swords. Use my code ' + code + ' when you book your first visit: ' + shareURL;
    const sampleTag = x => x && x.sample ? ' <span class="mb-sample">sample</span>' : '';
    const pr = m.prefs || {};
    const rcs = await reviewCandidates(m, { any: true }), myRev = reviews().filter(r => r.memberId === m.id).sort((a, b) => a.created < b.created ? 1 : -1);
    root.innerHTML = `
      <section class="ac-hello">
        <div><span class="mb-eyebrow">Your account</span><h1>Hello, <em>${esc(first(m.name) || 'there')}.</em></h1>
        <p class="note">Signed in with ${esc({ google: 'Google', email: 'email', phone: 'mobile' }[m.method] || m.method)} · ${esc(m.email || m.phone)}${m.sample ? ' · demo profile' : ''}</p></div>
        <div class="ac-hello-act"><a class="btn btn-brass" href="book.html#book">Book a visit</a><button type="button" class="btn btn-line" data-ac="signout">Sign out</button></div>
      </section>
      ${m.clientId ? '' : '<p class="form-msg bad">We could not open your visit history in this browser.</p>'}
      <div class="ac-grid">
        <section class="ac-card ac-last" aria-labelledby="acLastT">
          <h2 id="acLastT">Last time</h2>
          ${last ? `<div class="ac-last-row">${portrait(lastSty)}<div><p class="ac-big">${esc(lastSvc ? lastSvc.name : 'Visit')}</p>
            <p>${esc(fmtDY(last.date))} · with <b>${esc(lastSty ? lastSty.name : 'the team')}</b>${sampleTag(last)}</p>
            ${lastSty && lastSvc ? `<a class="btn btn-ink ac-again" href="book.html?stylist=${encodeURIComponent(lastSty.id)}&service=${encodeURIComponent(lastSvc.id)}#book">Book again with ${esc(lastSty.name)}</a>` : ''}</div></div>`
            : `<p>Nothing yet. Once you’ve been in, you’ll see what you had and who did it.</p><a class="btn btn-ink" href="book.html#book">Book a first appointment</a>`}
        </section>
        <section class="ac-card" aria-labelledby="acUpT"><h2 id="acUpT">Coming up</h2>
          ${upcoming.length ? `<ul class="ac-list">${upcoming.map(b => `<li><b>${esc(fmtD(b.date))} · ${esc(b.start)}</b><span>${esc((svcBy(b.serviceId) || {}).name || '')} with ${esc((staffBy(b.staffId) || {}).name || 'the team')}</span></li>`).join('')}</ul><p class="note">To move a booking, ring 01 559 0783.</p>` : '<p class="note">Nothing booked yet.</p>'}
        </section>
        <section class="ac-card ac-wallet" aria-labelledby="acWalT"><h2 id="acWalT">Rewards wallet</h2>
          <ul class="ac-rewards">
            <li ${S.welcomeOn ? '' : 'hidden'} class="${m.welcome && m.welcome.status === 'used' ? 'used' : ''}"><b>Welcome reward</b><span>${esc((m.welcome && m.welcome.text) || S.welcome)}${m.welcome && m.welcome.status === 'used' ? ' · used' : ' · show this at the desk'}</span></li>
            ${m.birthday ? `<li><b>Birthday treat</b><span>${esc(S.birthday)} · ${esc(MONTHS[+m.birthday.slice(0, 2) - 1] || '')}</span></li>` : ''}
            ${credit ? `<li><b>Credit</b><span>${esc(eur(credit))} from referrals${C ? '' : ''}</span></li>` : ''}
            ${myCodes.map(c => { const o = offerBy(c.offerId); return `<li class="${c.used ? 'used' : ''}"><b>${esc(o ? o.title : 'Offer')}</b><span>Code <code>${esc(c.code)}</code>${c.used ? ' · used' : ''}</span></li>`; }).join('')}
            ${log.filter(l => l.status === 'won' && l.revealed).map(l => `<li class="${l.redeemed ? 'used' : ''}"><b>Surprise perk</b><span>${esc(l.name)}${l.redeemed ? ' · used' : ' · ask at the desk'}</span></li>`).join('')}
          </ul>
          ${log.filter(l => !l.revealed).map(l => perkCard(l)).join('')}
          <p class="mb-fine">Surprise perks are random: after a completed visit there is a set chance of a perk (${P.list.filter(p => p.active !== false).map(p => esc(p.name) + ' ' + (+p.odds) + '%').join(', ')}). The salon sets a monthly budget; when it is used up, cards say "no perk this time". No purchase is needed for the welcome reward.</p>
        </section>
        <section class="ac-card" aria-labelledby="acStT"><h2 id="acStT">Visit rhythm</h2>
          <p>${streak.run ? `<b>${streak.run} visit${streak.run === 1 ? '' : 's'}</b> in a row within ${cfg().streak.weeks} weeks of each other.` : 'Visit every ' + cfg().streak.weeks + ' weeks or so to start a rhythm.'}</p>
          <ul class="ac-badges">${streak.badges.map(b => `<li class="${b.got ? 'got' : ''}"><span class="ac-badge" aria-hidden="true">${b.n}</span>${esc(b.name)}${b.got ? '' : ' <small>(' + b.n + ' in a row)</small>'}</li>`).join('')}</ul>
          <p class="mb-fine">Badges are for fun and carry no prize.</p>
        </section>
        <section class="ac-card cm-card-wide" aria-labelledby="acPpT"><h2 class="cm-h" id="acPpT">My colour</h2>
          ${CM ? CM.accountHTML({ cid: m.clientId, entries: pass, staff, services }) : '<p class="note">Your colour record could not be loaded. Reload the page.</p>'}
          ${pass.length ? `<p class="note">${met && met.profile && met.profile.patchTest ? 'Patch test on file: ' + esc(fmtDY(met.profile.patchTest)) + '.' : 'New colour needs a patch test 48 hours before.'}${met && met.patchDue ? ' A new patch test is due before your next colour.' : ''}</p>` : ''}
        </section>
        <section class="ac-card" aria-labelledby="acRvT"><h2 id="acRvT">Your reviews</h2>
          ${rcs.length ? `<p>How was your visit on ${esc(fmtD(rcs[0].date))}?</p><button type="button" class="dbtn pri" data-ac="review" data-k="${esc(rcs[0].visitKey)}">Rate this visit</button>` : '<p class="note">After each visit you can rate it here.</p>'}
          ${myRev.length ? `<ul class="ac-list">${myRev.slice(0, 4).map(r => `<li><b aria-label="${r.stars} out of 5">${starsTxt(r.stars)}</b><span>${esc(fmtD(r.date))}${r.staffName ? ' · ' + esc(r.staffName) : ''}${r.comment ? ' · “' + esc(r.comment.slice(0, 80)) + '”' : ''}</span></li>`).join('')}</ul>` : ''}
          ${cfg().reviews.googleLink ? `<a class="mb-link" href="${esc(cfg().reviews.googleLink)}" target="_blank" rel="noopener">Review us on Google</a>` : ''}
        </section>
        <section class="ac-card" aria-labelledby="acRfT"><h2 id="acRfT">Refer a friend</h2>
          ${code ? `<div class="mb-code"><span>Your code</span><code>${esc(code)}</code><button type="button" class="dbtn sm" data-ac="copy" data-v="${esc(code)}">Copy</button></div>
            <p class="note">${refCfg ? `Your friend gets ${esc(eur(+refCfg.give))} off their first visit and you get ${esc(eur(+refCfg.get))} credit ${esc(refCfg.rule || '')}.` : 'Give it to a friend who hasn’t been yet.'}</p>
            <div class="mb-row"><button type="button" class="dbtn" data-ac="share">Share</button><a class="dbtn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText)}">WhatsApp</a></div>`
            : '<p class="note">Your referral code appears after your account is linked to the salon diary.</p>'}
        </section>
        <section class="ac-card" aria-labelledby="acHiT"><h2 id="acHiT">Visit history</h2>
          ${done.length ? `<ul class="ac-list">${done.slice(0, 8).map(v => `<li><b>${esc(fmtDY(v.date))}</b><span>${esc((svcBy(v.serviceId) || {}).name || '')} · ${esc((staffBy(v.staffId) || {}).name || '')}${sampleTag(v)}</span></li>`).join('')}</ul>` : '<p class="note">No visits yet.</p>'}
        </section>
        <section class="ac-card ac-prefs" aria-labelledby="acPrT"><h2 id="acPrT">Preferences</h2>
          <form class="mb-prefs" novalidate>
            <fieldset class="checks"><legend>Appointment reminders by</legend>
              ${[['email', 'Email', !!m.email], ['sms', 'SMS', !!m.phone], ['whatsapp', 'WhatsApp', !!m.phone]].map(([v, l, can]) => `<label><input type="radio" name="channel" value="${v}" ${pr.channel === v ? 'checked' : ''} ${can ? '' : 'disabled'}> ${l}${can ? '' : ' <small>(add ' + (v === 'email' ? 'an email' : 'a mobile') + ')</small>'}</label>`).join('')}</fieldset>
            <label class="toggle"><input type="checkbox" name="reminders" ${pr.reminders !== false ? 'checked' : ''}> Send me appointment reminders</label>
            <fieldset class="checks"><legend>News and offers (marketing)</legend>
              <label><input type="checkbox" name="mEmail" ${pr.mEmail ? 'checked' : ''} ${m.email ? '' : 'disabled'}> Email</label>
              <label><input type="checkbox" name="mSms" ${pr.mSms ? 'checked' : ''} ${m.phone ? '' : 'disabled'}> SMS</label>
              <label><input type="checkbox" name="mWhatsapp" ${pr.mWhatsapp ? 'checked' : ''} ${m.phone ? '' : 'disabled'}> WhatsApp</label></fieldset>
            ${birthdayFields('acp-')}
            <div class="mb-row"><button class="dbtn pri" type="submit">Save preferences</button></div>
          </form>
          <p class="mb-fine">Consent: ${m.consent && m.consent.marketing ? 'you agreed to marketing on ' + esc(fmtDY(m.consent.at)) : 'no marketing messages'}. Reminders are service messages and are not marketing.</p>
          <div class="mb-row"><button type="button" class="mb-link" data-ac="export">Download my data</button><button type="button" class="mb-link" data-ac="delete">Delete my account</button></div>
        </section>
      </div>`;
    if (m.birthday){ const bd = $('#acp-bd', root), bm = $('#acp-bm', root); if (bd && bm){ bd.value = String(+m.birthday.slice(3)); bm.value = String(+m.birthday.slice(0, 2)); } }
    $$('.mb-scratch', root).forEach(initScratch);
    if (/^#review/.test(location.hash) && rcs.length && !renderAccount.hashDone){ // link from the post-visit message: account.html#review=<bookingId>
      renderAccount.hashDone = true;
      const k = decodeURIComponent(location.hash.split('=')[1] || ''); const v = rcs.find(x => x.visitKey === k || x.visitKey === 'visit:' + k) || rcs[0];
      setTimeout(() => showReview(v, { manual: true }), 300);
    }
    root.onclick = async e => {
      const b = e.target.closest('[data-ac]'); if (!b) return;
      const a = b.dataset.ac;
      if (a === 'signout'){ signOut(); renderAccount(root); toast('Signed out.'); }
      if (a === 'review'){ const v = rcs.find(x => x.visitKey === b.dataset.k); if (v) showReview(v, { manual: true }); }
      if (a === 'copy'){ try { await navigator.clipboard.writeText(b.dataset.v); } catch (err) {} b.textContent = 'Copied'; }
      if (a === 'share'){ if (navigator.share){ try { await navigator.share({ title: 'Salon Botanica', text: shareText, url: shareURL }); } catch (err) {} } else { try { await navigator.clipboard.writeText(shareText); } catch (err) {} toast('Link copied. Paste it to a friend.'); } }
      if (a === 'export'){ const blob = new Blob([JSON.stringify({ member: m, codes: myCodes, perks: log, salon_record: await myLabels(m), colour_record: CM && m.clientId ? CM.exportFor(m.clientId, pass, { client: true, formula: CM.store().showFormula }) : undefined, exported: nowISO() }, null, 2)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = 'botanica-my-data.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
      if (a === 'delete'){ if (!confirm('Delete your Botanica account in this browser? Your sign-in, preferences and rewards are removed, with our labels and notes about you and your colour photos. The salon keeps its appointment records as the law requires.')) return; saveMembers(members().filter(x => x.id !== m.id)); await myLabels(m, true); if (CM && m.clientId) CM.eraseFor(m.clientId); signOut(); event('member_deleted'); renderAccount(root); toast('Account deleted.'); }
    };
    $('.mb-prefs', root).onsubmit = async e => {
      e.preventDefault(); const f = e.target, fd = new FormData(f);
      const prefs = { channel: fd.get('channel') || pr.channel, reminders: !!fd.get('reminders'), mEmail: !!fd.get('mEmail'), mSms: !!fd.get('mSms'), mWhatsapp: !!fd.get('mWhatsapp') };
      const any = prefs.mEmail || prefs.mSms || prefs.mWhatsapp;
      const patch = { prefs, birthday: readBday(f) || m.birthday };
      if (any !== !!(m.consent && m.consent.marketing)) patch.consent = { marketing: any, at: nowISO(), text: CONSENT_TEXT, source: 'preferences' };
      updateMember(m.id, patch);
      if (A && m.clientId) try { await A.update('clients', m.clientId, { marketing: any }); } catch (err) {}
      toast('Preferences saved.'); renderAccount(root);
    };
  }
  // v14: the salon's labels and notes about this person belong in their download, and go when the account goes (assets/labels.js)
  async function myLabels(m, erase){ const L = window.BotanicaLabels; if (!L || !m.clientId) return undefined; await L.ready(); return erase ? L.eraseFor(m.clientId, { self: true }) : L.exportFor(m.clientId, { self: true }); }
  function perkCard(l){
    const won = l.status === 'won';
    return `<div class="mb-scratch" data-pk="${esc(l.id)}">
      <div class="mb-prize ${won ? 'won' : ''}"><span class="mb-eyebrow">${won ? 'Surprise perk' : 'Thank you'}</span><b>${won ? esc(l.name) : 'No perk this time'}</b><small>${won ? 'Saved in your wallet. Ask at the desk on your next visit.' : 'Thanks for visiting. There is a fresh chance after your next visit.'}</small></div>
      <canvas aria-hidden="true"></canvas>
      <div class="mb-scratch-ui"><span>After your visit on ${esc(fmtD(l.ts.slice(0, 10)))}: a card to reveal</span><button type="button" class="dbtn sm pri" data-reveal>Reveal</button></div></div>`;
  }
  function initScratch(box){
    const cv = $('canvas', box), ui = $('.mb-scratch-ui', box), id = box.dataset.pk;
    const rect = box.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, rect.width * dpr); cv.height = Math.max(1, rect.height * dpr);
    const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2F4A3A'); g.addColorStop(1, '#41604C');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(210,166,90,.55)'; x.lineWidth = 1.2;
    for (let i = 0; i < 9; i++){ const cx = (i * 97) % w, cy = 20 + (i * 53) % Math.max(30, h - 20); x.beginPath(); x.moveTo(cx, cy + 18); x.quadraticCurveTo(cx - 12, cy, cx, cy - 18); x.quadraticCurveTo(cx + 12, cy, cx, cy + 18); x.moveTo(cx, cy + 18); x.lineTo(cx, cy - 14); x.stroke(); }
    x.fillStyle = '#F1EEE6'; x.font = 'italic 26px "Instrument Serif", Georgia, serif'; x.textAlign = 'center'; x.fillText('Botanica', w / 2, h / 2 - 2);
    x.font = '11px "DM Mono", monospace'; x.fillStyle = 'rgba(241,238,230,.8)'; x.fillText('RUB GENTLY OR PRESS REVEAL', w / 2, h / 2 + 20);
    let done = false, moves = 0;
    const finish = () => {
      if (done) return; done = true;
      const log = get('perklog', []); const l = log.find(z => z.id === id); if (l){ l.revealed = true; l.revealedAt = nowISO(); put('perklog', log); }
      box.classList.add('peeled'); ui.hidden = true;
      setTimeout(() => { cv.remove(); }, RM() ? 0 : 700);
    };
    const scratch = e => { if (done) return; const r = cv.getBoundingClientRect(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(e.clientX - r.left, e.clientY - r.top, 20, 0, Math.PI * 2); x.fill(); if (++moves > 28) finish(); };
    let down = false;
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); scratch(e); });
    cv.addEventListener('pointermove', e => { if (down) scratch(e); });
    cv.addEventListener('pointerup', () => { down = false; });
    $('[data-reveal]', box).addEventListener('click', finish);
  }
  async function renderSignIn(root){
    root.innerHTML = `<section class="ac-signin">
      <div class="ac-signin-copy"><h1>We’ll remember your colour.</h1>
        <p>Sign in and you’ll see what you had last time, who did it, and a button to book it again. Your colour notes are here too, so nobody has to guess.</p>
        <ul class="mb-gets"><li>Last visit and stylist</li><li>Upcoming bookings and history</li><li>Your colour notes</li><li>Referral code, credit and rewards</li></ul>
        <div class="ac-demo"><p class="note"><b>Demo:</b> see the account of a sample client with visit history (fictional data).</p><button type="button" class="dbtn" data-ac="sample">Open a sample client's account</button></div></div>
      <div class="ac-card ac-signin-card"><h2>Sign in or join</h2><div class="mb-formbox"></div></div></section>`;
    signupForm($('.mb-formbox', root), { source: 'account', onDone: () => renderAccount(root) });
    $('[data-ac="sample"]', root).onclick = async () => {
      const C = await crmReady(); if (!C){ toast('Sample data is not available.'); return; }
      const t = await C.tools();
      const pickC = t.clients.map(c => t.metrics(c)).filter(x => x.visits >= 2 && x.passport.length && x.client.email).sort((a, b) => b.visits - a.visits)[0];
      if (!pickC) return;
      await upsertMember({ method: 'email', name: pickC.client.name, email: pickC.client.email, marketing: !!pickC.client.marketing, source: 'account', sample: true });
      renderAccount(root);
    };
  }

  /* ================= owner page (members.html) ================= */
  function adminApp(){
    const shell = $('#mbShell'); if (!shell) return;
    if (sessionStorage.getItem('sb-dash') === '1') enter();
    $('#loginForm').addEventListener('submit', e => {
      e.preventDefault(); const p = $('#lgPass');
      if (!p.value){ $('#lgPass-err').textContent = 'Type any password (demo).'; p.focus(); return; }
      sessionStorage.setItem('sb-dash', '1'); enter();
    });
    let CTX = null;
    async function enter(){
      $('#login').hidden = true; shell.hidden = false;
      const A = await apiReady(), C = await crmReady();
      CTX = { A, C, services: A ? await A.list('services') : [], staff: A ? await A.list('staff') : [], clients: A ? await A.list('clients') : [] };
      addEventListener('hashchange', route); route();
    }
    const VIEWS = { overview: 'Overview', signup: 'Sign-up popup', offers: 'Offers', recover: 'Abandoned checkout', perks: 'Surprise perks', reviews: 'Reviews', members: 'Members' };
    function route(){
      const v = (location.hash.slice(1) || 'overview').split('=')[0];
      const view = VIEWS[v] ? v : 'overview';
      $$('.dash-side nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + view ? 'page' : 'false'));
      $('#viewTitle').textContent = VIEWS[view];
      R[view]();
    }
    const kpi = (k, v, s) => `<div class="kpi"><div class="k">${esc(k)}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
    const R = {};
    const view = () => $('#view');
    R.overview = () => {
      const s = stats();
      view().innerHTML = `<div class="kpis">${kpi('Members', s.members, s.byMethod.google + ' Google · ' + s.byMethod.email + ' email · ' + s.byMethod.phone + ' mobile')}${kpi('Marketing consent', s.consent, s.members ? Math.round(s.consent / s.members * 100) + '% of members' : '')}${kpi('Sign-up popup', s.signupPopup.signups + ' / ' + s.signupPopup.shown, 'sign-ups / times shown · ' + s.signupPopup.rate + '%')}${kpi('Recovered checkouts', s.checkout.recovered + ' / ' + s.checkout.abandoned, eur(s.checkout.revenueRecovered) + ' recovered')}</div>
        <section class="panel"><h2>Offers <small>live numbers from this browser</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Offer</th><th>Status</th><th class="num">Shown</th><th class="num">Sign-ups</th><th class="num">Redeemed</th><th class="num">Revenue</th></tr></thead><tbody>
          ${s.offers.map(o => `<tr><td>${esc(o.title)}</td><td><span class="pill st-${o.status === 'active' ? 'approved' : 'pending'}">${esc(o.status)}</span></td><td class="num">${o.shown}</td><td class="num">${o.signups}</td><td class="num">${o.redemptions}</td><td class="num">${eur(o.revenue)}</td></tr>`).join('') || '<tr><td colspan="6" class="note">No offers yet.</td></tr>'}</tbody></table></div></section>
        <section class="panel"><h2>Surprise perks this month</h2><p>${s.perks.won} perks won · ${eur(s.perks.spent)} of ${eur(s.perks.budget)} budget used · ${s.perks.cards} cards dealt</p></section>
        <section class="panel"><h2>For the dashboard</h2><p class="note">Every number on this page comes from <code>window.BotanicaMember.stats()</code>. Add <code>&lt;a href="members.html"&gt;Members &amp; offers&lt;/a&gt;</code> to the dashboard nav.</p></section>`;
    };
    /* v20: popups are changed in one place, popups.html. Here: what is on now, the results, and the way there. */
    const popHome = (id, label) => `<p><a class="dbtn pri" href="popups.html#edit/${id}">${label}</a></p>`;
    R.signup = () => {
      const s = cfg().signup;
      view().innerHTML = `<section class="panel"><h2>Sign-up popup <small>shown once per visit, never on booking or payment pages</small></h2>
        <p><b>${s.on ? 'On' : 'Off'}.</b> ${s.welcomeOn && s.welcome ? 'New members get: ' + esc(s.welcome) + '.' : 'No welcome reward.'}${s.birthday ? ' Birthday treat: ' + esc(s.birthday) + '.' : ''}</p>
        ${popHome('signup', 'Change the sign-up popup')}
        <p class="note">Words, picture, timing, the welcome reward and the birthday treat are all changed there. The reward and treat are samples: set what the salon really offers before going live.</p></section>`;
      view().onclick = null;
    };
    /* v20: offers are made and changed in one place, offers.html. Here: the results and the code check only. */
    R.offers = () => {
      const s = stats(), os = offers(), st = id => s.offers.find(x => x.id === id) || {};
      view().innerHTML = `<div class="mb-row" style="margin-bottom:14px"><a class="dbtn pri" href="offers.html#offers">See and change offers</a></div>
        <section class="panel"><h2>How offers are doing <small>numbers only; words, dates and codes are changed in Offers</small></h2><div class="tbl-wrap"><table class="tbl mb-offers"><thead><tr><th>Offer</th><th>Who</th><th>Dates</th><th>Code</th><th class="num">Cap</th><th class="num">Shown</th><th class="num">Sign-ups</th><th class="num">Redeemed</th><th class="num">Revenue</th><th>Status</th></tr></thead><tbody>
        ${os.map(o => `<tr data-id="${esc(o.id)}"><td><b>${esc(o.title)}</b><br><small class="note">${esc(offerLabel(o))}${o.sample ? ' · sample' : ''}</small></td><td>${esc({ new: 'New visitors', signed: 'Signed-in', lapsed: 'Lapsed 8+ weeks', everyone: 'Everyone' }[o.target])}</td><td class="num" style="text-align:left">${esc(o.start || '')} → ${esc(o.end || '')}</td>
          <td>${o.codeMode === 'single' ? 'One per client <small class="note">(' + get('codes', []).filter(c => c.offerId === o.id).length + ' issued)</small>' : '<code>' + esc(o.code) + '</code>'}</td><td class="num">${o.cap || '∞'}</td><td class="num">${st(o.id).shown || 0}</td><td class="num">${st(o.id).signups || 0}</td><td class="num">${st(o.id).redemptions || 0}</td><td class="num">${eur(st(o.id).revenue || 0)}</td>
          <td><span class="pill st-${o.status === 'active' ? 'approved' : 'pending'}">${esc(o.status)}</span></td></tr>`).join('') || '<tr><td colspan="10" class="note">No offers yet.</td></tr>'}
        </tbody></table></div></section>
        <section class="panel"><h2>Check a code <small>the same check the booking page runs</small></h2><form class="form" id="vcForm2" novalidate><div class="field"><label for="vcCode">Code</label><input id="vcCode" autocomplete="off"></div><div class="field"><label for="vcSvc">Service</label><select id="vcSvc"><option value="">Any</option>${CTX.services.filter(x => x.bookable).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div class="full"><button class="dbtn" type="submit">Check</button> <span id="vcOut" class="note" role="status"></span></div></form></section>`;
      view().onclick = null;
      $('#vcForm2').onsubmit = async e => { e.preventDefault(); const r = await validateCode($('#vcCode').value, { serviceId: $('#vcSvc').value }); $('#vcOut').textContent = r.ok ? 'Valid: ' + r.label + (r.discount ? ' (' + eur(r.discount) + ' off ' + eur(r.price) + ')' : '') : r.reason; };
    };
    R.recover = () => {
      const c = cfg(), s = stats().checkout, co = coAll().slice().reverse().slice(0, 30);
      view().innerHTML = `<div class="kpis">${kpi('Started', s.started, 'reached details or payment')}${kpi('Abandoned', s.abandoned, s.started ? Math.round(s.abandoned / s.started * 100) + '% of started' : '')}${kpi('Recovered', s.recovered, 'finished within 7 days')}${kpi('Revenue recovered', eur(s.revenueRecovered), s.recoverShown + ' reminders shown on the site')}</div>
        <section class="panel"><h2>"Came back" popup <small>after a visitor left the booking details, deposit or voucher payment</small></h2>
        <p><b>${c.recover.on ? 'On' : 'Off'}.</b> ${(o => o ? 'It includes the offer "' + esc(o.title) + '".' : 'No offer in it, just the way back.')(offers().find(o => o.id === c.recover.offerId))}</p>
        ${popHome('recover', 'Change the unfinished-booking popup')}
        <p class="note">Members who joined with a mobile number and agreed to marketing also get a ready WhatsApp message in <a href="notify.html">Notifications</a> (trigger "Abandoned booking / checkout"), waiting for your approval. Email members get an email draft. Nothing is sent by itself.</p></section>
        <section class="panel"><h2>Recent checkouts</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Started</th><th>What</th><th>Status</th><th>Member</th><th>WhatsApp/email draft</th><th class="num">Recovered</th></tr></thead><tbody>
          ${co.map(a => { const m = a.memberId ? memberBy(a.memberId) : a.memberHint ? memberBy(a.memberHint) : null; return `<tr><td class="num" style="text-align:left">${esc(a.started.slice(0, 16).replace('T', ' '))}</td><td>${esc(a.kind)}</td><td><span class="pill st-${a.recovered ? 'approved' : a.status === 'abandoned' ? 'cancelled' : a.status === 'done' ? 'done' : 'pending'}">${a.recovered ? 'recovered' : esc(a.status)}</span></td><td>${m ? esc(m.name || m.email || m.phone) : '<span class="note">visitor</span>'}</td><td>${a.notify ? esc(a.notify.ch) + (a.notify.code ? ' · ' + esc(a.notify.code) : '') : '<span class="note">none (no member with consent)</span>'}</td><td class="num">${a.recovered ? eur(a.recoveredRevenue || 0) : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="note">No checkouts yet.</td></tr>'}</tbody></table></div></section>`;
    };
    R.perks = () => {
      const c = cfg(), P = c.perks, s = stats().perks, log = get('perklog', []).slice().reverse().slice(0, 40), ms = members();
      const tot = P.list.filter(p => p.active !== false).reduce((a, p) => a + (+p.odds || 0), 0);
      view().innerHTML = `<div class="kpis">${kpi('Perks won (month)', s.won, s.cards + ' cards dealt')}${kpi('Budget used', eur(s.spent), 'of ' + eur(s.budget))}${kpi('Chance of a perk', tot + '%', 'per completed visit')}${kpi('Cooldown', P.cooldownDays + ' days', 'per client after a win')}</div>
        <section class="panel"><h2>Perks and odds <small>what clients can win after a completed visit</small></h2>
          <p><b>${P.on ? 'On' : 'Off'}.</b> ${P.list.filter(p => p.active !== false).map(p => esc(p.name) + ' ' + (+p.odds) + '%').join(', ') || 'No perk is switched on'}.</p>
          <p><a class="dbtn pri" href="offers.html#rewards">Change rewards, odds and budget</a></p>
        <form id="pkForm" novalidate>
          <div class="form" style="margin-top:12px">
            <div class="field"><label for="pkWeeks">Rhythm badge: visit every (weeks)</label><input id="pkWeeks" type="number" min="2" max="26" value="${c.streak.weeks}"></div>
            <div class="field"><label for="pkSeed">Random seed</label><input id="pkSeed" value="${esc(P.seed)}"><span class="hint">Same seed + same visit = same result, so results can be checked.</span></div>
          </div>
          <div class="mb-row" style="margin-top:12px"><button class="dbtn pri" type="submit">Save</button><button type="button" class="dbtn" data-act="odds">Odds check (1,000 seeded visits)</button></div>
          <p class="note" id="pkOddsOut" role="status"></p>
        </form>
        <p class="note">Clients see the odds and the budget rule in their account. Odds total ${tot}%: the rest of the time the card says "No perk this time". No countdowns, no fake scarcity.</p></section>
        <section class="panel"><h2>Simulate a completed visit / check-in</h2><form class="form" id="simForm" novalidate><div class="field"><label for="simM">Member</label><select id="simM">${ms.map(m => `<option value="${esc(m.id)}">${esc(m.name || m.email || m.phone)}</option>`).join('') || '<option value="">No members yet</option>'}</select></div><div class="field"><label for="simD">Visit date</label><input id="simD" type="date" value="${today()}"></div><div class="field"><label for="simS">Stylist</label><select id="simS">${CTX.staff.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label for="simV">Service</label><select id="simV">${CTX.services.filter(x => x.bookable).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div class="full"><button class="dbtn pri" type="submit" ${ms.length ? '' : 'disabled'}>Complete visit</button> <span class="note" id="simOut" role="status"></span></div></form></section>
        <section class="panel"><h2>Log</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Member</th><th>Result</th><th class="num">Roll</th><th class="num">Cost</th><th>Status</th><th></th></tr></thead><tbody>
          ${log.map(l => { const m = memberBy(l.memberId); return `<tr data-id="${esc(l.id)}"><td class="num" style="text-align:left">${esc(l.ts.slice(0, 10))}</td><td>${esc(m ? m.name || m.email || m.phone : '(deleted)')}</td><td>${l.status === 'won' ? esc(l.name) : esc({ none: 'No perk', budget: 'No perk (budget used)', cooldown: 'No card (cooldown)', off: 'No card (perks off)' }[l.status] || l.status)}</td><td class="num">${(+l.roll).toFixed(1)}</td><td class="num">${l.cost ? eur(l.cost) : ''}</td><td>${l.revealed ? 'revealed' : 'waiting'}${l.redeemed ? ' · used' : ''}</td><td>${l.status === 'won' && !l.redeemed ? '<button class="dbtn sm" data-act="redeem">Mark used</button>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="note">No visits yet.</td></tr>'}</tbody></table></div></section>`;
      const savePk = () => { const c2 = cfg(); c2.perks.seed = $('#pkSeed').value.trim() || 'botanica'; c2.streak.weeks = Math.max(2, +$('#pkWeeks').value || 6); saveCfg(c2); return true; };
      $('#pkForm').onsubmit = e => { e.preventDefault(); if (savePk()){ toast('Perks saved.'); R.perks(); } };
      view().onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'odds'){ if (!savePk()) return; const r = simulateOdds(1000, $('#pkSeed').value.trim() + ':check', 1e9); const r2b = simulateOdds(1000, $('#pkSeed').value.trim() + ':check'); $('#pkOddsOut').textContent = 'Without a budget: ' + r.won / 10 + '% won (set: ' + r.expectedWinPct + '%) · ' + cfg().perks.list.map(p => p.name + ' ' + (r.by[p.id] / 10) + '%').join(', ') + '. With your budget of ' + eur(cfg().perks.budget) + ' over the same 1,000 visits: ' + r2b.won + ' perks, ' + eur(r2b.spent) + ' spent, ' + r2b.budget + ' stopped by the budget.'; }
        if (b.dataset.act === 'redeem'){ const log2 = get('perklog', []); const l = log2.find(x => x.id === b.closest('tr').dataset.id); if (l){ l.redeemed = true; put('perklog', log2); } R.perks(); }
      };
      $('#simForm').onsubmit = e => { e.preventDefault(); const id = $('#simM').value; if (!id) return; const r = completeVisit(id, { visitKey: 'checkin:' + $('#simD').value + ':' + uid('v'), date: $('#simD').value, staffId: $('#simS').value, serviceId: $('#simV').value }); $('#simOut').textContent = r.status === 'won' ? 'Won: ' + r.name + '. The card waits in their account.' : { none: 'No perk this time (card in their account).', budget: 'Would have won ' + r.name + ', but the monthly budget is used.', cooldown: 'No card: this client won within the cooldown.', off: 'Perks are off.' }[r.status]; setTimeout(R.perks, 1400); };
    };
    R.reviews = () => {
      const c = cfg(), RV = c.reviews, s = reviewStats(), rs = reviews().slice().sort((a, b) => a.created < b.created ? 1 : -1);
      view().innerHTML = `<div class="kpis">${kpi('Reviews', s.count, 'average ' + (s.avg || '–') + ' / 5')}${kpi('On the website', s.public, s.waiting + ' waiting for you')}${kpi('Private notes', s.private, 'from lower ratings')}${kpi('Google clicks', s.googleClicks, 'everyone is offered Google')}</div>
        <section class="panel"><h2>Review popup</h2>
          <p><b>${RV.on ? 'On' : 'Off'}.</b> ${RV.on ? 'Signed-in clients are asked ' + (+RV.delayHours) + ' hours after a visit.' : 'Nobody is asked to rate a visit.'} ${RV.googleLink ? 'Your Google review link is in place.' : 'Your Google review link is still missing.'}</p>
          ${popHome('review', 'Change the review popup')}
          <p class="note">Link for your post-visit message: <code>account.html#review=&lt;booking id&gt;</code> (members) — Notifications uses it automatically for members. The website block: <code>&lt;div data-botanica-reviews&gt;&lt;/div&gt;</code> or <code>BotanicaMember.renderReviews(el)</code>.</p></section>
        <section class="panel"><h2>By stylist</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stylist</th><th class="num">Reviews</th><th class="num">Average</th></tr></thead><tbody>${s.byStylist.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.count}</td><td class="num">${x.avg}</td></tr>`).join('') || '<tr><td colspan="3" class="note">No reviews yet.</td></tr>'}</tbody></table></div></section>
        <section class="panel"><h2>All reviews <small>only approved reviews with the client's consent appear on the website</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Client</th><th>Visit</th><th>Stars</th><th>Comment / tags</th><th>Private note</th><th>Consent to publish</th><th>Website</th></tr></thead><tbody>
          ${rs.map(r => `<tr data-id="${esc(r.id)}"><td class="num" style="text-align:left">${esc(r.created.slice(0, 10))}</td><td>${esc(r.name)}</td><td>${esc(r.serviceName || '')}<br><small class="note">${esc(r.staffName || '')}</small></td><td>${starsTxt(r.stars)}</td><td>${esc(r.comment || '')}${r.tags.length ? '<br><small class="note">' + esc(r.tags.join(', ')) + '</small>' : ''}</td><td>${esc(r.privateNote || '')}</td><td>${r.publish ? 'yes' : 'no'}</td>
            <td style="white-space:nowrap"><span class="pill st-${r.status === 'approved' ? 'approved' : r.status === 'hidden' ? 'cancelled' : 'pending'}">${esc(r.status)}</span> ${r.publish ? `<button class="dbtn sm" data-act="${r.status === 'approved' ? 'hide' : 'approve'}">${r.status === 'approved' ? 'Hide' : 'Show on site'}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="note">No reviews yet.</td></tr>'}
        </tbody></table></div></section>
        <section class="panel"><h2>Website preview</h2><div id="rvPrev"></div><p class="note" id="rvPrevNote"></p></section>`;
      if (!renderReviews($('#rvPrev'))) $('#rvPrevNote').textContent = 'Nothing public yet. Approve a review the client agreed to publish.';
      view().onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; const all = reviews(); const r = all.find(x => x.id === b.closest('tr').dataset.id); if (!r) return; r.status = b.dataset.act === 'approve' ? 'approved' : 'hidden'; saveReviews(all); toast(r.status === 'approved' ? 'Shown on the website.' : 'Hidden from the website.'); R.reviews(); };
    };
    R.members = () => {
      const ms = members().slice().sort((a, b) => a.created < b.created ? 1 : -1);
      view().innerHTML = `<div class="mb-row" style="margin-bottom:14px"><button class="dbtn pri" type="button" data-act="csv">Export CSV</button><span class="note">${ms.length} members · ${ms.filter(m => m.consent && m.consent.marketing).length} with marketing consent</span></div>
        <section class="panel"><h2>Members</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email / mobile</th><th>Signed up with</th><th>Marketing</th><th>Birthday</th><th>Last visit</th><th>Joined</th><th>Source</th><th></th></tr></thead><tbody id="mbRows">
        ${ms.map(m => `<tr data-id="${esc(m.id)}"><td>${esc(m.name || '')}${m.sample ? ' <span class="mb-sample">demo</span>' : ''}</td><td>${esc(m.email || '')}${m.email && m.phone ? '<br>' : ''}${esc(m.phone || '')}</td><td><span class="pill st-booked">${esc({ google: 'Google', email: 'Email', phone: 'Mobile' }[m.method] || m.method)}</span></td><td>${m.consent && m.consent.marketing ? '<span class="pill st-approved">yes</span> <small class="note">' + esc(m.consent.at.slice(0, 10)) + '</small>' : '<span class="pill st-pending">no</span>'}</td><td>${m.birthday ? esc(MONTHS[+m.birthday.slice(0, 2) - 1] + ' ' + (+m.birthday.slice(3))) : ''}</td><td class="lv">…</td><td>${esc(m.created.slice(0, 10))}</td><td>${esc(m.source || '')}${m.tryon ? '<br><small class="note">' + esc(m.tryon.profile) + '</small>' : ''}</td><td><button class="dbtn sm warn" data-act="rm">Remove</button></td></tr>`).join('') || '<tr><td colspan="9" class="note">No members yet. They appear when someone joins from the popup or the account page.</td></tr>'}
        </tbody></table></div></section>`;
      (async () => { for (const m of ms){ const td = $(`tr[data-id="${m.id}"] .lv`); if (!td) continue; const vf = await visitFacts(m.clientId); td.textContent = vf.last ? fmtDY(vf.last) : 'none yet'; } })();
      view().onclick = async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'rm'){ if (!confirm('Remove this member? Their sign-in and rewards are deleted; the client stays in the diary.')) return; saveMembers(members().filter(x => x.id !== b.closest('tr').dataset.id)); R.members(); }
        if (b.dataset.act === 'csv'){
          const rows = [['name', 'email', 'phone', 'method', 'marketing_consent', 'consent_at', 'birthday', 'last_visit', 'joined', 'source', 'client_id']];
          for (const m of ms){ const vf = await visitFacts(m.clientId); rows.push([m.name, m.email, m.phone, m.method, m.consent && m.consent.marketing ? 'yes' : 'no', m.consent ? m.consent.at : '', m.birthday, vf.last || '', m.created, m.source, m.clientId]); }
          const csv = rows.map(r => r.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
          const u = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); const l = document.createElement('a'); l.href = u; l.download = 'botanica-members-' + today() + '.csv'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
          toast('CSV downloaded.');
        }
      };
    };
    shell.addEventListener('click', e => {
      const b = e.target.closest('[data-act="logout"],[data-act="reset"]'); if (!b) return;
      if (b.dataset.act === 'logout'){ sessionStorage.removeItem('sb-dash'); location.reload(); }
      if (b.dataset.act === 'reset'){ if (!confirm('Reset the members demo data (members, offers, codes, perks, stats)?')) return; Object.keys(localStorage).filter(k => k.startsWith(KP)).forEach(k => localStorage.removeItem(k)); toast('Members demo data reset.'); route(); }
    });
  }

  /* ================= export + boot ================= */
  window.BotanicaMember = { formBusy, formSent,
    version: 1, validateCode, redeemCode, stats, current, signOut, checkEmail, checkPhone, completeVisit, simulateOdds, streakOf,
    consent: consentRead, setConsent: consentSave, openConsent: () => consentBanner(true),
    offers, cfg, saveCfg, members, eligibleOffer, showSignup, showOffer, issueCode, coAll, renderReviews, reviews, showReview, reviewCandidates,
    signUp: upsertMember, googleSignIn, updateMember, findMember, // v9 try-on (tryon2.js): additive
    _test: { perkRoll, upsertMember, coStart, coDone, coAbandon }
  };
  function boot(){
    const page = document.body.dataset.page || '';
    if (!$('link[href$="member.css"]')){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ASSETS + 'member.css'; document.head.appendChild(l); }
    if (page === 'account'){ const r = $('#acct'); if (r) renderAccount(r); cookieLink(); if (!consentRead()) consentBanner(false); hookCheckout(page).catch(() => {}); coOnLoad(page).catch(() => {}); return; }
    if (page === 'members'){ adminApp(); return; }
    initPublic().catch(e => console.warn('member init', e));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
