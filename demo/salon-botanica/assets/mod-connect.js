/* Botanica analytics (v8): Connections & pixels tab. The owner pastes IDs here (tokens never: they live in Edge Function secrets).
   Pixels load only after marketing consent and only for platforms with an ID; in the demo they load only if "Test mode" is ticked.
   The test panel shows every event that would fire (or did), with the platform's standard name and the shared event_id used for server-side dedup. */
(function(){
  'use strict';
  const B = window.BAN; if (!B) return;
  const { S, esc, nf, tip, T } = B;
  const P = () => window.BotanicaPixels;
  const STEPS = {
    meta: ['Events Manager > Connect data sources > Web > Meta Pixel: copy the Pixel ID (digits only).', 'For the server side: Settings > Conversions API > Generate access token, then store it as a Supabase secret META_CAPI_TOKEN (never here).', 'Open Test Events in Events Manager and use its test code with the relay while testing.'],
    tiktok: ['TikTok Ads Manager > Assets > Events > Web events > Set up: copy the Pixel ID.', 'Events API: generate an access token and store it as TIKTOK_ACCESS_TOKEN (Edge Function secret).', 'Check Test events in the same screen.'],
    ga4: ['GA4 > Admin > Data streams > Web: copy the Measurement ID (G-XXXXXXXXXX).', 'Consent Mode v2 is set up for you: everything starts denied and updates after the visitor chooses.', 'Mark generate_lead, schedule_appointment and purchase as key events in GA4.'],
    gads: ['Google Ads > Goals > Conversions > New: copy the Conversion ID (AW-...) and the label of each conversion action.', 'Paste the label for "booking confirmed" and for "purchase".', 'EU/EEA: Consent Mode v2 signals are required for remarketing and conversion modelling.'],
    pinterest: ['Pinterest Ads > Conversions > Install the Pinterest tag: copy the Tag ID.', 'Check events in Tag helper.'],
    snap: ['Snap Ads Manager > Events Manager > Snap Pixel: copy the Pixel ID.', 'Booking confirmed and Contact use custom events 1 and 2: rename them in Events Manager.'],
    linkedin: ['Campaign Manager > Analyze > Insight tag: copy the Partner ID.', 'Create a conversion for the booking page and paste its Conversion ID (optional).']
  };
  function view(){
    const px = P(), cfg = px.config(), cs = px.consent(), log = px.log().slice(0, 18), live = T.liveEvents().length, sess = T.liveSessions().length;
    const badge = p => { const c = cfg[p.id]; if (!c.id) return '<span class="an-st st-off">no ID</span>'; const w = px.why(p, cfg, cs); return w ? `<span class="an-st st-dry">${esc(w)}</span>` : '<span class="an-st st-sent">active</span>'; };
    const cards = px.PLATFORMS.map(p => { const c = cfg[p.id]; return `<section class="an-card w4"><h2 style="font-size:20px">${esc(p.name)}</h2><p class="an-sub">${badge(p)} ${p.server ? '<span class="an-st st-off">+ server events</span>' : ''}<br>Find it: ${esc(p.where)}</p>
      <div class="an-field"><label for="pf-${p.id}-id">${esc(p.idLabel)}</label><input type="text" id="pf-${p.id}-id" data-pf="${p.id}:id" value="${esc(c.id)}" autocomplete="off" placeholder="paste the ID, not a token" spellcheck="false"></div>
      ${(p.extra || []).map(([k, l]) => `<div class="an-field"><label for="pf-${p.id}-${k}">${esc(l)}</label><input type="text" id="pf-${p.id}-${k}" data-pf="${p.id}:${k}" value="${esc(c[k] || '')}" autocomplete="off" spellcheck="false"></div>`).join('')}
      <label class="an-chk"><input type="checkbox" data-pftest="${p.id}" ${c.test ? 'checked' : ''}> Test mode (load in the demo)</label>
      <details style="margin-top:8px"><summary class="an-note" style="cursor:pointer">Setup steps</summary><ol class="an-note" style="margin:6px 0 0 18px;padding:0">${(STEPS[p.id] || []).map(x => `<li>${esc(x)}</li>`).join('')}</ol></details></section>`; }).join('');
    const maps = Object.keys(px.MAP).map(k => `<tr><td><b style="color:var(--bone)">${k}</b></td><td>${{ PageView: 'every page view', ViewContent: 'a service is chosen (booking step 1)', Lead: 'sign-up (Google, email, phone)', InitiateCheckout: 'deposit step reached', Purchase: 'deposit paid or gift voucher bought (value, EUR)', Schedule: 'booking confirmed', Contact: 'WhatsApp or phone click' }[k]}</td>${px.MAP[k].map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('');
    const rows = log.map(r => `<tr><td>${new Date(r.ts).toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td><b style="color:var(--bone)">${esc(r.ev)}</b>${r.test ? ' <span class="an-st st-off">test</span>' : ''}<br><small style="color:var(--dk-sage);font:11px var(--mono)">${esc(r.page)} · ${esc(r.id)}${r.value != null ? ' · €' + r.value : ''}</small></td><td>${r.res.filter(x => x.status !== 'off' || true).map(x => `<span class="an-st st-${x.status}"${tip(`<b>${esc(x.p)}</b>: ${esc(x.name)}<br>${esc(x.note || x.status)}`)}>${esc(x.p)}</span>`).join(' ')}</td><td>${esc(r.server || '')}</td></tr>`).join('');
    return `${B.barHtml({ range: false })}
    <div class="an-grid">
      <section class="an-card w6"><h2>Tracker &amp; consent</h2><p class="an-sub">What this browser is allowed to record. Visitors choose on the public site; this switch only simulates it for testing.</p>
        <label class="an-chk"><input type="checkbox" id="cAn" ${cs.analytics ? 'checked' : ''}> Analytics consent (first-party events, no cookies)</label><br>
        <label class="an-chk" style="margin-top:8px"><input type="checkbox" id="cMk" ${cs.marketing ? 'checked' : ''}> Marketing consent (ad and social pixels)</label>
        <ul class="an-list" style="margin-top:12px"><li><span>Real events in this browser</span><b>${nf(live)}</b></li><li><span>Real sessions in this browser</span><b>${nf(sess)}</b></li><li><span>Sample history</span><b>${nf(T.sampleCount())} sessions (90 days)</b></li><li><span>Do Not Track / Global Privacy Control</span><b>${navigator.doNotTrack === '1' || navigator.globalPrivacyControl ? 'on: nothing is recorded' : 'off'}</b></li></ul>
        <p style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0"><button type="button" class="an-btn sm" data-act3="reseed">Regenerate the sample history</button><button type="button" class="an-btn sm" data-act3="clear">Clear real events</button></p></section>
      <section class="an-card w6"><h2>Put the tracker on the site</h2><p class="an-sub">One line per public page, before the closing body tag (site.js or book.js can add it for every page).</p><pre class="an-note" style="white-space:pre-wrap;background:#0F1D16;border:1px solid var(--dk-line);border-radius:10px;padding:10px;font-family:var(--mono)">&lt;script src="assets/track.js" defer&gt;&lt;/script&gt;
&lt;script src="assets/pixels.js" defer&gt;&lt;/script&gt;</pre><p class="an-note">Events the site can dispatch: <b>botanica:popup</b>, <b>botanica:signup</b>, <b>botanica:booking</b>, <b>botanica:checkout</b>, <b>botanica:voucher</b>, <b>botanica:tryon</b>, <b>botanica:colour</b>, <b>botanica:enrol</b>, <b>botanica:intro</b>. Details are in the header of track.js. The owner area is never counted.</p></section>
      ${cards}
      <section class="an-card w12"><h2>Event mapping</h2><p class="an-sub">Our events and the standard name each platform receives. Written from memory on 20 Dec 2026: check each platform's current event list before going live.</p><div class="an-scroll"><table class="tbl"><thead><tr><th>Our event</th><th>When</th><th>Meta</th><th>TikTok</th><th>Google (GA4)</th><th>Pinterest</th><th>Snapchat</th></tr></thead><tbody>${maps}</tbody></table></div><p class="an-note">Google Ads and LinkedIn use conversion labels / IDs for booking and purchase, not these names. Meta and TikTok server events reuse the same event_id as the browser event so each is counted once.</p></section>
      <section class="an-card w12"><h2>Test panel</h2><p class="an-sub">Fire a test event and see exactly what each platform would get. Nothing leaves this browser unless a platform has an ID, consent, and live or test mode.</p><div class="an-pills" id="pxFire">${Object.keys(px.MAP).map(k => `<button type="button" data-fire="${k}">${k}</button>`).join('')}<button type="button" data-act3="clearlog">Clear log</button></div>
        <div class="an-scroll"><table class="tbl"><thead><tr><th>Time</th><th>Event</th><th>Platforms (hover for the reason)</th><th>Server</th></tr></thead><tbody id="pxLog">${rows || '<tr><td colspan="4" class="an-note">No events yet. Fire a test event above, or browse the public site with marketing consent on.</td></tr>'}</tbody></table></div>
        <p class="an-note"><span class="an-st st-sent">sent</span> called the platform · <span class="an-st st-dry">dry</span> would fire, held back (reason on hover) · <span class="an-st st-off">off</span> not set up · <span class="an-st st-skipped">skipped</span> no label for this event.</p></section>
    </div>`;
  }
  B.views.pixels = view; B.exports.pixels = [['log', 'Pixel test log']];
  const ox = B.exportRows2; B.exportRows2 = (tab, kind) => { if (tab !== 'pixels') return ox ? ox(tab, kind) : null; return [['time', 'event', 'event_id', 'value_eur', 'page', 'platform_results', 'server'], ...P().log().map(r => [new Date(r.ts).toISOString(), r.ev, r.id, r.value == null ? '' : r.value, r.page, r.res.map(x => x.p + ':' + x.status).join(' '), r.server || ''])]; };
  B.pixelRefresh = () => { if (S.tab === 'pixels') { const y = scrollY; B.soft(); scrollTo(0, y); } };
  document.addEventListener('click', e => {
    if (S.tab !== 'pixels' || !e.target.closest('#view')) return;
    const f = e.target.closest('[data-fire]'); if (f){ P().test(f.dataset.fire); return; }
    const a = e.target.closest('[data-act3]'); if (!a) return;
    if (a.dataset.act3 === 'reseed'){ T.seed(true); B.rerender(); B.toast('Sample history regenerated.'); }
    else if (a.dataset.act3 === 'clear'){ T.clearLive(); B.rerender(); B.toast('Real events cleared.'); }
    else if (a.dataset.act3 === 'clearlog'){ P().clearLog(); B.soft(); }
  });
  document.addEventListener('change', e => {
    if (S.tab !== 'pixels') return; const t = e.target;
    if (t.id === 'cAn'){ T.setConsent(t.checked); B.soft(); } else if (t.id === 'cMk'){ T.setConsent(t.checked, 'marketing'); P().sync(); B.soft(); }
    else if (t.dataset && t.dataset.pf){ const [p, k] = t.dataset.pf.split(':'), c = P().config(); c[p][k] = t.value.trim().replace(/[^\w\-./:]/g, '').slice(0, 60); P().saveConfig(c); B.toast('Saved ' + p + ' ' + k); B.soft(); }
    else if (t.dataset && t.dataset.pftest){ const c = P().config(); c[t.dataset.pftest].test = t.checked; P().saveConfig(c); B.soft(); }
  });
})();
