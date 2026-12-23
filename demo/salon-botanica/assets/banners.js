/* Salon Botanica: banners (demo). The public side, and the data helpers the owner screen (mod-banners.js) uses.
   Load in <head> WITHOUT defer, after cms.js, so a banner is in the page before it is first painted:
     <script src="assets/banners.js"></script>
   With no active published banner this file adds nothing to the page: no style, no element, no listener.
   Data (demo): localStorage botanica.banners.live (published) / .draft; uploaded files in IndexedDB "botanica-banners".
   LIVE: supabase/banners.sql (on paper, not run). ?bn=preview shows the draft to the person on this computer.
   Text is only ever written with textContent; picture addresses and page links come from short allow-lists. */
(function(){
  'use strict';
  if (window.BotanicaBanners) return;
  const LS = { live: 'botanica.banners.live', draft: 'botanica.banners.draft', prev: 'botanica.banners.prev' };
  const DB = 'botanica-banners';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };

  /* pages a banner or its button can go to: [id as in data-page, name, address] */
  const PAGES = [['home', 'Home', 'index.html'], ['book', 'Book', 'book.html'], ['prices', 'Prices', 'prices.html'], ['team', 'Team', 'team.html'], ['gallery', 'Gallery', 'gallery.html'], ['academy', 'Academy', 'academy.html'], ['vouchers', 'Gift vouchers', 'vouchers.html'], ['shop', 'Shop', 'shop.html'], ['faq', 'Questions', 'faq.html'], ['debs', 'Debs and weddings', 'debs-weddings.html'], ['hair-colour', 'Hair colour in Swords', 'hair-colour-swords.html'], ['balayage', 'Balayage in Swords', 'balayage-swords.html'], ['tryon', 'Colour try-on', 'tryon.html'], ['account', 'Client account', 'account.html']];
  /* places between the sections of the home page: [id, name, selector] */
  const SECTIONS = [['tryon', 'Try a colour on', '#tryon'], ['sayno', 'When we would say no', '.sheet>.sayno'], ['ourstory', 'Our story', '#ourstory'], ['team', 'The team', '.sheet>.team'], ['services', 'Services', '#services'], ['guide', 'Colour words', '.sheet>.guide'], ['wall', 'Salon work', '.sheet>.wall'], ['room', 'Inside the salon', '.sheet>.room'], ['reviews', 'Reviews', '#reviews'], ['pair', 'Academy and shop', '.sheet>.pair'], ['visit', 'Find us and hours', '#visit']];
  const SPEEDS = { slow: 30, slower: 18, still: 0 };

  /* the salon's own pictures: [file, width, height, description]. Nothing with a TikTok mark; descriptions say only what is visible. */
  const DC = 'assets/media/demo-content/';
  const LIBRARY = [
    ['salon-5th-birthday', 512, 512, 'The salon window dressed for its fifth birthday'],
    ['hair-result-05', 418, 746, 'Long hair in loose waves with cool highlights, seen from behind'],
    ['interior-03', 646, 746, 'Inside the salon: plants, round mirrors and a chandelier'],
    ['hair-result-11', 416, 565, 'Copper hair in soft waves, seen from behind'],
    ['interior-stations-lamps', 512, 686, 'Styling chairs under round mirrors with the lamps on'],
    ['hair-result-20', 416, 746, 'Long blonde balayage in waves, seen from behind'],
    ['shopfront-01', 890, 652, 'The red-brick shopfront on North Street'],
    ['hair-result-34', 512, 532, 'Honey blonde waves, seen from behind'],
    ['academy-education-day', 416, 746, 'A colourist working on a section of hair, in black and white'],
    ['hair-result-13', 416, 746, 'Warm balayage from brown to golden ends, seen from behind'],
    ['interior-sunflowers', 512, 642, 'A vase of sunflowers in the salon'],
    ['hair-result-09', 416, 746, 'Long light blonde waves, seen from behind'],
    ['interior-05-team-at-work', 874, 692, 'The team at work in the salon'],
    ['interior-mirrors-sun', 512, 680, 'Round mirrors in the morning sun'],
    ['hair-result-18', 416, 746, 'Long brunette curls, seen from behind'],
    ['hair-result-01', 512, 686, 'Curled brunette hair with soft highlights, seen from behind'],
    ['hair-result-27', 416, 746, 'A wavy bob with highlights, seen from behind'],
    ['hair-result-35', 512, 642, 'A close look at glossy rose-brown waves'],
    ['hair-result-36', 512, 641, 'A short wavy bob, seen from behind'],
    ['interior-01', 890, 513, 'The salon floor with its blue sofa and mirrors'],
    ['interior-02', 874, 692, 'A row of chairs and round mirrors in daylight'],
    ['interior-04-chandelier', 646, 746, 'The crystal chandelier'],
    ['interior-stations-plants', 512, 642, 'Styling chairs between green plants'],
    ['interior-window-seating', 512, 642, 'Wicker chairs by the window'],
    ['interior-christmas-tree', 512, 512, 'The Christmas tree beside the blue sofa'],
    ['interior-christmas-lounge', 418, 746, 'The waiting corner with a Christmas tree'],
    ['shopfront-evening', 512, 384, 'The salon windows lit up in the evening']
  ].map(x => ({ ref: DC + x[0] + '.jpg', w: x[1], h: x[2], alt: x[3] }));

  /* ---------------- files in IndexedDB ---------------- */
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('media', { keyPath: 'id' }); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; }));
  const tx = async (store, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('storage')); }); };
  const idb = {
    put: rec => tx('media', 'readwrite', s => s.put(rec)), get: id => tx('media', 'readonly', s => s.get(id)), all: () => tx('media', 'readonly', s => s.getAll()), del: id => tx('media', 'readwrite', s => s.delete(id)),
    kvSet: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)), kvGet: k => tx('kv', 'readonly', s => s.get(k))
  };
  const urls = new Map();
  async function media(ref){
    ref = String(ref || '');
    if (/^assets\/[\w\-/.]+\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(ref) && !ref.includes('..')) return ref;
    if (/^https:\/\/[^\s"'<>]+$/.test(ref)) return ref;
    if (/^media:[a-z0-9]+$/.test(ref)){ const v = read('botanica.cms.media', {})[ref.slice(6)] || ''; return /^data:image\/(png|jpeg|webp);base64,/.test(v) ? v : ''; }
    if (/^idb:[a-z0-9]+$/.test(ref)){
      if (!urls.has(ref)) urls.set(ref, idb.get(ref.slice(4)).then(r => r ? URL.createObjectURL(r.blob) : '').catch(() => ''));
      return urls.get(ref);
    }
    return '';
  }

  /* ---------------- which banners are on ---------------- */
  const today = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  const status = (b, t) => { t = t || today(); return !b.on ? 'off' : b.start && t < b.start ? 'waiting' : b.end && t > b.end ? 'ended' : 'on'; };
  const pageId = () => (document.body && document.body.dataset.page) || (location.pathname.split('/').pop() || 'index').replace('.html', '').replace(/^(index)?$/, 'home');
  /* the groups this page shows: banners that share a place become one slider; a moving photo strip always stands alone */
  function slots(list, page){
    const out = [], by = {};
    (list || []).forEach(b => {
      let key = null;
      if (b.place === 'strip') key = 'strip';
      else if (b.place === 'hero') key = page === 'home' ? 'hero' : null;
      else if (b.place === 'after') key = page === 'home' && SECTIONS.some(s => s[0] === b.section) ? 'after:' + b.section : null;
      else if (b.place === 'pages' && (b.pages || []).includes(page)) key = page === 'home' ? 'hero' : 'top';
      if (!key) return;
      if (b.type === 'moving') key += '|' + b.id;
      if (!by[key]) out.push(by[key] = { key, at: key.split('|')[0], items: [] });
      by[key].items.push(b);
    });
    out.forEach(s => { s.replace = s.at === 'hero' && s.items.some(b => b.heroMode === 'replace'); });
    return out;
  }

  /* ---------------- styles (added only when there is something to show) ---------------- */
  const CSS = `
.bn{position:relative;isolation:isolate;font-family:var(--sans,system-ui);--bn-nav:76px}
.bn *{box-sizing:border-box}
.bn-slides{position:relative;overflow:hidden;background:#16201A}
.bn-slide{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity .9s ease,visibility 0s .9s}
.bn-slide.is-on{opacity:1;visibility:visible;transition:opacity .9s ease}
.bn-media,.bn-media img,.bn-media video,.bn-media picture{position:absolute;inset:0;width:100%;height:100%}
.bn-media img,.bn-media video{object-fit:cover;object-position:var(--fx,50%) var(--fy,50%)}
.bn-media img:not([src]){visibility:hidden}
.bn-veil{position:absolute;inset:0;--c:10,16,12;background:linear-gradient(rgba(var(--c),var(--a)),rgba(var(--c),var(--a)))}
.bn-veil::before,.bn-veil::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,rgba(var(--c),.66),rgba(var(--c),.3) 42%,rgba(var(--c),0) 70%)}
.bn-veil::after{background:linear-gradient(to bottom,rgba(10,16,12,.5),rgba(10,16,12,0) 24%)}
.bn-dark .bn-veil{--c:241,238,230}
.bn-mid .bn-veil::before,.bn-mc .bn-veil::before{background:radial-gradient(ellipse at var(--vx,50%) 50%,rgba(var(--c),.6),rgba(var(--c),.2) 55%,rgba(var(--c),0) 80%)}
.bn-mid .bn-veil::before{--vx:18%}
.bn-mr .bn-veil::before{background:linear-gradient(to left,rgba(var(--c),.7),rgba(var(--c),.3) 45%,rgba(var(--c),0) 70%)}
.bn-copy{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;gap:14px;padding:84px clamp(20px,6vw,96px) 92px;color:#F6F3EA;text-shadow:0 1px 14px rgba(0,0,0,.5)}
.bn-dark .bn-copy{color:#16201A;text-shadow:0 1px 14px rgba(255,255,255,.65)}
.bn-mid .bn-copy{justify-content:center}
.bn-mc .bn-copy{justify-content:center;align-items:center;text-align:center}
.bn-bc .bn-copy{align-items:center;text-align:center}
.bn-mr .bn-copy{justify-content:center;align-items:flex-end;text-align:right}
.bn .bn-small{color:inherit}
.bn-small{margin:0;font:500 clamp(14px,1.3vw,17px)/1.45 var(--tight,system-ui);max-width:46ch}
.bn .bn-title{margin:0;font-family:var(--serif,Georgia,serif);font-weight:400;font-size:clamp(34px,5vw,72px);line-height:1.04;letter-spacing:0;max-width:16ch;text-wrap:balance;text-transform:none;color:inherit}
.bn-cta{display:inline-flex;align-items:center;min-height:46px;padding:0 24px;border-radius:999px;background:var(--brass,#B8893A);color:#16201A;font:600 15px var(--tight,system-ui);text-decoration:none;text-shadow:none;margin-top:4px}
.bn .bn-cta:hover{background:var(--brass-hi,#D2A65A);color:#16201A}
.bn a:focus-visible,.bn button:focus-visible,.bn-band:focus-visible{outline:3px solid var(--brass-hi,#D2A65A);outline-offset:3px}
.bn-hero .bn-slides{height:min(76vh,760px);height:min(76svh,760px);min-height:480px}
.bn-hero.bn-full .bn-slides{height:100vh;height:100svh;max-height:none;min-height:520px}
.bn-full .bn-copy{padding-bottom:112px}
.bn-section .bn-slides{height:clamp(380px,42vw,600px)}
.bn-section .bn-copy{padding-top:44px}
.bn-section .bn-title{font-size:clamp(30px,3.6vw,54px)}
.bn-top{padding-top:var(--bn-nav);background:var(--bone,#F1EEE6)}
.bn-top .bn-slides{height:clamp(380px,44vw,620px)}
.bn-top .bn-copy{padding-top:44px}
.bn-ctrl{position:absolute;z-index:3;left:clamp(10px,4vw,82px);right:clamp(10px,4vw,82px);bottom:18px;display:flex;align-items:center;gap:4px;pointer-events:none}
.bn-ctrl>*,.bn-ctrl .bn-btn{pointer-events:auto}
.bn-btn{all:unset;box-sizing:border-box;cursor:pointer;min-width:44px;height:44px;display:inline-grid;place-items:center;border-radius:999px;background:rgba(12,18,14,.56);color:#F6F3EA;font:600 13px var(--tight,system-ui);padding:0 12px}
.bn-btn:hover{background:rgba(12,18,14,.82)}
.bn-btn[hidden]{display:none}
.bn-dots{display:flex}
.bn-dot{all:unset;cursor:pointer;width:32px;height:44px;display:grid;place-items:center}
.bn-dot i{width:9px;height:9px;border-radius:50%;border:1.5px solid #F6F3EA;background:rgba(12,18,14,.35);box-shadow:0 0 0 1px rgba(0,0,0,.35)}
.bn-dot[aria-current="true"] i{background:#F6F3EA}
.bn-gap{flex:1;pointer-events:none}
.bn-strip{background:var(--sage-deep,#2F4A3A);color:#F6F3EA;z-index:49;display:flex;align-items:center}
.bn-strip .bn-slides{flex:1;background:none;min-height:56px;display:grid}
.bn-strip .bn-slide{position:relative;grid-area:1/1;display:grid;place-items:center}
.bn-strip .bn-media{opacity:.35}
.bn-strip .bn-copy{position:relative;inset:auto;flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;text-align:center;gap:2px 14px;padding:8px 12px;text-shadow:none;color:#F6F3EA;font-size:14px}
.bn-strip .bn-title{font:600 14px/1.35 var(--tight,system-ui);max-width:none}
.bn-strip .bn-small{font-size:14px}
.bn.bn-strip .bn-cta:hover{background:none;color:inherit}
.bn-strip .bn-cta{all:unset;cursor:pointer;text-decoration:underline;text-underline-offset:3px;font-weight:600;padding:6px 0}
.bn-strip .bn-ctrl{position:static;order:2;gap:0;padding-right:4px}
.bn-strip .bn-btn{background:none;min-width:40px;padding:0 6px}
.bn-strip .bn-dots,.bn-strip .bn-gap{display:none}
body.bn-has-strip.bn-has-strip.bn-has-strip .pill-nav{margin-top:var(--bn-push,0px)}
body.bn-hero-replaced #walk{display:none}
body.bn-hero-replaced .story,body.bn-hero-replaced .proof{margin-top:0}
.bn-move{background:var(--bone,#F1EEE6);color:var(--ink,#16201A);padding:clamp(48px,7vw,104px) 0 clamp(40px,5vw,72px);--bn-h:clamp(280px,30vw,460px)}
.bn-move.bn-top{padding-top:calc(var(--bn-nav) + 24px)}
.bn-move-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:18px 32px;padding:0 clamp(20px,6vw,96px);margin-bottom:clamp(22px,3vw,40px)}
.bn-move .bn-title{font-size:clamp(36px,5.4vw,80px);max-width:18ch;color:var(--ink,#16201A)}
.bn-move .bn-small{margin-top:10px;color:var(--body,#2A312C)}
.bn-move-acts{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.bn-move .bn-cta{margin:0;background:var(--ink,#16201A);color:var(--bone,#F1EEE6)}
.bn-move .bn-btn{background:none;color:var(--ink,#16201A);border:1px solid rgba(22,32,26,.34);padding:0 18px;min-width:92px}
.bn-move .bn-btn:hover{border-color:var(--ink,#16201A)}
.bn-band{height:var(--bn-h);overflow:hidden;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none}
.bn-band:active{cursor:grabbing}
.bn-band:focus-visible{outline-offset:-3px}
.bn-track{display:flex;width:max-content;height:100%;will-change:transform}
.bn-track ul{display:flex;height:100%;margin:0;padding:0;list-style:none;flex:none}
.bn-track li{flex:none;height:var(--bn-h);width:calc(var(--bn-h) * var(--ar));background:#D9D4C7}
.bn-track img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}
.bn-band.bn-scroll{overflow-x:auto;cursor:auto;touch-action:auto;scroll-snap-type:x proximity}
.bn-scroll li{scroll-snap-align:start}
@media (max-width:767px){
  .bn{--bn-nav:70px}
  .bn-hero .bn-slides{height:min(78vh,640px);height:min(78svh,640px);min-height:460px}
  .bn-hero.bn-full .bn-slides{height:100vh;height:100svh}
  .bn-section .bn-slides,.bn-top .bn-slides{height:clamp(420px,128vw,560px)}
  .bn-copy{padding:80px 20px 152px;gap:12px}
  .bn-section .bn-copy,.bn-top .bn-copy{padding:36px 20px 88px}
  .bn-hero .bn-ctrl{bottom:84px}
  .bn-full .bn-copy{padding-bottom:152px}
  body.bn-has-strip .bn-full .bn-ctrl{bottom:140px}
  body.bn-has-strip .bn-full .bn-copy{padding-bottom:208px}
  .bn-mr .bn-copy{align-items:flex-start;text-align:left}
  .bn-ctrl{bottom:14px}
  .bn-dot{width:24px}
  .bn-move{--bn-h:clamp(250px,76vw,320px)}
}
@media (prefers-reduced-motion:reduce){.bn-slide,.bn-slide.is-on{transition:none}.bn-track{will-change:auto}}`;
  function style(){ if (document.getElementById('bn-css')) return; const s = document.createElement('style'); s.id = 'bn-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  /* ---------------- drawing ---------------- */
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const clean = v => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E]/g, ' ').slice(0, 300);
  const href = id => (PAGES.find(p => p[0] === id) || [])[2] || '';
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData);
  const phone = () => matchMedia('(max-width: 767px)').matches;
  let live = [];   // what is on the page now, so it can be taken away again

  function watch(el, fn, margin){ if (!('IntersectionObserver' in window)){ fn(true); return () => {}; } const o = new IntersectionObserver(l => fn(l[l.length - 1].isIntersecting), { rootMargin: margin || '0px' }); o.observe(el); return () => o.disconnect(); }

  function slider(slot){
    const at = slot.at, strip = at === 'strip', many = slot.items.length > 1;
    const root = mk('section', 'bn ' + (strip ? 'bn-strip' : at === 'hero' ? 'bn-hero' + (slot.replace ? ' bn-full' : '') : at === 'top' ? 'bn-top' : 'bn-section'));
    root.setAttribute('aria-label', strip ? 'Salon notice' : 'Salon news'); if (many) root.setAttribute('aria-roledescription', 'carousel');
    const box = mk('div', 'bn-slides'); root.append(box);
    const quiet = still(), off = [];
    let i = 0, user = false, hover = false, focus = false, seen = false, near = false, sound = false, timer = 0;

    const slides = slot.items.map((b, n) => {
      const s = mk('div', 'bn-slide bn-' + (b.tone === 'dark' ? 'dark' : 'light') + ' bn-' + ({ ml: 'mid', c: 'mc', bc: 'bc', mr: 'mr' }[b.pos] || 'bl'));
      if (many){ s.setAttribute('role', 'group'); s.setAttribute('aria-roledescription', 'slide'); s.setAttribute('aria-label', (n + 1) + ' of ' + slot.items.length); }
      s.style.setProperty('--fx', (b.fx == null ? 50 : +b.fx) + '%'); s.style.setProperty('--fy', (b.fy == null ? 50 : +b.fy) + '%');
      const o = { b, s, img: null, vid: null, loaded: false };
      const main = b.main || null, wantPhone = phone() && b.phone && b.phone.ref;
      if (main && main.ref || wantPhone){
        const m = mk('div', 'bn-media'), kind = wantPhone ? 'image' : main.kind, alt = b.deco ? '' : clean(b.alt);
        if (kind === 'video' && !quiet){
          const v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'none';
          if (alt) v.setAttribute('aria-label', alt); else v.setAttribute('aria-hidden', 'true'); o.vid = v; m.append(v);
        } else {
          const im = new Image(); im.alt = alt; im.decoding = 'async'; if (b.deco) im.setAttribute('aria-hidden', 'true'); o.img = im; m.append(im);
        }
        o.kind = kind; o.ref = wantPhone ? b.phone.ref : main.ref;
        s.append(m);
        if (!strip){ const v = mk('div', 'bn-veil'); v.style.setProperty('--a', String(Math.max(0, Math.min(80, +b.shade || 0)) / 100)); s.append(v); }
      }
      const c = mk('div', 'bn-copy');
      if (b.small) c.append(mk('p', 'bn-small', clean(b.small)));
      if (b.title) c.append(mk(slot.replace && n === 0 ? 'h1' : strip ? 'p' : 'h2', 'bn-title', clean(b.title)));
      if (b.btn && href(b.link)){ const a = mk('a', 'bn-cta', clean(b.btn)); a.href = href(b.link); c.append(a); }
      s.append(c); box.append(s); return o;
    });

    /* pictures and video are fetched only when the banner is close */
    async function load(o){
      if (o.loaded || !o.ref) return; o.loaded = true;
      const stillRef = (o.b.poster && o.b.poster.ref) || (o.b.auto && o.b.auto.ref) || (o.b.phone && o.b.phone.ref) || '';
      if (o.vid){ if (stillRef) o.vid.poster = await media(stillRef); o.vid.src = await media(o.ref); play(); return; }
      if (!o.img) return;
      if (o.kind === 'video') o.ref = stillRef || o.ref;
      o.full = await media(o.ref); o.frame = o.kind === 'gif' ? await media((o.b.auto && o.b.auto.ref) || '') : '';
      play();
    }
    const stopped = () => user || quiet;
    function play(){
      slides.forEach((o, n) => {
        const on = n === i && seen && !document.hidden;
        if (o.vid){ o.vid.muted = !(sound && n === i); if (on && !user){ const p = o.vid.play(); if (p) p.catch(() => {}); } else o.vid.pause(); }
        if (o.img && o.full){ const src = o.kind === 'gif' && (stopped() || !on) && o.frame ? o.frame : o.full; if (o.img.getAttribute('src') !== src) o.img.src = src; }
      });
      clearTimeout(timer);
      if (many && !stopped() && !hover && !focus && seen && !document.hidden) timer = setTimeout(() => show(i + 1), 7000);
    }
    function show(n){
      i = (n + slides.length) % slides.length;
      slides.forEach((o, k) => { o.s.classList.toggle('is-on', k === i); o.s.inert = k !== i; o.s.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
      dots.forEach((d, k) => d.setAttribute('aria-current', k === i ? 'true' : 'false'));
      if (near){ load(slides[i]); load(slides[(i + 1) % slides.length]); }
      if (soundBtn) soundBtn.hidden = !slides[i].vid;
      play();
    }

    const moving = !quiet && (many || slides.some(o => o.kind === 'video' || o.kind === 'gif'));
    const ctrl = mk('div', 'bn-ctrl'), dots = []; let pauseBtn = null, soundBtn = null;
    const btn = (label, text, fn) => { const b = mk('button', 'bn-btn', text); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
    if (many){
      ctrl.append(btn('Previous banner', '‹', () => show(i - 1)));
      const d = mk('div', 'bn-dots'); slides.forEach((o, n) => { const x = mk('button', 'bn-dot'); x.type = 'button'; x.setAttribute('aria-label', 'Banner ' + (n + 1)); x.append(mk('i')); x.onclick = () => show(n); dots.push(x); d.append(x); }); ctrl.append(d);
      ctrl.append(btn('Next banner', '›', () => show(i + 1)));
    }
    ctrl.append(mk('span', 'bn-gap'));
    if (slides.some(o => o.vid)){ soundBtn = btn('Turn the sound on', 'Sound on', () => { sound = !sound; soundBtn.textContent = sound ? 'Sound off' : 'Sound on'; soundBtn.setAttribute('aria-label', 'Turn the sound ' + (sound ? 'off' : 'on')); play(); }); ctrl.append(soundBtn); }
    if (moving){ pauseBtn = btn('Pause the banner', 'Pause', () => { user = !user; pauseBtn.textContent = user ? 'Play' : 'Pause'; pauseBtn.setAttribute('aria-label', (user ? 'Play' : 'Pause') + ' the banner'); play(); }); ctrl.append(pauseBtn); }
    if (strip){ const x = btn('Close this notice', '×', () => { try { sessionStorage.setItem('botanica.banners.closed', slot.items.map(b => b.id).join()); } catch (e) {} destroy(); document.body.classList.remove('bn-has-strip'); window.dispatchEvent(new Event('resize')); }); ctrl.append(x); }
    if (ctrl.querySelector('button')) root.append(ctrl);

    root.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse'){ hover = true; play(); } });
    root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse'){ hover = false; play(); } });
    root.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')){ focus = true; play(); } });
    root.addEventListener('focusout', e => { if (!root.contains(e.relatedTarget)){ focus = false; play(); } });
    if (many){
      root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight'){ e.preventDefault(); show(i + (e.key === 'ArrowLeft' ? -1 : 1)); } });
      let x0 = null, y0 = 0;
      box.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; x0 = e.clientX; y0 = e.clientY; });
      box.addEventListener('pointerup', e => { if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(i + (dx < 0 ? 1 : -1)); });
      box.addEventListener('pointercancel', () => { x0 = null; });
      box.style.touchAction = 'pan-y';
    }
    const vis = () => play(); document.addEventListener('visibilitychange', vis);
    off.push(watch(root, v => { near = near || v; if (v){ load(slides[i]); if (many) load(slides[(i + 1) % slides.length]); } }, '400px'));
    off.push(watch(root, v => { seen = v; play(); }));

    function destroy(){ clearTimeout(timer); off.forEach(f => f()); document.removeEventListener('visibilitychange', vis); slides.forEach(o => { if (o.vid){ o.vid.pause(); o.vid.removeAttribute('src'); } }); root.remove(); }
    show(0);
    return { slot, root, destroy, show, ids: slot.items.map(b => b.id) };
  }

  /* ---------------- the moving photo strip ---------------- */
  function moving(slot){
    const b = slot.items[0], at = slot.at;
    const root = mk('section', 'bn bn-move' + (at === 'top' || slot.replace ? ' bn-top' : ''));
    const head = mk('div', 'bn-move-head'), words = mk('div'), acts = mk('div', 'bn-move-acts');
    const h = mk(slot.replace ? 'h1' : 'h2', 'bn-title', clean(b.title || 'From the salon')); h.id = 'bn-h-' + String(b.id).replace(/\W/g, ''); root.setAttribute('aria-labelledby', h.id);
    words.append(h); if (b.small) words.append(mk('p', 'bn-small', clean(b.small)));
    head.append(words, acts); if (b.btn && href(b.link)){ const a = mk('a', 'bn-cta', clean(b.btn)); a.href = href(b.link); acts.append(a); }
    root.append(head);
    const band = mk('div', 'bn-band'); band.tabIndex = 0; band.setAttribute('role', 'group');
    const track = mk('div', 'bn-track'); band.append(track); root.append(band);
    const photos = (b.photos || []).filter(p => p && p.ref), speed = SPEEDS[b.speed] == null ? 30 : SPEEDS[b.speed];
    const loop = !still() && speed > 0 && photos.length > 1;
    band.setAttribute('aria-label', 'Photos from the salon. ' + (loop ? 'Use the arrow keys or drag to move them.' : 'Scroll sideways to see them all.'));
    let near = false, anim = null, user = false, hover = false, focus = false, seen = false, drag = null, set = 0, pauseBtn = null, raf = 0;
    const list = (times, hidden) => { const u = mk('ul'); if (hidden) u.setAttribute('aria-hidden', 'true');
      for (let t = 0; t < times; t++) photos.forEach(p => { const li = mk('li'); li.style.setProperty('--ar', String((+p.w || 3) / (+p.h || 4))); const im = new Image(); im.alt = hidden || t ? '' : clean(p.alt); if (t && !hidden) li.setAttribute('aria-hidden', 'true'); im.decoding = 'async'; im.draggable = false; im.dataset.ref = p.ref; li.append(im); u.append(li); });
      return u; };
    const fill = () => track.querySelectorAll('img[data-ref]').forEach(async im => { const r = im.dataset.ref; im.removeAttribute('data-ref'); im.src = await media(r); });
    function state(){ if (!anim) return; const go = !user && !hover && !focus && !drag && seen && !document.hidden; if (go) anim.play(); else anim.pause(); root.dataset.moving = go ? '1' : '0'; }
    function build(){
      const hgt = band.clientHeight, w = band.clientWidth; if (!hgt || !w) return;
      const one = photos.reduce((s, p) => s + hgt * ((+p.w || 3) / (+p.h || 4)), 0), times = loop ? Math.max(1, Math.ceil(w / one)) : 1;
      const want = one * times; if (Math.abs(want - set) < 1 && track.childElementCount) return; set = want;
      const t0 = anim ? (anim.currentTime || 0) / (anim.effect.getTiming().duration || 1) % 1 : 0;
      if (anim){ anim.cancel(); anim = null; }
      track.replaceChildren(list(times, false)); if (loop) track.append(list(times, true));
      if (loop && track.animate){ const d = want / speed * 1000; anim = track.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-want}px,0,0)` }], { duration: d, iterations: Infinity, easing: 'linear' }); anim.pause(); anim.currentTime = t0 * d; }
      else band.classList.add('bn-scroll');
      if (near) fill(); state();
    }
    const dur = () => anim.effect.getTiming().duration;
    const nudge = px => { if (!anim) return; const d = dur(), t = (anim.currentTime || 0) - px / set * d; anim.currentTime = ((t % d) + d) % d; };
    if (loop){
      pauseBtn = mk('button', 'bn-btn', 'Pause'); pauseBtn.type = 'button'; pauseBtn.setAttribute('aria-label', 'Pause the moving photos');
      pauseBtn.onclick = () => { user = !user; pauseBtn.textContent = user ? 'Play' : 'Pause'; pauseBtn.setAttribute('aria-label', (user ? 'Play' : 'Pause') + (user ? ' the photos' : ' the moving photos')); state(); };
      acts.append(pauseBtn);
      band.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse'){ hover = true; state(); } });
      band.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse'){ hover = false; state(); } });
      band.addEventListener('focus', () => { focus = band.matches(':focus-visible'); state(); });
      band.addEventListener('blur', () => { focus = false; state(); });
      band.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); focus = true; state(); nudge(e.key === 'ArrowLeft' ? 160 : -160); });
      band.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX }; try { band.setPointerCapture(e.pointerId); } catch (x) {} state(); });
      band.addEventListener('pointermove', e => { if (!drag) return; nudge(e.clientX - drag.x); drag.x = e.clientX; });
      const up = () => { if (!drag) return; drag = null; state(); };
      band.addEventListener('pointerup', up); band.addEventListener('pointercancel', up);
    } else band.classList.add('bn-scroll');
    const off = [], size = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(build); };
    addEventListener('resize', size); document.addEventListener('visibilitychange', state);
    off.push(watch(root, v => { if (v){ near = true; build(); fill(); } }, '500px'));
    off.push(watch(band, v => { seen = v; state(); }));
    if ('ResizeObserver' in window){ const ro = new ResizeObserver(size); ro.observe(band); off.push(() => ro.disconnect()); }
    function destroy(){ off.forEach(f => f()); removeEventListener('resize', size); document.removeEventListener('visibilitychange', state); if (anim) anim.cancel(); root.remove(); }
    return { slot, root, destroy, build, ids: [b.id] };
  }

  /* ---------------- putting it on the page ---------------- */
  const closedEl = e => { if (document.readyState !== 'loading') return true; for (let n = e; n && n !== document.body; n = n.parentElement) if (n.nextSibling) return true; return false; };
  let pending = [];
  function insert(v){
    const at = v.slot.at, b = document.body; if (!b) return false;
    if (at === 'strip'){
      if (!b.firstElementChild) return false;
      const bar = document.querySelector('body > .cms-bar') || document.querySelector('body > .skip'); bar ? bar.after(v.root) : b.prepend(v.root);
      b.classList.add('bn-has-strip');
    } else if (at === 'hero' || at === 'top'){
      const main = document.querySelector('main'), ref = document.getElementById('walk') || (main && main.firstElementChild) || (document.readyState !== 'loading' && main);
      if (!ref){ if (document.readyState === 'loading') return false; const nav = document.querySelector('.pill-nav'); nav ? nav.after(v.root) : b.prepend(v.root); return true; }
      if (ref === main) main.prepend(v.root); else ref.before(v.root);
      if (v.slot.replace) b.classList.add('bn-hero-replaced');
    } else {
      const s = SECTIONS.find(x => 'after:' + x[0] === at), e = s && document.querySelector(s[2]);
      if (!e || !closedEl(e)) return false;
      let last = e; while (last.nextElementSibling && last.nextElementSibling.dataset.bnAt === at) last = last.nextElementSibling;
      last.after(v.root);
    }
    return true;
  }
  const place = () => { pending = pending.filter(v => !insert(v)); };
  function clear(){ live.forEach(v => v.destroy()); live = []; pending = []; if (document.body) document.body.classList.remove('bn-has-strip', 'bn-hero-replaced'); document.documentElement.style.removeProperty('--bn-push'); }
  const push = () => { const s = document.querySelector('.bn-strip'); if (s) document.documentElement.style.setProperty('--bn-push', Math.max(0, Math.round(s.getBoundingClientRect().bottom)) + 'px'); };

  function mount(list, page){
    clear();
    let shut = ''; try { shut = sessionStorage.getItem('botanica.banners.closed') || ''; } catch (e) {}
    const groups = slots(list, page).filter(s => !(s.at === 'strip' && !preview && s.items.map(b => b.id).join() === shut));
    if (!groups.length) return 0;
    style();
    live = groups.map(s => s.items[0].type === 'moving' ? moving(s) : slider(s));
    live.forEach(v => { v.root.setAttribute('data-cms-own', ''); v.root.setAttribute('data-bn-at', v.slot.at); });
    pending = live.slice(); place(); push();
    return live.length;
  }

  /* ---------------- run ---------------- */
  const preview = /[?&]bn=preview\b/.test(location.search);
  if (preview){ window.doNotTrack = '1'; window.__botanicaOverlay = window.__botanicaOverlay || 'banners'; }
  const current = () => { const d = read(preview ? LS.draft : LS.live, null), t = today(); return ((d && d.list) || []).filter(b => b && status(b, t) === 'on'); };

  let started = false, mo = null;
  function listen(){ if (started) return; started = true;
    addEventListener('scroll', push, { passive: true }); addEventListener('resize', push);
    document.addEventListener('botanica:cms-ready', () => { live.filter(v => v.root.isConnected && v.slot.at.startsWith('after:')).forEach(v => insert(v)); push(); });
  }
  /* the owner screen uses this to show a draft inside its preview frame: every banner given is shown, whatever its dates */
  function apply(list, o){
    listen(); const page = pageId(); const n = mount(list, page);
    if (preview || (o && o.preview)){ if (!document.getElementById('bn-pv')){ const st = mk('style', null, '.mb-layer,.mb-cookie,.mb-ck-link,.tr-layer,.desk-loader,.pu-root,.pwa-card{display:none!important}'); st.id = 'bn-pv'; document.head.appendChild(st); } }
    const v = o && o.focus && live.find(x => x.ids.includes(o.focus));
    if (v){ if (v.show) v.show(v.ids.indexOf(o.focus)); }
    setTimeout(() => { window.dispatchEvent(new Event('resize')); push(); }, 30);
    return { count: n, found: !!v, el: v ? v.root : null };
  }

  function start(){
    if (document.body && document.body.classList.contains('dash')) return;
    const list = current(); if (!list.length && !preview) return;
    let ran = false;   // once only: this is called from a MutationObserver
    const run = () => {
      if (ran || !document.body || document.body.classList.contains('dash')) return;
      ran = true; listen(); if (preview) apply(list, { preview: true }); else mount(list, pageId());
    };
    if (document.readyState === 'loading'){
      mo = new MutationObserver(() => { if (!document.body || !document.querySelector('main')) return; run(); place(); push(); });
      mo.observe(document.documentElement, { childList: true, subtree: true });
      document.addEventListener('DOMContentLoaded', () => { mo.disconnect(); run(); place(); push(); window.dispatchEvent(new Event('resize')); }, { once: true });
    } else { run(); place(); push(); }
  }

  window.BotanicaBanners = { LS, DB, PAGES, SECTIONS, SPEEDS, LIBRARY, idb, media, today, status, slots, apply, clear, href };
  start();
  /* published from another tab: redraw */
  if (!preview) addEventListener('storage', e => { if (e.key !== LS.live || !document.body || document.body.classList.contains('dash')) return; const l = current(); if (l.length || live.length){ listen(); mount(l, pageId()); window.dispatchEvent(new Event('resize')); } });
})();
