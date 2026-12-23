/* gallery.html: owner's "gallery" table plus trial content from the manifest, filtered by stylist, service and hair type. */
(function(){
  'use strict';
  const api = window.SBAPI, DC = window.BotanicaDemoContent; if (!api || !DC) return;
  const U = api.util, esc = U.esc, $ = s => document.querySelector(s);
  (async () => {
    const [rows, staff, services, demo] = await Promise.all([api.list('gallery'), api.list('staff'), api.list('services'), DC.visible()]);
    const sid = v => { v = String(v || '').toLowerCase(); if (!v) return ''; const on = staff.filter(x => x.active !== false); const s = on.find(x => v.startsWith(x.name.toLowerCase())) || on.find(x => v.startsWith(x.name.toLowerCase().split(' ')[0])); return s ? s.id : ''; };
    const vid = v => { v = String(v || '').toLowerCase(); return /balayage|root melt/.test(v) ? 'bal-half-bd' : /american tailoring/.test(v) ? 'bal-amer-bd' : /babylights|highlight/.test(v) ? 'bal-fh-bd' : /french gloss/.test(v) ? 'col-gloss-bd' : /gloss/.test(v) ? 'tr-gloss' : /blow/.test(v) ? 'sty-bd-long' : /bob|cut/.test(v) ? 'cut-wcb' : ''; };
    const real = demo.filter(x => x.beforeAfter || (x.file && /result|work|hair|before-after/.test(x.type))).map(x => ({ kind: x.beforeAfter ? 'before-after' : 'result', title: x.title || '', stylistId: sid(x.stylist), serviceId: vid(x.service), hairType: x.hairType, before: x.before, after: x.after, file: x.file, demo: x }));
    real.splice(4, 0, ...real.splice(real.findIndex(x => x.kind === 'before-after'), real.some(x => x.kind === 'before-after') ? 1 : 0)); // the before and after sits in the second row
    const own = rows.sort((a, b) => (a.order || 0) - (b.order || 0)).map(r => Object.assign({}, r, { file: r.after }));
    const ownReal = own.filter(r => r.kind !== 'placeholder');
    // empty frames only while there is nothing real to show
    const items = ownReal.length || real.length ? ownReal.concat(real) : own;
    const fill = (id, values, label) => { const el = $(id); el.innerHTML = '<option value="">All</option>' + [...new Set(values.filter(Boolean))].map(v => `<option value="${esc(v)}">${esc(label(v))}</option>`).join(''); el.parentElement.hidden = el.options.length < 2; };
    const sName = id => (staff.find(s => s.id === id) || {}).name || id, vName = id => (services.find(s => s.id === id) || {}).name || id;
    fill('#gfStylist', items.map(i => i.stylistId), sName); fill('#gfService', items.map(i => i.serviceId), vName); fill('#gfHair', items.map(i => i.hairType), v => v);
    // stylists can always be picked for booking, even before photos are tagged
    if ($('#gfStylist').options.length < 2){ fill('#gfStylist', staff.filter(s => s.active !== false).map(s => s.id), sName); }
    function draw(){
      const f = { st: $('#gfStylist').value, sv: $('#gfService').value, h: $('#gfHair').value };
      const list = items.filter(i => (!f.st || !i.stylistId || i.stylistId === f.st) && (!f.sv || i.serviceId === f.sv) && (!f.h || i.hairType === f.h));
      $('#galGrid').innerHTML = list.map(i => {
        const who = i.stylistId || f.st, s = services.find(x => x.id === i.serviceId);
        const href = 'book.html?' + [who ? 'stylist=' + encodeURIComponent(who) : '', s ? 'service=' + s.id : ''].filter(Boolean).join('&') + '#book';
        const alt = i.title || (s ? s.name : 'salon work');
        const words = i.demo ? DC.byLine(i.demo) : esc(alt);
        const frame = i.kind === 'placeholder' ? `<div class="ph" aria-label="Photos to come"><div class="ba-empty" style="grid-column:1;align-self:stretch;justify-self:stretch"><span style="border:0">Before</span><span>After</span></div></div>`
          : i.kind === 'before-after' && i.before && i.after ? DC.slider(i.before, i.after, alt)
          : `<div class="ph">${DC.media(i.file, alt)}</div>`;
        const note = i.kind === 'placeholder' ? 'Photos to come' : i.demo ? (i.kind === 'before-after' ? DC.credit(i.demo) : '') : (i.sourceUrl && /^https?:/.test(i.sourceUrl) ? `<a href="${esc(i.sourceUrl)}" target="_blank" rel="noopener">Source</a>` : '');
        return `<li><figure class="dc-card" data-src="${esc(i.demo ? i.demo.url : '')}" data-cap="${esc(words)}">${frame}<figcaption><b>${words}</b>${s && !i.demo ? ` · from <span data-price-service="${s.id}">${U.money(s.price)}</span>` : ''}${note ? '<br>' + note : ''}</figcaption></figure><a class="link-arrow" href="${href}">${who ? 'Book this with ' + esc(sName(who)) : 'Book something like this'}</a></li>`;
      }).join('') || '<li class="note">Nothing for that mix yet. Take one filter off.</li>';
      dispatchEvent(new CustomEvent('botanica:prices', { detail: { root: $('#galGrid') } }));
    }
    const want = new URLSearchParams(location.search).get('service'); if (want){ const opt = [...$('#gfService').options].find(o => o.value === want || (want === 'balayage' && o.value.startsWith('bal-'))); if (opt) $('#gfService').value = opt.value; }
    ['#gfStylist', '#gfService', '#gfHair'].forEach(id => $(id).addEventListener('change', draw));
    draw();
  })();
})();
