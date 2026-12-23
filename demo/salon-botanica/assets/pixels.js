/* Botanica pixels (v8): optional ad and social pixels, loaded ONLY after the visitor's marketing consent and ONLY for platforms whose ID the owner pasted.
   Add to public pages (after track.js):  <script src="assets/pixels.js" defer></script>
   - Demo: nothing loads and nothing is sent. Every event is written to a test log (localStorage "botanica.pixels.log") as "would fire" so the owner
     can see the mapping in analytics.html > Connections. A platform only loads in the demo if its "test mode" box is ticked AND an ID is set.
   - Live: set window.BOTANICA_LIVE = true (assets/config.js), keep IDs in "botanica.pixels.v1" (written by the Connections tab) or in
     window.BOTANICA_PIXELS = {meta:{id}, tiktok:{id}, ga4:{id}, gads:{id, bookLabel, purchaseLabel}, pinterest:{id}, snap:{id}, linkedin:{id, conversionId}}.
   - Access tokens (Meta Conversions API, TikTok Events API) are NEVER here: they live in the Edge Function secrets (supabase/functions/pixel-relay).
     The browser event and the server event carry the same event_id so the platform counts it once. Set window.BOTANICA_PIXEL_RELAY = "<edge function url>".
   - Consent: localStorage "botanica.consent" = {analytics, marketing}. Google Consent Mode v2 defaults are all "denied" and are updated on change.
   OUR EVENT -> STANDARD EVENT (see MAP below): page view -> PageView, service chosen -> ViewContent, sign-up -> Lead, deposit step -> InitiateCheckout,
   deposit paid or voucher bought -> Purchase (value, EUR), booking confirmed -> Schedule, WhatsApp / phone click -> Contact.
   Snippets and event names were written from memory on 20 Dec 2026 and are not live-checked: compare with each platform's current docs before going live. */
(function(){
  'use strict';
  if (window.BotanicaPixels) return;
  const KEY = 'botanica.pixels.v1', LOG = 'botanica.pixels.log';
  const PLATFORMS = [
    { id: 'meta', name: 'Meta Pixel + Conversions API', idLabel: 'Pixel ID', server: true, host: 'connect.facebook.net', where: 'Events Manager > Data sources > your Pixel' },
    { id: 'tiktok', name: 'TikTok Pixel + Events API', idLabel: 'Pixel ID', server: true, host: 'analytics.tiktok.com', where: 'TikTok Ads Manager > Events > Web events' },
    { id: 'ga4', name: 'Google tag (GA4)', idLabel: 'Measurement ID (G-...)', server: false, host: 'www.googletagmanager.com', where: 'GA4 > Admin > Data streams' },
    { id: 'gads', name: 'Google Ads conversions', idLabel: 'Conversion ID (AW-...)', server: false, host: 'www.googletagmanager.com', where: 'Google Ads > Goals > Conversions', extra: [['bookLabel', 'Booking conversion label'], ['purchaseLabel', 'Purchase conversion label']] },
    { id: 'pinterest', name: 'Pinterest Tag', idLabel: 'Tag ID', server: false, host: 's.pinimg.com', where: 'Pinterest Ads > Conversions' },
    { id: 'snap', name: 'Snapchat Pixel', idLabel: 'Pixel ID', server: false, host: 'sc-static.net', where: 'Snap Ads Manager > Events Manager' },
    { id: 'linkedin', name: 'LinkedIn Insight Tag (optional)', idLabel: 'Partner ID', server: false, host: 'snap.licdn.com', where: 'LinkedIn Campaign Manager > Insight tag', extra: [['conversionId', 'Conversion ID (booking)']] }
  ];
  // our event -> [meta, tiktok, ga4, pinterest, snap]
  const MAP = {
    PageView:         ['PageView', 'page', 'page_view', 'page', 'PAGE_VIEW'],
    ViewContent:      ['ViewContent', 'ViewContent', 'view_item', 'pagevisit', 'VIEW_CONTENT'],
    Lead:             ['Lead', 'CompleteRegistration', 'generate_lead', 'signup', 'SIGN_UP'],
    InitiateCheckout: ['InitiateCheckout', 'InitiateCheckout', 'begin_checkout', 'addtocart', 'START_CHECKOUT'],
    Purchase:         ['Purchase', 'CompletePayment', 'purchase', 'checkout', 'PURCHASE'],
    Schedule:         ['Schedule', 'SubmitForm', 'schedule_appointment', 'lead', 'CUSTOM_EVENT_1'],
    Contact:          ['Contact', 'Contact', 'contact', 'custom', 'CUSTOM_EVENT_2']
  };
  const COL = { meta: 0, tiktok: 1, ga4: 2, pinterest: 3, snap: 4 };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const live = () => window.BOTANICA_LIVE === true;
  const consent = () => { const c = read('botanica.consent', {}) || {}; const dnt = navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true; return { analytics: !!c.analytics && !dnt, marketing: !!c.marketing && !dnt }; };
  function config(){
    const base = Object.assign({}, read(KEY, {}) || {});
    const w = window.BOTANICA_PIXELS || {};
    PLATFORMS.forEach(p => { base[p.id] = Object.assign({ id: '', test: false }, base[p.id] || {}, w[p.id] || {}); });
    return base;
  }
  function saveConfig(c){ write(KEY, c); sync(); }
  const active = (p, cfg, cs) => !!(cfg[p.id] && cfg[p.id].id) && (live() || cfg[p.id].test);
  const why = (p, cfg, cs) => !cfg[p.id].id ? 'no ID set' : !(live() || cfg[p.id].test) ? 'demo: tick Test mode to load' : !cs.marketing && !(p.id === 'ga4' && cs.analytics) ? 'no marketing consent' : '';

  /* ---------- loaders (each runs once, after consent) ---------- */
  const loaded = {}, scriptTag = src => { const s = document.createElement('script'); s.async = true; s.src = src; (document.head || document.documentElement).appendChild(s); return s; };
  const L = {
    meta(c){ const f = window; if (f.fbq) return; const n = f.fbq = function(){ n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []; scriptTag('https://connect.facebook.net/en_US/fbevents.js'); f.fbq('init', c.id); },
    tiktok(c){ const w = window, t = 'ttq'; w.TiktokAnalyticsObject = t; const q = w[t] = w[t] || []; ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group'].forEach(m => { q[m] = function(){ q.push([m].concat([].slice.call(arguments))); }; }); scriptTag('https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=' + encodeURIComponent(c.id) + '&lib=ttq'); },
    ga4(c){ gtagInit(); window.gtag('config', c.id, { send_page_view: false }); },
    gads(c){ gtagInit(); window.gtag('config', c.id); },
    pinterest(c){ if (window.pintrk) return; const p = window.pintrk = function(){ p.queue.push([].slice.call(arguments)); }; p.queue = []; p.version = '3.0'; scriptTag('https://s.pinimg.com/ct/core.js'); window.pintrk('load', c.id); },
    snap(c){ if (window.snaptr) return; const s = window.snaptr = function(){ s.handleRequest ? s.handleRequest.apply(s, arguments) : s.queue.push(arguments); }; s.queue = []; scriptTag('https://sc-static.net/scevent.min.js'); window.snaptr('init', c.id); },
    linkedin(c){ window._linkedin_data_partner_ids = (window._linkedin_data_partner_ids || []).concat([c.id]); scriptTag('https://snap.licdn.com/li.lms-analytics/insight.min.js'); }
  };
  let gtagReady = false;
  function gtagInit(){
    if (gtagReady) return; gtagReady = true; window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', wait_for_update: 500 });
    window.gtag('js', new Date()); scriptTag('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent((config().ga4.id || config().gads.id)));
    consentMode();
  }
  function consentMode(){ if (!window.gtag) return; const c = consent(); window.gtag('consent', 'update', { ad_storage: c.marketing ? 'granted' : 'denied', ad_user_data: c.marketing ? 'granted' : 'denied', ad_personalization: c.marketing ? 'granted' : 'denied', analytics_storage: (c.analytics || c.marketing) ? 'granted' : 'denied' }); }
  function sync(){
    const cfg = config(), cs = consent();
    PLATFORMS.forEach(p => {
      if (loaded[p.id] || !active(p, cfg, cs) || why(p, cfg, cs)) return;
      try { L[p.id](cfg[p.id]); loaded[p.id] = true; } catch (e) {}
    });
    consentMode();
  }

  /* ---------- firing ---------- */
  const eid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function call(p, ev, v, id, cfg){
    const m = MAP[ev][COL[p.id]], val = v && v.value != null ? { value: +v.value, currency: 'EUR' } : {};
    if (p.id === 'meta') window.fbq('track', m, Object.assign({}, val, v && v.name ? { content_name: v.name } : {}), { eventID: id });
    else if (p.id === 'tiktok') { if (m === 'page') window.ttq.page(); else window.ttq.track(m, Object.assign({}, val), { event_id: id }); }
    else if (p.id === 'ga4') window.gtag('event', m, Object.assign({}, val, v && v.value != null ? { transaction_id: id } : {}));
    else if (p.id === 'gads'){ const lb = ev === 'Purchase' ? cfg.gads.purchaseLabel : ev === 'Schedule' ? cfg.gads.bookLabel : ''; if (lb) window.gtag('event', 'conversion', Object.assign({ send_to: cfg.gads.id + '/' + lb, transaction_id: id }, val)); else return false; }
    else if (p.id === 'pinterest'){ if (m === 'page') window.pintrk('page'); else window.pintrk('track', m, Object.assign({ event_id: id }, v && v.value != null ? { value: +v.value, currency: 'EUR' } : {})); }
    else if (p.id === 'snap') window.snaptr('track', m, Object.assign({ client_dedup_id: id }, v && v.value != null ? { price: +v.value, currency: 'EUR' } : {}));
    else if (p.id === 'linkedin'){ if (ev === 'Schedule' && cfg.linkedin.conversionId && window.lintrk) window.lintrk('track', { conversion_id: +cfg.linkedin.conversionId }); else return false; }
    return true;
  }
  function fire(ev, v, opt){
    if (!MAP[ev]) return null;
    const cfg = config(), cs = consent(), id = (opt && opt.id) || eid(), row = { ts: Date.now(), ev, id, value: v && v.value != null ? +v.value : null, name: (v && v.name) || '', page: location.pathname.split('/').pop() || 'index.html', test: !!(opt && opt.test), res: [] };
    sync();
    PLATFORMS.forEach(p => {
      const name = p.id === 'gads' ? (ev === 'Purchase' ? 'conversion (purchase)' : ev === 'Schedule' ? 'conversion (booking)' : '-') : p.id === 'linkedin' ? (ev === 'Schedule' ? 'conversion' : 'auto page view') : MAP[ev][COL[p.id]];
      const cfgOn = cfg[p.id] && cfg[p.id].id; let status = 'off', note = '';
      if (cfgOn){ const w = why(p, cfg, cs); if (w){ status = 'dry'; note = w; } else { try { status = call(p, ev, v, id, cfg) === false ? 'skipped' : 'sent'; if (status === 'skipped') note = 'no label for this event'; } catch (e) { status = 'error'; note = String(e.message || e).slice(0, 60); } } }
      else { status = 'dry'; note = 'no ID set (would fire as ' + name + ')'; }
      row.res.push({ p: p.id, name, status, note });
    });
    // server side (Conversions API / Events API) through the salon's own relay: same event_id, no tokens in the browser
    const relay = window.BOTANICA_PIXEL_RELAY;
    if (relay && live() && cs.marketing && navigator.sendBeacon){ try { navigator.sendBeacon(relay, JSON.stringify({ event: ev, event_id: id, value: row.value, currency: 'EUR', url: location.origin + location.pathname, ts: Math.floor(row.ts / 1000) })); row.server = 'sent'; } catch (e) { row.server = 'error'; } }
    else row.server = relay ? 'dry (' + (live() ? 'no marketing consent' : 'demo') + ')' : 'dry (no relay URL)';
    const log = read(LOG, []); log.unshift(row); log.length = Math.min(log.length, 120); write(LOG, log);
    try { dispatchEvent(new CustomEvent('botanica:pixel-log', { detail: row })); } catch (e) {}
    return row;
  }

  /* ---------- wire our events to the standard ones ---------- */
  if (!(document.body && document.body.classList.contains('dash'))){
    const on = (n, fn) => addEventListener('botanica:' + n, e => { try { fn(e.detail || {}); } catch (x) {} });
    const seenStep = {};
    on('booking', d => {
      if (d.step === 'service' && !seenStep.service){ seenStep.service = 1; fire('ViewContent', { name: 'service' }); }
      if (d.step === 'deposit' && !seenStep.deposit){ seenStep.deposit = 1; fire('InitiateCheckout', { value: d.value }); }
      if (d.step === 'confirmed' && !seenStep.confirmed){ seenStep.confirmed = 1; fire('Schedule', { value: d.value }); }
    });
    on('signup', d => fire('Lead', { name: d.method || '' }));
    on('voucher', d => fire('Purchase', { value: d.amount, name: 'gift voucher' }));
    on('payment', d => { if (d.state === 'paid') fire('Purchase', { value: d.amount, name: 'deposit' }); });
    on('consent', () => { sync(); });
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = (a.getAttribute('href') || '').toLowerCase(); if (/wa\.me|api\.whatsapp\.com|^tel:/.test(h)) fire('Contact', { name: /^tel:/.test(h) ? 'phone' : 'whatsapp' }); }, true);
    const pv = () => { if (consent().marketing || consent().analytics || true) fire('PageView'); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pv, { once: true }); else pv();
  }
  window.BotanicaPixels = { PLATFORMS, MAP, config, saveConfig, fire, consent, log: () => read(LOG, []), clearLog: () => write(LOG, []), live, sync, active, why,
    test(ev){ return fire(ev, ev === 'Purchase' || ev === 'Schedule' ? { value: 65 } : {}, { test: true }); } };
  sync();
})();
