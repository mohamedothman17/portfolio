/* Salon Botanica v14: social accounts, safety rules and the reply outbox (demo). Loaded before mod-inbox.js on inbox.html.
   window.BotanicaSocial owns: which accounts are connected, what may be sent, when, and by whom.
   mod-inbox.js owns the threads and asks this file before anything goes out.
   Data: localStorage "botanica.social.v1". Demo: nothing is sent, no login happens, no token exists.
   Live: with SB_CONFIG.mode = 'supabase' the Connect button calls supabase/functions/social (OAuth), and the same rules run again on
   the server (supabase/functions/social/safety.ts + supabase/social.sql). The browser rules explain; the server rules decide.
   Platform facts and their sources: SOCIAL-CONNECTIONS.md (checked 22 Dec 2026). */
(function(){
  'use strict';
  if (window.BotanicaSocial) return;
  const KEY = 'botanica.social.v1', VER = 1;
  const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const READ_ONLY_DAYS = 7, SAME_TEXT_MAX = 3, UNANSWERED_MAX = 3, UNDO = 6 * SEC;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const clock = ts => new Date(ts).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' });
  const stamp = ts => new Date(ts).toLocaleString('en-IE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const span = ms => { const m = Math.max(0, Math.round(ms / MIN)); if (ms < MIN) return Math.max(1, Math.ceil(ms / SEC)) + ' s'; if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h < 48 ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : Math.round(h / 24) + ' days'; };

  /* ---------------- channels: what we ask for, what the platform allows ---------------- */
  // hour / day / gap (seconds) are OUR limits. "official" is the platform's own published figure.
  const CHANNELS = {
    ig: { name: 'Instagram', login: 'Instagram', brings: 'Direct messages, comments and story mentions',
      scopes: [['instagram_business_basic', 'See the account name and its posts'], ['instagram_business_manage_messages', 'Read and answer direct messages'], ['instagram_business_manage_comments', 'Read and answer comments']],
      never: 'Publish posts, follow or like for you, see your password', token: 60, limits: { hour: 20, day: 100, gap: 20 }, official: 'Instagram allows 100 text sends a second and 750 comment-to-message replies an hour.', src: 'https://developers.facebook.com/docs/graph-api/overview/rate-limiting' },
    fb: { name: 'Facebook Page', login: 'Facebook', brings: 'Messenger and comments on the Page',
      scopes: [['pages_show_list', 'Let you pick which Page'], ['pages_messaging', 'Read and answer Messenger'], ['pages_manage_metadata', 'Be told when a message arrives'], ['pages_read_engagement', 'See the Page\'s own posts'], ['pages_read_user_content', 'Read comments people leave'], ['pages_manage_engagement', 'Answer comments as the Page']],
      never: 'Publish posts, run adverts, touch a personal profile', token: null, limits: { hour: 20, day: 100, gap: 20 }, official: 'Messenger allows 300 text sends a second for a Page.', src: 'https://developers.facebook.com/docs/graph-api/overview/rate-limiting' },
    wa: { name: 'WhatsApp Business', login: 'Meta Business', brings: 'WhatsApp chats to the business number',
      scopes: [['whatsapp_business_messaging', 'Read and answer chats'], ['whatsapp_business_management', 'Read the number\'s status and approved templates']],
      never: 'Read a personal WhatsApp, message people who have not agreed', token: null, limits: { hour: 30, day: 150, gap: 15, tpl: 20 }, official: 'A new business may start 250 template conversations in 24 hours, and send one message every 6 seconds to the same person.', src: 'https://developers.facebook.com/docs/whatsapp/messaging-limits' },
    tt: { name: 'TikTok', login: 'TikTok', brings: 'Comments on your own videos',
      scopes: [['Get Business Comment', 'Read comments on your videos'], ['Manage Account Comment', 'Answer comments on your videos']],
      never: 'Direct messages (TikTok does not open them to software for accounts registered in Ireland)', token: 365, limits: { hour: 10, day: 40, gap: 60 }, official: 'TikTok\'s basic level allows 10 requests a second for the whole app.', src: 'https://business-api.tiktok.com/portal/docs/rate-limits/v1.3' },
    gbp: { name: 'Google Business', login: 'Google', brings: 'Google reviews',
      scopes: [['business.manage', 'Google has one permission for the whole Business Profile. We only use it to read and answer reviews.']],
      never: 'Change your hours, photos or address, answer the old Q&A (Google closed it in November 2025)', token: null, limits: { hour: 6, day: 20, gap: 60 }, official: 'Google allows 300 requests a minute.', src: 'https://developers.google.com/my-business/content/limits' },
    mail: { name: 'Email', login: 'Google', brings: 'Enquiries sent to the salon mailbox',
      scopes: [['gmail.readonly', 'Read enquiries'], ['gmail.send', 'Send the replies you approve']],
      never: 'Delete or move email, change mailbox settings', token: null, limits: { hour: 20, day: 80, gap: 30 }, official: 'Gmail stops an account that sends more than 500 emails in a day.', src: 'https://support.google.com/mail/answer/22839' }
  };
  const cap = (ch, k) => k === 'gap' ? CHANNELS[ch].limits.gap : CHANNELS[ch].limits[k] * 2;

  // Accounts the demo can connect. The two Instagram names are the salon's public ones; nothing is linked to them.
  const CATALOGUE = [
    { id: 'ig-salon', ch: 'ig', team: 'Salon', name: 'Salon Botanica', handle: '@salonbotanica.ie' },
    { id: 'ig-academy', ch: 'ig', team: 'Academy', name: 'Salon Botanica Academy', handle: '@salonbotanicaacademy' },
    { id: 'fb-salon', ch: 'fb', team: 'Salon', name: 'Salon Botanica Page', handle: 'sample Page' },
    { id: 'wa-salon', ch: 'wa', team: 'Salon', name: 'Salon WhatsApp', handle: 'sample number' },
    { id: 'tt-salon', ch: 'tt', team: 'Salon', name: 'Salon TikTok', handle: 'sample account' },
    { id: 'gbp-salon', ch: 'gbp', team: 'Salon', name: 'Salon Botanica, Swords', handle: 'Google profile' },
    { id: 'mail-salon', ch: 'mail', team: 'Salon', name: 'Salon mailbox', handle: 'sample mailbox' },
    { id: 'mail-academy', ch: 'mail', team: 'Academy', name: 'Academy mailbox', handle: 'sample mailbox' }
  ];
  const WA_TEMPLATES = [
    { id: 'follow_up_question', name: 'Follow up on a question', cat: 'Utility', text: 'Hi {first_name}, you asked us a question on WhatsApp and we have the answer. Reply here and we will pick it up.' },
    { id: 'appointment_change', name: 'About your appointment', cat: 'Utility', text: 'Hi {first_name}, this is Salon Botanica about your appointment. Reply here to confirm or change the time.' },
    { id: 'visit_photos', name: 'Your visit photos', cat: 'Utility', text: 'Hi {first_name}, the photos from your visit are ready. Reply here and we will send them.' }
  ];

  /* ---------------- the rules, in plain words ---------------- */
  const RULES = [
    ['first', 'We only answer people who wrote first', 'Messages out of the blue are what people report as spam, and reports are what get accounts limited.'],
    ['window', 'The 24-hour window', 'Instagram, Messenger and WhatsApp let a business answer freely for 24 hours after a person\'s last message. After that WhatsApp needs a template Meta has approved, so we offer you one.'],
    ['identical', 'The same text to many people is stopped', 'After ' + SAME_TEXT_MAX + ' people in 24 hours, the next copy is blocked. Copy-and-paste blasts read as spam, even when a person sends them.'],
    ['limits', 'Our limits sit far below the official ones', 'A busy salon never needs hundreds of replies an hour. If something goes wrong, a low limit keeps it small.'],
    ['spacing', 'Replies leave one at a time', 'Each reply waits its turn, with a gap after the last one. You also get a few seconds to cancel.'],
    ['approval', 'A person approves every reply', 'AI can write a draft. It can never send one.'],
    ['autopause', 'A warning stops the account at once', 'If the platform sends an error or a warning, that account pauses itself. Carrying on after a warning only makes it worse, so a person looks first.'],
    ['readonly', 'The first week is read-only', 'A quiet start. For 7 days messages come in here and you answer in the app itself, so any mistake in the set-up shows before a single reply leaves.'],
    ['nopass', 'No passwords, no tricks', 'You sign in on the platform\'s own page and can cut us off there at any time. We only use the platforms\' official connections. No browser cookies, no scraping, no bots.']
  ];

  /* ---------------- state ---------------- */
  let D = null, hooks = { threads: () => [], onSent(){}, arrive(){ return 0; }, forget(){}, refresh(){}, toast(){}, person: () => 'You' };
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.v === VER) return v; } catch (e) {} return null; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} };
  const mkAcc = (id, o) => Object.assign({}, CATALOGUE.find(a => a.id === id), { status: 'connected', connectedAt: Date.now(), lastSync: Date.now(), tokenExp: null, readOnlyUntil: 0, paused: null, demo: true }, o);
  function seed(){
    const n = Date.now(), old = n - 24 * DAY;
    D = { v: VER, pauseAll: null, humanAgent: false, limits: {}, optins: {}, outbox: [], sends: [], seen: [], dupes: 0, log: [],
      accounts: [
        mkAcc('ig-salon', { connectedAt: old, lastSync: n - 2 * MIN, tokenExp: n + 41 * DAY }),
        mkAcc('fb-salon', { connectedAt: old, lastSync: n - 3 * MIN }),
        mkAcc('wa-salon', { connectedAt: old, lastSync: n - 1 * MIN }),
        mkAcc('gbp-salon', { connectedAt: old, lastSync: n - 18 * MIN }),
        mkAcc('mail-salon', { connectedAt: n - 11 * DAY, lastSync: n - 6 * MIN, tokenExp: n + 3 * DAY })
      ] };
    // a normal morning of sample replies, so the meters show something
    [['ig-salon', 9], ['fb-salon', 3], ['wa-salon', 7], ['gbp-salon', 1], ['mail-salon', 4]].forEach(([acc, c]) => { for (let i = 0; i < c; i++) D.sends.push({ acc, ts: n - (70 + i * 83) * MIN, to: 'sample-' + i, fp: 'sample-' + acc + i, tpl: false }); });
    note('Sample accounts loaded for the demo', '', 'info'); save();
  }
  function note(text, acc, level){ D.log.unshift({ ts: Date.now(), text, acc: acc || '', level: level || 'info' }); D.log = D.log.slice(0, 60); }
  D = load(); if (!D) seed();

  /* ---------------- who may do what ---------------- */
  const roles = () => window.BotanicaRoles;
  const canEdit = () => !roles() || roles().can('inbox', 'edit');
  const canApprove = () => !roles() || roles().can('inbox', 'approve');
  const isBoss = () => !roles() || ['owner', 'manager'].includes(roles().me().role);
  const whoami = () => roles() ? roles().me().name : 'Owner';

  /* ---------------- accounts ---------------- */
  const account = id => D.accounts.find(a => a.id === id) || null;
  const accLabel = a => a ? CHANNELS[a.ch].name + ', ' + a.team : 'Not connected';
  const visible = t => { const a = account(t.account); return !!a && (a.status !== 'off' || a.keep); };
  const defaultAccount = ch => ch + '-salon';
  const limitsOf = ch => Object.assign({}, CHANNELS[ch].limits, D.limits[ch] || {});
  const usage = (accId, now) => { now = now || Date.now(); const s = D.sends.filter(x => x.acc === accId && x.ts > now - DAY); return { hour: s.filter(x => x.ts > now - HOUR).length, day: s.length, tpl: s.filter(x => x.tpl).length, list: s }; };
  function health(a){
    if (a.status === 'off') return { level: 'off', text: 'Disconnected', why: 'No new messages come in from this account.' };
    if (a.status === 'expired' || (a.tokenExp && a.tokenExp < Date.now())) return { level: 'bad', text: 'Sign-in expired', why: 'Reconnect to start receiving messages again. Nothing is lost.' };
    if (a.paused) return { level: 'bad', text: a.paused.auto ? 'Paused itself' : 'Paused by you', why: a.paused.reason };
    if (D.pauseAll) return { level: 'bad', text: 'Everything is paused', why: 'Messages still come in. Nothing goes out.' };
    const u = usage(a.id), L = limitsOf(a.ch), warn = [];
    if (a.tokenExp && a.tokenExp - Date.now() < 7 * DAY) warn.push('The sign-in runs out in ' + span(a.tokenExp - Date.now()) + '. Reconnect before then.');
    if (u.day >= L.day * .8 || u.hour >= L.hour * .8) warn.push('Close to our sending limit. Replies may wait.');
    if (a.readOnlyUntil > Date.now()) return { level: 'warn', text: 'Read-only week', why: 'Messages come in here. Answer in the ' + CHANNELS[a.ch].name + ' app until ' + stamp(a.readOnlyUntil) + '.' };
    if (warn.length) return { level: 'warn', text: 'Needs a look', why: warn.join(' ') };
    return { level: 'ok', text: 'Healthy', why: 'No errors, and well inside our limits.' };
  }

  /* ---------------- safety check: same order on the server (safety.ts) ---------------- */
  // Fingerprint: the greeting name, links, numbers and punctuation do not make a text different.
  const fingerprint = s => String(s || '').toLowerCase().replace(/^\s*(hi|hello|hey|dear)( there)?[ ,]+[^\s,!.]{1,24}[,!.]/, '').replace(/https?:\/\/\S+/g, '').replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim();
  const hasCard = s => (String(s).match(/\d(?:[ -]?\d){12,18}/g) || []).some(m => { const d = m.replace(/\D/g, ''); let sum = 0; for (let i = 0; i < d.length; i++){ let x = +d[d.length - 1 - i]; if (i % 2){ x *= 2; if (x > 9) x -= 9; } sum += x; } return sum % 10 === 0; });
  const tooLong = (ch, s) => ch === 'ig' ? new TextEncoder().encode(s).length > 1000 : ch === 'tt' ? s.length > 1200 : false;
  const isPublic = t => ['comment', 'review', 'qa'].includes(t.kind);
  const lastIn = t => [...t.messages].reverse().find(m => m.dir === 'in') || null;
  function windowOf(t, now){
    now = now || Date.now();
    if (isPublic(t) || t.channel === 'mail' || !['ig', 'fb', 'wa'].includes(t.channel)) return { applies: false, open: true };
    const li = lastIn(t); if (!li) return { applies: true, open: false, left: 0, since: null };
    const left = li.ts + DAY - now;
    return { applies: true, open: left > 0, left, since: li.ts, human: t.channel !== 'wa' && now < li.ts + 7 * DAY };
  }
  const no = (code, reason, why, x) => Object.assign({ ok: false, code, reason, why }, x);
  function check(t, o){
    o = o || {}; const now = o.now || Date.now(), a = account(t.account), text = String(o.text || '').trim(), tpl = !!o.template;
    if (!a || a.status === 'off') return no('not-connected', 'This account is not connected.', 'Connect it first, then reply from here.');
    if (a.status === 'expired' || (a.tokenExp && a.tokenExp < now)) return no('expired', 'The sign-in for this account has expired.', 'Reconnect it in Connections. Nothing is lost.');
    if (D.pauseAll) return no('pause-all', 'Everything is paused.', 'Someone pressed "Pause everything". Turn it off in Connections when you are ready.');
    if (a.paused) return no('paused', 'This account is paused.', a.paused.reason);
    if (a.readOnlyUntil > now) return no('read-only', 'This account is in its read-only week.', 'Copy the text and answer in the ' + CHANNELS[a.ch].name + ' app. Replies from here open on ' + stamp(a.readOnlyUntil) + '.');
    if (!text) return no('empty', 'Write a reply first.', '');
    if (tooLong(t.channel, text)) return no('too-long', 'This reply is too long for ' + CHANNELS[t.channel].name + '.', t.channel === 'ig' ? 'Instagram takes about 1,000 characters. Shorten it or send the details by email.' : 'Shorten it a little.');
    if (hasCard(text)) return no('card', 'This looks like a card number.', 'Meta\'s rules forbid card numbers in chat, and it is not safe for the client. Send a payment link instead.');
    const li = lastIn(t);
    if (!li) return no('first', 'This person has not written to us.', 'We only answer people who wrote first.');
    const w = windowOf(t, now);
    if (w.applies && !w.open && !tpl){
      if (t.channel === 'wa') return no('window', 'The client\'s last message was ' + span(now - w.since) + ' ago, so the 24-hour window has closed.', 'WhatsApp only accepts an approved template now. When the client answers it, the window opens again.', { offer: 'template' });
      if (w.human && D.humanAgent) return Object.assign(finish(), { tag: 'HUMAN_AGENT' });
      return no('window', 'The last message was ' + span(now - w.since) + ' ago, so the 24-hour window has closed.', w.human ? 'Meta can allow a person to answer for up to 7 days, once it approves the Human Agent feature for the salon\'s app. Until then, wait for a new message, or phone or email the client.' : 'Wait for a new message, or phone or email the client.', { offer: 'other' });
    }
    if (tpl && t.channel !== 'wa') return no('tpl', 'Templates are for WhatsApp only.', '');
    if (tpl && !D.optins[t.account + ':' + (t.phone || t.id)]) return no('opt-in', 'We need the client\'s agreement first.', 'WhatsApp allows templates only to people who agreed to get messages from the business.', { offer: 'optin' });
    return finish();
    function finish(){
      const to = personKey(t), fp = fingerprint(text), mine = D.outbox.filter(x => x.threadId === t.id && x.id !== o.self && ['approval', 'queued', 'held'].includes(x.status));
      if (mine.length) return no('pending', 'A reply to this person is already waiting.', 'Two people answering at once confuses the client. Cancel the first reply if you want to change it.');
      let run = 0; for (let i = t.messages.length - 1; i >= 0 && t.messages[i].dir === 'out'; i--) run++;
      const lastOut = [...t.messages].reverse().find(m => m.dir === 'out');
      if (lastOut && run && fingerprint(lastOut.text) === fp) return no('dup-person', 'This person already got this exact message.', 'Sending it twice looks like a mistake or a bot.');
      if (run >= UNANSWERED_MAX) return no('no-answer', UNANSWERED_MAX + ' messages in a row without an answer.', 'Leave it with the client now. More messages would feel like chasing, and that is when people press "report".');
      const u = usage(a.id, now), L = limitsOf(a.ch), pend = D.outbox.filter(x => x.acc === a.id && x.id !== o.self && x.status === 'queued');
      if (!tpl && fp.length > 12){
        const people = new Set(u.list.filter(s => s.fp === fp && s.to !== to).map(s => s.to).concat(D.outbox.filter(x => x.acc === a.id && x.id !== o.self && ['queued', 'held', 'approval'].includes(x.status) && x.fp === fp).map(x => x.to)));
        if (people.size >= SAME_TEXT_MAX) return no('identical', 'The same text already went to ' + people.size + ' people today.', 'Repeated text is what people report as spam. Change it so it answers this person.');
      }
      const oldest = ms => { const s = u.list.filter(x => x.ts > now - ms).sort((x, y) => x.ts - y.ts)[0]; return (s ? s.ts : now) + ms; };
      if (tpl && u.tpl >= (L.tpl || 0)) return no('limit-day', 'Our limit of ' + L.tpl + ' templates a day is used up.', 'Templates reach people outside a chat, so we keep them few.', { hold: true, resumeAt: oldest(DAY) });
      if (u.day + pend.length >= L.day) return no('limit-day', 'Our limit of ' + L.day + ' replies in 24 hours is used up.', 'The reply is saved. It goes out when there is room again.', { hold: true, resumeAt: oldest(DAY) });
      if (u.hour + pend.length >= L.hour) return no('limit-hour', 'Our limit of ' + L.hour + ' replies an hour is used up.', 'The reply is saved. It goes out when there is room again.', { hold: true, resumeAt: oldest(HOUR) });
      return { ok: true, acc: a, to, fp };
    }
  }
  const personKey = t => t.channel + ':' + String(t.phone || t.email || t.handle || t.name || t.id).toLowerCase();

  /* ---------------- outbox ---------------- */
  const nextSlot = accId => {
    const a = account(accId), gap = limitsOf(a.ch).gap * SEC, times = D.outbox.filter(x => x.acc === accId && x.status === 'queued').map(x => x.sendAfter).concat(D.sends.filter(s => s.acc === accId).map(s => s.ts));
    const last = times.length ? Math.max(...times) : 0;
    return Math.max(Date.now() + UNDO, last + gap + Math.round(Math.random() * gap * .6));
  };
  function submit(t, o){
    if (LIVE) return no('live', 'Replies from this screen are not switched on yet.', 'The accounts are live, but the live thread list still has to be connected to the server (GET /threads, POST /reply). See SOCIAL-CONNECTIONS.md.');
    if (!canEdit()) return no('role', 'Your role can read the inbox but not reply.', '');
    const r = check(t, o); if (!r.ok && !r.hold){ if (r.code !== 'empty'){ note('Stopped before sending: ' + r.reason, t.account, 'stop'); save(); } return r; }
    const item = { id: uid('ob'), acc: t.account, threadId: t.id, to: personKey(t), name: o.name || t.name || t.handle || '', text: String(o.text).trim(), fp: fingerprint(o.text), tpl: o.template || '', tag: r.tag || '', by: whoami(), approvedBy: '', createdAt: Date.now(), sendAfter: 0, status: 'queued', reason: '' };
    if (!canApprove()){ item.status = 'approval'; item.reason = 'Waiting for someone who can approve replies.'; }
    else { item.approvedBy = whoami(); if (r.hold){ item.status = 'held'; item.reason = r.reason; item.why = r.why; item.sendAfter = r.resumeAt; note('Held: ' + r.reason, t.account, 'stop'); } else item.sendAfter = nextSlot(t.account); }
    D.outbox.unshift(item); D.outbox = D.outbox.slice(0, 120); save();
    return { ok: item.status !== 'held', held: item.status === 'held', code: r.code || '', reason: item.reason, why: r.why || '', item };
  }
  function approve(id){
    const x = D.outbox.find(i => i.id === id); if (!x || x.status !== 'approval' || !canApprove()) return null;
    const t = hooks.threads().find(y => y.id === x.threadId); if (!t) return null;
    const r = check(t, { text: x.text, template: x.tpl, self: x.id });
    if (!r.ok && !r.hold){ x.status = 'blocked'; x.reason = r.reason; } else { x.approvedBy = whoami(); x.tag = r.tag || ''; if (r.hold){ x.status = 'held'; x.reason = r.reason; x.sendAfter = r.resumeAt; } else { x.status = 'queued'; x.reason = ''; x.sendAfter = nextSlot(x.acc); } }
    save(); return x;
  }
  function cancel(id){ const x = D.outbox.find(i => i.id === id); if (x && ['approval', 'queued', 'held'].includes(x.status)){ x.status = 'cancelled'; x.reason = 'Cancelled by ' + whoami(); save(); } return x; }
  function tick(){
    if (LIVE || D.pauseAll) return false;
    const now = Date.now(), T = hooks.threads(); let ch = false;
    D.accounts.forEach(a => {
      if (a.status !== 'connected' || a.paused || a.readOnlyUntil > now || (a.tokenExp && a.tokenExp < now)) return;
      const due = D.outbox.filter(x => x.acc === a.id && ['queued', 'held'].includes(x.status) && x.sendAfter <= now).sort((x, y) => x.sendAfter - y.sendAfter)[0]; if (!due) return;
      const t = T.find(x => x.id === due.threadId), r = t ? check(t, { text: due.text, template: due.tpl, self: due.id }) : no('gone', 'The thread is gone.', '');
      if (r.ok && due.status === 'held'){ due.status = 'queued'; due.reason = ''; due.sendAfter = nextSlot(a.id); }
      else if (r.ok){ due.status = 'sent'; due.sentAt = now; D.sends.push({ acc: a.id, ts: now, to: due.to, fp: due.fp, tpl: !!due.tpl }); D.sends = D.sends.filter(s => s.ts > now - 2 * DAY); hooks.onSent(t, due); }
      else if (r.hold){ due.status = 'held'; due.reason = r.reason; due.sendAfter = Math.max(r.resumeAt, now + MIN); }
      else { due.status = 'blocked'; due.reason = r.reason; note('Stopped before sending: ' + r.reason, a.id, 'stop'); }
      ch = true;
    });
    if (ch){ save(); hooks.refresh('outbox'); }
    return ch;
  }
  // one message to many people: never offered, and refused if anything tries
  function bulk(threads, text){
    const people = new Set(threads.map(personKey)).size;
    const r = no('identical', 'One text to ' + people + ' people was blocked. Nothing went out.', 'People report bulk messages as spam, and reports get accounts limited. For news to many clients use Notifications, which only goes to people who agreed.');
    note(r.reason, threads[0] && threads[0].account, 'stop'); save(); return r;
  }
  // platforms repeat a webhook when they are not sure we got it: each message counts once
  function ingest(accId, externalId){ const k = accId + '|' + externalId; if (D.seen.includes(k)){ D.dupes++; save(); return false; } D.seen.push(k); D.seen = D.seen.slice(-800); const a = account(accId); if (a) a.lastSync = Date.now(); save(); return true; }

  /* ---------------- connect, disconnect, pause ---------------- */
  function connect(id){
    const was = account(id), now = Date.now(), c = CATALOGUE.find(a => a.id === id), days = CHANNELS[c.ch].token, re = was && was.status !== 'off';
    const patch = { status: 'connected', lastSync: now, tokenExp: c.ch === 'mail' ? now + 7 * DAY : days ? now + days * DAY : null, keep: false };
    if (re) Object.assign(was, patch); // a reconnect keeps the pause and the read-only state as they were
    else { const n = mkAcc(id, Object.assign(patch, { readOnlyUntil: now + READ_ONLY_DAYS * DAY })); if (was) D.accounts[D.accounts.indexOf(was)] = n; else D.accounts.push(n); }
    note(re ? 'Reconnected' : 'Connected, read-only for 7 days', id, 'ok'); save();
    return { again: re, arrived: hooks.arrive(account(id)) };
  }
  function disconnect(id, keep){
    const a = account(id); if (!a) return; a.status = 'off'; a.keep = !!keep; a.tokenExp = null; a.paused = null;
    D.outbox.forEach(x => { if (x.acc === id && ['approval', 'queued', 'held'].includes(x.status)){ x.status = 'cancelled'; x.reason = 'The account was disconnected'; } });
    note('Disconnected. The key was deleted.', id, 'info'); save();
  }
  function pause(id, reason, auto){ const a = account(id); if (!a) return; a.paused = { reason, auto: !!auto, at: Date.now(), by: auto ? 'the safety rules' : whoami() }; note((auto ? 'Paused itself: ' : 'Paused: ') + reason, id, 'stop'); save(); }
  function resume(id){ const a = account(id); if (!a || !isBoss()) return false; a.paused = null; note('Resumed by ' + whoami(), id, 'ok'); save(); return true; }
  function pauseAll(on){ if (!on && !isBoss()) return false; D.pauseAll = on ? { at: Date.now(), by: whoami() } : null; note(on ? 'Everything paused by ' + whoami() : 'Sending switched back on by ' + whoami(), '', on ? 'stop' : 'ok'); save(); return true; }

  /* ---------------- live mode: the Edge Function does the work ---------------- */
  const cfg = window.SB_CONFIG || {}, LIVE = cfg.mode === 'supabase';
  async function call(path, body){
    const sb = window.SBAPI && window.SBAPI.client, s = sb ? (await sb.auth.getSession()).data.session : null; if (!s) throw new Error('Sign in to the desk first.');
    const r = await fetch(cfg.url + '/functions/v1/social' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + s.access_token, apikey: cfg.anonKey, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'The server said ' + r.status); return j;
  }
  // Live: accounts, limits and pauses as the server has them. The browser copy is only for display.
  async function loadLive(){ const s = await call('/state'); D.accounts = s.accounts; D.pauseAll = s.pauseAll; D.limits = s.limits; D.humanAgent = s.humanAgent; D.sends = s.sends; D.outbox = s.outbox; D.log = s.log; return s; }
  // Live: go to the platform's own sign-in page. The address comes from our server and must be one of these hosts.
  const LOGIN_HOSTS = ['www.instagram.com', 'www.facebook.com', 'www.tiktok.com', 'accounts.google.com'];
  async function liveConnect(ch, team){ const j = await call('/connect/' + ch, { team }); if (!j.url) return j; const u = new URL(j.url); if (u.protocol !== 'https:' || !LOGIN_HOSTS.includes(u.hostname)) throw new Error('Unexpected sign-in address, stopped.'); location.assign(u.href); }

  window.BotanicaSocial = {
    CHANNELS, CATALOGUE, RULES, WA_TEMPLATES, LIVE, SAME_TEXT_MAX,
    bind(h){ Object.assign(hooks, h); }, hooks: () => hooks, state: () => D, save, note, reset(){ seed(); },
    account, accLabel, visible, defaultAccount, limitsOf, cap, usage, health, windowOf, check, submit, approve, cancel, tick, bulk, ingest, fingerprint,
    connect, disconnect, pause, resume, pauseAll, call, liveConnect, loadLive,
    canEdit, canApprove, isBoss, accounts: () => D.accounts.filter(a => a.status !== 'off' || a.keep),
    setOptIn(t, how){ D.optins[t.account + ':' + (t.phone || t.id)] = { how, by: whoami(), at: Date.now() }; note('Agreement to WhatsApp messages recorded (' + how + ')', t.account, 'ok'); save(); },
    pendingFor: id => D.outbox.find(x => x.threadId === id && ['approval', 'queued', 'held'].includes(x.status)) || null,
    util: { esc, span, stamp, clock, MIN, HOUR, DAY }
  };
  setInterval(tick, 2000);
})();

/* ---------------- the Connections screen (inbox.html#connections) ---------------- */
(function(){
  'use strict';
  const B = window.BotanicaSocial; if (!B || B.render) return;
  const { CHANNELS, CATALOGUE, RULES } = B, { esc, span, stamp, clock, HOUR, DAY } = B.util;
  let V = null, TL = null, icon = () => '';
  const $ = (s, r) => (r || document).querySelector(s);
  const toast = m => B.hooks().toast(m);
  const btn = (act, label, o) => { o = o || {}; return `<button type="button" class="dbtn sm ${o.cls || ''}" data-soc="${act}"${o.id ? ` data-id="${esc(o.id)}"` : ''}${o.off ? ` disabled title="${esc(o.off)}"` : ''}>${label}</button>`; };
  const BOSS = 'Only the owner or a manager can do this';
  const light = h => `<i class="so-light ${h.level}" aria-hidden="true"></i>`;

  /* Going live: what has to happen on each platform. Every line comes from the pages listed in src. */
  const GUIDE = {
    ig: { steps: ['Check that the salon and academy accounts are Professional accounts and set to public. Private accounts do not get comment alerts.', 'Create a Meta app in the salon\'s own name and add the Instagram product with "Instagram Login".', 'Add both Instagram accounts to the app, connect them here and test for a week, read-only.', 'Verify the business with Meta and send the app for App Review. Comment alerts need this ("Advanced Access").', 'Publish the app. Until it is live, Meta sends no alerts to our server.', 'Optional: ask Meta for the Human Agent feature, which lets a person answer for up to 7 days.'],
      facts: ['Free answers for 24 hours after the client\'s last message.', 'One private message per comment, within 7 days.', 'The sign-in lasts 60 days. We renew it before it runs out.'],
      src: [['Messaging', 'https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api'], ['Alerts', 'https://developers.facebook.com/documentation/instagram-platform/webhooks/setup'], ['Private replies', 'https://developers.facebook.com/docs/instagram-platform/private-replies']] },
    fb: { steps: ['Make sure the salon has a Facebook Page. A personal profile cannot be connected, and we found only a profile linked from the booking site.', 'Use the same Meta app and add Messenger.', 'Connect the Page here as someone who manages it.', 'Test with the salon\'s own app first. Meta says App Review is not needed for your own Page\'s messages, but other Meta pages ask for Advanced Access, so plan for a review.'],
      facts: ['Free answers for 24 hours after the client\'s last message.', 'Since 27 April 2026 the old "appointment update" tags no longer work.', 'The Page sign-in has no fixed end date.'],
      src: [['Overview', 'https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview'], ['Changelog', 'https://developers.facebook.com/documentation/business-messaging/messenger-platform/changelog'], ['Policy', 'https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy']] },
    wa: { steps: ['Choose the number. We found no WhatsApp number for the salon, only the 01 landline.', 'Create a WhatsApp Business account in the salon\'s Meta Business portfolio and add the number.', 'Create a system user there and store its key on the server. It never goes in this page.', 'Write the templates and wait for Meta to approve them. It can take up to 24 hours.', 'Add a payment method. Since 1 October 2026 Meta gives 1,000 free replies a month per number, then charges per message.'],
      facts: ['Free-text answers for 24 hours. After that, templates only.', 'Templates only to people who agreed to get messages.', 'A template that people dislike is paused for 3 hours, then 6, then disabled.', 'Used for the salon\'s own number, this needs no App Review.'],
      src: [['Window', 'https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-messages'], ['Policy', 'https://whatsappbusiness.com/policy/'], ['Prices', 'https://developers.facebook.com/docs/whatsapp/pricing'], ['Limits', 'https://developers.facebook.com/docs/whatsapp/messaging-limits']] },
    tt: { steps: ['Switch the salon\'s TikTok to a Business Account.', 'Register an app on TikTok API for Business and ask for the two "Account Comment" permissions.', 'Paste the sign-in address TikTok gives you into the server settings, then connect here.', 'Keep answering direct messages in the TikTok app.'],
      facts: ['Comments on your own videos can be read and answered.', 'Direct messages are closed to software for accounts registered in the EEA, Switzerland and the UK. That includes Ireland.', 'The sign-in lasts one year.'],
      src: [['Comments', 'https://business-api.tiktok.com/portal/docs/reply-to-a-comment/v1.3'], ['Message access by region', 'https://business-api.tiktok.com/portal/docs/access-to-business-messaging-api/v1.3']] },
    gbp: { steps: ['Fix the website link on the Google profile (it currently leads to a missing page). Google looks at it when it reviews the request.', 'Create a Google Cloud project with an email that owns or manages the profile.', 'Send Google\'s "Application for Basic API Access" form. The profile must be verified and active for at least 60 days.', 'When the quota shows 300 requests a minute instead of 0, connect here.'],
      facts: ['Google checks every reply before it shows.', 'We may keep review text for 30 days at most, so older ones are deleted and read again when needed.', 'Questions and answers ended on 3 November 2025.'],
      src: [['Access form', 'https://developers.google.com/my-business/content/prereqs'], ['Reviews', 'https://developers.google.com/my-business/content/review-data'], ['Policies', 'https://developers.google.com/my-business/content/policies'], ['Closed features', 'https://developers.google.com/my-business/content/sunset-dates']] },
    mail: { steps: ['Create a Google Cloud project and turn on the Gmail API.', 'Add the salon mailbox as a test user and connect it here.', 'Before relying on it, move the project out of "Testing". In testing the sign-in ends every 7 days.', 'Reading mail is a "restricted" permission. Ask Google whether the salon\'s own use counts as personal or internal use. If not, a security assessment applies.'],
      facts: ['Changing the Google password cuts the connection. Reconnect after it.', 'No app passwords: Google does not recommend them.', 'Simple alternative: forward enquiries to a mailbox that only this desk reads.'],
      src: [['Permissions', 'https://developers.google.com/workspace/gmail/api/auth/scopes'], ['Sign-in rules', 'https://developers.google.com/identity/protocols/oauth2'], ['When review is not needed', 'https://support.google.com/cloud/answer/13464323']] }
  };

  function accRow(a){
    const h = B.health(a), L = B.limitsOf(a.ch), u = B.usage(a.id), off = a.status === 'off', boss = B.isBoss(), p = Math.min(100, Math.round(u.day / L.day * 100));
    const signin = off ? 'Key deleted' : a.tokenExp ? (a.tokenExp < Date.now() ? 'Sign-in expired' : 'Sign-in: ' + span(a.tokenExp - Date.now()) + ' left') : 'Sign-in: no end date';
    return `<div class="so-acc" data-acc="${a.id}" data-level="${h.level}"><div class="so-acc-top"><div><b>${esc(a.team)}</b> <span class="ib-mono">${esc(a.handle)}</span></div><span class="so-health">${light(h)}${esc(h.text)}</span></div>
      <p class="so-why">${esc(h.why)}</p>
      ${off ? '' : `<div class="so-meter"><span>${u.day} of ${L.day} replies in 24 h</span><span class="bar" aria-hidden="true"><i style="width:${p}%"></i></span></div>`}
      <p class="so-meta">${off ? '' : 'Checked ' + esc(clock(a.lastSync)) + ' &middot; '}${esc(signin)}</p>
      <div class="so-acts">${off ? btn('connect', 'Connect again', { id: a.id, off: boss ? '' : BOSS }) : `${a.paused ? btn('resume', 'Resume', { id: a.id, cls: 'pri', off: boss ? '' : BOSS }) : btn('pause', 'Pause', { id: a.id, off: B.canEdit() ? '' : 'View only' })}${a.readOnlyUntil > Date.now() ? btn('endro', 'End read-only', { id: a.id, off: boss ? '' : BOSS }) : ''}${btn('connect', 'Reconnect', { id: a.id, off: boss ? '' : BOSS })}${btn('disconnect', 'Disconnect', { id: a.id, cls: 'warn', off: boss ? '' : BOSS })}`}</div></div>`;
  }
  function card(ch){
    const C = CHANNELS[ch], mine = B.accounts().filter(a => a.ch === ch), rest = CATALOGUE.filter(c => c.ch === ch && !mine.some(a => a.id === c.id));
    return `<section class="so-card" data-ch="${ch}"><header>${icon(ch)}<div><h3>${esc(C.name)}</h3><p>${esc(C.brings)}</p></div></header>
      ${mine.map(accRow).join('')}
      ${rest.length ? `<div class="so-add">${mine.length ? '' : '<p class="so-why">Not connected yet.</p>'}<button type="button" class="dbtn ${mine.length ? '' : 'pri'}" data-soc="connect" data-id="${rest[0].id}"${B.isBoss() ? '' : ` disabled title="${BOSS}"`}>${mine.length ? 'Add the ' + esc(rest[0].team.toLowerCase()) + ' account' : 'Connect ' + esc(C.name)}</button></div>` : ''}
      <p class="so-never"><b>It never gets to:</b> ${esc(C.never)}.</p></section>`;
  }
  const ST = { approval: ['Needs approval', 'warn'], queued: ['Going out', 'ok'], held: ['Held', 'warn'], sent: ['Sent (demo)', 'ok'], blocked: ['Stopped', 'late'], cancelled: ['Cancelled', ''] };
  function outRow(x){
    const a = B.account(x.acc), s = ST[x.status], now = Date.now(), blockedBy = B.state().pauseAll ? 'Waiting: everything is paused' : a && a.paused ? 'Waiting: the account is paused' : '';
    const when = x.status === 'queued' ? (blockedBy || 'Leaves in ' + span(Math.max(1000, x.sendAfter - now))) : x.status === 'held' ? 'Tries again ' + stamp(x.sendAfter) : x.status === 'sent' ? stamp(x.sentAt) : '';
    return `<li class="so-out"><div class="so-out-top"><b>${esc(x.name || 'Client')}</b><span class="ib-mono">${esc(B.accLabel(a))}</span><span class="ib-chip ${s[1]}">${s[0]}</span></div><p>${esc(x.text.slice(0, 150))}${x.text.length > 150 ? '...' : ''}</p>${x.reason ? `<p class="so-why">${esc(x.reason)}</p>` : ''}<div class="so-acts"><span class="so-meta">${[when, x.approvedBy ? 'approved by ' + x.approvedBy : 'written by ' + x.by].filter(Boolean).map(esc).join(' &middot; ')}</span>${x.status === 'approval' && B.canApprove() ? btn('approve', 'Approve', { id: x.id, cls: 'pri' }) : ''}${['approval', 'queued', 'held'].includes(x.status) && B.canEdit() ? btn('cancel', 'Cancel', { id: x.id }) : ''}</div></li>`;
  }
  function outboxHtml(){ const L = B.state().outbox.slice(0, 12); return L.length ? `<ul class="so-list">${L.map(outRow).join('')}</ul>` : '<p class="so-why">No replies yet. Answer a message in the inbox and you will see it leave from here.</p>'; }
  function summary(){
    const A = B.accounts().filter(a => a.status !== 'off'), H = A.map(B.health), bad = H.filter(h => h.level === 'bad').length, warn = H.filter(h => h.level === 'warn').length;
    if (B.state().pauseAll) return ['bad', 'Everything is paused', 'Messages still arrive. No reply leaves until the owner or a manager switches it back on.'];
    if (!A.length) return ['off', 'No accounts connected', 'Connect the first one below. It starts read-only.'];
    const what = A.length + (A.length === 1 ? ' account' : ' accounts') + ' connected';
    return [bad ? 'bad' : warn ? 'warn' : 'ok', what, bad || warn ? [bad ? bad + ' stopped' : '', warn ? warn + (warn === 1 ? ' needs' : ' need') + ' a look' : ''].filter(Boolean).join(', ') + '.' : 'All healthy.'];
  }
  function limitRow(ch){
    const L = B.limitsOf(ch), dis = B.isBoss() ? '' : ' disabled';
    const f = (k, l) => `<label><span>${l}</span><input type="number" inputmode="numeric" min="1" max="${B.cap(ch, k)}" value="${L[k]}" data-limit="${ch}:${k}" aria-label="${esc(CHANNELS[ch].name)}: ${l}"${dis}></label>`;
    return `<div class="so-lim"><div class="so-lim-n">${icon(ch, true)}<b>${esc(CHANNELS[ch].name)}</b></div><div class="so-lim-f">${f('hour', 'an hour')}${f('day', 'in 24 h')}${L.tpl ? f('tpl', 'templates a day') : ''}<span class="so-meta">${L.gap} s apart or more</span></div><p>${esc(CHANNELS[ch].official)} <a href="${esc(CHANNELS[ch].src)}" target="_blank" rel="noopener">Source</a></p></div>`;
  }
  function render(view, tools, o){
    V = view; TL = tools; icon = (o && o.icon) || icon;
    const D = B.state(), [lv, h, p] = summary(), chk = o.checks();
    tools.innerHTML = D.pauseAll ? `<button type="button" class="dbtn pri" data-soc="pauseall-off"${B.isBoss() ? '' : ` disabled title="${BOSS}"`}>Switch sending back on</button>` : `<button type="button" class="dbtn warn" data-soc="pauseall-on"${B.canEdit() ? '' : ' disabled title="View only"'}>Pause everything</button>`;
    view.innerHTML = `<div class="so">
      <div class="so-sum" data-level="${lv}">${light({ level: lv })}<div><h2>${esc(h)}</h2><p>${esc(p)}</p></div><p class="so-demo">Demo. These are sample connections: no login, no key, nothing sent.</p></div>
      <div class="so-cards">${Object.keys(CHANNELS).map(card).join('')}</div>
      <section class="so-box"><h2>Replies on their way</h2><div id="soOut" aria-live="polite">${outboxHtml()}</div></section>
        <section class="so-box"><h2>How your pages are kept safe</h2><dl class="so-rules">${RULES.map(r => `<div><dt>${esc(r[1])}</dt><dd>${esc(r[2])}</dd></div>`).join('')}</dl><p class="so-why">These rules lower the risk a lot. No tool can promise that a platform will never limit an account.</p></section>
      <section class="so-box"><h2>Our own sending limits</h2><p class="so-why">You can lower these. They can go up to twice the starting figure and no further.</p><div class="so-lims">${Object.keys(CHANNELS).map(limitRow).join('')}</div>
        <label class="so-check"><input type="checkbox" id="soHuman"${D.humanAgent ? ' checked' : ''}${B.isBoss() ? '' : ' disabled'}> <span>Meta has approved the Human Agent feature for our app, so a person may answer Instagram and Messenger for up to 7 days. Leave this off until the approval arrives.</span></label></section>
      <section class="so-box so-lab"><h2>Try the rules</h2><p class="so-why">Demo only. Each button acts out something going wrong, so you can see what happens.</p><div class="so-acts">
        ${btn('t-bulk', 'One text to 12 people')}${btn('t-limit', 'A very busy hour on Instagram')}${btn('t-warn', 'Instagram sends a warning')}${btn('t-expire', 'The email sign-in runs out')}${btn('t-old', 'Answer a WhatsApp from yesterday')}${btn('t-twice', 'The same message arrives twice')}</div><p id="soLab" role="status" class="so-labout" hidden></p></section>
      <section class="so-box"><h2>Switching it on for real</h2><p class="so-why">What the salon does on each platform, checked against the official pages on 22 December 2026. Rules change, so open the link before you start.</p>
        <div class="so-guides">${Object.keys(GUIDE).map(ch => { const g = GUIDE[ch]; return `<details class="so-guide"><summary>${icon(ch, true)}<b>${esc(CHANNELS[ch].name)}</b><span class="so-meta">${g.steps.filter((_, i) => chk['v14-' + ch + '-' + i]).length} of ${g.steps.length} done</span></summary><div class="so-guide-in"><ol>${g.steps.map((s, i) => `<li><label><input type="checkbox" data-chk="v14-${ch}-${i}"${chk['v14-' + ch + '-' + i] ? ' checked' : ''}> <span>${esc(s)}</span></label></li>`).join('')}</ol><div><h4>Good to know</h4><ul>${g.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul><h4>What we ask for</h4><ul>${CHANNELS[ch].scopes.map(s => `<li>${esc(s[1])} <code>${esc(s[0])}</code></li>`).join('')}</ul><p>${g.src.map(s => `<a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>`).join(' &middot; ')}</p></div></div></details>`; }).join('')}</div></section>
      <section class="so-box"><h2>What happened</h2><ul class="so-log">${D.log.slice(0, 14).map(l => `<li class="${l.level}"><time>${esc(stamp(l.ts))}</time><span>${l.acc ? '<b>' + esc(B.accLabel(CATALOGUE.find(c => c.id === l.acc))) + '.</b> ' : ''}${esc(l.text)}</span></li>`).join('')}</ul><p class="so-meta">Repeated deliveries ignored: ${D.dupes}</p></section></div>`;
  }
  const again = () => { if (V && $('.so', V)){ const y = scrollY; B.hooks().refresh('connections'); scrollTo(0, y); } };
  setInterval(() => { const el = $('#soOut'); if (el && !el.contains(document.activeElement)) el.innerHTML = outboxHtml(); }, 1000);

  /* ---------------- connect dialog: our page, then a clearly marked stand-in for the platform's page ---------------- */
  const modal = () => $('#modal');
  function askConnect(id){
    const c = CATALOGUE.find(a => a.id === id), C = CHANNELS[c.ch], was = B.account(id), re = was && was.status !== 'off';
    modal().innerHTML = `<div class="so-dlg"><h2 id="modalTitle">${re ? 'Reconnect' : 'Connect'} ${esc(C.name)}</h2><p>${esc(c.name)} <span class="ib-mono">${esc(c.handle)}</span></p>
      <h3>What we ask for</h3><ul class="so-perm">${C.scopes.map(s => `<li><b>${esc(s[1])}</b><code>${esc(s[0])}</code></li>`).join('')}</ul>
      <h3>What we never do</h3><p>${esc(C.never)}.</p>
      <p class="so-note">${re ? 'This renews the sign-in. A pause or a read-only week stays as it is.' : 'The first 7 days are read-only: messages come in, and you answer in the app itself.'} You sign in on ${esc(C.login)}'s own page. We never see the password.</p>
      <div class="acts"><button class="dbtn" type="button" data-soc="close">Cancel</button><button class="dbtn pri" type="button" data-soc="consent" data-id="${id}">Continue to ${esc(C.login)}${B.LIVE ? '' : ' (demo)'}</button></div></div>`;
    if (!modal().open) modal().showModal();
  }
  function consent(id){
    const c = CATALOGUE.find(a => a.id === id), C = CHANNELS[c.ch];
    modal().innerHTML = `<div class="so-dlg so-consent"><p class="so-ribbon">Demo screen. This is not ${esc(C.login)}, and it asks for no password.</p><h2 id="modalTitle">${esc(C.login)} would ask you here</h2><p>Allow "Salon Botanica desk" to use <b>${esc(c.name)}</b>?</p>
      <ul class="so-perm">${C.scopes.map(s => `<li><b>${esc(s[1])}</b></li>`).join('')}</ul>
      <p class="so-note">On the real page you sign in, pick the account and can untick anything. You can also remove us there later.</p>
      <div class="acts"><button class="dbtn" type="button" data-soc="close">Don't allow</button><button class="dbtn pri" type="button" data-soc="allow" data-id="${id}">Allow (demo)</button></div></div>`;
  }
  function connected(id, r){
    const c = CATALOGUE.find(a => a.id === id), C = CHANNELS[c.ch];
    modal().innerHTML = `<div class="so-dlg"><h2 id="modalTitle">${r.again ? 'Sign-in renewed' : esc(c.name) + ' is connected'}</h2><p>${r.arrived ? r.arrived + (r.arrived === 1 ? ' conversation' : ' conversations') + ' came in.' : r.again ? 'Messages keep arriving as before.' : 'New messages will appear in the inbox.'}</p>
      ${r.again ? '' : `<p class="so-note">Read-only until ${esc(stamp(B.account(id).readOnlyUntil))}. Until then, answer in the ${esc(C.name)} app.</p>`}
      <div class="acts"><button class="dbtn" type="button" data-soc="close">Stay here</button><a class="dbtn pri" href="inbox.html#inbox" data-soc="to-inbox" data-id="${id}">See them in the inbox</a></div></div>`;
  }
  function askDisconnect(id){
    const a = B.account(id);
    modal().innerHTML = `<div class="so-dlg"><h2 id="modalTitle">Disconnect ${esc(a.name)}?</h2><p>New messages stop coming in, waiting replies are cancelled and our key is deleted. The ${esc(CHANNELS[a.ch].name)} account itself does not change.</p>
      <label class="so-check"><input type="checkbox" id="soKeep"> <span>Keep the old conversations here to read</span></label>
      <div class="acts"><button class="dbtn" type="button" data-soc="close">Cancel</button><button class="dbtn warn" type="button" data-soc="off-yes" data-id="${id}">Disconnect</button></div></div>`;
    modal().showModal();
  }
  function askEndRO(id){
    const a = B.account(id);
    modal().innerHTML = `<div class="so-dlg"><h2 id="modalTitle">End the read-only week early?</h2><p>${esc(a.name)} was linked ${esc(stamp(a.connectedAt))}. The quiet week is there to catch mistakes before any reply leaves from this app. You can end it early if you have checked that messages arrive correctly.</p>
      <div class="acts"><button class="dbtn" type="button" data-soc="close">Keep it</button><button class="dbtn warn" type="button" data-soc="endro-yes" data-id="${id}">End it now</button></div></div>`;
    modal().showModal();
  }
  function lab(html, level){ again(); const el = $('#soLab'); if (el){ el.hidden = false; el.dataset.level = level || 'warn'; el.innerHTML = html; el.scrollIntoView({ block: 'nearest' }); } }
  const T = () => B.hooks().threads();

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-soc]'); if (!b || b.disabled) return; const id = b.dataset.id, D = B.state();
    switch (b.dataset.soc){
      case 'close': modal().close(); break;
      case 'connect': if (B.isBoss()) askConnect(id); break;
      case 'consent': if (B.LIVE){ const c = CATALOGUE.find(a => a.id === id); b.disabled = true; try { const r = await B.liveConnect(c.ch, c.team); if (r && r.connected){ modal().close(); await B.loadLive(); again(); } } catch (er){ toast(er.message); b.disabled = false; } } else consent(id); break;
      case 'allow': { const r = B.connect(id); again(); connected(id, r); break; }
      case 'to-inbox': e.preventDefault(); modal().close(); B.hooks().refresh('show-account', id); break;
      case 'disconnect': askDisconnect(id); break;
      case 'off-yes': { const keep = $('#soKeep').checked; if (B.LIVE){ try { await B.call('/disconnect', { accountId: id, keep }); } catch (er){ toast(er.message); break; } } B.disconnect(id, keep); modal().close(); again(); toast('Disconnected. No new messages will come in.'); break; }
      case 'pause': if (B.LIVE){ try { await B.call('/pause', { accountId: id, on: true }); } catch (er){ toast(er.message); break; } } B.pause(id, 'Paused by hand. Messages still come in, replies wait.'); again(); toast('Paused.'); break;
      case 'resume': if (B.LIVE){ try { await B.call('/pause', { accountId: id, on: false }); } catch (er){ toast(er.message); break; } } if (B.resume(id)){ again(); toast('Replies can go out again.'); } break;
      case 'endro': askEndRO(id); break;
      case 'endro-yes': if (B.LIVE){ try { await B.call('/read-only', { accountId: id, on: false }); } catch (er){ toast(er.message); break; } } B.account(id).readOnlyUntil = 0; B.note('Read-only week ended early', id, 'info'); B.save(); modal().close(); again(); toast('Replies from here are open.'); break;
      case 'pauseall-on': case 'pauseall-off': { const on = b.dataset.soc === 'pauseall-on'; if (B.LIVE){ try { await B.call('/pause', { all: true, on }); } catch (er){ toast(er.message); break; } } if (B.pauseAll(on)){ B.hooks().refresh('pause'); toast(on ? 'Everything is paused. No reply will leave.' : 'Sending is back on.'); } break; }
      case 'approve': { const x = B.approve(id); if (x){ again(); B.hooks().refresh('outbox'); toast(x.status === 'queued' ? 'Approved. It leaves in turn.' : x.reason); } break; }
      case 'cancel': B.cancel(id); again(); B.hooks().refresh('outbox'); toast('Cancelled. It was not sent.'); break;
      case 't-bulk': { const seen = {}, L = T().filter(t => { const k = t.handle || t.phone || t.email; return k && !seen[k] && (seen[k] = 1); }).slice(0, 12), r = B.bulk(L, 'Special offer this week, book now!'); lab(`<b>${esc(r.reason)}</b> ${esc(r.why)}`, 'bad'); break; }
      case 't-limit': { const a = B.account('ig-salon'); if (!a || a.status === 'off'){ lab('Connect the salon Instagram first.'); break; } const L = B.limitsOf('ig'), now = Date.now(), need = L.hour - B.usage('ig-salon').hour; for (let i = 0; i < need; i++) D.sends.push({ acc: 'ig-salon', ts: now - (2 + i * 2.7) * 60000, to: 'busy-' + i, fp: 'busy-' + i, tpl: false }); B.save(); lab(`<b>${L.hour} replies have now gone out this hour.</b> Answer any Instagram message in the inbox. It is saved and held until there is room. <a href="inbox.html#inbox">Open the inbox</a>`); break; }
      case 't-warn': { const a = B.account('ig-salon'); if (!a || a.status === 'off'){ lab('Connect the salon Instagram first.'); break; } B.pause('ig-salon', 'Instagram answered with a limit warning (code 80002). Nothing more goes out. Check Account Status in the Instagram app, wait a day, then press Resume.', true); lab('<b>The salon Instagram paused itself.</b> The other accounts keep working. Look at its card above.', 'bad'); break; }
      case 't-expire': { const a = B.account('mail-salon'); if (!a || a.status === 'off'){ lab('Connect the salon mailbox first.'); break; } a.tokenExp = Date.now() - HOUR; B.note('The sign-in expired', a.id, 'stop'); B.save(); lab('<b>The mailbox light turned red.</b> Press Reconnect on its card to bring it back.', 'bad'); break; }
      case 't-old': { const t = T().find(x => x.channel === 'wa' && B.visible(x) && !B.windowOf(x).open && !x.history); if (t) location.hash = 'thread=' + t.id; else lab('No WhatsApp chat older than 24 hours is loaded. Reset the demo data to get one.'); break; }
      case 't-twice': { const k = 'demo-' + Date.now(), a = B.accounts().find(x => x.status === 'connected'); if (!a) break; const one = B.ingest(a.id, k), two = B.ingest(a.id, k); lab(`<b>Delivered twice, counted once.</b> First delivery: ${one ? 'saved' : 'ignored'}. Second delivery: ${two ? 'saved' : 'ignored'}.`, 'ok'); break; }
    }
  });
  document.addEventListener('change', async e => {
    const el = e.target;
    if (el.dataset && el.dataset.limit && B.isBoss()){
      const [ch, k] = el.dataset.limit.split(':'), D = B.state(), v = Math.max(1, Math.min(B.cap(ch, k), Math.round(+el.value) || CHANNELS[ch].limits[k]));
      if (B.LIVE){ try { await B.call('/limits', { channel: ch, key: k, value: v }); } catch (er){ toast(er.message); el.value = B.limitsOf(ch)[k]; return; } }
      D.limits[ch] = Object.assign({}, D.limits[ch], { [k]: v }); B.note('Limit changed: ' + CHANNELS[ch].name + ', ' + v + ({ hour: ' an hour', day: ' in 24 hours', tpl: ' templates a day' })[k], '', 'info'); B.save(); el.value = v; again(); toast('Limit saved.');
    } else if (el.id === 'soHuman' && B.isBoss()){ if (B.LIVE){ try { await B.call('/human-agent', { on: el.checked }); } catch (er){ toast(er.message); el.checked = !el.checked; return; } } B.state().humanAgent = el.checked; B.note('Human Agent window ' + (el.checked ? 'on' : 'off'), '', 'info'); B.save(); again(); toast('Saved.'); }
  });
  B.render = render;
  // back from the platform's sign-in page (live): the server adds ?social=...
  const back = new URLSearchParams(location.search).get('social'), SAY = { connected: 'Connected. It starts read-only for 7 days.', cancelled: 'Nothing was connected.', expired: 'That sign-in took too long. Please try again.', 'no-access': 'Only the owner or a manager can connect accounts.', failed: 'It did not connect. The reason is under "What happened".' };
  if (SAY[back]) setTimeout(() => { toast(SAY[back]); history.replaceState(null, '', location.pathname + location.hash); }, 1200);
})();
