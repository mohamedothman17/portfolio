/* Salon Botanica: what the owner sees from the colour studio (v15 demo). Loaded by mod-crm.js and mod-inbox.js.
   window.BotanicaTryOnDesk
     .html(clientId)      kept looks, her own words, hair notes and questions with the picture, for the client profile
     .labels()            turns what clients wanted into labels ("Wants copper", "Asked about pastel"). Once per try-on; a label a person removes stays off.
     .threads(existing)   questions from "Ask the salon about this" as inbox threads that are not in the inbox yet
     .done(requestId)     marks a question as answered
   Reads "botanica.tryon.v1" and "botanica.tryon.requests". The face reading is never stored, so there is nothing about it here. */
(function(){
  'use strict';
  if (window.BotanicaTryOnDesk) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), get = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const T = 'botanica.tryon.v1', R = 'botanica.tryon.requests', FLAG = { breaking: 'hair is breaking', box: 'box dye in it', bleached: 'bleached before' };
  const WANT = { copper: ['Wants copper', 'clay'], blonde: ['Wants to go blonde', 'brass'], red: ['Wants red', 'rose'], brunette: ['Wants brunette', 'stone'], pink: ['Wants pink', 'rose'], pastel: ['Asked about pastel', 'plum'], vivid: ['Asked about vivid colour', 'sky'], party: ['Asked about a party colour', 'plum'] };
  const dot = l => { const m = (l.layers || [])[(l.layers || []).length - 1] || {}, a = ((l.layers || [])[0] || {}).hex || '#999', b = m.hex2 || m.hex || a; return `<span style="display:inline-block;width:14px;height:14px;border-radius:50%;vertical-align:-2px;margin-right:6px;background:linear-gradient(90deg,${esc(a)} 50%,${esc(b)} 50%)"></span>`; };
  const grad = l => { const h = (l.layers || []).flatMap(x => x.many || [x.hex, x.hex2, x.hex3]).filter(x => /^#[0-9a-f]{6}$/i.test(x || '')); return h.length > 1 ? `linear-gradient(180deg,${h.join(',')})` : h[0] || '#8E8A80'; };
  function html(cid){
    const tr = get(T).filter(r => r.clientId === cid), rq = get(R).filter(r => r.clientId === cid).reverse(), last = tr[tr.length - 1]; if (!rq.length && !(last && ((last.looks || []).length || (last.said || []).length || (last.flags || []).length))) return '';
    return `<div class="tod" style="margin-top:12px">${last && (last.flags || []).length ? `<p><b>She told us:</b> ${last.flags.map(f => FLAG[f] || f).map(esc).join(', ')}. Test a strand before promising anything.</p>` : ''}
      ${last && (last.said || []).length ? `<p><b>In her words:</b> ${last.said.map(s => '“' + esc(s) + '”').join(' ')}</p>` : ''}
      ${last && (last.looks || []).length ? `<p><b>Looks she kept:</b></p><ul class="mini">${last.looks.map(l => `<li>${dot(l)}${esc(l.name)} <span class="note">${l.ask ? 'not on the menu' : 'on the menu'}</span></li>`).join('')}</ul>` : ''}
      ${rq.map(r => `<div style="display:flex;gap:14px;margin-top:12px;align-items:flex-start">${r.picture ? `<img src="${r.picture}" alt="The picture she sent" style="width:96px;border-radius:4px">` : `<div style="flex:none;width:96px;height:120px;border-radius:4px;display:grid;place-items:end start;padding:8px;box-sizing:border-box;background:${grad(r.look)}"><span style="padding:3px 6px;border-radius:2px;background:#F7F4ED;color:#16201A;font-size:11.5px;line-height:1.3">No photo sent</span></div>`}<div><b>Asked about ${esc(r.look.name)}</b> <span class="pill st-${r.status === 'done' ? 'active' : 'pending'}">${r.status === 'done' ? 'answered' : 'waiting for an answer'}</span><p style="margin:4px 0">${esc(r.text)}</p><p class="note" style="margin:0">${esc(r.needs || '')} Reply to ${esc(r.email || r.phone)}.</p></div></div>`).join('')}</div>`;
  }
  async function labels(){
    const L = window.BotanicaLabels; if (!L) return; try { await L.ready(); } catch (e) { return; } if (!L.canEdit()) return; const all = get(T); let ch = false;
    all.forEach(r => { if (!r.clientId) return; const did = r.labelled || []; (r.wants || []).filter(w => WANT[w] && !did.includes(w)).forEach(w => { let d = L.list({ retired: true }).find(x => x.name === WANT[w][0]); if (d && d.retired) { did.push(w); ch = true; return; } if (!d){ const o = L.define({ name: WANT[w][0], group: 'interest', tone: WANT[w][1], mark: 'drop', desc: 'From the colour try-on: looks she kept or asked about.' }); d = o.ok && o.label; } if (d){ const a = L.add(r.clientId, d.id); if (a.ok){ did.push(w); ch = true; } } }); r.labelled = did; }); if (ch) put(T, all);
  }
  function threads(existing){
    const have = new Set((existing || []).map(t => t.requestId).filter(Boolean)); return get(R).filter(r => !have.has(r.id)).map(r => { const ts = Date.parse(r.at) || Date.now(); return { id: 'th_' + r.id, requestId: r.id, channel: 'mail', kind: 'email', subject: 'Colour question: ' + r.look.name, name: r.name || r.email || r.phone, email: r.email || '', phone: r.phone || '', clientId: r.clientId || '', assignee: r.staffId || 'emma-sophie', unread: true, status: 'open', tags: [], notes: [], messages: [{ id: 'm_' + r.id, dir: 'in', text: `${r.text}\n\nLook: ${r.look.name}. ${r.needs || ''}${(r.flags || []).length ? ' She told us: ' + r.flags.map(f => FLAG[f] || f).join(', ') + '.' : ''}${r.picture ? ' Her picture is in the client profile, under Colour try-on.' : ' She kept her photo to herself, so ask for one if you need it.'}`, ts, by: '' }], lastTs: ts, firstInTs: ts, firstReplyTs: null }; });
  }
  const done = id => { const l = get(R), r = l.find(x => x.id === id); if (r){ r.status = 'done'; put(R, l); } };
  window.BotanicaTryOnDesk = { html, labels, threads, done };
  labels();
})();
