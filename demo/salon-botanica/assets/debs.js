/* debs-weddings.html: an enquiry becomes a group booking in the CRM's Debs & weddings hub (botanica.crm.v1, same shape as mod-crm.js). */
(function(){
  'use strict';
  const api = window.SBAPI, f = document.getElementById('dwForm'); if (!api || !f) return;
  const U = api.util, KEY = 'botanica.crm.v1';
  f.querySelector('#dwDate').min = f.querySelector('#dwTrial').min = U.today();
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (!window.SBForms.validate(f)) return;
    const fd = new FormData(f), msg = f.querySelector('.form-msg'), get = k => String(fd.get(k) || '').trim();
    const show = (cls, t) => { msg.hidden = false; msg.className = 'form-msg ' + cls; msg.textContent = t; };
    if (get('date') < U.today()) return show('bad', 'That date has gone. Pick one that’s still to come.');
    try {
      await window.BotanicaCRM.ready(); // makes sure the hub's store exists before we add to it
      const name = get('name'), size = Math.min(20, Math.max(1, +get('size') || 1)), type = get('type');
      let c = await api.findClient(name, get('email'), get('phone'));
      if (!c) c = await api.insert('clients', { name, phone: get('phone'), email: get('email'), notes: '', marketing: false, created: U.today() });
      const ups = await api.get('services', 'sty-upstyle');
      const S = JSON.parse(localStorage.getItem(KEY));
      const title = { debs: 'Debs group', wedding: 'Wedding party', graduation: 'Graduation group', other: 'Group booking' }[type] + ' of ' + size;
      S.events.push({ id: U.uid('e'), type, title, clientId: c.id, date: get('date'), party: [name].concat(Array.from({ length: size - 1 }, (_, i) => 'Guest ' + (i + 2))), serviceId: 'sty-upstyle', perHead: ups ? ups.price : null,
        trialDate: fd.get('trial') ? get('trialDate') : '', trialBooked: false, deposit: false, depositPaid: false, startTime: get('time'),
        notes: ['Website enquiry', get('phone'), get('email'), fd.get('trial') ? 'Wants a trial' : '', get('notes')].filter(Boolean).join(' · '), source: 'website', created: U.today() });
      localStorage.setItem(KEY, JSON.stringify(S));
      const closed = api.closureFor(await api.settings(), get('date')) || ['sun', 'mon'].includes(U.dayKey(get('date')));
      show('ok', 'Thank you, ' + name.split(' ')[0] + '. We have it, and we’ll come back to you with times.' + (closed ? ' We’re normally closed that day, so give us a chance to see what we can do.' : ''));
      f.reset();
    } catch (err){ show('bad', 'That didn’t send. Ring us on 01 559 0783 and we’ll take it down.'); console.warn(err); }
  });
})();
