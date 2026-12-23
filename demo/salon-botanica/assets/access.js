/* Team & access page (demo): people, roles and permissions, tasks, audit log. Data lives in roles.js (localStorage). */
(function(){
  'use strict';
  const R = window.BotanicaRoles, api = window.SBAPI; if (!R) return;
  if (sessionStorage.getItem('sb-dash') !== '1'){ location.replace('dashboard.html'); return; }
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const view = $('#view'), tools = $('#viewTools');
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); };
  const owner = () => R.can('settings', 'approve');
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let staff = [], editRole = null;

  async function render(){
    if (!R.pageAllowed()) return;
    try { staff = (await api.snapshot()).staff; } catch (e) { staff = []; }
    const roles = R.roles(), users = R.users(), rName = id => (roles.find(r => r.id === id) || {}).name || id;
    const roleOpts = sel => roles.map(r => `<option value="${r.id}" ${r.id === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
    const staffOpts = sel => `<option value="">Not on the rota</option>` + staff.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    const ro = owner() ? '' : 'disabled';
    tools.innerHTML = `<a class="dbtn" href="dashboard.html#overview">Overview</a>`;
    const P = (r, a) => `<span class="ac-p" aria-label="${['view', 'edit', 'approve'].filter(x => (r.p[a] || '').includes(x[0])).join(', ') || 'no access'}">${['v', 'e', 'a'].map(x => `<i class="${(r.p[a] || '').includes(x) ? 'on' : ''}">${x.toUpperCase()}</i>`).join('')}</span>`;
    const er = editRole || { id: '', name: '', scope: 'all', p: {} };
    view.innerHTML = `
      <section class="panel" id="people"><h2>People <small>${users.length} with access</small></h2>
        <p class="ac-sub">Everyone signs in with their own account. The role decides what they see and can change. Sample people are marked; Emma Sophie is the owner.</p>
        <div class="ac-wrap"><table class="ac-tbl"><thead><tr><th>Name</th><th class="ac-hide-m">Contact</th><th>Role</th><th class="ac-hide-m">On the rota as</th><th>Status</th><th></th></tr></thead><tbody>
        ${users.map(u => { const st = staff.find(x => x.id === u.staffId); return `<tr data-u="${u.id}"><td class="ac-who"><span class="ac-av">${window.DESK && window.DESK.face ? window.DESK.face(st || { name: u.name }, 'xs') : ''}</span><b>${esc(u.name)}</b>${u.sample ? ' <small class="note">sample</small>' : ''}</td><td class="ac-hide-m"><small>${esc(u.email)}${u.phone ? '<br>' + esc(u.phone) : ''}</small></td>
          <td><label class="sr" for="ur-${u.id}">Role for ${esc(u.name)}</label><select id="ur-${u.id}" data-uf="role" ${ro}>${roleOpts(u.role)}</select></td>
          <td class="ac-hide-m"><label class="sr" for="us-${u.id}">Rota link for ${esc(u.name)}</label><select id="us-${u.id}" data-uf="staffId" ${ro}>${staffOpts(u.staffId)}</select></td>
          <td><span class="ac-st ${u.status}">${u.status}</span></td>
          <td>${u.role === 'owner' ? '' : `<button class="dbtn sm warn" data-act="del-user" data-id="${u.id}" ${ro}>Remove</button>`}</td></tr>`; }).join('')}
        </tbody></table></div>
        <h2 style="margin-top:20px">Invite someone</h2>
        <form class="ac-form" id="invForm" novalidate>
          <label>Name<input id="invName" required autocomplete="off"></label>
          <label>Email or mobile<input id="invContact" required autocomplete="off" placeholder="name@example.com or 087…"></label>
          <label>Role<select id="invRole">${roleOpts('receptionist')}</select></label>
          <label>On the rota as<select id="invStaff">${staffOpts('')}</select></label>
          <p class="form-msg bad" id="invErr" role="alert" hidden style="grid-column:1/-1;margin:0"></p>
          <div style="grid-column:1/-1"><button class="dbtn pri" type="submit" ${ro}>Send invite</button> <small class="note">Demo: the invite is recorded here; no email or SMS is sent.</small></div>
        </form></section>

      <section class="panel" id="roles"><h2>Roles &amp; permissions <small>V view · E edit · A approve</small></h2>
        <p class="ac-sub">Stylists see only their own diary and clients. Finance is hidden from the front desk. Refunds need payments approval (Manager or Owner).</p>
        <div class="ac-wrap"><table class="ac-tbl ac-mx"><thead><tr><th>Area</th>${roles.map(r => `<th>${esc(r.name)}${r.scope === 'own' ? '<br><small class="note">own only</small>' : ''}</th>`).join('')}</tr></thead><tbody>
        ${R.AREAS.map(([a, l]) => `<tr><td>${esc(l)}</td>${roles.map(r => `<td>${P(r, a)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <h2 style="margin-top:20px">${er.id ? 'Edit custom role' : 'Build a custom role'}</h2>
        <form id="roleForm" novalidate>
          <div class="ac-form" style="margin-bottom:12px"><label>Role name<input id="rlName" value="${esc(er.name)}" required placeholder="e.g. Weekend front desk"></label>
            <label>Sees<select id="rlScope"><option value="all" ${er.scope !== 'own' ? 'selected' : ''}>Everyone's diary and clients</option><option value="own" ${er.scope === 'own' ? 'selected' : ''}>Only their own diary and clients</option></select></label>
            ${R.roles().some(r => !r.builtin) ? `<label>Open a saved role<select id="rlPick"><option value="">New role</option>${R.roles().filter(r => !r.builtin).map(r => `<option value="${r.id}" ${r.id === er.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>` : ''}</div>
          <div class="ac-wrap"><table class="ac-tbl ac-mx ac-edit"><thead><tr><th>Area</th><th>View</th><th>Edit</th><th>Approve</th></tr></thead><tbody>
          ${R.AREAS.map(([a, l]) => `<tr><td>${esc(l)}</td>${['v', 'e', 'a'].map(x => `<td><input type="checkbox" aria-label="${esc(l)} ${{ v: 'view', e: 'edit', a: 'approve' }[x]}" data-pa="${a}" data-px="${x}" ${(er.p[a] || '').includes(x) ? 'checked' : ''} ${ro}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <p style="margin:12px 0 0"><button class="dbtn pri" type="submit" ${ro}>Save role</button></p></form></section>

      <section class="panel" id="tasks"><h2>Tasks <small>each person sees theirs under "My tasks" on the overview</small></h2>
        <form class="ac-form" id="taskForm" novalidate>
          <label style="grid-column:span 2">Task<input id="tkTitle" required placeholder="e.g. Approve the Instagram replies"></label>
          <label>For<select id="tkUser">${users.map(u => `<option value="${u.id}">${esc(u.name)} · ${esc(rName(u.role))}</option>`).join('')}</select></label>
          <label>Due<input id="tkDue" type="date" value="${today()}"></label>
          <p class="form-msg bad" id="tkErr" role="alert" hidden style="grid-column:1/-1;margin:0"></p>
          <div style="grid-column:1/-1"><button class="dbtn pri" type="submit" ${R.can('staff', 'edit') || owner() ? '' : 'disabled'}>Assign task</button></div></form>
        <div class="ac-wrap" style="margin-top:14px"><table class="ac-tbl"><thead><tr><th>Task</th><th>For</th><th>Due</th><th>Status</th></tr></thead><tbody>
        ${R.tasks().map(t => { const u = users.find(x => x.id === t.userId) || {}; const late = t.status !== 'done' && t.due && t.due < today();
          return `<tr><td>${esc(t.title)}</td><td>${esc(u.name || '?')}</td><td style="${late ? 'color:#8A2E22' : ''}">${t.due ? esc(api.util.fmtDate(t.due)) + (late ? ' (overdue)' : '') : ''}</td>
          <td><label class="sr" for="ts-${t.id}">Status</label><select id="ts-${t.id}" data-task="${t.id}">${['open', 'done'].map(x => `<option ${x === t.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td></tr>`; }).join('') || '<tr><td colspan="4" class="note">No tasks yet.</td></tr>'}
        </tbody></table></div></section>

      <section class="panel" id="audit"><h2>Audit log <small>who did what, newest first</small></h2>
        <p class="ac-sub">Every saved change on the owner pages is recorded with the person and role. In this demo the log lives in this browser; live, it is an append-only table (supabase/roles.sql).</p>
        <div class="ac-wrap"><table class="ac-tbl"><thead><tr><th>When</th><th>Who</th><th class="ac-hide-m">Page</th><th>What</th></tr></thead><tbody>
        ${R.audit().slice(0, 60).map(a => `<tr><td><small>${esc(new Date(a.ts).toLocaleString('en-IE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small></td><td>${esc(a.user)}<br><small class="note">${esc(a.role)}</small></td><td class="ac-hide-m">${esc(a.page)}</td><td>${esc(a.what)}${a.detail ? `<br><small class="note">${esc(a.detail)}</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="note">Nothing recorded yet.</td></tr>'}
        </tbody></table></div></section>`;
    bind();
    const h = location.hash.slice(1); if (h){ const el = document.getElementById(h); el && el.scrollIntoView({ block: 'start' }); }
  }

  function bind(){
    $$('[data-uf]', view).forEach(s => s.addEventListener('change', () => {
      const id = s.closest('tr').dataset.u; const ok = R.updateUser(id, { [s.dataset.uf]: s.value });
      if (ok === false){ toast('The salon needs at least one owner.'); } else toast('Access updated.'); render();
    }));
    $('#invForm').addEventListener('submit', e => {
      e.preventDefault(); const n = $('#invName').value.trim(), c = $('#invContact').value.trim(), err = $('#invErr');
      if (!n || !c){ err.textContent = 'Add a name and an email or mobile number.'; err.hidden = false; return; }
      const isMail = c.includes('@'); if (isMail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c)){ err.textContent = 'Check the email address.'; err.hidden = false; return; }
      const u = R.invite({ name: n, email: isMail ? c : '', phone: isMail ? '' : c, role: $('#invRole').value, staffId: $('#invStaff').value });
      toast(`${u.name} invited. Demo: nothing was sent.`); render();
    });
    $('#roleForm').addEventListener('submit', e => {
      e.preventDefault(); const name = $('#rlName').value.trim(); if (!name){ $('#rlName').focus(); return; }
      const p = {}; $$('[data-pa]', view).forEach(cb => { if (cb.checked) p[cb.dataset.pa] = (p[cb.dataset.pa] || '') + cb.dataset.px; });
      // edit or approve imply view
      Object.keys(p).forEach(a => { if (!p[a].includes('v')) p[a] = 'v' + p[a]; });
      const r = R.saveRole({ id: (editRole && editRole.id) || R.newRoleId(), name, scope: $('#rlScope').value, p });
      editRole = r; toast(`Role "${name}" saved.`); render();
    });
    const pick = $('#rlPick'); pick && pick.addEventListener('change', () => { editRole = R.roles().find(r => r.id === pick.value) || null; render(); });
    $('#taskForm').addEventListener('submit', e => {
      e.preventDefault(); const t = $('#tkTitle').value.trim(); if (!t){ $('#tkErr').textContent = 'Write the task.'; $('#tkErr').hidden = false; return; }
      const tk = R.addTask({ title: t, userId: $('#tkUser').value, due: $('#tkDue').value });
      toast('Task assigned to ' + ((R.users().find(u => u.id === tk.userId) || {}).name || '') + '.'); render();
    });
    $$('[data-task]', view).forEach(s => s.addEventListener('change', () => { R.setTask(s.dataset.task, s.value); toast('Task ' + s.value + '.'); }));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'del-user'){ const u = R.users().find(x => x.id === b.dataset.id); if (u && confirm(`Remove ${u.name}'s access? Their open tasks move to the owner.`)){ R.removeUser(u.id); toast(u.name + ' removed.'); render(); } }
    if (b.dataset.act === 'ac-reset'){ if (confirm('Reset people, roles, tasks and the audit log to the demo start?')){ R.reset(); toast('Team demo data reset.'); location.reload(); } }
  });
  window.addEventListener('hashchange', () => { const el = document.getElementById(location.hash.slice(1)); el && el.scrollIntoView({ block: 'start' }); $$('.dash-side nav.desk-sub a').forEach(a => a.getAttribute('href') === location.hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); });
  render();
})();
