/* Salon Botanica: BotanicaAI, a provider-agnostic AI connector the salon plugs into its OWN subscription.
   Public interface (used by CRM, inbox, finance and try-on):
     BotanicaAI.run(task, input, { clientId }) -> Promise<{ text } | { imageUrl }, plus { usage, demo, task }>
     BotanicaAI.canUse(task, clientId)          -> { ok, reason, monthUsed, monthCap, clientUsed, clientCap, left }
     BotanicaAI.TASKS, .settings(), .saveSettings(patch), .usage(filter), .counters(), .resetUsage(), .monthKey()
   Tasks: caption, reply, client_summary, occasion_message, tryon_image, consult.
   Modes:
     demo (default): good template outputs, NO network calls. The try-on preview is a canvas recolour of the photo.
     live: every call goes to the salon's own proxy (supabase/ai-proxy.ts, a Supabase Edge Function). The provider key
           lives in the proxy's secrets, never in the browser. The key field below is only kept locally in demo mode.
   Storage (this browser): botanica.crm.ai.settings, botanica.crm.ai.usage */
(function(){
  'use strict';
  const SKEY = 'botanica.crm.ai.settings', UKEY = 'botanica.crm.ai.usage';

  const TASKS = {
    caption:          { label: 'Social caption',        kind: 'text',  who: 'staff',  monthCap: 300, clientCap: 0 },
    reply:            { label: 'Inbox reply draft',     kind: 'text',  who: 'staff',  monthCap: 600, clientCap: 0 },
    client_summary:   { label: 'Client summary',        kind: 'text',  who: 'staff',  monthCap: 300, clientCap: 0 },
    occasion_message: { label: 'Occasion message',      kind: 'text',  who: 'staff',  monthCap: 300, clientCap: 0 },
    tryon_image:      { label: 'Colour try-on image',   kind: 'image', who: 'public', monthCap: 150, clientCap: 3 },
    consult:          { label: 'Colour consult helper', kind: 'text',  who: 'public', monthCap: 400, clientCap: 5 }
  };
  // Suggested models per provider. The salon picks its own; names change, so check the provider's docs before going live.
  const PROVIDERS = {
    openai:     { label: 'OpenAI',                       base: 'https://api.openai.com/v1',                          text: 'gpt-4o-mini',      image: 'gpt-image-1' },
    anthropic:  { label: 'Anthropic (Claude)',           base: 'https://api.anthropic.com/v1',                       text: 'claude-opus-5-5',  image: '' },
    gemini:     { label: 'Google Gemini',                base: 'https://generativelanguage.googleapis.com/v1beta',   text: 'gemini-2.5-flash', image: 'gemini-2.5-flash-image' },
    replicate:  { label: 'Replicate (images)',           base: 'https://api.replicate.com/v1',                       text: '',                 image: 'owner/model:version' },
    fal:        { label: 'fal.ai (images)',              base: 'https://fal.run',                                    text: '',                 image: 'fal-ai/flux/dev/image-to-image' },
    compatible: { label: 'Any OpenAI-compatible endpoint', base: 'https://your-endpoint.example/v1',                 text: 'your-model',       image: '' }
  };

  function defaults(){
    const t = {};
    Object.keys(TASKS).forEach(k => { t[k] = { on: true, model: '', monthCap: TASKS[k].monthCap, clientCap: TASKS[k].clientCap }; });
    return { mode: 'demo', provider: 'openai', imageProvider: 'fal', baseUrl: '', apiKey: '', proxyUrl: '', tone: 'warm, plain, Irish salon voice', tasks: t };
  }
  const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  function settings(){
    const d = defaults(), s = read(SKEY, {});
    const out = Object.assign({}, d, s);
    out.tasks = Object.assign({}, d.tasks);
    Object.keys(d.tasks).forEach(k => { out.tasks[k] = Object.assign({}, d.tasks[k], (s.tasks || {})[k] || {}); });
    return out;
  }
  function saveSettings(patch){
    const cur = settings(), next = Object.assign({}, cur, patch || {});
    if (patch && patch.tasks){ next.tasks = Object.assign({}, cur.tasks); Object.keys(patch.tasks).forEach(k => next.tasks[k] = Object.assign({}, cur.tasks[k], patch.tasks[k])); }
    write(SKEY, next); return next;
  }

  /* ---------------- usage log + limits ---------------- */
  const monthKey = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const log = () => read(UKEY, []);
  function usage(f){
    f = f || {};
    return log().filter(u => (!f.task || u.task === f.task) && (!f.clientId || u.clientId === f.clientId) && (!f.month || u.month === f.month));
  }
  function counters(){
    const m = monthKey(), s = settings(), rows = usage({ month: m });
    const o = {};
    Object.keys(TASKS).forEach(k => { const r = rows.filter(u => u.task === k && u.ok); o[k] = { used: r.length, cap: +s.tasks[k].monthCap || 0, on: !!s.tasks[k].on, tokens: r.reduce((a, u) => a + (u.tokensIn || 0) + (u.tokensOut || 0), 0) }; });
    return o;
  }
  function canUse(task, clientId){
    const T = TASKS[task]; if (!T) return { ok: false, reason: 'Unknown task "' + task + '".' };
    const s = settings(), cfg = s.tasks[task], m = monthKey();
    const rows = usage({ task, month: m }).filter(u => u.ok);
    const monthCap = +cfg.monthCap || 0, clientCap = +cfg.clientCap || 0;
    const clientUsed = clientId ? rows.filter(u => u.clientId === clientId).length : 0;
    const base = { monthUsed: rows.length, monthCap, clientUsed, clientCap };
    if (!cfg.on) return Object.assign(base, { ok: false, code: 'off', reason: T.label + ' is switched off by the salon.', left: 0 });
    if (monthCap && rows.length >= monthCap) return Object.assign(base, { ok: false, code: 'month', reason: 'The salon\'s monthly limit for ' + T.label.toLowerCase() + ' is used up. It resets on the 1st.', left: 0 });
    if (clientCap && clientId && clientUsed >= clientCap) return Object.assign(base, { ok: false, code: 'client', reason: 'You have used all ' + clientCap + ' of this month\'s ' + T.label.toLowerCase() + 's. They reset on the 1st.', left: 0 });
    const left = Math.min(monthCap ? monthCap - rows.length : Infinity, clientCap && clientId ? clientCap - clientUsed : Infinity);
    return Object.assign(base, { ok: true, left: left === Infinity ? null : left });
  }
  function record(entry){
    const l = log(); l.push(entry);
    while (l.length > 800) l.shift();
    write(UKEY, l);
    try { window.dispatchEvent(new CustomEvent('botanica-ai-usage', { detail: entry })); } catch (e) {}
  }
  function resetUsage(){ write(UKEY, []); }

  /* ---------------- demo outputs (templates, no network) ---------------- */
  const first = n => String(n || 'there').trim().split(/\s+/)[0];
  const pick = (arr, seed) => arr[Math.abs(hash(String(seed || Date.now()))) % arr.length];
  function hash(s){ let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  const approxTokens = s => Math.ceil(String(s || '').length / 4);

  const DEMO = {
    caption(i){
      const svc = i.service || 'a soft balayage', who = i.stylist ? ' by ' + i.stylist : '';
      const plat = (i.platform || 'instagram').toLowerCase();
      const lines = [
        `${cap(svc)}${who}, painted by hand and glossed to finish. Lived-in colour that grows out softly, so you are not back in the chair every four weeks.\n\nBook online or call 01 559 0783.`,
        `Before the gloss, after the gloss. ${cap(svc)}${who} for a client who wanted "warmer, but not orange". We think we nailed it.\n\nBook your consultation at the link in bio.`,
        `Quiet Tuesday, big transformation. ${cap(svc)}${who}, finished with a bouncy blowdry. North Street, Swords.`
      ];
      let t = pick(lines, svc + (i.topic || ''));
      if (i.topic) t = i.topic.trim().replace(/\.?$/, '.') + ' ' + t;
      if (plat !== 'tiktok') t += '\n\n#swordshair #dublinbalayage #salonbotanica';
      return t;
    },
    reply(i){
      const n = first(i.name), msg = String(i.message || '').toLowerCase();
      if (/price|how much|cost|€/.test(msg)) return `Hi ${n}, thanks for getting in touch! Prices depend on length and what you'd like done, so the menu shows "from" prices. Balayage starts from €149.99 for a half head with blowdry. If you send us a photo of your hair now and the look you're after, we can give you a better idea, or book a quick consultation online.`;
      if (/book|appointment|available|slot|free/.test(msg)) return `Hi ${n}, we'd love to see you. You can see every free time online at salonbotanica (Book), or reply with the day that suits and the service, and we'll check the diary for you.`;
      if (/cancel|move|change/.test(msg)) return `Hi ${n}, no problem at all. Reply with the new day or time that works and we'll move it for you. We just ask for 24 hours notice where possible.`;
      if (/thank|love|amazing|gorgeous/.test(msg)) return `Ah thank you so much ${n}! That made our day. We'll pass it on to the team. See you next time.`;
      return `Hi ${n}, thanks for your message! One of the team will come back to you shortly. For bookings, the quickest way is online, or call us on 01 559 0783.`;
    },
    client_summary(i){
      const c = i.client || {}, m = i.metrics || {};
      const parts = [];
      parts.push(`${c.name || 'This client'} is ${m.segment === 'VIP' ? 'a VIP' : /^[AEIOU]/i.test(m.segment || 'r') ? 'an ' + String(m.segment).toLowerCase() : 'a ' + String(m.segment || 'regular').toLowerCase()} client${m.visits ? ' with ' + m.visits + ' visit' + (m.visits === 1 ? '' : 's') : ''}${m.spend ? ' and about €' + Math.round(m.spend) + ' spent' : ''}.`);
      if (m.avgDays) parts.push(`${first(c.name)} usually comes back every ${m.avgDays} days${m.favStylist ? ', mostly with ' + m.favStylist : ''}${m.favService ? ', and most often books ' + m.favService : ''}.`);
      if (m.overdue) parts.push(`${first(c.name)} is ${m.overdueDays} days past her usual return date: a friendly rebooking note is a good idea.`);
      else if (m.nextExpected) parts.push(`Next visit expected around ${m.nextExpected}.`);
      if (m.allergies) parts.push(`Watch: ${m.allergies}.`);
      if (m.patchDue) parts.push('Patch test is due before the next colour.');
      if (m.referrals) parts.push(`${first(c.name)} has referred ${m.referrals} friend${m.referrals > 1 ? 's' : ''}: worth a thank-you.`);
      if (m.noShows) parts.push(`${m.noShows} no-show${m.noShows > 1 ? 's' : ''} on file, so a reminder the day before helps.`);
      if (m.lastFormula) parts.push(`Last formula: ${m.lastFormula}.`);
      return parts.join(' ');
    },
    occasion_message(i){
      const n = first(i.name), st = i.stylist ? i.stylist : 'the team', occ = String(i.occasion || 'birthday').toLowerCase();
      const map = {
        birthday: `Happy birthday ${n}! Everyone at Botanica hopes you have a lovely day. If you fancy a birthday blowdry or a gloss this month, ${st} would love to see you. Book online any time.`,
        wedding: `Hi ${n}, not long now until the big day! Have you thought about a hair trial? ${st} can do a trial a few weeks before so everything is calm on the morning. Just reply and we'll find a time.`,
        debs: `Hi ${n}, debs season is coming! Upstyles book up fast, so if you'd like a trial and a morning slot, let us know your date and we'll hold it.`,
        graduation: `Congratulations on graduating, ${n}! If you'd like your hair done for the ceremony, ${st} has a few morning slots. Reply with your date.`,
        anniversary: `Hi ${n}, happy anniversary to you both! If you're heading out to celebrate, a blowdry or GHD curls takes 30 minutes. Book online any time.`
      };
      let t = map[occ] || `Hi ${n}, we hear ${i.occasion || 'a special day'} is coming up. If you'd like your hair done for it, ${st} would love to help. Reply and we'll find a time.`;
      if (i.offer) t += ' ' + i.offer;
      return t;
    },
    consult(i){
      const goal = String(i.goal || i.question || '').toLowerCase(), type = String(i.hairType || '').toLowerCase();
      const out = [];
      if (/blonde|lighter|balayage|highlight/.test(goal)) out.push('Going lighter is usually done in stages. A hand-painted balayage keeps your roots soft, so regrowth is gentle and you can leave 10 to 12 weeks between visits.');
      else if (/grey|gray|cover/.test(goal)) out.push('For grey coverage, a tint on the roots every 5 to 6 weeks keeps it even. A gloss between visits softens the line.');
      else if (/copper|red|warm/.test(goal)) out.push('Copper and red fade faster than other shades, so a gloss every 6 weeks keeps them bright.');
      else out.push('A short consultation in the salon is the best start: your stylist checks your hair\'s history and condition before choosing a shade.');
      if (/fine/.test(type)) out.push('Fine hair suits soft, blended colour, and a bond treatment such as Olaplex helps it stay strong.');
      if (/curly|wavy/.test(type)) out.push('On curls, colour is placed to follow the curl pattern, and a curly blowdry shows it off.');
      out.push('A patch test is needed 48 hours before any colour if you are new or it has been a while.');
      return out.join(' ');
    }
  };
  function cap(s){ s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  /* Try-on demo: a tasteful recolour of the uploaded photo on canvas. Not an AI render.
     Mask = upper and outer parts of the frame, minus skin-like pixels and very bright background. */
  function hexToRgb(h){ h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function loadImg(src){ return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('The photo could not be opened.')); im.src = src; }); }
  async function demoTryOn(i){
    if (!i || !i.image) throw new Error('Add a photo first.');
    const img = await loadImg(i.image);
    const W = Math.min(720, img.width), H = Math.round(img.height * W / img.width);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H), p = d.data;
    const [tr, tg, tb] = hexToRgb((i.shade && i.shade.hex) || '#B8733E');
    const style = (i.style || 'all-over');
    const strength = style === 'all-over' ? 0.62 : style === 'gloss' ? 0.38 : 0.7;
    const tL = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;
    for (let y = 0; y < H; y++){
      const fy = y / H;
      for (let xx = 0; xx < W; xx++){
        const k = (y * W + xx) * 4, r = p[k], g = p[k + 1], b = p[k + 2];
        const L = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const fx = Math.abs(xx / W - 0.5) * 2;                     // 0 centre, 1 edge
        // where hair usually is in a selfie: top of frame and the sides, fading out at the face centre
        let w = Math.max(1 - fy / 0.42, 0) * 0.9 + Math.max(fx - 0.38, 0) * 1.4 * (1 - fy * 0.5);
        w = Math.min(1, w);
        // skin-like pixels get no colour
        // skin-like pixels near the face centre get no colour (hair can be skin-toned too, so the outer frame is left in)
        const skin = r > 95 && g > 40 && b > 20 && r > g && r > b && (r - Math.min(g, b)) > 15 && Math.abs(r - g) > 12 && L > 0.35 && fx < 0.55 && fy > 0.2;
        if (skin) w *= 0.12;
        if (L > 0.93 || L < 0.03) w *= 0.15;                      // blown-out background or pure black
        if (style === 'balayage') w *= Math.min(1, 0.25 + fy * 1.6) * (0.55 + 0.45 * Math.sin(xx / W * 40 + fy * 6) * 0.5 + 0.225);
        if (style === 'face-framing') w = Math.max(w * 0.35, (fx > 0.25 && fx < 0.6 && fy > 0.12 && fy < 0.75 && !skin) ? 0.8 : 0);
        if (style === 'ombre') w *= Math.min(1, Math.max(0, (fy - 0.25) * 2.4));
        w *= strength;
        if (w <= 0.01) continue;
        // keep the photo's light and shade, swap the hue: colour blend toward the target at the pixel's own lightness
        const lift = style === 'balayage' || style === 'face-framing' ? 0.18 : 0;
        const nl = Math.min(1, L * (0.55 + tL * 0.9) + lift * w);
        const sc = nl / Math.max(tL, 0.05);
        const nr = Math.min(255, tr * sc), ng = Math.min(255, tg * sc), nb = Math.min(255, tb * sc);
        p[k] = r + (nr - r) * w; p[k + 1] = g + (ng - g) * w; p[k + 2] = b + (nb - b) * w;
      }
    }
    x.putImageData(d, 0, 0);
    // small corner label so a saved preview is never mistaken for a real result
    x.font = '600 ' + Math.max(11, Math.round(W / 48)) + 'px Inter, system-ui, sans-serif';
    const lab = 'Preview only · Salon Botanica demo';
    const tw = x.measureText(lab).width;
    const bh = Math.round(W / 22), by = H - Math.round(W * 0.14) - bh;
    x.fillStyle = 'rgba(14,21,18,.62)'; x.fillRect(W - tw - 22, by, tw + 14, bh);
    x.fillStyle = '#F1EEE6'; x.fillText(lab, W - tw - 15, by + bh * 0.72);
    return c.toDataURL('image/jpeg', 0.86);
  }

  /* ---------------- live adapter: the salon's own proxy ---------------- */
  async function live(task, input, opts, s){
    if (!s.proxyUrl) throw new Error('Live mode needs the proxy URL (your Supabase Edge Function). See supabase/ai-proxy.ts.');
    const headers = { 'Content-Type': 'application/json' };
    // Staff tasks send the signed-in staff session token; the proxy checks it. Public tasks are limited per client key + IP.
    try { const sb = window.SBAPI && window.SBAPI.client; if (sb){ const ses = (await sb.auth.getSession()).data.session; if (ses) headers.Authorization = 'Bearer ' + ses.access_token; } } catch (e) {}
    const res = await fetch(s.proxyUrl, { method: 'POST', headers, body: JSON.stringify({ task, input, clientKey: opts.clientId || null, model: s.tasks[task].model || null, tone: s.tone }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j.error || ('AI proxy error ' + res.status)), { code: j.code || 'proxy' });
    return j; // { text | imageUrl, usage: { tokensIn, tokensOut, model, provider } }
  }

  async function run(task, input, opts){
    opts = opts || {};
    const T = TASKS[task]; if (!T) throw new Error('Unknown AI task: ' + task);
    const chk = canUse(task, opts.clientId);
    if (!chk.ok) throw Object.assign(new Error(chk.reason), { code: chk.code, limits: chk });
    const s = settings(), t0 = Date.now();
    const model = s.tasks[task].model || (T.kind === 'image' ? (PROVIDERS[s.imageProvider] || {}).image : (PROVIDERS[s.provider] || {}).text) || '';
    const entry = { id: 'ai_' + t0.toString(36) + Math.random().toString(36).slice(2, 6), task, clientId: opts.clientId || null, at: new Date().toISOString(), month: monthKey(), mode: s.mode, provider: T.kind === 'image' ? s.imageProvider : s.provider, model, ok: false, source: opts.source || '' };
    try {
      let out;
      if (s.mode === 'live') out = await live(task, input, opts, s);
      else {
        await new Promise(r => setTimeout(r, T.kind === 'image' ? 650 : 380)); // feel of a real call
        out = T.kind === 'image' ? { imageUrl: await demoTryOn(input) } : { text: DEMO[task](input || {}) };
        out.usage = { tokensIn: approxTokens(JSON.stringify(input || {}).replace(/data:[^"]+/g, '')), tokensOut: approxTokens(out.text || ''), images: T.kind === 'image' ? 1 : 0, model: 'demo-template', provider: 'demo' };
      }
      entry.ok = true; entry.ms = Date.now() - t0;
      entry.tokensIn = (out.usage || {}).tokensIn || 0; entry.tokensOut = (out.usage || {}).tokensOut || 0;
      record(entry);
      const after = canUse(task, opts.clientId);
      return Object.assign({ task, demo: s.mode !== 'live', limits: after }, out, { usage: Object.assign({}, out.usage, { left: after.left }) });
    } catch (err){
      entry.error = String(err.message || err).slice(0, 160); entry.ms = Date.now() - t0;
      record(entry);
      throw err;
    }
  }

  window.BotanicaAI = { run, canUse, TASKS, PROVIDERS, settings, saveSettings, usage, counters, resetUsage, monthKey, defaults };
})();
