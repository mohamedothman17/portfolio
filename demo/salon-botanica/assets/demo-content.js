/* Trial content from the salon's Google listing and business social accounts, shown until the salon approves it.
   Source: assets/media/demo-content/manifest.json. One switch (settings.demoContent) hides all of it.
   Per item the owner can approve, replace or remove (settings.demoMedia[id]); see demo-content.html. */
(function(){
  'use strict';
  const api = window.SBAPI; if (!api) return;
  const esc = api.util.esc, DIR = 'assets/media/demo-content/';
  const safeURL = u => /^https?:\/\//i.test(u || '') ? u : '';
  const path = f => !f ? '' : /^(data:image\/|https?:|assets\/)/.test(f) ? f : DIR + String(f).replace(/^\.?\//, '');
  // Used until manifest.json exists, and to fill what it does not carry. Flags come from looking at each photo.
  const LOCAL = [{"file":"hair-result-01.jpg","type":"hair-result","title":"Brunette curls","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-02.jpg","type":"hair-result","title":"Balayage brunette waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-03.jpg","type":"hair-result","title":"Golden blonde waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-04.jpg","type":"hair-result","title":"Brunette waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-05.jpg","type":"hair-result","title":"Ash brunette waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-06.jpg","type":"hair-result","title":"Sleek dark brunette","hair_type":"Straight","contains_client_face":false,"approved":false},{"file":"hair-result-07.jpg","type":"hair-result","title":"Long straight brunette","hair_type":"Straight","contains_client_face":false,"approved":false},{"file":"hair-result-08.jpg","type":"hair-result","title":"Blonde waves, side view","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-09.jpg","type":"hair-result","title":"Ash blonde waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-10.jpg","type":"hair-result","title":"Blonde waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-11.jpg","type":"hair-result","title":"Copper waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-12.jpg","type":"hair-result","title":"Brunette balayage waves, two views","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-13.jpg","type":"hair-result","title":"Honey blonde waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-14.jpg","type":"hair-result","title":"Sleek chestnut","hair_type":"Straight","contains_client_face":true,"approved":false},{"file":"hair-result-15.jpg","type":"hair-result","title":"Cool blonde waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-16.jpg","type":"hair-result","title":"Golden brunette, soft ends","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-17.jpg","type":"hair-result","title":"Caramel brunette waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-18.jpg","type":"hair-result","title":"Long brunette waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-19.jpg","type":"hair-result","title":"Sleek light brunette","hair_type":"Straight","contains_client_face":false,"approved":false},{"file":"hair-result-20.jpg","type":"hair-result","title":"Caramel waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-21.jpg","type":"hair-result","title":"Copper blonde layers","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-22.jpg","type":"hair-result","title":"Sleek blonde","hair_type":"Straight","contains_client_face":true,"approved":false},{"file":"hair-result-23.jpg","type":"hair-result","title":"Dark blonde waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-24.jpg","type":"hair-result","title":"Blonde balayage waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-25.jpg","type":"hair-result","title":"Sleek ombre blonde","hair_type":"Straight","contains_client_face":false,"approved":false},{"file":"hair-result-26.jpg","type":"hair-result","title":"Blonde curls","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-27.jpg","type":"hair-result","title":"Warm brunette waves, short","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-28.jpg","type":"hair-result","title":"Caramel balayage waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-29.jpg","type":"hair-result","title":"Sleek brunette bob","hair_type":"Straight","contains_client_face":true,"approved":false},{"file":"hair-result-30.jpg","type":"hair-result","title":"Long brunette with fringe","hair_type":"Straight","contains_client_face":true,"approved":false},{"file":"hair-result-31.jpg","type":"hair-result","title":"Soft blonde waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-32.jpg","type":"hair-result","title":"Blonde balayage, side view","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-33.jpg","type":"hair-result","title":"Bright blonde waves","hair_type":"Wavy","contains_client_face":true,"approved":false},{"file":"hair-result-34.jpg","type":"hair-result","title":"Blonde waves, long","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-35.jpg","type":"hair-result","title":"Rose brunette shine","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"hair-result-36.jpg","type":"hair-result","title":"Short blonde waves","hair_type":"Wavy","contains_client_face":false,"approved":false},{"file":"academy-education-day.jpg","type":"academy","title":"Colour education day with foils in the salon","contains_client_face":false,"approved":false},{"file":"academy-training-session.jpg","type":"academy","title":"Stylists at a training session in the salon","contains_client_face":false,"approved":false},{"file":"award-finalist-team-of-year.jpg","type":"award","title":"Finalist card: Hair Salon Team of the Year, November 2024","contains_client_face":false,"approved":false},{"file":"info-christmas-hours-2026.jpg","type":"notice","title":"Salon notice: closed Wed 23 December, reopen Wed 30 December","contains_client_face":false,"approved":false},{"file":"info-new-years-eve.jpg","type":"notice","title":"Salon notice: open 30 and 31 December","contains_client_face":false,"approved":false},{"file":"interior-01.jpg","type":"interior","title":"Round mirrors, styling chairs and a blue sofa","contains_client_face":false,"approved":false},{"file":"interior-02.jpg","type":"interior","title":"Styling stations with round wooden mirrors","contains_client_face":false,"approved":false},{"file":"interior-03.jpg","type":"interior","title":"The salon floor with plants and a chandelier","contains_client_face":false,"approved":false},{"file":"interior-04-chandelier.jpg","type":"interior","title":"Crystal chandelier above the mirrors","contains_client_face":false,"approved":false},{"file":"interior-05-team-at-work.jpg","type":"interior","title":"The team at work at the styling stations","contains_client_face":false,"approved":false},{"file":"interior-06-flowers.jpg","type":"interior","title":"Spring flowers beside a rattan chair","contains_client_face":false,"approved":false},{"file":"interior-chandelier-detail.jpg","type":"interior","title":"Detail of the gold chandelier","contains_client_face":false,"approved":false},{"file":"interior-christmas-lounge.jpg","type":"interior","title":"The waiting area with a Christmas tree","contains_client_face":false,"approved":false},{"file":"interior-christmas-tree.jpg","type":"interior","title":"Christmas tree beside the sofa","contains_client_face":false,"approved":false},{"file":"interior-christmas-window.jpg","type":"interior","title":"Christmas tree in the window at dusk","contains_client_face":false,"approved":false},{"file":"interior-mirrors-sun.jpg","type":"interior","title":"Sunlight on the round mirrors","contains_client_face":false,"approved":false},{"file":"interior-prosecco-trolley.jpg","type":"interior","title":"Drinks trolley with glasses by the tree","contains_client_face":false,"approved":false},{"file":"interior-refreshments.jpg","type":"interior","title":"Trolley with juice, fruit and croissants","contains_client_face":false,"approved":false},{"file":"interior-roses.jpg","type":"interior","title":"Roses on a table in the salon","contains_client_face":false,"approved":false},{"file":"interior-stations-lamps.jpg","type":"interior","title":"Styling chairs lit by small lamps","contains_client_face":false,"approved":false},{"file":"interior-stations-plants.jpg","type":"interior","title":"Styling chairs, mirrors and palms","contains_client_face":false,"approved":false},{"file":"interior-sunflowers.jpg","type":"interior","title":"Sunflowers in a glass vase","contains_client_face":false,"approved":false},{"file":"interior-wide-tulips.jpg","type":"interior","title":"Tulips with the salon floor behind","contains_client_face":false,"approved":false},{"file":"interior-window-seating.jpg","type":"interior","title":"Rattan seats by the window","contains_client_face":false,"approved":false},{"file":"products-metal-detox.jpg","type":"product","title":"L'Oreal Metal Detox treatment on the shelf","contains_client_face":false,"approved":false},{"file":"salon-5th-birthday.jpg","type":"shopfront","title":"Shopfront marked for the salon's 5th birthday","contains_client_face":false,"approved":false},{"file":"shopfront-01.jpg","type":"shopfront","title":"Salon Botanica shopfront on North Street","contains_client_face":false,"approved":false},{"file":"shopfront-02.jpg","type":"shopfront","title":"The salon window from the street","contains_client_face":false,"approved":false},{"file":"shopfront-evening.jpg","type":"shopfront","title":"The salon lit up in the evening","contains_client_face":false,"approved":false},{"file":"shopfront-sign-phone.jpg","type":"shopfront","title":"Salon Botanica hanging sign","contains_client_face":false,"approved":false},{"file":"shopfront-sign-sunset.jpg","type":"shopfront","title":"The salon sign at sunset","contains_client_face":false,"approved":false},{"file":"team-mirror-christmas.jpg","type":"team","title":"Five of the team in a mirror selfie at Christmas","contains_client_face":false,"approved":false}];
  const base = f => String(f || '').split('/').pop();
  let raw = null;
  const manifest = () => raw || (raw = fetch(DIR + 'manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).then(m => Array.isArray(m) ? m : m.items || []).then(m => { const before = {}; m.forEach(x => { if (x.type === 'before_after' && x.state === 'before') before[x.pair] = x.file; }); return m.filter(x => !(x.type === 'before_after' && x.state === 'before' && m.some(y => y.pair === x.pair && y.state === 'after'))).map(x => x.type === 'before_after' && before[x.pair] ? Object.assign({}, x, { before: before[x.pair], after: x.file, title: 'Before and after' }) : x); }).catch(() => []).then(m => { const by = Object.fromEntries(LOCAL.map(x => [x.file, x])), seen = new Set(m.map(x => base(x.file || x.path || x.src))); return m.map(x => Object.assign({}, by[base(x.file || x.path || x.src)], x)).concat(LOCAL.filter(x => !seen.has(x.file))); }));
  function norm(it, i){
    const type = String(it.type || '').toLowerCase().replace(/[ _]/g, '-');
    const before = path(it.before), after = path(it.after), file = path(it.file || it.path || it.src || it.image);
    return { id: String(it.id || it.file || it.path || 'item-' + i), type, before, after, file,
      beforeAfter: !!(before && after) && (type === 'before-after' || it.before_after === true),
      text: it.text || it.excerpt || it.quote || '', author: it.author || it.reviewer || '',
      title: it.title || it.caption || '', alt: it.alt || it.title || '', stylist: it.stylist || '', service: it.service || '', hairType: it.hair_type || it.hairType || '',
      source: it.source || '', url: safeURL(it.source_url || it.url || it.source), face: it.contains_client_face === true, approved: it.approved === true };
  }
  async function all(){
    const [m, s] = await Promise.all([manifest(), api.settings()]);
    const own = (s && s.demoMedia) || {};
    return m.map(norm).map(it => { const o = own[it.id] || {}; return Object.assign(it, { removed: !!o.removed, approved: o.approved != null ? o.approved : it.approved }, o.file ? { file: o.file, before: '', after: '', beforeAfter: false, replaced: true } : {}); });
  }
  const enabled = async () => ((await api.settings()) || {}).demoContent !== false;
  // Items without a client's face come first.
  async function visible(){ if (!(await enabled())) return []; const hide = !!((await api.settings()) || {}).demoHideFaces; return (await all()).filter(x => !x.removed && !(hide && x.face)); }
  async function set(id, patch){ const s = await api.settings(); const m = Object.assign({}, s.demoMedia); m[id] = Object.assign({}, m[id], patch); await api.saveSettings({ demoMedia: m }); }
  const setEnabled = on => api.saveSettings({ demoContent: !!on });

  const credit = x => !x.url && !x.source ? "Salon's own listing or social post" : x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Source: ${esc(x.replaced ? 'salon' : hostName(x.url))}</a>` : x.source ? 'Source: ' + esc(x.source) : '';
  const hostName = u => /google/.test(u) ? 'Google' : /instagram/.test(u) ? 'Instagram' : /facebook/.test(u) ? 'Facebook' : /tiktok/.test(u) ? 'TikTok' : 'link';
  const isVideo = f => /\.(mp4|webm)$/i.test(f);
  const srcset = f => /demo-content\/[\w-]+\.jpg$/.test(f) ? ` srcset="${esc(f.replace('demo-content/', 'real-360/').replace('.jpg', '.webp'))} 360w, ${esc(f)} 640w" sizes="(max-width:767px) 46vw, 260px"` : '';
  const media = (f, alt) => isVideo(f) ? `<video src="${esc(f)}" muted playsinline controls preload="metadata" aria-label="${esc(alt)}"></video>` : `<img src="${esc(f)}"${srcset(f)} alt="${esc(alt)}" loading="lazy" decoding="async">`;
  function slider(before, after, alt){
    return `<div class="ph ba"><img src="${esc(before)}" alt="Before: ${esc(alt)}" loading="lazy"><img class="ba-after" src="${esc(after)}" alt="After: ${esc(alt)}" loading="lazy"><i class="ba-line" aria-hidden="true"></i><span class="dc-tag">Before / after</span><input type="range" min="0" max="100" value="50" aria-label="Drag to compare before and after: ${esc(alt)}"></div>`;
  }
  document.addEventListener('input', e => { const box = e.target.closest && e.target.closest('.ba'); if (box) box.style.setProperty('--x', e.target.value + '%'); });
  document.addEventListener('click', e => {
    const ph = e.target.closest && e.target.closest('.dc-card .ph'); if (!ph || ph.classList.contains('ba') || e.target.closest('video')) return;
    const fig = ph.closest('.dc-card'), img = ph.querySelector('img'); if (!img) return;
    const d = document.createElement('dialog'); d.className = 'dc-view'; const url = safeURL(fig.dataset.src);
    d.innerHTML = `<img src="${esc(img.getAttribute('src'))}" alt="${esc(img.alt)}"><p>${fig.dataset.cap || esc(img.alt)}</p><p>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">Source: ${esc(hostName(url))}</a>` : 'From the salon’s own listing or posts'}</p><button type="button" class="btn btn-line">Close</button>`;
    d.addEventListener('click', ev => { if (ev.target === d || ev.target.closest('button')) d.close(); }); d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); d.showModal();
  });
  const quote = x => `<li class="dc-quote"><blockquote>&ldquo;${esc(x.text)}&rdquo;</blockquote><div style="font-size:13px">${x.author ? esc(x.author) + ' · ' : ''}${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Read on Google</a>` : 'Google review'}</div></li>`;
  const byLine = x => [x.title, x.service, x.stylist && 'by ' + x.stylist].filter(Boolean).map(esc).join(' · ');
  const card = x => `<li><figure class="dc-card" data-src="${esc(x.url)}" data-cap="${esc(byLine(x))}">${x.beforeAfter ? slider(x.before, x.after, x.title || 'salon work') : `<div class="ph">${media(x.file, x.alt || 'Salon Botanica')}</div>`}${byLine(x) ? `<figcaption>${byLine(x)}</figcaption>` : ''}</figure></li>`;

  const KINDS = {
    reviews: x => /review/.test(x.type) && x.text,
    instagram: x => x.file && !/review|logo|notice/.test(x.type) && /instagram/i.test(x.url + x.source),
    salon: x => x.file && /interior|shopfront|product|graphic/.test(x.type),
    team: x => x.file && /^team/.test(x.type),
    award: x => x.file && /award/.test(x.type),
    notice: x => x.file && /notice|info/.test(x.type),
    waves: x => x.file && /hair|result|work/.test(x.type) && /wav|curl/i.test(x.title),
    academy: x => x.file && /academy|course|training/.test(x.type),
    work: x => (x.beforeAfter || (x.file && /result|work|hair|before-after/.test(x.type)))
  };
  async function render(){
    const boxes = document.querySelectorAll('[data-demo]'); if (!boxes.length && document.body.dataset.page !== 'team' && document.body.dataset.page !== 'stylist') return;
    const items = await visible();
    boxes.forEach(box => {
      const kind = box.dataset.demo, list = items.filter(KINDS[kind] || (() => false)).slice(+box.dataset.from || 0, (+box.dataset.from || 0) + (+box.dataset.limit || 8));
      const ul = box.querySelector('ul'); if (ul) ul.innerHTML = list.map(kind === 'reviews' ? quote : card).join('');
      box.hidden = !list.length && !box.hasAttribute('data-keep');
      if (kind !== 'reviews' && list.length && !box.querySelector('.dc-credit')) box.insertAdjacentHTML('beforeend', '<p class="dc-credit">Photos from the salon’s own Instagram and Google listing. Tap one for its source.</p>');
    });
    document.querySelectorAll('[data-staff-reviews]').forEach(box => {
      const n = box.dataset.name, id = box.dataset.staffReviews, re = new RegExp('\\b' + n + '\\b' + (n === 'Emma' ? '(?! Sophie)' : ''), 'i');
      const list = items.filter(x => KINDS.reviews(x) && (String(x.stylist).toLowerCase().replace(/\s+/g, '-') === id || re.test(x.text))).slice(0, 3);
      box.innerHTML = list.length ? '<h2>What clients wrote</h2><ul class="dc-grid dc-wide">' + list.map(quote).join('') + '</ul>' : ''; box.hidden = !list.length;
    });
    portraits(items);
    // fixed slots in the page (service cards, bands): hidden with the switch, swapped when faces are hidden
    const by = Object.fromEntries(items.map(x => [base(x.file), x]));
    document.querySelectorAll('img[data-demo-photo]').forEach(img => {
      const x = by[img.dataset.demoPhoto] || by[img.dataset.demoAlt];
      if (!x){ img.hidden = true; return; }
      if (base(x.file) !== img.dataset.demoPhoto){ img.removeAttribute('srcset'); img.src = x.file; img.alt = x.alt; }
      img.hidden = false;
    });
  }
  // Team pictures: only where the manifest names the stylist and the salon has not uploaded its own photo.
  function portraits(items){
    const pics = items.filter(x => x.file && x.stylist && /team|portrait|staff|stylist/.test(x.type));
    if (!pics.length) return;
    const apply = () => pics.forEach(x => document.querySelectorAll('.portrait:not(.has-photo)').forEach(p => {
      if (String(x.stylist).toLowerCase().replace(/\s+/g, '-') !== p.dataset.staff) return;
      p.classList.add('has-photo'); const m = p.querySelector('.portrait-mono'); if (m) m.outerHTML = `<img src="${esc(x.file)}" alt="" loading="lazy">`;
    }));
    apply(); new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
  }
  window.BotanicaDemoContent = { all, visible, enabled, set, setEnabled, render, slider, media, credit, byLine };
  render();
})();
