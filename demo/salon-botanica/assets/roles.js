/* Botanica desk: team access, roles, permissions, tasks and audit log (demo).
   window.BotanicaRoles = { can(area, action), me(), role(), scopeStaffId(), users(), roles(), viewAs(id), tasks..., log(what, detail) }
   Data: localStorage "botanica.roles.v1" (users, customRoles, tasks, audit, current). Demo only: the "View as" switcher stands in for
   real sign-in. LIVE: Supabase Auth + supabase/roles.sql (role claims in the JWT, RLS on every table); the browser checks here are
   for the interface only and are never the security boundary.
   UI enforcement on the owner pages (loaded before desk-icons.js and the page's own script):
     - nav items a role cannot view are hidden (desk-icons.js asks can()),
     - a page or dashboard view the role cannot view shows a "no access" card instead of its content,
     - view-only roles get disabled save/delete/submit buttons; refunds need payments:approve (Manager or Owner),
     - stylists see only their own diary and clients (dashboard.js filters its view by scopeStaffId()),
     - every toast an action produces is written to the audit log with who did it. */
(function(){
  'use strict';
  if (window.BotanicaRoles) return;
  const KEY = 'botanica.roles.v1', VER = 1;
  const AREAS = [
    ['calendar', 'Calendar'], ['clients', 'Clients & CRM'], ['finance', 'Finance'], ['payments', 'Payments & refunds'], ['inbox', 'Inbox'],
    ['content', 'Content'], ['notify', 'Notifications (send / approve)'], ['members', 'Members & offers'], ['analytics', 'Analytics'],
    ['settings', 'Settings'], ['staff', 'Staff'], ['courses', 'Courses']
  ];
  const ACTIONS = ['view', 'edit', 'approve'];
  const ALL = 'vea';
  // built-in roles: per area a string of v/e/a; scope "own" = only the person's own diary and clients
  const BUILTIN = {
    owner: { name: 'Owner', p: Object.fromEntries(AREAS.map(a => [a[0], ALL])) },
    manager: { name: 'Manager', p: { calendar: ALL, clients: ALL, finance: 've', payments: ALL, inbox: ALL, content: ALL, notify: ALL, members: ALL, analytics: 'v', settings: 'v', staff: 've', courses: ALL } },
    receptionist: { name: 'Receptionist', p: { calendar: 've', clients: 've', inbox: 've', notify: 'v', staff: 'v', courses: 'v', members: 'v' } },
    senior: { name: 'Senior stylist', scope: 'own', p: { calendar: 've', clients: 'v', content: 'v', courses: 'v' } },
    junior: { name: 'Junior stylist', scope: 'own', p: { calendar: 'v', clients: 'v', courses: 'v' } },
    academy: { name: 'Academy coordinator', p: { courses: ALL, calendar: 'v', notify: 'v', clients: 'v' } },
    marketing: { name: 'Marketing / social', p: { inbox: ALL, content: ALL, notify: 've', members: 've', analytics: 'v', clients: 'v' } },
    accountant: { name: 'Accountant (read-only finance)', p: { finance: 'v', payments: 'v', analytics: 'v' } }
  };
  const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  function seed(){
    // Emma Sophie is the real owner; the other role holders are SAMPLE assignments for the demo.
    const users = [
      { id: 'u-owner', name: 'Emma Sophie', email: 'owner@salonbotanica.demo', phone: '', role: 'owner', staffId: 'emma-sophie', status: 'active', sample: false },
      { id: 'u-lou', name: 'Lou', email: 'lou@example.com', phone: '', role: 'manager', staffId: 'lou', status: 'active', sample: true },
      { id: 'u-desk', name: 'Front desk (sample)', email: 'desk@example.com', phone: '', role: 'receptionist', staffId: '', status: 'active', sample: true },
      { id: 'u-isolde', name: 'Isolde', email: 'isolde@example.com', phone: '', role: 'senior', staffId: 'isolde', status: 'active', sample: true },
      { id: 'u-tegan', name: 'Tegan', email: 'tegan@example.com', phone: '', role: 'junior', staffId: 'tegan', status: 'active', sample: true },
      { id: 'u-jen', name: 'Jen', email: 'jen@example.com', phone: '', role: 'academy', staffId: 'jen', status: 'active', sample: true },
      { id: 'u-social', name: 'Social helper (sample)', email: 'social@example.com', phone: '', role: 'marketing', staffId: '', status: 'invited', sample: true },
      { id: 'u-acc', name: 'Accountant (sample)', email: 'accounts@example.com', phone: '', role: 'accountant', staffId: '', status: 'active', sample: true }
    ];
    const tasks = [
      { id: uid('t'), title: 'Approve the Instagram replies in the inbox', userId: 'u-social', due: addDays(1), status: 'open', by: 'u-owner', created: addDays(-1) },
      { id: uid('t'), title: 'Run the Saturday till and the Z report', userId: 'u-desk', due: addDays(6), status: 'open', by: 'u-owner', created: addDays(-1) },
      { id: uid('t'), title: 'Chase clients who are overdue for colour this week', userId: 'u-desk', due: addDays(4), status: 'open', by: 'u-owner', created: addDays(-2) },
      { id: uid('t'), title: 'Confirm the two pending course enrolments', userId: 'u-jen', due: addDays(2), status: 'open', by: 'u-owner', created: addDays(-2) },
      { id: uid('t'), title: 'Check the stock count for lightener before Friday', userId: 'u-lou', due: addDays(-1), status: 'open', by: 'u-owner', created: addDays(-5) },
      { id: uid('t'), title: 'Review this month\'s VAT figures', userId: 'u-owner', due: addDays(8), status: 'open', by: 'u-owner', created: addDays(-1) }
    ];
    return { version: VER, users, customRoles: [], tasks, audit: [], current: 'u-owner' };
  }
  let S = null;
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && v.version === VER) return v; } catch (e) {} return null; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  S = load(); if (!S){ S = seed(); save(); }

  const roleDef = id => BUILTIN[id] || (S.customRoles.find(r => r.id === id) || null) || BUILTIN.junior;
  const roles = () => Object.entries(BUILTIN).map(([id, r]) => ({ id, name: r.name, p: r.p, scope: r.scope || 'all', builtin: true })).concat(S.customRoles.map(r => Object.assign({ builtin: false }, r)));
  const me = () => S.users.find(u => u.id === S.current) || S.users[0];
  const role = () => { const r = roleDef(me().role); return Object.assign({ id: me().role, scope: 'all' }, r); };
  const can = (area, action) => { const r = role(), p = (r.p || {})[area] || ''; return p.includes((action || 'view')[0]); };
  const scopeStaffId = () => role().scope === 'own' ? (me().staffId || '__none__') : null;
  function log(what, detail){
    const u = me(); S.audit.unshift({ id: uid('a'), ts: new Date().toISOString(), userId: u.id, user: u.name, role: role().name, page: document.body.dataset.page || '', what: String(what).slice(0, 160), detail: detail ? String(detail).slice(0, 200) : '' });
    S.audit = S.audit.slice(0, 400); save();
  }
  const api = {
    AREAS, ACTIONS, BUILTIN,
    can, me, role, roles, scopeStaffId, log,
    users: () => S.users.slice(),
    tasks: () => S.tasks.slice(),
    audit: () => S.audit.slice(),
    myTasks: () => S.tasks.filter(t => t.userId === S.current),
    viewAs(id){ if (!S.users.some(u => u.id === id)) return; const before = me().name; S.current = id; save(); log('Switched view', `${before} → ${me().name} (${role().name})`); },
    invite(o){ const u = { id: uid('u'), name: o.name, email: o.email || '', phone: o.phone || '', role: o.role, staffId: o.staffId || '', status: 'invited', sample: false }; S.users.push(u); save(); log('Invited ' + u.name, `${(roleDef(u.role) || {}).name || u.role}; demo: no email or SMS was sent`); return u; },
    updateUser(id, patch){ const u = S.users.find(x => x.id === id); if (!u) return; if (u.role === 'owner' && patch.role && patch.role !== 'owner' && S.users.filter(x => x.role === 'owner').length < 2) return false; Object.assign(u, patch); save(); log('Changed access for ' + u.name, JSON.stringify(patch)); return true; },
    removeUser(id){ const u = S.users.find(x => x.id === id); if (!u || u.role === 'owner') return false; S.users = S.users.filter(x => x.id !== id); S.tasks.forEach(t => { if (t.userId === id) t.userId = 'u-owner'; }); if (S.current === id) S.current = 'u-owner'; save(); log('Removed ' + u.name); return true; },
    saveRole(r){ const i = S.customRoles.findIndex(x => x.id === r.id); if (i >= 0) S.customRoles[i] = r; else S.customRoles.push(r); save(); log('Saved role ' + r.name); return r; },
    newRoleId: () => uid('role'),
    addTask(o){ const t = { id: uid('t'), title: o.title, userId: o.userId, due: o.due || '', status: 'open', by: S.current, created: iso(new Date()) }; S.tasks.unshift(t); save(); log('Assigned task to ' + ((S.users.find(u => u.id === o.userId) || {}).name || '?'), t.title); try { window.dispatchEvent(new CustomEvent('botanica:task', { detail: t })); } catch (e) {} return t; },
    setTask(id, status){ const t = S.tasks.find(x => x.id === id); if (!t) return; t.status = status; save(); log((status === 'done' ? 'Completed' : 'Reopened') + ' task', t.title); },
    reset(){ S = seed(); save(); }
  };
  window.BotanicaRoles = api;

  /* ---------------- interface enforcement on owner pages ---------------- */
  const page = document.body.dataset.page || '';
  const PAGE_AREA = { crm: ['clients'], finance: ['finance'], payments: ['payments'], inbox: ['inbox'], content: ['content'], notify: ['notify'], members: ['members'], access: ['settings'], 'courses-admin': ['courses'] };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  api.blockedCard = (area) => `<div class="rl-block" role="note"><svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 20V10a6 6 0 0 1 12 0v10z"/><path d="M4 21h16"/><path d="M12 13v3"/></svg>
    <h2>${esc(role().name)} access does not include ${esc((AREAS.find(a => a[0] === area) || [, area])[1])}.</h2>
    <p>You are viewing the desk as <b>${esc(me().name)}</b>. Ask the owner to change your role or give you this task.</p>
    ${scopeStaffId() && area === 'clients' ? '<p>Your own clients are in <a href="dashboard.html#clients">Client list</a>.</p>' : ''}
    <p><a href="dashboard.html#overview">Back to the overview</a></p></div>`;
  function pageAllowed(){
    const pa = PAGE_AREA[page]; if (!pa) return true;
    if (page === 'access') return can('settings', 'view') && ['owner', 'manager'].includes(me().role) || can('settings', 'approve');
    if (!can(pa[0], 'view')) return false;
    if (pa[1] === 'all' && scopeStaffId()) return false;
    return true;
  }
  api.pageAllowed = pageAllowed;
  function enforce(){
    const main = document.querySelector('.dash-main'), view = document.getElementById('view') || document.querySelector('.nt-sheet');
    if (main && view && !pageAllowed()){
      document.body.classList.add('rl-denied');
      const box = document.createElement('div'); box.className = 'rl-denied-box'; box.innerHTML = api.blockedCard(PAGE_AREA[page][0]);
      view.before(box);
      log('Blocked page', page);
    }
    // view-only: disable changing controls on pages whose area the role can view but not edit
    const pageArea = (PAGE_AREA[page] || [])[0];
    const roMatch = 'button.pri, .dbtn.pri, .dbtn.warn, button[type=submit], [data-act*="save"], [data-act*="del"], [data-act*="reset"], [data-act*="add"], [data-act*="new"], [data-act*="approve"], [data-act*="send"], [data-act*="post"]';
    const refundMatch = '[data-act*="refund"]';
    const apply = root => {
      if (!root) return;
      const area = page === 'dashboard' ? api.dashArea : pageArea;
      if (area && can(area, 'view') && !can(area, 'edit')) root.querySelectorAll(roMatch).forEach(b => { if (b.closest('.dash-side, .desk-tabs, .dash-mob, .rl-switch')) return; b.disabled = true; b.setAttribute('aria-disabled', 'true'); b.title = 'View only for ' + role().name; });
      if (!can('payments', 'approve')) root.querySelectorAll(refundMatch).forEach(b => { b.disabled = true; b.setAttribute('aria-disabled', 'true'); b.title = 'Refunds need a Manager or the Owner'; });
    };
    const targets = ['#view', '#viewTools', '#modal'].map(s => document.querySelector(s)).filter(Boolean);
    targets.forEach(t => { apply(t); new MutationObserver(() => apply(t)).observe(t, { childList: true, subtree: true }); });
    if (pageArea && can(pageArea, 'view') && !can(pageArea, 'edit')) document.body.classList.add('rl-readonly');
    // audit: every toast is an action someone took
    const toast = document.getElementById('toast');
    if (toast){ let last = ''; new MutationObserver(() => { const t = toast.textContent.trim(); if (toast.classList.contains('on') && t && t !== last){ last = t; log(t); setTimeout(() => { last = ''; }, 2500); } }).observe(toast, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true }); }
  }
  /* the "View as" switcher (sidebar foot + mobile bar) */
  function switcher(){
    const foot = document.querySelector('.dash-side .foot-s'); if (!foot) return;
    const opts = S.users.map(u => `<option value="${u.id}" ${u.id === S.current ? 'selected' : ''}>${esc(u.name)} · ${esc((roleDef(u.role) || {}).name || u.role)}${u.status === 'invited' ? ' (invited)' : ''}</option>`).join('');
    const w = document.createElement('label'); w.className = 'rl-switch'; w.innerHTML = `<span>View as</span><select id="rlViewAs" aria-label="View the desk as">${opts}</select>`;
    foot.prepend(w);
    w.querySelector('select').addEventListener('change', e => { api.viewAs(e.target.value); location.reload(); });
    const mob = document.querySelector('.dash-mob');
    if (mob){ const c = document.createElement('span'); c.className = 'rl-chip'; c.textContent = role().name.split(' (')[0]; c.title = 'Viewing as ' + me().name; mob.appendChild(c); }
  }
  const run = () => { switcher(); enforce(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
