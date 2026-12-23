/* Salon Botanica finance desk (demo): till, invoices, VAT, stock, expenses, staff pay, vouchers, reports, accounting export.
   Reads bookings, services, staff and clients through SBAPI (api.js). Everything this module owns lives in localStorage under
   "botanica.fin.*" (see supabase/finance.sql for the live tables). All money is sample data; VAT rates are editable defaults,
   not legal advice: confirm with your accountant. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const U = api.util, esc = U.esc;
  // v7 payments: load BotanicaPay (assets/pay.js) for "Card via {gateway}" and "Send payment link" at the till.
  if (!window.BotanicaPay && !document.querySelector('script[src$="assets/pay.js"]')){ const ps = document.createElement('script'); ps.src = 'assets/pay.js'; ps.onload = () => { const sh = document.getElementById('shell'); if (sh && !sh.hidden) route(); }; document.head.appendChild(ps); }
  const BP = () => window.BotanicaPay || null;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const view = $('#view'), tools = $('#viewTools'), title = $('#viewTitle'), modal = $('#modal');
  const KP = 'botanica.fin.', VER = 2;
  const VIEWS = { overview: 'Overview', pos: 'Till / checkout', invoices: 'Invoices', vat: 'VAT', inventory: 'Stock & suppliers', expenses: 'Expenses', pay: 'Staff pay', vouchers: 'Vouchers & deposits', reports: 'Reports', export: 'Accounting export', settings: 'Finance settings' };
  const CAT_NAMES = { colour: 'Colour', balayage: 'Balayage & highlights', cutting: 'Cutting', styling: 'Styling & upstyles', treatments: 'Treatments', addons: 'Add-ons', retail: 'Retail', membership: 'Gloss Club' };
  const CAT_COL = { colour: '#B26E3C', balayage: '#C9A04E', cutting: '#2F4A3A', styling: '#7F9B84', treatments: '#6C7FA0', addons: '#8E8A80', retail: '#8A5A7A', membership: '#4F7F86' };
  const EXP_CATS = ['Rent', 'Utilities', 'Stock', 'Marketing', 'Software', 'Insurance', 'Other'];
  const PAYM = { cash: 'Cash', card: 'Card', voucher: 'Gift voucher', deposit: 'Deposit' };
  let D = null;               // snapshot from SBAPI (bookings, services, staff, clients, vouchers)
  const F = { v: 0 };         // finance data, loaded from localStorage
  const NAMES = ['inv', 'cn', 'prod', 'sup', 'po', 'mv', 'exp', 'rec', 'rules', 'vl', 'dep', 'z', 'set', 'use', 'refUsed'];

  /* ---------------- helpers ---------------- */
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
  const eur = v => (v < 0 ? '-' : '') + '€' + Math.abs(v || 0).toLocaleString('en-IE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const eur0 = v => (v < 0 ? '-' : '') + '€' + Math.round(Math.abs(v || 0)).toLocaleString('en-IE');
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
  const pad = U.pad, today = () => U.today();
  const mkey = d => d.slice(0, 7);
  const monthLabel = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IE', { month: 'short', year: '2-digit' }); };
  const monthsBetween = (a, b) => { const o = []; let [y, m] = a.slice(0, 7).split('-').map(Number); const [y2, m2] = b.slice(0, 7).split('-').map(Number); while (y < y2 || (y === y2 && m <= m2)){ o.push(y + '-' + pad(m)); m++; if (m > 12){ m = 1; y++; } } return o; };
  const monthStart = k => k + '-01';
  const monthEnd = k => { const [y, m] = k.split('-').map(Number); return U.iso(new Date(y, m, 0)); };
  const daysIn = (a, b) => Math.round((U.parseISO(b) - U.parseISO(a)) / 864e5) + 1;
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  const store = {
    get(k, d){ try { const r = localStorage.getItem(KP + k); return r == null ? d : JSON.parse(r); } catch (e) { return d; } },
    set(k, v){ try { localStorage.setItem(KP + k, JSON.stringify(v)); return true; } catch (e) { toast('Browser storage is full. Remove an old receipt photo or reset the demo.'); return false; } }
  };
  function save(...names){ names.forEach(n => store.set(n, F[n])); F.v++; }
  function rng(seed){ let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const pill = (txt, cls) => `<span class="pill ${cls || ''}">${esc(txt)}</span>`;
  const sel = (id, opts, cur, attrs) => `<select id="${id}" ${attrs || ''}>${opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(cur) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  const staffBy = id => D.staff.find(s => s.id === id);
  const svcBy = id => D.services.find(s => s.id === id);
  const clientBy = id => D.clients.find(c => c.id === id);
  const prodBy = id => F.prod.find(p => p.id === id);
  const supBy = id => F.sup.find(s => s.id === id);
  const sname = id => (staffBy(id) || {}).name || '(none)';
  const rateOf = id => { const v = F.set.vat.find(x => x.id === id); return v ? v.rate : 0; };
  const rateName = rate => { const v = F.set.vat.find(x => x.rate === rate); return v ? v.name + ' ' + rate + '%' : rate + '%'; };
  // the services rate on a date: a sale before the change keeps the old one. The rate is then stored on the invoice line and never worked out again.
  const vatOn = (d, id) => F.set.svcVatFrom && d < F.set.svcVatFrom ? F.set.svcVatBefore : (id || F.set.svcVat);
  // settings saved before the 9% rate existed: add it, and move services and memberships to it only if the owner had left them on the starting value
  function upVat(){
    const s = F.set; if (!s || s.vatV >= 2) return false;
    if (!s.vat.some(v => v.id === 'sec')) s.vat.push({ id: 'sec', name: 'Second reduced rate', rate: 9 });
    s.taxLabels = Object.assign({ sec: 'Second Reduced Rate' }, s.taxLabels);
    const red = s.vat.find(v => v.id === 'red'), start = red && red.rate === 13.5; s.svcVatBefore = s.svcVat; s.svcVatFrom = '2026-07-01';
    if (start && s.svcVat === 'red') s.svcVat = 'sec'; if (start && s.memberVat === 'red') s.memberVat = 'sec';
    s.vatV = 2; return true;
  }
  const invCsv = (rows, cols) => api.csv(rows, cols.map(c => ({ label: c[0], get: c[1] })));

  /* ---------------- defaults & seed ---------------- */
  function defaultSettings(){
    return {
      biz: { name: 'Salon Botanica', addr: "Saint Fintan's, Unit 6, North Street, Swords, Co. Dublin, K67 FP63", phone: '01 559 0783', vatNo: '' },
      // Editable defaults, NOT legal advice. Check the rate for each line with your accountant and Revenue.
      vat: [{ id: 'red', name: 'Reduced rate', rate: 13.5 }, { id: 'std', name: 'Standard rate', rate: 23 }, { id: 'zero', name: 'Zero / exempt', rate: 0 }, { id: 'sec', name: 'Second reduced rate', rate: 9 }],
      // Hairdressing: second reduced rate from 1 July 2026, reduced rate before that. Electricity and gas: second reduced rate, 1 May 2022 to 31 Dec 2030.
      // Source: https://www.revenue.ie/en/vat/vat-rates/what-are-vat-rates/second-reduced-rate-vat.aspx
      svcVat: 'sec', svcVatFrom: '2026-07-01', svcVatBefore: 'red', retailVat: 'std', memberVat: 'sec', vatV: 2, inclusive: true,
      invPrefix: 'INV-', cnPrefix: 'CN-', poPrefix: 'PO-', nextInv: 1001, nextCn: 1, nextPo: 1, nextZ: 1, float: 100,
      footer: 'Thank you for visiting Salon Botanica.',
      taxLabels: { sec: 'Second Reduced Rate', red: 'Reduced Rate', std: 'Standard Rate', zero: 'Zero Rated' },
      coa: {
        salesCat: { colour: ['4000', 'Sales: colour'], balayage: ['4010', 'Sales: balayage & highlights'], cutting: ['4020', 'Sales: cutting'], styling: ['4030', 'Sales: styling'], treatments: ['4040', 'Sales: treatments'], addons: ['4050', 'Sales: add-ons'], retail: ['4100', 'Sales: retail products'], membership: ['4200', 'Sales: Gloss Club membership'] },
        vatOut: ['2200', 'VAT on sales (output)'], vatIn: ['2210', 'VAT on purchases (input)'], voucherLiab: ['2300', 'Gift vouchers outstanding'], depositLiab: ['2310', 'Customer deposits'], tipsPay: ['2320', 'Tips payable to staff'],
        cash: ['1000', 'Till cash'], card: ['1010', 'Card clearing'], bank: ['1020', 'Bank account'],
        exp: { Rent: ['7000', 'Rent'], Utilities: ['7010', 'Utilities'], Stock: ['5000', 'Product purchases'], Marketing: ['7020', 'Marketing'], Software: ['7030', 'Software & subscriptions'], Insurance: ['7040', 'Insurance'], Other: ['7090', 'Other expenses'] },
        commission: ['6000', 'Staff commission']
      }
    };
  }
  function P(id, type, name, unit, cost, price, stock, min, sup, extra){ return Object.assign({ id, type, name, unit, cost, price, stock, min, sup, active: true, sample: true }, extra || {}); }
  function seedCatalog(){
    F.sup = [
      { id: 'su1', name: 'Colour & lightener distributor (sample)', contact: '', email: '', terms: 'To confirm', note: 'Placeholder supplier: add the real name and email.' },
      { id: 'su2', name: 'Retail brand rep (sample)', contact: '', email: '', terms: 'To confirm', note: 'Placeholder supplier.' },
      { id: 'su3', name: 'Salon sundries wholesaler (sample)', contact: '', email: '', terms: 'To confirm', note: 'Placeholder supplier.' }
    ];
    // Generic items. Prices and costs are SAMPLE placeholders (the salon has not shared its retail range).
    F.prod = [
      P('r-shamp', 'retail', 'Hydrating shampoo 250 ml', 'bottle', 7.50, 24.00, 14, 6, 'su2'),
      P('r-cond', 'retail', 'Hydrating conditioner 250 ml', 'bottle', 7.50, 24.00, 11, 6, 'su2'),
      P('r-purple', 'retail', 'Purple toning shampoo 250 ml', 'bottle', 8.00, 25.00, 9, 5, 'su2'),
      P('r-mask', 'retail', 'Repair mask 200 ml', 'jar', 10.00, 32.00, 7, 4, 'su2'),
      P('r-oil', 'retail', 'Shine oil 50 ml', 'bottle', 9.00, 29.00, 2, 4, 'su2'),
      P('r-heat', 'retail', 'Heat protect spray 150 ml', 'bottle', 6.50, 21.00, 12, 5, 'su2'),
      P('r-tex', 'retail', 'Texture spray 200 ml', 'bottle', 7.00, 23.00, 8, 4, 'su2'),
      P('r-bond', 'retail', 'Bond-repair home kit', 'kit', 14.00, 45.00, 5, 3, 'su2'),
      P('b-tube', 'backbar', 'Colour tube 60 ml (generic)', 'tube', 6.20, 0, 138, 60, 'su1'),
      P('b-tone', 'backbar', 'Gloss / toner tube 60 ml', 'tube', 5.80, 0, 52, 30, 'su1'),
      P('b-dev', 'backbar', 'Developer 1 L', 'bottle', 5.40, 0, 17, 8, 'su1'),
      P('b-light', 'backbar', 'Lightener powder 500 g', 'tub', 21.00, 0, 5, 6, 'su1'),
      P('b-bond', 'backbar', 'Bond-builder treatment (back-bar dose)', 'dose', 3.80, 0, 92, 40, 'su1'),
      P('b-foil', 'backbar', 'Foil roll', 'roll', 9.50, 0, 11, 5, 'su3'),
      P('b-gloves', 'backbar', 'Gloves, box of 100', 'box', 7.00, 0, 3, 4, 'su3'),
      P('b-shamp', 'backbar', 'Back-bar shampoo 1 L', 'bottle', 11.00, 0, 7, 4, 'su2'),
      P('b-cond', 'backbar', 'Back-bar conditioner 1 L', 'bottle', 11.50, 0, 6, 4, 'su2'),
      P('b-mask', 'backbar', 'Back-bar treatment mask 500 ml', 'tub', 16.00, 0, 5, 3, 'su2')
    ];
    // usage per service, by category (quantity in the product's own unit)
    F.use = {
      colour: [['b-tube', 2], ['b-dev', 0.12], ['b-shamp', 0.03], ['b-cond', 0.03], ['b-gloves', 0.04]],
      balayage: [['b-tube', 1.5], ['b-light', 0.15], ['b-dev', 0.2], ['b-foil', 0.1], ['b-bond', 1], ['b-shamp', 0.03], ['b-cond', 0.03], ['b-gloves', 0.04]],
      cutting: [['b-shamp', 0.03], ['b-cond', 0.03]],
      styling: [['b-shamp', 0.02]],
      treatments: [['b-bond', 1], ['b-mask', 0.05], ['b-tone', 1]],
      addons: [['b-tone', 1]]
    };
    F.po = [
      { id: 'po0', no: 'PO-0000', sup: 'su1', date: U.addDays(today(), -26), status: 'received', lines: [{ p: 'b-tube', q: 60, c: 6.20 }, { p: 'b-dev', q: 6, c: 5.40 }, { p: 'b-light', q: 4, c: 21.00 }], recvDate: U.addDays(today(), -22), note: '' },
      { id: 'po1', no: 'PO-0001', sup: 'su3', date: U.addDays(today(), -2), status: 'sent', lines: [{ p: 'b-gloves', q: 6, c: 7.00 }, { p: 'b-foil', q: 4, c: 9.50 }], note: '' }
    ];
    F.set.nextPo = 2;
    F.mv = [
      { id: 'mv0', d: U.addDays(today(), -22), p: 'b-tube', q: 60, type: 'received', note: 'PO-0000' },
      { id: 'mv1', d: U.addDays(today(), -22), p: 'b-dev', q: 6, type: 'received', note: 'PO-0000' },
      { id: 'mv2', d: U.addDays(today(), -22), p: 'b-light', q: 4, type: 'received', note: 'PO-0000' },
      { id: 'mv3', d: U.addDays(today(), -9), p: 'r-oil', q: -1, type: 'adjust', note: 'Damaged bottle (sample)' }
    ];
  }
  function seedRules(){
    // Sample commission rules. The salon sets its own: nothing here is the salon's real pay structure.
    F.rules = {};
    D.staff.forEach(s => {
      F.rules[s.id] = s.role === 'Owner' ? { svc: 0, retail: 0, target: 0, bonus: 0, note: 'Owner: drawings, not commission' }
        : s.role === 'Junior Stylist' ? { svc: 30, retail: 10, target: 3500, bonus: 3, note: 'Sample rule' }
        : { svc: 40, retail: 10, target: 6500, bonus: 5, note: 'Sample rule' };
    });
  }
  function seedExpenses(){
    const t = today(), cur = mkey(t);
    const start = mkey(U.addDays(t, -110));
    F.rec = [
      { id: 'rc1', cat: 'Rent', payee: 'Landlord (sample)', amount: 2400, vat: 'zero', reclaim: false, day: 1, start, note: 'Sample amount: set the real rent', on: true },
      { id: 'rc2', cat: 'Utilities', payee: 'Electricity (sample)', amount: 310, vat: 'sec', reclaim: true, day: 8, start, note: 'Sample amount', on: true },
      { id: 'rc3', cat: 'Utilities', payee: 'Water & waste (sample)', amount: 64, vat: 'zero', reclaim: false, day: 12, start, note: 'Sample amount', on: true },
      { id: 'rc4', cat: 'Software', payee: 'Booking & card software (sample)', amount: 89, vat: 'std', reclaim: true, day: 3, start, note: 'Sample amount', on: true },
      { id: 'rc5', cat: 'Insurance', payee: 'Salon insurance (sample)', amount: 145, vat: 'zero', reclaim: false, day: 15, start, note: 'Sample amount', on: true },
      { id: 'rc6', cat: 'Marketing', payee: 'Social ads (sample)', amount: 250, vat: 'std', reclaim: true, day: 5, start, note: 'Sample amount', on: true }
    ];
    F.exp = [];
    const r = rng(311);
    // variable stock purchases, two per month
    monthsBetween(start + '-01', cur + '-01').forEach(k => {
      [6, 21].forEach(day => {
        const d = k + '-' + pad(day); if (d > t) return;
        const amt = Math.round((520 + r() * 330) * 100) / 100;
        F.exp.push({ id: 'ex_' + k + day, d, cat: 'Stock', payee: day === 6 ? 'Colour & lightener distributor (sample)' : 'Retail brand rep (sample)', amount: amt, vat: 'std', reclaim: true, note: 'Sample purchase', receipt: '', sample: true });
      });
    });
    F.exp.push({ id: 'ex_mkt', d: U.addDays(t, -17), cat: 'Marketing', payee: 'Printed menus (sample)', amount: 118.5, vat: 'std', reclaim: true, note: 'Sample purchase', receipt: '', sample: true });
    postRecurring(true);
  }
  // Adds one expense per recurring item per month up to today (never twice: rcId + month is the key).
  function postRecurring(silent){
    const t = today(), made = [];
    F.rec.filter(x => x.on).forEach(x => {
      monthsBetween(x.start + '-01', t).forEach(k => {
        const d = k + '-' + pad(Math.min(x.day, 28));
        if (d > t || d < x.start + '-01') return;
        if (F.exp.some(e => e.rc === x.id && e.rm === k)) return;
        const e = { id: U.uid('ex'), d, cat: x.cat, payee: x.payee, amount: x.amount, vat: x.vat, reclaim: x.reclaim, note: 'Recurring' + (x.note ? ': ' + x.note : ''), receipt: '', rc: x.id, rm: k, sample: !!silent };
        F.exp.push(e); made.push(e);
      });
    });
    if (made.length){ save('exp'); if (!silent) toast(made.length + ' recurring expense' + (made.length > 1 ? 's' : '') + ' posted.'); }
    return made.length;
  }

  /* ---------------- invoice maths ---------------- */
  // Line: { type:'svc'|'retail'|'voucher'|'custom', ref, name?, qty, unit, vat:id, rate:number, st? }
  const CM = new WeakMap();
  function calc(inv){
    if (CM.has(inv)) return CM.get(inv);
    const incl = inv.incl !== false;
    const lines = inv.lines.map((l, i) => Object.assign({}, l, { i, gross: r2(l.qty * l.unit) }));
    const rev = lines.filter(l => l.type !== 'voucher');
    const base = sum(rev, l => l.gross);
    let disc = 0;
    if (inv.disc && inv.disc.val > 0) disc = inv.disc.kind === 'pct' ? base * Math.min(100, inv.disc.val) / 100 : Math.min(inv.disc.val, base);
    const refCr = Math.min(inv.ref || 0, Math.max(0, base - disc));
    const totalDisc = r2(disc + refCr);
    let left = totalDisc;
    rev.forEach((l, k) => {
      l.disc = k === rev.length - 1 ? r2(left) : r2(base ? totalDisc * l.gross / base : 0);
      left = r2(left - l.disc);
      l.g = r2(l.gross - l.disc);
      const rt = l.rate / 100;
      if (incl){ l.net = r2(l.g / (1 + rt)); l.vat = r2(l.g - l.net); l.tot = l.g; }
      else { l.net = l.g; l.vat = r2(l.g * rt); l.tot = r2(l.g + l.vat); }
    });
    lines.filter(l => l.type === 'voucher').forEach(l => { l.disc = 0; l.g = l.gross; l.net = 0; l.vat = 0; l.tot = l.gross; });
    const vatBy = {};
    rev.forEach(l => { const o = vatBy[l.rate] = vatBy[l.rate] || { rate: l.rate, net: 0, vat: 0 }; o.net = r2(o.net + l.net); o.vat = r2(o.vat + l.vat); });
    const total = r2(sum(lines, l => l.tot)), tip = r2(inv.tip || 0), due = r2(total + tip);
    const paid = r2(sum(inv.pay || [], p => p.a));
    const c = { lines, base, disc: totalDisc, discOnly: r2(disc), refCr: r2(refCr), net: r2(sum(rev, l => l.net)), vat: r2(sum(rev, l => l.vat)), vatBy, total, tip, due, paid, balance: r2(due - paid), voucherSold: r2(sum(lines.filter(l => l.type === 'voucher'), l => l.tot)) };
    CM.set(inv, c); return c;
  }
  const refunded = inv => r2(sum(F.cn.filter(c => c.inv === inv.id), c => c.amount));
  const invStatus = inv => { const rf = refunded(inv), t = calc(inv).total; return rf <= 0 ? 'paid' : rf >= t - 0.005 ? 'refunded' : 'part-refunded'; };
  const lineName = l => l.name || (l.type === 'svc' ? (svcBy(l.ref) || {}).name : l.type === 'retail' ? (prodBy(l.ref) || {}).name : '') || l.ref || 'Item';
  const lineCat = l => l.type === 'svc' ? ((svcBy(l.ref) || {}).cat || 'colour') : l.type === 'retail' ? 'retail' : l.type === 'voucher' ? 'voucher' : (l.cat || 'addons');

  function newInvoice(o){
    const s = F.set;
    const inv = { id: U.uid('inv'), no: s.invPrefix + String(s.nextInv++).padStart(6, '0'), d: o.d, t: o.t, bk: o.bk || '', cl: o.cl || '', st: o.st || '', incl: s.inclusive, lines: o.lines, disc: o.disc || null, ref: o.ref || 0, tip: o.tip || 0, pay: o.pay || [], note: o.note || '' };
    return inv;
  }
  const mkLine = (type, ref, unit, vatId, extra) => Object.assign({ type, ref, qty: 1, unit, vat: vatId, rate: rateOf(vatId) }, extra || {});
  const svcLine = (svc, price, d) => mkLine('svc', svc.id, price != null ? price : svc.price, vatOn(d || today()));
  const retLine = (p, qty) => Object.assign(mkLine('retail', p.id, p.price, F.set.retailVat), { qty: qty || 1 });

  /* ---------------- CRM bridge (tolerant: the CRM builder owns these keys) ---------------- */
  function crm(){
    const out = { found: false, members: [], credits: [] };
    try {
      for (let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i); if (!k || !k.startsWith('botanica.crm.') || k.startsWith('botanica.crm.ai')) continue;
        out.found = true;
        let raw; try { raw = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
        const arr = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw).filter(x => x && typeof x === 'object') : []);
        const name = k.slice(13).toLowerCase();
        arr.forEach(x => {
          if (!x || typeof x !== 'object') return;
          const fee = num(x.fee != null ? x.fee : x.monthly != null ? x.monthly : x.price != null ? x.price : x.amount);
          if (/member|club|gloss|subscri/.test(name) && fee > 0){
            const st = String(x.status || 'active').toLowerCase();
            out.members.push({ id: x.id || x.clientId || x.name, clientId: x.clientId || x.client || '', name: x.name || x.clientName || (clientBy(x.clientId) || {}).name || 'Member', fee, status: st, since: String(x.since || x.start || x.joined || x.created || x.date || '').slice(0, 10) });
          } else if (/referr|credit|reward/.test(name)){
            const c = num(x.credit != null ? x.credit : x.balance != null ? x.balance : x.amount);
            if (c > 0 && !/used|redeemed|spent/.test(String(x.status || ''))) out.credits.push({ id: x.id || x.clientId || x.name, clientId: x.clientId || x.client || '', email: x.email || '', name: x.name || x.clientName || '', credit: c });
          }
        });
      }
    } catch (e) {}
    return out;
  }
  function clientCredit(clientId){
    const cl = clientBy(clientId); if (!cl) return 0;
    const c = crm();
    const used = sum(F.refUsed.filter(u => u.cl === clientId), u => u.a);
    const tot = sum(c.credits.filter(x => x.clientId === clientId || (x.email && x.email === cl.email) || (x.name && x.name === cl.name)), x => x.credit);
    return Math.max(0, r2(tot - used));
  }

  /* ---------------- ledgers, credit notes, day totals ---------------- */
  const vBalance = code => r2(sum(F.vl.filter(e => e.code === code), e => (e.type === 'sold' || e.type === 'credit') ? e.a : -e.a));
  function voucherCodes(){
    const codes = {}; F.vl.forEach(e => { (codes[e.code] = codes[e.code] || { code: e.code, sold: 0, used: 0, d: e.d }).d = codes[e.code].d < e.d ? codes[e.code].d : e.d; });
    return Object.values(codes).map(c => { const es = F.vl.filter(e => e.code === c.code); c.sold = sum(es.filter(e => e.type === 'sold' || e.type === 'credit'), e => e.a); c.used = sum(es.filter(e => e.type === 'redeemed'), e => e.a); c.void = sum(es.filter(e => e.type === 'void'), e => e.a); c.bal = r2(c.sold - c.used - c.void); return c; }).sort((a, b) => a.d < b.d ? 1 : -1);
  }
  function syncVouchers(){
    let ch = false;
    D.vouchers.forEach(v => {
      if (!F.vl.some(e => e.code === v.code)){ F.vl.push({ id: U.uid('vl'), d: v.created || today(), code: v.code, type: 'sold', a: v.amount, note: 'From the dashboard voucher list' }); ch = true; }
      const bal = vBalance(v.code);
      if (v.status === 'redeemed' && bal > 0){ F.vl.push({ id: U.uid('vl'), d: today(), code: v.code, type: 'redeemed', a: bal, note: 'Marked redeemed on the dashboard' }); ch = true; }
      if (v.status === 'void' && bal > 0){ F.vl.push({ id: U.uid('vl'), d: today(), code: v.code, type: 'void', a: bal, note: 'Voided on the dashboard' }); ch = true; }
    });
    if (ch) save('vl');
  }
  function createCreditNote(inv, picks, reason, method, restock){
    const c = calc(inv), lines = [];
    picks.forEach(p => {
      const l = c.lines[p.i]; if (!l || l.type === 'voucher' || p.qty <= 0) return;
      const already = sum(F.cn.filter(x => x.inv === inv.id), x => sum(x.lines.filter(y => y.i === p.i), y => y.qty));
      const qty = Math.min(p.qty, l.qty - already); if (qty <= 0) return;
      const f = qty / l.qty;
      lines.push({ i: p.i, qty, type: l.type, ref: l.ref, name: lineName(l), cat: lineCat(l), st: l.st || inv.st, rate: l.rate, net: r2(l.net * f), vat: r2(l.vat * f), tot: r2(l.tot * f) });
    });
    if (!lines.length) return null;
    const cn = { id: U.uid('cn'), no: F.set.cnPrefix + String(F.set.nextCn++).padStart(4, '0'), inv: inv.id, d: today(), t: new Date().toTimeString().slice(0, 5), reason: reason || '', method, lines, amount: r2(sum(lines, l => l.tot)), restock: !!restock };
    F.cn.push(cn);
    if (method === 'credit'){ F.vl.push({ id: U.uid('vl'), d: cn.d, code: 'CREDIT-' + cn.no, type: 'credit', a: cn.amount, note: 'Store credit from ' + cn.no }); save('vl'); }
    if (restock){ lines.filter(l => l.type === 'retail').forEach(l => { const p = prodBy(l.ref); if (p){ p.stock += l.qty; F.mv.push({ id: U.uid('mv'), d: cn.d, p: p.id, q: l.qty, type: 'return', note: cn.no }); } }); save('prod', 'mv'); }
    save('cn', 'set');
    return cn;
  }
  // everything that happened on one day, for the Z report
  function dayTotals(d){
    const invs = F.inv.filter(i => i.d === d), cns = F.cn.filter(c => c.d === d);
    const by = { cash: 0, card: 0, voucher: 0, deposit: 0 }; let tips = 0, sold = 0, net = 0, vat = 0; const vatBy = {};
    invs.forEach(i => { const c = calc(i); (i.pay || []).forEach(p => by[p.m] = r2((by[p.m] || 0) + p.a)); tips += c.tip; sold += c.voucherSold; net += c.net; vat += c.vat; Object.values(c.vatBy).forEach(v => { const o = vatBy[v.rate] = vatBy[v.rate] || { rate: v.rate, net: 0, vat: 0 }; o.net = r2(o.net + v.net); o.vat = r2(o.vat + v.vat); }); });
    const rf = { cash: 0, card: 0, credit: 0 };
    cns.forEach(c => { rf[c.method] = r2((rf[c.method] || 0) + c.amount); net -= sum(c.lines, l => l.net); vat -= sum(c.lines, l => l.vat); c.lines.forEach(l => { const o = vatBy[l.rate] = vatBy[l.rate] || { rate: l.rate, net: 0, vat: 0 }; o.net = r2(o.net - l.net); o.vat = r2(o.vat - l.vat); }); });
    const dep = r2(sum(F.dep.filter(x => x.d === d), x => x.a));
    return { d, count: invs.length, cnCount: cns.length, by, tips: r2(tips), sold: r2(sold), net: r2(net), vat: r2(vat), vatBy: Object.values(vatBy).sort((a, b) => b.rate - a.rate), refunds: rf, refundTotal: r2(sum(Object.values(rf))), depositsIn: dep, cashExpected: r2(F.set.float + by.cash - rf.cash), gross: r2(sum(invs, i => calc(i).due)) };
  }

  /* ---------------- seed ---------------- */
  function seedInvoices(){
    const t = today(), r = rng(9001), pick = a => a[Math.floor(r() * a.length)];
    const retail = F.prod.filter(p => p.type === 'retail');
    const mk = o => { const i = newInvoice(o); F.set.nextInv--; i.no = ''; return i; };
    const jobs = [];
    D.bookings.filter(b => b.status === 'done' && b.date <= t && b.price != null).forEach((b, k) => { if (b.date === t && k % 2) return; jobs.push({ d: b.date, t: U.toTime(U.toMin(b.start) + b.duration), bk: b.id, cl: b.clientId, st: b.staffId, svc: b.serviceId, price: b.price }); });
    const bookable = D.services.filter(s => s.bookable && s.price != null && s.active !== false);
    for (let off = -83; off <= -22; off++){
      const date = U.addDays(t, off), dk = U.dayKey(date);
      if (!D.settings.salonHours[dk]) continue;
      D.staff.forEach(st => {
        const h = st.hours && st.hours[dk]; if (!h) return;
        let m = U.toMin(h[0]) + (r() < 0.5 ? 0 : 30); const end = U.toMin(h[1]);
        while (m < end - 30){
          const opts = bookable.filter(s => (st.cats || []).includes(s.cat) && m + s.duration <= end);
          if (!opts.length) break;
          if (r() < 0.74){ const s = pick(opts); jobs.push({ d: date, t: U.toTime(m + s.duration), bk: '', cl: pick(D.clients).id, st: st.id, svc: s.id, price: s.price }); m += s.duration + (r() < 0.5 ? 0 : 15); } else m += 30;
        }
      });
    }
    const invs = jobs.map(j => {
      const svc = svcBy(j.svc), lines = [svcLine(svc, j.price, j.d)];
      if (['colour', 'balayage'].includes(svc.cat) && r() < 0.3) lines.push(svcLine(svcBy('ad-toner-col'), null, j.d));
      if (r() < 0.15) lines.push(retLine(pick(retail)));
      const disc = r() < 0.04 ? { kind: 'pct', val: 10, reason: 'Friends & family (sample)' } : null;
      const tip = r() < 0.35 ? pick([2, 3, 5, 5, 10]) : 0;
      const inv = mk({ d: j.d, t: j.t, bk: j.bk, cl: j.cl, st: j.st, lines, disc, tip });
      inv.pay = [{ m: r() < 0.72 ? 'card' : 'cash', a: calc(inv).due }];
      return inv;
    }).sort((a, b) => (a.d + a.t) < (b.d + b.t) ? -1 : 1);
    invs.forEach(i => { i.no = F.set.invPrefix + String(F.set.nextInv++).padStart(6, '0'); });
    F.inv = invs;
    // one invoice paid partly with the redeemed sample voucher (BOT-GIFT-9TQA, 75)
    const vi = invs.find(i => i.d <= U.addDays(t, -30) && calc(i).due >= 120);
    F.vl = []; F.dep = []; F.cn = []; F.refUsed = [];
    if (vi){ const c = calc(vi); vi.pay = [{ m: 'voucher', a: 75, ref: 'BOT-GIFT-9TQA' }, { m: 'card', a: r2(c.due - 75) }]; F.vl.push({ id: 'vl_r1', d: vi.d, code: 'BOT-GIFT-9TQA', type: 'redeemed', a: 75, inv: vi.id, note: 'Redeemed at the till' }); }
    // sample deposits held for future colour bookings (a liability until the visit)
    D.bookings.filter(b => b.status === 'booked' && b.date > t && ['colour', 'balayage'].includes((svcBy(b.serviceId) || {}).cat) && b.price >= 100).slice(0, 7).forEach((b, k) => {
      F.dep.push({ id: 'dp' + k, d: b.created || U.addDays(t, -3), bk: b.id, cl: b.clientId, a: r2(Math.round(b.price * 0.2)), m: 'card', status: 'held', note: 'Sample deposit' });
    });
  }
  function seedAll(){
    Object.keys(localStorage).filter(k => k.startsWith(KP)).forEach(k => localStorage.removeItem(k));
    F.set = defaultSettings(); F.z = [];
    seedCatalog(); seedRules(); seedExpenses(); seedInvoices(); syncVouchers();
    const t = today(), inv = F.inv;
    // a few sample refunds so the credit-note flow has history
    const retInv = inv.filter(i => i.d >= U.addDays(t, -14) && i.d < t && i.lines.some(l => l.type === 'retail'))[0];
    if (retInv){ const k = retInv.lines.findIndex(l => l.type === 'retail'); const cn = createCreditNote(retInv, [{ i: k, qty: 1 }], 'Wrong shade, returned unopened (sample)', 'card', true); if (cn){ cn.d = retInv.d; } }
    const svInv = inv.filter(i => i.d >= U.addDays(t, -20) && i.d < U.addDays(t, -10) && i.lines[0].type === 'svc')[1];
    if (svInv){ const cn = createCreditNote(svInv, [{ i: 0, qty: 1 }], 'Service redone free of charge (sample)', 'cash', false); if (cn) cn.d = svInv.d; }
    // closed days
    for (let k = 7; k >= 1; k--){
      const d = U.addDays(t, -k); const tot = dayTotals(d); if (!tot.count) continue;
      const exp = tot.cashExpected, diff = [0, 0, -1, 0, 2, 0, 0][k - 1] || 0;
      F.z.push({ id: U.uid('z'), no: 'Z-' + String(F.set.nextZ++).padStart(4, '0'), d, closed: d + ' 18:05', counted: r2(exp + diff), float: F.set.float, tot });
    }
    NAMES.forEach(n => store.set(n, F[n])); store.set('v', VER); F.v++;
  }
  function loadAll(){
    if (store.get('v', 0) !== VER || !store.get('set', null)) return false;
    NAMES.forEach(n => { F[n] = store.get(n, null); });
    const arr = ['inv', 'cn', 'prod', 'sup', 'po', 'mv', 'exp', 'rec', 'vl', 'dep', 'z', 'refUsed'];
    arr.forEach(n => { if (!Array.isArray(F[n])) F[n] = []; });
    F.rules = F.rules || {}; F.use = F.use || {};
    if (upVat()) store.set('set', F.set);
    F.v++; return true;
  }

  /* ---------------- analytics ---------------- */
  let FC = null;
  function facts(){
    if (FC && FC.v === F.v) return FC;
    const sales = [], pays = [], tips = [], vsold = [], refunds = [];
    F.inv.forEach(inv => {
      const c = calc(inv);
      c.lines.forEach(l => {
        if (l.type === 'voucher'){ vsold.push({ d: inv.d, a: l.tot, inv: inv.id }); return; }
        sales.push({ d: inv.d, k: l.type === 'retail' ? 'retail' : 'svc', cat: lineCat(l), ref: l.ref, name: lineName(l), st: l.st || inv.st, net: l.net, vat: l.vat, rate: l.rate, g: l.tot, qty: l.qty, inv: inv.id, cl: inv.cl });
      });
      (inv.pay || []).forEach(p => pays.push({ d: inv.d, m: p.m, a: p.a, inv: inv.id }));
      if (c.tip) tips.push({ d: inv.d, st: inv.st, a: c.tip });
    });
    F.cn.forEach(cn => {
      cn.lines.forEach(l => sales.push({ d: cn.d, k: l.type === 'retail' ? 'retail' : 'svc', cat: l.cat, ref: l.ref, name: l.name, st: l.st, net: -l.net, vat: -l.vat, rate: l.rate, g: -l.tot, qty: -l.qty, inv: cn.inv, cn: cn.id }));
      refunds.push({ d: cn.d, m: cn.method, a: cn.amount, cn: cn.id });
    });
    // Gloss Club membership revenue, only when the CRM has member data
    const cr = crm(), t = today();
    if (cr.members.length){
      const first = mkey(U.addDays(t, -150));
      cr.members.filter(m => m.status === 'active').forEach(m => {
        monthsBetween(m.since && m.since.slice(0, 7) > first ? m.since : first + '-01', t).forEach(k => {
          const d = monthStart(k); if (d > t) return;
          const rate = rateOf(vatOn(d, F.set.memberVat)), net = F.set.inclusive ? r2(m.fee / (1 + rate / 100)) : m.fee, vat = F.set.inclusive ? r2(m.fee - net) : r2(m.fee * rate / 100);
          sales.push({ d, k: 'member', cat: 'membership', ref: 'member', name: 'Gloss Club: ' + m.name, st: '', net, vat, rate, g: r2(net + vat), qty: 1, inv: '', cl: m.clientId });
          pays.push({ d, m: 'card', a: r2(net + vat), inv: '', mem: true });
        });
      });
    }
    FC = { v: F.v, sales, pays, tips, vsold, refunds, crm: cr };
    return FC;
  }
  function range(per){
    const t = today(), p = per || ui.per;
    switch (p.id){
      case 'today': return [t, t];
      case 'week': { const dow = (U.parseISO(t).getDay() + 6) % 7; return [U.addDays(t, -dow), t]; }
      case 'month': return [t.slice(0, 8) + '01', t];
      case 'last': { const f = U.iso(new Date(U.parseISO(t).getFullYear(), U.parseISO(t).getMonth() - 1, 1)); return [f, monthEnd(mkey(f))]; }
      case 'd30': return [U.addDays(t, -29), t];
      case 'd60': return [U.addDays(t, -59), t];
      case 'all': return [U.addDays(t, -90), t];
      default: return [p.from || t.slice(0, 8) + '01', p.to || t];
    }
  }
  const inR = (d, r) => d >= r[0] && d <= r[1];
  // period totals from facts
  function sumPeriod(r){
    const f = facts(), s = f.sales.filter(x => inR(x.d, r));
    const o = { net: 0, vat: 0, gross: 0, svc: 0, retail: 0, member: 0, count: 0, tips: 0, byCat: {}, byStaff: {}, bySvc: {}, byProd: {}, vatBy: {} };
    s.forEach(x => {
      o.net += x.net; o.vat += x.vat; o.gross += x.g;
      if (x.k === 'retail') o.retail += x.net; else if (x.k === 'member') o.member += x.net; else o.svc += x.net;
      o.byCat[x.cat] = (o.byCat[x.cat] || 0) + x.net;
      if (x.st){ const b = o.byStaff[x.st] = o.byStaff[x.st] || { svc: 0, retail: 0, n: 0 }; if (x.k === 'retail') b.retail += x.net; else if (x.k === 'svc'){ b.svc += x.net; b.n += x.qty > 0 ? 1 : -1; } }
      if (x.k === 'svc'){ const b = o.bySvc[x.ref] = o.bySvc[x.ref] || { name: x.name, cat: x.cat, n: 0, net: 0 }; b.n += x.qty; b.net += x.net; }
      if (x.k === 'retail'){ const b = o.byProd[x.ref] = o.byProd[x.ref] || { name: x.name, n: 0, net: 0 }; b.n += x.qty; b.net += x.net; }
      const v = o.vatBy[x.rate] = o.vatBy[x.rate] || { rate: x.rate, net: 0, vat: 0 }; v.net += x.net; v.vat += x.vat;
    });
    o.count = F.inv.filter(i => inR(i.d, r)).length;
    o.tips = sum(f.tips.filter(x => inR(x.d, r)), x => x.a);
    ['net', 'vat', 'gross', 'svc', 'retail', 'member', 'tips'].forEach(k => o[k] = r2(o[k]));
    return o;
  }
  const expNet = e => { const rt = rateOf(e.vat); return e.reclaim === false && !rt ? e.amount : r2(e.amount / (1 + rt / 100)); };
  const expVat = e => r2(e.amount - expNet(e));
  function expInR(r){ return F.exp.filter(e => inR(e.d, r)); }
  function commissionFor(staffId, r){
    const rule = F.rules[staffId]; if (!rule) return { svc: 0, retail: 0, com: 0, bonus: 0, target: 0, tips: 0, total: 0 };
    const o = sumPeriod(r), b = o.byStaff[staffId] || { svc: 0, retail: 0 };
    const target = rule.target ? r2(rule.target * daysIn(r[0], r[1]) / 30.4375) : 0;
    const com = r2(b.svc * rule.svc / 100 + b.retail * rule.retail / 100);
    const bonus = target && b.svc > target ? r2((b.svc - target) * (rule.bonus || 0) / 100) : 0;
    const tips = r2(sum(facts().tips.filter(x => inR(x.d, r) && x.st === staffId), x => x.a));
    return { svc: r2(b.svc), retail: r2(b.retail), com, bonus, target, tips, total: r2(com + bonus + tips), n: b.n || 0, rule };
  }
  const commissionAll = r => r2(sum(D.staff, s => { const c = commissionFor(s.id, r); return c.com + c.bonus; }));
  // estimated back-bar cost per category and per service, from the usage table
  const useCost = cat => r2(sum(F.use[cat] || [], u => (prodBy(u[0]) || { cost: 0 }).cost * u[1]));

  /* ---------------- charts (inline SVG) ---------------- */
  const niceStep = span => { const raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
  const short = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(Math.round(v));
  function barChart(labels, series, o){
    o = o || {};
    const W = 640, H = o.h || 230, pl = 44, pr = 10, pt = 12, pb = 26;
    const vals = series.flatMap(s => s.vals);
    let mx = Math.max(0, ...vals), mn = Math.min(0, ...vals);
    const step = niceStep((mx - mn) || 1); mx = Math.ceil(mx / step) * step; mn = Math.floor(mn / step) * step; if (mx === mn) mx = mn + step;
    const y = v => pt + (H - pt - pb) * (1 - (v - mn) / (mx - mn));
    const n = labels.length, gw = (W - pl - pr) / n, bars = series.filter(s => s.type !== 'line'), bw = Math.min(30, gw * 0.78 / Math.max(1, bars.length));
    let g = '';
    for (let v = mn; v <= mx + 1e-9; v += step) g += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text x="${pl - 6}" y="${y(v) + 3}" text-anchor="end">${short(v)}</text>`;
    g += `<line class="ax" x1="${pl}" x2="${W - pr}" y1="${y(0)}" y2="${y(0)}"/>`;
    const every = Math.ceil(n / 12);
    labels.forEach((l, i) => { if (i % every === 0) g += `<text x="${pl + gw * (i + 0.5)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; });
    bars.forEach((s, si) => s.vals.forEach((v, i) => {
      const x = pl + gw * (i + 0.5) - bw * bars.length / 2 + si * bw, y0 = y(0), y1 = y(v);
      g += `<rect x="${x.toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(0.5, Math.abs(y0 - y1)).toFixed(1)}" rx="2" fill="${s.color}"><title>${esc(labels[i])}, ${esc(s.name)}: ${eur0(v)}</title></rect>`;
    }));
    series.filter(s => s.type === 'line').forEach(s => {
      g += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${s.vals.map((v, i) => (pl + gw * (i + 0.5)).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>`;
      s.vals.forEach((v, i) => { g += `<circle cx="${(pl + gw * (i + 0.5)).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3" fill="${s.color}"><title>${esc(labels[i])}, ${esc(s.name)}: ${eur0(v)}</title></circle>`; });
    });
    const sumTxt = series.map(s => s.name + ' total ' + eur0(sum(s.vals))).join(', ');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc((o.label || 'Chart') + '. ' + sumTxt)}">${g}</svg><div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }
  function hbars(items, o){
    o = o || {}; const mx = Math.max(1, ...items.map(i => Math.abs(i.v)));
    if (!items.length) return '<p class="note">Nothing in this period.</p>';
    return `<div class="hbars">${items.map(i => `<div class="hb"><span title="${esc(i.label)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(i.label)}</span><span class="bar" role="img" aria-label="${esc(i.label)} ${eur0(i.v)}"><i style="width:${Math.max(2, Math.abs(i.v) / mx * 100)}%;background:${i.color || ''}"></i></span><span class="v">${o.fmt ? o.fmt(i.v) : eur0(i.v)}</span></div>`).join('')}</div>`;
  }

  /* ---------------- shell: login, routing, delegation ---------------- */
  const ui = { per: { id: 'month' }, invTab: 'inv', invQ: '', invStatus: 'all', stockTab: 'stock', repTab: 'z', zdate: today(), exFmt: 'xero-sales', payShowAll: false };
  let curView = 'overview', pos = null;
  const shell = $('#shell'), login = $('#login');
  function enter(){ login.hidden = true; shell.hidden = false; route(); }
  if (sessionStorage.getItem('sb-dash') === '1') enter();
  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const p = $('#lgPass');
    if (!p.value){ p.setAttribute('aria-invalid', 'true'); $('#lgPass-err').textContent = 'Type any password (demo).'; p.focus(); return; }
    sessionStorage.setItem('sb-dash', '1'); enter();
  });
  const A = {}, CH = {}, R = {};
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const f = A[b.dataset.act]; if (f){ e.preventDefault(); f(b, e); } });
  document.addEventListener('change', e => { const b = e.target.closest('[data-chg]'); if (!b) return; const f = CH[b.dataset.chg]; if (f) f(b, e); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-enter]')){ e.preventDefault(); const f = A[e.target.dataset.enter]; if (f) f(e.target, e); } });
  const rerender = () => R[curView]();
  async function route(focus){
    const key = (location.hash || '#overview').slice(1).split('?')[0];
    curView = VIEWS[key] ? key : 'overview';
    D = await api.snapshot(); D.staff.sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!loadAll()) seedAll();
    payBridge(); syncVouchers(); postRecurring(true);
    $$('.dash-side nav a').forEach(a => { if (a.getAttribute('href') === '#' + curView) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const low = F.prod.filter(p => p.active !== false && p.stock <= p.min).length;
    const q = queue().length;
    const c1 = $('#ctStock'); c1.hidden = !low; c1.textContent = low;
    const c2 = $('#ctPos'); c2.hidden = !q; c2.textContent = q;
    title.textContent = VIEWS[curView]; tools.innerHTML = '';
    document.title = VIEWS[curView] + ' | Botanica finance (Demo)';
    R[curView]();
    if (focus) title.focus();
  }
  window.addEventListener('hashchange', () => { if (!shell.hidden) route(true); });
  A.logout = () => { sessionStorage.removeItem('sb-dash'); location.reload(); };
  A.reset = () => { if (!confirm('Reset all finance demo data (invoices, stock, expenses)? Bookings and clients are not touched.')) return; seedAll(); toast('Finance demo data reset.'); route(); };

  /* ---------------- shared UI bits ---------------- */
  const PRESETS = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['last', 'Last month'], ['d30', '30 days'], ['d60', '60 days'], ['all', 'All data'], ['custom', 'Custom']];
  function perBar(){
    const r = range();
    return `<div class="per-bar" role="group" aria-label="Period">${PRESETS.map(p => `<button class="dbtn sm" data-act="per" data-v="${p[0]}" aria-pressed="${ui.per.id === p[0]}">${p[1]}</button>`).join('')}
      ${ui.per.id === 'custom' ? `<label class="sr" for="perFrom">From</label><input class="dbtn sm" type="date" id="perFrom" data-chg="perdate" value="${r[0]}"><label class="sr" for="perTo">To</label><input class="dbtn sm" type="date" id="perTo" data-chg="perdate" value="${r[1]}">` : ''}
      <span class="dlabel">${U.fmtDate(r[0], { weekday: undefined, year: 'numeric' })} to ${U.fmtDate(r[1], { weekday: undefined, year: 'numeric' })}</span></div>`;
  }
  A.per = b => { ui.per = { id: b.dataset.v }; if (b.dataset.v === 'custom'){ const r = range({ id: 'month' }); ui.per.from = r[0]; ui.per.to = r[1]; } rerender(); };
  CH.perdate = () => { ui.per = { id: 'custom', from: $('#perFrom').value, to: $('#perTo').value }; if (ui.per.from > ui.per.to) ui.per.to = ui.per.from; rerender(); };
  const subtabs = (cur, items, act) => `<div class="subtabs" role="tablist">${items.map(i => `<button role="tab" data-act="${act}" data-v="${i[0]}" aria-selected="${cur === i[0]}">${esc(i[1])}</button>`).join('')}</div>`;
  const kpi = (k, v, s, cls) => `<div class="kpi ${cls || ''}"><div class="k">${k}</div><div class="v ${String(v).length > 9 ? 'sm' : ''}">${v}</div><div class="s">${s || ''}</div></div>`;
  function openModal(html, wide){ modal.className = 'modal fin-modal' + (wide ? ' wide' : ''); modal.innerHTML = html; if (!modal.open) modal.showModal(); }
  A.close = () => modal.close();
  function printHtml(html){
    $('#printArea').innerHTML = html; document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); try { window.print(); } catch (e) {} setTimeout(done, 4000);
  }
  A.print = b => { const el = $(b.dataset.target); if (el) printHtml(el.outerHTML); };
  const dl = (name, text) => api.download(name, '﻿' + text, 'text/csv;charset=utf-8');
  const staffOpts = (cur, none) => sel('', [...(none ? [['', none]] : []), ...D.staff.map(s => [s.id, s.name])], cur).replace('id=""', '');

  /* ---------------- receipts ---------------- */
  function receiptHtml(inv){
    const c = calc(inv), b = F.set.biz, cl = clientBy(inv.cl), cns = F.cn.filter(x => x.inv === inv.id), st = invStatus(inv);
    const vatRows = Object.values(c.vatBy).sort((a, z) => z.rate - a.rate);
    return `<div class="receipt" id="rcpt">
      <h3>${esc(b.name)}</h3>
      <div class="c sm">${esc(b.addr)}<br>Tel ${esc(b.phone)}<br>${b.vatNo ? 'VAT no. ' + esc(b.vatNo) : 'VAT no. (add yours in Finance settings)'}</div>
      <hr>
      <div class="r"><span>${inv.incl === false ? 'VAT invoice' : 'Receipt / VAT invoice'}</span><span><b>${esc(inv.no)}</b></span></div>
      <div class="r"><span>Date</span><span>${U.fmtDate(inv.d, { weekday: 'short', year: 'numeric' })} ${esc(inv.t || '')}</span></div>
      ${cl ? `<div class="r"><span>Client</span><span>${esc(cl.name)}</span></div>` : ''}
      ${inv.st ? `<div class="r"><span>Stylist</span><span>${esc(sname(inv.st))}</span></div>` : ''}
      <hr>
      ${c.lines.map(l => `<div class="r"><span>${l.qty > 1 ? l.qty + ' x ' : ''}${esc(lineName(l))}${l.type !== 'voucher' ? ' <span class="sm">(' + l.rate + '%)</span>' : ''}</span><span>${eur(l.gross)}</span></div>`).join('')}
      ${c.discOnly ? `<div class="r"><span>Discount${inv.disc && inv.disc.kind === 'pct' ? ' ' + inv.disc.val + '%' : ''}${inv.disc && inv.disc.reason ? ' <span class="sm">(' + esc(inv.disc.reason) + ')</span>' : ''}</span><span>-${eur(c.discOnly)}</span></div>` : ''}
      ${c.refCr ? `<div class="r"><span>Referral credit</span><span>-${eur(c.refCr)}</span></div>` : ''}
      <hr>
      ${inv.incl === false ? `<div class="r"><span>Net</span><span>${eur(c.net)}</span></div><div class="r"><span>VAT</span><span>${eur(c.vat)}</span></div>` : ''}
      <div class="r tot"><span>TOTAL</span><span>${eur(c.total)}</span></div>
      ${c.tip ? `<div class="r"><span>Tip</span><span>${eur(c.tip)}</span></div><div class="r"><span>Paid incl. tip</span><span>${eur(c.due)}</span></div>` : ''}
      <hr>
      ${(inv.pay || []).map(p => `<div class="r"><span>${esc(PAYM[p.m] || p.m)}${p.ref ? ' <span class="sm">' + esc(p.ref) + '</span>' : ''}</span><span>${eur(p.a)}</span></div>`).join('')}
      ${vatRows.length ? `<hr><div class="sm"><b>VAT summary</b></div>${vatRows.map(v => `<div class="r sm"><span>${v.rate}% on ${eur(v.net)}</span><span>${eur(v.vat)}</span></div>`).join('')}` : ''}
      ${cns.length ? `<hr>${cns.map(x => `<div class="r sm"><span>Credit note ${esc(x.no)} (${U.fmtDate(x.d)})</span><span>-${eur(x.amount)}</span></div>`).join('')}` : ''}
      ${st !== 'paid' ? `<div class="c"><span class="stamp">${st === 'refunded' ? 'REFUNDED' : 'PART REFUNDED'}</span></div>` : ''}
      <hr><div class="c sm">${esc(F.set.footer)}<br>Demo document: sample data, not a real tax invoice.</div></div>`;
  }
  function creditHtml(cn){
    const inv = F.inv.find(i => i.id === cn.inv), b = F.set.biz, vatRows = {};
    cn.lines.forEach(l => { const o = vatRows[l.rate] = vatRows[l.rate] || { rate: l.rate, net: 0, vat: 0 }; o.net = r2(o.net + l.net); o.vat = r2(o.vat + l.vat); });
    return `<div class="receipt" id="rcpt"><h3>${esc(b.name)}</h3><div class="c sm">${esc(b.addr)}<br>${b.vatNo ? 'VAT no. ' + esc(b.vatNo) : 'VAT no. (add yours in Finance settings)'}</div><hr>
      <div class="r"><span><b>CREDIT NOTE</b></span><span><b>${esc(cn.no)}</b></span></div>
      <div class="r"><span>Date</span><span>${U.fmtDate(cn.d, { weekday: 'short', year: 'numeric' })} ${esc(cn.t || '')}</span></div>
      <div class="r"><span>Against invoice</span><span>${esc(inv ? inv.no : '')}</span></div>
      ${cn.reason ? `<div class="r"><span>Reason</span><span>${esc(cn.reason)}</span></div>` : ''}<hr>
      ${cn.lines.map(l => `<div class="r"><span>${l.qty > 1 ? l.qty + ' x ' : ''}${esc(l.name)}</span><span>-${eur(l.tot)}</span></div>`).join('')}<hr>
      <div class="r tot"><span>REFUNDED</span><span>-${eur(cn.amount)}</span></div>
      <div class="r"><span>Method</span><span>${cn.method === 'credit' ? 'Store credit' : esc(PAYM[cn.method] || cn.method)}</span></div>
      <hr><div class="sm"><b>VAT reversed</b></div>${Object.values(vatRows).map(v => `<div class="r sm"><span>${v.rate}% on ${eur(v.net)}</span><span>-${eur(v.vat)}</span></div>`).join('')}
      <hr><div class="c sm">Demo document: sample data.</div></div>`;
  }
  function showInvoice(id){
    const inv = F.inv.find(i => i.id === id); if (!inv) return;
    const st = invStatus(inv), can = st !== 'refunded' && calc(inv).lines.some(l => l.type !== 'voucher');
    openModal(`<div class="mbody"><h2 id="modalTitle">${esc(inv.no)} ${st !== 'paid' ? pill(st === 'refunded' ? 'refunded' : 'part refunded', st === 'refunded' ? 'ref' : 'part') : ''}</h2>${receiptHtml(inv)}
      <div class="acts"><div>${can ? `<button class="dbtn warn" data-act="refund" data-id="${inv.id}">Refund / credit note</button>` : ''}</div><div><button class="dbtn" data-act="print" data-target="#rcpt">Print / save as PDF</button><button class="dbtn pri" data-act="close">Close</button></div></div></div>`);
  }
  A.view = b => showInvoice(b.dataset.id);
  A.viewcn = b => { const cn = F.cn.find(x => x.id === b.dataset.id); if (cn) openModal(`<div class="mbody"><h2 id="modalTitle">${esc(cn.no)}</h2>${creditHtml(cn)}<div class="acts"><div></div><div><button class="dbtn" data-act="print" data-target="#rcpt">Print / save as PDF</button><button class="dbtn pri" data-act="close">Close</button></div></div></div>`); };
  A.refund = b => {
    const inv = F.inv.find(i => i.id === b.dataset.id), c = calc(inv);
    const rows = c.lines.filter(l => l.type !== 'voucher').map(l => {
      const done = sum(F.cn.filter(x => x.inv === inv.id), x => sum(x.lines.filter(y => y.i === l.i), y => y.qty));
      return { l, left: l.qty - done };
    }).filter(x => x.left > 0);
    openModal(`<form id="rfForm" novalidate><h2 id="modalTitle">Refund on ${esc(inv.no)}</h2>
      <p class="note" style="margin:0">A credit note is numbered ${esc(F.set.cnPrefix + String(F.set.nextCn).padStart(4, '0'))}. The VAT on the refunded lines is reversed in the VAT summary. Discounts are shared back in proportion.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Item</th><th class="num">Qty</th><th class="num">Refund</th></tr></thead><tbody>
      ${rows.map(x => `<tr><td><input type="checkbox" class="rf-on" data-i="${x.l.i}" aria-label="Refund ${esc(lineName(x.l))}"></td><td>${esc(lineName(x.l))}</td><td class="num"><input class="n rf-q" data-i="${x.l.i}" type="number" min="1" max="${x.left}" value="${x.left}" style="width:64px" aria-label="Quantity"></td><td class="num">${eur(x.l.tot / x.l.qty * x.left)}</td></tr>`).join('')}</tbody></table></div>
      <div class="form"><div class="field full"><label for="rfReason">Reason</label><input id="rfReason" placeholder="For example: wrong shade, returned unopened"></div>
      <div class="field"><label for="rfMethod">Refund to</label>${sel('rfMethod', [['card', 'Card'], ['cash', 'Cash'], ['credit', 'Store credit (new voucher balance)']], 'card')}</div>
      <label class="toggle" style="align-self:end"><input type="checkbox" id="rfRestock" checked> Put retail items back in stock</label>
      <div class="form-msg bad" role="alert" hidden id="rfMsg"></div></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button type="submit" class="dbtn pri">Create credit note</button></div></div></form>`);
    $('#rfForm').onsubmit = e => {
      e.preventDefault();
      const picks = $$('.rf-on', modal).filter(c => c.checked).map(c => ({ i: +c.dataset.i, qty: Math.max(1, +$(`.rf-q[data-i="${c.dataset.i}"]`, modal).value || 1) }));
      if (!picks.length){ const m = $('#rfMsg'); m.hidden = false; m.textContent = 'Tick at least one item to refund.'; return; }
      const cn = createCreditNote(inv, picks, $('#rfReason').value.trim(), $('#rfMethod').value, $('#rfRestock').checked);
      if (!cn){ const m = $('#rfMsg'); m.hidden = false; m.textContent = 'Nothing left to refund on those items.'; return; }
      // v7: a card refund on an invoice paid through a gateway goes back through that gateway
      const gp = cn.method === 'card' && BP() ? (inv.pay || []).find(p => p.pid && (BP().getPayment(p.pid) || {}).status !== 'refunded') : null;
      if (gp){ const g = BP().getPayment(gp.pid), amt = Math.min(cn.amount, r2(g.amount - (g.refunded || 0))); BP().refund(gp.pid, amt, cn.no + (cn.reason ? ': ' + cn.reason : ''), { noBridge: true }).then(r => { if (r.status === 'refunded'){ cn.gw = { pid: gp.pid, provider: r.provider, refundId: r.refundId, a: r.amount }; save('cn'); toast(cn.no + ': ' + eur(r.amount) + ' refunded via ' + BP().label(r.provider) + (BP().settings().mode === 'live' ? '.' : ' (test).')); } else toast(cn.no + ' created. Gateway refund failed: ' + r.reason); }).catch(er => toast(cn.no + ' created. Gateway refund failed: ' + er.message)); }
      else toast(cn.no + ' created for ' + eur(cn.amount) + '.');
      route(); A.viewcn({ dataset: { id: cn.id } });
    };
  };

  /* ---------------- overview ---------------- */
  R.overview = () => {
    const t = today(), mo = range({ id: 'month' }), tt = dayTotals(t), s = sumPeriod(mo);
    const low = F.prod.filter(p => p.active !== false && p.stock <= p.min);
    const liab = r2(sum(voucherCodes(), c => c.bal)), deps = r2(sum(F.dep.filter(d => d.status === 'held'), d => d.a));
    const vatDue = r2(s.vat - sum(expInR(mo).filter(e => e.reclaim !== false), expVat));
    const days = []; for (let i = 13; i >= 0; i--){ const d = U.addDays(t, -i); const x = dayTotals(d); days.push({ d, v: x.gross - x.refundTotal }); }
    const q = queue(), openPo = F.po.filter(p => p.status === 'sent');
    const unz = U.addDays(t, -1), needZ = dayTotals(unz).count && !F.z.some(z => z.d === unz);
    tools.innerHTML = `<a class="dbtn pri" href="#pos">Open the till</a><a class="dbtn" href="#reports">Reports</a>`;
    view.innerHTML = `
      <div class="note-box"><b>Demo</b>Sample numbers built from the demo bookings and the real menu prices. VAT rates are editable defaults: confirm with your accountant.</div>
      <div class="kpis k5">
        ${kpi('Takings today', eur0(tt.gross), tt.count + ' sales' + (tt.tips ? ' · tips ' + eur0(tt.tips) : ''))}
        ${kpi('Revenue this month', eur0(s.net), 'net of VAT, after refunds')}
        ${kpi('VAT to pay, this month', eur0(vatDue), 'output minus reclaimable input')}
        ${kpi('Vouchers + deposits owed', eur0(liab + deps), eur0(liab) + ' vouchers · ' + eur0(deps) + ' deposits')}
        ${kpi('Low stock', low.length, low.length ? low.slice(0, 2).map(p => esc(p.name.split(' ').slice(0, 2).join(' '))).join(', ') + (low.length > 2 ? '…' : '') : 'all above minimum', low.length ? 'warn' : '')}
      </div>
      <div class="two">
        <section class="panel"><h2>Takings, last 14 days <small>card + cash + vouchers, after refunds</small></h2>
          ${barChart(days.map(x => U.parseISO(x.d).getDate() + ''), [{ name: 'Takings', color: '#2F4A3A', vals: days.map(x => x.v) }], { h: 200, label: 'Takings, last 14 days' })}</section>
        <div>
          <section class="panel"><h2>Needs attention</h2><div class="tbl-wrap"><table class="tbl"><tbody>
            <tr><td>Ready to check out</td><td class="num">${q.length}</td><td><a class="dbtn sm" href="#pos">Till</a></td></tr>
            <tr><td>Low or out-of-stock items</td><td class="num">${low.length}</td><td><a class="dbtn sm" href="#inventory">Stock</a></td></tr>
            <tr><td>Purchase orders on the way</td><td class="num">${openPo.length}</td><td><a class="dbtn sm" href="#inventory" data-act="goto-po">Orders</a></td></tr>
            <tr><td>Yesterday's Z report</td><td class="num">${needZ ? 'open' : 'done'}</td><td><a class="dbtn sm" href="#reports" data-act="goto-z">Reports</a></td></tr>
            <tr><td>Receipts missing on expenses</td><td class="num">${F.exp.filter(e => !e.receipt && !e.sample && e.d >= mo[0]).length}</td><td><a class="dbtn sm" href="#expenses">Expenses</a></td></tr></tbody></table></div></section>
          <section class="panel"><h2>Revenue by category <small>this month, net</small></h2>${hbars(Object.keys(s.byCat).map(k => ({ label: CAT_NAMES[k] || k, v: s.byCat[k], color: CAT_COL[k] })).sort((a, b) => b.v - a.v))}</section>
        </div>
      </div>`;
  };
  A['goto-po'] = () => { ui.stockTab = 'po'; location.hash = '#inventory'; };
  A['goto-z'] = () => { ui.repTab = 'z'; location.hash = '#reports'; };

  /* ---------------- till / POS ---------------- */
  const newCart = () => ({ bk: '', cl: '', st: '', lines: [], disc: { kind: 'pct', val: 0, reason: '' }, vcode: '', vamt: 0, refOn: false, depOn: false, tip: 0, tipPct: null, pay: [{ m: 'card', a: null }], note: '' });
  function queue(){
    const t = today(), inv = new Set(F.inv.map(i => i.bk).filter(Boolean)), from = U.addDays(t, -7);
    return (D ? D.bookings : []).filter(b => ['arrived', 'done'].includes(b.status) && b.date <= t && b.date >= from && !inv.has(b.id) && b.price != null)
      .sort((a, b) => (a.date + a.start) < (b.date + b.start) ? 1 : -1);
  }
  function loadBooking(id){
    const b = D.bookings.find(x => x.id === id); if (!b) return;
    pos = newCart(); pos.bk = b.id; pos.cl = b.clientId; pos.st = b.staffId;
    const svc = svcBy(b.serviceId); if (svc) pos.lines.push(svcLine(svc, b.price != null ? b.price : svc.price));
    const dep = F.dep.find(d => d.bk === b.id && d.status === 'held'); if (dep) pos.depOn = true;
  }
  function posInvoice(){
    const inv = { id: 'tmp', no: '(new)', d: today(), t: new Date().toTimeString().slice(0, 5), bk: pos.bk, cl: pos.cl, st: pos.st, incl: F.set.inclusive, lines: pos.lines, disc: pos.disc.val > 0 ? pos.disc : null, ref: 0, tip: pos.tip, pay: [] };
    inv.ref = pos.refOn ? clientCredit(pos.cl) : 0;
    return inv;
  }
  function posPlan(){
    const inv = posInvoice(), c = calc(inv);
    let depA = 0, dep = null;
    if (pos.depOn){ dep = F.dep.find(d => d.bk === pos.bk && d.status === 'held'); if (dep) depA = Math.min(dep.a, c.due); }
    const bal = pos.vcode ? vBalance(pos.vcode) : 0;
    const vA = pos.vcode ? Math.min(bal, pos.vamt > 0 ? pos.vamt : bal, r2(c.due - depA)) : 0;
    const rest = r2(c.due - depA - vA);
    const rows = pos.pay.map(p => Object.assign({}, p, { a: p.a == null ? null : p.a }));
    const fixed = sum(rows.filter(p => p.a != null), p => p.a);
    const nullRow = rows.find(p => p.a == null);
    if (nullRow) nullRow.a = Math.max(0, r2(rest - fixed));
    const paid = r2(sum(rows, p => p.a)), diff = r2(paid - rest);
    return { inv, c, dep, depA, vA, rest, rows, paid, diff };
  }
  R.pos = () => {
    if (!pos) pos = newCart();
    const q = queue(), t = today(), pl = posPlan(), c = pl.c;
    tools.innerHTML = `<button class="dbtn pri" data-act="pos-new">+ New sale</button>`;
    const cl = clientBy(pos.cl), credit = pos.cl ? clientCredit(pos.cl) : 0;
    const dep = pos.bk ? F.dep.find(d => d.bk === pos.bk && d.status === 'held') : null;
    const addons = D.services.filter(s => s.price != null && s.active !== false);
    const cashOnly = pl.diff > 0 && pl.rows.length && pl.rows.every((p, i) => p.m === 'cash' || i < pl.rows.length - 1);
    view.innerHTML = `
      <div class="pos-wrap">
        <section class="panel queue-p" style="padding:0"><h2 style="padding:14px 16px 0">Ready to check out <small>${q.length}</small></h2>
          <div class="queue">${q.length ? [['Today', q.filter(b => b.date === t)], ['Earlier this week', q.filter(b => b.date < t)]].filter(g => g[1].length).map(g => `<div class="q-h">${g[0]}</div>${g[1].slice(0, 30).map(b => `<button data-act="pos-pick" data-id="${b.id}" aria-current="${pos.bk === b.id}"><span>${esc((clientBy(b.clientId) || {}).name || 'Walk-in')} <span class="pill st-${b.status}">${b.status}</span></span><small>${b.date !== t ? U.fmtDate(b.date) + ' ' : ''}${b.start} · ${esc((svcBy(b.serviceId) || {}).name || '')} · ${esc(sname(b.staffId))} · ${eur(b.price)}</small></button>`).join('')}`).join('') : '<p class="empty">Everyone has paid. Use "New sale" for retail or a walk-in.</p>'}</div></section>
        <section class="panel"><h2>${pos.bk ? 'Checkout: ' + esc(cl ? cl.name : 'Walk-in') : 'New sale'} <small>${esc(U.fmtDate(t, { weekday: 'long', month: 'long' }))}</small></h2>
          <div class="inline-form"><div class="field"><label for="posCl">Client</label><input id="posCl" list="posClDL" data-chg="pos-client" value="${esc(cl ? cl.name : '')}" placeholder="Walk-in (leave empty)" autocomplete="off"><datalist id="posClDL">${D.clients.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></div>
            <div class="field"><label for="posSt">Stylist (credited with the sale)</label>${sel('posSt', [['', 'Nobody'], ...D.staff.map(s => [s.id, s.name])], pos.st, 'data-chg="pos-staff"')}</div></div>
          <div class="cart-lines">${pos.lines.length ? pos.lines.map((l, i) => `<div class="cart-line"><div>${esc(lineName(l))}<span class="meta">${l.type === 'voucher' ? 'not revenue until redeemed' : (l.rate + '% VAT · ' + esc(CAT_NAMES[lineCat(l)] || lineCat(l)))}</span></div><input type="number" min="1" step="1" value="${l.qty}" data-chg="pos-qty" data-i="${i}" aria-label="Quantity"><input type="number" min="0" step="0.01" value="${l.unit}" data-chg="pos-unit" data-i="${i}" aria-label="Unit price"><button class="x" data-act="pos-del" data-i="${i}" aria-label="Remove ${esc(lineName(l))}">&times;</button></div>`).join('') : '<p class="empty">The basket is empty. Pick a booking on the left or add items below.</p>'}</div>
          <div class="inline-form"><div class="field"><label for="addSvc">Add a service or add-on</label><select id="addSvc" data-chg="pos-addsvc"><option value="">Choose…</option>${D.categories.map(c => `<optgroup label="${esc(c.name)}">${addons.filter(s => s.cat === c.id).map(s => `<option value="${s.id}">${esc(s.name)} · ${eur(s.price)}</option>`).join('')}</optgroup>`).join('')}</select></div>
            <div class="field"><label for="addRet">Add a retail product</label><select id="addRet" data-chg="pos-addret"><option value="">Choose…</option>${F.prod.filter(p => p.type === 'retail' && p.active !== false).map(p => `<option value="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>${esc(p.name)} · ${eur(p.price)} · ${p.stock} in stock</option>`).join('')}</select></div></div>
          <div class="inline-form"><div class="field sm"><label for="gvAmt">Gift voucher €</label><input id="gvAmt" type="number" min="5" step="5" placeholder="50" data-enter="pos-addvoucher"></div><button class="dbtn" data-act="pos-addvoucher">Sell voucher</button>
            <div class="field"><label for="cuName">Custom line</label><input id="cuName" placeholder="Description" data-enter="pos-addcustom"></div><div class="field sm"><label for="cuAmt">Price €</label><input id="cuAmt" type="number" step="0.01" data-enter="pos-addcustom"></div><button class="dbtn" data-act="pos-addcustom">Add</button></div>
          ${dep ? `<p class="note">A deposit of ${eur(dep.a)} is held for this booking.</p>` : ''}
        </section>
        <section class="panel pay"><h2>Payment</h2>
          <div class="inline-form"><div class="field sm"><label for="dKind">Discount</label>${sel('dKind', [['pct', '%'], ['amt', '€']], pos.disc.kind, 'data-chg="pos-disc"')}</div><div class="field sm"><label for="dVal">Amount</label><input id="dVal" type="number" min="0" step="0.5" value="${pos.disc.val || ''}" data-chg="pos-disc"></div><div class="field"><label for="dWhy">Reason</label><input id="dWhy" value="${esc(pos.disc.reason)}" data-chg="pos-disc" placeholder="Optional"></div></div>
          <div class="inline-form"><div class="field"><label for="vCode">Gift voucher code</label><input id="vCode" value="${esc(pos.vcode)}" placeholder="BOT-GIFT-…" data-chg="pos-vcode" autocomplete="off"></div>
            ${pos.vcode ? `<div class="field sm"><label for="vAmt">Use €</label><input id="vAmt" type="number" min="0" step="0.01" value="${pos.vamt || ''}" placeholder="${Math.min(vBalance(pos.vcode), pl.rest + pl.vA)}" data-chg="pos-vamt"></div>` : ''}</div>
          ${pos.vcode ? `<p class="note" style="margin-top:-6px">${vBalance(pos.vcode) > 0 ? 'Balance ' + eur(vBalance(pos.vcode)) + (pl.vA ? ', using ' + eur(pl.vA) : '') : '<span class="neg">Code not found or already used.</span>'}</p>` : ''}
          ${credit > 0 ? `<label class="toggle" style="margin-bottom:8px"><input type="checkbox" data-chg="pos-ref" ${pos.refOn ? 'checked' : ''}> Use referral credit ${eur(credit)} (from the CRM)</label>` : ''}
          ${dep ? `<label class="toggle" style="margin-bottom:8px"><input type="checkbox" data-chg="pos-dep" ${pos.depOn ? 'checked' : ''}> Apply deposit ${eur(dep.a)}</label>` : ''}
          <div class="field"><span class="lbl">Tip</span><div class="quick">${[0, 5, 10, 15].map(p => `<button class="dbtn sm" data-act="pos-tip" data-p="${p}" aria-pressed="${(pos.tipPct === p) || (p === 0 && !pos.tip)}">${p ? p + '%' : 'None'}</button>`).join('')}<input type="number" min="0" step="0.5" value="${pos.tip || ''}" placeholder="€ custom" style="width:92px;min-height:32px" data-chg="pos-tipc" aria-label="Tip amount"></div></div>
          <div class="totals"><div><span>Subtotal</span><span class="m">${eur(c.base)}</span></div>
            ${c.disc ? `<div><span>Discount${c.refCr ? ' + referral' : ''}</span><span class="m">-${eur(c.disc)}</span></div>` : ''}
            <div><span>${F.set.inclusive ? 'Includes VAT' : 'VAT'}</span><span class="m">${eur(c.vat)}</span></div>
            ${c.tip ? `<div><span>Tip</span><span class="m">${eur(c.tip)}</span></div>` : ''}
            <div class="big"><span>To pay</span><span>${eur(c.due)}</span></div>
            ${pl.depA ? `<div><span>Deposit applied</span><span class="m">-${eur(pl.depA)}</span></div>` : ''}${pl.vA ? `<div><span>Voucher</span><span class="m">-${eur(pl.vA)}</span></div>` : ''}</div>
          <div style="margin:12px 0 4px"><span class="lbl" style="font-family:var(--tight);font-weight:600;font-size:13px">Pay by</span></div>
          ${pl.rows.map((p, i) => `<div class="pay-row">${sel('pm' + i, payOpts(pos.pay[i]), p.m, `data-chg="pos-pm" data-i="${i}"`)}<input type="number" min="0" step="0.01" value="${pos.pay[i].a == null ? p.a : pos.pay[i].a}" data-chg="pos-pa" data-i="${i}" aria-label="Amount"><button class="dbtn sm" data-act="pos-delpay" data-i="${i}" aria-label="Remove payment" ${pl.rows.length < 2 ? 'disabled' : ''}>&times;</button></div>`).join('')}
          <button class="dbtn sm" data-act="pos-addpay">+ Split payment</button>
          <p class="note" id="payNote" style="margin:10px 0 0">${pl.diff < -0.005 ? '<span class="neg">Still to pay ' + eur(-pl.diff) + '.</span>' : pl.diff > 0.005 ? (cashOnly ? 'Change to give: ' + eur(pl.diff) : '<span class="neg">Over by ' + eur(pl.diff) + '.</span>') : 'Fully paid.'}</p>
          <button class="dbtn pri" style="width:100%;justify-content:center;margin-top:12px;min-height:46px" data-act="pos-complete" ${pos.lines.length ? '' : 'disabled'}>Complete sale · ${eur(c.due)}</button>
        </section>
      </div>`;
  };
  A['pos-new'] = () => { pos = newCart(); rerender(); };
  A['pos-pick'] = b => { loadBooking(b.dataset.id); rerender(); };
  A['pos-del'] = b => { pos.lines.splice(+b.dataset.i, 1); rerender(); };
  A['pos-addpay'] = () => { if (!pos.pay.some(p => p.a == null)) pos.pay[0].a = null; pos.pay.push({ m: 'cash', a: 0 }); rerender(); };
  A['pos-delpay'] = b => { pos.pay.splice(+b.dataset.i, 1); if (!pos.pay.some(p => p.a == null)) pos.pay[0].a = null; rerender(); };
  A['pos-tip'] = b => { const p = +b.dataset.p; pos.tipPct = p; pos.tip = r2(posInvoiceTotal() * p / 100); rerender(); };
  const posInvoiceTotal = () => { const i = posInvoice(); i.tip = 0; return calc(i).total; };
  A['pos-addvoucher'] = () => { const a = num($('#gvAmt').value); if (a < 5){ toast('Enter a voucher amount of at least €5.'); return; } pos.lines.push({ type: 'voucher', ref: 'NEW', name: 'Gift voucher', qty: 1, unit: a, vat: 'zero', rate: 0 }); rerender(); };
  A['pos-addcustom'] = () => { const n = $('#cuName').value.trim(), a = num($('#cuAmt').value); if (!n || !a){ toast('Add a description and a price.'); return; } pos.lines.push(mkLine('custom', 'custom', a, vatOn(today()), { name: n, cat: 'addons' })); rerender(); };
  CH['pos-client'] = b => { const c = D.clients.find(x => x.name.toLowerCase() === b.value.trim().toLowerCase()); pos.cl = c ? c.id : ''; pos.refOn = false; rerender(); };
  CH['pos-staff'] = b => { pos.st = b.value; };
  CH['pos-qty'] = b => { pos.lines[+b.dataset.i].qty = Math.max(1, Math.round(num(b.value))); rerender(); };
  CH['pos-unit'] = b => { pos.lines[+b.dataset.i].unit = Math.max(0, num(b.value)); rerender(); };
  CH['pos-addsvc'] = b => { const s = svcBy(b.value), q = s && window.BotanicaPricing && BotanicaPricing.quote(s.id, { staffId: pos.st, clientId: pos.cl, date: today(), time: new Date().toTimeString().slice(0, 5) }); if (s) pos.lines.push(svcLine(s, q && q.final != null ? q.final : s.price)); rerender(); };
  CH['pos-addret'] = b => { const p = prodBy(b.value); if (p){ const ex = pos.lines.find(l => l.type === 'retail' && l.ref === p.id); if (ex) ex.qty = Math.min(p.stock, ex.qty + 1); else pos.lines.push(retLine(p)); } rerender(); };
  CH['pos-disc'] = () => { pos.disc = { kind: $('#dKind').value, val: Math.max(0, num($('#dVal').value)), reason: $('#dWhy').value.trim() }; rerender(); };
  CH['pos-vcode'] = b => { pos.vcode = b.value.trim().toUpperCase(); pos.vamt = 0; rerender(); };
  CH['pos-vamt'] = b => { pos.vamt = Math.max(0, num(b.value)); rerender(); };
  CH['pos-ref'] = b => { pos.refOn = b.checked; rerender(); };
  CH['pos-dep'] = b => { pos.depOn = b.checked; rerender(); };
  CH['pos-tipc'] = b => { pos.tip = Math.max(0, num(b.value)); pos.tipPct = null; rerender(); };
  CH['pos-pm'] = b => { pos.pay[+b.dataset.i].m = b.value; rerender(); };
  CH['pos-pa'] = b => { pos.pay[+b.dataset.i].a = Math.max(0, num(b.value)); if (pos.pay.length > 1 && !pos.pay.some(p => p.a == null)){ const k = pos.pay.map((p, j) => j).reverse().find(j => j !== +b.dataset.i); pos.pay[k].a = null; } rerender(); };
  A['pos-complete'] = () => {
    if (!pos.lines.length) return;
    const pl = posPlan(), c = pl.c;
    if (pl.diff < -0.005){ toast('The payments add up to ' + eur(pl.paid + pl.depA + pl.vA) + ', ' + eur(-pl.diff) + ' short.'); return; }
    let change = 0;
    const rows = pl.rows.map(p => Object.assign({}, p));
    if (rows.some(p => (p.m === 'gw' || p.m === 'link') && p.a > 0)){ gwPay(pl); return; }
    if (pl.diff > 0.005){
      const cash = rows.filter(p => p.m === 'cash');
      if (!cash.length || sum(cash, p => p.a) < pl.diff){ toast('Payments are ' + eur(pl.diff) + ' over the total. Reduce them.'); return; }
      change = pl.diff; let left = change; cash.reverse().forEach(p => { const d = Math.min(p.a, left); p.a = r2(p.a - d); left = r2(left - d); });
    }
    const pay = rows.filter(p => p.a > 0);
    if (pl.vA > 0) pay.unshift({ m: 'voucher', a: pl.vA, ref: pos.vcode });
    if (pl.depA > 0) pay.unshift({ m: 'deposit', a: pl.depA });
    const inv = newInvoice({ d: today(), t: new Date().toTimeString().slice(0, 5), bk: pos.bk, cl: pos.cl, st: pos.st, lines: pos.lines.map(l => Object.assign({}, l)), disc: pos.disc.val > 0 ? pos.disc : null, ref: pos.refOn ? clientCredit(pos.cl) : 0, tip: pos.tip, pay });
    // voucher sales: create the codes now
    inv.lines.forEach(l => {
      if (l.type === 'voucher' && l.ref === 'NEW'){
        const code = 'BOT-GIFT-' + Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
        l.ref = code; l.name = 'Gift voucher ' + code;
        F.vl.push({ id: U.uid('vl'), d: inv.d, code, type: 'sold', a: l.unit * l.qty, inv: inv.id, note: 'Sold at the till' });
        api.insert('vouchers', { code, amount: l.unit * l.qty, status: 'active', note: 'Sold at the till (' + inv.no + ')', created: inv.d }).catch(() => {});
      }
    });
    const cc = calc(inv);
    if (pl.vA > 0){ F.vl.push({ id: U.uid('vl'), d: inv.d, code: pos.vcode, type: 'redeemed', a: pl.vA, inv: inv.id, note: 'Redeemed at the till' }); const dv = D.vouchers.find(v => v.code === pos.vcode); if (dv && vBalance(pos.vcode) <= 0.005) api.update('vouchers', dv.id, { status: 'redeemed' }).catch(() => {}); }
    if (pl.depA > 0 && pl.dep){ pl.dep.status = 'applied'; pl.dep.inv = inv.id; save('dep'); }
    if (cc.refCr > 0) F.refUsed.push({ id: U.uid('ru'), cl: pos.cl, a: cc.refCr, inv: inv.id, d: inv.d });
    // stock: retail units and back-bar usage per service
    const use = {};
    inv.lines.forEach(l => {
      if (l.type === 'retail'){ const p = prodBy(l.ref); if (p) use[p.id] = (use[p.id] || 0) + l.qty; }
      else if (l.type === 'svc'){ (F.use[lineCat(l)] || []).forEach(u => { use[u[0]] = (use[u[0]] || 0) + u[1] * l.qty; }); }
    });
    Object.keys(use).forEach(id => { const p = prodBy(id); if (!p) return; const q = Math.round(use[id] * 100) / 100; p.stock = Math.round((p.stock - q) * 100) / 100; F.mv.push({ id: U.uid('mv'), d: inv.d, p: id, q: -q, type: p.type === 'retail' ? 'sale' : 'usage', note: inv.no }); });
    F.inv.push(inv);
    save('inv', 'vl', 'refUsed', 'prod', 'mv', 'set');
    if (BP()) pay.filter(p => p.pid).forEach(p => BP().attach(p.pid, { invoiceId: inv.id, invoiceNo: inv.no, clientId: inv.cl || '' }));
    if (pos.bk){ const b = D.bookings.find(x => x.id === pos.bk); if (b && b.status !== 'done') api.update('bookings', b.id, { status: 'done' }).catch(() => {}); }
    pos = newCart();
    toast('Sale ' + inv.no + ' saved' + (change ? '. Change: ' + eur(change) : '.'));
    route().then(() => showInvoice(inv.id));
  };

  /* ---------------- v7 payments bridge (BotanicaPay, assets/pay.js) ---------------- */
  // Till methods: "Card via {gateway}" runs BotanicaPay.checkout; "Send payment link" makes a link and completes the sale when it is paid.
  function payOpts(p){
    const o = [['card', 'Card'], ['cash', 'Cash']], P = BP(); if (!P) return o;
    if (p && p.pid) return [['card', 'Card via ' + P.label(p.gw) + ' (paid)']];
    const g = P.pickProvider('service');
    if (g !== 'manual') o.push(['gw', 'Card via ' + P.label(g)]);
    o.push(['link', 'Send payment link']);
    return o;
  }
  async function gwPay(pl){
    const P = BP(); if (!P){ toast('Payments module is still loading. Try again in a second.'); return; }
    const cl = clientBy(pos.cl), bk = D.bookings.find(b => b.id === pos.bk), desc = bk ? 'Till: ' + ((svcBy(bk.serviceId) || {}).name || 'sale') : 'Till sale';
    for (let i = 0; i < pl.rows.length; i++){
      const row = pl.rows[i]; if (!(row.a > 0) || (row.m !== 'gw' && row.m !== 'link')) continue;
      if (row.m === 'gw'){
        const r = await P.checkout({ purpose: 'service', amount: row.a, clientId: pos.cl || '', clientName: cl ? cl.name : '', bookingId: pos.bk || '', description: desc });
        if (r.status !== 'paid'){ toast('Card payment not completed' + (r.reason ? ' (' + r.reason + ')' : '') + '. Nothing was saved.'); return; }
        pos.pay[i] = { m: 'card', a: row.a, gw: r.provider, pid: r.paymentId, ref: r.ref };
      } else {
        const l = await P.paymentLink({ amount: row.a, description: desc + (cl ? ' for ' + cl.name : ''), clientId: pos.cl || '', clientName: cl ? cl.name : '', bookingId: pos.bk || '', expiresDays: 2 });
        const paid = await waitLink(l);
        if (!paid) return;
        const p = P.getPayment(paid.paymentId) || {};
        pos.pay[i] = { m: 'card', a: row.a, gw: p.provider || 'link', pid: paid.paymentId, ref: p.ref || '' };
      }
    }
    A['pos-complete']();
  }
  function waitLink(l){
    const P = BP();
    return new Promise(res => {
      const txt = 'Salon Botanica: ' + l.description + ', ' + eur(l.amount) + '. Pay securely here: ' + l.url;
      openModal(`<div class="mbody"><h2 id="modalTitle">Payment link ${eur(l.amount)}</h2>
        <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start">${P.qrSvg(l.url, 160)}<div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px"><div style="font-family:var(--mono);font-size:13px;word-break:break-all;background:#fff;border:1px solid var(--line);border-radius:4px;padding:8px">${esc(l.url)}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="dbtn sm pri" type="button" id="gwCopy">Copy link</button><a class="dbtn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">Open WhatsApp</a><a class="dbtn sm" href="mailto:?subject=${encodeURIComponent('Payment to Salon Botanica')}&body=${encodeURIComponent(txt)}">Open email</a></div>
        <p class="note" id="gwState" role="status" style="margin:0">Waiting for the client to pay. Keep this open: the sale completes when the link is paid. Nothing is sent by the app.</p></div></div>
        <div class="acts"><div><button class="dbtn" type="button" id="gwSim">Client pays now (demo)</button></div><div><button class="dbtn" type="button" id="gwCancel">Cancel link</button></div></div></div>`);
      let fin = false;
      const t = setInterval(() => check(), 1500);
      const end = v => { if (fin) return; fin = true; clearInterval(t); modal.removeEventListener('close', onClose); if (modal.open) modal.close(); res(v); };
      const check = () => { const x = P.getLink(l.code); if (x && x.status === 'paid') end(x); };
      const onClose = () => { if (!fin){ fin = true; clearInterval(t); toast('Link ' + l.code + ' stays open, but the sale was not saved. Take it again when paid.'); res(null); } };
      modal.addEventListener('close', onClose);
      $('#gwCopy').onclick = async () => { try { await navigator.clipboard.writeText(l.url); $('#gwState').textContent = 'Link copied. Waiting for the client to pay.'; } catch (e) { $('#gwState').textContent = 'Select the link and copy it.'; } };
      $('#gwSim').onclick = async () => { const r = await P.payLink(l.code); if (r.status === 'paid') check(); else $('#gwState').textContent = 'Not paid (' + (r.reason || 'failed') + '). Still waiting.'; };
      $('#gwCancel').onclick = () => { P.cancelLink(l.code); end(null); toast('Link cancelled. Nothing was saved.'); };
    });
  }
  // Events from pay.js: online deposits, online voucher sales, refunds made on payments.html
  function payBridge(){
    const P = BP(); if (!P) return;
    const evs = P.takeBridge(); if (!evs.length) return;
    let ch = false;
    evs.forEach(ev => {
      if (ev.type === 'deposit' && !F.dep.some(d => d.pid === ev.paymentId)){
        const b = (D.bookings || []).find(x => x.id === ev.bookingId);
        F.dep.push({ id: U.uid('dp'), d: ev.d || today(), bk: ev.bookingId, cl: ev.clientId || (b && b.clientId) || '', a: r2(ev.amount), m: 'card', status: 'held', note: 'Paid online via ' + P.label(ev.provider) + ' (' + ev.ref + ')', pid: ev.paymentId }); ch = true;
      } else if (ev.type === 'voucher' && F.vl.some(e => e.code === ev.code && e.type === 'sold' && !e.pid)){
        const e = F.vl.find(x => x.code === ev.code && x.type === 'sold'); e.note = 'Sold online via ' + P.label(ev.provider) + ' (' + ev.ref + ')'; e.pid = ev.paymentId; ch = true;
      } else if (ev.type === 'voucher' && !F.vl.some(e => e.code === ev.code)){
        F.vl.push({ id: U.uid('vl'), d: ev.d || today(), code: ev.code, type: 'sold', a: r2(ev.amount), note: 'Sold online via ' + P.label(ev.provider) + ' (' + ev.ref + ')', pid: ev.paymentId }); ch = true;
      } else if (ev.type === 'refund'){
        if (ev.invoiceId){ const inv = F.inv.find(i => i.id === ev.invoiceId); if (inv && !F.cn.some(c => c.gwRef === ev.id)){ const cn = creditNoteForAmount(inv, ev.amount, 'Gateway refund ' + ev.ref + (ev.reason ? ': ' + ev.reason : '')); if (cn){ cn.gwRef = ev.id; cn.gw = { pid: ev.paymentId, provider: ev.provider, a: ev.amount }; ch = true; } } }
        else if (ev.purpose === 'deposit'){ const d = F.dep.find(x => x.pid === ev.paymentId) || F.dep.find(x => x.bk === ev.bookingId && x.status === 'held'); if (d && d.status === 'held'){ d.status = 'refunded'; d.note = (d.note ? d.note + '. ' : '') + 'Refunded via ' + P.label(ev.provider); ch = true; } }
        else if (ev.purpose === 'voucher' && ev.voucherCode){ const bal = vBalance(ev.voucherCode), a = Math.min(bal, r2(ev.amount)); if (a > 0){ F.vl.push({ id: U.uid('vl'), d: ev.d || today(), code: ev.voucherCode, type: 'void', a, note: 'Refunded via ' + P.label(ev.provider) + ' (' + ev.ref + ')' }); ch = true; const dv = D.vouchers.find(v => v.code === ev.voucherCode); if (dv && bal - a <= 0.005) api.update('vouchers', dv.id, { status: 'void' }).catch(() => {}); } }
      }
    });
    if (ch) save('dep', 'vl', 'cn', 'set');
  }
  // Credit note for an amount (gateway refunds): every refundable line is credited in the same proportion.
  function creditNoteForAmount(inv, amount, reason){
    const c = calc(inv), refundable = r2(sum(c.lines.filter(l => l.type !== 'voucher'), l => l.tot) - refunded(inv));
    if (refundable <= 0.005) return null;
    const f = Math.min(1, amount / refundable), lines = [];
    c.lines.forEach(l => {
      if (l.type === 'voucher') return;
      const done = sum(F.cn.filter(x => x.inv === inv.id), x => sum(x.lines.filter(y => y.i === l.i), y => y.qty));
      const left = l.qty - done; if (left <= 0.0005) return;
      const q = Math.round(left * f * 1000) / 1000, k = q / l.qty;
      lines.push({ i: l.i, qty: q, type: l.type, ref: l.ref, name: lineName(l), cat: lineCat(l), st: l.st || inv.st, rate: l.rate, net: r2(l.net * k), vat: r2(l.vat * k), tot: r2(l.tot * k) });
    });
    if (!lines.length) return null;
    const cn = { id: U.uid('cn'), no: F.set.cnPrefix + String(F.set.nextCn++).padStart(4, '0'), inv: inv.id, d: today(), t: new Date().toTimeString().slice(0, 5), reason: reason || '', method: 'card', lines, amount: r2(sum(lines, l => l.tot)), restock: false };
    F.cn.push(cn);
    return cn;
  }

  /* ---------------- invoices ---------------- */
  R.invoices = () => {
    const r = range(), q = ui.invQ.trim().toLowerCase();
    tools.innerHTML = `<button class="dbtn" data-act="csv-inv">Export CSV</button>`;
    let html = perBar() + subtabs(ui.invTab, [['inv', 'Invoices'], ['cn', 'Credit notes']], 'invtab');
    if (ui.invTab === 'inv'){
      let rows = F.inv.filter(i => inR(i.d, r)).sort((a, b) => (a.d + a.t) < (b.d + b.t) ? 1 : -1);
      rows = rows.filter(i => (ui.invStatus === 'all' || invStatus(i) === ui.invStatus) && (!q || (i.no + ' ' + ((clientBy(i.cl) || {}).name || '') + ' ' + sname(i.st)).toLowerCase().includes(q)));
      const tot = sum(rows, i => calc(i).due);
      html += `<div class="inline-form"><div class="field"><label for="invQ">Search</label><input id="invQ" type="search" value="${esc(ui.invQ)}" placeholder="Invoice number, client or stylist" data-chg="invq"></div><div class="field sm"><label for="invS">Status</label>${sel('invS', [['all', 'All'], ['paid', 'Paid'], ['part-refunded', 'Part refunded'], ['refunded', 'Refunded']], ui.invStatus, 'data-chg="invs"')}</div></div>
        <div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>No.</th><th>Date</th><th>Client</th><th class="hide-m">Stylist</th><th class="hide-m">Paid by</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>
        ${rows.slice(0, 150).map(i => { const st = invStatus(i), c = calc(i); return `<tr><td><button class="lnk" data-act="view" data-id="${i.id}">${esc(i.no)}</button></td><td>${U.fmtDate(i.d)} <span class="note">${esc(i.t || '')}</span></td><td>${esc((clientBy(i.cl) || {}).name || 'Walk-in')}</td><td class="hide-m">${esc(sname(i.st))}</td><td class="hide-m">${esc([...new Set((i.pay || []).map(p => PAYM[p.m] || p.m))].join(' + '))}</td><td class="num">${eur(c.due)}</td><td>${st === 'paid' ? pill('paid', 'ok') : pill(st === 'refunded' ? 'refunded' : 'part refunded', st === 'refunded' ? 'ref' : 'part')}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No invoices in this period.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="5">${rows.length} invoices${rows.length > 150 ? ' (first 150 shown)' : ''}</td><td class="num">${eur(tot)}</td><td></td></tr></tfoot></table></div></div>`;
    } else {
      const rows = F.cn.filter(c => inR(c.d, r)).sort((a, b) => a.d < b.d ? 1 : -1);
      html += `<div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>No.</th><th>Date</th><th>Against</th><th class="hide-m">Reason</th><th>To</th><th class="num">Refund</th></tr></thead><tbody>
        ${rows.map(c => { const i = F.inv.find(x => x.id === c.inv); return `<tr><td><button class="lnk" data-act="viewcn" data-id="${c.id}">${esc(c.no)}</button></td><td>${U.fmtDate(c.d)}</td><td>${i ? `<button class="lnk" data-act="view" data-id="${i.id}">${esc(i.no)}</button>` : ''}</td><td class="hide-m">${esc(c.reason)}</td><td>${c.method === 'credit' ? 'Store credit' : esc(PAYM[c.method] || c.method)}</td><td class="num">-${eur(c.amount)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No credit notes in this period.</td></tr>'}</tbody></table></div></div>`;
    }
    view.innerHTML = html;
  };
  A.invtab = b => { ui.invTab = b.dataset.v; rerender(); };
  CH.invq = b => { ui.invQ = b.value; rerender(); const i = $('#invQ'); if (i){ i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
  CH.invs = b => { ui.invStatus = b.value; rerender(); };
  A['csv-inv'] = () => {
    const r = range(), rows = F.inv.filter(i => inR(i.d, r));
    dl('invoices-' + r[0] + '-' + r[1] + '.csv', invCsv(rows, [['Invoice', i => i.no], ['Date', i => i.d], ['Time', i => i.t], ['Client', i => (clientBy(i.cl) || {}).name || ''], ['Stylist', i => sname(i.st)], ['Net', i => calc(i).net], ['VAT', i => calc(i).vat], ['Total', i => calc(i).total], ['Tip', i => calc(i).tip], ['Paid by', i => (i.pay || []).map(p => p.m + ' ' + p.a).join('; ')], ['Refunded', i => refunded(i)], ['Status', i => invStatus(i)]]));
  };

  /* ---------------- VAT ---------------- */
  function vatSummary(r){
    const s = sumPeriod(r), out = Object.values(s.vatBy).sort((a, b) => b.rate - a.rate);
    const inp = {}; expInR(r).filter(e => e.reclaim !== false).forEach(e => { const rt = rateOf(e.vat), o = inp[rt] = inp[rt] || { rate: rt, net: 0, vat: 0 }; o.net = r2(o.net + expNet(e)); o.vat = r2(o.vat + expVat(e)); });
    const inn = Object.values(inp).sort((a, b) => b.rate - a.rate);
    const o = r2(sum(out, x => x.vat)), i = r2(sum(inn, x => x.vat));
    return { out, inn, o, i, pay: r2(o - i), s };
  }
  R.vat = () => {
    const r = range(), v = vatSummary(r);
    tools.innerHTML = `<button class="dbtn" data-act="csv-vat">Export CSV</button>`;
    const months = monthsBetween(r[0], r[1]);
    view.innerHTML = perBar() + `
      <div class="note-box"><b>Check</b>Rates are editable defaults (Finance settings), not legal advice. Confirm the rate for each item and your filing period with your accountant. Gift vouchers are kept as a liability and VAT is counted when they are spent; ask your accountant if that fits your vouchers.</div>
      <div class="kpis"><div class="kpi"><div class="k">VAT on sales</div><div class="v">${eur0(v.o)}</div><div class="s">output, after credit notes</div></div>
        <div class="kpi"><div class="k">VAT on purchases</div><div class="v">${eur0(v.i)}</div><div class="s">from expenses marked reclaimable</div></div>
        <div class="kpi ${v.pay > 0 ? 'warn' : ''}"><div class="k">${v.pay >= 0 ? 'VAT to pay' : 'VAT to reclaim'}</div><div class="v">${eur0(Math.abs(v.pay))}</div><div class="s">output minus input</div></div>
        <div class="kpi"><div class="k">Net sales</div><div class="v">${eur0(v.s.net)}</div><div class="s">${eur0(v.s.gross)} including VAT</div></div></div>
      <div class="grid2"><section class="panel"><h2>VAT on sales <small>by rate</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rate</th><th class="num">Net sales</th><th class="num">VAT</th><th class="num">Gross</th></tr></thead><tbody>
        ${v.out.map(x => `<tr><td>${esc(rateName(x.rate))}</td><td class="num">${eur(x.net)}</td><td class="num">${eur(x.vat)}</td><td class="num">${eur(x.net + x.vat)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No sales in this period.</td></tr>'}</tbody>
        <tfoot><tr><td>Total</td><td class="num">${eur(sum(v.out, x => x.net))}</td><td class="num">${eur(v.o)}</td><td class="num">${eur(sum(v.out, x => x.net + x.vat))}</td></tr></tfoot></table></div></section>
      <section class="panel"><h2>VAT on purchases <small>reclaimable expenses</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rate</th><th class="num">Net</th><th class="num">VAT</th></tr></thead><tbody>
        ${v.inn.map(x => `<tr><td>${esc(rateName(x.rate))}</td><td class="num">${eur(x.net)}</td><td class="num">${eur(x.vat)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No reclaimable expenses.</td></tr>'}</tbody>
        <tfoot><tr><td>Total</td><td class="num">${eur(sum(v.inn, x => x.net))}</td><td class="num">${eur(v.i)}</td></tr></tfoot></table></div></section></div>
      <section class="panel"><h2>Month by month <small>output − input = payable</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th class="num">Net sales</th><th class="num">Output VAT</th><th class="num">Input VAT</th><th class="num">Payable</th></tr></thead><tbody>
        ${months.map(k => { const mr = [monthStart(k) < r[0] ? r[0] : monthStart(k), monthEnd(k) > r[1] ? r[1] : monthEnd(k)], m = vatSummary(mr); return `<tr><td>${monthLabel(k)}</td><td class="num">${eur(m.s.net)}</td><td class="num">${eur(m.o)}</td><td class="num">${eur(m.i)}</td><td class="num">${eur(m.pay)}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  };
  A['csv-vat'] = () => { const r = range(), v = vatSummary(r), rows = [...v.out.map(x => ({ t: 'Sales (output)', rate: x.rate, net: x.net, vat: x.vat })), ...v.inn.map(x => ({ t: 'Purchases (input)', rate: x.rate, net: x.net, vat: x.vat }))]; dl('vat-' + r[0] + '-' + r[1] + '.csv', invCsv(rows, [['Type', x => x.t], ['Rate %', x => x.rate], ['Net', x => x.net], ['VAT', x => x.vat]]) + '\r\n' + 'Net VAT payable,,,' + v.pay); };

  /* ---------------- stock & suppliers ---------------- */
  const stockState = p => p.stock <= 0 ? ['out of stock', 'out'] : p.stock <= p.min ? ['low', 'low'] : ['ok', 'ok'];
  const marginOf = p => { if (p.type !== 'retail' || !p.price) return null; const net = F.set.inclusive ? p.price / (1 + rateOf(F.set.retailVat) / 100) : p.price; return Math.round((net - p.cost) / net * 100); };
  R.inventory = () => {
    const tab = ui.stockTab;
    tools.innerHTML = tab === 'stock' ? `<button class="dbtn pri" data-act="prod-edit" data-id="">+ New product</button><button class="dbtn" data-act="reorder">Draft orders for low stock</button><button class="dbtn" data-act="csv-stock">Export CSV</button>`
      : tab === 'po' ? `<button class="dbtn pri" data-act="po-new">+ New purchase order</button>` : tab === 'sup' ? `<button class="dbtn pri" data-act="sup-edit" data-id="">+ New supplier</button>` : '';
    let html = subtabs(tab, [['stock', 'Stock levels'], ['usage', 'Usage per service'], ['sup', 'Suppliers'], ['po', 'Purchase orders']], 'stab');
    if (tab === 'stock'){
      const grp = (type, name) => {
        const rows = F.prod.filter(p => p.type === type && p.active !== false);
        return `<section class="panel"><h2>${name} <small>${rows.length} items · stock value at cost ${eur0(sum(rows, p => p.stock * p.cost))}</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th class="num">In stock</th><th class="num">Minimum</th><th class="num">Cost</th>${type === 'retail' ? '<th class="num">Price</th><th class="num hide-m">Margin</th>' : ''}<th class="hide-m">Supplier</th><th>Status</th><th></th></tr></thead><tbody>
        ${rows.map(p => { const st = stockState(p), mg = marginOf(p); return `<tr><td>${esc(p.name)}${p.sample ? ' <span class="note">(sample)</span>' : ''}</td><td class="num"><button class="lnk" data-act="stock-adj" data-id="${p.id}" aria-label="Adjust stock for ${esc(p.name)}">${p.stock} ${esc(p.unit)}</button></td><td class="num">${p.min}</td><td class="num">${eur(p.cost)}</td>${type === 'retail' ? `<td class="num">${eur(p.price)}</td><td class="num hide-m">${mg == null ? '' : mg + '%'}</td>` : ''}<td class="hide-m">${esc((supBy(p.sup) || {}).name || '')}</td><td>${pill(st[0], st[1])}</td><td><button class="dbtn sm" data-act="prod-edit" data-id="${p.id}">Edit</button></td></tr>`; }).join('')}</tbody></table></div></section>`;
      };
      html += `<div class="note-box"><b>Sample</b>Product names are generic and every price and cost is a placeholder: the salon has not shared its retail range or supplier prices.</div>` + grp('retail', 'Retail products') + grp('backbar', 'Back-bar (used in services)');
      const mv = F.mv.slice().sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 12);
      html += `<section class="panel"><h2>Latest stock movements</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Item</th><th class="num">Change</th><th>Type</th><th class="hide-m">Note</th></tr></thead><tbody>${mv.map(m => `<tr><td>${U.fmtDate(m.d)}</td><td>${esc((prodBy(m.p) || {}).name || m.p)}</td><td class="num ${m.q < 0 ? 'neg' : 'pos'}">${m.q > 0 ? '+' : ''}${m.q}</td><td>${esc(m.type)}</td><td class="hide-m">${esc(m.note || '')}</td></tr>`).join('')}</tbody></table></div></section>`;
    } else if (tab === 'usage'){
      html += `<p class="note" style="margin-top:0">When a sale is completed at the till, these quantities come off the back-bar stock for every service in that category. Edit them to match what your stylists really use.</p>`;
      html += D.categories.map(c => {
        const rows = F.use[c.id] || [], svcs = D.services.filter(s => s.cat === c.id && s.price != null && s.bookable !== false), avg = svcs.length ? sum(svcs, s => s.price) / svcs.length : 0;
        const avgNet = F.set.inclusive ? avg / (1 + rateOf(vatOn(today())) / 100) : avg, cost = useCost(c.id);
        return `<section class="panel"><h2>${esc(c.name)} <small>est. product cost ${eur(cost)} per service${avgNet ? ' · ' + (cost / avgNet * 100).toFixed(1) + '% of an average ' + eur0(avgNet) + ' net price' : ''}</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Back-bar item</th><th class="num">Per service</th><th class="num">Cost</th><th></th></tr></thead><tbody>
          ${rows.map((u, i) => { const p = prodBy(u[0]) || { name: u[0], unit: '', cost: 0 }; return `<tr><td>${esc(p.name)}</td><td class="num"><input class="n" type="number" step="0.01" min="0" value="${u[1]}" data-chg="use-q" data-c="${c.id}" data-i="${i}" aria-label="Quantity of ${esc(p.name)}"> ${esc(p.unit)}</td><td class="num">${eur(p.cost * u[1])}</td><td><button class="dbtn sm" data-act="use-del" data-c="${c.id}" data-i="${i}" aria-label="Remove ${esc(p.name)}">&times;</button></td></tr>`; }).join('')}
          <tr><td colspan="4">${sel('', [['', 'Add an item…'], ...F.prod.filter(p => p.type === 'backbar').map(p => [p.id, p.name])], '').replace('<select id=""', `<select data-chg="use-add" data-c="${c.id}" aria-label="Add item to ${esc(c.name)}"`)}</td></tr></tbody></table></div></section>`;
      }).join('');
    } else if (tab === 'sup'){
      html += `<section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Supplier</th><th class="hide-m">Contact</th><th class="hide-m">Email</th><th>Terms</th><th class="num">Items</th><th></th></tr></thead><tbody>
        ${F.sup.map(s => `<tr><td>${esc(s.name)}</td><td class="hide-m">${esc(s.contact || '')}</td><td class="hide-m">${esc(s.email || '')}</td><td>${esc(s.terms || '')}</td><td class="num">${F.prod.filter(p => p.sup === s.id).length}</td><td><button class="dbtn sm" data-act="sup-edit" data-id="${s.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>
        <p class="note">Supplier names are placeholders. Add the real contact and email: orders are never sent from this demo, you copy the order text into your own email.</p></section>`;
    } else {
      const rows = F.po.slice().sort((a, b) => a.date < b.date ? 1 : -1);
      html += `<section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Date</th><th>Supplier</th><th class="num">Lines</th><th class="num">Total (ex VAT)</th><th>Status</th><th></th></tr></thead><tbody>
        ${rows.map(p => `<tr><td>${esc(p.no)}</td><td>${U.fmtDate(p.date)}</td><td>${esc((supBy(p.sup) || {}).name || '')}</td><td class="num">${p.lines.length}</td><td class="num">${eur(sum(p.lines, l => l.q * l.c))}</td><td>${pill(p.status, p.status === 'received' ? 'ok' : p.status === 'sent' ? 'part' : 'draft')}</td><td class="row-acts"><button class="dbtn sm" data-act="po-view" data-id="${p.id}">Open</button>${p.status === 'draft' ? `<button class="dbtn sm" data-act="po-sent" data-id="${p.id}">Mark sent</button>` : ''}${p.status === 'sent' ? `<button class="dbtn sm pri" data-act="po-recv" data-id="${p.id}">Receive</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No purchase orders yet.</td></tr>'}</tbody></table></div>
        <p class="note">Receiving an order adds the stock and posts a Stock expense (cost plus the standard VAT rate, edit it under Expenses if the invoice differs).</p></section>`;
    }
    view.innerHTML = html;
  };
  A.stab = b => { ui.stockTab = b.dataset.v; rerender(); };
  CH['use-q'] = b => { F.use[b.dataset.c][+b.dataset.i][1] = Math.max(0, num(b.value)); save('use'); rerender(); };
  CH['use-add'] = b => { if (!b.value) return; (F.use[b.dataset.c] = F.use[b.dataset.c] || []).push([b.value, 1]); save('use'); rerender(); };
  A['use-del'] = b => { F.use[b.dataset.c].splice(+b.dataset.i, 1); save('use'); rerender(); };
  A['stock-adj'] = b => {
    const p = prodBy(b.dataset.id);
    openModal(`<form id="adjForm" novalidate><h2 id="modalTitle">Stock: ${esc(p.name)}</h2><p class="note" style="margin:0">Now ${p.stock} ${esc(p.unit)}. Enter the counted number, or a change.</p>
      <div class="form"><div class="field"><label for="adjNew">New count (${esc(p.unit)})</label><input id="adjNew" type="number" step="0.01" value="${p.stock}"></div>
      <div class="field"><label for="adjWhy">Reason</label>${sel('adjWhy', [['Stocktake count', 'Stocktake count'], ['Damaged or expired', 'Damaged or expired'], ['Used in-house', 'Used in-house'], ['Delivery', 'Delivery'], ['Other', 'Other']], 'Stocktake count')}</div></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button class="dbtn pri" type="submit">Save</button></div></div></form>`);
    $('#adjForm').onsubmit = e => { e.preventDefault(); const n = num($('#adjNew').value), d = Math.round((n - p.stock) * 100) / 100; if (d){ p.stock = n; F.mv.push({ id: U.uid('mv'), d: today(), p: p.id, q: d, type: 'adjust', note: $('#adjWhy').value }); save('prod', 'mv'); } modal.close(); toast('Stock saved.'); route(); };
  };
  A['prod-edit'] = b => {
    const p = b.dataset.id ? prodBy(b.dataset.id) : { id: '', type: 'retail', name: '', unit: 'bottle', cost: 0, price: 0, stock: 0, min: 2, sup: F.sup[0] ? F.sup[0].id : '', active: true };
    openModal(`<form id="pdForm" novalidate><h2 id="modalTitle">${p.id ? 'Edit ' + esc(p.name) : 'New product'}</h2><div class="form">
      <div class="field full"><label for="pdName">Name</label><input id="pdName" value="${esc(p.name)}" required></div>
      <div class="field"><label for="pdType">Type</label>${sel('pdType', [['retail', 'Retail (sold to clients)'], ['backbar', 'Back-bar (used in services)']], p.type)}</div>
      <div class="field"><label for="pdUnit">Unit</label><input id="pdUnit" value="${esc(p.unit)}"></div>
      <div class="field"><label for="pdCost">Cost € (ex VAT)</label><input id="pdCost" type="number" step="0.01" min="0" value="${p.cost}"></div>
      <div class="field"><label for="pdPrice">Shelf price €${F.set.inclusive ? ' (incl VAT)' : ''}</label><input id="pdPrice" type="number" step="0.01" min="0" value="${p.price}"></div>
      <div class="field"><label for="pdStock">In stock</label><input id="pdStock" type="number" step="0.01" value="${p.stock}"></div>
      <div class="field"><label for="pdMin">Minimum before alert</label><input id="pdMin" type="number" step="0.01" min="0" value="${p.min}"></div>
      <div class="field full"><label for="pdSup">Supplier</label>${sel('pdSup', [['', 'None'], ...F.sup.map(s => [s.id, s.name])], p.sup)}</div></div>
      <div class="acts"><div>${p.id ? '<button type="button" class="dbtn warn" data-act="prod-hide" data-id="' + p.id + '">Hide product</button>' : ''}</div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button class="dbtn pri" type="submit">Save</button></div></div></form>`);
    $('#pdForm').onsubmit = e => {
      e.preventDefault(); const n = $('#pdName').value.trim(); if (!n){ $('#pdName').focus(); return; }
      const o = { name: n, type: $('#pdType').value, unit: $('#pdUnit').value.trim() || 'unit', cost: num($('#pdCost').value), price: num($('#pdPrice').value), stock: num($('#pdStock').value), min: num($('#pdMin').value), sup: $('#pdSup').value };
      if (p.id) Object.assign(p, o, { sample: false }); else F.prod.push(Object.assign({ id: U.uid('p'), active: true }, o));
      save('prod'); modal.close(); toast('Product saved.'); route();
    };
  };
  A['prod-hide'] = b => { const p = prodBy(b.dataset.id); if (p && confirm('Hide ' + p.name + '? Past sales keep its name.')){ p.active = false; save('prod'); modal.close(); route(); } };
  A['sup-edit'] = b => {
    const s = b.dataset.id ? supBy(b.dataset.id) : { id: '', name: '', contact: '', email: '', terms: '', note: '' };
    openModal(`<form id="suForm" novalidate><h2 id="modalTitle">${s.id ? 'Edit supplier' : 'New supplier'}</h2><div class="form">
      <div class="field full"><label for="suName">Name</label><input id="suName" value="${esc(s.name)}" required></div>
      <div class="field"><label for="suContact">Contact person</label><input id="suContact" value="${esc(s.contact || '')}"></div><div class="field"><label for="suEmail">Email</label><input id="suEmail" type="email" value="${esc(s.email || '')}"></div>
      <div class="field"><label for="suTerms">Payment terms</label><input id="suTerms" value="${esc(s.terms || '')}"></div><div class="field"><label for="suNote">Note</label><input id="suNote" value="${esc(s.note || '')}"></div></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button class="dbtn pri" type="submit">Save</button></div></div></form>`);
    $('#suForm').onsubmit = e => { e.preventDefault(); const n = $('#suName').value.trim(); if (!n) return; const o = { name: n, contact: $('#suContact').value, email: $('#suEmail').value, terms: $('#suTerms').value, note: $('#suNote').value }; if (s.id) Object.assign(s, o); else F.sup.push(Object.assign({ id: U.uid('su') }, o)); save('sup'); modal.close(); route(); };
  };
  function poTotalGross(po){ return r2(sum(po.lines, l => l.q * l.c) * (1 + rateOf('std') / 100)); }
  A['po-new'] = (b, e, pre) => {
    const supId = pre && pre.sup || (F.sup[0] || {}).id;
    openModal(`<form id="poForm" novalidate><h2 id="modalTitle">New purchase order</h2>
      <div class="field"><label for="poSup">Supplier</label>${sel('poSup', F.sup.map(s => [s.id, s.name]), supId)}</div><div id="poLines"></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button class="dbtn pri" type="submit">Create draft</button></div></div></form>`);
    const draw = () => {
      const sid = $('#poSup').value;
      $('#poLines').innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th class="num">In stock</th><th class="num">Order qty</th><th class="num">Unit cost</th></tr></thead><tbody>${F.prod.filter(p => p.sup === sid && p.active !== false).map(p => { const sug = p.stock <= p.min ? Math.max(1, Math.ceil(p.min * 2 - p.stock)) : 0; return `<tr><td>${esc(p.name)}</td><td class="num">${p.stock}</td><td class="num"><input class="n po-q" data-p="${p.id}" type="number" min="0" step="1" value="${sug}" aria-label="Order quantity for ${esc(p.name)}"></td><td class="num"><input class="n po-c" data-p="${p.id}" type="number" min="0" step="0.01" value="${p.cost}" aria-label="Unit cost"></td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">No products are linked to this supplier.</td></tr>'}</tbody></table></div>`;
    };
    $('#poSup').onchange = draw; draw();
    $('#poForm').onsubmit = e => {
      e.preventDefault();
      const lines = $$('.po-q', modal).map(i => ({ p: i.dataset.p, q: num(i.value), c: num($(`.po-c[data-p="${i.dataset.p}"]`, modal).value) })).filter(l => l.q > 0);
      if (!lines.length){ toast('Add a quantity to at least one item.'); return; }
      F.po.push({ id: U.uid('po'), no: F.set.poPrefix + String(F.set.nextPo++).padStart(4, '0'), sup: $('#poSup').value, date: today(), status: 'draft', lines, note: '' });
      save('po', 'set'); modal.close(); ui.stockTab = 'po'; toast('Draft order created.'); route();
    };
  };
  A.reorder = () => {
    const low = F.prod.filter(p => p.active !== false && p.stock <= p.min && p.sup), bySup = {};
    low.forEach(p => { (bySup[p.sup] = bySup[p.sup] || []).push({ p: p.id, q: Math.max(1, Math.ceil(p.min * 2 - p.stock)), c: p.cost }); });
    const ids = Object.keys(bySup); if (!ids.length){ toast('Nothing is below its minimum.'); return; }
    ids.forEach(s => F.po.push({ id: U.uid('po'), no: F.set.poPrefix + String(F.set.nextPo++).padStart(4, '0'), sup: s, date: today(), status: 'draft', lines: bySup[s], note: 'Auto-drafted from low stock' }));
    save('po', 'set'); ui.stockTab = 'po'; toast(ids.length + ' draft order' + (ids.length > 1 ? 's' : '') + ' created. Nothing was sent.'); route();
  };
  A['po-view'] = b => {
    const po = F.po.find(x => x.id === b.dataset.id), sup = supBy(po.sup) || {};
    const text = `Order ${po.no} for ${F.set.biz.name}\n` + po.lines.map(l => `- ${l.q} x ${(prodBy(l.p) || {}).name || l.p}`).join('\n') + `\nPlease confirm availability and delivery date.`;
    openModal(`<div class="mbody"><h2 id="modalTitle">${esc(po.no)} ${pill(po.status, po.status === 'received' ? 'ok' : po.status === 'sent' ? 'part' : 'draft')}</h2><p class="note" style="margin:0">${esc(sup.name || '')} · ${U.fmtDate(po.date)}</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Total</th></tr></thead><tbody>${po.lines.map(l => `<tr><td>${esc((prodBy(l.p) || {}).name || l.p)}</td><td class="num">${l.q}</td><td class="num">${eur(l.c)}</td><td class="num">${eur(l.q * l.c)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total ex VAT</td><td class="num">${eur(sum(po.lines, l => l.q * l.c))}</td></tr></tfoot></table></div>
      <div class="field"><label for="poText">Order text to paste into your own email (nothing is sent from here)</label><textarea id="poText" rows="5" readonly>${esc(text)}</textarea></div>
      <div class="acts"><div>${po.status === 'draft' ? `<button class="dbtn warn" data-act="po-del" data-id="${po.id}">Delete draft</button>` : ''}</div><div><button class="dbtn pri" data-act="close">Close</button></div></div></div>`);
  };
  A['po-del'] = b => { F.po = F.po.filter(x => x.id !== b.dataset.id); save('po'); modal.close(); route(); };
  A['po-sent'] = b => { const po = F.po.find(x => x.id === b.dataset.id); po.status = 'sent'; save('po'); toast(po.no + ' marked as sent. Send it yourself from your own email.'); route(); };
  A['po-recv'] = b => {
    const po = F.po.find(x => x.id === b.dataset.id); if (!confirm('Receive ' + po.no + '? Stock goes up and a Stock expense of about ' + eur(poTotalGross(po)) + ' is posted.')) return;
    po.status = 'received'; po.recvDate = today();
    po.lines.forEach(l => { const p = prodBy(l.p); if (p){ p.stock = Math.round((p.stock + l.q) * 100) / 100; p.cost = l.c; F.mv.push({ id: U.uid('mv'), d: today(), p: p.id, q: l.q, type: 'received', note: po.no }); } });
    F.exp.push({ id: U.uid('ex'), d: today(), cat: 'Stock', payee: (supBy(po.sup) || {}).name || 'Supplier', amount: poTotalGross(po), vat: 'std', reclaim: true, note: 'Received ' + po.no, receipt: '' });
    save('po', 'prod', 'mv', 'exp'); toast(po.no + ' received. Stock updated.'); route();
  };
  A['csv-stock'] = () => dl('stock-' + today() + '.csv', invCsv(F.prod.filter(p => p.active !== false), [['Item', p => p.name], ['Type', p => p.type], ['Unit', p => p.unit], ['In stock', p => p.stock], ['Minimum', p => p.min], ['Cost', p => p.cost], ['Price', p => p.price], ['Supplier', p => (supBy(p.sup) || {}).name || ''], ['Value at cost', p => r2(p.stock * p.cost)]]));

  /* ---------------- expenses ---------------- */
  function readReceipt(file){
    return new Promise((res, rej) => {
      if (!file) return res('');
      const fr = new FileReader(); fr.onerror = () => rej(new Error('Could not read that file.'));
      if (file.type === 'application/pdf'){ if (file.size > 260000) return rej(new Error('PDF is over 250 KB: demo storage is small. Use a photo instead.')); fr.onload = () => res(fr.result); fr.readAsDataURL(file); return; }
      if (!/^image\//.test(file.type)) return rej(new Error('Use a photo or a small PDF.'));
      fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.68)); }; im.onerror = () => rej(new Error('That image could not be opened.')); im.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  R.expenses = () => {
    const r = range(), rows = expInR(r).sort((a, b) => a.d < b.d ? 1 : -1), byCat = {};
    rows.forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + expNet(e));
    tools.innerHTML = `<button class="dbtn" data-act="csv-exp">Export CSV</button><button class="dbtn" data-act="post-rec">Post due recurring</button>`;
    const vopts = F.set.vat.map(v => [v.id, v.rate + '% ' + v.name]);
    view.innerHTML = perBar() + `
      <section class="panel"><h2>Add an expense</h2><form id="exForm" novalidate><div class="inline-form">
        <div class="field sm"><label for="exD">Date</label><input id="exD" type="date" value="${today()}"></div>
        <div class="field sm"><label for="exC">Category</label>${sel('exC', EXP_CATS.map(c => [c, c]), 'Stock')}</div>
        <div class="field"><label for="exP">Paid to</label><input id="exP" placeholder="Supplier or payee" required></div>
        <div class="field sm"><label for="exA">Total € (incl VAT)</label><input id="exA" type="number" step="0.01" min="0" required></div>
        <div class="field sm"><label for="exV">VAT rate</label>${sel('exV', vopts, F.set.vat[1] ? F.set.vat[1].id : '')}</div>
        <div class="field"><label for="exF">Receipt (photo or small PDF)</label><input id="exF" type="file" accept="image/*,application/pdf"></div>
        <label class="toggle" style="margin-bottom:10px"><input type="checkbox" id="exR" checked> VAT reclaimable</label>
        <button class="dbtn pri" type="submit" style="margin-bottom:10px">Add</button></div><div class="form-msg bad" id="exMsg" role="alert" hidden></div></form></section>
      <div class="two"><section class="panel"><h2>Expenses <small>${rows.length} · ${eur(sum(rows, expNet))} net</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th>Paid to</th><th class="num">Total</th><th class="num hide-m">VAT</th><th>Receipt</th><th></th></tr></thead><tbody>
        ${rows.slice(0, 120).map(e => `<tr><td>${U.fmtDate(e.d)}</td><td>${esc(e.cat)}</td><td>${esc(e.payee)}${e.rc ? ' <span class="chip">recurring</span>' : ''}</td><td class="num">${eur(e.amount)}</td><td class="num hide-m">${eur(expVat(e))}${e.reclaim === false ? ' <span class="note">(no reclaim)</span>' : ''}</td><td>${e.receipt ? `<button class="dbtn sm" data-act="exp-rcpt" data-id="${e.id}">View</button>` : '<span class="note">none</span>'}</td><td><button class="dbtn sm" data-act="exp-del" data-id="${e.id}" aria-label="Delete expense">&times;</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">No expenses in this period.</td></tr>'}</tbody></table></div></section>
      <div><section class="panel"><h2>By category <small>net of VAT</small></h2>${hbars(Object.keys(byCat).map(k => ({ label: k, v: byCat[k] })).sort((a, b) => b.v - a.v))}</section>
      <section class="panel"><h2>Recurring <small>posted automatically each month</small></h2><div class="tbl-wrap"><table class="tbl"><tbody>${F.rec.map(x => `<tr><td>${esc(x.cat)}<div class="note">${esc(x.payee)}</div></td><td class="num">${eur(x.amount)}</td><td><label class="toggle"><input type="checkbox" data-chg="rec-on" data-id="${x.id}" ${x.on ? 'checked' : ''} aria-label="Active"></label></td><td><button class="dbtn sm" data-act="rec-del" data-id="${x.id}" aria-label="Delete recurring">&times;</button></td></tr>`).join('')}</tbody></table></div>
      <button class="dbtn sm" data-act="rec-add" style="margin-top:10px">+ Recurring expense</button><p class="note">Amounts are samples. Day of month is the 1st to the 28th.</p></section></div></div>`;
    $('#exForm').onsubmit = async e => {
      e.preventDefault(); const m = $('#exMsg'); m.hidden = true;
      const payee = $('#exP').value.trim(), amt = num($('#exA').value);
      if (!payee || amt <= 0){ m.hidden = false; m.textContent = 'Add who you paid and the total.'; return; }
      try { const rc = await readReceipt($('#exF').files[0]); F.exp.push({ id: U.uid('ex'), d: $('#exD').value || today(), cat: $('#exC').value, payee, amount: amt, vat: $('#exV').value, reclaim: $('#exR').checked, note: '', receipt: rc }); if (store.set('exp', F.exp)){ F.v++; toast('Expense added.'); rerender(); } else F.exp.pop(); }
      catch (err) { m.hidden = false; m.textContent = err.message; }
    };
  };
  A['exp-del'] = b => { if (!confirm('Delete this expense?')) return; F.exp = F.exp.filter(e => e.id !== b.dataset.id); save('exp'); rerender(); };
  A['exp-rcpt'] = b => { const e = F.exp.find(x => x.id === b.dataset.id); openModal(`<div class="mbody"><h2 id="modalTitle">Receipt: ${esc(e.payee)}</h2>${/^data:application\/pdf/.test(e.receipt) ? `<iframe src="${e.receipt}" style="width:100%;height:60vh;border:0" title="Receipt PDF"></iframe>` : `<img src="${e.receipt}" alt="Receipt for ${esc(e.payee)}" style="max-width:100%;border-radius:4px">`}<div class="acts"><div></div><div><button class="dbtn pri" data-act="close">Close</button></div></div></div>`); };
  A['post-rec'] = () => { const n = postRecurring(false); if (!n) toast('Nothing is due: every recurring expense is already posted.'); rerender(); };
  CH['rec-on'] = b => { F.rec.find(x => x.id === b.dataset.id).on = b.checked; save('rec'); };
  A['rec-del'] = b => { if (!confirm('Remove this recurring expense? Posted expenses stay.')) return; F.rec = F.rec.filter(x => x.id !== b.dataset.id); save('rec'); rerender(); };
  A['rec-add'] = () => {
    openModal(`<form id="rcForm" novalidate><h2 id="modalTitle">New recurring expense</h2><div class="form">
      <div class="field"><label for="rcC">Category</label>${sel('rcC', EXP_CATS.map(c => [c, c]), 'Rent')}</div><div class="field"><label for="rcP">Paid to</label><input id="rcP" required></div>
      <div class="field"><label for="rcA">Monthly total € (incl VAT)</label><input id="rcA" type="number" step="0.01" min="0" required></div><div class="field"><label for="rcD">Day of month</label><input id="rcD" type="number" min="1" max="28" value="1"></div>
      <div class="field"><label for="rcV">VAT rate</label>${sel('rcV', F.set.vat.map(v => [v.id, v.rate + '% ' + v.name]), 'zero')}</div><label class="toggle" style="align-self:end"><input type="checkbox" id="rcR"> VAT reclaimable</label></div>
      <div class="acts"><div></div><div><button type="button" class="dbtn" data-act="close">Cancel</button><button class="dbtn pri" type="submit">Add</button></div></div></form>`);
    $('#rcForm').onsubmit = e => { e.preventDefault(); const p = $('#rcP').value.trim(), a = num($('#rcA').value); if (!p || a <= 0) return; F.rec.push({ id: U.uid('rc'), cat: $('#rcC').value, payee: p, amount: a, vat: $('#rcV').value, reclaim: $('#rcR').checked, day: Math.min(28, Math.max(1, +$('#rcD').value || 1)), start: today().slice(0, 7), note: '', on: true }); save('rec'); modal.close(); postRecurring(false); rerender(); };
  };
  A['csv-exp'] = () => { const r = range(); dl('expenses-' + r[0] + '-' + r[1] + '.csv', invCsv(expInR(r), [['Date', e => e.d], ['Category', e => e.cat], ['Paid to', e => e.payee], ['Total', e => e.amount], ['Net', e => expNet(e)], ['VAT', e => expVat(e)], ['VAT rate %', e => rateOf(e.vat)], ['VAT reclaimable', e => e.reclaim === false ? 'no' : 'yes'], ['Receipt attached', e => e.receipt ? 'yes' : 'no'], ['Note', e => e.note || '']])); };

  /* ---------------- staff pay ---------------- */
  R.pay = () => {
    const r = range(), rows = D.staff.map(s => Object.assign({ s }, commissionFor(s.id, r)));
    tools.innerHTML = `<button class="dbtn" data-act="csv-pay">Export payroll summary (CSV)</button>`;
    view.innerHTML = perBar() + `
      <div class="note-box"><b>Not a payroll engine</b>This works out variable pay (commission, target bonus, tips) from the till. Wages, tax, PRSI and pensions go through your own payroll provider: export the summary and send it to them. The rules below are samples, set your own.</div>
      <section class="panel"><h2>Commission rules <small>% of net sales, VAT excluded</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stylist</th><th class="num">Services %</th><th class="num">Retail %</th><th class="num">Monthly service target €</th><th class="num">Bonus % over target</th><th class="hide-m">Note</th></tr></thead><tbody>
        ${D.staff.map(s => { const u = F.rules[s.id] || (F.rules[s.id] = { svc: 0, retail: 0, target: 0, bonus: 0, note: '' }); return `<tr><td>${esc(s.name)} <span class="note">${esc(s.role)}</span></td>${['svc', 'retail', 'target', 'bonus'].map(f => `<td class="num"><input class="n" type="number" step="0.5" min="0" value="${u[f]}" data-chg="rule" data-s="${s.id}" data-f="${f}" aria-label="${f} for ${esc(s.name)}"></td>`).join('')}<td class="hide-m"><input class="w" value="${esc(u.note || '')}" data-chg="rule" data-s="${s.id}" data-f="note" aria-label="Note for ${esc(s.name)}"></td></tr>`; }).join('')}</tbody></table></div></section>
      <section class="panel"><h2>Payroll summary <small>${U.fmtDate(r[0], { weekday: undefined })} to ${U.fmtDate(r[1], { weekday: undefined })}</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stylist</th><th class="num">Services</th><th class="num hide-m">Retail</th><th class="num">Commission</th><th class="num hide-m">Target</th><th class="num">Bonus</th><th class="num">Tips</th><th class="num">Variable pay</th></tr></thead><tbody>
        ${rows.map(x => `<tr><td>${esc(x.s.name)}</td><td class="num">${eur(x.svc)}</td><td class="num hide-m">${eur(x.retail)}</td><td class="num">${eur(x.com)}</td><td class="num hide-m">${x.target ? `<span class="bar" style="display:inline-block;width:70px;vertical-align:middle" role="img" aria-label="${Math.round(x.svc / x.target * 100)}% of target"><i style="width:${Math.min(100, x.svc / x.target * 100)}%"></i></span> ${Math.round(x.svc / x.target * 100)}%` : '<span class="note">none</span>'}</td><td class="num">${eur(x.bonus)}</td><td class="num">${eur(x.tips)}</td><td class="num"><b>${eur(x.total)}</b></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Total</td><td class="num">${eur(sum(rows, x => x.svc))}</td><td class="num hide-m">${eur(sum(rows, x => x.retail))}</td><td class="num">${eur(sum(rows, x => x.com))}</td><td class="hide-m"></td><td class="num">${eur(sum(rows, x => x.bonus))}</td><td class="num">${eur(sum(rows, x => x.tips))}</td><td class="num">${eur(sum(rows, x => x.total))}</td></tr></tfoot></table></div>
        <p class="note">Target is prorated to the period (monthly target × days ÷ 30.4). Refunds and credit notes reduce the stylist's net sales. Tips go to the stylist on the invoice.</p></section>`;
  };
  CH.rule = b => { const u = F.rules[b.dataset.s]; u[b.dataset.f] = b.dataset.f === 'note' ? b.value : Math.max(0, num(b.value)); save('rules'); rerender(); };
  A['csv-pay'] = () => { const r = range(); dl('payroll-summary-' + r[0] + '-' + r[1] + '.csv', invCsv(D.staff.map(s => Object.assign({ s }, commissionFor(s.id, r))), [['Stylist', x => x.s.name], ['Period from', () => r[0]], ['Period to', () => r[1]], ['Service sales (net)', x => x.svc], ['Retail sales (net)', x => x.retail], ['Commission', x => x.com], ['Target bonus', x => x.bonus], ['Tips', x => x.tips], ['Variable pay total', x => x.total]])); };

  /* ---------------- vouchers, deposits, Gloss Club ---------------- */
  const vTab = { v: 'vouchers' };
  R.vouchers = () => {
    const r = range(), codes = voucherCodes(), liab = r2(sum(codes, c => c.bal)), held = F.dep.filter(d => d.status === 'held');
    const soldP = r2(sum(F.vl.filter(e => (e.type === 'sold') && inR(e.d, r)), e => e.a)), redP = r2(sum(F.vl.filter(e => e.type === 'redeemed' && inR(e.d, r)), e => e.a));
    tools.innerHTML = `<button class="dbtn pri" data-act="sell-voucher">Sell a gift voucher</button>`;
    let html = perBar() + `<div class="kpis"><div class="kpi warn"><div class="k">Vouchers outstanding</div><div class="v">${eur0(liab)}</div><div class="s">a liability until redeemed</div></div>
      <div class="kpi"><div class="k">Deposits held</div><div class="v">${eur0(sum(held, d => d.a))}</div><div class="s">${held.length} bookings</div></div>
      <div class="kpi"><div class="k">Vouchers sold</div><div class="v">${eur0(soldP)}</div><div class="s">in this period</div></div>
      <div class="kpi"><div class="k">Vouchers redeemed</div><div class="v">${eur0(redP)}</div><div class="s">in this period</div></div></div>`
      + subtabs(vTab.v, [['vouchers', 'Gift vouchers'], ['deposits', 'Deposits'], ['club', 'Gloss Club']], 'vtab');
    if (vTab.v === 'vouchers'){
      html += `<section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Code</th><th>Issued</th><th class="num">Value</th><th class="num">Used</th><th class="num">Balance</th><th>Status</th><th></th></tr></thead><tbody>
        ${codes.map(c => `<tr><td><span style="font-family:var(--mono)">${esc(c.code)}</span></td><td>${U.fmtDate(c.d)}</td><td class="num">${eur(c.sold)}</td><td class="num">${eur(c.used)}</td><td class="num">${eur(c.bal)}</td><td>${c.bal > 0.005 ? pill('active', 'ok') : c.void ? pill('void', 'ref') : pill('used', 'draft')}</td><td>${c.bal > 0.005 ? `<button class="dbtn sm warn" data-act="v-void" data-code="${esc(c.code)}">Void</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No vouchers yet.</td></tr>'}</tbody></table></div>
        <p class="note">Selling a voucher at the till is cash in the drawer but not revenue: it sits here as a liability. When the code is used at checkout, the balance drops and the sale counts as revenue (with its VAT) on that invoice. Expiry rules differ: check yours.</p></section>`;
    } else if (vTab.v === 'deposits'){
      const fut = D.bookings.filter(b => b.status === 'booked' && b.date >= today() && !F.dep.some(d => d.bk === b.id)).sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1).slice(0, 40), pc = (D.settings.deposit || {}).percent || 20;
      html += `<section class="panel"><h2>Take a deposit <small>the diary's deposit setting is ${D.settings.deposit && D.settings.deposit.on ? 'on' : 'off'} (${pc}%)</small></h2><div class="inline-form"><div class="field"><label for="dpBk">Booking</label><select id="dpBk"><option value="">Choose a booking…</option>${fut.map(b => `<option value="${b.id}" data-p="${b.price || 0}">${U.fmtDate(b.date)} ${b.start} · ${esc((clientBy(b.clientId) || {}).name || '')} · ${esc((svcBy(b.serviceId) || {}).name || '')}</option>`).join('')}</select></div>
        <div class="field sm"><label for="dpA">Amount €</label><input id="dpA" type="number" step="0.01" min="0"></div><div class="field sm"><label for="dpM">Paid by</label>${sel('dpM', [['card', 'Card'], ['cash', 'Cash']], 'card')}</div><button class="dbtn pri" data-act="dep-add">Record deposit</button></div></section>
        <section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Taken</th><th>Booking</th><th>Client</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>
        ${F.dep.slice().sort((a, b) => a.d < b.d ? 1 : -1).map(d => { const b = D.bookings.find(x => x.id === d.bk) || {}; return `<tr><td>${U.fmtDate(d.d)}</td><td>${b.date ? U.fmtDate(b.date) + ' ' + b.start : '(booking removed)'}</td><td>${esc((clientBy(d.cl) || {}).name || '')}</td><td class="num">${eur(d.a)}</td><td>${pill(d.status, d.status === 'held' ? 'part' : d.status === 'applied' ? 'ok' : 'ref')}</td><td>${d.status === 'held' ? `<button class="dbtn sm warn" data-act="dep-refund" data-id="${d.id}">Refund</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No deposits yet.</td></tr>'}</tbody></table></div>
        <p class="note">A held deposit is a liability. At checkout, tick "Apply deposit" and it is paid against the invoice. Sample deposits are shown for the demo.</p></section>`;
      setTimeout(() => { const s = $('#dpBk'); if (s) s.onchange = () => { const o = s.selectedOptions[0]; $('#dpA').value = o && o.dataset.p ? Math.round(num(o.dataset.p) * pc / 100) : ''; }; }, 0);
    } else {
      const cr = facts().crm, members = cr.members.filter(m => m.status === 'active'), mo = range({ id: 'month' }), mrev = sumPeriod(mo).member;
      html += cr.found && cr.members.length ? `<section class="panel"><h2>Gloss Club members <small>read from the CRM in this browser</small></h2><div class="kpis" style="margin-bottom:12px"><div class="kpi"><div class="k">Active members</div><div class="v">${members.length}</div></div><div class="kpi"><div class="k">Monthly fees</div><div class="v">${eur0(sum(members, m => m.fee))}</div><div class="s">incl VAT</div></div><div class="kpi"><div class="k">Revenue this month</div><div class="v">${eur0(mrev)}</div><div class="s">net of VAT, on its own revenue line</div></div></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th class="num">Monthly fee</th><th>Status</th><th>Since</th></tr></thead><tbody>${cr.members.map(m => `<tr><td>${esc(m.name)}</td><td class="num">${eur(m.fee)}</td><td>${pill(m.status, m.status === 'active' ? 'ok' : 'draft')}</td><td>${m.since ? U.fmtDate(m.since, { weekday: undefined, year: 'numeric' }) : ''}</td></tr>`).join('')}</tbody></table></div></section>`
        : `<section class="panel"><h2>Gloss Club membership</h2><p class="empty">No Gloss Club members found. When the CRM module saves members in this browser (keys starting <code>botanica.crm.</code>), their monthly fees appear here as their own revenue line in the reports, the VAT summary and the export.</p></section>`;
    }
    view.innerHTML = html;
  };
  A.vtab = b => { vTab.v = b.dataset.v; rerender(); };
  A['sell-voucher'] = () => { pos = newCart(); pos.lines.push({ type: 'voucher', ref: 'NEW', name: 'Gift voucher', qty: 1, unit: 50, vat: 'zero', rate: 0 }); location.hash = '#pos'; };
  A['v-void'] = b => { const code = b.dataset.code; if (!confirm('Void ' + code + '? The remaining balance leaves the liability.')) return; F.vl.push({ id: U.uid('vl'), d: today(), code, type: 'void', a: vBalance(code), note: 'Voided by the owner' }); save('vl'); const dv = D.vouchers.find(v => v.code === code); if (dv) api.update('vouchers', dv.id, { status: 'void' }).catch(() => {}); rerender(); };
  A['dep-add'] = () => { const bk = $('#dpBk').value, a = num($('#dpA').value); if (!bk || a <= 0){ toast('Choose a booking and an amount.'); return; } const b = D.bookings.find(x => x.id === bk); F.dep.push({ id: U.uid('dp'), d: today(), bk, cl: b.clientId, a, m: $('#dpM').value, status: 'held', note: '' }); save('dep'); toast('Deposit recorded.'); rerender(); };
  A['dep-refund'] = b => { if (!confirm('Mark this deposit as refunded? Refund the money yourself at your card terminal.')) return; F.dep.find(x => x.id === b.dataset.id).status = 'refunded'; save('dep'); rerender(); };

  /* ---------------- reports ---------------- */
  const REPTABS = [['z', 'Daily takings / Z'], ['pl', 'Profit & loss'], ['rev', 'Revenue'], ['cash', 'Cash flow'], ['prod', 'Top products'], ['cmp', 'Period compare']];
  function zHtml(tot, z){
    const b = F.set.biz, row = (a, v, cls) => `<div class="r ${cls || ''}"><span>${a}</span><span>${v}</span></div>`;
    return `<div class="zrep" id="zrep"><h3>${esc(b.name)}<br>${z ? esc(z.no) : 'Daily takings'}</h3><div class="r"><span>Date</span><span>${U.fmtDate(tot.d, { weekday: 'short', year: 'numeric' })}</span></div><hr>
      <div class="h">Takings by method</div>${row('Cash', eur(tot.by.cash))}${row('Card', eur(tot.by.card))}${row('Gift vouchers used', eur(tot.by.voucher))}${row('Deposits applied', eur(tot.by.deposit))}${row('<b>Total taken (incl tips)</b>', '<b>' + eur(tot.gross) + '</b>')}<hr>
      <div class="h">Sales (${tot.count} invoices, ${tot.cnCount} credit notes)</div>${row('Net sales', eur(tot.net))}${tot.vatBy.map(v => row('VAT ' + v.rate + '% on ' + eur(v.net), eur(v.vat))).join('')}${row('Tips collected', eur(tot.tips))}${row('Gift vouchers sold', eur(tot.sold))}${row('Deposits taken', eur(tot.depositsIn))}<hr>
      <div class="h">Refunds</div>${row('Cash', '-' + eur(tot.refunds.cash || 0))}${row('Card', '-' + eur(tot.refunds.card || 0))}${row('Store credit', '-' + eur(tot.refunds.credit || 0))}<hr>
      <div class="h">Cash drawer</div>${row('Float', eur(z ? z.float : F.set.float))}${row('Cash taken less cash refunds', eur(tot.by.cash - (tot.refunds.cash || 0)))}${row('<b>Expected in drawer</b>', '<b>' + eur(tot.cashExpected) + '</b>')}${z ? row('Counted', eur(z.counted)) + row('Difference', (z.counted - tot.cashExpected >= 0 ? '+' : '') + eur(z.counted - tot.cashExpected)) : ''}</div>`;
  }
  function plRows(r){
    const months = monthsBetween(r[0], r[1]);
    return months.map(k => {
      const mr = [monthStart(k) < r[0] ? r[0] : monthStart(k), monthEnd(k) > r[1] ? r[1] : monthEnd(k)], s = sumPeriod(mr), ex = expInR(mr);
      const cogs = r2(sum(ex.filter(e => e.cat === 'Stock'), expNet)), opex = {};
      ex.filter(e => e.cat !== 'Stock').forEach(e => opex[e.cat] = r2((opex[e.cat] || 0) + expNet(e)));
      const com = commissionAll(mr), ox = r2(sum(Object.values(opex)));
      return { k, svc: s.svc, retail: s.retail, member: s.member, rev: s.net, cogs, gp: r2(s.net - cogs), opex, ox, com, profit: r2(s.net - cogs - ox - com), days: daysIn(mr[0], mr[1]), full: daysIn(monthStart(k), monthEnd(k)) };
    });
  }
  R.reports = () => {
    const r = range(), tab = ui.repTab;
    tools.innerHTML = tab === 'z' ? '' : `<button class="dbtn" data-act="csv-rep">Export CSV</button>`;
    let html = (tab === 'z' ? '' : perBar()) + subtabs(tab, REPTABS, 'rtab');
    if (tab === 'z'){
      const tot = dayTotals(ui.zdate), z = F.z.find(x => x.d === ui.zdate);
      html += `<div class="inline-form"><div class="field sm"><label for="zDate">Day</label><input id="zDate" type="date" value="${ui.zdate}" data-chg="zdate" max="${today()}"></div><button class="dbtn sm" data-act="z-today">Today</button></div>
      <div class="grid2"><section class="panel">${zHtml(tot, z)}<div class="row-acts" style="justify-content:center;margin-top:12px"><button class="dbtn" data-act="print" data-target="#zrep">Print</button></div></section>
      <div><section class="panel"><h2>${z ? 'Closed ' + esc(z.no) : 'Close the day'}</h2>${z ? `<p class="note">Closed ${esc(z.closed)}. Counted ${eur(z.counted)}, difference ${eur(z.counted - tot.cashExpected)}.</p><button class="dbtn warn" data-act="z-reopen" data-id="${z.id}">Re-open</button>` : `<div class="inline-form"><div class="field"><label for="zCount">Cash counted €</label><input id="zCount" type="number" step="0.01" value="${tot.cashExpected}"></div><button class="dbtn pri" data-act="z-close">Close day (Z report)</button></div><p class="note">Expected in drawer: float ${eur(F.set.float)} plus cash takings less cash refunds. Closing records the figures and the difference; it does not stop you selling.</p>`}</section>
      <section class="panel"><h2>Closed days</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Z</th><th>Day</th><th class="num">Taken</th><th class="num">Diff</th></tr></thead><tbody>${F.z.slice().reverse().slice(0, 10).map(x => `<tr><td><button class="lnk" data-act="z-open" data-d="${x.d}">${esc(x.no)}</button></td><td>${U.fmtDate(x.d)}</td><td class="num">${eur(x.tot.gross)}</td><td class="num ${x.counted - x.tot.cashExpected < 0 ? 'neg' : ''}">${eur(x.counted - x.tot.cashExpected)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No closed days.</td></tr>'}</tbody></table></div></section></div></div>`;
    } else if (tab === 'pl'){
      const rows = plRows(r), cats = EXP_CATS.filter(c => c !== 'Stock' && rows.some(x => x.opex[c])), T = f => r2(sum(rows, f));
      const line = (name, f, cls) => `<tr class="${cls || ''}"><td>${name}</td>${rows.map(x => `<td class="num">${eur(f(x))}</td>`).join('')}<td class="num">${eur(T(f))}</td></tr>`;
      html += `<section class="panel"><h2>Profit &amp; loss <small>net of VAT, accrual basis</small></h2>${barChart(rows.map(x => monthLabel(x.k)), [{ name: 'Revenue', color: '#2F4A3A', vals: rows.map(x => x.rev) }, { name: 'Costs', color: '#B26E3C', vals: rows.map(x => r2(x.cogs + x.ox + x.com)) }, { name: 'Profit', color: '#C9A04E', vals: rows.map(x => x.profit), type: 'line' }], { label: 'Profit and loss by month' })}</section>
      <section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th>${rows.map(x => `<th class="num">${monthLabel(x.k)}${x.days < x.full ? '*' : ''}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
        ${line('Services', x => x.svc)}${line('Retail', x => x.retail)}${F.inv && rows.some(x => x.member) ? line('Gloss Club membership', x => x.member) : ''}${line('Revenue', x => x.rev, 'sub')}${line('Product purchases (stock)', x => -x.cogs)}${line('Gross profit', x => x.gp, 'sub')}
        ${cats.map(c => line(c, x => -(x.opex[c] || 0))).join('')}${line('Staff commission (calculated)', x => -x.com)}${line('Net profit before tax', x => x.profit, 'sub')}</tbody></table></div>
        <p class="note">* part month. Costs use expenses net of VAT; stock is counted when bought, not when used. Wages, owner drawings, tax and depreciation are not included: use your accounts for the final figures. Seeded rent, utilities and software are sample amounts.</p></section>`;
    } else if (tab === 'rev'){
      const s = sumPeriod(r), staff = D.staff.map(x => ({ label: x.name, v: (s.byStaff[x.id] || { svc: 0 }).svc + (s.byStaff[x.id] || { retail: 0 }).retail, svc: (s.byStaff[x.id] || {}).svc || 0, retail: (s.byStaff[x.id] || {}).retail || 0, n: (s.byStaff[x.id] || {}).n || 0 })).sort((a, b) => b.v - a.v);
      const svcs = Object.values(s.bySvc).sort((a, b) => b.net - a.net);
      html += `<div class="kpis"><div class="kpi"><div class="k">Net revenue</div><div class="v">${eur0(s.net)}</div><div class="s">${s.count} invoices · avg ${eur0(s.count ? s.gross / s.count : 0)}</div></div><div class="kpi"><div class="k">Services</div><div class="v">${eur0(s.svc)}</div></div><div class="kpi"><div class="k">Retail</div><div class="v">${eur0(s.retail)}</div></div><div class="kpi"><div class="k">Tips</div><div class="v">${eur0(s.tips)}</div></div></div>
      <div class="grid2"><section class="panel"><h2>By stylist <small>services + retail, net</small></h2>${hbars(staff.map(x => ({ label: x.label, v: x.v, color: '' })))}</section>
      <section class="panel"><h2>By category</h2>${hbars(Object.keys(s.byCat).map(k => ({ label: CAT_NAMES[k] || k, v: s.byCat[k], color: CAT_COL[k] })).sort((a, b) => b.v - a.v))}</section></div>
      <section class="panel"><h2>By service <small>top 15</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Service</th><th>Category</th><th class="num">Sold</th><th class="num">Net</th><th class="num hide-m">Est. product cost</th></tr></thead><tbody>${svcs.slice(0, 15).map(x => `<tr><td>${esc(x.name)}</td><td>${esc(CAT_NAMES[x.cat] || x.cat)}</td><td class="num">${x.n}</td><td class="num">${eur(x.net)}</td><td class="num hide-m">${eur(useCost(x.cat) * x.n)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="panel"><h2>Stylist detail</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Stylist</th><th class="num">Services</th><th class="num">Retail</th><th class="num">Total</th><th class="num hide-m">Services done</th><th class="num hide-m">Avg per service</th></tr></thead><tbody>${staff.map(x => `<tr><td>${esc(x.label)}</td><td class="num">${eur(x.svc)}</td><td class="num">${eur(x.retail)}</td><td class="num">${eur(x.v)}</td><td class="num hide-m">${x.n}</td><td class="num hide-m">${x.n ? eur(x.svc / x.n) : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
    } else if (tab === 'cash'){
      const f = facts(), months = monthsBetween(r[0], r[1]);
      const rows = months.map(k => {
        const mr = [monthStart(k) < r[0] ? r[0] : monthStart(k), monthEnd(k) > r[1] ? r[1] : monthEnd(k)];
        const inn = r2(sum(f.pays.filter(p => inR(p.d, mr) && (p.m === 'cash' || p.m === 'card')), p => p.a) + sum(F.dep.filter(d => inR(d.d, mr) && d.status !== 'refunded'), d => d.a) - sum(f.refunds.filter(x => inR(x.d, mr) && x.m !== 'credit'), x => x.a));
        const out = r2(sum(expInR(mr), e => e.amount) + commissionAll(mr));
        return { k, inn, out, net: r2(inn - out) };
      });
      let run = 0; rows.forEach(x => { run = r2(run + x.net); x.run = run; });
      html += `<section class="panel"><h2>Cash flow <small>money in less money out, by month</small></h2>${barChart(rows.map(x => monthLabel(x.k)), [{ name: 'Cash in', color: '#2F4A3A', vals: rows.map(x => x.inn) }, { name: 'Cash out', color: '#B26E3C', vals: rows.map(x => x.out) }, { name: 'Running balance', color: '#C9A04E', vals: rows.map(x => x.run), type: 'line' }], { label: 'Cash flow by month' })}
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Month</th><th class="num">In</th><th class="num">Out</th><th class="num">Net</th><th class="num">Running</th></tr></thead><tbody>${rows.map(x => `<tr><td>${monthLabel(x.k)}</td><td class="num">${eur(x.inn)}</td><td class="num">${eur(x.out)}</td><td class="num ${x.net < 0 ? 'neg' : ''}">${eur(x.net)}</td><td class="num">${eur(x.run)}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">In = cash and card taken (tips and gift-voucher sales included, voucher use excluded), deposits, minus cash and card refunds. Out = expenses paid plus calculated commission. Running starts at zero for the chosen period, not at your bank balance.</p></section>`;
    } else if (tab === 'prod'){
      const s = sumPeriod(r), items = Object.keys(s.byProd).map(id => Object.assign({ id }, s.byProd[id])).sort((a, b) => b.net - a.net);
      html += `<div class="grid2"><section class="panel"><h2>Top retail products <small>net sales</small></h2>${hbars(items.slice(0, 8).map(x => ({ label: x.name, v: x.net, color: CAT_COL.retail })))}</section>
      <section class="panel"><h2>Back-bar cost <small>estimated from usage table</small></h2>${hbars(Object.values(s.bySvc).reduce((a, x) => { const k = CAT_NAMES[x.cat] || x.cat; const o = a.find(y => y.label === k); const c = useCost(x.cat) * x.n; if (o) o.v += c; else a.push({ label: k, v: c, color: CAT_COL[x.cat] }); return a; }, []).sort((a, b) => b.v - a.v))}</section></div>
      <section class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th class="num">Units</th><th class="num">Net sales</th><th class="num hide-m">Cost</th><th class="num hide-m">Gross margin</th><th class="num">In stock</th></tr></thead><tbody>${items.map(x => { const p = prodBy(x.id) || { cost: 0, stock: '', unit: '' }; const cost = r2(p.cost * x.n); return `<tr><td>${esc(x.name)}</td><td class="num">${x.n}</td><td class="num">${eur(x.net)}</td><td class="num hide-m">${eur(cost)}</td><td class="num hide-m">${eur(x.net - cost)}</td><td class="num">${p.stock} ${esc(p.unit)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No retail sales in this period.</td></tr>'}</tbody></table></div></section>`;
    } else {
      const n = daysIn(r[0], r[1]), pr = [U.addDays(r[0], -n), U.addDays(r[0], -1)];
      const a = sumPeriod(r), b = sumPeriod(pr), ea = r2(sum(expInR(r), expNet)), eb = r2(sum(expInR(pr), expNet));
      const items = [['Net revenue', a.net, b.net], ['Services', a.svc, b.svc], ['Retail', a.retail, b.retail], ['Invoices', a.count, b.count, 1], ['Average sale (incl VAT)', a.count ? a.gross / a.count : 0, b.count ? b.gross / b.count : 0], ['Tips', a.tips, b.tips], ['Expenses (net)', ea, eb], ['Revenue less expenses', a.net - ea, b.net - eb]];
      html += `<section class="panel"><h2>This period against the one before <small>${U.fmtDate(pr[0], { weekday: undefined })} to ${U.fmtDate(pr[1], { weekday: undefined })}</small></h2>${barChart(items.filter(x => !x[3]).map(x => x[0].replace('Average sale (incl VAT)', 'Avg sale').replace('Revenue less expenses', 'Rev − exp')), [{ name: 'Previous', color: '#9DB09F', vals: items.filter(x => !x[3]).map(x => r2(x[2])) }, { name: 'This period', color: '#2F4A3A', vals: items.filter(x => !x[3]).map(x => r2(x[1])) }], { label: 'Period compare' })}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th class="num">This period</th><th class="num">Previous</th><th class="num">Change</th></tr></thead><tbody>${items.map(x => { const d = x[2] ? (x[1] - x[2]) / Math.abs(x[2]) * 100 : null; return `<tr><td>${x[0]}</td><td class="num">${x[3] ? x[1] : eur(x[1])}</td><td class="num">${x[3] ? x[2] : eur(x[2])}</td><td class="num ${d != null && d < 0 ? 'neg' : 'pos'}">${d == null ? 'n/a' : (d >= 0 ? '+' : '') + d.toFixed(1) + '%'}</td></tr>`; }).join('')}</tbody></table></div><p class="note">The comparison period is the same number of days immediately before. The seeded history is about 12 weeks, so older periods show nothing.</p></section>`;
    }
    view.innerHTML = html;
  };
  A.rtab = b => { ui.repTab = b.dataset.v; rerender(); };
  CH.zdate = b => { ui.zdate = b.value || today(); rerender(); };
  A['z-today'] = () => { ui.zdate = today(); rerender(); };
  A['z-open'] = b => { ui.zdate = b.dataset.d; rerender(); };
  A['z-close'] = () => { const tot = dayTotals(ui.zdate); F.z.push({ id: U.uid('z'), no: 'Z-' + String(F.set.nextZ++).padStart(4, '0'), d: ui.zdate, closed: today() + ' ' + new Date().toTimeString().slice(0, 5), counted: num($('#zCount').value), float: F.set.float, tot }); save('z', 'set'); toast('Day closed.'); rerender(); };
  A['z-reopen'] = b => { F.z = F.z.filter(x => x.id !== b.dataset.id); save('z'); rerender(); };
  A['csv-rep'] = () => {
    const r = range(), t = ui.repTab;
    if (t === 'pl'){ const rows = plRows(r); dl('profit-loss.csv', invCsv(rows, [['Month', x => x.k], ['Services', x => x.svc], ['Retail', x => x.retail], ['Membership', x => x.member], ['Revenue', x => x.rev], ['Stock purchases', x => x.cogs], ['Operating costs', x => x.ox], ['Commission', x => x.com], ['Profit before tax', x => x.profit]])); }
    else if (t === 'prod'){ const s = sumPeriod(r); dl('top-products.csv', invCsv(Object.values(s.byProd), [['Product', x => x.name], ['Units', x => x.n], ['Net sales', x => r2(x.net)]])); }
    else { const s = sumPeriod(r); dl('revenue-' + r[0] + '-' + r[1] + '.csv', invCsv(Object.values(s.bySvc), [['Service', x => x.name], ['Category', x => x.cat], ['Sold', x => x.n], ['Net', x => r2(x.net)]])); }
  };

  /* ---------------- accounting export ---------------- */
  const FMTS = [['xero-sales', 'Xero: sales invoices (import)'], ['xero-bills', 'Xero: bills / expenses (import)'], ['qb-journal', 'QuickBooks: daily takings journal'], ['sage', 'Sage: audit-trail style transactions'], ['ledger', 'Generic ledger (any package)']];
  const coa = () => F.set.coa;
  const acc = a => a[0];
  const taxLabel = rate => { const v = F.set.vat.find(x => x.rate === rate); return v ? (F.set.taxLabels[v.id] || v.name) : rate + '%'; };
  function exportRows(fmt, r){
    const C = coa(), f = facts(), out = { cols: [], rows: [] };
    const invs = F.inv.filter(i => inR(i.d, r));
    if (fmt === 'xero-sales'){
      out.cols = ['*ContactName', 'EmailAddress', '*InvoiceNumber', 'Reference', '*InvoiceDate', '*DueDate', 'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'TaxAmount'];
      invs.forEach(i => { const c = calc(i), cl = clientBy(i.cl) || {}; c.lines.forEach(l => { if (l.type === 'voucher') return; out.rows.push([cl.name || 'Walk-in customers', cl.email || '', i.no, i.bk || '', i.d, i.d, lineName(l), 1, r2(l.net), acc(C.salesCat[lineCat(l)] || C.salesCat.addons), taxLabel(l.rate), l.vat]); }); });
      F.cn.filter(cn => inR(cn.d, r)).forEach(cn => { const i = F.inv.find(x => x.id === cn.inv) || {}, cl = clientBy(i.cl) || {}; cn.lines.forEach(l => out.rows.push([cl.name || 'Walk-in customers', cl.email || '', cn.no, i.no || '', cn.d, cn.d, 'Credit: ' + l.name, 1, -l.net, acc(C.salesCat[l.cat] || C.salesCat.addons), taxLabel(l.rate), -l.vat])); });
    } else if (fmt === 'xero-bills'){
      out.cols = ['*ContactName', '*InvoiceNumber', '*InvoiceDate', '*DueDate', 'Description', '*Quantity', '*UnitAmount', '*AccountCode', '*TaxType', 'TaxAmount'];
      expInR(r).forEach((e, k) => out.rows.push([e.payee, 'EXP-' + e.d.replace(/-/g, '') + '-' + (k + 1), e.d, e.d, e.cat + (e.note ? ': ' + e.note : ''), 1, expNet(e), acc(C.exp[e.cat] || C.exp.Other), e.reclaim === false ? taxLabel(0) : taxLabel(rateOf(e.vat)), expVat(e)]));
    } else {
      // signed daily journal: debit positive, credit negative
      const days = {}, add = (d, a, v, memo) => { if (!v) return; const o = days[d] = days[d] || {}; const k = acc(a) + '|' + a[1]; o[k] = r2((o[k] || 0) + v); };
      f.sales.filter(x => inR(x.d, r)).forEach(x => { add(x.d, C.salesCat[x.cat] || C.salesCat.addons, -x.net); add(x.d, C.vatOut, -x.vat); });
      f.pays.filter(x => inR(x.d, r)).forEach(p => add(p.d, p.m === 'cash' ? C.cash : p.m === 'card' ? C.card : p.m === 'voucher' ? C.voucherLiab : C.depositLiab, p.a));
      f.tips.filter(x => inR(x.d, r)).forEach(x => add(x.d, C.tipsPay, -x.a));
      f.vsold.filter(x => inR(x.d, r)).forEach(x => add(x.d, C.voucherLiab, -x.a));
      f.refunds.filter(x => inR(x.d, r)).forEach(x => add(x.d, x.m === 'cash' ? C.cash : x.m === 'card' ? C.card : C.voucherLiab, -x.a));
      F.dep.filter(x => inR(x.d, r) && x.status !== 'refunded').forEach(x => { add(x.d, x.m === 'cash' ? C.cash : C.card, x.a); add(x.d, C.depositLiab, -x.a); });
      if (fmt === 'qb-journal'){
        out.cols = ['JournalNo', 'JournalDate', 'Account', 'Debits', 'Credits', 'Description', 'Name'];
        Object.keys(days).sort().forEach(d => Object.keys(days[d]).forEach(k => { const v = days[d][k]; out.rows.push(['SB-' + d.replace(/-/g, ''), d, k.split('|')[1], v > 0 ? v : '', v < 0 ? -v : '', 'Daily takings ' + d, F.set.biz.name]); }));
      } else if (fmt === 'sage'){
        out.cols = ['Type', 'Account Reference', 'Nominal A/C Ref', 'Date', 'Reference', 'Details', 'Net Amount', 'Tax Code', 'Tax Amount'];
        Object.keys(days).sort().forEach(d => Object.keys(days[d]).forEach(k => { const v = days[d][k]; out.rows.push([v > 0 ? 'JD' : 'JC', '', k.split('|')[0], d.split('-').reverse().join('/'), 'SB-' + d.replace(/-/g, ''), k.split('|')[1], Math.abs(v), 'T9', 0]); }));
      } else {
        out.cols = ['Date', 'Account code', 'Account name', 'Debit', 'Credit'];
        Object.keys(days).sort().forEach(d => Object.keys(days[d]).forEach(k => { const v = days[d][k]; out.rows.push([d, k.split('|')[0], k.split('|')[1], v > 0 ? v : '', v < 0 ? -v : '']); }));
      }
      out.balance = r2(sum(Object.values(days).flatMap(o => Object.values(o))));
    }
    return out;
  }
  R.export = () => {
    const r = range(), ex = exportRows(ui.exFmt, r);
    tools.innerHTML = `<button class="dbtn pri" data-act="do-export">Download CSV</button>`;
    view.innerHTML = perBar() + `<div class="note-box"><b>Check first</b>Column names follow the common CSV import layouts for each package, but they change. Import one day first into a test or sandbox file and compare. Tax names must match the tax rates set up in your package (edit them in Finance settings).</div>
      <section class="panel"><h2>Format</h2><div class="inline-form"><div class="field"><label for="exF2">Export type</label>${sel('exF2', FMTS, ui.exFmt, 'data-chg="exfmt"')}</div><div class="field sm"><span class="chip">${ex.rows.length} rows</span></div>${ex.balance != null ? `<div class="field sm"><span class="chip ${Math.abs(ex.balance) < 0.05 ? '' : 'neg'}">Journal balance ${eur(ex.balance)}</span></div>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr>${ex.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${ex.rows.slice(0, 10).map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${ex.cols.length}" class="empty">Nothing to export in this period.</td></tr>`}</tbody></table></div><p class="note">Preview of the first 10 rows. Account codes come from the chart-of-accounts mapping in <a href="#settings">Finance settings</a>.</p></section>
      <section class="panel"><h2>Live connections <small>not built in this demo</small></h2><p class="note" style="margin-top:0">Xero and QuickBooks Online both have APIs for pushing invoices and bank transactions (OAuth). Card payouts from Stripe or SumUp can be matched to the bank feed from their payout reports. The README lists the integration paths and what each needs. Nothing here connects to a real account.</p></section>`;
  };
  CH.exfmt = b => { ui.exFmt = b.value; rerender(); };
  A['do-export'] = () => { const r = range(), ex = exportRows(ui.exFmt, r); dl(ui.exFmt + '-' + r[0] + '-' + r[1] + '.csv', invCsv(ex.rows, ex.cols.map((c, i) => [c, row => row[i]]))); };

  /* ---------------- settings ---------------- */
  R.settings = () => {
    const s = F.set, C = s.coa;
    view.innerHTML = `<div class="note-box"><b>Check</b>VAT rates below are editable starting values, not legal advice. Confirm them with your accountant. Changing a rate affects new sales only: past invoices keep the rate they were issued with.</div>
      <div class="grid2"><section class="panel"><h2>Business details <small>printed on receipts</small></h2><div class="form">
        ${[['name', 'Business name'], ['addr', 'Address'], ['phone', 'Phone'], ['vatNo', 'VAT number']].map(f => `<div class="field ${f[0] === 'addr' ? 'full' : ''}"><label for="b_${f[0]}">${f[1]}</label><input id="b_${f[0]}" value="${esc(s.biz[f[0]] || '')}" data-chg="set-biz" data-f="${f[0]}"></div>`).join('')}
        <div class="field full"><label for="s_footer">Receipt footer</label><input id="s_footer" value="${esc(s.footer)}" data-chg="set-top" data-f="footer"></div>
        <div class="field"><label for="s_float">Till float €</label><input id="s_float" type="number" step="1" value="${s.float}" data-chg="set-top" data-f="float"></div>
        <label class="toggle" style="align-self:end"><input type="checkbox" data-chg="set-incl" ${s.inclusive ? 'checked' : ''}> Menu prices include VAT (new sales)</label></div></section>
      <section class="panel"><h2>VAT rates</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th class="num">Rate %</th><th>Accounting package tax name</th></tr></thead><tbody>${s.vat.map(v => `<tr><td><input class="w" value="${esc(v.name)}" data-chg="vat-f" data-id="${v.id}" data-f="name" aria-label="Rate name"></td><td class="num"><input class="n" type="number" step="0.1" min="0" value="${v.rate}" data-chg="vat-f" data-id="${v.id}" data-f="rate" aria-label="Rate percent"></td><td><input class="w" value="${esc(s.taxLabels[v.id] || '')}" data-chg="vat-tax" data-id="${v.id}" aria-label="Tax name in your package"></td></tr>`).join('')}</tbody></table></div>
        <div class="inline-form" style="margin-top:12px"><div class="field"><label for="v_svc">Services use</label>${sel('v_svc', s.vat.map(v => [v.id, v.rate + '% ' + v.name]), s.svcVat, 'data-chg="set-top" data-f="svcVat"')}</div><div class="field"><label for="v_ret">Retail uses</label>${sel('v_ret', s.vat.map(v => [v.id, v.rate + '% ' + v.name]), s.retailVat, 'data-chg="set-top" data-f="retailVat"')}</div><div class="field"><label for="v_mem">Membership uses</label>${sel('v_mem', s.vat.map(v => [v.id, v.rate + '% ' + v.name]), s.memberVat, 'data-chg="set-top" data-f="memberVat"')}</div></div>
        <div class="inline-form" style="margin-top:12px"><div class="field"><label for="v_from">Services rate starts on</label><input id="v_from" type="date" value="${esc(s.svcVatFrom || '')}" data-chg="set-top" data-f="svcVatFrom"></div><div class="field"><label for="v_bef">Before that date</label>${sel('v_bef', s.vat.map(v => [v.id, v.rate + '% ' + v.name]), s.svcVatBefore, 'data-chg="set-top" data-f="svcVatBefore"')}</div></div>
        <p class="note">Hairdressing is on the second reduced rate since 1 July 2026, and was on the reduced rate until 30 June 2026 (<a href="https://www.revenue.ie/en/vat/vat-rates/what-are-vat-rates/second-reduced-rate-vat.aspx" target="_blank" rel="noopener">Revenue</a>). Invoices already issued keep the rate printed on them. Confirm every rate with your accountant.</p>
        <p class="note"><b>Ask your accountant about memberships.</b> A membership follows the services it buys, so it starts on the same rate here. If yours also includes products, part of the fee may need another rate.</p></section></div>
      <section class="panel"><h2>Chart of accounts mapping <small>codes used in the export</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th>Code</th><th>Account name</th></tr></thead><tbody>
        ${[...Object.keys(C.salesCat).map(k => ['Sales: ' + (CAT_NAMES[k] || k), ['salesCat', k]]), ['VAT on sales', ['vatOut']], ['VAT on purchases', ['vatIn']], ['Gift vouchers outstanding', ['voucherLiab']], ['Customer deposits', ['depositLiab']], ['Tips payable', ['tipsPay']], ['Till cash', ['cash']], ['Card clearing', ['card']], ['Bank', ['bank']], ...Object.keys(C.exp).map(k => ['Expense: ' + k, ['exp', k]]), ['Staff commission', ['commission']]].map((x, i) => { const path = x[1], a = path.length > 1 ? C[path[0]][path[1]] : C[path[0]]; return `<tr><td>${esc(x[0])}</td><td><input class="n" value="${esc(a[0])}" data-chg="coa" data-p="${path.join('.')}" data-i="0" aria-label="Code for ${esc(x[0])}"></td><td><input class="w" value="${esc(a[1])}" data-chg="coa" data-p="${path.join('.')}" data-i="1" aria-label="Name for ${esc(x[0])}"></td></tr>`; }).join('')}</tbody></table></div><p class="note">Defaults are generic placeholders. Replace them with the codes in your own chart of accounts.</p></section>
      <section class="panel"><h2>Numbering</h2><p class="note" style="margin-top:0">Next invoice ${esc(s.invPrefix + String(s.nextInv).padStart(6, '0'))} · next credit note ${esc(s.cnPrefix + String(s.nextCn).padStart(4, '0'))} · next purchase order ${esc(s.poPrefix + String(s.nextPo).padStart(4, '0'))}. Numbers only go up, so there are no gaps.</p></section>`;
  };
  CH['set-biz'] = b => { F.set.biz[b.dataset.f] = b.value; save('set'); };
  CH['set-top'] = b => { F.set[b.dataset.f] = b.type === 'number' ? num(b.value) : b.value; save('set'); };
  CH['set-incl'] = b => { F.set.inclusive = b.checked; save('set'); };
  CH['vat-f'] = b => { const v = F.set.vat.find(x => x.id === b.dataset.id); v[b.dataset.f] = b.dataset.f === 'rate' ? Math.max(0, num(b.value)) : b.value; save('set'); R.settings(); };
  CH['vat-tax'] = b => { F.set.taxLabels[b.dataset.id] = b.value; save('set'); };
  CH.coa = b => { const p = b.dataset.p.split('.'); const o = p.length > 1 ? F.set.coa[p[0]][p[1]] : F.set.coa[p[0]]; o[+b.dataset.i] = b.value; save('set'); };
})();
