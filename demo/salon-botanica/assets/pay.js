/* Salon Botanica: BotanicaPay, a provider-agnostic payments layer. The salon connects the gateway(s) IT prefers.
   Public interface (used by payments.html, pay.html, vouchers.html, the finance till, the CRM Gloss Club and the booking deposit):
     BotanicaPay.providers()                         -> [{ id, label, status, caps, ... }]
     BotanicaPay.settings() / .saveSettings(patch)
     BotanicaPay.checkout({ purpose, amount, currency, clientId, bookingId?, description, provider?, clientName?, email? })
                                                     -> Promise<{ status: 'paid'|'pending'|'failed', paymentId, provider, method, reason? }>
     BotanicaPay.refund(paymentId, amount, reason?)  -> Promise<{ status: 'refunded'|'failed', refundId, amount }>
     BotanicaPay.subscribe(planId, clientId, opts?)   -> Promise<{ status, subscriptionId, paymentId, provider }>
     BotanicaPay.paymentLink({ amount, description, clientId?, bookingId?, expiresDays? }) -> Promise<link>
     BotanicaPay.depositStep(container, booking)     -> renders the deposit UI for a booking (book.html, pay.html)
   Purposes: deposit, voucher, service, membership, course, link.
   Modes:
     demo (default): an in-page checkout sheet that simulates paid / declined / 3-D Secure outcomes. NO network calls.
           Card fields accept only the documented test numbers and are never stored; the sheet is removed when it closes.
     live: the browser only talks to the salon's OWN server (supabase/functions/payments). Gateway keys and webhook
           secrets live in that server's secrets, never here. The server returns a hosted checkout URL (redirect), so card
           data never touches this site (PCI scope stays with the gateway).
   Storage (this browser, demo only): botanica.pay.settings, .payments, .refunds, .subs, .links, .bridge (events the finance
   desk picks up: online deposits, online voucher sales, gateway refunds). */
(function(){
  'use strict';
  if (window.BotanicaPay) return;
  const KP = 'botanica.pay.';
  const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(KP + k)); return v == null ? fb : v; } catch (e) { return fb; } };
  const write = (k, v) => { try { localStorage.setItem(KP + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => iso(new Date());
  const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return iso(x); };
  const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const code = (n, set) => Array.from({ length: n }, () => (set || 'ABCDEFGHJKMNPQRSTUVWXYZ23456789')[Math.floor(Math.random() * (set || 'ABCDEFGHJKMNPQRSTUVWXYZ23456789').length)]).join('');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = v => '€' + Number(v || 0).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const PURPOSES = { deposit: 'Booking deposit', voucher: 'Gift voucher', service: 'Service / till', membership: 'Gloss Club membership', course: 'Course fee', link: 'Payment link' };

  /* Gateways. Written from general knowledge on 20 Dec 2026, not live-checked: verify each step and name against the
     provider's own docs when connecting. Fees are never quoted here: check the provider's site. */
  const PROVIDERS = {
    stripe: {
      label: 'Stripe', methods: ['card', 'apple_pay', 'google_pay', 'sepa_debit'], caps: ['Online checkout', 'Card reader', 'Subscriptions', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'Stripe Checkout (hosted page) or the Payment Element (hosted fields on your page).',
      reader: 'Stripe Terminal readers. Needs a connection-token endpoint on your server and a till app with the Terminal SDK; this web demo only records the result.',
      subs: 'Stripe Billing: one Price per plan, Checkout in subscription mode, the customer portal for card changes.',
      webhook: 'Stripe-Signature header: HMAC-SHA256 of "timestamp.raw_body" with the endpoint secret (whsec_...). Reject old timestamps.',
      secrets: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'], docs: 'https://docs.stripe.com',
      steps: ['Create or sign in to the salon\'s Stripe account and finish business verification.', 'Developers > API keys: copy the secret key (start with the test key).', 'Developers > Webhooks: add the endpoint URL below; events checkout.session.completed, payment_intent.payment_failed, charge.refunded, invoice.paid, customer.subscription.deleted, payout.paid.', 'Copy the signing secret (whsec_...).', 'Put both in the server secrets (commands below). Never paste them into this page.', 'Turn on Apple Pay / Google Pay and SEPA Direct Debit under Payment methods if wanted.', 'Run one test payment with a test card, then switch to live keys.']
    },
    sumup: {
      label: 'SumUp', methods: ['card', 'apple_pay', 'google_pay'], caps: ['Online checkout', 'Card reader', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'SumUp Checkouts API with the hosted checkout page (or their card widget).',
      reader: 'SumUp card readers (Solo, Air). Take the payment on the reader or through their Cloud/Terminal API, then match it here.',
      subs: 'No built-in subscriptions in this setup: charge renewals with a saved-card checkout or use another provider for Gloss Club.',
      webhook: 'Status updates are not signed in this setup: the server re-reads the checkout from the SumUp API before marking it paid.',
      secrets: ['SUMUP_API_KEY', 'SUMUP_MERCHANT_CODE'], docs: 'https://developer.sumup.com',
      steps: ['Sign in to the salon\'s SumUp account (the one the card reader uses).', 'Developer settings: create an API key or OAuth app with the payments scope.', 'Note the merchant code from the profile.', 'Put the key and merchant code in the server secrets.', 'Set the return URL to your site\'s pay.html; the server confirms each checkout by reading it back from SumUp.', 'Run a small test, then refund it.']
    },
    square: {
      label: 'Square', methods: ['card', 'apple_pay', 'google_pay'], caps: ['Online checkout', 'Card reader', 'Subscriptions', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'Square Checkout API payment links (hosted) or the Web Payments SDK (hosted card fields).',
      reader: 'Square Reader / Terminal with the Square POS or Terminal API.',
      subs: 'Square Subscriptions API with a catalog plan per Gloss Club tier.',
      webhook: 'x-square-hmacsha256-signature header: Base64 HMAC-SHA256 of notification URL + raw body with the signature key.',
      secrets: ['SQUARE_ACCESS_TOKEN', 'SQUARE_LOCATION_ID', 'SQUARE_WEBHOOK_SIGNATURE_KEY'], docs: 'https://developer.squareup.com',
      steps: ['Create an application in the Square Developer dashboard (sandbox first).', 'Copy the access token and the location ID of the salon.', 'Webhooks: add a subscription with the endpoint URL below (payment.updated, refund.updated, subscription.updated, payout.paid).', 'Copy the signature key.', 'Put the three values in the server secrets.', 'Test in the sandbox, then move to production credentials.']
    },
    paypal: {
      label: 'PayPal', methods: ['paypal', 'card'], caps: ['Online checkout', 'Subscriptions', 'Payment links', 'Refunds'],
      online: 'PayPal Orders API with the approval redirect (PayPal and cards through PayPal).',
      reader: '',
      subs: 'PayPal Subscriptions API with a product and a plan per tier.',
      webhook: 'Verified by the server through PayPal\'s verify-webhook-signature call using the webhook ID and the transmission headers.',
      secrets: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID'], docs: 'https://developer.paypal.com',
      steps: ['Use a PayPal Business account for the salon.', 'Developer dashboard: create a REST app (sandbox first) and copy the client ID and secret.', 'Add a webhook with the endpoint URL below (CHECKOUT.ORDER.APPROVED, PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.REFUNDED, BILLING.SUBSCRIPTION.*) and copy its webhook ID.', 'Put the three values in the server secrets.', 'Test with sandbox buyer accounts, then switch to live.']
    },
    revolut: {
      label: 'Revolut Business', methods: ['card', 'apple_pay', 'google_pay', 'revolut_pay'], caps: ['Online checkout', 'Card reader', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'Revolut Merchant API orders with the hosted checkout URL (or their card widget).',
      reader: 'Revolut Reader / Terminal with the Revolut Business app.',
      subs: 'Recurring charges with a saved payment method in this setup; check Revolut\'s current subscription support.',
      webhook: 'Revolut-Signature header: v1= HMAC-SHA256 of "v1.{Revolut-Request-Timestamp}.{raw body}" with the signing secret.',
      secrets: ['REVOLUT_SECRET_KEY', 'REVOLUT_WEBHOOK_SECRET'], docs: 'https://developer.revolut.com',
      steps: ['In Revolut Business, apply for Merchant (online payments) if not already on.', 'Merchant API: create the secret API key (sandbox first).', 'Register a webhook with the endpoint URL below (ORDER_COMPLETED, ORDER_PAYMENT_FAILED, ORDER_AUTHORISED) and copy the signing secret.', 'Put the key and secret in the server secrets.', 'Test in the sandbox, then switch to production.']
    },
    mollie: {
      label: 'Mollie', methods: ['card', 'apple_pay', 'sepa_debit', 'paypal'], caps: ['Online checkout', 'Subscriptions', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'Mollie Payments API with the hosted checkout URL.',
      reader: '',
      subs: 'Mollie customers + mandates + subscriptions API (first payment sets the mandate).',
      webhook: 'Mollie posts only the payment id; the server fetches the payment from the API to read the real status (nothing to sign).',
      secrets: ['MOLLIE_API_KEY'], docs: 'https://docs.mollie.com',
      steps: ['Sign up the salon at Mollie and finish onboarding.', 'Developers > API keys: copy the test key (test_...).', 'No webhook registration needed: the server sends the webhook URL with each payment.', 'Put the key in the server secrets.', 'Test, then swap in the live key.']
    },
    adyen: {
      label: 'Adyen', methods: ['card', 'apple_pay', 'google_pay', 'sepa_debit', 'paypal'], caps: ['Online checkout', 'Card reader', 'Subscriptions', 'Payment links', 'Refunds', 'Payouts report'],
      online: 'Adyen Checkout API sessions or Pay by Link (hosted).',
      reader: 'Adyen terminals with the Terminal API.',
      subs: 'Tokenised card on file + scheduled recurring charges from the server.',
      webhook: 'HMAC signature in additionalData.hmacSignature: Base64 HMAC-SHA256 over the notification fields with the hex HMAC key.',
      secrets: ['ADYEN_API_KEY', 'ADYEN_MERCHANT_ACCOUNT', 'ADYEN_HMAC_KEY'], docs: 'https://docs.adyen.com',
      steps: ['Adyen usually needs a sales contract first; ask them about the salon\'s volume.', 'Customer Area: create an API credential with Checkout and Pay by Link roles; copy the API key.', 'Add a Standard webhook with the endpoint URL below and generate the HMAC key.', 'Put the API key, merchant account and HMAC key in the server secrets.', 'Test on the test environment, then go live.']
    },
    manual: {
      label: 'Pay in salon', methods: ['in_salon'], caps: ['No gateway', 'Cash or card at the desk'],
      online: 'No online payment. The payment is recorded as pending and settled at the till.',
      reader: 'Use any card terminal the salon already has.', subs: 'Not available.', webhook: 'None.', secrets: [], docs: '',
      steps: ['Nothing to connect. Use this for clients who prefer to pay on the day, or as the fallback when a gateway is down.']
    },
    custom: {
      label: 'Custom gateway', methods: ['card'], caps: ['Redirect checkout', 'Signed webhook'],
      online: 'Redirect to your gateway\'s hosted page using the URL template below.',
      reader: '', subs: 'Depends on the gateway.',
      webhook: 'X-Signature header: hex HMAC-SHA256 of the raw body with the webhook secret (set on the server).',
      secrets: ['CUSTOM_WEBHOOK_SECRET'], docs: '',
      steps: ['Ask the gateway for a hosted payment page that accepts amount, currency, a reference and a return URL.', 'Fill in the URL template with {amount}, {amount_cents}, {currency}, {reference}, {return_url} and {description}.', 'Ask the gateway to post a signed callback to the endpoint URL below, with the reference and status.', 'Put the shared webhook secret in the server secrets.', 'Test one payment end to end before taking real money.']
    }
  };
  const ORDER = ['stripe', 'sumup', 'square', 'paypal', 'revolut', 'mollie', 'adyen', 'manual', 'custom'];
  const METHOD_NAMES = { card: 'Card', apple_pay: 'Apple Pay', google_pay: 'Google Pay', sepa_debit: 'SEPA Direct Debit', paypal: 'PayPal', revolut_pay: 'Revolut Pay', in_salon: 'Pay in salon', reader: 'Card reader', redirect: 'Hosted checkout' };
  // Documented gateway test numbers (Stripe's published set; other gateways publish their own). Nothing else is accepted in demo.
  const TEST_CARDS = {
    '4242424242424242': { outcome: 'paid', brand: 'Visa', label: 'Paid' },
    '5555555555554444': { outcome: 'paid', brand: 'Mastercard', label: 'Paid' },
    '4000000000000002': { outcome: 'declined', brand: 'Visa', label: 'Declined' },
    '4000000000009995': { outcome: 'declined', brand: 'Visa', label: 'Declined (insufficient funds)' },
    '4000002760003184': { outcome: '3ds', brand: 'Visa', label: '3-D Secure check' }
  };
  const TEST_IBAN = 'IE29 AIBK 9311 5212 3456 78';

  /* ---------------- settings ---------------- */
  function defaults(){
    const p = {}; ORDER.forEach(id => p[id] = { on: false, status: 'off', env: 'test', account: '', reader: false, connected: '' });
    Object.assign(p.stripe, { on: true, status: 'test', account: 'Salon Botanica (test account)', connected: addDays(today(), -30), reader: false });
    Object.assign(p.sumup, { on: true, status: 'test', account: 'Front desk reader (test)', connected: addDays(today(), -30), reader: true });
    Object.assign(p.manual, { on: true, status: 'connected' });
    return {
      mode: 'demo', serverUrl: '', currency: 'EUR', providers: p,
      defaults: { deposit: 'stripe', voucher: 'stripe', service: 'sumup', membership: 'stripe', course: 'stripe', link: 'stripe' },
      deposit: { on: true, kind: 'pct', value: 20, scope: 'cats', cats: ['colour', 'balayage'], minPrice: 60, refundHours: 48, inSalonOk: false },
      noShow: { on: true, kind: 'pct', value: 50, lateHours: 24, text: 'If you cancel with less than {hours} hours notice or do not come, we may keep your deposit or charge a fee of {fee}. Moving your appointment in good time is always free.' },
      custom: { label: 'Custom gateway', redirect: 'https://pay.example.com/checkout?amount={amount}&currency={currency}&ref={reference}&return={return_url}', secretOnServer: false },
      sampleNote: true
    };
  }
  function settings(){
    const d = defaults(), s = read('settings', {});
    const out = Object.assign({}, d, s);
    out.providers = {}; ORDER.forEach(id => out.providers[id] = Object.assign({}, d.providers[id], (s.providers || {})[id] || {}));
    ['defaults', 'deposit', 'noShow', 'custom'].forEach(k => out[k] = Object.assign({}, d[k], s[k] || {}));
    return out;
  }
  function saveSettings(patch){
    const cur = settings(), next = Object.assign({}, cur, patch || {});
    if (patch && patch.providers){ next.providers = Object.assign({}, cur.providers); Object.keys(patch.providers).forEach(id => next.providers[id] = Object.assign({}, cur.providers[id], patch.providers[id])); }
    ['defaults', 'deposit', 'noShow', 'custom'].forEach(k => { if (patch && patch[k]) next[k] = Object.assign({}, cur[k], patch[k]); });
    write('settings', next);
    // keep the diary's deposit note in step (book.js reads SBAPI settings.deposit)
    if (patch && patch.deposit && window.SBAPI){ const dp = next.deposit; window.SBAPI.settings().then(cs => window.SBAPI.saveSettings({ deposit: Object.assign({}, cs.deposit || {}, { on: !!dp.on, percent: dp.kind === 'pct' ? +dp.value : ((cs.deposit || {}).percent || 20) }) })).catch(() => {}); }
    return next;
  }
  function providers(){
    const s = settings();
    return ORDER.map(id => Object.assign({ id }, PROVIDERS[id], { label: id === 'custom' ? (s.custom.label || PROVIDERS.custom.label) : PROVIDERS[id].label }, s.providers[id], { usable: s.providers[id].on && s.providers[id].status !== 'off' }));
  }
  const label = id => id === 'custom' ? (settings().custom.label || 'Custom gateway') : (PROVIDERS[id] || { label: id }).label;
  function pickProvider(purpose, wanted){
    const s = settings(), ok = id => id && s.providers[id] && s.providers[id].on && s.providers[id].status !== 'off';
    if (ok(wanted)) return wanted;
    if (ok(s.defaults[purpose])) return s.defaults[purpose];
    return ORDER.find(id => id !== 'manual' && ok(id)) || 'manual';
  }

  /* ---------------- ledgers ---------------- */
  const L = { payments: () => read('payments', []), refunds: () => read('refunds', []), subs: () => read('subs', []), links: () => read('links', []) };
  const put = (k, rows) => write(k, rows);
  function upsert(k, row){ const rows = read(k, []); const i = rows.findIndex(r => r.id === row.id); if (i >= 0) rows[i] = row; else rows.push(row); put(k, rows); return row; }
  function bridge(ev){ const q = read('bridge', []); q.push(Object.assign({ id: uid('ev'), at: new Date().toISOString() }, ev)); write('bridge', q); }
  function takeBridge(){ const q = read('bridge', []); write('bridge', []); return q; }
  function newPayment(o){
    return Object.assign({ id: uid('pay'), ref: 'BP-' + window.BotanicaCode.make(), provider: 'stripe', method: 'card', methodDetail: '', purpose: 'service', amount: 0, currency: 'EUR', status: 'pending', refunded: 0, clientId: '', clientName: '', email: '', bookingId: '', invoiceId: '', invoiceNo: '', linkId: '', subscriptionId: '', voucherCode: '', description: '', created: new Date().toISOString(), mode: settings().mode, test: true, outcome: '' }, o);
  }
  function payments(f){
    f = f || {}; ensureSeed();
    return L.payments().filter(p => (!f.status || p.status === f.status) && (!f.provider || p.provider === f.provider) && (!f.purpose || p.purpose === f.purpose) && (!f.bookingId || p.bookingId === f.bookingId) && (!f.clientId || p.clientId === f.clientId))
      .sort((a, b) => a.created < b.created ? 1 : -1);
  }
  const getPayment = id => L.payments().find(p => p.id === id || p.ref === id) || null;
  function attach(paymentId, patch){ const p = getPayment(paymentId); if (!p) return null; Object.assign(p, patch || {}); upsert('payments', p); return p; }

  /* ---------------- sample history (demo only, flagged sample) ---------------- */
  function ensureSeed(){
    if (read('seeded', 0)) return;
    write('seeded', 1);
    const t = today(), rows = [], names = ['Sample client A', 'Sample client B', 'Sample client C', 'Sample client D', 'Sample client E'];
    const mk = (k, o) => rows.push(newPayment(Object.assign({ created: addDays(t, -k) + 'T1' + (k % 8) + ':2' + (k % 6) + ':00.000Z', status: 'paid', sample: true, clientName: names[k % names.length], methodDetail: 'Visa test ··4242' }, o)));
    mk(19, { provider: 'stripe', purpose: 'deposit', amount: 26, description: 'Deposit: colour booking (sample)' });
    mk(16, { provider: 'stripe', purpose: 'voucher', amount: 75, description: 'Gift voucher €75 (sample)', voucherCode: 'BOT-SAMPLE-75' });
    mk(13, { provider: 'sumup', purpose: 'service', amount: 95, method: 'reader', methodDetail: 'Reader, contactless (test)', description: 'Till payment (sample)' });
    mk(11, { provider: 'stripe', purpose: 'membership', amount: 29, description: 'Gloss Club, first month (sample)' });
    mk(9, { provider: 'stripe', purpose: 'link', amount: 60, description: 'Payment link: balance for a debs trial (sample)' });
    mk(7, { provider: 'sumup', purpose: 'service', amount: 140, method: 'reader', methodDetail: 'Reader, chip and PIN (test)', description: 'Till payment (sample)', refunded: 40, status: 'part_refunded' });
    mk(5, { provider: 'stripe', purpose: 'deposit', amount: 32, description: 'Deposit: balayage booking (sample)', method: 'apple_pay', methodDetail: 'Apple Pay (test)' });
    mk(4, { provider: 'stripe', purpose: 'deposit', amount: 18, description: 'Deposit: colour booking (sample)', status: 'failed', outcome: 'declined', methodDetail: 'Visa test ··0002' });
    mk(3, { provider: 'stripe', purpose: 'voucher', amount: 50, description: 'Gift voucher €50 (sample)', voucherCode: 'BOT-SAMPLE-50', method: 'google_pay', methodDetail: 'Google Pay (test)' });
    mk(1, { provider: 'sumup', purpose: 'service', amount: 85, method: 'reader', methodDetail: 'Reader, contactless (test)', description: 'Till payment (sample)' });
    put('payments', rows.concat(L.payments()));
    const pr = rows.find(r => r.status === 'part_refunded');
    put('refunds', L.refunds().concat([{ id: uid('rf'), paymentId: pr.id, amount: 40, reason: 'Toner redone free (sample)', created: addDays(t, -6) + 'T10:00:00.000Z', status: 'refunded', provider: pr.provider, sample: true }]));
    const mem = rows.find(r => r.purpose === 'membership');
    const sub = { id: uid('sub'), planId: 'gloss', planName: 'Gloss Club', amount: 29, clientId: '', clientName: mem.clientName, provider: 'stripe', status: 'active', started: addDays(t, -11), nextCharge: addDays(t, 19), payments: [mem.id], sample: true };
    mem.subscriptionId = sub.id; put('payments', rows.concat(L.payments().filter(p => !rows.some(r => r.id === p.id))));
    put('subs', L.subs().concat([sub]));
    put('links', L.links().concat([{ id: uid('lnk'), code: 'SAMPLE' + code(4), amount: 45, currency: 'EUR', description: 'Balance for a gloss and blowdry (sample)', purpose: 'link', clientId: '', clientName: 'Sample client C', bookingId: '', status: 'open', created: addDays(t, -1), expires: addDays(t, 6), paymentId: '', sample: true }]));
  }

  /* ---------------- live adapter: the salon's own server ---------------- */
  async function server(path, body){
    const s = settings();
    if (!s.serverUrl) throw new Error('Live mode needs your payments server URL (the Supabase Edge Function in supabase/functions/payments).');
    const headers = { 'Content-Type': 'application/json' };
    const cfg = window.SB_CONFIG || {};
    if (cfg.anonKey) headers.apikey = cfg.anonKey;
    try { const sb = window.SBAPI && window.SBAPI.client; if (sb && sb.auth){ const { data } = await sb.auth.getSession(); if (data && data.session) headers.Authorization = 'Bearer ' + data.session.access_token; } } catch (e) {}
    const res = await fetch(s.serverUrl.replace(/\/$/, '') + '/' + path, { method: 'POST', headers, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || ('Payments server error ' + res.status));
    return j;
  }

  /* ---------------- checkout ---------------- */
  async function checkout(o){
    o = Object.assign({ purpose: 'service', currency: 'EUR', description: '' }, o || {});
    const amount = r2(o.amount);
    if (!(amount > 0)) return { status: 'failed', reason: 'The amount must be more than zero.', paymentId: '', provider: '', method: '' };
    if (!PURPOSES[o.purpose]) o.purpose = 'service';
    const s = settings(), provider = pickProvider(o.purpose, o.provider);
    const base = { provider, purpose: o.purpose, amount, currency: o.currency || 'EUR', clientId: o.clientId || '', clientName: o.clientName || '', email: o.email || '', bookingId: o.bookingId || '', linkId: o.linkId || '', linkCode: o.linkCode || '', subscriptionId: o.subscriptionId || '', invoiceId: o.invoiceId || '', description: o.description || PURPOSES[o.purpose] };
    if (provider === 'manual'){
      const p = upsert('payments', newPayment(Object.assign(base, { method: 'in_salon', methodDetail: 'To pay in salon', status: 'pending' })));
      return { status: 'pending', paymentId: p.id, provider, method: 'in_salon', ref: p.ref };
    }
    if (s.mode === 'live'){
      const j = await server('create-checkout', Object.assign({}, base, { returnUrl: o.returnUrl || location.href.split('#')[0] }));
      if (j.redirectUrl && !o.noRedirect) location.assign(j.redirectUrl);
      return { status: j.status || 'pending', paymentId: j.paymentId, provider, method: 'redirect', redirectUrl: j.redirectUrl };
    }
    const res = await sheet(Object.assign({}, base, { recurring: o.recurring || '', title: o.title || '' }));
    const p = upsert('payments', newPayment(Object.assign(base, { method: res.method || 'card', methodDetail: res.detail || '', status: res.status === 'paid' ? 'paid' : 'failed', outcome: res.outcome || '' })));
    if (p.status === 'paid' && p.purpose === 'deposit' && p.bookingId) bridge({ type: 'deposit', paymentId: p.id, ref: p.ref, bookingId: p.bookingId, clientId: p.clientId, amount: p.amount, provider, d: today() });
    return { status: p.status, paymentId: p.id, provider, method: p.method, ref: p.ref, reason: res.reason || '' };
  }
  function markPaid(paymentId, method){
    const p = getPayment(paymentId); if (!p || p.status !== 'pending') return null;
    p.status = 'paid'; p.methodDetail = method || 'Paid in salon'; upsert('payments', p); return p;
  }

  /* ---------------- refunds ---------------- */
  async function refund(paymentId, amount, reason, opts){
    opts = opts || {};
    const p = getPayment(paymentId);
    if (!p) return { status: 'failed', reason: 'Payment not found.' };
    if (!['paid', 'part_refunded'].includes(p.status)) return { status: 'failed', reason: 'Only paid payments can be refunded.' };
    const left = r2(p.amount - (p.refunded || 0)), a = r2(amount == null ? left : amount);
    if (!(a > 0) || a > left + 0.005) return { status: 'failed', reason: 'You can refund up to ' + eur(left) + '.' };
    if (settings().mode === 'live') await server('refund', { paymentId: p.id, amount: a, reason: reason || '' });
    const rf = { id: uid('rf'), paymentId: p.id, amount: a, reason: reason || '', created: new Date().toISOString(), status: 'refunded', provider: p.provider };
    put('refunds', L.refunds().concat([rf]));
    p.refunded = r2((p.refunded || 0) + a); p.status = p.refunded >= p.amount - 0.005 ? 'refunded' : 'part_refunded'; upsert('payments', p);
    if (!opts.noBridge) bridge({ type: 'refund', paymentId: p.id, ref: p.ref, purpose: p.purpose, invoiceId: p.invoiceId, bookingId: p.bookingId, voucherCode: p.voucherCode, amount: a, reason: reason || '', provider: p.provider, d: today() });
    return { status: 'refunded', refundId: rf.id, amount: a, provider: p.provider };
  }

  /* ---------------- subscriptions (Gloss Club) ---------------- */
  function crmPlan(planId){
    try { const c = JSON.parse(localStorage.getItem('botanica.crm.v1')); const p = c && (c.plans || []).find(x => x.id === planId); if (p) return { name: p.name, price: +p.price }; } catch (e) {}
    return null;
  }
  async function subscribe(planId, clientId, opts){
    opts = opts || {};
    const plan = crmPlan(planId) || {}, amount = r2(opts.amount != null ? opts.amount : plan.price), name = opts.planName || plan.name || planId;
    if (!(amount > 0)) return { status: 'failed', reason: 'The plan has no price yet. Set it in the CRM Gloss Club view.' };
    const provider = pickProvider('membership', opts.provider);
    if (provider === 'manual') return { status: 'failed', reason: 'Pay in salon cannot take a monthly payment. Connect a gateway with subscriptions.' };
    if (settings().mode === 'live'){
      const j = await server('subscribe', { planId, clientId, amount, planName: name, provider, returnUrl: location.href.split('#')[0] });
      if (j.redirectUrl && !opts.noRedirect) location.assign(j.redirectUrl);
      return { status: 'pending', subscriptionId: j.subscriptionId, provider, redirectUrl: j.redirectUrl };
    }
    const sid = uid('sub');
    const r = await checkout({ purpose: 'membership', amount, clientId, clientName: opts.clientName || '', provider, subscriptionId: sid, description: name + ', first month', recurring: 'then ' + eur(amount) + ' every month until cancelled' });
    if (r.status !== 'paid') return Object.assign({ subscriptionId: '' }, r);
    const t = today(), d = new Date(); d.setMonth(d.getMonth() + 1);
    upsert('subs', { id: sid, planId, planName: name, amount, clientId: clientId || '', clientName: opts.clientName || '', provider, status: 'active', started: t, nextCharge: iso(d), payments: [r.paymentId] });
    return { status: 'paid', subscriptionId: sid, paymentId: r.paymentId, provider };
  }
  function cancelSubscription(id){ const s = L.subs().find(x => x.id === id); if (!s) return null; s.status = 'cancelled'; s.cancelled = today(); upsert('subs', s); return s; }
  function chargeSubscription(id){ // demo: simulate the monthly renewal webhook
    const s = L.subs().find(x => x.id === id); if (!s || s.status !== 'active') return null;
    const p = upsert('payments', newPayment({ provider: s.provider, purpose: 'membership', amount: s.amount, clientId: s.clientId, clientName: s.clientName, subscriptionId: s.id, status: 'paid', methodDetail: 'Saved card (test)', description: s.planName + ', renewal' }));
    s.payments.push(p.id); const [y, m, d] = s.nextCharge.split('-').map(Number); s.nextCharge = iso(new Date(y, m, d)); upsert('subs', s); return p;
  }

  /* ---------------- payment links ---------------- */
  function linkUrl(c){ const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''); return base + 'pay.html?link=' + encodeURIComponent(c); }
  async function paymentLink(o){
    o = o || {}; const amount = r2(o.amount);
    if (!(amount > 0)) throw new Error('Enter an amount.');
    if (settings().mode === 'live') return server('payment-link', Object.assign({}, o, { amount }));
    const l = { id: uid('lnk'), code: window.BotanicaCode.make(), amount, currency: 'EUR', description: o.description || 'Payment to Salon Botanica', purpose: o.purpose || 'link', clientId: o.clientId || '', clientName: o.clientName || '', bookingId: o.bookingId || '', invoiceDraft: !!o.invoiceDraft, status: 'open', created: today(), expires: addDays(today(), o.expiresDays || 7), paymentId: '' };
    l.url = linkUrl(l.code);
    upsert('links', l); return l;
  }
  function getLink(c){ const l = L.links().find(x => x.code === c || x.id === c) || null; if (l && l.status === 'open' && l.expires < today()){ l.status = 'expired'; upsert('links', l); } if (l && !l.url) l.url = linkUrl(l.code); return l; }
  async function payLink(c){
    const l = getLink(c); if (!l) return { status: 'failed', reason: 'This payment link was not found.' };
    if (l.status !== 'open') return { status: 'failed', reason: 'This link is ' + l.status + '.' };
    const r = await checkout({ purpose: 'link', amount: l.amount, description: l.description, clientId: l.clientId, clientName: l.clientName, bookingId: l.bookingId, linkId: l.id, linkCode: l.code });
    if (r.status === 'paid'){ const x = getLink(c); x.status = 'paid'; x.paymentId = r.paymentId; x.paid = today(); upsert('links', x); }
    return r;
  }
  function cancelLink(c){ const l = getLink(c); if (l && l.status === 'open'){ l.status = 'cancelled'; upsert('links', l); } return l; }

  /* ---------------- payouts (derived in demo; the live server stores the provider's payout reports) ---------------- */
  function payouts(){
    const by = {};
    payments().filter(p => ['paid', 'part_refunded', 'refunded'].includes(p.status) && p.provider !== 'manual' && p.method !== 'in_salon').forEach(p => {
      const d = addDays(p.created.slice(0, 10), 2), k = p.provider + '|' + d;
      const o = by[k] = by[k] || { id: 'po_' + p.provider + '_' + d.replace(/-/g, ''), provider: p.provider, date: d, gross: 0, refunds: 0, count: 0, sample: false };
      o.gross = r2(o.gross + p.amount); o.refunds = r2(o.refunds + (p.refunded || 0)); o.count++; if (p.sample) o.sample = true;
    });
    return Object.values(by).map(o => Object.assign(o, { status: o.date <= today() ? 'paid' : 'in transit', net: null })).sort((a, b) => a.date < b.date ? 1 : -1);
  }

  /* ---------------- deposits ---------------- */
  function depositFor(svc, price){
    const s = settings().deposit; price = price != null ? +price : svc && svc.price;
    if (!s.on || !svc || !(price > 0)) return 0;
    if (s.scope === 'cats' && !(s.cats || []).includes(svc.cat)) return 0;
    if (+s.minPrice && price < +s.minPrice) return 0;
    const a = s.kind === 'fixed' ? +s.value : price * (+s.value) / 100;
    return Math.max(1, Math.min(price, Math.round(a)));
  }
  function noShowText(svcPrice){
    const n = settings().noShow; if (!n.on) return '';
    const fee = n.kind === 'fixed' ? eur(n.value) : (svcPrice ? eur(Math.round(svcPrice * n.value / 100)) + ' (' + n.value + '% of the service)' : n.value + '% of the service');
    return String(n.text || '').replace(/\{hours\}/g, n.lateHours).replace(/\{fee\}/g, fee);
  }
  async function depositStep(container, booking){
    if (!container || !booking) return { required: false };
    const api = window.SBAPI;
    const svc = api ? await api.get('services', booking.serviceId) : null;
    const amt = depositFor(svc, booking.price);
    const s = settings();
    const paid = payments({ bookingId: booking.id, purpose: 'deposit' }).find(p => ['paid', 'part_refunded'].includes(p.status));
    if (!amt && !paid){ container.innerHTML = ''; return { required: false }; }
    const when = booking.date ? new Date(booking.date + 'T12:00').toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + (booking.start || '') : '';
    const draw = (msg, bad) => {
      const p = payments({ bookingId: booking.id, purpose: 'deposit' }).find(x => ['paid', 'part_refunded', 'refunded'].includes(x.status));
      const pend = payments({ bookingId: booking.id, purpose: 'deposit', status: 'pending' })[0];
      container.innerHTML = `<section class="bpay-dep" aria-labelledby="bpDepT">
        <div class="bpay-dep-h"><span class="bpay-eyebrow">${p ? 'Deposit received' : 'Secure your chair'}</span><h3 id="bpDepT">${p ? 'Deposit <em>paid.</em>' : 'Deposit <em>' + eur(amt) + '</em>'}</h3></div>
        ${p ? `<p>Thank you. ${eur(p.amount)} paid by ${esc(METHOD_NAMES[p.method] || p.method)} via ${esc(label(p.provider))}${p.status !== 'paid' ? ' (' + esc(p.status.replace('_', ' ')) + ')' : ''}. Ref <b class="bpay-mono">${esc(p.ref)}</b>. It comes off your bill on the day.</p>`
          : pend ? `<p>You chose to pay the deposit in the salon. Ref <b class="bpay-mono">${esc(pend.ref)}</b>.</p>`
          : `<p>${svc ? esc(svc.name) + (when ? ' · ' + esc(when) : '') + '. ' : ''}A deposit of <b>${eur(amt)}</b> holds this appointment. It comes off your bill on the day.</p>
             <ul class="bpay-terms"><li>Refundable if you cancel at least <b>${+s.deposit.refundHours} hours</b> before.</li>${s.noShow.on ? `<li>${esc(noShowText(booking.price || (svc && svc.price)))}</li>` : ''}<li>Sample policy: the salon sets its own terms.</li></ul>
             <div class="bpay-row"><button type="button" class="bpay-btn" data-bp-dep>Pay ${eur(amt)} deposit</button>${s.deposit.inSalonOk ? '<button type="button" class="bpay-btn ghost" data-bp-salon>Pay in salon instead</button>' : ''}</div>`}
        ${msg ? `<p class="bpay-msg ${bad ? 'bad' : ''}" role="${bad ? 'alert' : 'status'}">${esc(msg)}</p>` : ''}
        <p class="bpay-fine">${s.mode === 'live' ? 'Card details are entered on ' + esc(label(pickProvider('deposit'))) + '\'s secure page, never on this site.' : 'Demo: no money moves. A test checkout opens.'}</p></section>`;
      const b = container.querySelector('[data-bp-dep]');
      if (b) b.onclick = async () => {
        b.disabled = true; b.textContent = 'Opening checkout…';
        const r = await checkout({ purpose: 'deposit', amount: amt, bookingId: booking.id, clientId: booking.clientId || '', clientName: booking.name || booking.first || '', email: booking.email || '', description: 'Deposit: ' + (svc ? svc.name : 'booking') + (when ? ', ' + when : '') });
        if (r.status === 'paid'){ if (api) api.update('bookings', booking.id, { deposit: amt, depositPaid: true, depositRef: r.ref || r.paymentId }).catch(() => {}); draw(); }
        else draw(r.reason === 'cancelled' ? 'Checkout closed. Your booking is saved; you can pay the deposit now or from the link in your confirmation.' : 'The payment did not go through' + (r.reason ? ': ' + r.reason : '') + '. Try again or use another card.', true);
      };
      const m = container.querySelector('[data-bp-salon]');
      if (m) m.onclick = async () => { await checkout({ purpose: 'deposit', provider: 'manual', amount: amt, bookingId: booking.id, clientId: booking.clientId || '', clientName: booking.name || '', description: 'Deposit to pay in salon' }); draw(); };
    };
    draw();
    return { required: !!amt, amount: amt };
  }

  /* ---------------- demo checkout sheet ---------------- */
  function sheet(o){
    return new Promise(resolve => {
      const prov = PROVIDERS[o.provider] || PROVIDERS.stripe, methods = prov.methods;
      const wrap = document.createElement('div');
      wrap.className = 'bpay-sheet'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-labelledby', 'bpsT');
      const prevFocus = document.activeElement;
      let tab = methods.includes('card') ? 'card' : methods[0], lastFail = '';
      const has = m => methods.includes(m);
      const tabs = [['card', 'Card'], ['sepa_debit', 'SEPA debit'], ['paypal', 'PayPal']].filter(t => has(t[0]));
      wrap.innerHTML = `<div class="bpay-scrim" data-x></div><div class="bpay-panel">
        <div class="bpay-head"><div><span class="bpay-eyebrow">Secure checkout · ${esc(label(o.provider))} · <b>test mode</b></span><h2 id="bpsT">${eur(o.amount)}</h2><p class="bpay-desc">${esc(o.description)}${o.recurring ? '<br><small>' + esc(o.recurring) + '</small>' : ''}</p></div><button type="button" class="bpay-x" data-x aria-label="Close checkout">&times;</button></div>
        <div class="bpay-body"></div>
        <p class="bpay-fine">Demo checkout: no money moves and nothing you type is saved or sent. When live, this step happens on ${esc(label(o.provider))}'s own secure page.</p></div>`;
      document.body.appendChild(wrap); document.documentElement.classList.add('bpay-lock');
      const body = wrap.querySelector('.bpay-body');
      const done = r => { document.removeEventListener('keydown', onKey, true); wrap.remove(); document.documentElement.classList.remove('bpay-lock'); try { prevFocus && prevFocus.focus && prevFocus.focus(); } catch (e) {} resolve(r); };
      const close = () => done({ status: 'failed', reason: lastFail || 'cancelled', outcome: lastFail ? 'declined' : 'cancelled' });
      const onKey = e => {
        if (e.key === 'Escape'){ e.preventDefault(); close(); return; }
        if (e.key === 'Tab'){ const f = [...wrap.querySelectorAll('button,input,select,a[href]')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } }
      };
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('click', e => { if (e.target.closest('[data-x]')) close(); });
      const busy = (txt, ms) => new Promise(r => { body.innerHTML = `<div class="bpay-busy" role="status"><span class="bpay-spin" aria-hidden="true"></span>${esc(txt)}</div>`; setTimeout(r, ms); });
      const ok = async (method, detail) => { await busy('Confirming with ' + label(o.provider) + '…', 650); body.innerHTML = `<div class="bpay-done" role="status"><span class="bpay-tick" aria-hidden="true">✓</span><b>Payment approved</b><span>${esc(detail)}</span></div>`; setTimeout(() => done({ status: 'paid', method, detail, outcome: 'paid' }), 700); };
      const challenge = (method, detail) => {
        body.innerHTML = `<div class="bpay-3ds"><span class="bpay-eyebrow">Your bank · 3-D Secure (simulated)</span><h3>Confirm this payment</h3><p>${esc(label(o.provider))} asks your bank to confirm ${eur(o.amount)} to Salon Botanica. In real life this is your banking app or a code by text (Strong Customer Authentication).</p>
          <div class="bpay-row"><button type="button" class="bpay-btn" data-3ds="ok">Approve in banking app</button><button type="button" class="bpay-btn ghost" data-3ds="fail">Fail authentication</button></div></div>`;
        body.querySelector('[data-3ds="ok"]').focus();
        body.onclick = e => { const b = e.target.closest('[data-3ds]'); if (!b) return; body.onclick = null; if (b.dataset['3ds'] === 'ok') ok(method, detail + ', 3-D Secure passed'); else { lastFail = '3-D Secure failed'; draw('Authentication failed. The bank did not confirm this payment.'); } };
      };
      const draw = err => {
        body.onclick = null;
        body.innerHTML = `
          <div class="bpay-wallets">${has('apple_pay') ? '<button type="button" class="bpay-wallet apple" data-wallet="apple_pay" aria-label="Pay with Apple Pay (test)"><span aria-hidden="true"></span>Pay</button>' : ''}${has('google_pay') ? '<button type="button" class="bpay-wallet google" data-wallet="google_pay" aria-label="Pay with Google Pay (test)">G Pay</button>' : ''}${has('revolut_pay') ? '<button type="button" class="bpay-wallet rev" data-wallet="revolut_pay" aria-label="Pay with Revolut Pay (test)">Revolut Pay</button>' : ''}</div>
          ${(has('apple_pay') || has('google_pay') || has('revolut_pay')) ? '<div class="bpay-or"><span>or</span></div>' : ''}
          ${tabs.length > 1 ? `<div class="bpay-tabs" role="tablist">${tabs.map(t => `<button type="button" role="tab" aria-selected="${tab === t[0]}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div>` : ''}
          ${err ? `<p class="bpay-msg bad" role="alert">${esc(err)}</p>` : ''}
          <div class="bpay-pane"></div>`;
        const pane = body.querySelector('.bpay-pane');
        if (tab === 'card'){
          pane.innerHTML = `<form class="bpay-card" novalidate autocomplete="off">
            <details class="bpay-test"><summary>Test cards (demo only)</summary><ul>${Object.keys(TEST_CARDS).map(n => `<li><button type="button" class="bpay-link" data-fill="${n}">${n.replace(/(\d{4})(?=\d)/g, '$1 ')}</button> ${esc(TEST_CARDS[n].label)}</li>`).join('')}</ul><p>Any future expiry, any 3-digit CVC. Real card numbers are refused.</p></details>
            <label class="bpay-f"><span>Card number</span><input data-k="num" inputmode="numeric" placeholder="4242 4242 4242 4242" maxlength="23" aria-describedby="bpErr"></label>
            <div class="bpay-2"><label class="bpay-f"><span>Expiry</span><input data-k="exp" inputmode="numeric" placeholder="MM / YY" maxlength="7"></label><label class="bpay-f"><span>CVC</span><input data-k="cvc" inputmode="numeric" placeholder="123" maxlength="4"></label></div>
            <label class="bpay-f"><span>Name on card</span><input data-k="name" placeholder="As shown on the card"></label>
            <p class="bpay-msg bad" id="bpErr" role="alert" hidden></p>
            <button type="submit" class="bpay-btn wide">Pay ${eur(o.amount)}</button></form>`;
          const f = pane.querySelector('form'), q = k => f.querySelector(`[data-k="${k}"]`);
          q('num').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, '').slice(0, 19); e.target.value = v.replace(/(\d{4})(?=\d)/g, '$1 '); });
          q('exp').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); e.target.value = v.length > 2 ? v.slice(0, 2) + ' / ' + v.slice(2) : v; });
          f.addEventListener('click', e => { const b = e.target.closest('[data-fill]'); if (!b) return; q('num').value = b.dataset.fill.replace(/(\d{4})(?=\d)/g, '$1 '); const y = (new Date().getFullYear() + 3) % 100; q('exp').value = '12 / ' + pad(y); q('cvc').value = '123'; q('name').focus(); });
          f.addEventListener('submit', async e => {
            e.preventDefault();
            const num = q('num').value.replace(/\D/g, ''), exp = q('exp').value.replace(/\D/g, ''), cvc = q('cvc').value.replace(/\D/g, ''), er = f.querySelector('#bpErr');
            const fail = m => { er.hidden = false; er.textContent = m; };
            const card = TEST_CARDS[num];
            if (!card) return fail(num.length < 12 ? 'Enter a test card number.' : 'Demo checkout accepts only the test numbers listed above. Never type a real card here.');
            const mm = +exp.slice(0, 2), yy = +exp.slice(2, 4), now = new Date();
            if (exp.length !== 4 || mm < 1 || mm > 12 || (2000 + yy) * 12 + mm < now.getFullYear() * 12 + now.getMonth() + 1) return fail('Enter a future expiry date (MM / YY).');
            if (cvc.length < 3) return fail('Enter the 3-digit CVC.');
            const detail = card.brand + ' test ··' + num.slice(-4);
            // wipe the fields before anything else happens: nothing typed here is kept
            [...f.querySelectorAll('input')].forEach(i => i.value = '');
            if (card.outcome === 'declined'){ await busy('Contacting the card issuer…', 600); lastFail = 'card declined'; draw('Your card was declined (test card). Try another card or method.'); return; }
            if (card.outcome === '3ds'){ await busy('Contacting the card issuer…', 500); challenge('card', detail); return; }
            ok('card', detail);
          });
          q('num').focus();
        } else if (tab === 'sepa_debit'){
          pane.innerHTML = `<div class="bpay-sepa"><p>Pay by direct debit from a euro bank account. Demo uses the gateway's published test IBAN; there is no account field to type into.</p>
            <label class="bpay-f"><span>IBAN (test)</span><input value="${TEST_IBAN}" readonly aria-readonly="true"></label>
            <p class="bpay-fine">By confirming, you authorise Salon Botanica and ${esc(label(o.provider))} to debit this account (SEPA mandate). Live debits confirm after a few working days.</p>
            <button type="button" class="bpay-btn wide" data-sepa>Confirm mandate and pay ${eur(o.amount)}</button></div>`;
          pane.querySelector('[data-sepa]').onclick = () => ok('sepa_debit', 'SEPA Direct Debit test IBAN ··5678');
        } else if (tab === 'paypal'){
          pane.innerHTML = `<div class="bpay-sepa"><p>You will approve the payment in a PayPal window (simulated).</p><button type="button" class="bpay-wallet paypal wide" data-pp>Pay with PayPal</button></div>`;
          pane.querySelector('[data-pp]').onclick = async () => { await busy('Waiting for PayPal approval…', 700); ok('paypal', 'PayPal sandbox buyer'); };
        }
        body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });
        body.querySelectorAll('[data-wallet]').forEach(b => b.onclick = async () => { const m = b.dataset.wallet; await busy(METHOD_NAMES[m] + ': confirm on your device (simulated)…', 700); ok(m, METHOD_NAMES[m] + ' (test)'); });
      };
      draw();
    });
  }

  /* ---------------- QR code (SVG, byte mode, level M, versions 1-10) ---------------- */
  const QR = (function(){
    // [total codewords, ec per block, [blocks, data per block], ...]  level M
    const T = [null, [26, 10, [1, 16]], [44, 16, [1, 28]], [70, 26, [1, 44]], [100, 18, [2, 32]], [134, 24, [2, 43]], [172, 16, [4, 27]], [196, 18, [4, 31]], [242, 22, [2, 38], [2, 39]], [292, 22, [3, 36], [2, 37]], [346, 26, [4, 43], [1, 44]]];
    const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--){ z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; };
    function divisor(deg){ const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1; for (let i = 0; i < deg; i++){ for (let j = 0; j < r.length; j++){ r[j] = mul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = mul(root, 2); } return r; }
    function remainder(data, div){ const r = div.map(() => 0); data.forEach(b => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => r[i] ^= mul(c, f)); }); return r; }
    return function(text){
      const bytes = Array.from(new TextEncoder().encode(text));
      let ver = 1; for (; ver <= 10; ver++){ const t = T[ver], cap = (t.slice(2).reduce((a, g) => a + g[0] * g[1], 0)) * 8; if (4 + (ver < 10 ? 8 : 16) + bytes.length * 8 <= cap) break; }
      if (ver > 10) return null;
      const t = T[ver], groups = t.slice(2), dataCap = groups.reduce((a, g) => a + g[0] * g[1], 0);
      const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
      put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
      put(0, Math.min(4, dataCap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
      const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
      for (let p = 0xEC; data.length < dataCap; p ^= 0xEC ^ 0x11) data.push(p);
      const blocks = []; let k = 0; groups.forEach(g => { for (let i = 0; i < g[0]; i++){ blocks.push(data.slice(k, k + g[1])); k += g[1]; } });
      const div = divisor(t[1]), ecc = blocks.map(b => remainder(b, div));
      const out = []; const maxD = Math.max(...blocks.map(b => b.length));
      for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
      for (let i = 0; i < t[1]; i++) ecc.forEach(e => out.push(e[i]));
      const n = ver * 4 + 17, M = [...Array(n)].map(() => Array(n).fill(false)), F = [...Array(n)].map(() => Array(n).fill(false));
      const set = (x, y, v) => { M[y][x] = !!v; F[y][x] = true; };
      for (let i = 0; i < n; i++){ set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
      const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){ const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4); } };
      finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
      const al = ALIGN[ver], na = al.length;
      for (let i = 0; i < na; i++) for (let j = 0; j < na; j++){ if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
      const fmt = mask => { const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412; const g = i => (b >>> i) & 1;
        for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
        for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1); };
      fmt(0);
      if (ver >= 7){ let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = (ver << 12) | r; for (let i = 0; i < 18; i++){ const bit = (b >>> i) & 1, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bit); set(c, a, bit); } }
      let i = 0; const total = out.length * 8;
      for (let right = n - 1; right >= 1; right -= 2){ if (right === 6) right = 5; for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++){ const x = right - j, up = ((right + 1) & 2) === 0, y = up ? n - 1 - v : v; if (!F[y][x] && i < total){ M[y][x] = ((out[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; } } }
      const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
      const apply = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASKS[m](x, y)) M[y][x] = !M[y][x]; };
      const penalty = () => { let p = 0, dark = 0;
        for (let y = 0; y < n; y++){ let run = 1; for (let x = 1; x < n; x++){ if (M[y][x] === M[y][x - 1]){ run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
        for (let x = 0; x < n; x++){ let run = 1; for (let y = 1; y < n; y++){ if (M[y][x] === M[y - 1][x]){ run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } }
        for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++){ const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
        M.forEach(r => r.forEach(c => dark += c)); p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10; return p; };
      let best = 0, bp = Infinity;
      for (let m = 0; m < 8; m++){ apply(m); fmt(m); const p = penalty(); if (p < bp){ bp = p; best = m; } apply(m); }
      apply(best); fmt(best);
      return M;
    };
  })();
  function qrSvg(text, px){
    const M = QR(text); if (!M) return '';
    const n = M.length, q = 4, s = n + q * 2; let d = '';
    M.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + q} ${y + q}h1v1h-1z`; }));
    return `<svg class="bpay-qr" viewBox="0 0 ${s} ${s}" width="${px || 180}" height="${px || 180}" role="img" aria-label="QR code for ${esc(text)}" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#16201A"/></svg>`;
  }

  window.BotanicaPay = {
    PURPOSES, PROVIDERS, ORDER, METHOD_NAMES, TEST_CARDS,
    providers, settings, saveSettings, label, pickProvider,
    checkout, refund, subscribe, paymentLink, depositStep, depositFor, noShowText,
    payments, getPayment, attach, markPaid, refunds: () => L.refunds().sort((a, b) => a.created < b.created ? 1 : -1), subscriptions: () => { ensureSeed(); return L.subs(); }, cancelSubscription, chargeSubscription,
    links: () => { ensureSeed(); return L.links().map(l => getLink(l.code)).sort((a, b) => a.created < b.created ? 1 : -1); }, getLink, payLink, cancelLink, payouts,
    recordVoucherSale(voucherCode, amount, paymentId){ attach(paymentId, { voucherCode }); bridge({ type: 'voucher', code: voucherCode, amount: r2(amount), paymentId, ref: (getPayment(paymentId) || {}).ref || '', provider: (getPayment(paymentId) || {}).provider || '', d: today() }); },
    takeBridge, qrSvg, eur, resetDemo(){ ['settings', 'payments', 'refunds', 'subs', 'links', 'bridge', 'seeded'].forEach(k => localStorage.removeItem(KP + k)); }
  };
})();
