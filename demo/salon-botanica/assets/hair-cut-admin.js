/* Salon Botanica: the owner's settings for "See the cut" (tryon-settings.html). Settings and the call to the worker are in hair-cut.js. */
(function(){
  'use strict';
  const H = window.BotanicaHairCut, $ = (s, r) => (r || document).querySelector(s), view = $('#view'), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let tt = 0; const toast = (m, bad) => { const t = $('#cmsToast'); t.textContent = m; t.classList.toggle('bad', !!bad); t.classList.add('on', 'show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on', 'show'), 5000); };
  const R = window.BotanicaRoles, me = R && R.me(); if (me && !['owner', 'manager'].includes(me.role)){ view.innerHTML = `<div class="rl-block" role="note"><h2>These settings are for the owner and the manager.</h2><p>You are viewing the desk as <b>${esc(me.name)}</b>.</p><a class="dbtn" href="dashboard.html">Back to the dashboard</a></div>`; return; }
  const css = document.createElement('style'); css.textContent = `.hs .form-msg:empty{display:none}.hs-use h2{margin-bottom:8px!important}.hs-meter{margin-bottom:10px}.hs{max-width:860px}.hs form{display:flex;flex-direction:column;gap:26px}.hs fieldset{border:0;margin:0;padding:0;min-width:0}.hs legend{font:600 16px/1.3 var(--tight);padding:0 0 6px;color:var(--ink)}.hs .field input{max-width:520px}.hs #hsCap{max-width:120px}
.hs-sw{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--l);cursor:pointer}.hs-sw input{width:20px;height:20px;margin:2px 0 0;accent-color:#2F4A3A;flex:none}.hs-sw b{display:block;font:600 15px/1.35 var(--tight);color:var(--ink)}.hs-sw small{display:block;font-size:14px;color:var(--ink2)}
.hs-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}.hs-use{border-top:1px solid var(--ink);padding-top:20px;margin-top:8px}.hs-num{font:400 italic 34px/1.15 var(--serif);color:var(--ink);margin:6px 0!important}.hs-meter{height:10px;max-width:520px;background:rgba(22,32,26,.1);border-radius:3px;overflow:hidden}.hs-meter i{display:block;height:100%;background:#2F6B4A}
@media (max-width:640px){.hs-list{grid-template-columns:minmax(0,1fr)}}`; document.head.appendChild(css);

  function render(){
    const s = H.settings(), fixed = !!(window.BOTANICA_HAIR && window.BOTANICA_HAIR.url);
    view.innerHTML = `<div class="sp hs"><p class="sp-p">Clients try a haircut on their own photo, below the colours. The picture is made on Cloudflare, in the salon's own account.</p>
      ${s.url ? '' : `<div class="sp-bar"><p><b>Showing the example only.</b> There is no address yet, so clients see a made-up woman with a long bob and a full fringe, marked as an example. The steps to connect it are in <code>cloudflare/README.md</code>.</p></div>`}
      <form id="hsF" novalidate>
        <label class="hs-sw"><input type="checkbox" name="on"${s.on ? ' checked' : ''}><span><b>Show "See the cut" in the try-on</b><small>Off hides it completely. Colours stay as they are.</small></span></label>
        <div class="field"><label for="hsUrl">Worker address</label><input id="hsUrl" name="url" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://botanica-hair.your-name.workers.dev" value="${esc(s.url)}"${fixed ? ' readonly' : ''} aria-describedby="hsUrlH hsErr"><span class="hint" id="hsUrlH">${fixed ? 'Set in the site\'s own files.' : 'An address only. Never paste a key or a password here.'}</span></div>
        <div class="field"><label for="hsCap">Pictures a day</label><input id="hsCap" name="cap" type="number" min="1" max="90" inputmode="numeric" value="${s.cap}"><span class="hint">The page stops here. The worker has its own limit too (60 unless you changed it), and that one can't be passed.</span></div>
        <fieldset><legend>Haircuts to show</legend><div class="hs-list">${Object.entries(H.STYLES).map(([k, v]) => `<label class="hs-sw"><input type="checkbox" name="show" value="${k}"${s.show.includes(k) ? ' checked' : ''}><span><b>${esc(v[0])}</b><small>${s.url || v[3] ? esc(v[1]) : 'Shows once the worker is connected.'}</small></span></label>`).join('')}</div></fieldset>
        <label class="hs-sw"><input type="checkbox" name="best"${s.best ? ' checked' : ''}><span><b>Best quality</b><small>A slower, dearer model. About six pictures use up the whole day's allowance, so it needs its own switch in the worker as well. Leave it off to start with.</small></span></label>
        <p class="form-msg bad" id="hsErr" role="alert"></p><div class="sp-acts"><button class="dbtn pri">Save</button><a class="dbtn" href="tryon.html" target="_blank" rel="noopener">Open the try-on</a></div>
      </form>
      <section class="hs-use" aria-labelledby="hsU"><h2 id="hsU">Used today</h2><div id="hsNow" role="status"></div></section></div>`;
    now();
  }
  async function now(){
    const s = H.settings(), n = $('#hsNow'); if (!s.url){ n.innerHTML = '<p class="sp-p">Nothing to count yet. The example pictures are ready-made and use nothing.</p>'; return; }
    n.innerHTML = '<p class="sp-p">Asking the worker.</p>';
    try { const u = await H.usage(s.url), cap = Math.min(s.cap, u.cap), end = new Date(u.resets), over = !u.left || u.used >= cap;
      n.innerHTML = `<p class="hs-num">${u.used} of ${cap}</p><div class="hs-meter"><i style="width:${Math.min(100, u.used / Math.max(1, cap) * 100)}%"></i></div><p class="sp-p">${u.on === false ? 'The worker is switched off.' : over ? 'Used up. Clients are told so, and can still ask you about a cut.' : 'Clients can still make pictures today.'} Starts again at ${end.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' })}.${u.best && u.best.on ? ` Best quality: ${u.best.used} of ${u.best.cap}.` : s.best ? ' Best quality is still off in the worker, so the everyday model is used.' : ''}</p><div class="sp-acts" style="margin-top:12px"><button class="dbtn" type="button" id="hsAgain">Check again</button></div>`;
    } catch (e) { n.innerHTML = `<p class="sp-p"><b>No answer from the worker.</b> Either the address is wrong, or this website isn't in the worker's ALLOWED_ORIGINS list. This page is <code>${esc(location.origin)}</code>.</p><div class="sp-acts" style="margin-top:12px"><button class="dbtn" type="button" id="hsAgain">Check again</button></div>`; }
  }
  view.addEventListener('click', e => { if (e.target.id === 'hsAgain') now(); });
  view.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, d = new FormData(f), err = $('#hsErr'), raw = String(d.get('url') || '').trim(), cap = Number(d.get('cap')), show = d.getAll('show'); err.textContent = '';
    const bad = (m, q) => { err.textContent = m; $(q).focus(); };
    if (raw && !H.cleanURL(raw)) return bad('That isn\'t a full web address. It starts with https://', '#hsUrl');
    if (!(cap >= 1 && cap <= 90 && Number.isInteger(cap))) return bad('Pictures a day has to be a whole number from 1 to 90. More than that doesn\'t fit in Cloudflare\'s daily allowance.', '#hsCap');
    if (d.get('on') && !show.length) return bad('Tick at least one haircut, or switch the whole thing off.', '[name=show]');
    H.save({ on: !!d.get('on'), url: H.cleanURL(raw), cap, best: !!d.get('best'), show }); if (R && R.log) try { R.log('try-on', 'Haircut settings changed'); } catch (x) {} render(); toast('Saved.');
  });
  render();
})();
