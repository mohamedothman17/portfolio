/* Botanica desk: shared owner-area shell. Hand-drawn salon icon set, the map of the desk (groups, areas, tabs, search,
   favourites, icons only), the bottom bar on phones, the small salon loaders (scissors / colour bowl / foam) with a data-picked line, and the foam toast.
   UI only: it never changes data. Loaded before each page's own script (dashboard.js, mod-*.js). */
(function(){
  'use strict';
  const I = {
    scissors: '<g class="blade b1"><circle cx="6.5" cy="18" r="2.8"/><path d="M8.6 16.2 19.5 4.5"/></g><g class="blade b2"><circle cx="17.5" cy="18" r="2.8"/><path d="M15.4 16.2 4.5 4.5"/></g><circle cx="12" cy="12.55" r=".75" fill="currentColor" stroke="none"/>',
    comb: '<path d="M3 8.5h18v3H3z"/><path class="teeth" d="M4.6 11.5v6.5M7 11.5v6.5M9.4 11.5v6.5M11.8 11.5v6.5M14.2 11.5v6.5M16.6 11.5v4.5M19 11.5v4.5"/>',
    brush: '<g transform="rotate(-38 12 12)"><rect x="9" y="1.6" width="6" height="11.4" rx="3"/><path d="M7 3.8h2M7 6.4h2M7 9h2M7 11.6h2M15 3.8h2M15 6.4h2M15 9h2M15 11.6h2"/><path d="M11 13h2l.5 9.2h-3z"/></g>',
    dryer: '<circle cx="8" cy="9" r="5"/><circle cx="8" cy="9" r="1.7"/><path d="M12.7 6.8H17v4.4h-4.3"/><path d="M7 14l-1.1 7h3.2l1.1-5.8"/><g class="air"><path d="M18.6 7.4h4"/><path d="M19.4 9h4.1"/><path d="M18.6 10.6h4"/></g>',
    bowl: '<path d="M3 12.2h18c0 4.3-4 7.3-9 7.3s-9-3-9-7.3z"/><path d="M9.2 19.3 8.8 21h6.4l-.4-1.7"/><path class="mix" d="M7.5 14.3c1.6.9 3.1.1 4.3-.1s2.8-.3 4.6.5"/><g class="tbrush"><path d="M10.5 2.4 14.4 10"/><path d="M13.4 9.6l2.1-1.1 1.5 2.7-2.1 1.1z"/></g>',
    foil: '<path d="M5 3h10.5L19 6.5V21H5z"/><path d="M15.5 3v3.5H19"/><path d="M8.5 9h7M8.5 12.5h7M8.5 16h4.5"/>',
    swatch: '<circle cx="12" cy="4" r="2"/><path d="M10.9 5.6h2.2l1.2 15.4h-4.6z" transform="rotate(32 12 4)"/><path d="M10.9 5.6h2.2l1.2 15.4h-4.6z" transform="rotate(16 12 4)"/><path d="M10.9 5.6h2.2l1.2 15.4h-4.6z"/><path d="M10.9 5.6h2.2l1.2 15.4h-4.6z" transform="rotate(-16 12 4)"/><path d="M10.9 5.6h2.2l1.2 15.4h-4.6z" transform="rotate(-32 12 4)"/>',
    mirror: '<path d="M6 20V10a6 6 0 0 1 12 0v10z"/><path d="M8.6 20v-9.6a3.4 3.4 0 0 1 6.8 0V20"/><path d="M4 21h16"/><path d="M10.6 10.2l2-2"/>',
    chair: '<path d="M7.6 11V5.6A1.6 1.6 0 0 1 9.2 4h5.6a1.6 1.6 0 0 1 1.6 1.6V11"/><path d="M5.2 11h13.6v2.6H5.2z"/><path d="M5.2 11V9.4M18.8 11V9.4"/><path d="M12 13.6v4.6"/><path d="M8.6 16.2h6.8"/><path d="M6.6 21l5.4-2.8 5.4 2.8"/>',
    leaf: '<path d="M12 21V10"/><path class="lf l1" d="M12 14c-4.5 0-7-3-7-8 4.5 0 7 3 7 8z"/><path class="lf l2" d="M12 11.5c0-4.5 2.4-7.5 7-7.5 0 4.5-2.5 7.5-7 7.5z"/>',
    bubbles: '<circle class="bb b1" cx="9" cy="14" r="5"/><circle class="bb b2" cx="17" cy="7.5" r="3"/><circle class="bb b3" cx="17.8" cy="17.6" r="2"/><path d="M6.4 12.4a3 3 0 0 1 2-1.9"/>',
    head: '<path d="M8 21v-3.4c-2-1.4-3-3.7-3-6.3C5 7 8.1 3.5 12.2 3.5S19 6.6 19 10.4l1.4 3.1-1.6.6v2.4c0 .9-.7 1.5-1.6 1.5H15V21"/><path d="M5.4 9.2c2.1-.4 4.4-2.4 5.3-4.8 1.7 2.7 4.5 3.9 7.6 3.8"/>',
    bottle: '<path d="M10 2.5h4v3h-4z"/><path d="M9 5.5h6l1.5 3V21h-9V8.5z"/><path d="M7.5 12h9"/><path d="M12 14.2v4.6M12 16.4c-1.6 0-2.4-1-2.4-2.2 1.5 0 2.4.8 2.4 2.2zM12 16.4c0-1.4.9-2.2 2.4-2.2 0 1.3-.8 2.2-2.4 2.2z"/>',
    spray: '<path d="M8.6 8h5.2v2.6l2.2 2.2V21H6.4v-8.2l2.2-2.2z"/><path d="M8.6 8V5h5.8l1.8 1.4"/><g class="mist"><path d="M18.4 4.8h2.4"/><path d="M18.4 2.6l2-1"/><path d="M18.4 7l2 1"/></g>',
    receipt: '<path d="M6 3h12v17.5l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><path d="M9 7.5h6M9 10.5h6M9 13.5h3.6"/>',
    card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 9.5h18"/><path d="M6.5 14.5h4"/><path d="M15 13.2c1 .2 1.7 1 1.7 2-1 0-1.8-.7-1.7-2z"/>',
    letter: '<path d="M3.5 6h17v12h-17z"/><path d="M3.5 6.6 12 13l8.5-6.4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path class="hand" d="M12 7v5l3.2 2"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.4-3.6 2.6-5.6 5.5-5.6s5.1 2 5.5 5.6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.6 14.6c2.6-.3 4.5 1.4 4.9 4.4"/>',
    laurel: '<path d="M9 20.5c-3.4-1.8-5.4-5.6-4.8-10.5M15 20.5c3.4-1.8 5.4-5.6 4.8-10.5"/><ellipse cx="4.4" cy="8.4" rx="1.1" ry="2.3" transform="rotate(-15 4.4 8.4)"/><ellipse cx="4.2" cy="13" rx="1.1" ry="2.3" transform="rotate(-45 4.2 13)"/><ellipse cx="5.9" cy="17.2" rx="1.1" ry="2.3" transform="rotate(-65 5.9 17.2)"/><ellipse cx="19.6" cy="8.4" rx="1.1" ry="2.3" transform="rotate(15 19.6 8.4)"/><ellipse cx="19.8" cy="13" rx="1.1" ry="2.3" transform="rotate(45 19.8 13)"/><ellipse cx="18.1" cy="17.2" rx="1.1" ry="2.3" transform="rotate(65 18.1 17.2)"/>',
    crown: '<path d="M4.5 17.5 3.5 8l4.8 3.6L12 5l3.7 6.6L20.5 8l-1 9.5z"/><path d="M4.5 20.5h15"/><circle cx="12" cy="13.6" r="1.1"/>',
    badge: '<rect x="4.5" y="6" width="15" height="14" rx="2"/><path d="M9.5 6V3.5h5V6"/><circle cx="12" cy="11.6" r="2.2"/><path d="M8.4 17.2c.6-1.8 2-2.8 3.6-2.8s3 1 3.6 2.8"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
    moon: '<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    tag: '<path d="M3.5 4.5h8.2l8.8 8.8-7.2 7.2-9.8-9.8z"/><circle cx="7.9" cy="8.7" r="1.5"/>',
    rise: '<path d="M4 3.5V20.5h16.5"/><path d="M7.5 16.5c2.5 0 3-5 5.5-5s3 1.5 4 0 1.5-4 3-5.5"/><path d="M16.8 5.2 20.2 5.6 19.8 9"/>',
    find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 20.5 20.5"/>',
    star: '<path d="M12 3.4l2.7 5.5 6 .9-4.4 4.2 1.1 6L12 17.2 6.6 20l1.1-6-4.4-4.2 6-.9z"/>',
    more: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    chev: '<path d="M7 10l5 5 5-5"/>',
    fold: '<path d="M4 4.5h16v15H4z"/><path d="M9.5 4.5v15"/><path d="M16 9.5 13.5 12 16 14.5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const ic = (n, cls) => `<svg class="ic ic-${n}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${I[n] || ''}</svg>`;

  /* ---------- v20: the map of the desk. One place for every page: group > area > tab > section ----------
     area: g group, n name, i icon, ex the line under the icon, say the sentence at the top of the area,
           act its main action, tabs its pages.
     tab:  n name, to address, need permission, secs its sections [label, address], opt a key in desk-pages.json
           (listed only once that file exists), own false = not for someone who sees only their own clients,
           show = scroll to this part on arrival, act = a main action of its own.
     need: 'area' = may view; 'area:edit' = may change; an array = any of them; 'access' = owner, manager or settings approver.
     act.do: the button to press on arrival. "~selector" only scrolls to it and points at it. Without a match the person simply lands on the page. */
  const GROUPS = [['today', 'Today'], ['clients', 'Clients'], ['sell', 'Sell'], ['marketing', 'Marketing'], ['money', 'Money'], ['team', 'Team']];
  const AREAS = [
    { id: 'overview', g: 'today', n: 'Overview', i: 'mirror', ex: "What's happening right now", tabs: [{ id: 'overview', n: 'Overview', to: 'dashboard.html#overview' }] },
    { id: 'calendar', g: 'today', n: 'Diary', i: 'comb', ex: 'Bookings and chairs', say: 'Every booking by day, week and stylist. Drag one to move it.',
      act: { n: 'New booking', to: 'dashboard.html#calendar', do: '[data-act="new-booking"]', need: 'calendar:edit' },
      tabs: [{ id: 'calendar', n: 'Diary', to: 'dashboard.html#calendar', need: 'calendar' }] },
    { id: 'inbox', g: 'today', n: 'Messages', i: 'letter', ex: 'Every chat and reminder in one place', say: 'Answer clients, and check each message before it goes out.',
      act: { n: "See what's ready to send", to: 'notify.html#queue', need: 'notify' },
      tabs: [
        { id: 'inbox', n: 'Inbox', to: 'inbox.html#inbox', need: 'inbox', secs: [['Chats', 'inbox.html#inbox'], ['Saved replies', 'inbox.html#replies'], ['Reply times', 'inbox.html#analytics']] },
        { id: 'notify', n: 'To send', to: 'notify.html#queue', need: 'notify', also: ['notify.html#triggers', 'notify.html#broadcast', 'notify.html#log', 'notify.html#consent'] },
        { id: 'accounts', n: 'Connected accounts', to: 'inbox.html#connections', need: 'inbox' }] },
    { id: 'crm', g: 'clients', n: 'Clients', i: 'people', ex: 'Who they are and what they need next', say: 'Find a client, see their story and what to do next.',
      act: { n: 'New client', to: 'dashboard.html#clients', do: '[data-act="new-client"]', need: 'clients:edit' },
      tabs: [
        { id: 'everyone', n: 'Everyone', to: 'crm.html#clients', need: 'clients', secs: [['Client story', 'crm.html#clients'], ['Contact details', 'dashboard.html#clients'], ['Debs and weddings', 'crm.html#events', 1], ['Who comments and likes', 'crm.html#engagement', 1], ['AI settings', 'crm.html#ai', 1]] },
        { id: 'labels', n: 'Labels & follow-ups', to: 'crm.html#labels', need: 'clients', own: false, secs: [['Labels and follow-ups', 'crm.html#labels'], ['Birthdays and occasions', 'crm.html#occasions'], ['Waitlist', 'crm.html#waitlist'], ['Due to rebook', 'crm.html#rebook']],
          act: { n: 'New label', to: 'crm.html#labels', do: '[data-act="lb-def-new"]', need: 'clients:edit' } },
        { id: 'members', n: 'Members', to: 'members.html#members', need: 'members', own: false, secs: [['Members', 'members.html#members'], ['Numbers', 'members.html#overview'], ['Gloss Club', 'crm.html#club'], ['Referrals', 'crm.html#referrals']] },
        { id: 'reviews', n: 'Reviews', to: 'members.html#reviews', need: 'members', own: false, secs: [['Reviews received', 'members.html#reviews'], ['Ask for a review', 'crm.html#reviews']] }] },
    { id: 'services', g: 'sell', n: 'Services & prices', i: 'swatch', ex: 'What you do and what it costs', say: 'Change a name, length or price here and the booking page follows.',
      act: { n: 'Add a service', to: 'dashboard.html#services', do: '~[data-act="add-svc"]', need: 'settings:edit' },
      tabs: [
        { id: 'services', n: 'Services & prices', to: 'dashboard.html#services', need: 'settings' },
        { id: 'smart-pricing', n: 'Smart pricing', to: 'smart-pricing.html', need: 'pricing', opt: 'smart-pricing' },
        { id: 'tryon-settings', n: 'Try-on', to: 'tryon-settings.html', need: 'settings', opt: 'tryon-settings' }] },
    { id: 'offers', g: 'sell', n: 'Offers', i: 'tag', ex: 'Discounts, bundles, vouchers and popups', say: 'Every offer, discount, voucher and popup is made and changed here.',
      act: { n: 'New offer', to: 'offers.html#offers', do: '[data-act="new"]', need: 'members:edit' },
      tabs: [
        { id: 'offers', n: 'Offers', to: 'offers.html#offers', need: 'members', also: ['offers.html#new', 'offers.html#edit', 'offers.html#offer'], secs: [['Offers', 'offers.html#offers'], ['How offers are doing', 'members.html#offers']] },
        { id: 'discounts', n: 'Discounts', to: 'offers.html#discounts', need: 'members', also: ['discounts.html'] },
        { id: 'vouchers', n: 'Gift vouchers', to: 'offers.html#vouchers', need: 'members' },
        { id: 'popups', n: 'Popups', to: 'popups.html', need: 'members', opt: 'popups', act: { n: 'All popups', to: 'popups.html', need: 'members' }, also: ['offers.html#popups', 'members.html#signup', 'members.html#recover'] },
        { id: 'partners', n: 'Partners', to: 'partners.html', need: 'members', opt: 'partners', act: { n: 'Add a partner', to: 'partners.html', do: '[data-pt="new"]', need: 'members:edit' } },
        { id: 'rewards', n: 'Surprise rewards', to: 'offers.html#rewards', need: 'members', secs: [['Rewards', 'offers.html#rewards'], ['Log and odds check', 'members.html#perks']] }] },
    { id: 'products', g: 'sell', n: 'Shop', i: 'bottle', ex: 'Products and downloads', say: 'Add a product or a download, watch orders and stock.',
      act: { n: 'New product', to: 'products.html#products', do: '#viewTools [data-act="new"]', need: 'content:edit' },
      tabs: [
        { id: 'products', n: 'Products', to: 'products.html#products', need: ['content', 'finance', 'calendar:edit'], opt: 'products', also: ['products.html#edit'], secs: [['Products', 'products.html#products'], ['Reviews', 'products.html#reviews'], ['Tests', 'products.html#tests'], ['Add many at once', 'products.html#import'], ['Delivery and returns', 'products.html#settings']] },
        { id: 'orders', n: 'Orders', to: 'products.html#orders', need: ['content', 'finance', 'calendar:edit'], opt: 'products' },
        { id: 'stock', n: 'Stock', to: 'finance.html#inventory', need: 'finance' }] },
    { id: 'courses', g: 'sell', n: 'Academy', i: 'head', ex: 'Courses, students and models', say: 'Build a course, answer students and choose models.',
      act: { n: 'New course', to: 'courses-admin.html#courses', do: '#viewTools [data-act="new"]', need: 'courses:edit' },
      tabs: [
        { id: 'courses', n: 'Courses', to: 'courses-admin.html#courses', need: 'courses', opt: 'courses-admin', also: ['courses-admin.html#edit'], secs: [['Courses', 'courses-admin.html#courses'], ['Dates and seats', 'courses-admin.html#days'], ['Files and space', 'courses-admin.html#storage']] },
        { id: 'students', n: 'Students', to: 'courses-admin.html#students', need: 'courses', opt: 'courses-admin', secs: [['Students', 'courses-admin.html#students'], ['Work to check', 'courses-admin.html#handins'], ['Results', 'courses-admin.html#results']] },
        { id: 'models', n: 'Models', to: 'courses-admin.html#models', need: 'courses', opt: 'courses-admin' }] },
    { id: 'editor', g: 'marketing', n: 'Website', i: 'brush', ex: 'Change words, photos and pages', say: 'Change what clients see. Nothing goes live until you publish it.',
      act: { n: 'See the live site', to: 'index.html', out: 1 },
      tabs: [
        { id: 'editor', n: 'Website', to: 'editor.html', need: 'content', opt: 'editor' },
        { id: 'trial', n: 'Sample content', to: 'demo-content.html', need: 'content', out: 1 }] },
    { id: 'content', g: 'marketing', n: 'Posts', i: 'dryer', ex: 'Plan and prepare social posts', say: 'Write a post, pick a day and send it for a yes.',
      act: { n: 'New post', to: 'content.html#calendar', do: '[data-act="post-new"]', need: 'content:edit' },
      tabs: [{ id: 'content', n: 'Calendar', to: 'content.html#calendar', need: 'content', also: ['content.html#post'] }, { id: 'queue', n: 'Waiting for a yes', to: 'content.html#queue', need: 'content' }] },
    { id: 'analytics', g: 'marketing', n: 'Results', i: 'rise', ex: 'What brings people in', say: 'See what brings people in and who comes back.',
      act: { n: 'Download the numbers', to: 'analytics.html#overview', do: '[data-act="export"]', need: 'analytics' },
      tabs: [{ id: 'results', n: 'Overview', to: 'analytics.html#overview', need: 'analytics' }, { id: 'cohorts', n: 'Coming back', to: 'analytics.html#cohorts', need: 'analytics' }, { id: 'team', n: 'Team', to: 'analytics.html#team', need: 'analytics' }, { id: 'pixels', n: 'Ad pixels', to: 'analytics.html#pixels', need: 'analytics' }] },
    { id: 'finance', g: 'money', n: 'Money', i: 'receipt', ex: 'Till, invoices, costs and payouts', say: 'Take a payment, record a cost and see what is left.',
      act: { n: 'Open the till', to: 'finance.html#pos', need: 'finance:edit' },
      tabs: [
        { id: 'finance', n: 'Finance', to: 'finance.html#overview', need: 'finance', secs: [['Overview', 'finance.html#overview'], ['Till', 'finance.html#pos'], ['Invoices', 'finance.html#invoices'], ['Costs', 'finance.html#expenses'], ['VAT', 'finance.html#vat'], ['Staff pay', 'finance.html#pay'], ['Vouchers and deposits', 'finance.html#vouchers'], ['Reports', 'finance.html#reports'], ['For the accountant', 'finance.html#export'], ['Finance settings', 'finance.html#settings']] },
        { id: 'payments', n: 'Payments', to: 'payments.html#payments', need: 'payments', secs: [['Payments', 'payments.html#payments'], ['Payment links', 'payments.html#links'], ['Memberships', 'payments.html#subs'], ['Deposit rules', 'payments.html#rules'], ['Card providers', 'payments.html#providers'], ['Going live', 'payments.html#setup']] },
        { id: 'payouts', n: 'Payouts', to: 'payments.html#payouts', need: 'payments', secs: [['Payouts', 'payments.html#payouts'], ['Match with the bank', 'payments.html#reconcile']] }] },
    { id: 'staff', g: 'team', n: 'Team', i: 'chair', ex: 'People, rota and who can do what', say: 'Photos, working days, time off and what each person can open.',
      act: { n: 'Add a stylist', to: 'dashboard.html#staff', do: '[data-act="add-staff"]', need: 'staff:edit' },
      tabs: [
        { id: 'staff', n: 'Staff', to: 'dashboard.html#staff', need: 'staff' },
        { id: 'recommend', n: 'Recommendations', to: 'dashboard.html#staff?recommend', need: 'access', show: '.rc-panel', opt: 'recommend' },
        { id: 'access', n: 'Access', to: 'access.html#people', need: 'access', secs: [['People', 'access.html#people'], ['Roles', 'access.html#roles'], ['Who did what', 'access.html#audit']],
          act: { n: 'Invite someone', to: 'access.html#people', do: '~#invName', need: 'settings:edit' } },
        { id: 'tasks', n: 'Tasks', to: 'access.html#tasks', need: 'access', act: { n: 'Give someone a task', to: 'access.html#tasks', do: '~#tkTitle', need: 'access' } }] },
    { id: 'settings', g: 'team', n: 'Settings', i: 'clock', ex: 'Hours, sounds, reminders', say: 'Opening hours, the cancellation policy, sounds and your data.',
      act: { n: 'Change the hours', to: 'dashboard.html#settings', do: '~[data-hday]', need: 'settings:edit' },
      tabs: [{ id: 'settings', n: 'Settings', to: 'dashboard.html#settings', need: 'settings' }] }
  ];
  /* "What do you want to do?": [what it says, other words people use, where, button, permission] */
  const DO = [
    ['Add a booking', 'new appointment walk-in walkin phone book someone in reservation', 'dashboard.html#calendar', '[data-act="new-booking"]', 'calendar:edit'],
    ["See today's bookings", 'diary calendar schedule appointments who is in', 'dashboard.html#calendar', '', 'calendar'],
    ['Answer a message', 'reply chat dm instagram whatsapp facebook inbox email comment', 'inbox.html#inbox', '', 'inbox'],
    ['Write a saved reply', 'template canned answer quick reply', 'inbox.html#replies', '[data-act="tpl-new"]', 'inbox:edit'],
    ['Message a group of clients', 'broadcast bulk send text everyone newsletter campaign segment', 'notify.html#broadcast', '', 'notify:edit'],
    ['Check messages before they go out', 'approve send queue waiting drafts to send', 'notify.html#queue', '', 'notify'],
    ['Change a reminder', 'appointment reminder text sms wording 24 hours 2 hours automatic message', 'notify.html#triggers', '', 'notify:edit'],
    ['Stop messages to a client', 'opt out unsubscribe consent marketing permission gdpr', 'notify.html#consent', '', 'notify:edit'],
    ['Connect Instagram or WhatsApp', 'accounts social facebook tiktok google link login', 'inbox.html#connections', '', 'inbox:edit'],
    ['Find a client', 'search customer history notes formula phone number lookup', 'crm.html#clients', '~#crmQ, ~#cq, ~input[type=search]', 'clients'],
    ['Add a client', 'new customer create contact', 'dashboard.html#clients', '[data-act="new-client"]', 'clients:edit'],
    ['Add a label', 'tag vip mark client category', 'crm.html#labels', '[data-act="lb-def-new"]', 'clients:edit', 'own'],
    ['See follow-ups due', 'call back remind me to do client today late', 'crm.html#labels', '', 'clients', 'own'],
    ['Add someone to the waitlist', 'cancellation list fill a gap free slot', 'crm.html#waitlist', '', 'clients:edit', 'own'],
    ['See who is due back', 'rebook overdue lapsed not been in a while', 'crm.html#rebook', '', 'clients', 'own'],
    ['Ask for a Google review', 'rating stars feedback request', 'crm.html#reviews', '', 'clients:edit', 'own'],
    ['Read and publish reviews', 'rating stars feedback testimonials moderate', 'members.html#reviews', '', 'members'],
    ['Change a price', 'cost increase service price list menu', 'dashboard.html#services', '~[data-f="price"]', 'settings:edit'],
    ['See smart price ideas', 'smart pricing margin profit cost raise prices quiet busy', 'smart-pricing.html', '', 'pricing', 'smart-pricing'],
    ['Add a service', 'new treatment cut colour menu', 'dashboard.html#services', '~[data-act="add-svc"]', 'settings:edit'],
    ['Make an offer', 'new deal bundle package promotion sale special christmas season', 'offers.html#offers', '[data-act="new"]', 'members:edit'],
    ['Add a discount', 'percent off money off reduce price sale promo code coupon', 'offers.html#discounts', '#viewTools [data-act="d-new"]', 'members:edit'],
    ['Create a gift voucher', 'gift card code present', 'offers.html#vouchers', '~#view form input, ~#view .dbtn', 'members:edit'],
    ['Check a code', 'voucher discount code valid does it work', 'members.html#offers', '~#vcCode', 'members'],
    ['Add a partner', 'affiliate commission influencer creator link share earn', 'partners.html', '[data-pt="new"]', 'members:edit', 'partners'],
    ['Change a popup', 'pop up banner window sign up exit box', 'popups.html', '', 'members:edit'],
    ['Set surprise rewards', 'perks loyalty prize free treat odds', 'offers.html#rewards', '', 'members:edit'],
    ['Add a product', 'new shampoo shop item sell upload digital product download ebook', 'products.html#products', '#viewTools [data-act="new"]', 'content:edit', 'products'],
    ['Upload many products', 'import csv bulk spreadsheet list', 'products.html#import', '', 'content:edit', 'products'],
    ['Read or approve product reviews', 'rating stars customers opinion', 'products.html#reviews', '', 'content', 'products'],
    ['Test two versions of a product page', 'a/b ab test compare', 'products.html#tests', '', 'content', 'products'],
    ['See shop orders', 'sales bought delivery collect post parcel', 'products.html#orders', '', ['content', 'finance', 'calendar:edit'], 'products'],
    ['Order stock', 'inventory low running out supplier purchase order', 'finance.html#inventory', '', 'finance:edit'],
    ['Upload a course', 'new class lesson video academy training online add course', 'courses-admin.html#courses', '#viewTools [data-act="new"]', 'courses:edit', 'courses-admin'],
    ['Set a course date', 'session seats schedule class day', 'courses-admin.html#days', '', 'courses:edit', 'courses-admin'],
    ['Answer a course request', 'enrolment student sign up join', 'courses-admin.html#students', '', 'courses:edit', 'courses-admin'],
    ['Choose a model', 'hair model application free cut volunteer', 'courses-admin.html#models', '', 'courses:edit', 'courses-admin'],
    ['Change the website', 'edit page words text photo picture homepage publish', 'editor.html', '', 'content:edit', 'editor'],
    ['Write a social post', 'instagram caption reel story facebook tiktok content', 'content.html#calendar', '[data-act="post-new"]', 'content:edit'],
    ['Approve a post', 'yes check waiting queue', 'content.html#queue', '', 'content:approve'],
    ['See where clients come from', 'analytics visitors traffic source stats numbers google', 'analytics.html#overview', '', 'analytics'],
    ['Add an ad pixel', 'meta facebook google tag tracking ads', 'analytics.html#pixels', '', 'analytics:edit'],
    ['Take a payment', 'till checkout charge card cash sale pay pos', 'finance.html#pos', '', 'finance:edit'],
    ['Send a payment link', 'pay online request money', 'payments.html#links', '', 'payments:edit'],
    ['Refund someone', 'give money back return', 'payments.html#payments', '', 'payments:approve'],
    ['Change the deposit', 'no show fee booking deposit rule', 'payments.html#rules', '', 'payments:edit'],
    ['Find an invoice', 'receipt bill print', 'finance.html#invoices', '', 'finance'],
    ['Record a cost', 'expense spend bill rent supplier', 'finance.html#expenses', '', 'finance:edit'],
    ['See staff pay', 'wages payroll commission tips salary', 'finance.html#pay', '', 'finance'],
    ['Close the day', 'z report end of day cash up', 'finance.html#reports', '~[data-act="z-close"]', 'finance:edit'],
    ['Send the books to the accountant', 'export csv vat tax xero sage', 'finance.html#export', '', 'finance'],
    ['Add a stylist', 'new staff person hire team member', 'dashboard.html#staff', '[data-act="add-staff"]', 'staff:edit'],
    ['Add time off', 'holiday sick day leave rota hours', 'dashboard.html#staff', '~[data-act="edit-staff"]', 'staff:edit'],
    ['Add a staff photo', 'picture portrait upload', 'dashboard.html#staff', '~.staff-card label.dbtn', 'staff:edit'],
    ['Choose who gets recommended', 'boost stylist suggestion pause', 'dashboard.html#staff?recommend', '~.rc-panel', 'access'],
    ['Invite someone to the desk', 'login access account permission role password', 'access.html#people', '~#invName', 'access'],
    ['Give someone a task', 'job to do assign', 'access.html#tasks', '~#tkTitle', 'access'],
    ['Change the haircut try-on', 'hairstyle ai picture preview cut limit cloudflare', 'tryon-settings.html', '', 'settings:edit', 'tryon-settings'],
    ['Change the opening hours', 'open close times holiday closed', 'dashboard.html#settings', '~[data-hday]', 'settings:edit'],
    ['Change the sounds', 'ring alert noise notification mute', 'dashboard.html#settings', '~#sndPanel', 'settings:edit'],
    ['Change the cancellation policy', 'terms late notice rules', 'dashboard.html#settings', '~#cxl', 'settings:edit'],
    ['Back up or download data', 'export csv spreadsheet', 'dashboard.html#settings', '~[data-act="csv"]', 'settings']
  ];
  const RL = window.BotanicaRoles;
  const page = document.body.dataset.page || '';
  const onDash = page === 'dashboard';
  const FILE = ({ smartprice: 'smart-pricing' }[page] || page) + '.html';
  const HOME = { dashboard: 'overview', inbox: 'inbox', notify: 'queue', crm: 'clients', members: 'overview', finance: 'overview', payments: 'providers', content: 'calendar', analytics: 'overview', access: 'people', products: 'products', 'courses-admin': 'courses', offers: 'offers' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // a page-to-page fade that the browser drops is not an error worth reporting
  const calm = t => { if (t) ['ready', 'finished', 'updateCallbackDone'].forEach(k => { try { t[k].catch(() => {}); } catch (x) {} }); };
  calm(document.activeViewTransition); // a slow page can start its transition before this file runs
  ['pageswap', 'pagereveal'].forEach(n => addEventListener(n, e => calm(e.viewTransition)));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ls = { get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  // pages added by later builds: assets/desk-pages.json says which files exist (never probed, so no 404s). The last answer is kept, so nothing jumps.
  let ON = ls.get('botanica.desk.pages') || { editor: true, products: true, 'courses-admin': true, recommend: true };
  const canOne = a => { if (!a) return true; if (!RL) return true;
    if (a === 'access') return ['owner', 'manager'].includes(RL.me().role) || RL.can('settings', 'approve');
    if (a === 'pricing'){ const r = RL.me().role; return ['owner', 'manager'].includes(r) || (RL.BUILTIN && !RL.BUILTIN[r] && RL.can('finance', 'edit') && RL.can('members', 'edit')); } // the same test as the page itself
    const p = a.split(':'); return RL.can(p[0], p[1] || 'view'); };
  const can = n => Array.isArray(n) ? n.some(canOne) : canOne(n);
  const scoped = () => !!(RL && RL.scopeStaffId && RL.scopeStaffId());
  const has = k => !k || ON[k] === true || FILE === k + '.html';
  const tabOK = t => can(t.need) && has(t.opt) && !(t.own === false && scoped());
  const tabsOf = a => a.tabs.filter(tabOK);
  const allowed = id => { const a = AREAS.find(x => x.id === id); return a ? tabsOf(a).length > 0 : true; };
  // on the dashboard its own views stay hash links, so nothing reloads
  const link = to => { const [f, h] = to.split('#'); return f === FILE && h && document.querySelector('.dash-main') ? '#' + h : to; };
  // where am I: the first part of the hash (#edit=12, #edit/12 and #staff?x all count as their first word), or the page's first view
  const word = h => { let w = String(h || '').replace(/^#/, ''); try { w = decodeURIComponent(w); } catch (e) {} return w.split(/[?=\/]/)[0]; };
  const keyOf = to => { const [f, h] = to.split('#'); return f + '#' + (word(h) || HOME[f.replace('.html', '')] || ''); };
  function where(){
    const raw = location.hash.replace(/^#/, ''), full = FILE + '#' + raw, key = keyOf(FILE + '#' + raw);
    let hit = null;
    AREAS.forEach(a => a.tabs.forEach(t => { if (t.to === full && /\?/.test(full)) hit = hit || { a, t }; }));
    if (!hit) AREAS.forEach(a => a.tabs.forEach(t => { if (hit) return; if ((t.to.indexOf('?') < 0 && keyOf(t.to) === key) || (t.secs || []).some(s => keyOf(s[1]) === key) || (t.also || []).some(x => keyOf(x) === key)) hit = { a, t }; }));
    if (!hit) AREAS.forEach(a => a.tabs.forEach(t => { if (!hit && t.to.split('#')[0] === FILE) hit = { a, t }; }));
    return hit ? Object.assign(hit, { key }) : { a: AREAS[0], t: AREAS[0].tabs[0], key };
  }
  /* what each person keeps: the every-day list at the top (their favourites), closed groups, icons only.
     A key is "area" (the whole area) or "area/tab" (one page of it); an area's first tab counts as the area. */
  const USUAL = ['calendar', 'crm', 'inbox', 'finance']; // appointments, clients, messages, money
  const UK = () => 'botanica.desk.' + (RL ? RL.me().id : 'u-owner');
  const areaBy = id => AREAS.find(x => x.id === id);
  const tidyKey = k => { const [i, j] = String(k).split('/'), a = areaBy(i); if (!a) return ''; if (!j || j === a.tabs[0].id) return i; return a.tabs.some(t => t.id === j) ? i + '/' + j : ''; };
  const uniqKeys = l => [...new Set(l.map(tidyKey).filter(Boolean))];
  const my = Object.assign({ fav: [], shut: [], mini: false }, ls.get(UK()) || {});
  // favourites saved before the usual four existed are kept, after them
  my.fav = uniqKeys(my.v === 2 ? my.fav : USUAL.concat(my.fav || [])); my.v = 2;
  const keep = () => ls.set(UK(), my);
  // what this person may open out of the list; the rest stays saved but is never shown
  const entry = k => { const [i, j] = k.split('/'), a = areaBy(i), ts = a ? tabsOf(a) : [], t = j ? ts.find(x => x.id === j) : ts[0]; return t ? { k, a, t, area: !j } : null; };
  const mine = () => my.fav.map(entry).filter(Boolean);
  // counts that already exist in the demo data: unread messages, follow-ups due
  function counts(){
    const o = {}, rd = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
    const th = rd('botanica.inbox.threads'); if (Array.isArray(th)) o.inbox = [th.filter(t => t.unread && !t.history).length, 'unread'];
    const lb = rd('botanica.labels.v1'), d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (lb && Array.isArray(lb.follow) && !scoped()) o.crm = [lb.follow.filter(f => !f.done && f.due && String(f.due).slice(0, 10) <= today).length, 'follow-ups due'];
    return o;
  }

  /* an action: go there, then press its button (or point at it) once it is on the page */
  const PEND = 'sb-desk-do';
  function press(sel, ms){
    const t0 = Date.now(), tick = () => {
      for (const one of sel.split(/,\s*(?=~|[#.\[])/)){
        const point = one[0] === '~', el = [...document.querySelectorAll(point ? one.slice(1) : one)].find(e => e.getClientRects().length && !e.disabled && !e.closest('.dash-side, .desk-find-box'));
        if (!el) continue;
        if (!point){ el.click(); return; }
        el.scrollIntoView({ block: 'center', behavior: RM ? 'auto' : 'smooth' }); if (el.matches('a, button, input, select, textarea')) el.focus({ preventScroll: true });
        el.classList.add('desk-point'); setTimeout(() => el.classList.remove('desk-point'), 2400); return;
      }
      if (Date.now() - t0 < (ms || 6000)) setTimeout(tick, 120);
    };
    tick();
  }
  function go(to, sel, out){
    if (out){ window.open(to, '_blank', 'noopener'); return; }
    const [f, h] = to.split('#'), same = f === FILE;
    if (same && (h || '') === location.hash.slice(1) || same && !h){ if (sel) press(sel); return; }
    if (same){ location.hash = h; if (sel) setTimeout(() => press(sel), 260); return; }
    if (sel) try { sessionStorage.setItem(PEND, JSON.stringify({ f, sel, t: Date.now() })); } catch (e) {}
    location.href = to;
  }
  function pending(){ let p = null; try { p = JSON.parse(sessionStorage.getItem(PEND)); if (p) sessionStorage.removeItem(PEND); } catch (e) {} if (p && p.f === FILE && Date.now() - p.t < 20000) setTimeout(() => press(p.sel, 8000), 200); }

  /* ---------- shell ---------- */
  const side = document.querySelector('.dash-side');
  let mark = () => {};
  if (side){
    const main = document.querySelector('.dash-main');
    // brand
    const brand = side.querySelector('.dash-brand');
    if (brand){ brand.innerHTML = `${ic('leaf', 'sway')}<span>Botanica <small>desk</small></span>`; brand.setAttribute('href', 'dashboard.html'); brand.setAttribute('aria-label', 'Botanica desk, overview'); }
    // search
    const find = document.createElement('button'); find.type = 'button'; find.className = 'desk-find'; find.setAttribute('aria-haspopup', 'dialog');
    find.innerHTML = `${ic('find')}<span>What do you want to do?</span><kbd>Ctrl K</kbd>`; find.dataset.tip = 'What do you want to do?|Search every action';
    // the page's own sections stay in the page (their code marks and counts them); they are shown at the top of the area instead
    let nav = side.querySelector('nav'), sub = null;
    if (!onDash){ sub = nav; nav = document.createElement('div'); nav.setAttribute('role', 'navigation'); side.insertBefore(nav, sub || side.querySelector('.foot-s')); if (sub) sub.classList.add('desk-sub'); }
    nav.classList.add('desk-nav'); nav.setAttribute('aria-label', 'Owner desk'); nav.before(find);
    const item = (a, fav, top) => { const ts = tabsOf(a), t = fav || ts[0] || a.tabs[0], name = fav ? t.n : a.n;
      return `<a href="${esc(link(t.to))}" ${fav ? `data-fav="${a.id}/${t.id}"` : `data-desk="${a.id}"`}${top ? ' data-top' : ''}${ts.length ? '' : ' hidden'} data-tip="${esc(name)}|${esc(fav ? a.n : a.ex)}">${ic(a.i)}<span class="tx"><span class="lb">${esc(name)}</span><span class="ex">${esc(fav ? 'in ' + a.n : a.ex)}</span></span>${!fav && a.id === 'courses' && onDash ? '<span class="ct" id="ctCourses" hidden></span>' : ''}</a>`; };
    function build(){
      if (sub && nav.contains(sub)) nav.after(sub); // some pages move their own section list into the menu: keep it
      const top = mine(), up = new Set(top.filter(e => e.area).map(e => e.a.id)); // an area on top is moved there, not shown twice
      const oc = nav.querySelector('#ctCourses'), ct = oc && !oc.hidden ? oc.textContent : '';
      nav.innerHTML = `<div class="dg fav"><div class="dg-h"><span>Every day</span><button type="button" class="dk-pick" aria-haspopup="dialog" aria-label="Edit your every-day list">Edit</button></div><div class="dg-l">${top.map(e => item(e.a, e.area ? null : e.t, true)).join('') || '<p class="dg-none">Nothing here yet. Press Edit to add what you use most.</p>'}</div></div>` +
        GROUPS.map(([g, n]) => { const as = AREAS.filter(a => a.g === g && !up.has(a.id)), any = as.some(a => tabsOf(a).length), shut = my.shut.includes(g);
          return `<div class="dg" data-g="${g}"${any ? '' : ' hidden'}><button type="button" class="dg-h" aria-expanded="${!shut}" aria-controls="dg-${g}"><span>${n}</span>${ic('chev')}</button><div class="dg-l" id="dg-${g}"${shut ? ' hidden' : ''}>${as.map(a => item(a)).join('')}</div></div>`; }).join('');
      if (ct){ const c = nav.querySelector('#ctCourses'); if (c){ c.textContent = ct; c.hidden = false; } }
      badges();
    }
    function badges(){
      const n = counts();
      document.querySelectorAll('.desk-nav a[data-desk], .desk-tabs a[data-desk]').forEach(a => {
        const c = n[a.dataset.desk]; let b = a.querySelector('.dk-n');
        if (!c || !c[0]){ if (b) b.remove(); return; }
        if (!b){ b = document.createElement('span'); b.className = 'dk-n'; b.setAttribute('role', 'img'); a.appendChild(b); }
        const v = String(c[0]); if (b.dataset.n !== v){ b.dataset.n = v; b.setAttribute('aria-label', v + ' ' + c[1]); b.title = v + ' ' + c[1]; }
      });
    }
    function setFav(list){ my.fav = uniqKeys(list); keep(); build(); buildTabs(); mark(); }

    /* ---- choose the every-day list: buttons work by keyboard, dragging is the extra ---- */
    let pickBox = null, dragged = '';
    // reorder what is visible; keys this role cannot open keep their places in the saved list
    const order = vis => { let i = 0; const seen = new Set(mine().map(e => e.k)); return my.fav.map(k => seen.has(k) ? vis[i++] : k); };
    function paintPick(focus, said){
      const top = mine(), rest = AREAS.filter(a => tabsOf(a).length && !top.some(e => e.k === a.id));
      pickBox.querySelector('.dp-list').innerHTML = top.map((e, i) => { const n = e.area ? e.a.n : e.t.n;
        return `<li draggable="true" data-k="${e.k}">${ic(e.a.i)}<span class="dp-n"><b>${esc(n)}</b>${e.area ? '' : `<small>in ${esc(e.a.n)}</small>`}</span>
          <span class="dp-b"><button type="button" data-d="up" aria-label="Move ${esc(n)} up"${i ? '' : ' disabled'}>Up</button><button type="button" data-d="down" aria-label="Move ${esc(n)} down"${i < top.length - 1 ? '' : ' disabled'}>Down</button><button type="button" data-d="off" aria-label="Remove ${esc(n)} from the list">Remove</button></span></li>`; }).join('') || '<li class="dp-none">The list is empty. Add an area below.</li>';
      pickBox.querySelector('.dp-add').innerHTML = rest.map(a => `<li>${ic(a.i)}<span class="dp-n"><b>${esc(a.n)}</b><small>${esc(a.ex)}</small></span><span class="dp-b"><button type="button" data-add="${a.id}" aria-label="Add ${esc(a.n)} to the list">Add</button></span></li>`).join('') || '<li class="dp-none">Every area you can open is already on the list.</li>';
      if (said) pickBox.querySelector('[role=status]').textContent = said;
      if (focus){ const el = focus.map(f => pickBox.querySelector(f)).find(x => x && !x.disabled); if (el) el.focus(); }
    }
    function move(k, to){ const vis = mine().map(e => e.k), i = vis.indexOf(k); if (i < 0 || to < 0 || to >= vis.length) return false; vis.splice(i, 1); vis.splice(to, 0, k); setFav(order(vis)); return true; }
    function editList(){
      if (!pickBox){
        pickBox = document.createElement('dialog'); pickBox.className = 'desk-pick'; pickBox.setAttribute('aria-labelledby', 'dpT');
        pickBox.innerHTML = `<div class="dp-h"><h2 id="dpT">Your every-day list</h2><button type="button" class="df-x" data-close aria-label="Close">${ic('close')}</button></div>
          <div class="dp-body"><p class="dp-say">These sit at the top of the menu. The first four are also in the bar at the bottom of your phone. Saved for you only, on this device.</p>
          <ol class="dp-list" aria-label="On your list, in order"></ol><h3>Add an area</h3><ul class="dp-add"></ul></div>
          <div class="dp-f"><button type="button" class="dbtn" data-usual>Put back the usual four</button><button type="button" class="dbtn pri" data-close>Done</button></div><p class="sr" role="status"></p>`;
        document.body.appendChild(pickBox);
        pickBox.addEventListener('click', e => {
          if (e.target === pickBox || e.target.closest('[data-close]')){ pickBox.close(); return; }
          if (e.target.closest('[data-usual]')){ setFav(USUAL.slice()); paintPick(['[data-usual]'], 'The usual four are back.'); return; }
          const add = e.target.closest('[data-add]');
          if (add){ const i = [...pickBox.querySelectorAll('[data-add]')].indexOf(add), name = areaBy(add.dataset.add).n; setFav(my.fav.concat(add.dataset.add));
            const left = pickBox; paintPick(null, name + ' added.'); const b = left.querySelectorAll('.dp-add [data-add]'); (b[Math.min(i, b.length - 1)] || left.querySelector('[data-usual]')).focus(); return; }
          const d = e.target.closest('[data-d]'); if (!d) return;
          const li = d.closest('li'), k = li.dataset.k, vis = mine().map(x => x.k), i = vis.indexOf(k), name = li.querySelector('b').textContent, sel = `[data-k="${k}"] [data-d="`;
          if (d.dataset.d === 'off'){ setFav(my.fav.filter(x => x !== k)); paintPick(null, name + ' removed.'); const b = pickBox.querySelectorAll('.dp-list [data-d="off"]'); (b[Math.min(i, b.length - 1)] || pickBox.querySelector('[data-add]')).focus(); return; }
          const to = d.dataset.d === 'up' ? i - 1 : i + 1; if (move(k, to)) paintPick([sel + d.dataset.d + '"]', sel + (d.dataset.d === 'up' ? 'down' : 'up') + '"]'], `${name} is now number ${to + 1}.`);
        });
        const list = pickBox.querySelector('.dp-list');
        list.addEventListener('dragstart', e => { const li = e.target.closest('li[data-k]'); if (!li) return; dragged = li.dataset.k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragged); li.classList.add('drag'); });
        list.addEventListener('dragend', () => { dragged = ''; list.querySelectorAll('.drag').forEach(x => x.classList.remove('drag')); });
        list.addEventListener('dragover', e => { if (dragged && e.target.closest('li[data-k]')) e.preventDefault(); });
        list.addEventListener('drop', e => { const li = e.target.closest('li[data-k]'); if (!li || !dragged) return; e.preventDefault(); const k = dragged; dragged = '';
          if (li.dataset.k !== k && move(k, mine().findIndex(x => x.k === li.dataset.k))) paintPick(null, 'List reordered.'); });
        pickBox.addEventListener('close', () => { const b = nav.querySelector('.dk-pick'); if (b && b.getClientRects().length) b.focus(); });
      }
      if (pickBox.open) return; paintPick(); pickBox.showModal(); pickBox.querySelector('.dp-h [data-close]').focus();
    }
    nav.addEventListener('click', e => { if (e.target.closest('.dk-pick')) editList(); });
    build();
    nav.addEventListener('click', e => { const h = e.target.closest('button.dg-h'); if (!h) return; const g = h.parentElement.dataset.g, open = h.getAttribute('aria-expanded') !== 'true';
      h.setAttribute('aria-expanded', String(open)); h.nextElementSibling.hidden = !open; my.shut = my.shut.filter(x => x !== g); if (!open) my.shut.push(g); keep(); });
    // icons only
    const mini = document.createElement('button'); mini.type = 'button'; mini.className = 'desk-mini';
    const setMini = on => { document.body.classList.toggle('desk-icons', on); mini.setAttribute('aria-pressed', String(on)); mini.innerHTML = `${ic('fold')}<span>${on ? 'Show names' : 'Icons only'}</span>`; mini.dataset.tip = on ? 'Show names|Open the full menu' : 'Icons only|More room for your work'; };
    setMini(!!my.mini); mini.addEventListener('click', () => { my.mini = !my.mini; keep(); setMini(my.mini); hideTip(); });
    nav.after(mini);
    // the name and explanation as a tooltip while only icons show
    let tip = null; const hideTip = () => { if (tip) tip.hidden = true; };
    const showTip = el => { if (!document.body.classList.contains('desk-icons') || innerWidth <= 860) return; if (!tip){ tip = document.createElement('div'); tip.className = 'desk-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
      const [a, b] = el.dataset.tip.split('|'), r = el.getBoundingClientRect(); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b || '')}</span>`; tip.hidden = false; tip.style.left = r.right + 10 + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - tip.offsetHeight - 8, r.top + r.height / 2 - tip.offsetHeight / 2)) + 'px'; };
    side.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); });
    side.addEventListener('mouseleave', hideTip); side.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); el ? showTip(el) : hideTip(); }); side.addEventListener('focusout', hideTip); side.addEventListener('scroll', hideTip, { passive: true });

    /* ---- the top of each area: what it is for, its main action, its pages ---- */
    const bar = document.createElement('div'); bar.className = 'desk-area'; bar.id = 'deskArea';
    const top = main && main.querySelector('.dash-top'); if (top) top.before(bar);
    const h1 = document.getElementById('viewTitle'), tools = document.getElementById('viewTools') || document.getElementById('ntTools');
    const subLink = to => { const [f, h] = to.split('#'); return sub && f === FILE ? sub.querySelector(`a[href="#${CSS.escape(word(h))}"], a[href="${CSS.escape(FILE)}#${CSS.escape(word(h))}"]`) : null; };
    const count = to => { const a = subLink(to), c = a && a.querySelector('.ct'); return c && !c.hidden && c.textContent.trim() ? `<span class="ct">${esc(c.textContent.trim())}</span>` : ''; };
    const closed = to => { const a = subLink(to); return !!a && (a.hidden || a.style.display === 'none'); }; // the page hid it for this person
    let sig = '';
    function drawBar(){
      const w = where(), a = w.a, ts = tabsOf(a);
      document.body.dataset.area = a.id;
      bar.hidden = a.id === 'overview' || document.body.classList.contains('rl-denied'); if (bar.hidden) return;
      const own = document.getElementById('oaTabs'); // offers.html draws its own tab row
      const secs = (w.t.secs || []).filter(s => !closed(s[1]) && !(s[2] && scoped()));
      let act = w.t.act || a.act; if (act && (!can(act.need) || (!act.do && keyOf(act.to) === w.key))) act = null;
      const fk = tidyKey(a.id + '/' + w.t.id), isFav = my.fav.includes(fk), fname = fk === a.id ? a.n : w.t.n;
      const html = `<div class="da-h"><span class="da-ic">${ic(a.i)}</span><div class="da-t"><p class="da-n">${esc(a.n)}</p><p class="da-say">${esc(a.say || a.ex)}</p></div>
        <div class="da-r">${act ? `<button type="button" class="dbtn pri da-act" data-go>${esc(act.n)}</button>` : ''}<button type="button" class="da-star" aria-pressed="${isFav}" aria-label="${isFav ? 'Remove' : 'Add'} ${esc(fname)} ${isFav ? 'from' : 'to'} your every-day list" title="${isFav ? 'Remove from your every-day list' : 'Keep at the top of the menu'}">${ic('star')}</button></div></div>
        ${ts.length > 1 && !own ? `<div class="da-tabs" role="navigation" aria-label="${esc(a.n)} pages">${ts.map(t => `<a href="${esc(t.out ? t.to : link(t.to))}"${t.out ? ' target="_blank" rel="noopener"' : ''}${t === w.t ? ' aria-current="page"' : ''}>${esc(t.n)}${count(t.to)}</a>`).join('')}</div>` : ''}
        ${secs.length > 1 && !own ? `<div class="da-secs" role="navigation" aria-label="${esc(w.t.n)} sections">${secs.map(s => `<a href="${esc(link(s[1]))}"${keyOf(s[1]) === w.key || (s === secs[0] && !secs.some(x => keyOf(x[1]) === w.key)) ? ' aria-current="page"' : ''}>${esc(s[0])}${count(s[1])}</a>`).join('')}</div>` : ''}`;
      if (html !== sig){ const foc = document.activeElement && bar.contains(document.activeElement) ? document.activeElement.className + '|' + document.activeElement.textContent : ''; sig = html; bar.innerHTML = html;
        const go1 = bar.querySelector('[data-go]'); if (go1) go1.onclick = () => go(act.to, act.do, act.out);
        bar.querySelector('.da-star').onclick = () => { setFav(isFav ? my.fav.filter(x => x !== fk) : my.fav.concat(fk)); bar.querySelector('.da-star').focus(); };
        bar.querySelectorAll('.da-tabs, .da-secs').forEach(r => { const c = r.querySelector('[aria-current]'); if (c && r.scrollWidth > r.clientWidth) r.scrollLeft = c.offsetLeft - 14; });
        if (foc){ const el = [...bar.querySelectorAll('a, button')].find(x => x.className + '|' + x.textContent === foc); if (el) el.focus({ preventScroll: true }); } }
      if (own){ let r = document.getElementById('deskSecs'); if (!r){ r = document.createElement('div'); r.id = 'deskSecs'; r.className = 'da-secs desk-area'; r.setAttribute('role', 'navigation'); own.after(r); }
        r.hidden = secs.length < 2; r.setAttribute('aria-label', w.t.n + ' sections');
        r.innerHTML = secs.map(s => `<a href="${esc(link(s[1]))}"${keyOf(s[1]) === w.key ? ' aria-current="page"' : ''}>${esc(s[0])}</a>`).join(''); }
      tidy(act);
    }
    // one title and one main button: the page's own heading steps back when it only repeats the area, and so does our button when the page has the same one
    function tidy(act){
      const flat = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, ''), w = where();
      if (h1) h1.classList.toggle('desk-rep', [w.a.n, w.t.n].concat((w.t.secs || []).filter(s => keyOf(s[1]) === w.key).map(s => s[0])).some(n => flat(n) === flat(h1.textContent)));
      const b = bar.querySelector('.da-act'); if (!b) return;
      const sel = act && act.do && act.do[0] !== '~' && act.do; b.hidden = !!(tools && ((sel && [...document.querySelectorAll(sel)].some(e => tools.contains(e))) || [...tools.querySelectorAll('a, button')].some(e => flat(e.textContent) === flat(b.textContent) || (!act.do && e.getAttribute('href') === link(act.to)))));
    }
    let bt = 0; const again = () => { clearTimeout(bt); bt = setTimeout(drawBar, 60); };
    if (sub) new MutationObserver(again).observe(sub, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style'] });
    if (h1) new MutationObserver(again).observe(h1, { childList: true, characterData: true, subtree: true });
    if (tools) new MutationObserver(again).observe(tools, { childList: true, subtree: true });

    /* ---- phones: the first four of the every-day list and More, which opens everything with its explanations ---- */
    const tabs = document.createElement('nav'); tabs.className = 'desk-tabs'; tabs.setAttribute('aria-label', 'Main sections');
    const more = document.createElement('button'); more.type = 'button'; more.className = 'desk-more'; more.setAttribute('aria-expanded', 'false');
    side.id = side.id || 'deskSide'; more.setAttribute('aria-controls', side.id); more.innerHTML = `${ic('more')}<span>More</span>`;
    function buildTabs(){
      const list = mine().slice(0, 4); if (list.length < 4 && !list.some(e => e.a.id === 'overview') && entry('overview')) list.unshift(entry('overview'));
      tabs.innerHTML = list.map(e => `<a href="${esc(link(e.t.to))}" ${e.area ? `data-desk="${e.a.id}"` : `data-fav="${e.a.id}/${e.t.id}"`}>${ic(e.a.i)}<span>${esc(e.area ? e.a.n : e.t.n)}</span></a>`).join('');
      tabs.appendChild(more); badges();
    }
    buildTabs(); document.body.appendChild(tabs);
    const scrim = document.createElement('div'); scrim.className = 'desk-scrim'; document.body.appendChild(scrim);
    const shut = document.createElement('button'); shut.type = 'button'; shut.className = 'desk-close'; shut.setAttribute('aria-label', 'Close the menu'); shut.innerHTML = ic('close'); if (brand) brand.after(shut); else side.prepend(shut);
    const openMore = o => { document.body.classList.toggle('desk-open', o); more.setAttribute('aria-expanded', String(o)); if (main) main.inert = o; if (o){ side.scrollTop = 0; setTimeout(() => shut.focus(), 50); } };
    const isOpen = () => document.body.classList.contains('desk-open');
    more.addEventListener('click', () => openMore(!isOpen())); shut.addEventListener('click', () => { openMore(false); more.focus(); }); scrim.addEventListener('click', () => openMore(false));
    side.addEventListener('click', e => { if (isOpen() && e.target.closest('a')) openMore(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen() && !document.querySelector('dialog[open]')){ openMore(false); more.focus(); } });
    addEventListener('resize', () => { if (innerWidth > 860 && isOpen()) openMore(false); });
    const mob = document.querySelector('.dash-mob');
    if (mob){ const bn = document.createElement('a'); bn.className = 'desk-mbrand'; bn.href = 'dashboard.html'; bn.innerHTML = 'Botanica';
      const mf = document.createElement('button'); mf.type = 'button'; mf.className = 'desk-menu'; mf.setAttribute('aria-haspopup', 'dialog'); mf.innerHTML = `${ic('find')}<span>Find</span>`; mf.setAttribute('aria-label', 'What do you want to do?'); mf.addEventListener('click', () => search());
      mob.prepend(bn); bn.after(mf); }

    // swaying fronds at the foot of the sidebar
    const fr = document.createElement('div'); fr.className = 'desk-fronds'; fr.setAttribute('aria-hidden', 'true');
    fr.innerHTML = '<svg viewBox="0 0 240 220" fill="currentColor"><g class="fr"><path d="M46 220C38 160 54 108 100 60c-4 54-22 112-42 160z"/><path d="M92 72c-18 6-30 16-38 30 16-2 28-12 38-30zM82 106c-20 3-32 12-40 24 18 0 30-9 40-24zM74 142c-18 2-30 9-38 21 16 0 28-7 38-21z" opacity=".8"/></g><g class="fr"><path d="M118 220c8-48 38-90 92-118-18 48-52 90-92 118z" opacity=".7"/></g><g class="fr"><path d="M14 220c-8-34 0-68 22-96 4 34-6 68-22 96z" opacity=".55"/></g></svg>';
    side.appendChild(fr);

    /* ---- search: "What do you want to do?" ---- */
    let box = null, sel = 0, res = [];
    const STOP = new Set('a an the to my i we want need how do does can please of for on in is it me some and or with at'.split(' '));
    const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f']/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim();
    function areaOf(to){ const k = keyOf(to); for (const a of AREAS) for (const t of a.tabs) if ((t.to === to || t.to.indexOf('?') < 0) && (keyOf(t.to) === k || (t.secs || []).some(s => keyOf(s[1]) === k) || (t.also || []).some(x => keyOf(x) === k))) return a; return AREAS[0]; }
    function everything(){
      const out = [];
      DO.forEach(d => { if (!can(d[4]) || (d[5] === 'own' ? scoped() : !has(d[5]))) return; const a = areaOf(d[2]); out.push({ n: d[0], more: d[1], to: d[2], do: d[3], a, act: 1 }); });
      AREAS.forEach(a => tabsOf(a).forEach(t => { out.push({ n: t.n === a.n || a.tabs.length < 2 ? a.n : a.n + ': ' + t.n, more: a.ex, to: t.to, do: '', out: t.out, a });
        (t.secs || []).forEach(s => { if (s[1] !== t.to && !(s[2] && scoped())) out.push({ n: s[0], more: t.n + ' ' + a.n, to: s[1], do: '', a }); }); }));
      return out;
    }
    function lookup(q){
      const all = everything(), ws = norm(q).split(' ').filter(w => w && !STOP.has(w));
      if (!ws.length){ const w = where(); const near = all.filter(x => x.act && x.a === w.a), first = ['Add a booking', 'Answer a message', 'Find a client', 'Add a discount', 'Take a payment', 'Upload a course', 'Change the website'].map(n => all.find(x => x.act && x.n === n)).filter(Boolean); return [...new Set(near.slice(0, 4).concat(first))].slice(0, 9); }
      return all.map(x => { const n = norm(x.n).split(' '), m = norm(x.more).split(' ').concat(norm(x.a.n).split(' ')); let sc = 0;
        for (const w of ws){ const s = n.includes(w) ? 6 : n.some(k => k.startsWith(w)) ? 5 : m.includes(w) ? 3 : m.some(k => k.startsWith(w)) ? 2 : w.length > 3 && n.concat(m).some(k => k.length > 3 && w.startsWith(k)) ? 1 : 0; if (!s) return null; sc += s; }
        return { x, sc: sc / ws.length + (x.act ? .5 : 0) - n.length * .02 }; }).filter(Boolean).sort((a, b) => b.sc - a.sc).slice(0, 9).map(r => r.x);
    }
    function paint(){
      const inp = box.querySelector('input'), ul = box.querySelector('ul'); res = lookup(inp.value); sel = Math.min(sel, Math.max(0, res.length - 1));
      ul.innerHTML = res.map((r, i) => `<li role="option" id="df-${i}" aria-selected="${i === sel}" data-i="${i}">${ic(r.a.i)}<span><b>${esc(r.n)}</b><small>${esc(r.act ? r.a.n : 'Open ' + r.a.n)}</small></span></li>`).join('');
      box.querySelector('.df-none').hidden = res.length > 0; inp.setAttribute('aria-activedescendant', res.length ? 'df-' + sel : '');
      box.querySelector('.df-st').textContent = res.length ? res.length + ' found' : 'Nothing found';
      const cur = ul.children[sel]; if (cur) cur.scrollIntoView({ block: 'nearest' });
    }
    function pick(i){ const r = res[i]; if (!r) return; box.close(); openMore(false); go(r.to, r.do, r.out); }
    function search(){
      if (!box){
        box = document.createElement('dialog'); box.className = 'desk-find-box'; box.setAttribute('aria-label', 'What do you want to do?');
        box.innerHTML = `<div class="df-in">${ic('find')}<input type="text" role="combobox" aria-expanded="true" aria-controls="dfList" aria-autocomplete="list" aria-label="What do you want to do?" placeholder="What do you want to do?" autocomplete="off" spellcheck="false" enterkeyhint="go"><button type="button" class="df-x" aria-label="Close search">${ic('close')}</button></div>
          <ul role="listbox" id="dfList" aria-label="Actions"></ul><p class="df-none" hidden>Nothing matches. Try a shorter word, such as "price", "voucher" or "photo".</p><p class="df-st sr" role="status"></p>`;
        document.body.appendChild(box);
        const inp = box.querySelector('input');
        inp.addEventListener('input', () => { sel = 0; paint(); });
        inp.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); if (res.length) sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length; paint(); } else if (e.key === 'Enter'){ e.preventDefault(); pick(sel); } });
        box.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) pick(+li.dataset.i); else if (e.target === box || e.target.closest('.df-x')) box.close(); });
      }
      if (box.open) return; sel = 0; box.querySelector('input').value = ''; box.showModal(); paint(); box.querySelector('input').focus();
    }
    find.addEventListener('click', search);
    document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k'){ const s = document.querySelector('.dash-shell'); if (s && s.hidden || document.querySelector('dialog[open]')) return; e.preventDefault(); search(); } });

    /* ---- where I am ---- */
    mark = () => {
      const w = where(), set = (a, on) => { a.classList.toggle('here', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); };
      nav.querySelectorAll('a[data-desk]').forEach(a => set(a, a.dataset.desk === w.a.id));
      nav.querySelectorAll('a[data-fav]').forEach(a => a.classList.toggle('on', a.dataset.fav === w.a.id + '/' + w.t.id));
      const g = nav.querySelector(`[data-g="${w.a.g}"]`); if (g && g.querySelector(`a[data-desk="${w.a.id}"]`)){ g.querySelector('.dg-h').setAttribute('aria-expanded', 'true'); g.querySelector('.dg-l').hidden = false; }
      let on = false; const page1 = tabs.querySelector(`a[data-fav="${w.a.id}/${w.t.id}"]`); tabs.querySelectorAll('a').forEach(a => { const y = page1 ? a === page1 : a.dataset.desk === w.a.id; set(a, y); on = on || y; }); more.classList.toggle('here', !on);
      badges(); drawBar();
    };
    const arrive = () => { const w = where(); if (w.t.show) press('~' + w.t.show, 5000); };
    mark(); addEventListener('botanica:labels', () => setTimeout(badges, 0));
    // some counts are only stored once a page has drawn (first visit to Messages): read them again after it changes
    let due = 0; const page = document.getElementById('view'); if (page) new MutationObserver(() => { clearTimeout(due); due = setTimeout(badges, 150); }).observe(page, { childList: true, subtree: true });
    addEventListener('storage', badges); addEventListener('hashchange', () => { mark(); setTimeout(mark, 0); setTimeout(arrive, 300); });
    const cur = nav.querySelector('a[aria-current]'); if (cur && innerWidth > 860){ const r = cur.offsetTop; if (r > side.clientHeight - 120) side.scrollTop = r - side.clientHeight / 2; }
    // after sign-in (or straight away) carry out what was asked for on the page before
    const sh = document.querySelector('.dash-shell'), ready = () => { pending(); arrive(); };
    if (sh && sh.hidden) new MutationObserver((m, o) => { if (!sh.hidden){ o.disconnect(); ready(); } }).observe(sh, { attributes: true, attributeFilter: ['hidden'] }); else ready();
    fetch(new URL('desk-pages.json', (document.currentScript && document.currentScript.src) || location.href.replace(/[^/]*$/, 'assets/')).href, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(on => {
      if (!on) return; delete on._help; const was = JSON.stringify(ON); ON = on; ls.set('botanica.desk.pages', on); if (JSON.stringify(on) !== was){ build(); buildTabs(); sig = ''; mark(); } }).catch(() => {});
  }
  // the old flat list, for scripts that still read it: id, name, icon, page, hash
  const NAV = AREAS.map(a => { const [f, h] = a.tabs[0].to.split('#'); return [a.id, a.n, a.i, f, h ? '#' + h : '']; });

  /* ---------- theme: light (default), dark or system; per person; applied before paint by theme-boot.js ---------- */
  const TKEY = () => 'botanica.theme.' + (window.BotanicaRoles ? window.BotanicaRoles.me().id : 'u-owner');
  const LBL = { light: 'Light', dark: 'Dark', system: 'System' };
  const theme = {
    get(){ try { return localStorage.getItem(TKEY()) || 'light'; } catch (e) { return 'light'; } },
    resolve(m){ return m === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : (m === 'dark' ? 'dark' : 'light'); },
    apply(){ const t = theme.resolve(theme.get()); document.documentElement.setAttribute('data-theme', t); const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = t === 'dark' ? '#0B1711' : '#EFEBE2'; document.querySelectorAll('.desk-theme').forEach(paintTheme); },
    set(m){ try { localStorage.setItem(TKEY(), m); } catch (e) {} theme.apply(); }
  };
  function paintTheme(b){ const m = theme.get(); b.innerHTML = ic(theme.resolve(m) === 'dark' ? 'moon' : 'sun') + '<span>' + LBL[m] + '</span>'; b.setAttribute('aria-label', 'Theme: ' + LBL[m] + '. Change theme'); }
  theme.apply();
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (theme.get() === 'system') theme.apply(); }); } catch (e) {}
  const topBar = document.querySelector('.dash-top');
  if (topBar){ const b = document.createElement('button'); b.type = 'button'; b.className = 'desk-theme'; paintTheme(b);
    b.addEventListener('click', () => { const order = ['light', 'dark', 'system']; theme.set(order[(order.indexOf(theme.get()) + 1) % 3]); });
    const tl = topBar.querySelector('.tools'); tl ? tl.before(b) : topBar.appendChild(b); }

  /* ---------- foam toast: bubbles rise whenever a page shows its toast ---------- */
  const toastEl = document.getElementById('toast');
  if (toastEl){
    const foam = document.createElement('span'); foam.className = 'desk-foam'; foam.setAttribute('aria-hidden', 'true');
    new MutationObserver(() => {
      if (!toastEl.classList.contains('on') || RM) return;
      if (!foam.isConnected) toastEl.appendChild(foam);
      foam.innerHTML = [...Array(12)].map((_, i) => { const z = 8 + Math.random() * 18; return `<i style="left:${4 + Math.random() * 88}%;width:${z}px;height:${z}px;--w:${(Math.random() * .45).toFixed(2)}s;--p:${[0, 33.333, 66.666, 100][i % 4]}%"></i>`; }).join('');
    }).observe(toastEl, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true });
  }

  /* ---------- loader lines: picked from the demo data, with a fallback for new visitors ---------- */
  async function loaderLines(){
    const out = [];
    try {
      const api = window.SBAPI, U = api.util, D = await api.snapshot(), t = U.today();
      const svc = id => D.services.find(s => s.id === id) || {};
      const last = D.bookings.filter(b => b.status === 'done' && b.date <= t).sort((a, b) => a.date < b.date ? 1 : -1)[0];
      if (last){ const c = D.clients.find(x => x.id === last.clientId); const s = svc(last.serviceId);
        if (c) out.push({ k: 'client', t: `Back for your next ${String(s.name || 'visit').split(',')[0].toLowerCase()}, ${c.name.split(' ')[0]}?` }); }
      let sat = t; for (let i = 0; i < 7; i++){ if (U.dayKey(sat) === 'sat') break; sat = U.addDays(sat, 1); }
      const free = D.staff.filter(s => s.active !== false).map(s => {
        const h = api.staffDayHours(s, D.settings, sat, D.timeOff); if (!h) return null;
        const busy = D.bookings.filter(b => b.date === sat && b.staffId === s.id && U.live(b)).map(b => [U.toMin(b.start), U.toMin(b.start) + b.duration]);
        let n = 0; for (let m = h[0]; m + 60 <= h[1]; m += 60) if (!busy.some(([a, z]) => U.overlaps(m, m + 60, a, z))) n++;
        return { s, n };
      }).filter(x => x && x.n > 0).sort((a, b) => a.n - b.n)[0];
      if (free) out.push({ k: 'slot', t: `${free.s.name} has ${free.n} free hour${free.n > 1 ? 's' : ''} this Saturday` });
      const o = D.settings.offers || {}; const cur = new Date().getMonth() === 0 ? o.newyear : o.xmas;
      if (cur && cur.on) out.push({ k: 'offer', t: cur.title + ' ' + cur.text });
      try { const crm = JSON.parse(localStorage.getItem('botanica.crm.v1')); if (crm && crm.refCfg && crm.refCfg.on){ const id = Object.keys(crm.profiles || {})[0]; const p = id && crm.profiles[id]; const c = id && D.clients.find(x => x.id === id);
        if (p && c) out.push({ k: 'referral', t: `${c.name.split(' ')[0]}, your code ${p.code} gives a friend €${crm.refCfg.give}` }); } } catch (e) {}
      if ((D.vouchers || []).some(v => v.status === 'active')) out.push({ k: 'voucher', t: 'Gift vouchers for colour, gloss or a blowdry' });
    } catch (e) {}
    return out.length ? out : [
      { k: 'new', t: 'Balayage, glossing and colour on North St, Swords' },
      { k: 'new', t: 'Every price on the menu is a "from" price' },
      { k: 'new', t: 'Book with any of our nine stylists online' }
    ];
  }
  function pickLine(lines){ let n = 0; try { n = +(localStorage.getItem('sb-loader-n') || 0); localStorage.setItem('sb-loader-n', n + 1); } catch (e) {} return lines[n % lines.length]; }

  /* ---------- small salon loaders ---------- */
  const ART = {
    // scissors snip along a brass ribbon (the loading bar) and cut it
    scissors: `<svg class="ld-art ld-scissors" viewBox="0 0 120 96" aria-hidden="true">
      <path class="ld-track" d="M10 70h100" />
      <path class="ld-ribbon" d="M10 66h100v8H10z"/>
      <path class="ld-tail" d="M10 66h-8l4 4-4 4h8z"/>
      <g class="ld-sc"><svg x="-22" y="26" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" class="ic ic-scissors live"><g transform="rotate(180 12 12)">${I.scissors}</g></svg></g></svg>`,
    bowl: `<svg class="ld-art ld-bowl" viewBox="0 0 120 96" aria-hidden="true"><defs><clipPath id="ldBowlIn"><path d="M18 46h84c0 22-19 38-42 38S18 68 18 46z"/></clipPath></defs>
      <g clip-path="url(#ldBowlIn)"><rect class="ld-mix" x="0" y="46" width="120" height="44"/><path class="ld-swirl" d="M40 62c8-6 32-6 40 0" fill="none"/></g>
      <path d="M18 46h84c0 22-19 38-42 38S18 68 18 46z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M14 46h92" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      <g class="ld-brush"><path d="M48 6l14 46" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M58 48l9-3 5 12-9 3z" fill="currentColor"/></g></svg>`,
    foam: `<svg class="ld-art ld-foam" viewBox="0 0 120 96" aria-hidden="true">${[[34, 70, 16], [62, 74, 12], [86, 66, 18], [50, 52, 10], [74, 46, 8], [40, 34, 6], [64, 26, 5]].map((b, i) => `<circle class="ld-b" style="--d:${i * .22}s" cx="${b[0]}" cy="${b[1]}" r="${b[2]}"/>`).join('')}<path class="ld-wave" d="M6 88c12-6 24 6 36 0s24-6 36 0 24 6 36 0"/></svg>`
  };
  const KIND = { dashboard: 'scissors', finance: 'bowl', crm: 'foam', inbox: 'foam', content: 'foam', access: 'scissors' };
  function loader(kind, mount){
    const el = document.createElement('div'); el.className = 'desk-loader'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="ld-badge">${ART[kind] || ART.scissors}<p class="ld-line">Loading the desk…</p></div>`;
    (mount || document.body).appendChild(el);
    const t0 = performance.now();
    loaderLines().then(ls => { const l = pickLine(ls); const p = el.querySelector('.ld-line'); p.textContent = l.t; p.classList.add('on'); });
    let done = false;
    return function hide(){
      if (done) return; done = true;
      const wait = Math.max(0, 650 - (performance.now() - t0));
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, wait);
    };
  }
  // owner pages: show while the first view renders
  const view = document.getElementById('view'), shellEl = document.querySelector('.dash-shell');
  if (view && shellEl && KIND[page]){
    let hide = null;
    const start = () => { if (hide || view.children.length) return; hide = loader(KIND[page], document.querySelector('.dash-main')); const mo = new MutationObserver(() => { if (view.children.length){ mo.disconnect(); hide(); } }); mo.observe(view, { childList: true }); setTimeout(() => hide(), 5000); };
    if (!shellEl.hidden) start();
    else new MutationObserver((m, o) => { if (!shellEl.hidden){ o.disconnect(); start(); } }).observe(shellEl, { attributes: true, attributeFilter: ['hidden'] });
  }

  // a stylist's face: the uploaded photo (4:5, cropped round, face-centred) or the monogram when there is none
  function face(st, cls){ st = st || {}; const ini = (st.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return st.photo ? `<span class="dk-face ${cls || ''}"><img src="${st.photo}" alt="" loading="lazy" decoding="async"></span>` : `<span class="dk-face mono ${cls || ''}" aria-hidden="true">${esc(ini)}</span>`; }
  /* guided tours (assets/tour.js + tour.css), additive */
  (function(){ try { const me = document.currentScript && document.currentScript.src; const base = me ? new URL('.', me).href : 'assets/';
    if (!document.querySelector('link[href$="tour.css"]')){ const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = base + 'tour.css'; document.head.appendChild(l); }
    if (!window.BotanicaTour && !document.querySelector('script[src$="tour.js"]')){ const sc = document.createElement('script'); sc.src = base + 'tour.js'; sc.defer = true; document.head.appendChild(sc); } } catch (e) {} })();
  /* v10 desk polish: transitions, sharper charts, "Today at the salon" (assets/desk-fx.js; styles in desk.css), additive */
  (function(){ try { const me = document.currentScript && document.currentScript.src; const base = me ? new URL('.', me).href : 'assets/';
    if (!window.DeskFX && !document.querySelector('script[src$="desk-fx.js"]')){ const sc = document.createElement('script'); sc.src = base + 'desk-fx.js'; sc.defer = true; document.head.appendChild(sc); } } catch (e) {} })();
  window.DESK = { I, ic, NAV, AREAS, GROUPS, DO, where, go, mark: () => mark(), RM, loader, loaderLines, pickLine, theme, face,
    countUp(root){
      (root || document).querySelectorAll('[data-count]').forEach(el => {
        const to = +el.dataset.count, pre = el.dataset.pre || '', suf = el.dataset.suf || '', f = v => pre + Math.round(v).toLocaleString('en-IE') + suf;
        if (RM){ el.textContent = f(to); return; }
        const t0 = performance.now(), d = 1000;
        const step = t => { const k = Math.min(1, (t - t0) / d); el.textContent = f(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    }
  };
})();
