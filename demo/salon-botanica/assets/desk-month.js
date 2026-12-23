/* Botanica desk: one number a month, "your website brought you N bookings", at the top of the dashboard home.
   Counted from the booking data only: source online or website, made in that month, not cancelled, not a no-show.
   Value = the service price stored on each booking. The same rules as website_month() in supabase/analytics.sql.
   window.DeskMonth = { compute(bookings, clients, month, today), render(host, { D, api, toast }) }. Reads data, never changes it. */
(function(){
  'use strict';
  const WEB = ['online', 'website'], DEAD = ['cancelled', 'no-show'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = v => '€' + Math.round(v).toLocaleString('en-IE');
  const price = v => '€' + (+v).toLocaleString('en-IE', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // the day something was made, in Irish time (the demo stores a date, the live database a timestamp)
  const dayOf = s => { s = String(s || ''); if (s.length <= 10) return s; const d = new Date(s); return isNaN(d) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); };
  const shift = (mk, n) => { const [y, m] = mk.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const monthName = (mk, today) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IE', { month: 'long' }) + (today && mk.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + y); };
  const sum = a => a.reduce((s, x) => s + (+x.price || 0), 0);

  function compute(bookings, clients, mk, today){
    const made = bookings.map(b => Object.assign({}, b, { made: dayOf(b.created) }));
    const web = made.filter(b => WEB.includes(b.source) && !DEAD.includes(b.status));
    const dated = web.filter(b => b.made && b.made <= today);
    const rows = dated.filter(b => b.made.slice(0, 7) === mk).sort((a, b) => (a.made + a.date + a.start) < (b.made + b.date + b.start) ? -1 : 1);
    const first = dated.reduce((m, b) => !m || b.made.slice(0, 7) < m ? b.made.slice(0, 7) : m, '');
    const done = rows.filter(b => b.status === 'done');
    const ahead = rows.filter(b => b.status !== 'done' && b.date >= today);
    const unmarked = rows.filter(b => b.status !== 'done' && b.date < today);
    // new client: their record was made this month and they had no booking of any kind made before it.
    // Only answered when every client behind these bookings has a record with a date.
    const byId = new Map((clients || []).map(c => [c.id, c]));
    let fresh = null;
    if (rows.length && rows.every(b => byId.get(b.clientId) && byId.get(b.clientId).created)){
      fresh = [...new Set(rows.map(b => b.clientId))].filter(id => dayOf(byId.get(id).created).slice(0, 7) === mk &&
        !made.some(b => b.clientId === id && b.made && b.made.slice(0, 7) < mk)).length;
    }
    return { month: mk, rows, count: rows.length, value: sum(rows), done: { n: done.length, v: sum(done) }, ahead: { n: ahead.length, v: sum(ahead) },
      unmarked: { n: unmarked.length, v: sum(unmarked) }, noPrice: rows.filter(b => b.price == null).length, undated: web.filter(b => !b.made).length,
      fresh, first, sample: rows.some(b => b.sample) };
  }

  // shop orders, gift vouchers and courses paid through the site: their own lines, never added to the bookings figure.
  // Demo data only; in live mode website_month_other() in supabase/analytics.sql answers this.
  function others(D, mk, today){
    const read = k => { try { const a = JSON.parse(localStorage.getItem(k)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const inM = d => d && d <= today && d.slice(0, 7) === mk;
    const line = (label, one, list, amount) => list.length ? { label, text: plural(list.length, one), v: list.reduce((s, x) => s + amount(x), 0), sample: list.some(x => x.sample) } : null;
    return [
      line('Shop', 'order', read('botanica.shop.orders').filter(o => o.paid && !['cancelled', 'refunded'].includes(o.status) && inM(o.d)), o => (+o.total || 0) - (+o.refunded || 0)),
      line('Gift vouchers', 'voucher', read('botanica.pay.payments').filter(p => p.purpose === 'voucher' && ['paid', 'part_refunded'].includes(p.status) && !['reader', 'in_salon', 'cash'].includes(p.method) && inM(dayOf(p.created))), p => (+p.amount || 0) - (+p.refunded || 0)),
      line('Courses', 'payment', (D.enrolments || []).filter(e => e.source === 'studio' && +e.paid > 0 && !['declined', 'cancelled'].includes(e.status) && inM(dayOf(e.created))), e => +e.paid || 0)
    ].filter(Boolean);
  }

  const ui = { month: '', open: false };
  let ctx = null, host = null;
  function view(){
    const { D, api } = ctx, today = api.util.today(), now = today.slice(0, 7), RL = window.BotanicaRoles;
    const can = a => !RL || RL.can(a, 'view');
    if (!ui.month || ui.month > now) ui.month = now;
    const mk = ui.month, c = compute(D.bookings, D.clients, mk, today), p = compute(D.bookings, D.clients, shift(mk, -1), today);
    const money = can('finance'), running = mk === now;
    const extra = money && api.mode !== 'supabase' && !(RL && RL.scopeStaffId && RL.scopeStaffId()) ? others(D, mk, today) : [];
    return { c, p, mk, today, now, running, money, extra, can, name: monthName(mk, today), prevName: monthName(shift(mk, -1), today) };
  }
  const headline = (v, b) => {
    const { c, running, name, money } = v, m = x => b ? `<b>${x}</b>` : x;
    if (!c.first) return 'Your website has not taken a booking yet.';
    if (!c.count) return running ? `No website bookings in ${name} yet.` : `No website bookings were made in ${name}.`;
    return `Your website brought you ${m(plural(c.count, 'booking'))}${money ? ` worth ${m(eur(c.value))}` : ''} ${running ? 'so far ' : ''}in ${name}.`;
  };
  const before = v => {
    const { c, p, mk, money, prevName } = v;
    if (!c.first || mk <= c.first) return { k: 'Month before', v: c.first ? 'This is your first month of website bookings, so there is nothing to compare yet.' : 'Nothing to compare yet.' };
    return { k: `${prevName}, full month`, v: p.count ? plural(p.count, 'booking') + (money ? `, ${eur(p.value)}` : '') : 'No website bookings.', sample: p.sample };
  };
  const split = v => {
    const { c, money } = v, part = (x, label) => `${money ? eur(x.v) + ' ' : ''}${money ? label : x.n + ' ' + label}`;
    const out = [['Already done', c.done], ['Still to come', c.ahead]];
    if (c.unmarked.n) out.push(['Past date, not marked done', c.unmarked]);
    return { out, text: out.map(([l, x]) => `${l}: ${plural(x.n, 'booking')}${money ? ', ' + eur(x.v) : ''}`), part };
  };
  const how = v => `We count bookings made through your website or online booking in ${v.name}, leaving out cancellations and no-shows.` +
    (v.money ? ' The euro figure adds up the service price saved on each booking, often a "from" price, so it is an estimate and not money taken.' : '') +
    (v.c.noPrice ? ` ${plural(v.c.noPrice, 'booking')} with no set price ${v.c.noPrice === 1 ? 'is' : 'are'} counted at nothing.` : '') +
    (v.c.undated ? ` ${plural(v.c.undated, 'website booking')} with no date made ${v.c.undated === 1 ? 'is' : 'are'} left out.` : '');
  const newLine = v => v.c.fresh == null ? '' : v.c.fresh === 0 ? 'No new clients among them.' : `${plural(v.c.fresh, 'new client')} among them.`;
  const sampled = v => v.c.sample || v.extra.some(x => x.sample);

  function listTable(v, buttons){
    const { D, api } = ctx, U = api.util, names = v.can('clients'), open = buttons && v.can('calendar');
    const svc = id => (D.services.find(s => s.id === id) || {}).name || '', cl = id => (D.clients.find(x => x.id === id) || {}).name || 'Client';
    return `<table class="dm-tbl"><thead><tr><th scope="col">Booked on</th>${names ? '<th scope="col">Client</th>' : ''}<th scope="col">Service</th><th scope="col">Visit</th><th scope="col">Status</th>${v.money ? '<th scope="col">Price</th>' : ''}</tr></thead><tbody>${v.c.rows.map(b => {
      const visit = `${esc(U.fmtDate(b.date))} ${esc(b.start)}`;
      return `<tr><td data-l="Booked on">${esc(U.fmtDate(b.made))}</td>${names ? `<td data-l="Client">${esc(cl(b.clientId))}</td>` : ''}<td data-l="Service">${esc(svc(b.serviceId))}</td>
        <td data-l="Visit">${open ? `<button type="button" class="dm-link" data-act="edit-booking" data-id="${esc(b.id)}">${visit}</button>` : visit}</td><td data-l="Status">${esc(b.status)}</td>${v.money ? `<td data-l="Price" class="n">${b.price == null ? 'not set' : price(b.price)}</td>` : ''}</tr>`; }).join('')}</tbody></table>`;
  }

  function summary(v){
    const pv = before(v), s = split(v);
    const out = [`Salon Botanica: website bookings, ${v.name}${v.running ? ' (month so far)' : ''}`, headline(v, false)];
    if (v.c.count) out.push(...s.text);
    if (newLine(v)) out.push(newLine(v));
    out.push(`${pv.k}: ${pv.v}`);
    if (v.extra.length) out.push('', 'Also sold through your website, not in the figure above:', ...v.extra.map(x => `${x.label}: ${x.text}, ${eur(x.v)}`));
    out.push('', 'How we count this: ' + how(v));
    if (sampled(v)) out.push('This includes sample data made up for the demo.');
    out.push('Made on ' + ctx.api.util.fmtDate(v.today) + '.');
    return out.join('\n');
  }

  function draw(focus){
    const v = view(), c = v.c, pv = before(v), s = split(v);
    host.innerHTML = `<div class="dm-top"><h2 class="dm-k" id="dmH">Website bookings${sampled(v) ? ' <span class="dm-sample">Includes sample data</span>' : ''}</h2>
        <div class="dm-nav" role="group" aria-label="Choose the month"><button type="button" data-dm="prev" aria-label="Month before"${!c.first || v.mk <= c.first ? ' disabled' : ''}>&#8249;</button><span aria-live="polite">${esc(monthName(v.mk))}</span><button type="button" data-dm="next" aria-label="Month after"${v.mk >= v.now ? ' disabled' : ''}>&#8250;</button></div></div>
      <div class="dm-main"><div class="dm-now"><p class="dm-say">${headline(v, true)}</p>
          ${c.count ? `<dl class="dm-split">${s.out.map(([l, x]) => `<div><dt>${l}</dt><dd>${v.money ? `<b>${eur(x.v)}</b> <span>${plural(x.n, 'booking')}</span>` : `<b>${x.n}</b> <span>booking${x.n === 1 ? '' : 's'}</span>`}</dd></div>`).join('')}</dl>` : `<p class="dm-empty">${!c.first ? 'The first one will show here.' : v.running ? 'When a client books online, it shows here.' : 'Use the arrows to look at another month.'}</p>`}
          ${newLine(v) ? `<p class="dm-new">${newLine(v)}</p>` : ''}</div>
        <div class="dm-prev"><p class="dm-pk">${esc(pv.k)}</p><p class="dm-pv">${esc(pv.v)}</p></div></div>
      ${v.extra.length ? `<div class="dm-also"><p class="dm-pk">Also sold through your website, not in the figure above</p><ul>${v.extra.map(x => `<li><span>${x.label}: ${x.text}${x.sample ? ' (sample)' : ''}</span><b>${eur(x.v)}</b></li>`).join('')}</ul></div>` : ''}
      <div class="dm-acts">${c.count ? `<button type="button" class="dbtn" data-dm="list" aria-expanded="${ui.open}" aria-controls="dmList">${ui.open ? 'Hide' : 'See'} the ${plural(c.count, 'booking')}</button>` : ''}<button type="button" class="dbtn" data-dm="copy">Copy summary</button><button type="button" class="dbtn" data-dm="print">Print summary</button></div>
      <div id="dmList" class="dm-list"${ui.open && c.count ? '' : ' hidden'}>${ui.open && c.count ? listTable(v, true) : ''}</div>
      <details class="dm-how"><summary>How we count this</summary><p>${esc(how(v))}</p></details>`;
    if (focus){ const el = focus.map(f => host.querySelector(`[data-dm="${f}"]`)).find(x => x && !x.disabled); if (el) el.focus(); }
  }

  function copy(text){
    const old = () => { const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.className = 'sr'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} t.remove(); return ok; };
    const done = ok => ctx.toast(ok ? 'Summary copied.' : 'Copy did not work here. Use Print summary.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(old())); else done(old());
  }
  // a plain sheet of its own: the desk is hidden while it prints
  function sheet(){
    const v = view();
    let el = document.getElementById('dmPrint'); if (!el){ el = document.createElement('div'); el.id = 'dmPrint'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    el.innerHTML = summary(v).split('\n').map((l, i) => i ? `<p>${esc(l) || '&nbsp;'}</p>` : `<h1>${esc(l)}</h1>`).join('') + (v.c.count ? '<h2>The bookings</h2>' + listTable(v, false) : '');
    return el;
  }
  function print(){
    sheet(); document.body.classList.add('dm-printing');
    const off = () => { document.body.classList.remove('dm-printing'); const el = document.getElementById('dmPrint'); if (el) el.remove(); removeEventListener('afterprint', off); };
    addEventListener('afterprint', off);
    window.print();
  }

  function render(el, c){
    host = el; ctx = c;
    el.className = 'dm'; el.setAttribute('aria-labelledby', 'dmH');
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-dm]'); if (!b) return;
      const a = b.dataset.dm;
      if (a === 'prev'){ ui.month = shift(ui.month, -1); draw(['prev', 'next']); }
      else if (a === 'next'){ ui.month = shift(ui.month, 1); draw(['next', 'prev']); }
      else if (a === 'list'){ ui.open = !ui.open; draw(['list']); }
      else if (a === 'copy') copy(summary(view()));
      else if (a === 'print') print();
    });
    draw();
  }
  window.DeskMonth = { compute, others, render, summary: () => summary(view()), sheet };
})();
