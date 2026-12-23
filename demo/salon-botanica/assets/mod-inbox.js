/* Salon Botanica v5: social inbox + content studio (demo).
   One place for Instagram, Facebook, WhatsApp, TikTok, Google Business and email threads, plus the content calendar.
   Data lives in localStorage under "botanica.inbox.*" (threads, posts, interactions, attrib, templates, settings, handles).
   The CRM module reads "botanica.inbox.interactions": [{ clientId|handle, channel, type: dm|comment|like|mention|review, ts }].
   Nothing is sent, posted or connected. Every reply goes through window.BotanicaSocial (connect-social.js): account, 24-hour window, limits, approval, outbox.
   AI drafts come from window.BotanicaAI when present.
   Loaded on book.html (tracking only), the same file captures ?utm_campaign / ?ref and links a booking to the post that led to it. */
(function(){
  'use strict';
  const NS = 'botanica.inbox.';
  const VERSION = 2;
  const PAGE = document.body ? document.body.dataset.page : '';
  const ls = {
    get(k, d){ try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v){ try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k){ try { localStorage.removeItem(NS + k); } catch (e) {} }
  };
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const uid = p => (p || 'x') + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

  /* ---------------- attribution (runs on any page that loads this file) ---------------- */
  function trackLanding(){
    try {
      const q = new URLSearchParams(location.search);
      const camp = q.get('utm_campaign'), ref = q.get('ref');
      if (camp || ref) ls.set('landing', { campaign: camp || '', source: q.get('utm_source') || '', medium: q.get('utm_medium') || '', ref: ref || '', ts: Date.now() });
    } catch (e) {}
    let tries = 0;
    (function wrap(){
      const A = window.SBAPI;
      if (!A || typeof A.createBooking !== 'function'){ if (tries++ < 50) setTimeout(wrap, 100); return; }
      if (A.__ibWrapped) return;
      const orig = A.createBooking; A.__ibWrapped = true;
      A.createBooking = async function(){
        const r = await orig.apply(this, arguments);
        try {
          const L = ls.get('landing', null);
          if (L && r && Date.now() - L.ts < 30 * DAY){
            const list = ls.get('attrib', []);
            list.push({ id: uid('at'), campaign: L.campaign, ref: L.ref, source: L.source, medium: L.medium, via: L.ref && !L.campaign ? 'ref' : 'utm', bookingId: r.id, clientId: r.clientId || '', serviceId: r.serviceId || '', price: r.price == null ? 0 : r.price, ts: Date.now(), live: true });
            ls.set('attrib', list); ls.del('landing');
          }
        } catch (e) {}
        return r;
      };
    })();
  }
  trackLanding();
  if (PAGE !== 'inbox' && PAGE !== 'content') return;

  /* ---------------- helpers ---------------- */
  const api = window.SBAPI;
  const SOC = window.BotanicaSocial || null; // only on inbox.html
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $('#view'), tools = $('#viewTools'), title = $('#viewTitle'), modal = $('#modal');
  if (!api){ view.innerHTML = '<p class="ib-banner">The data layer (assets/api.js) did not load.</p>'; return; }
  const U = api.util, esc = U.esc;
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2800); };
  const fmtDur = ms => { const m = Math.round(Math.abs(ms) / MIN); if (m < 60) return m + 'm'; const h = Math.floor(m / 60); if (h < 48) return h + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : ''); return Math.round(h / 24) + 'd'; };
  const ago = ts => { const d = Date.now() - ts; if (d < MIN) return 'now'; if (d < HOUR) return Math.floor(d / MIN) + 'm'; if (d < DAY) return Math.floor(d / HOUR) + 'h'; return Math.floor(d / DAY) + 'd'; };
  const fmtStamp = ts => new Date(ts).toLocaleString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const first = n => String(n || '').trim().split(/\s+/)[0] || '';
  const rng = seed => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const SALON = { phone: '01 559 0783', email: 'salonbotanica.es@gmail.com', address: "Saint Fintan's, Unit 6, North Street, Swords, Co. Dublin, K67 FP63", name: 'Salon Botanica' }; // from the public site (book.html footer)

  const CH = {
    ig: { name: 'Instagram', icon: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>' },
    fb: { name: 'Facebook', icon: '<path d="M14 8.5h2V5.5h-2.2c-2 0-3.3 1.3-3.3 3.3V11H8.3v3h2.2v6h3v-6h2.2l.5-3h-2.7V9.2c0-.5.2-.7.5-.7z"/>' },
    wa: { name: 'WhatsApp', icon: '<path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18z"/><path d="M9.6 9.6c.5 2 2.4 3.9 4.8 4.8"/>' },
    tt: { name: 'TikTok', icon: '<path d="M14 4v10.2a3 3 0 1 1-3-3"/><path d="M14 4c.4 2.2 1.9 3.6 4 3.8"/>' },
    gbp: { name: 'Google Business', icon: '<path d="M12 21s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z"/><circle cx="12" cy="11" r="2.2"/>' },
    mail: { name: 'Email', icon: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>' }
  };
  const KIND = { dm: 'Direct message', comment: 'Comment', review: 'Review', qa: 'Q&A', email: 'Email', mention: 'Story mention' };
  const chIcon = (c, sm) => `<span class="chi ch-${c}${sm ? ' sm' : ''}" title="${esc(CH[c].name)}"><svg viewBox="0 0 24 24" aria-hidden="true">${CH[c].icon}</svg></span><span class="sr">${esc(CH[c].name)}</span>`;
  const kindLabel = t => (t.channel === 'fb' && t.kind === 'dm') ? 'Messenger' : (t.channel === 'wa' ? 'WhatsApp message' : (KIND[t.kind] || t.kind));

  /* ---------------- state ---------------- */
  const S = { D: null, threads: [], posts: [], interactions: [], templates: [], attrib: [], handles: {}, settings: null, crm: false };
  const saveT = () => ls.set('threads', S.threads), saveP = () => ls.set('posts', S.posts), saveI = () => ls.set('interactions', S.interactions),
    saveTpl = () => ls.set('templates', S.templates), saveA = () => ls.set('attrib', S.attrib), saveH = () => ls.set('handles', S.handles), saveS = () => ls.set('settings', S.settings);
  // threads of accounts that are connected (or kept to read after a disconnect)
  const live = () => SOC ? S.threads.filter(SOC.visible) : S.threads;
  const giveAccounts = () => { if (!SOC) return; let ch = false; S.threads.forEach(t => { if (!t.account){ t.account = SOC.defaultAccount(t.channel); ch = true; } }); const n = S.threads.length; S.threads = S.threads.filter(t => !(t.sample && t.kind === 'qa')); /* Google closed Q&A in November 2025 */ if (ch || n !== S.threads.length) saveT(); };
  const clientBy = id => S.D.clients.find(c => c.id === id);
  const staffBy = id => S.D.staff.find(s => s.id === id);
  const svcBy = id => S.D.services.find(s => s.id === id);
  const CATS = { colour: 'Colour', balayage: 'Balayage and highlights', cutting: 'Cutting', styling: 'Styling', treatments: 'Treatments' };
  const DEF_SVC = { colour: 'col-tint-bd', balayage: 'bal-bot-full-bd', cutting: 'cut-wcb', styling: 'sty-bd-long', treatments: 'tr-gloss' };

  /* ---------------- client facts (last visit, favourite stylist, spend) ---------------- */
  let FACTS = null;
  function buildFacts(){
    FACTS = { by: {}, p80: 0 };
    const t = U.today();
    S.D.bookings.forEach(b => {
      if (b.status === 'cancelled' || b.status === 'no-show') return;
      const f = FACTS.by[b.clientId] || (FACTS.by[b.clientId] = { visits: 0, spend: 0, last: null, next: null, staff: {}, lastSvc: null });
      if (b.date < t || b.status === 'done'){
        f.visits++; f.spend += b.price || 0;
        if (!f.last || b.date > f.last.date){ f.last = b; f.lastSvc = b.serviceId; }
      } else if (!f.next || b.date < f.next.date) f.next = b;
      f.staff[b.staffId] = (f.staff[b.staffId] || 0) + 1;
    });
    const sp = Object.values(FACTS.by).map(f => f.spend).sort((a, b) => a - b);
    FACTS.p80 = sp.length ? sp[Math.floor(sp.length * 0.8)] : 0;
  }
  function factsOf(clientId){
    const f = FACTS.by[clientId]; if (!f) return { visits: 0, spend: 0, last: null, next: null, fav: null, lastSvc: null };
    const fav = Object.entries(f.staff).sort((a, b) => b[1] - a[1])[0];
    return { visits: f.visits, spend: f.spend, last: f.last, next: f.next, fav: fav ? fav[0] : null, lastSvc: f.lastSvc };
  }
  const isVip = (client, t) => !!(t && t.vip) || !!(client && (S.settings.vips || []).includes(client.id)) || !!(client && FACTS.by[client.id] && FACTS.p80 > 0 && FACTS.by[client.id].spend >= FACTS.p80);

  /* ---------------- matching a thread to a client ---------------- */
  const digits = s => String(s || '').replace(/\D/g, '');
  function matchClient(t){
    if (t.clientId){ const c = clientBy(t.clientId); if (c) return { client: c, by: 'linked by hand' }; }
    const hk = t.channel + ':' + String(t.handle || '').toLowerCase();
    if (t.handle && S.handles[hk]){ const c = clientBy(S.handles[hk]); if (c) return { client: c, by: 'handle ' + t.handle }; }
    if (t.email){ const e = t.email.toLowerCase(); const c = S.D.clients.find(x => x.email && x.email.toLowerCase() === e); if (c) return { client: c, by: 'email' }; }
    if (t.phone){ const p = digits(t.phone).slice(-9); const c = p && S.D.clients.find(x => digits(x.phone).slice(-9) === p); if (c) return { client: c, by: 'phone' }; }
    return { client: null, by: '', maybe: guess(t) };
  }
  function guess(t){
    const nm = String(t.name || '').toLowerCase().replace(/[^a-zà-ž .]/g, '').trim(); if (!nm) return null;
    const [f, l] = nm.split(/\s+/);
    if (!l) return null;
    return S.D.clients.find(c => { const [cf, ...cl] = c.name.toLowerCase().split(/\s+/); return cf === f && cl.join(' ').startsWith(l.replace('.', '')); }) || null;
  }

  /* ---------------- AI (BotanicaAI.run, checked at call time; template fallback below) ---------------- */
  async function callAI(task, input, clientId){
    const A = window.BotanicaAI;
    if (!A || typeof A.run !== 'function') return { absent: true };
    try {
      if (typeof A.canUse === 'function'){ const g = A.canUse(task, clientId); if (g && g.ok === false) return { blocked: g.reason || 'AI limit reached' }; }
      const r = await A.run(task, input, { clientId: clientId || undefined });
      const text = typeof r === 'string' ? r : (r && (r.text || r.reply || r.caption)) || '';
      return text ? { text: String(text), demo: !!(r && r.demo), raw: r } : { blocked: 'The AI returned nothing' };
    } catch (e) { return { blocked: (e && e.message) || 'AI call failed' }; }
  }

  /* ---------------- price, booking links, next free times ---------------- */
  function catOfText(s){
    s = String(s || '').toLowerCase();
    if (/balayage|blonde|highlight|face.?fram|lived.?in|t-bar|foil/.test(s)) return 'balayage';
    if (/root|tint|toner|colou?r|gloss|grey|gray|correction/.test(s)) return 'colour';
    if (/cut|trim|restyle|fringe|bob|layers|haircut/.test(s)) return 'cutting';
    if (/blow ?dry|curl|upstyle|updo|wedding|bridal|formal|graduation|ghd|style/.test(s)) return 'styling';
    if (/olaplex|treatment|mask|repair|detox/.test(s)) return 'treatments';
    return null;
  }
  function priceLine(catOrSvc){
    const s = svcBy(catOrSvc);
    if (s) return s.price == null ? s.name + ': price on request' : s.name + ' is from ' + U.money(s.price);
    if (!CATS[catOrSvc]) return '';
    const ps = S.D.services.filter(x => x.cat === catOrSvc && x.price != null && x.bookable !== false).map(x => x.price);
    if (!ps.length) return '';
    return CATS[catOrSvc] + ' services start from ' + U.money(Math.min(...ps)) + ' and go up to ' + U.money(Math.max(...ps)) + ' depending on length and finish';
  }
  function bookLink(stylistId, serviceOrCat, abs){
    const p = new URLSearchParams();
    if (stylistId && stylistId !== 'any' && staffBy(stylistId)) p.set('stylist', stylistId);
    if (serviceOrCat) p.set('service', serviceOrCat);
    const rel = 'book.html' + (p.toString() ? '?' + p : '');
    return abs === false ? rel : new URL(rel, location.href).href;
  }
  async function nextFree(stylistId, serviceOrCat, n){
    n = n || 3;
    const sid = svcBy(serviceOrCat) ? serviceOrCat : (DEF_SVC[serviceOrCat] || DEF_SVC.styling);
    const svc = svcBy(sid); const who = staffBy(stylistId);
    const staff = (who && who.cats.includes(svc.cat)) ? who.id : 'any';
    const out = []; let d = U.today();
    for (let i = 0; i < 21 && out.length < n; i++, d = U.addDays(d, 1)){
      let slots = []; try { slots = await api.availability(sid, staff, d); } catch (e) { break; }
      if (!slots.length) continue;
      const pick = slots.filter((_, k) => k % Math.max(1, Math.floor(slots.length / 2)) === 0).slice(0, 2);
      pick.forEach(s => { if (out.length < n) out.push(U.fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }) + ' at ' + s.time); });
    }
    return { text: out.join(', '), staffName: staff === 'any' ? '' : staffBy(staff).name };
  }

  /* ---------------- intents and fallback reply drafts ---------------- */
  function intentOf(text, t){
    const s = String(text || '').toLowerCase();
    if (t && t.kind === 'review') return (t.rating || 5) >= 4 ? 'review-good' : 'review-bad';
    if (/patch test|allerg|sensitive|reaction/.test(s)) return 'patch';
    if (/voucher|gift card|gift/.test(s)) return 'voucher';
    if (/\bkid|child|daughter|\bson\b|year old|junior/.test(s)) return 'kids';
    if (/wedding|bridal|bride|trial|married|graduation|formal|prom|event/.test(s)) return 'bridal';
    if (/course|academy|apprentic|model|training|short course/.test(s)) return 'course';
    if (/move|reschedul|change my|cancel|postpone|running .*late|late for/.test(s)) return 'reschedule';
    if (/how much|price|cost|€|rates|expensive|quote/.test(s)) return 'price';
    if (/free|available|availability|slot|appointment|book|next week|saturday|any time|openings|this week/.test(s)) return 'availability';
    if (/difference|what.?s a|what is|toner|which shade|what shade|what product|how long|does it last|last in/.test(s)) return 'info';
    if (/where|parking|address|find you/.test(s)) return 'where';
    if (/thank|love|obsessed|amazing|stunning|gorgeous|beautiful|unreal|perfect/.test(s)) return 'thanks';
    return 'general';
  }
  const TONES = {
    warm: { label: 'Warm and friendly', hi: n => n ? 'Hi ' + n + '!' : 'Hi there!', close: 'Speak soon' },
    pro: { label: 'Polished and professional', hi: n => n ? 'Hello ' + n + ',' : 'Hello,', close: 'Kind regards' },
    short: { label: 'Short and direct', hi: n => n ? 'Hi ' + n + ',' : 'Hi,', close: '' }
  };
  function ctxFor(t){
    const m = matchClient(t), client = m.client, f = client ? factsOf(client.id) : null;
    const post = t.postId ? S.posts.find(p => p.id === t.postId) : null;
    const lastIn = [...t.messages].reverse().find(x => x.dir === 'in');
    const text = lastIn ? lastIn.text : '';
    const cat = catOfText(text) || (post && (post.cat || (svcBy(post.serviceId) || {}).cat)) || (f && f.lastSvc && (svcBy(f.lastSvc) || {}).cat) || 'colour';
    const svcId = (post && svcBy(post.serviceId)) ? post.serviceId : (f && f.lastSvc && (svcBy(f.lastSvc) || {}).cat === cat ? f.lastSvc : null);
    const stylistId = (post && post.stylistId) || (f && f.fav) || t.assignee || 'emma-sophie';
    let nm = client ? first(client.name) : first(String(t.name || t.handle || '').replace(/^@/, '').replace(/[._]/g, ' '));
    if (!/^[A-Za-zÀ-ž'-]+$/.test(nm)) nm = '';
    return { match: m, client, facts: f, post, text, cat, svcId, stylistId, first: nm ? nm.charAt(0).toUpperCase() + nm.slice(1) : '', intent: intentOf(text, t) };
  }
  async function localReply(t, c){
    const tone = TONES[S.settings.tone] || TONES.warm;
    const hi = tone.hi(c.first), st = staffBy(c.stylistId), stName = st ? st.name : 'the team';
    const target = c.svcId || c.cat;
    const link = bookLink(c.stylistId, target);
    const price = priceLine(target);
    const pub = ['comment', 'review', 'qa', 'mention'].includes(t.kind);
    let body = '', check = '';
    const lastB = c.facts && c.facts.last;
    const lv = lastB ? 'Last time you were in was ' + U.fmtDate(lastB.date, { day: 'numeric', month: 'long' }) + (staffBy(lastB.staffId) ? ' with ' + staffBy(lastB.staffId).name : '') + '. ' : '';
    switch (c.intent){
      case 'availability': { const nf = await nextFree(c.stylistId, target); body = (pub ? '' : lv) + (nf.text ? (nf.staffName || stName) + ' has times free on ' + nf.text + '. ' : '') + 'You can see every free time and book here: ' + link; break; }
      case 'price': body = (price ? price + '. ' : '') + stName + ' confirms the exact price at your consultation, so there are no surprises. ' + (pub ? 'Booking: ' : 'You can book here: ') + link; break;
      case 'reschedule': { const nf = await nextFree(c.stylistId, c.facts && c.facts.next ? c.facts.next.serviceId : target); body = 'No problem at all. ' + (nf.text ? 'The next free times with ' + (nf.staffName || stName) + ' are ' + nf.text + '. ' : '') + 'Tell us which suits and we will move you. We ask for 24 hours notice where possible.'; break; }
      case 'kids': body = "Yes, we do children's cuts. The menu lists the price as \"ask the salon\", so we will confirm it when you book. Call us on " + SALON.phone + ' or book here: ' + bookLink('', 'cutting'); check = "Children's age range and price are not confirmed in the data. Check with the salon."; break;
      case 'patch': body = 'Great question. A patch test before a first colour is sensible, and the team will tell you if one is needed when you book. Call us on ' + SALON.phone + ' or book here: ' + link; check = 'The salon patch-test policy is not confirmed. Check before sending.'; break;
      case 'voucher': body = 'Thank you for asking. Let me check with the team about vouchers and come back to you. In the meantime you can reach us on ' + SALON.phone + '.'; check = 'Gift vouchers are not confirmed as offered. Do not promise until the salon says yes.'; break;
      case 'bridal': body = 'Congratulations! Our team looks after occasion hair and upstyles, and we would suggest a trial a few weeks before the day. Reply with your date and what you have in mind, or book a consultation: ' + bookLink(staffBy('jen') ? 'jen' : '', 'styling'); check = 'Trial pricing and availability are not in the data. Confirm with the stylist.'; break;
      case 'course': body = 'Thanks for your interest in the academy. Dates and fees are being confirmed. Send us your name and level and we will let you know as soon as they are set. Details: ' + new URL('academy.html', location.href).href; check = 'Course dates and fees are not confirmed (sample dates only).'; break;
      case 'info': body = 'A gloss adds shine and tone to colour you already have, while a toner neutralises unwanted warmth after lightening. ' + stName + ' will recommend what suits your hair at the consultation. ' + (pub ? 'Booking: ' : 'Book here: ') + link; break;
      case 'where': body = 'We are at ' + SALON.address + '. Call us on ' + SALON.phone + ' if you need help finding us.'; break;
      case 'thanks': body = pub ? 'Thank you so much' + (c.first ? ', ' + c.first : '') + '! We will pass that on to ' + stName + '.' : 'That is so kind, thank you! We will pass it on to ' + stName + '. See you next time.'; break;
      case 'review-good': body = 'Thank you so much' + (c.first ? ', ' + c.first : '') + '! We are delighted you enjoyed your visit and will pass your kind words on to the team. See you again soon.'; break;
      case 'review-bad': body = 'Thank you for telling us' + (c.first ? ', ' + c.first : '') + '. We are sorry your visit did not run to time. That is not the experience we want for anyone. Please call us on ' + SALON.phone + ' or email ' + SALON.email + ' so we can put it right.'; check = 'Public reply: keep it short and take the detail offline. No personal data.'; break;
      default: body = 'Thanks for your message! ' + stName + ' or one of the team will come back to you shortly. For bookings, the quickest way is online: ' + link;
    }
    const assignee = staffBy(t.assignee);
    const sign = t.kind === 'email' ? '\n\n' + (tone.close ? tone.close + ',\n' : '') + (assignee ? assignee.name : 'The team') + '\n' + SALON.name : '';
    return { text: hi + ' ' + body + sign, check, src: 'Template + client facts' };
  }

  /* ---------------- variables for saved replies and post replies ---------------- */
  const VARS = ['first_name', 'stylist', 'service', 'price', 'duration', 'book_link', 'next_free', 'last_visit', 'fav_stylist', 'salon_phone', 'address'];
  async function resolveVars(text, o){
    o = o || {};
    const client = o.client || null, f = client ? factsOf(client.id) : null;
    const sid = o.stylistId || (f && f.fav) || 'emma-sophie';
    const target = o.svcId || o.cat || 'colour';
    const svc = svcBy(target);
    const map = {
      first_name: o.first || (client ? first(client.name) : 'there'),
      stylist: (staffBy(sid) || { name: 'the team' }).name,
      service: svc ? svc.name : (CATS[target] || 'your appointment'),
      price: svc ? (svc.price == null ? 'priced on request' : 'from ' + U.money(svc.price)) : (priceLine(target) || 'priced to suit your hair'),
      duration: svc ? U.fmtDur(svc.duration) : 'a couple of hours',
      book_link: bookLink(sid, target),
      salon_phone: SALON.phone, address: SALON.address,
      last_visit: f && f.last ? U.fmtDate(f.last.date, { day: 'numeric', month: 'long' }) : 'your last visit',
      fav_stylist: f && f.fav && staffBy(f.fav) ? staffBy(f.fav).name : (staffBy(sid) || {}).name || 'your stylist'
    };
    if (/\{next_free\}/.test(text)){ const nf = await nextFree(sid, target); map.next_free = nf.text || 'see the booking page for live times'; }
    return String(text).replace(/\{(\w+)\}/g, (m, k) => map[k] != null ? map[k] : m);
  }

  /* ---------------- content: captions, links, reply sets ---------------- */
  const PLATS = { ig: 'Instagram', fb: 'Facebook', tt: 'TikTok', gbp: 'Google Business post' };
  const PLAT_BY_TYPE = { reel: ['ig', 'fb', 'tt'], carousel: ['ig', 'fb'], post: ['ig', 'fb', 'gbp'], story: ['ig', 'fb'] };
  const TYPE_LABEL = { reel: 'Reel', carousel: 'Carousel', post: 'Post', story: 'Story' };
  const TYPE_RATIO = { reel: '', carousel: 'r45', post: 'r45', story: '' };
  const TAGS = { balayage: ['#balayage', '#dublinhair', '#swordshair'], colour: ['#haircolour', '#dublinhair', '#swordshair'], cutting: ['#haircut', '#dublinhair', '#swordshair'], styling: ['#blowdry', '#dublinhair', '#swordshair'], treatments: ['#hairtreatment', '#dublinhair', '#swordshair'], academy: ['#hairdressingacademy', '#dublinhair', '#salonbotanica'] };
  const stName = id => (staffBy(id) || { name: 'the team' }).name;
  const refCode = p => 'B' + p.type[0].toUpperCase() + p.date.slice(5).replace('-', '');
  const campaignOf = p => 'bot-' + p.id.replace(/^p_/, '');
  function postLink(p, plat){
    const medium = plat === 'ig' ? (p.type === 'story' ? 'story' : 'instagram') : plat === 'fb' ? 'facebook' : plat === 'tt' ? 'tiktok' : 'google';
    const q = new URLSearchParams();
    if (!p.linkTo){ if (p.stylistId && staffBy(p.stylistId)) q.set('stylist', p.stylistId); q.set('service', p.serviceId || p.cat || 'colour'); }
    q.set('utm_source', plat === 'gbp' ? 'google_business' : { ig: 'instagram', fb: 'facebook', tt: 'tiktok' }[plat]);
    q.set('utm_medium', p.type); q.set('utm_campaign', campaignOf(p)); q.set('ref', refCode(p));
    return new URL(p.linkTo || 'book.html', location.href).href.replace(/#.*$/, '') + '?' + q.toString() + (medium ? '' : '');
  }
  const ctaText = p => p.cta || (p.linkTo ? 'Apply to be a model' : 'Book with ' + stName(p.stylistId));
  function mkCaptions(p){
    const tags = p.tags && p.tags.length ? p.tags : (p.linkTo ? TAGS.academy : (TAGS[p.cat] || TAGS.colour));
    const cta = ctaText(p), out = {};
    (PLAT_BY_TYPE[p.type] || ['ig']).forEach(pl => {
      out[pl] = { first: p.hook, body: pl === 'tt' ? '' : p.body, cta, tags: pl === 'ig' || pl === 'tt' ? tags.slice(0, 3) : [] };
    });
    return out;
  }
  function composeCaption(p, plat){
    const c = (p.captions || {})[plat]; if (!c) return '';
    return [c.first, c.body, c.cta ? c.cta + ': ' + postLink(p, plat) : '', (c.tags || []).join(' ')].filter(Boolean).join('\n\n');
  }
  function mkReplies(p){
    const svc = svcBy(p.serviceId);
    const ac = !!p.linkTo;
    const R = (intent, label, keywords, text) => ({ id: uid('rp'), intent, label, keywords, text });
    if (ac) return [
      R('course', 'How to apply', ['apply', 'how do i', 'model', 'interested', 'sign up'], 'Hi {first_name}! Thanks for your interest. You can apply on our academy page: {book_link} Models are needed weekly, and we reply to everyone.'),
      R('price', 'Cost for a model', ['cost', 'pay', 'price', 'free', '€'], 'Hi {first_name}! Details for models are shared when you apply, and the team confirms them before you commit to anything.'),
      R('where', 'Where', ['where', 'located', 'address'], 'We are at {address}.')
    ];
    return [
      R('price', 'Price', ['price', 'how much', 'cost', '€', 'quote'], 'Hi {first_name}! {service} is {price}. {stylist} confirms the exact price at your consultation, so there are no surprises. Book here: {book_link}'),
      R('availability', 'Availability', ['free', 'available', 'availability', 'slot', 'space', 'appointment', 'january', 'saturday', 'next week'], 'Hi {first_name}! {stylist} has times free on {next_free}. You can see every free time here: {book_link}'),
      R('booking', 'How to book', ['book', 'how do i', 'where can i', 'number'], 'You can book online any time: {book_link}. Or call us on {salon_phone}.'),
      R('duration', 'How long', ['how long', 'hours', 'take'], 'Allow about {duration} for {service}, so plan a relaxed visit.'),
      R('where', 'Where are you', ['where', 'located', 'address', 'parking', 'find you'], 'We are at {address}.'),
      R('thanks', 'Thank you', ['love', 'stunning', 'gorgeous', 'amazing', 'beautiful', 'obsessed', 'unreal'], 'Thank you so much, {first_name}! We will pass that on to {stylist}.')
    ];
  }
  function mkPost(d){
    const p = Object.assign({ status: 'draft', sample: true, approval: null, scheduledAt: null, media: {}, notes: '', metrics: null }, d);
    p.cat = p.cat || (svcBy(p.serviceId) ? svcBy(p.serviceId).cat : (CATS[p.serviceId] ? p.serviceId : 'colour'));
    p.platforms = PLAT_BY_TYPE[p.type];
    p.captions = mkCaptions(p);
    p.replies = mkReplies(p);
    p.media = Object.assign({ slot: ({ reel: '9:16 vertical clip, before and after, about 20 s', carousel: '1080 x 1350, 5 slides', post: '1080 x 1350 photo', story: '1080 x 1920, 3 frames' })[p.type] }, p.media || {});
    return p;
  }

  /* ---------------- seed ---------------- */
  const SEASON = {
    '2026-12-21': 'Winter solstice', '2026-12-25': 'Christmas Day', '2026-12-26': "St Stephen's Day", '2027-01-01': "New Year's Day",
    '2027-01-06': 'Nollaig na mBan', '2027-01-18': 'Blue Monday', '2027-02-01': "Imbolc / St Brigid's Day"
  };
  const J = d => '2027-01-' + String(d).padStart(2, '0');
  const D2 = d => '2026-12-' + String(d).padStart(2, '0');
  function seedPosts(){
    const defs = [
      // published (sample figures)
      { id: 'p_d02', date: D2(2), time: '18:00', type: 'reel', title: 'Party-season balayage', season: 'Christmas party season', stylistId: 'emma-sophie', serviceId: 'bal-bot-full-bd', hook: 'Party-season balayage, start to finish.', body: 'Hand-painted, toned and blow-dried. Booking for the festive weeks is open online.', status: 'published' },
      { id: 'p_d04', date: D2(4), time: '12:00', type: 'carousel', title: 'Christmas hair: what to book, and when', season: 'Christmas party season', stylistId: 'isolde', serviceId: 'col-gloss-bd', hook: 'Christmas hair: what to book, and when.', body: 'Swipe for a simple guide to colour, gloss and blowdry timing before the big days.', slides: ['Christmas hair: what to book, and when', 'Colour: book 1 to 2 weeks before', 'Gloss: the quick shine boost', 'Blowdry: for the day itself', 'Book with Isolde'], status: 'published' },
      { id: 'p_d08', date: D2(8), time: '11:00', type: 'post', title: 'A gloss for the party season', season: 'Christmas party season', stylistId: 'emma-sophie', serviceId: 'tr-gloss', hook: 'A gloss for the party season.', body: 'A quick treatment that adds shine and softens tone. Ask us at your next visit.', status: 'published' },
      { id: 'p_d10', date: D2(10), time: '18:00', type: 'reel', title: "Isolde's lived-in blonde refresh", season: 'Christmas party season', stylistId: 'isolde', serviceId: 'bal-fh-bd', hook: 'Lived-in blonde, refreshed for December.', body: 'Isolde softens the grown-out lines and brings the brightness back.', status: 'published' },
      { id: 'p_d12', date: D2(12), time: '09:30', type: 'story', title: 'Saturday appointments this month', season: 'Christmas party season', stylistId: 'louise', serviceId: 'styling', hook: 'Saturday appointments are open to book online.', body: 'Tap the link to see this month\'s Saturday times.', status: 'published' },
      { id: 'p_d15', date: D2(15), time: '12:00', type: 'post', title: 'Upstyles with Jen', season: 'Christmas party season', stylistId: 'jen', serviceId: 'sty-upstyle', hook: 'Upstyles for the season, by Jen.', body: 'From a soft twist to a polished updo. Tell us the occasion and she will plan the look.', status: 'published' },
      { id: 'p_d17', date: D2(17), time: '12:00', type: 'carousel', title: 'Looking after colour over the holidays', season: 'Christmas party season', stylistId: 'katie', serviceId: 'tr-olaplex', hook: 'Looking after your colour over the holidays.', body: 'Four simple habits that keep colour and condition in good shape.', slides: ['Looking after your colour over the holidays', 'Cooler washes', 'A gentle shampoo', 'A treatment between visits', 'Book with Katie'], status: 'published' },
      { id: 'p_d18', date: D2(18), time: '18:00', type: 'reel', title: "Katie's curly blowdry", season: 'Christmas party season', stylistId: 'katie', serviceId: 'sty-bd-curly', hook: 'Curly blowdry, shaped for the party season.', body: 'Katie keeps the bounce and adds the finish.', status: 'published' },
      // January 2027 plan: 4 reels, 4 carousels, 8 posts and stories
      { id: 'p_j01', date: J(1), time: '10:00', type: 'post', title: 'New year, new colour', season: "New Year's Day", stylistId: 'emma-sophie', serviceId: 'colour', hook: 'New year, new colour, no rush.', body: 'A gloss, a root touch-up or a hand-painted balayage. Come in for a chat and we will plan what suits you.' },
      { id: 'p_j05', date: J(5), time: '18:00', type: 'reel', title: 'Balayage glow-up', season: 'January refresh', stylistId: 'emma-sophie', serviceId: 'bal-bot-full-bd', hook: 'From flat to a full head of light.', body: 'The Botanica balayage, start to finish. Hand-painted, toned and blow-dried.' },
      { id: 'p_j06', date: J(6), time: '09:30', type: 'story', title: 'Nollaig na mBan: treat yourself', season: 'Nollaig na mBan (6 Jan)', stylistId: 'jen', serviceId: 'sty-bd-long', hook: 'Nollaig na mBan: treat yourself.', body: "Women's Christmas, 6 January. A blowdry is a lovely way to mark it." },
      { id: 'p_j07', date: J(7), time: '12:00', type: 'carousel', title: 'Three ways to reset your colour', season: 'January refresh', stylistId: 'emma-sophie', serviceId: 'colour', hook: 'Three ways to reset your colour this January.', body: 'Swipe for what each option does and who it suits.', slides: ['Three ways to reset your colour this January', 'A gloss: shine and tone', 'A root touch-up: fresh regrowth', 'A balayage: soft, lived-in light', 'Book with Emma Sophie'] },
      { id: 'p_j09', date: J(9), time: '11:00', type: 'post', title: 'Behind the chair: curls with Katie', season: 'Behind the chair', stylistId: 'katie', serviceId: 'sty-bd-curly', hook: 'Curly blowdry, done properly.', body: 'Katie on how she shapes curls without losing the bounce.' },
      { id: 'p_j12', date: J(12), time: '18:00', type: 'reel', title: 'Lived-in blonde reset', season: 'After the party season', stylistId: 'isolde', serviceId: 'bal-fh-bd', hook: 'Lived-in blonde, reset after the party season.', body: 'Isolde softens grown-out colour and brings the brightness back.' },
      { id: 'p_j13', date: J(13), time: '09:30', type: 'story', title: 'Ask Louise about highlights', season: 'Q&A', stylistId: 'louise', serviceId: 'bal-face-bd', hook: 'Ask Louise anything about highlights.', body: 'Question sticker open all day. Answers go in the next story.' },
      { id: 'p_j14', date: J(14), time: '12:00', type: 'carousel', title: 'Gloss, toner or tint?', season: 'January refresh', stylistId: 'isolde', serviceId: 'tr-gloss', hook: 'Gloss, toner or tint? What each one does.', body: 'A plain-English guide before you book.', slides: ['Gloss, toner or tint? What each one does.', 'Gloss: shine and soft tone', 'Toner: cancels unwanted warmth', 'Tint: covers or deepens colour', 'Book with Isolde'] },
      { id: 'p_j16', date: J(16), time: '10:00', type: 'post', title: 'January appointments (Google update)', season: 'January', stylistId: 'emma-sophie', serviceId: 'colour', hook: 'January appointments are open to book online.', body: 'Pick your stylist and your time at Salon Botanica, North Street, Swords.' },
      { id: 'p_j18', date: J(18), time: '09:30', type: 'story', title: 'Blue Monday poll', season: 'Blue Monday (18 Jan)', stylistId: 'lou', serviceId: 'cutting', hook: 'Blue Monday: fresh cut or fresh colour?', body: 'Poll sticker: cut or colour. Tap the link to book either.' },
      { id: 'p_j19', date: J(19), time: '18:00', type: 'reel', title: 'A restyle that grows out well', season: 'January refresh', stylistId: 'lou', serviceId: 'cut-restyle', hook: 'A restyle that grows out well.', body: 'Lou shows the shape, the cut and the finish.' },
      { id: 'p_j21', date: J(21), time: '12:00', type: 'carousel', title: 'Who to book for what', season: 'Meet the team', stylistId: 'emma-sophie', serviceId: 'colour', hook: 'Who to book for what at Botanica.', body: 'A quick guide to the team.', slides: ['Who to book for what at Botanica', 'Colour and balayage', 'Cutting and restyles', 'Curls, blowdries and upstyles', 'Book with Emma Sophie'], notes: 'Specialities on the site are samples marked "to confirm". Confirm each stylist\'s focus before publishing.' },
      { id: 'p_j22', date: J(22), time: '09:30', type: 'story', title: 'Models wanted at the academy', season: 'Academy', stylistId: 'emma-sophie', serviceId: 'colour', hook: 'Models wanted at the Botanica academy.', body: 'We need models every week. Tap to apply.', linkTo: 'academy.html', notes: '"Models needed weekly" comes from the owner\'s brief.' },
      { id: 'p_j26', date: J(26), time: '18:00', type: 'reel', title: 'Face framing that changes the look', season: 'January refresh', stylistId: 'louise', serviceId: 'bal-face-bd', hook: 'Face framing that changes the whole look.', body: 'Louise places each highlight where it counts.' },
      { id: 'p_j28', date: J(28), time: '12:00', type: 'carousel', title: 'After the party season: a care routine', season: 'After the party season', stylistId: 'katie', serviceId: 'tr-olaplex', hook: 'After the party season: a simple care routine.', body: 'Four steps that help hair feel soft and look healthy.', slides: ['After the party season: a simple care routine', 'Wash less often', 'Use a gentle shampoo', 'Add a treatment', 'Book with Katie'] },
      { id: 'p_j29', date: J(29), time: '11:00', type: 'post', title: "Imbolc and St Brigid's Day", season: "Imbolc / St Brigid's Day (1 Feb)", stylistId: 'emma-sophie', serviceId: 'colour', hook: 'Imbolc is near, and the days are getting longer.', body: "St Brigid's Day is on Monday 1 February. Plan your next appointment around it." }
    ];
    const r = rng(2701);
    return defs.map(d => {
      const p = mkPost(d);
      if (p.status === 'published'){
        const base = { reel: 4200, carousel: 2100, post: 1500, story: 900 }[p.type];
        const reach = Math.round(base * (0.7 + r() * 0.8));
        p.metrics = { reach, likes: Math.round(reach * (0.035 + r() * 0.03)), comments: Math.round(reach * (0.003 + r() * 0.004)), saves: Math.round(reach * (0.004 + r() * 0.01)), shares: Math.round(reach * (0.002 + r() * 0.006)), clicks: Math.round(reach * (0.006 + r() * 0.01)) };
        p.approval = { by: 'Emma Sophie (sample)', ts: Date.parse(p.date + 'T09:00:00') - 2 * DAY };
        p.publishedAt = Date.parse(p.date + 'T' + p.time + ':00');
      }
      return p;
    });
  }

  const TEMPLATES = [
    ['Greeting', 'all', 'Hi {first_name}! Thanks for getting in touch with Salon Botanica. How can we help?'],
    ['Price enquiry', 'all', 'Hi {first_name}! {service} is {price}. {stylist} confirms the exact price at your consultation, so there are no surprises. You can book here: {book_link}'],
    ['Availability', 'all', 'Hi {first_name}! {stylist} has times free on {next_free}. You can see every free time and book here: {book_link}'],
    ['Reschedule', 'all', 'No problem, {first_name}. {stylist} has {next_free}. Tell us which suits and we will move you. We ask for 24 hours notice where possible.'],
    ['Welcome back', 'dm', 'Lovely to hear from you, {first_name}. Your last visit was {last_visit}. Shall we book you in with {fav_stylist} again? {book_link}'],
    ['After your visit', 'dm', 'Thank you for coming in, {first_name}! To keep your colour fresh, use cooler washes and a colour-safe shampoo, and book your next visit with {stylist}: {book_link}'],
    ['Review thanks (4 to 5 stars)', 'review', 'Thank you so much, {first_name}! We will pass your kind words on to {stylist}. See you again soon.'],
    ['Review recovery (3 stars or less)', 'review', 'Thank you for telling us, {first_name}. We are sorry. Please call us on {salon_phone} so we can put it right.'],
    ['Where to find us', 'all', 'We are at {address}.'],
    ['Academy enquiry', 'email', 'Thanks for asking about the academy, {first_name}. Dates and fees are being confirmed. We will let you know as soon as they are set.']
  ];

  const mk = (ci, o) => Object.assign({ id: uid('th'), status: 'open', assignee: 'emma-sophie', unread: false, sample: true, vip: false }, o, { _ci: ci });
  const hnd = c => '@' + c.name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.');
  function seedThreads(posts){
    const now = Date.now(), C = S.D.clients, T = [];
    const M = (dir, text, mins, by) => ({ id: uid('m'), dir, text, ts: now - mins * MIN, by: by || '' });
    const defs = [
      mk(0, { channel: 'ig', kind: 'dm', unread: true, assignee: 'emma-sophie', messages: [M('in', 'Hi! Do you have anything free for a balayage before Christmas? Last time was with Emma.', 25)] }),
      mk(1, { channel: 'ig', kind: 'comment', unread: true, postId: 'p_d02', assignee: 'emma-sophie', messages: [M('in', 'That colour is unreal! How much would something like this be?', 95)] }),
      mk(2, { channel: 'ig', kind: 'comment', unread: true, postId: 'p_d02', assignee: 'emma-sophie', messages: [M('in', 'Is this a full head or a half head?', 140)] }),
      mk(3, { channel: 'wa', kind: 'dm', unread: true, assignee: 'lou', messages: [M('in', 'Hi, I need to move my appointment on Thursday please. Is there anything free on Friday?', 12)] }),
      mk(4, { channel: 'fb', kind: 'dm', assignee: 'tegan', messages: [M('in', 'Hi there, do you do kids cuts? My daughter is 6.', 300)] }),
      mk(5, { channel: 'gbp', kind: 'review', rating: 5, assignee: 'emma-sophie', messages: [M('in', 'Brilliant colour and a really relaxed salon. Would recommend to anyone.', 20 * 60)] }),
      mk(null, { channel: 'gbp', kind: 'review', rating: 3, name: 'A Google user', assignee: 'emma-sophie', unread: true, messages: [M('in', 'Colour came out lovely but my appointment started about 20 minutes late.', 30 * 60)] }),
      mk(6, { channel: 'mail', kind: 'email', subject: 'Gift vouchers', assignee: 'emma-sophie', unread: true, messages: [M('in', 'Hello, do you sell gift vouchers for a birthday? Thanks, Gráinne', 180)] }),
      mk(null, { channel: 'tt', kind: 'comment', handle: '@hair.with.maeve', name: 'hair.with.maeve', postId: 'p_d10', assignee: 'isolde', messages: [M('in', 'what toner is that?? obsessed', 360)] }),
      mk(7, { channel: 'ig', kind: 'dm', status: 'waiting', assignee: 'isolde', messages: [M('in', 'Can I get Isolde for a root touch-up next week?', 180), M('out', 'Of course! Tuesday is her day. What time suits you?', 120, 'isolde')] }),
      mk(null, { channel: 'ig', kind: 'mention', handle: '@saoirse_nolan_', name: 'Saoirse N.', assignee: 'louise', messages: [M('in', 'Story mention: "Obsessed with my new colour, thank you Louise!"', 8 * 60)] }),
      mk(9, { channel: 'fb', kind: 'comment', postId: 'p_d08', unread: true, assignee: 'louise', messages: [M('in', 'Do you have a Saturday slot in January?', 240)] }),
      mk(10, { channel: 'wa', kind: 'dm', status: 'done', assignee: 'emma', messages: [M('in', 'Thanks for today! Photos attached.', 25 * 60), M('out', 'Lovely to see you. Enjoy the hair!', 24 * 60 + 40, 'emma')] }),
      mk(null, { channel: 'ig', kind: 'dm', handle: '@jess_dunne_', name: 'jess_dunne_', unread: true, assignee: 'katie', messages: [M('in', "Hi do you do curly cuts? I'm in Malahide", 50)] }),
      mk(11, { channel: 'mail', kind: 'email', subject: 'Course enquiry: balayage and freehand', assignee: 'emma-sophie', messages: [M('in', 'Hi, I saw the short course on balayage on your site. Is there a date yet, and what does it cost?', 26 * 60)] }),
      mk(12, { channel: 'ig', kind: 'dm', unread: true, assignee: 'jen', messages: [M('in', "Hi! I'm getting married in March. Do you do bridal trials?", 300)] }),
      mk(13, { channel: 'wa', kind: 'dm', status: 'done', assignee: 'emma', messages: [M('in', 'Running 10 mins late for my 3pm, sorry!', 40), M('out', 'No problem at all, see you shortly.', 34, 'emma')] }),
      mk(14, { channel: 'ig', kind: 'comment', postId: 'p_d18', unread: true, assignee: 'katie', messages: [M('in', 'Needing this blowdry for Christmas Day! Is Katie free?', 55)] }),
      mk(null, { channel: 'tt', kind: 'comment', handle: '@curlsandco_ie', name: 'curlsandco_ie', postId: 'p_d18', assignee: 'katie', messages: [M('in', 'does it last in the rain', 26 * 60)] }),
      mk(15, { channel: 'gbp', kind: 'review', rating: 5, status: 'done', assignee: 'emma-sophie', messages: [M('in', 'Emma Sophie always gets the colour exactly right.', 3 * 24 * 60), M('out', 'Thank you so much! We will pass your kind words on to Emma Sophie.', 3 * 24 * 60 - 200, 'emma-sophie')] }),
      mk(16, { channel: 'ig', kind: 'dm', unread: true, assignee: 'isolde', messages: [M('in', "Hey! What's the difference between a gloss and a toner?", 120)] }),
      mk(17, { channel: 'mail', kind: 'email', subject: 'Move my appointment', assignee: 'emma-sophie', messages: [M('in', 'Could I move my Wednesday 10am to the following week, please?', 360)] }),
      mk(18, { channel: 'fb', kind: 'dm', status: 'waiting', assignee: 'jen', messages: [M('in', 'Do you do hair for formal events? Graduation in June.', 2 * 24 * 60 + 60), M('out', 'We do! Jen looks after occasion hair. Tell us the date and what look you have in mind.', 2 * 24 * 60, 'jen')] })
    ];
    defs.forEach(t => {
      const c = t._ci != null ? C[t._ci] : null; delete t._ci;
      if (c){
        if (t.channel === 'wa') t.phone = c.phone;
        else if (t.channel === 'mail') t.email = c.email;
        else { t.handle = hnd(c); S.handles[t.channel + ':' + t.handle.toLowerCase()] = c.id; }
        t.name = c.name;
      }
      t.lastTs = Math.max(...t.messages.map(m => m.ts));
      const ins = t.messages.filter(m => m.dir === 'in'), outs = t.messages.filter(m => m.dir === 'out');
      t.firstInTs = ins[0].ts; t.firstReplyTs = outs[0] ? outs[0].ts : null;
      T.push(t);
    });
    // 30 days of closed threads, so response-time and channel stats have something to show
    const r = rng(8801), pools = {
      ig: ['Do you have anything this week?', 'Is Emma Sophie free in January?', 'How long does a balayage take?'],
      fb: ['Hi, are you open on Saturdays?', 'Can I book a blowdry for Friday?'],
      wa: ['Can I change my time to later?', 'Running a bit late, sorry!', 'Do you have a cancellation?'],
      mail: ['Could you send me the price list?', 'Do you have any appointments next week?'],
      gbp: ['Lovely cut, thank you.', 'Very friendly team.'],
      tt: ['love this', 'what shade is that?']
    }, lim = { ig: [4, 90], fb: [5, 120], wa: [2, 40], mail: [30, 600], gbp: [120, 2400], tt: [30, 480] };
    const chans = Object.keys(pools);
    for (let i = 0; i < 28; i++){
      const ch = chans[Math.floor(r() * chans.length)], c = C[Math.floor(r() * 24)];
      const kind = ch === 'mail' ? 'email' : ch === 'gbp' ? 'review' : (ch === 'tt' || (ch === 'ig' && r() < 0.35)) ? 'comment' : 'dm';
      const inTs = now - (2 + r() * 28) * DAY, resp = (lim[ch][0] + r() * (lim[ch][1] - lim[ch][0])) * MIN;
      const t = { id: uid('th'), channel: ch, kind, status: 'done', assignee: ['emma-sophie', 'emma', 'isolde', 'lou', 'jen'][i % 5], unread: false, sample: true, vip: false, history: true,
        messages: [{ id: uid('m'), dir: 'in', text: pools[ch][Math.floor(r() * pools[ch].length)], ts: inTs, by: '' }, { id: uid('m'), dir: 'out', text: 'Thanks for your message. (sample reply)', ts: inTs + resp, by: 'emma' }], firstInTs: inTs, firstReplyTs: inTs + resp, lastTs: inTs + resp };
      if (kind === 'review') t.rating = r() < 0.85 ? 5 : 4;
      if (ch === 'wa') t.phone = c.phone; else if (ch === 'mail') t.email = c.email; else { t.handle = hnd(c); S.handles[ch + ':' + t.handle.toLowerCase()] = c.id; }
      t.name = c.name; T.push(t);
    }
    return T;
  }
  function seedInteractions(threads){
    const r = rng(4417), now = Date.now(), out = [], C = S.D.clients;
    const types = ['like', 'like', 'like', 'like', 'comment', 'comment', 'dm', 'mention', 'review'];
    const chs = ['ig', 'ig', 'ig', 'fb', 'tt', 'wa', 'gbp'];
    C.slice(0, 30).forEach((c, i) => {
      const n = Math.max(0, Math.round((i < 5 ? 14 : i < 12 ? 7 : 2) * (0.5 + r())));
      for (let k = 0; k < n; k++){
        let ch = chs[Math.floor(r() * chs.length)], ty = types[Math.floor(r() * types.length)];
        if (ty === 'review') ch = 'gbp'; if (ty === 'dm' && ch === 'tt') ty = 'comment';
        out.push({ clientId: c.id, channel: ch, type: ty, ts: Math.round(now - r() * 58 * DAY) });
      }
    });
    for (let i = 0; i < 18; i++) out.push({ handle: ['@hair.with.maeve', '@curlsandco_ie', '@jess_dunne_', '@mairead.styles'][i % 4], channel: i % 4 === 0 ? 'tt' : 'ig', type: i % 3 ? 'like' : 'comment', ts: Math.round(now - r() * 40 * DAY) });
    threads.forEach(t => {
      const m = matchClient(t);
      t.messages.filter(x => x.dir === 'in').forEach(x => out.push(Object.assign(m.client ? { clientId: m.client.id } : { handle: t.handle || t.name }, { channel: t.channel, type: t.kind === 'email' ? 'dm' : t.kind === 'qa' ? 'comment' : t.kind, ts: x.ts, threadId: t.id })));
    });
    return out.sort((a, b) => a.ts - b.ts);
  }
  function seedAttrib(posts){
    const r = rng(9100), t = U.today(), out = [];
    const pub = posts.filter(p => p.status === 'published');
    const w = { reel: 5, carousel: 3, post: 2, story: 1 };
    const bag = []; pub.forEach(p => { for (let i = 0; i < w[p.type]; i++) bag.push(p); });
    const online = S.D.bookings.filter(b => b.source === 'online' && b.status !== 'cancelled' && b.date >= U.addDays(t, -21) && b.date <= U.addDays(t, 14) && b.price != null);
    for (let i = 0; i < 22 && online.length; i++){
      const b = online.splice(Math.floor(r() * online.length), 1)[0];
      const p = bag[Math.floor(r() * bag.length)];
      const ts = Math.max(Date.parse(p.date + 'T20:00:00') + Math.floor(r() * 5 * DAY), 0);
      out.push({ id: uid('at'), campaign: campaignOf(p), ref: refCode(p), source: 'instagram', medium: p.type, via: r() < 0.72 ? 'utm' : 'ref', bookingId: b.id, clientId: b.clientId, serviceId: b.serviceId, price: b.price, ts: Math.min(ts, Date.now()), sample: true });
    }
    return out;
  }
  function seedAll(){
    S.handles = {};
    S.settings = { tone: 'warm', me: 'emma-sophie', sla: { ig: 60, fb: 60, wa: 30, tt: 240, gbp: 1440, mail: 480 }, vips: [] };
    S.posts = seedPosts();
    S.threads = seedThreads(S.posts);
    S.templates = TEMPLATES.map(t => ({ id: uid('tp'), name: t[0], kinds: t[1], text: t[2] }));
    S.interactions = seedInteractions(S.threads);
    S.attrib = seedAttrib(S.posts);
    ls.set('version', VERSION); saveS(); saveP(); saveT(); saveTpl(); saveI(); saveA(); saveH(); ls.del('landing');
  }
  function reload(){
    S.settings = ls.get('settings', null); S.posts = ls.get('posts', []); S.threads = ls.get('threads', []); S.templates = ls.get('templates', []);
    S.interactions = ls.get('interactions', []); S.attrib = ls.get('attrib', []); S.handles = ls.get('handles', {});
  }

  /* ---------------- SLA ---------------- */
  function slaInfo(t){
    if (t.status === 'done' || !t.messages.length) return null;
    const last = t.messages[t.messages.length - 1];
    if (last.dir !== 'in') return null;
    let i = t.messages.length - 1; while (i > 0 && t.messages[i - 1].dir === 'in') i--;
    const start = t.messages[i].ts, limit = (S.settings.sla[t.channel] || 60) * MIN, left = start + limit - Date.now();
    return { start, limit, left, state: left < 0 ? 'late' : left < limit * 0.25 ? 'warn' : 'ok' };
  }
  const slaChip = t => { const s = slaInfo(t); if (!s) return t.status === 'waiting' ? '<span class="sla none">Waiting on client</span>' : ''; return `<span class="sla ${s.state}" data-sla="${t.id}">${s.left < 0 ? 'Overdue ' + fmtDur(s.left) : 'SLA ' + fmtDur(s.left) + ' left'}</span>`; };

  /* ---------------- inbox ---------------- */
  const ui = { filter: 'open', ch: '', acc: '', q: '', sel: null, pane: 'list', clientFilter: null, cal: { y: 2027, m: 0, mode: 'month', status: '' }, edit: null };
  const needsReply = t => t.status !== 'done' && t.messages.length && t.messages[t.messages.length - 1].dir === 'in';
  const nameOf = t => { const m = matchClient(t); return m.client ? m.client.name : (t.name || t.handle || 'Unknown'); };
  function filtered(){
    const q = ui.q.trim().toLowerCase(), ac = SOC && ui.acc && SOC.account(ui.acc);
    if (ui.acc && (!ac || (ac.status === 'off' && !ac.keep))) ui.acc = '';
    return live().filter(t => {
      if (ui.acc && t.account !== ui.acc) return false;
      if (ui.clientFilter && matchClient(t).client && matchClient(t).client.id !== ui.clientFilter) return false;
      if (ui.clientFilter && !matchClient(t).client) return false;
      if (ui.ch && t.channel !== ui.ch) return false;
      if (q && !(nameOf(t) + ' ' + (t.handle || '') + ' ' + t.messages.map(m => m.text).join(' ') + ' ' + (t.subject || '')).toLowerCase().includes(q)) return false;
      switch (ui.filter){
        case 'unread': return t.unread;
        case 'reply': return needsReply(t);
        case 'vip': return t.status !== 'done' && isVip(matchClient(t).client, t);
        case 'mine': return t.status !== 'done' && t.assignee === S.settings.me;
        case 'done': return t.status === 'done';
        default: return t.status !== 'done';
      }
    }).sort((a, b) => b.lastTs - a.lastTs);
  }
  function updateBadges(){
    const un = live().filter(t => t.unread).length, ct = $('#ctUnread');
    if (ct){ ct.hidden = !un; ct.textContent = un; }
    const q = S.posts.filter(p => p.status === 'draft').length, ca = $('#ctApprove');
    if (ca){ ca.hidden = !q; ca.textContent = q; }
  }
  function renderInbox(){
    tools.innerHTML = `<button class="dbtn" type="button" data-act="sim">Simulate a new message</button><button class="dbtn" type="button" data-act="read-all">Mark all read</button>`;
    view.innerHTML = `<div class="ib-wrap" id="ibWrap" data-pane="${ui.pane}"><section class="ib-list" aria-label="Threads"><div class="ib-filters" id="ibFilters"></div><div class="ib-rows" id="ibRows"></div></section><section class="ib-thread" id="ibThread" aria-live="polite"></section><aside class="ib-client" id="ibClient" aria-label="Client"></aside></div>`;
    renderFilters(); renderList(); renderThread(); renderClient();
  }
  function renderFilters(){
    const F = [['open', 'Open'], ['unread', 'Unread'], ['reply', 'Needs reply'], ['vip', 'VIP'], ['mine', 'Mine'], ['done', 'Done']];
    const cf = ui.clientFilter ? clientBy(ui.clientFilter) : null;
    $('#ibFilters').innerHTML = `<div class="ib-seg" role="group" aria-label="Filter">${F.map(f => `<button type="button" data-filter="${f[0]}" aria-pressed="${ui.filter === f[0]}">${f[1]}</button>`).join('')}</div>
      <div class="two-in"><select id="ibCh" aria-label="Channel"><option value="">All channels</option>${Object.keys(CH).map(k => `<option value="${k}"${ui.ch === k ? ' selected' : ''}>${CH[k].name}</option>`).join('')}</select>${SOC ? `<select id="ibAcc" aria-label="Account"><option value="">All accounts</option>${SOC.accounts().map(a => `<option value="${a.id}"${ui.acc === a.id ? ' selected' : ''}>${esc(SOC.accLabel(a))}</option>`).join('')}</select>` : ''}</div><input id="ibQ" type="search" placeholder="Search" aria-label="Search threads" value="${esc(ui.q)}">
      ${cf ? `<div class="ib-row-flex"><span class="ib-chip">Client: ${esc(cf.name)}</span><button class="dbtn sm" type="button" data-act="clear-client">Show everyone</button></div>` : ''}`;
  }
  /* client labels (assets/labels.js): read once at start, again when a thread is linked or labels change */
  const BL = window.BotanicaLabels || null;
  const labelsOf = (client, max) => { const h = BL && client ? BL.chips(client.id, { max }) : ''; return h ? `<div class="ib-lb" style="margin-top:6px">${h}</div>` : ''; };
  // the same visits Client 360 counts, so a label such as "Due a visit" never sits next to a different last or next visit
  async function crmFacts(){
    if (!window.BotanicaCRM) return; const T = await window.BotanicaCRM.tools(); FACTS = { by: {}, p80: 0 };
    T.clients.forEach(c => { const m = T.metrics(c), staff = {}; m.done.forEach(v => { staff[v.staffId] = (staff[v.staffId] || 0) + 1; }); FACTS.by[c.id] = { visits: m.visits, spend: m.spend, last: m.lastV || null, next: m.upcoming, staff, lastSvc: m.lastV ? m.lastV.serviceId : null }; });
    const sp = Object.values(FACTS.by).map(f => f.spend).sort((a, b) => a - b); FACTS.p80 = sp.length ? sp[Math.floor(sp.length * 0.8)] : 0;
  }
  async function relabel(){ if (!BL) return; try { await BL.refresh(); await crmFacts(); } catch (e) { console.warn('labels', e); return; } if ($('#ibClient')){ renderList(true); renderClient(); } }
  function renderList(keepScroll){
    const rows = $('#ibRows'); if (!rows) return; const st = rows.scrollTop;
    const L = filtered();
    rows.innerHTML = L.length ? L.map(t => {
      const m = matchClient(t), last = t.messages[t.messages.length - 1], vip = isVip(m.client, t);
      const sn = (t.kind === 'review' ? '★'.repeat(t.rating || 5) + ' ' : '') + (last.dir === 'out' ? 'You: ' : '') + last.text;
      return `<button type="button" class="ib-r${t.unread ? ' unread' : ''}" data-id="${t.id}" aria-current="${ui.sel === t.id}">${chIcon(t.channel)}<div style="min-width:0"><div class="nm"><span>${esc(nameOf(t))}</span>${vip ? '<span class="ib-chip vip">VIP</span>' : ''}</div><div class="sn">${esc(sn)}</div><div class="mt"><span class="ib-chip">${esc(kindLabel(t))}</span>${teamChip(t)}${SOC && SOC.pendingFor(t.id) ? '<span class="ib-chip ok">Reply waiting</span>' : ''}${t.history ? '' : slaChip(t)}${m.client ? '' : '<span class="ib-chip">New contact</span>'}</div>${labelsOf(m.client, 2)}</div><span class="tm">${ago(t.lastTs)}</span></button>`;
    }).join('') : live().length ? '<div class="ib-empty">No threads match. Try another filter.</div>' : '<div class="ib-empty">No account is connected, so nothing comes in here yet.<br><a href="inbox.html#connections">Connect the first one</a></div>';
    if (keepScroll) rows.scrollTop = st;
    updateBadges();
  }
  const teamChip = t => { const a = SOC && SOC.account(t.account); return a ? `<span class="ib-chip">${esc(a.team)}</span>` : ''; };
  function lastInbound(t){ return [...t.messages].reverse().find(m => m.dir === 'in'); }
  function renderThread(){
    const el = $('#ibThread'); if (!el) return;
    const t = S.threads.find(x => x.id === ui.sel);
    if (!t){ el.innerHTML = '<div class="ib-empty" style="margin:auto;max-width:360px"><b style="display:block;color:var(--ink);font-family:var(--tight);font-size:16px;margin-bottom:6px">Pick a thread</b>Every message from every channel lands here. Replies are drafted for you and never sent automatically.</div>'; return; }
    const c = ctxFor(t), vip = isVip(c.client, t), acc = SOC && SOC.account(t.account), pend = SOC && SOC.pendingFor(t.id);
    const sugg = c.post ? suggestFor(t, c) : [];
    el.innerHTML = `<div class="ib-th-head"><button type="button" class="dbtn sm ib-back" data-act="back">Back</button>${chIcon(t.channel)}<div class="ttl"><b>${esc(nameOf(t))} ${vip ? '<span class="ib-chip vip">VIP</span>' : ''}</b><span>${esc(kindLabel(t))}${t.subject ? ' &middot; ' + esc(t.subject) : ''}${t.handle ? ' &middot; ' + esc(t.handle) : ''}${acc ? `<br>To ${esc(acc.name)}, ${esc(acc.handle)}` : ''}</span></div>
        <span id="ibSlaHead">${slaChip(t)}</span>
        <select id="thAssign" aria-label="Assign to">${['unassigned', ...S.D.staff.map(s => s.id)].map(id => `<option value="${id}"${(t.assignee || 'unassigned') === id ? ' selected' : ''}>${id === 'unassigned' ? 'Unassigned' : esc(staffBy(id).name)}</option>`).join('')}</select>
        <select id="thStatus" aria-label="Status">${['open', 'waiting', 'done'].map(s => `<option value="${s}"${t.status === s ? ' selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
        <button type="button" class="dbtn sm ib-back" data-act="client-pane">Client</button></div>
      <div class="ib-msgs" id="ibMsgs">${t.messages.map(m => `<div class="ib-msg ${m.dir}">${t.kind === 'review' && m.dir === 'in' ? `<span class="stars" aria-label="${t.rating || 5} stars">${'★'.repeat(t.rating || 5)}${'☆'.repeat(5 - (t.rating || 5))}</span>` : ''}${esc(m.text)}<small>${fmtStamp(m.ts)}${m.dir === 'out' ? ' &middot; ' + esc(m.by && staffBy(m.by) ? staffBy(m.by).name : 'You') + ' &middot; ' + (m.tpl ? 'template, ' : '') + 'logged in demo' : ''}</small></div>`).join('')}${pend ? pendHtml(pend) : ''}</div>
      ${c.post ? `<div class="ib-ctx"><h3>Comment on: ${esc(c.post.title)} (${esc(TYPE_LABEL[c.post.type])}, ${esc(U.fmtDate(c.post.date))})</h3><div class="ib-sug">${sugg.length ? sugg.map((r, i) => `<button type="button" class="${i === 0 && r.score > 0 ? 'best' : ''}" data-act="use-pr" data-pr="${r.id}">${i === 0 && r.score > 0 ? 'Best match: ' : ''}${esc(r.label)}</button>`).join('') : '<span class="ib-muted">No prepared replies for this post.</span>'}</div><a class="ib-mono" href="content.html#post=${esc(c.post.id)}" style="display:inline-block;margin-top:6px">Open the post in the content studio</a></div>` : ''}
      <div class="ib-comp">${gateHtml(t)}<textarea id="cmpText" rows="4" aria-label="Reply" placeholder="Write a reply, or draft one with AI. In this demo nothing is really sent."></textarea>
        <div class="row"><button type="button" class="dbtn brass" data-act="draft">Draft with AI</button>
          <select id="cmpTpl" aria-label="Saved reply"><option value="">Saved reply...</option>${S.templates.filter(x => x.kinds === 'all' || x.kinds === t.kind || (x.kinds === 'dm' && t.kind === 'dm')).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
          <button type="button" class="dbtn" data-act="ins-free">Add next free times</button>
          <button type="button" class="dbtn" data-act="ins-link">Add booking link</button></div>
        <div id="cmpNote" class="fine" role="status"></div>
        <div class="row"><button type="button" class="dbtn pri" data-act="send"${gate(t).ok || gate(t).hold ? '' : ' disabled'}>${SOC && !SOC.canApprove() ? 'Ask for approval' : 'Approve and send (demo)'}</button><button type="button" class="dbtn" data-act="copy">Copy</button><button type="button" class="dbtn" data-act="done">Mark done</button><span class="fine">Tone: ${esc((TONES[S.settings.tone] || TONES.warm).label)} (change in Saved replies)</span></div></div>`;
    const mm = $('#ibMsgs'); if (mm) mm.scrollTop = mm.scrollHeight;
  }
  /* what the safety rules say about this thread before anything is typed */
  const gate = t => SOC ? SOC.check(t, { text: 'x' }) : { ok: true };
  const stopBox = r => `<div class="so-stop${r.held || r.hold || r.code === 'read-only' ? ' hold' : ''}" data-code="${esc(r.code)}"><div><b>${esc(r.reason)}</b>${esc(r.why || '')}</div>${r.offer === 'template' ? '<button type="button" class="dbtn pri" data-act="tpl-open">Choose a template</button>' : ''}${['paused', 'pause-all', 'expired', 'not-connected', 'read-only'].includes(r.code) ? '<a class="dbtn" href="inbox.html#connections">Open Connections</a>' : ''}</div>`;
  function gateHtml(t){
    if (!SOC) return '';
    const r = gate(t), w = SOC.windowOf(t), X = SOC.util;
    if (r.code === 'pending') return '';
    if (!r.ok) return `<div id="cmpGate">${stopBox(r)}</div>`;
    if (r.tag) return '<div id="cmpGate" class="so-win"><i class="so-light warn"></i><span>The 24 hours are over. A person may still answer for up to 7 days. No offers or promotions in this message.</span></div>';
    return `<div id="cmpGate">${w.applies ? `<div class="so-win"><i class="so-light ${w.left < 3 * X.HOUR ? 'warn' : 'ok'}"></i><span>You can answer freely for another ${esc(X.span(w.left))}. After that ${t.channel === 'wa' ? 'WhatsApp needs a template' : 'the window closes'}.</span></div>` : ''}</div>`;
  }
  const pendText = x => { const X = SOC.util, a = SOC.account(x.acc); return x.status === 'approval' ? 'Waiting for approval' : x.status === 'held' ? x.reason + ' Tries again ' + X.stamp(x.sendAfter) + '.' : SOC.state().pauseAll ? 'Waiting: everything is paused' : a && a.paused ? 'Waiting: this account is paused' : 'Leaves in ' + X.span(Math.max(1000, x.sendAfter - Date.now())); };
  const pendHtml = x => `<div class="ib-msg out pend" data-status="${x.status}">${esc(x.text)}<small data-pend="${x.id}">${esc(pendText(x))}</small><div class="so-acts">${x.status === 'approval' && SOC.canApprove() ? `<button type="button" class="dbtn sm pri" data-soc="approve" data-id="${x.id}">Approve</button>` : ''}${SOC.canEdit() ? `<button type="button" class="dbtn sm" data-soc="cancel" data-id="${x.id}">Cancel</button>` : ''}</div></div>`;
  function templateModal(t){
    const c = ctxFor(t), has = SOC.state().optins[t.account + ':' + (t.phone || t.id)], fill = s => s.replace('{first_name}', c.first || 'there');
    modal.innerHTML = `<form method="dialog" class="so-dlg" id="waTplForm"><h2 id="modalTitle">Send an approved template</h2><p>WhatsApp accepts only these after 24 hours. Sample templates, not submitted to Meta.</p>
      <div class="so-tpl">${SOC.WA_TEMPLATES.map((x, i) => `<label><input type="radio" name="waTpl" value="${x.id}"${i ? '' : ' checked'}><span><b>${esc(x.name)}</b>${esc(fill(x.text))}</span></label>`).join('')}</div>
      ${has ? `<p class="so-note">Agreement recorded: ${esc(has.how)}.</p>` : `<div><label for="waOpt"><b>How did the client agree to WhatsApp messages from the salon?</b></label><select id="waOpt" required><option value="">Choose...</option><option>Ticked it on the booking form</option><option>Told us at the salon</option><option>Asked us on WhatsApp to message</option></select></div>`}
      <p class="fine">Meta may charge for templates.</p>
      <div class="acts"><button class="dbtn" type="button" data-act="modal-close">Cancel</button><button class="dbtn pri" type="submit">Approve and send (demo)</button></div></form>`;
    modal.showModal();
  }
  function afterSubmit(t, r){
    renderList(true);
    if (r.item){ renderThread(); toast(r.held ? 'Saved and held. ' + r.reason : r.item.status === 'approval' ? 'Saved. Someone who can approve will see it.' : 'Approved. You have a few seconds to cancel.'); }
    else { const n = $('#cmpNote'); if (n) n.innerHTML = stopBox(r); if (r.code === 'empty'){ n.innerHTML = ''; toast(r.reason); $('#cmpText').focus(); } }
  }
  function suggestFor(t, c){
    const s = (c.text || '').toLowerCase(), intent = intentOf(c.text, t);
    return (c.post.replies || []).map(r => {
      let sc = r.keywords.reduce((a, k) => a + (s.includes(k.toLowerCase()) ? 2 : 0), 0);
      if (r.intent === intent) sc += 3;
      return Object.assign({ score: sc }, r);
    }).sort((a, b) => b.score - a.score);
  }
  function renderClient(){
    const el = $('#ibClient'); if (!el) return;
    const t = S.threads.find(x => x.id === ui.sel);
    if (!t){ el.innerHTML = '<div class="ib-empty">Client details appear here.</div>'; return; }
    const c = ctxFor(t), cl = c.client, f = c.facts, m = c.match;
    const crm = cl ? (S.crm ? 'crm.html#client=' + encodeURIComponent(cl.id) : 'dashboard.html#clients') : '';
    const sc = cl ? engagement(cl.id) : engagementHandle(t.handle || t.name);
    const target = c.svcId || c.cat, link = bookLink(c.stylistId, target, false);
    el.innerHTML = `<div style="display:flex;gap:10px;align-items:center">${chIcon(t.channel)}<div><h2>${esc(nameOf(t))}</h2><span class="ib-mono ib-muted">${esc(t.handle || t.phone || t.email || '')}</span></div></div>
      ${cl ? `<div class="ib-row-flex"><span class="ib-chip ok">Matched by ${esc(m.by)}</span>${isVip(cl, t) ? '<span class="ib-chip vip">VIP: top 20% by spend</span>' : ''}</div>${labelsOf(cl)}
      <dl><dt>Phone</dt><dd>${esc(cl.phone || '-')}</dd><dt>Email</dt><dd>${esc(cl.email || '-')}</dd><dt>Last visit</dt><dd>${f.last ? esc(U.fmtDate(f.last.date)) + (svcBy(f.last.serviceId) ? ', ' + esc(svcBy(f.last.serviceId).name) : '') : 'None yet'}</dd><dt>Next</dt><dd>${f.next ? esc(U.fmtDate(f.next.date)) + ' at ' + esc(f.next.start) : 'Nothing booked'}</dd><dt>Favourite</dt><dd>${f.fav ? esc(stName(f.fav)) : '-'}</dd><dt>Visits</dt><dd>${f.visits} &middot; ${esc(U.money(f.spend))} (sample data)</dd><dt>Engagement</dt><dd>${esc(sc.label)} &middot; ${sc.n} interactions in 30 days</dd></dl>
      <div class="acts"><a class="dbtn" href="${esc(crm)}">${S.crm ? 'Open client profile' : 'Open in dashboard'}</a><a class="dbtn" href="inbox.html#client=${esc(cl.id)}" data-native>All their threads</a></div>`
      : `<div class="ib-row-flex"><span class="ib-chip warn">No client matched</span></div>
      ${m.maybe ? `<div class="box"><h3>Possible match</h3><p style="margin:0 0 8px;font-size:14px">${esc(m.maybe.name)}</p><button class="dbtn sm pri" type="button" data-act="link" data-cid="${esc(m.maybe.id)}">Link to ${esc(first(m.maybe.name))}</button></div>` : ''}
      <div class="box"><h3>Link to a client</h3><div class="field"><select id="lnkSel" aria-label="Client"><option value="">Choose...</option>${S.D.clients.slice().sort((a, b) => a.name < b.name ? -1 : 1).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></div><div class="acts" style="margin-top:8px"><button class="dbtn sm" type="button" data-act="link-sel">Link</button><button class="dbtn sm pri" type="button" data-act="add-client">Add as new client</button></div></div>
      <dl><dt>Engagement</dt><dd>${esc(sc.label)} &middot; ${sc.n} interactions</dd></dl>`}
      <div class="box"><h3>Book quickly</h3><p style="margin:0 0 8px;font-size:13px">${esc(stName(c.stylistId))} &middot; ${esc(svcBy(c.svcId) ? svcBy(c.svcId).name : CATS[c.cat])}</p><div class="acts"><a class="dbtn pri sm" href="${esc(link)}" target="_blank" rel="noopener">Open booking page</a><button class="dbtn sm" type="button" data-act="copy-link" data-link="${esc(bookLink(c.stylistId, target))}">Copy link</button></div><p class="ib-note">Deep link: stylist and service pre-selected on book.html.</p></div>
      <label class="ib-row-flex" style="font-size:13px"><input type="checkbox" id="thVip"${t.vip ? ' checked' : ''}> Mark this thread as VIP</label>`;
  }
  /* engagement from interactions */
  const W = { dm: 3, comment: 2, mention: 3, review: 4, like: 0.5 };
  function engagementOf(list){
    const cut = Date.now() - 30 * DAY, rec = list.filter(i => i.ts >= cut);
    const pts = rec.reduce((a, i) => a + (W[i.type] || 1), 0);
    return { n: rec.length, pts, label: pts >= 25 ? 'Hot' : pts >= 8 ? 'Warm' : rec.length ? 'Light' : 'Quiet' };
  }
  const engagement = id => engagementOf(S.interactions.filter(i => i.clientId === id));
  const engagementHandle = h => engagementOf(S.interactions.filter(i => !i.clientId && h && (i.handle || '').toLowerCase().replace('@', '') === String(h).toLowerCase().replace('@', '')));

  function recordInteraction(t, ts, type){
    const m = matchClient(t);
    S.interactions.push(Object.assign(m.client ? { clientId: m.client.id } : { handle: t.handle || t.name }, { channel: t.channel, type: type || (t.kind === 'email' ? 'dm' : t.kind === 'qa' ? 'comment' : t.kind), ts, threadId: t.id }));
    saveI();
  }
  const SIM = [
    { channel: 'ig', kind: 'dm', ci: 20, text: 'Hi! Is Isolde free for a gloss next Tuesday?' },
    { channel: 'wa', kind: 'dm', ci: 21, text: 'Hi, how much is a blowdry for long hair?' },
    { channel: 'ig', kind: 'comment', ci: 22, postId: 'p_d10', text: 'Stunning! Do you have any slots free in January?' },
    { channel: 'tt', kind: 'comment', handle: '@lauraloves.hair', text: 'where is the salon?', postId: 'p_d18' },
    { channel: 'fb', kind: 'dm', ci: 23, text: 'Hello, can I book a restyle with Lou?' },
    { channel: 'ig', kind: 'dm', handle: '@new.in.swords', text: 'Hi, how much is a balayage? I have long dark hair.' }
  ];
  let simN = 0;
  function simulate(){
    const on = d => { const a = SOC && SOC.account(SOC.defaultAccount(d.channel)); return !SOC || (a && a.status === 'connected' && !(a.tokenExp && a.tokenExp < Date.now())); };
    if (!SIM.some(on)){ toast('No account is connected, so nothing comes in.'); return; }
    let d; do { d = SIM[simN++ % SIM.length]; } while (!on(d)); const c = d.ci != null ? S.D.clients[d.ci] : null;
    const t = { id: uid('th'), account: SOC ? SOC.defaultAccount(d.channel) : '', channel: d.channel, kind: d.kind, status: 'open', assignee: 'emma-sophie', unread: true, sample: true, vip: false, postId: d.postId || null, messages: [{ id: uid('m'), dir: 'in', text: d.text, ts: Date.now(), by: '' }], firstInTs: Date.now(), firstReplyTs: null, lastTs: Date.now() };
    if (c){ t.name = c.name; if (d.channel === 'wa') t.phone = c.phone; else { t.handle = hnd(c); S.handles[d.channel + ':' + t.handle.toLowerCase()] = c.id; } saveH(); }
    else { t.handle = d.handle; t.name = d.handle.replace('@', ''); }
    if (SOC && !SOC.ingest(t.account, t.id)) return;
    S.threads.unshift(t); saveT(); recordInteraction(t, t.lastTs); ui.filter = 'open';
    renderFilters(); renderList(); toast('New ' + CH[d.channel].name + ' ' + d.kind + ' from ' + nameOf(t));
  }

  async function doDraft(t){
    const box = $('#cmpText'), note = $('#cmpNote'), btn = $('[data-act="draft"]');
    btn.disabled = true; note.textContent = 'Drafting...';
    const c = ctxFor(t), cl = c.client, f = c.facts;
    const input = { name: cl ? cl.name : (t.name || ''), message: c.text, channel: CH[t.channel].name, kind: t.kind, thread: t.messages.map(m => ({ from: m.dir === 'in' ? 'client' : 'salon', text: m.text })), tone: (TONES[S.settings.tone] || TONES.warm).label, intent: c.intent, rating: t.rating || null,
      lastVisit: f && f.last ? f.last.date : null, favouriteStylist: f && f.fav ? stName(f.fav) : null, nextBooking: f && f.next ? f.next.date + ' ' + f.next.start : null, stylist: stName(c.stylistId), service: svcBy(c.svcId) ? svcBy(c.svcId).name : CATS[c.cat], bookingLink: bookLink(c.stylistId, c.svcId || c.cat) };
    const ai = await callAI('reply', input, cl && cl.id);
    const local = await localReply(t, c);
    let text = local.text, src = local.src, check = local.check;
    if (ai.text && !ai.demo){ text = ai.text; src = 'AI draft (your own AI account)'; }
    else if (ai.text && ai.demo) src = 'Template + client facts (the AI module is in demo mode, so no model was called)';
    else if (ai.absent) src = 'Template + client facts (the AI module is not loaded)';
    else if (ai.blocked) src = 'Template + client facts (AI not used: ' + ai.blocked + ')';
    box.value = text; btn.disabled = false;
    note.innerHTML = esc(src) + '. Edit before logging.' + (check ? ` <span class="check">Check before sending: ${esc(check)}</span>` : '');
    box.focus();
  }
  async function useTemplate(t, id){
    const tp = S.templates.find(x => x.id === id); if (!tp) return;
    const c = ctxFor(t);
    $('#cmpText').value = await resolveVars(tp.text, { client: c.client, first: c.first, stylistId: c.stylistId, svcId: c.svcId, cat: c.cat });
    $('#cmpNote').textContent = 'Saved reply "' + tp.name + '" with this client\'s details filled in.';
  }
  async function usePostReply(t, rid){
    const c = ctxFor(t), r = c.post && c.post.replies.find(x => x.id === rid); if (!r) return;
    $('#cmpText').value = await resolveVars(r.text, { client: c.client, first: c.first, stylistId: c.post.stylistId, svcId: c.post.serviceId, cat: c.post.cat });
    $('#cmpNote').textContent = 'Prepared reply "' + r.label + '" from this post. Edit before logging.';
  }
  function sendDemo(t){
    const box = $('#cmpText'), txt = box.value.trim();
    if (!txt){ toast('Write or draft a reply first.'); box.focus(); return; }
    if (!SOC){ logOut(t, { text: txt }); renderList(true); renderThread(); return; }
    afterSubmit(t, SOC.submit(t, { text: txt, name: nameOf(t) }));
  }
  // the outbox says this one has left: write it into the thread
  function logOut(t, x){
    const now = Date.now();
    t.messages.push({ id: uid('m'), dir: 'out', text: x.text, ts: now, by: S.settings.me, tpl: x.tpl || undefined });
    if (!t.firstReplyTs) t.firstReplyTs = now;
    t.lastTs = now; t.unread = false; t.status = ['review', 'comment', 'qa', 'mention'].includes(t.kind) ? 'done' : 'waiting';
    saveT();
  }
  /* sample conversations that come in when an account is connected in the demo */
  const ARRIVALS = {
    'ig-academy': [['dm', '@sample.trainee', 'Hi! Is there an evening option for the cutting course?', 38], ['dm', '@sample.model', 'Hey, do you still need colour models this month?', 150], ['comment', '@sample.barber', 'How do I apply for this?', 260]],
    'mail-academy': [['email', '', 'Hello, could you send me details of the freehand colour course?', 95], ['email', '', 'Can my employer pay for the course by invoice?', 420]]
  };
  function arrive(acc){
    const mine = S.threads.filter(t => t.account === acc.id); if (mine.length) return mine.filter(t => t.status !== 'done').length;
    const now = Date.now(); let n = 0;
    (ARRIVALS[acc.id] || []).forEach((a, i) => {
      if (!SOC.ingest(acc.id, 'demo-' + i)) return;
      const ts = now - a[3] * MIN, t = { id: uid('th'), account: acc.id, channel: acc.ch, kind: a[0], status: 'open', assignee: 'jen', unread: true, sample: true, vip: false, name: a[1] ? a[1].slice(1) : 'Course enquiry (sample)', messages: [{ id: uid('m'), dir: 'in', text: a[2], ts, by: '' }], firstInTs: ts, firstReplyTs: null, lastTs: ts };
      if (a[1]) t.handle = a[1]; else { t.email = 'enquiry' + (i + 1) + '@example.com'; t.subject = 'Course enquiry'; }
      S.threads.push(t); recordInteraction(t, ts); n++;
    });
    saveT(); return n;
  }
  function redrawThread(){ const b = $('#cmpText'), v = b ? b.value : '', p = b && document.activeElement === b ? b.selectionStart : -1; renderThread(); const n = $('#cmpText'); if (n && v){ n.value = v; if (p >= 0){ n.focus(); n.setSelectionRange(p, p); } } }
  if (SOC && PAGE === 'inbox') SOC.bind({
    threads: () => S.threads, toast, arrive,
    onSent: (t, x) => { logOut(t, x); toast('Reply left the queue. Demo: nothing was really sent.'); },
    refresh(kind, arg){
      if (kind === 'show-account'){ ui.acc = arg; ui.ch = ''; ui.filter = 'open'; ui.sel = null; ui.pane = 'list'; ui.clientFilter = null; if (location.hash === '#inbox') route(); else location.hash = 'inbox'; return; }
      if (ui.view === 'connections'){ if (kind !== 'outbox') renderConnections(); updateBadges(); }
      else if (ui.view === 'inbox' && $('#ibRows')){ renderList(true); redrawThread(); }
    }
  });
  setInterval(() => { const el = $('[data-pend]'); if (!el || !SOC) return; const x = SOC.state().outbox.find(i => i.id === el.dataset.pend); if (x) el.textContent = pendText(x); }, 1000);

  /* ---------------- saved replies ---------------- */
  function renderReplies(){
    tools.innerHTML = '<button class="dbtn pri" type="button" data-act="tpl-new">New saved reply</button>';
    view.innerHTML = `<section class="panel"><h2>Voice and response targets</h2><div class="fields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
      <div class="field"><label for="setTone">Tone for AI and template drafts</label><select id="setTone">${Object.keys(TONES).map(k => `<option value="${k}"${S.settings.tone === k ? ' selected' : ''}>${esc(TONES[k].label)}</option>`).join('')}</select></div>
      ${Object.keys(CH).map(k => `<div class="field"><label for="sla-${k}">${esc(CH[k].name)} first reply (min)</label><input id="sla-${k}" data-sla-in="${k}" type="number" min="5" step="5" value="${S.settings.sla[k]}"></div>`).join('')}</div>
      <p class="ib-note">Variables you can use in any saved reply: ${VARS.map(v => `<code class="ib-code" style="display:inline;padding:0 4px">{${v}}</code>`).join(' ')}. They are filled from the client's record when you insert the reply.</p></section>
      <div class="ib-tpl-grid">${S.templates.map(t => `<article class="ib-tpl"><h3>${esc(t.name)}</h3><span class="ib-chip">${t.kinds === 'all' ? 'Any channel' : esc(KIND[t.kinds] || t.kinds)}</span><p>${esc(t.text)}</p><div class="ib-row-flex"><button class="dbtn sm" type="button" data-act="tpl-edit" data-id="${t.id}">Edit</button><button class="dbtn sm warn" type="button" data-act="tpl-del" data-id="${t.id}">Delete</button></div></article>`).join('')}</div>`;
  }
  function tplModal(id){
    const t = S.templates.find(x => x.id === id) || { name: '', kinds: 'all', text: '' };
    modal.innerHTML = `<form method="dialog" id="tplForm"><h2 id="modalTitle">${id ? 'Edit' : 'New'} saved reply</h2>
      <div class="field"><label for="tpN">Name</label><input id="tpN" value="${esc(t.name)}" required></div>
      <div class="field"><label for="tpK">Use for</label><select id="tpK"><option value="all">Any channel</option>${Object.keys(KIND).map(k => `<option value="${k}"${t.kinds === k ? ' selected' : ''}>${KIND[k]}</option>`).join('')}</select></div>
      <div class="field"><label for="tpT">Text</label><textarea id="tpT" rows="5">${esc(t.text)}</textarea><span class="hint">Variables: ${VARS.map(v => '{' + v + '}').join(' ')}</span></div>
      <div class="acts"><div></div><div><button class="dbtn" type="button" data-act="modal-close">Cancel</button><button class="dbtn pri" type="submit" data-id="${esc(id || '')}">Save</button></div></div></form>`;
    modal.showModal();
  }

  /* ---------------- analytics ---------------- */
  function postsByCampaign(){ const m = {}; S.posts.forEach(p => { m[campaignOf(p)] = p; m[refCode(p)] = p; }); return m; }
  function renderAnalytics(){
    tools.innerHTML = '<a class="dbtn" href="inbox.html#inbox">Back to the inbox</a>';
    const cut = Date.now() - 30 * DAY, rec = S.interactions.filter(i => i.ts >= cut), byCh = {};
    Object.keys(CH).forEach(k => byCh[k] = { n: 0, threads: 0, resp: [], met: 0, tot: 0 });
    rec.forEach(i => { if (byCh[i.channel]) byCh[i.channel].n++; });
    const all = live().filter(t => t.firstInTs >= cut);
    all.forEach(t => { const b = byCh[t.channel]; b.threads++; if (t.firstReplyTs){ const r = t.firstReplyTs - t.firstInTs; b.resp.push(r); b.tot++; if (r <= (S.settings.sla[t.channel] || 60) * MIN) b.met++; } });
    const allResp = [].concat(...Object.values(byCh).map(b => b.resp)), met = Object.values(byCh).reduce((a, b) => a + b.met, 0), tot = Object.values(byCh).reduce((a, b) => a + b.tot, 0);
    const maxN = Math.max(1, ...Object.values(byCh).map(b => b.n));
    const days = [...Array(30)].map((_, i) => { const s = Date.now() - (29 - i) * DAY, d0 = new Date(s).setHours(0, 0, 0, 0); return rec.filter(x => x.ts >= d0 && x.ts < d0 + DAY).length; }), maxD = Math.max(1, ...days);
    // clients
    const per = {}; rec.forEach(i => { const k = i.clientId || ('h:' + i.handle); (per[k] = per[k] || { cid: i.clientId, handle: i.handle, list: [] }).list.push(i); });
    const top = Object.values(per).map(p => Object.assign(p, engagementOf(p.list))).sort((a, b) => b.pts - a.pts).slice(0, 10);
    // posts + attribution
    const pm = postsByCampaign(), att = S.attrib.map(a => Object.assign({ post: pm[a.campaign] || pm[a.ref] || null }, a));
    const pubs = S.posts.filter(p => p.status === 'published').map(p => {
      const a = att.filter(x => x.post && x.post.id === p.id), m = p.metrics || {};
      return { p, inter: (m.likes || 0) + (m.comments || 0) + (m.saves || 0) + (m.shares || 0), bookings: a.length, rev: a.reduce((s, x) => s + (x.price || 0), 0) };
    }).sort((a, b) => b.bookings - a.bookings || b.inter - a.inter);
    const sample = S.posts.find(p => p.status !== 'published' && p.type === 'reel');
    view.innerHTML = `<div class="kpis">
      <div class="kpi"><div class="k">Interactions, 30 days</div><div class="v">${rec.length}</div><div class="s">${top.length} people or handles</div></div>
      <div class="kpi"><div class="k">Open threads</div><div class="v">${live().filter(t => t.status !== 'done').length}</div><div class="s">${live().filter(needsReply).length} need a reply</div></div>
      <div class="kpi"><div class="k">Median first reply</div><div class="v">${allResp.length ? fmtDur(median(allResp)) : '-'}</div><div class="s">${tot} replied threads</div></div>
      <div class="kpi"><div class="k">Reply target met</div><div class="v">${tot ? Math.round(met / tot * 100) + '%' : '-'}</div><div class="s">per-channel targets in Saved replies</div></div></div>
      <div class="two"><section class="panel"><h2>Channels <small>last 30 days</small></h2><div class="ib-bars">${Object.keys(CH).map(k => { const b = byCh[k]; return `<div class="ib-bar-row"><span class="lb">${chIcon(k, true)}${esc(CH[k].name)}</span><div class="bar" aria-hidden="true"><i style="width:${Math.round(b.n / maxN * 100)}%"></i></div><span class="val">${b.n} interactions &middot; ${b.resp.length ? 'reply ' + fmtDur(median(b.resp)) : 'no replies'}</span></div>`; }).join('')}</div></section>
      <section class="panel"><h2>Interactions per day</h2><div class="ib-spark" role="img" aria-label="Interactions per day, last 30 days">${days.map((n, i) => `<i style="height:${Math.max(3, Math.round(n / maxD * 100))}%" title="${n}"></i>`).join('')}</div><p class="ib-note">Likes, comments, DMs, mentions and reviews, matched to clients where possible. The CRM reads the same list.</p></section></div>
      <section class="panel"><h2>Most engaged clients <small>score: DM 3, comment 2, mention 3, review 4, like 0.5</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Client or handle</th><th>Level</th><th class="num">Interactions</th><th class="num">Score</th><th class="hide-m">Channels</th></tr></thead><tbody>
      ${top.map(p => { const cl = p.cid ? clientBy(p.cid) : null, chs = [...new Set(p.list.map(i => i.channel))]; return `<tr><td>${cl ? `<a href="${S.crm ? 'crm.html#client=' + encodeURIComponent(cl.id) : 'inbox.html#client=' + encodeURIComponent(cl.id)}" data-native>${esc(cl.name)}</a>` : esc(p.handle || 'unknown') + ' <span class="ib-chip">new contact</span>'}</td><td><span class="pill st-${p.label === 'Hot' ? 'arrived' : p.label === 'Warm' ? 'done' : 'booked'}">${p.label}</span></td><td class="num">${p.n}</td><td class="num">${p.pts}</td><td class="hide-m">${chs.map(c => chIcon(c, true)).join(' ')}</td></tr>`; }).join('')}</tbody></table></div></section>
      <section class="panel"><h2>Top posts and bookings they led to <small>sample figures, not real reach</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Post</th><th class="hide-m">Type</th><th class="num hide-m">Reach</th><th class="num">Interactions</th><th class="num hide-m">Link taps</th><th class="num">Bookings</th><th class="num">Value</th></tr></thead><tbody>
      ${pubs.map(x => `<tr><td><a href="content.html#post=${esc(x.p.id)}" data-native>${esc(x.p.title)}</a><br><span class="ib-mono ib-muted">${esc(U.fmtDate(x.p.date))}</span></td><td class="hide-m">${esc(TYPE_LABEL[x.p.type])}</td><td class="num hide-m">${x.p.metrics.reach.toLocaleString('en-IE')}</td><td class="num">${x.inter}</td><td class="num hide-m">${x.p.metrics.clicks}</td><td class="num">${x.bookings}</td><td class="num">${esc(U.money(x.rev))}</td></tr>`).join('')}</tbody></table></div>
      <p class="ib-note">Attribution counts a booking when the visitor arrived with a post's ?utm_campaign or ?ref code (30-day window) and then booked. Value is the booking's "from" price. The seeded links are sample data; a real booking made after landing on a tracked link is added automatically.</p></section>
      <section class="panel"><h2>How a post is tracked</h2><p style="margin:0 0 8px;font-size:14px">Every caption link carries a campaign name and a short referral code. Example for "${esc(sample ? sample.title : 'a reel')}":</p><code class="ib-code">${esc(sample ? postLink(sample, 'ig') : '')}</code><p class="ib-note">To switch on live tracking, add <code>&lt;script src="assets/mod-inbox.js" defer&gt;&lt;/script&gt;</code> after api.js on book.html. It only reads the link and records the booking; it shows nothing on the page.</p>
      <p style="margin:10px 0 4px;font-size:14px"><b>Live bookings tracked so far:</b> ${S.attrib.filter(a => a.live).length}</p></section>`;
  }

  /* ---------------- connections ---------------- */
  // Accounts, safety rules, limits and the go-live steps live in connect-social.js.
  function renderConnections(){
    if (!SOC || !SOC.render){ tools.innerHTML = ''; view.innerHTML = '<p class="ib-banner">The accounts module (assets/connect-social.js) did not load.</p>'; return; }
    SOC.render(view, tools, { icon: chIcon, checks: () => ls.get('conn', {}) });
  }

  /* ---------------- content studio: calendar ---------------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const pst = s => `<span class="pill st-${s === 'draft' ? 'pending' : s === 'approved' ? 'approved' : s === 'scheduled' ? 'booked' : 'done'}">${s}</span>`;
  function renderCalendar(){
    const { y, m } = ui.cal, last = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const iso = d => y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    const cnt = { reel: 0, carousel: 0, post: 0, story: 0 }, mp = S.posts.filter(p => p.date.startsWith(y + '-' + String(m + 1).padStart(2, '0')));
    mp.forEach(p => cnt[p.type]++);
    tools.innerHTML = `<select id="stFilter" class="dbtn" aria-label="Status filter"><option value="">All statuses</option>${['draft', 'approved', 'scheduled', 'published'].map(s => `<option value="${s}"${ui.cal.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select><button class="dbtn pri" type="button" data-act="post-new">New post</button>`;
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="cm-day out" data-empty="1"></div>';
    for (let d = 1; d <= last; d++){
      const ds = iso(d), ps = mp.filter(p => p.date === ds && (!ui.cal.status || p.status === ui.cal.status)).sort((a, b) => a.time < b.time ? -1 : 1);
      const dk = U.dayKey(ds), closed = !(S.D.settings.salonHours || {})[dk];
      cells += `<div class="cm-day${ds === U.today() ? ' today' : ''}${closed ? ' closed' : ''}" data-empty="${ps.length || SEASON[ds] ? 0 : 1}"><div class="dn" data-dow="${DOW[(lead + d - 1) % 7]}"><span>${d}</span>${SEASON[ds] ? `<em>${esc(SEASON[ds])}</em>` : ''}</div>${ps.map(p => `<button type="button" class="cm-p t-${p.type} s-${p.status}" data-post="${p.id}"><b>${esc(p.title)}</b><span>${TYPE_LABEL[p.type]} &middot; ${p.time} &middot; ${p.status}</span></button>`).join('')}</div>`;
    }
    view.innerHTML = `<div class="kpis"><div class="kpi"><div class="k">Reels</div><div class="v">${cnt.reel}</div><div class="s">this month</div></div><div class="kpi"><div class="k">Carousels</div><div class="v">${cnt.carousel}</div><div class="s">this month</div></div><div class="kpi"><div class="k">Posts and stories</div><div class="v">${cnt.post + cnt.story}</div><div class="s">${cnt.post} posts, ${cnt.story} stories</div></div><div class="kpi"><div class="k">Waiting for approval</div><div class="v">${mp.filter(p => p.status === 'draft').length}</div><div class="s">${mp.filter(p => p.status === 'approved').length} approved, ${mp.filter(p => p.status === 'scheduled').length} scheduled</div></div></div>
      <div class="cm-bar"><button class="dbtn" type="button" data-act="cal-prev" aria-label="Previous month">&lsaquo;</button><span class="dlabel">${MONTHS[m]} ${y}</span><button class="dbtn" type="button" data-act="cal-next" aria-label="Next month">&rsaquo;</button><button class="dbtn" type="button" data-act="cal-jan">January 2027 plan</button>
      <span class="cm-legend"><span><i style="background:#B26E3C"></i>Reel</span><span><i style="background:#2F4A3A"></i>Carousel</span><span><i style="background:#7F9B84"></i>Post</span><span><i style="background:#6C7FA0"></i>Story</span></span></div>
      <div class="cm-grid">${DOW.map(d => `<div class="cm-dow">${d}</div>`).join('')}${cells}</div>
      <p class="ib-note">Sample content for the owner to approve. Seasonal dates are marked in brass. Nothing is posted: "scheduled" only marks the plan until the accounts are connected.</p>`;
    updateBadges();
  }
  function renderQueue(){
    tools.innerHTML = '';
    const order = { draft: 0, approved: 1, scheduled: 2, published: 3 };
    const L = S.posts.filter(p => p.status !== 'published').sort((a, b) => order[a.status] - order[b.status] || (a.date < b.date ? -1 : 1));
    view.innerHTML = `<section class="panel cm-queue"><h2>Approval queue <small>${L.filter(p => p.status === 'draft').length} waiting for the owner</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Post</th><th class="hide-m">Stylist</th><th>Status</th><th></th></tr></thead><tbody>
      ${L.map(p => `<tr><td class="num">${esc(U.fmtDate(p.date))}<br>${p.time}</td><td><b>${esc(p.title)}</b><br><span class="ib-mono ib-muted">${TYPE_LABEL[p.type]} &middot; ${p.platforms.map(x => PLATS[x].split(' ')[0]).join(', ')}</span></td><td class="hide-m">${esc(stName(p.stylistId))}</td><td>${pst(p.status)}${p.approval ? `<br><span class="ib-mono ib-muted">by ${esc(p.approval.by)}</span>` : ''}</td><td class="num"><button class="dbtn sm" type="button" data-post="${p.id}">Review</button>${p.status === 'draft' ? ` <button class="dbtn sm pri" type="button" data-act="approve" data-id="${p.id}">Approve</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="ib-note">Only the owner approves. Editing the text, media, date or stylist of an approved post sends it back to draft.</p></section>`;
    updateBadges();
  }
  const hashOf = p => JSON.stringify([p.title, p.date, p.time, p.type, p.stylistId, p.serviceId, p.captions, p.media && (p.media.img || p.media.file), p.slides]);
  function approve(p){ p.status = 'approved'; p.approval = { by: 'Emma Sophie (owner)', ts: Date.now() }; saveP(); }

  /* ---------------- editor ---------------- */
  function openEditor(id, isNew){
    let p = S.posts.find(x => x.id === id);
    if (isNew){ const t = U.today(); p = mkPost({ id: uid('p'), date: ui.cal.y + '-' + String(ui.cal.m + 1).padStart(2, '0') + '-15', time: '12:00', type: 'post', title: 'New post', season: '', stylistId: 'emma-sophie', serviceId: 'colour', hook: 'Write the first line here.', body: '' }); p._new = true; }
    ui.edit = JSON.parse(JSON.stringify(p)); ui.edit._orig = isNew ? null : hashOf(p); ui.tab = ui.edit.platforms[0];
    drawEditor(); modal.classList.add('wide'); modal.showModal();
  }
  function drawEditor(){
    const p = ui.edit, tab = ui.tab;
    const locked = p.status === 'published';
    const waiting = S.threads.filter(t => t.postId === p.id && t.status !== 'done').length;
    const tabs = p.platforms.map(x => `<button type="button" role="tab" aria-selected="${tab === x}" data-tab="${x}">${esc(PLATS[x])}</button>`).join('') + `<button type="button" role="tab" aria-selected="${tab === 'replies'}" data-tab="replies">Ready replies (${p.replies.length})</button><button type="button" role="tab" aria-selected="${tab === 'track'}" data-tab="track">Tracking</button>`;
    let panel = '';
    if (PLATS[tab]){
      const c = p.captions[tab] || (p.captions[tab] = { first: '', body: '', cta: ctaText(p), tags: [] });
      const full = composeCaption(p, tab), lim = tab === 'ig' ? 2200 : tab === 'tt' ? 2200 : tab === 'gbp' ? 1500 : 5000;
      panel = `<div class="field"><label for="cFirst">First line (the part seen before "more")</label><input id="cFirst" data-cap="first" value="${esc(c.first)}"><span class="cnt${c.first.length > 125 ? ' over' : ''}">${c.first.length} / 125 shown</span></div>
        ${tab === 'tt' ? '' : `<div class="field"><label for="cBody">Caption</label><textarea id="cBody" data-cap="body">${esc(c.body)}</textarea></div>`}
        <div class="fields"><div class="field"><label for="cCta">Call to action</label><input id="cCta" data-cap="cta" value="${esc(c.cta)}"></div>${(tab === 'ig' || tab === 'tt') ? `<div class="field" style="grid-column:span 2"><label for="cTags">Hashtags (exactly 3)</label><input id="cTags" data-cap="tags" value="${esc((c.tags || []).join(' '))}"></div>` : ''}</div>
        <div class="ib-row-flex"><button class="dbtn brass" type="button" data-act="ai-cap">Write with AI</button><span class="fine ib-muted" id="capNote" role="status"></span></div>
        <div class="field"><span class="lbl">Preview as it would be posted</span><pre class="ib-code">${esc(full)}</pre><span class="cnt${full.length > lim ? ' over' : ''}">${full.length} / ${lim} characters${tab === 'ig' ? '. Links in Instagram captions are not clickable: use the link in bio or a story link sticker.' : ''}</span></div>`;
    } else if (tab === 'replies'){
      panel = `<p class="ib-note" style="margin-top:0">When a comment arrives on this post in the inbox, these are suggested first. ${waiting ? `<a href="inbox.html#thread=${esc((S.threads.find(t => t.postId === p.id && t.status !== 'done') || {}).id)}" data-native>${waiting} comment${waiting > 1 ? 's' : ''} waiting in the inbox.</a>` : 'No comments waiting.'} Variables: ${VARS.map(v => '{' + v + '}').join(' ')}</p>
        ${p.replies.map((r, i) => `<div class="ed-rp"><div><input data-rp="${i}" data-k="label" value="${esc(r.label)}" aria-label="Label"><input data-rp="${i}" data-k="keywords" value="${esc(r.keywords.join(', '))}" aria-label="Keywords" style="margin-top:6px"></div><textarea data-rp="${i}" data-k="text" aria-label="Reply text">${esc(r.text)}</textarea><button class="dbtn sm warn" type="button" data-act="rp-del" data-i="${i}">Remove</button></div>`).join('')}
        <div class="ib-row-flex" style="margin-top:10px"><button class="dbtn" type="button" data-act="rp-add">Add a reply</button></div>`;
    } else {
      panel = `<p style="margin:0 0 8px;font-size:14px">Campaign <code>${esc(campaignOf(p))}</code> &middot; referral code <code>${esc(refCode(p))}</code></p>${p.platforms.map(x => `<div class="field"><span class="lbl">${esc(PLATS[x])}</span><code class="ib-code">${esc(postLink(p, x))}</code></div>`).join('')}<p class="ib-note">Bookings made after a visitor lands on one of these links appear under Analytics, "Top posts and bookings".</p>`;
    }
    const ratio = TYPE_RATIO[p.type];
    modal.innerHTML = `<div class="ed" id="ed"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h2 id="modalTitle">${p._new ? 'New post' : esc(p.title)}</h2><button class="dbtn sm" type="button" data-act="modal-close">Close</button></div>
      <div class="ed-strip">${pst(p.status)}${p.approval ? `<span class="ib-mono">Approved by ${esc(p.approval.by)}, ${esc(fmtStamp(p.approval.ts))}</span>` : '<span class="ib-mono ib-muted">Not approved yet</span>'}${p.scheduledAt ? `<span class="ib-mono">Scheduled for ${esc(U.fmtDate(p.date))} ${esc(p.time)}</span>` : ''}
        <span style="margin-left:auto" class="ib-row-flex">${locked ? '' : `<button class="dbtn" type="button" data-act="ed-save">Save</button>${p.status === 'draft' ? '<button class="dbtn pri" type="button" data-act="ed-approve">Approve (owner)</button>' : ''}${p.status === 'approved' ? '<button class="dbtn brass" type="button" data-act="ed-schedule">Schedule (demo)</button>' : ''}${p.status !== 'draft' ? '<button class="dbtn" type="button" data-act="ed-draft">Back to draft</button>' : ''}`}</span></div>
      ${p.notes ? `<p class="ib-banner" style="margin:0"><b>Note:</b> ${esc(p.notes)}</p>` : ''}
      <div class="ed-grid"><div><div class="ed-media ${ratio}"${p.media.img ? ` style="background-image:url('${p.media.img}')"` : ''}>${p.media.img ? '' : `<div><b>Media slot</b>${esc(p.media.slot)}${p.media.file ? '<br>' + esc(p.media.file) : '<br>Drop in the real before and after.'}</div>`}</div>
        <div class="field" style="margin-top:8px"><label for="edFile">Add image or video</label><input id="edFile" type="file" accept="image/*,video/*"></div>
        ${p.slides ? `<div class="field"><label for="edSlides">Carousel slides (one per line)</label><textarea id="edSlides" data-f="slides">${esc(p.slides.join('\n'))}</textarea></div>` : ''}</div>
        <div><div class="fields"><div class="field"><label for="edTitle">Working title</label><input id="edTitle" data-f="title" value="${esc(p.title)}"></div><div class="field"><label for="edDate">Date</label><input id="edDate" type="date" data-f="date" value="${esc(p.date)}"></div><div class="field"><label for="edTime">Time</label><input id="edTime" type="time" data-f="time" value="${esc(p.time)}"></div>
        <div class="field"><label for="edType">Format</label><select id="edType" data-f="type">${Object.keys(TYPE_LABEL).map(k => `<option value="${k}"${p.type === k ? ' selected' : ''}>${TYPE_LABEL[k]}</option>`).join('')}</select></div>
        <div class="field"><label for="edSty">Stylist</label><select id="edSty" data-f="stylistId">${S.D.staff.map(s => `<option value="${s.id}"${p.stylistId === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="edSvc">Service</label><select id="edSvc" data-f="serviceId">${Object.keys(CATS).map(k => `<optgroup label="${esc(CATS[k])}"><option value="${k}"${p.serviceId === k ? ' selected' : ''}>Any ${esc(CATS[k].toLowerCase())}</option>${S.D.services.filter(s => s.cat === k && s.bookable !== false).map(s => `<option value="${s.id}"${p.serviceId === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1"><label for="edSeason">Season or theme</label><input id="edSeason" data-f="season" value="${esc(p.season)}"></div></div>
        <div class="ed-tabs" role="tablist" style="margin-top:12px">${tabs}</div><div id="edPanel">${panel}</div></div></div></div>`;
  }
  function edSync(){ // keep the fields that were typed into the working copy
    const p = ui.edit; if (!p) return;
    $$('[data-f]', modal).forEach(el => { const k = el.dataset.f; if (k === 'slides') p.slides = el.value.split('\n').map(s => s.trim()).filter(Boolean); else p[k] = el.value; });
    const c = p.captions[ui.tab];
    if (c) $$('[data-cap]', modal).forEach(el => { const k = el.dataset.cap; if (k === 'tags') c.tags = el.value.split(/\s+/).filter(Boolean).slice(0, 3); else c[k] = el.value; });
    $$('[data-rp]', modal).forEach(el => { const r = p.replies[+el.dataset.rp], k = el.dataset.k; if (!r) return; if (k === 'keywords') r.keywords = el.value.split(',').map(s => s.trim()).filter(Boolean); else r[k] = el.value; });
  }
  function edCommit(){
    edSync(); const p = ui.edit;
    p.cat = svcBy(p.serviceId) ? svcBy(p.serviceId).cat : (CATS[p.serviceId] ? p.serviceId : 'colour');
    PLAT_BY_TYPE[p.type].forEach(x => { if (!p.captions[x]) p.captions[x] = { first: p.hook || p.title, body: '', cta: ctaText(p), tags: x === 'ig' || x === 'tt' ? (TAGS[p.cat] || TAGS.colour).slice(0, 3) : [] }; });
    p.platforms = PLAT_BY_TYPE[p.type];
    if (ui.tab && !PLATS[ui.tab] === false && !p.platforms.includes(ui.tab)) ui.tab = p.platforms[0];
    const changed = !p._new && ui.edit._orig && hashOf(p) !== ui.edit._orig;
    if (changed && (p.status === 'approved' || p.status === 'scheduled')){ p.status = 'draft'; p.approval = null; p.scheduledAt = null; toast('Edited, so it went back to draft and needs approval again.'); }
    const i = S.posts.findIndex(x => x.id === p.id), copy = JSON.parse(JSON.stringify(p)); delete copy._orig; delete copy._new;
    if (i < 0) S.posts.push(copy); else S.posts[i] = copy;
    p._new = false; ui.edit._orig = hashOf(copy); saveP();
  }
  async function aiCaption(){
    edSync(); const p = ui.edit, plat = ui.tab, note = $('#capNote'), btn = $('[data-act="ai-cap"]'); btn.disabled = true; note.textContent = 'Writing...';
    const svc = svcBy(p.serviceId);
    const res = await callAI('caption', { platform: ({ ig: 'instagram', fb: 'facebook', tt: 'tiktok', gbp: 'google business' })[plat], service: svc ? svc.name : CATS[p.cat], stylist: stName(p.stylistId), topic: p.hook || p.title, season: p.season, format: p.type, cta: ctaText(p), rules: 'first line is the hook, exactly 3 hashtags for Instagram, no urgency, no money promises' });
    const c = p.captions[plat] || (p.captions[plat] = { first: '', body: '', cta: ctaText(p), tags: [] });
    if (res.text){
      const tags = (res.text.match(/#\w+/g) || []).slice(0, 3), clean = res.text.replace(/#\w+/g, '').replace(/\n{3,}/g, '\n\n').trim();
      const paras = clean.split(/\n\s*\n/); let f = paras.shift() || '', rest = paras.join('\n\n');
      if (f.length > 125){ const m = f.match(/^(.{20,125}?[.!?])\s+(.*)$/s); if (m){ rest = m[2] + (rest ? '\n\n' + rest : ''); f = m[1]; } }
      c.first = f.split('\n')[0]; c.body = plat === 'tt' ? '' : (f.split('\n').slice(1).join('\n') + (rest ? '\n\n' + rest : '')).trim().replace(/\n?\s*(Book|Call)[^\n]*(link in bio|01 559 0783)[^\n]*\.?$/i, '').trim();
      if (tags.length === 3 && (plat === 'ig' || plat === 'tt')) c.tags = tags;
      note.textContent = res.demo ? 'Drafted by the AI module in demo mode (no model called). Edit freely.' : 'Drafted by your AI account. Edit freely.';
    } else {
      const alt = [p.hook, 'Ready for ' + (p.season || 'the new season') + '?', 'A closer look at ' + (svc ? svc.name.toLowerCase() : CATS[p.cat].toLowerCase()) + ' with ' + stName(p.stylistId) + '.'];
      c.first = alt[(alt.indexOf(c.first) + 1) % alt.length] || alt[0];
      note.textContent = res.absent ? 'The AI module is not loaded, so a template line was used.' : 'AI not used: ' + res.blocked + '. A template line was used.';
    }
    drawEditor(); const n = $('#capNote'); if (n) n.textContent = note.textContent;
  }

  /* ---------------- routing ---------------- */
  const VIEWS = {
    inbox: ['Inbox', renderInbox], replies: ['Saved replies', renderReplies], analytics: ['Analytics', renderAnalytics], connections: ['Connections', renderConnections],
    calendar: ['Content studio', renderCalendar], queue: ['Approval queue', renderQueue]
  };
  function route(){
    const h = location.hash.slice(1);
    let key = PAGE === 'inbox' ? 'inbox' : 'calendar', open = null;
    if (/^thread=/.test(h)){ ui.sel = decodeURIComponent(h.slice(7)); ui.pane = 'thread'; ui.filter = 'all'; const t = S.threads.find(x => x.id === ui.sel); if (t){ t.unread = false; saveT(); if (ui.acc && ui.acc !== t.account) ui.acc = ''; if (t.status === 'done') ui.filter = 'done'; else ui.filter = 'open'; } }
    else if (/^client=/.test(h)){ ui.clientFilter = decodeURIComponent(h.slice(7)); ui.filter = 'done'; ui.filter = 'all'; }
    else if (/^post=/.test(h)){ key = 'calendar'; open = decodeURIComponent(h.slice(5)); }
    else if (VIEWS[h.split(/[?&]/)[0]]) key = h.split(/[?&]/)[0];
    if (PAGE === 'inbox' && !['inbox', 'replies', 'analytics', 'connections'].includes(key)) key = 'inbox';
    if (PAGE === 'content' && !['calendar', 'queue'].includes(key)) key = 'calendar';
    if (ui.clientFilter && /^client=/.test(h)) { ui.filter = 'open'; if (!filtered().length) ui.filter = 'done'; if (!filtered().length) ui.filter = 'open'; }
    $$('.dash-side nav a').forEach(a => { if (a.dataset.nav === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    title.textContent = VIEWS[key][0]; document.title = VIEWS[key][0] + ' | Botanica desk (Demo)'; if (ui.view && ui.view !== key) scrollTo(0, 0); ui.view = key;
    VIEWS[key][1](); updateBadges();
    if (open){ const p = S.posts.find(x => x.id === open); if (p){ ui.cal.y = +p.date.slice(0, 4); ui.cal.m = +p.date.slice(5, 7) - 1; renderCalendar(); openEditor(open); } }
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', async e => {
    const post = e.target.closest('[data-post]'); if (post){ openEditor(post.dataset.post); return; }
    const row = e.target.closest('.ib-r'); if (row){ ui.sel = row.dataset.id; ui.pane = 'thread'; const t = S.threads.find(x => x.id === ui.sel); if (t && t.unread){ t.unread = false; saveT(); } renderList(true); renderThread(); renderClient(); $('#ibWrap').dataset.pane = 'thread'; updateBadges(); return; }
    const f = e.target.closest('[data-filter]'); if (f){ ui.filter = f.dataset.filter; renderFilters(); renderList(); return; }
    const tab = e.target.closest('[data-tab]'); if (tab && ui.edit){ edSync(); ui.tab = tab.dataset.tab; drawEditor(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, t = S.threads.find(x => x.id === ui.sel);
    switch (act){
      case 'sim': simulate(); break;
      case 'read-all': S.threads.forEach(x => x.unread = false); saveT(); renderList(true); toast('All marked as read.'); break;
      case 'clear-client': ui.clientFilter = null; history.replaceState(null, '', 'inbox.html#inbox'); renderFilters(); renderList(); break;
      case 'back': ui.pane = 'list'; $('#ibWrap').dataset.pane = 'list'; break;
      case 'client-pane': $('#ibWrap').dataset.pane = 'client'; $('#ibClient').insertAdjacentHTML('afterbegin', '<button class="dbtn sm" type="button" data-act="back-thread" style="align-self:flex-start">Back to thread</button>'); break;
      case 'back-thread': $('#ibWrap').dataset.pane = 'thread'; renderClient(); break;
      case 'draft': if (t) await doDraft(t); break;
      case 'ins-free': if (t){ const c = ctxFor(t), nf = await nextFree(c.stylistId, c.svcId || c.cat), box = $('#cmpText'); box.value += (box.value ? ' ' : '') + (nf.staffName || stName(c.stylistId)) + ' has times free on ' + (nf.text || 'see the booking page') + '.'; } break;
      case 'ins-link': if (t){ const c = ctxFor(t), box = $('#cmpText'); box.value += (box.value ? ' ' : '') + bookLink(c.stylistId, c.svcId || c.cat); } break;
      case 'use-pr': if (t) await usePostReply(t, b.dataset.pr); break;
      case 'send': if (t) sendDemo(t); break;
      case 'tpl-open': if (t && SOC) templateModal(t); break;
      case 'copy': try { await navigator.clipboard.writeText($('#cmpText').value); toast('Copied.'); } catch (er) { toast('Select the text and copy it by hand.'); } break;
      case 'copy-link': try { await navigator.clipboard.writeText(b.dataset.link); toast('Booking link copied.'); } catch (er) { toast(b.dataset.link); } break;
      case 'done': if (t){ t.status = 'done'; saveT(); renderList(true); renderThread(); } break;
      case 'link': if (t){ t.clientId = b.dataset.cid; if (t.handle) S.handles[t.channel + ':' + t.handle.toLowerCase()] = t.clientId; saveH(); saveT(); renderList(true); renderThread(); renderClient(); toast('Linked.'); relabel(); } break;
      case 'link-sel': { const v = $('#lnkSel').value; if (t && v){ t.clientId = v; if (t.handle) S.handles[t.channel + ':' + t.handle.toLowerCase()] = v; saveH(); saveT(); renderList(true); renderThread(); renderClient(); relabel(); } break; }
      case 'add-client': if (t){ try { const c = await api.insert('clients', { name: t.name || t.handle || 'New contact', phone: t.phone || '', email: t.email || '', notes: 'Added from the social inbox (' + CH[t.channel].name + ' ' + (t.handle || '') + ').', marketing: false, created: U.today() }); S.D = await api.snapshot(); buildFacts(); t.clientId = c.id; if (t.handle) S.handles[t.channel + ':' + t.handle.toLowerCase()] = c.id; saveH(); saveT(); renderList(true); renderThread(); renderClient(); toast('Client added to the dashboard list.'); relabel(); } catch (er) { toast(er.message); } } break;
      case 'tpl-new': tplModal(); break;
      case 'tpl-edit': tplModal(b.dataset.id); break;
      case 'tpl-del': S.templates = S.templates.filter(x => x.id !== b.dataset.id); saveTpl(); renderReplies(); break;
      case 'modal-close': ui.edit = null; modal.close(); break;
      case 'cal-prev': ui.cal.m--; if (ui.cal.m < 0){ ui.cal.m = 11; ui.cal.y--; } renderCalendar(); break;
      case 'cal-next': ui.cal.m++; if (ui.cal.m > 11){ ui.cal.m = 0; ui.cal.y++; } renderCalendar(); break;
      case 'cal-jan': ui.cal.y = 2027; ui.cal.m = 0; renderCalendar(); break;
      case 'post-new': openEditor(null, true); break;
      case 'approve': { const p = S.posts.find(x => x.id === b.dataset.id); if (p){ approve(p); renderQueue(); toast('Approved. It is not posted: scheduling is a separate step.'); } break; }
      case 'ed-save': edCommit(); drawEditor(); renderBehind(); toast('Saved.'); break;
      case 'ed-approve': edCommit(); { const p = S.posts.find(x => x.id === ui.edit.id); approve(p); ui.edit.status = 'approved'; ui.edit.approval = p.approval; } drawEditor(); renderBehind(); toast('Approved by the owner.'); break;
      case 'ed-schedule': edCommit(); { const p = S.posts.find(x => x.id === ui.edit.id); if (p && p.status === 'approved'){ p.status = 'scheduled'; p.scheduledAt = Date.parse(p.date + 'T' + p.time + ':00'); saveP(); ui.edit.status = 'scheduled'; ui.edit.scheduledAt = p.scheduledAt; } } drawEditor(); renderBehind(); toast('Marked as scheduled in this demo. Nothing is posted.'); break;
      case 'ed-draft': { edSync(); const p = S.posts.find(x => x.id === ui.edit.id); if (p){ p.status = 'draft'; p.approval = null; p.scheduledAt = null; saveP(); } ui.edit.status = 'draft'; ui.edit.approval = null; ui.edit.scheduledAt = null; drawEditor(); renderBehind(); } break;
      case 'ai-cap': await aiCaption(); break;
      case 'rp-add': edSync(); ui.edit.replies.push({ id: uid('rp'), intent: 'custom', label: 'New reply', keywords: [], text: 'Hi {first_name}! ' }); drawEditor(); break;
      case 'rp-del': edSync(); ui.edit.replies.splice(+b.dataset.i, 1); drawEditor(); break;
      case 'reset': ['threads', 'posts', 'interactions', 'attrib', 'templates', 'settings', 'handles', 'landing', 'conn', 'version'].forEach(k => ls.del(k)); if (SOC) SOC.reset(); seedAll(); giveAccounts(); ui.sel = null; ui.acc = ''; ui.edit = null; history.replaceState(null, '', location.pathname + '#' + (ui.view || '')); route(); toast('Social demo data reset.'); break;
    }
  });
  function renderBehind(){ if (ui.view === 'calendar') renderCalendar(); else if (ui.view === 'queue') renderQueue(); }
  document.addEventListener('change', async e => {
    const el = e.target, t = S.threads.find(x => x.id === ui.sel);
    if (el.id === 'ibCh'){ ui.ch = el.value; renderList(); }
    else if (el.id === 'ibAcc'){ ui.acc = el.value; renderList(); }
    else if (el.id === 'thAssign' && t){ t.assignee = el.value; saveT(); renderList(true); }
    else if (el.id === 'thStatus' && t){ t.status = el.value; saveT(); renderList(true); renderThread(); }
    else if (el.id === 'thVip' && t){ t.vip = el.checked; saveT(); renderList(true); }
    else if (el.id === 'cmpTpl' && t){ await useTemplate(t, el.value); el.value = ''; }
    else if (el.id === 'setTone'){ S.settings.tone = el.value; saveS(); toast('Tone saved.'); }
    else if (el.dataset && el.dataset.slaIn){ S.settings.sla[el.dataset.slaIn] = Math.max(5, +el.value || 60); saveS(); toast('Target saved.'); }
    else if (el.id === 'stFilter'){ ui.cal.status = el.value; renderCalendar(); }
    else if (el.dataset && el.dataset.chk){ const c = ls.get('conn', {}); c[el.dataset.chk] = el.checked; ls.set('conn', c); }
    else if (el.id === 'edFile' && ui.edit && el.files[0]){
      edSync(); const f = el.files[0];
      if (/^image\//.test(f.type)){ try { ui.edit.media.img = await api.imageToDataURL(f, 540, 675, 0.7); ui.edit.media.file = f.name; } catch (er) { toast(er.message); } }
      else { ui.edit.media.file = f.name + ' (video: name kept, file stays on your computer)'; ui.edit.media.img = ''; }
      drawEditor();
    }
    else if (ui.edit && el.dataset && (el.dataset.f === 'type')){ edSync(); const p = ui.edit; p.platforms = PLAT_BY_TYPE[p.type]; p.captions = Object.assign(mkCaptions(p), p.captions); Object.keys(p.captions).forEach(k => { if (!p.platforms.includes(k)) delete p.captions[k]; }); ui.tab = p.platforms[0]; drawEditor(); }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'ibQ'){ ui.q = e.target.value; renderList(true); }
    else if (ui.edit && e.target.closest('#ed') && e.target.dataset && e.target.dataset.cap){ const k = e.target.dataset.cap, c = ui.edit.captions[ui.tab]; if (c){ if (k === 'tags') c.tags = e.target.value.split(/\s+/).filter(Boolean).slice(0, 3); else c[k] = e.target.value; } clearTimeout(input.t); input.t = setTimeout(() => { const pre = $('#edPanel pre'); if (pre) pre.textContent = composeCaption(ui.edit, ui.tab); }, 150); }
  });
  function input(){}
  modal.addEventListener('submit', e => {
    const f = e.target;
    if (f.id === 'waTplForm'){
      e.preventDefault(); const t = S.threads.find(x => x.id === ui.sel), x = SOC.WA_TEMPLATES.find(y => y.id === f.elements.waTpl.value), opt = $('#waOpt'); if (!t || !x) return;
      if (opt) SOC.setOptIn(t, opt.value); modal.close();
      afterSubmit(t, SOC.submit(t, { text: x.text.replace('{first_name}', ctxFor(t).first || 'there'), template: x.id, name: nameOf(t) })); return;
    }
    if (f.id !== 'tplForm') return; e.preventDefault();
    const id = e.submitter && e.submitter.dataset.id, name = $('#tpN').value.trim(), text = $('#tpT').value.trim(); if (!name || !text){ toast('Name and text are needed.'); return; }
    if (id){ const t = S.templates.find(x => x.id === id); if (t){ t.name = name; t.text = text; t.kinds = $('#tpK').value; } } else S.templates.push({ id: uid('tp'), name, text, kinds: $('#tpK').value });
    saveTpl(); modal.close(); renderReplies();
  });
  modal.addEventListener('close', () => { ui.edit = null; modal.classList.remove('wide'); });
  window.addEventListener('hashchange', route);
  setInterval(() => { if (ui.view === 'inbox') { renderList(true); const t = S.threads.find(x => x.id === ui.sel), h = $('#ibSlaHead'); if (t && h) h.innerHTML = slaChip(t); } }, 30000);

  /* ---------------- boot ---------------- */
  window.BotanicaInbox = {
    interactions: () => ls.get('interactions', []),
    score: id => engagementOf((ls.get('interactions', [])).filter(i => i.clientId === id)),
    threadsFor: id => ls.get('threads', []).filter(t => { try { return matchClient(t).client && matchClient(t).client.id === id; } catch (e) { return false; } }),
    link: id => 'inbox.html#client=' + encodeURIComponent(id)
  };
  (async function boot(){
    try {
      S.D = await api.snapshot(); buildFacts(); reload();
      if (ls.get('version', 0) !== VERSION || !S.posts.length || !S.threads.length || !S.settings) seedAll();
      if (!window.BotanicaTryOnDesk) await new Promise(r => { const s = document.createElement('script'); s.src = 'assets/tryon-desk.js'; s.onload = s.onerror = () => r(); document.head.appendChild(s); });
      if (window.BotanicaTryOnDesk){ const q = BotanicaTryOnDesk.threads(S.threads); if (q.length){ S.threads = q.concat(S.threads); saveT(); } } // v15: "Ask the salon about this" from the try-on
      giveAccounts();
      if (SOC && SOC.LIVE) await SOC.loadLive().catch(e => toast('Could not reach the social server: ' + e.message));
      try { S.crm = sessionStorage.getItem('ib-crm') === '1'; if (!S.crm && sessionStorage.getItem('ib-crm') == null){ const r = await fetch('crm.html', { method: 'HEAD' }); S.crm = r.ok; sessionStorage.setItem('ib-crm', r.ok ? '1' : '0'); } } catch (e) {}
      if (BL && PAGE === 'inbox') try { await BL.ready(); await crmFacts(); } catch (e) { console.warn('labels', e); }
      route();
    } catch (err){ console.error(err); view.innerHTML = '<p class="ib-banner">Could not start the social module: ' + esc(err.message) + '</p>'; }
  })();
})();
