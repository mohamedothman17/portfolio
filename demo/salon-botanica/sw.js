/* Salon Botanica service worker (client app and desk).
   RAISE VERSION ON EVERY DEPLOY: it drops the old cache and shows "A new version is ready" in open apps. */
'use strict';
const VERSION = '2026-12-23-3';
const SCOPE = self.registration.scope;                       // works at the domain root or in a subfolder
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);
const PREFIX = 'botanica|' + SCOPE + '|';                    // other projects on the same origin are left alone
const C = { core: PREFIX + VERSION + '|core', pages: PREFIX + VERSION + '|pages', code: PREFIX + VERSION + '|code', img: PREFIX + VERSION + '|img', font: PREFIX + VERSION + '|font' };
const LIMIT = { pages: 40, code: 140, img: 60, font: 30 };
const MAX_IMG = 1.5 * 1024 * 1024;
const NEVER_PAGES = ['access.html', 'pay.html', 'payments.html'];   // sign-in and payment screens
const CORE = ['offline.html', 'assets/app.js', 'assets/app-shell.css', 'assets/notify-app.js', 'assets/notify-app.css', 'assets/staffroom.js', 'assets/staffroom.css', 'assets/pwa/client-192.png', 'assets/pwa/desk-192.png', 'assets/pwa/badge-96.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=Marcellus&display=swap';

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(C.core);
  await c.addAll(CORE.map(p => new Request(new URL(p, SCOPE), { cache: 'reload' })));
  try { const r = await fetch(FONT_CSS, { credentials: 'omit' }); if (r.ok) await (await caches.open(C.font)).put(FONT_CSS, r); } catch (err) {}
  // no skipWaiting here: an open app keeps its version until the person taps Update
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const keep = Object.values(C);
  await Promise.all((await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== PREFIX + 'keep' && !keep.includes(k)).map(k => caches.delete(k)));
  await self.clients.claim();
})()));

/* What may be stored. Anything not named here goes straight to the network and is never kept. */
function kind(url, req){
  if (url.hostname === 'fonts.gstatic.com') return 'font';
  if (url.hostname === 'fonts.googleapis.com') return 'fontcss';
  if (!url.href.startsWith(SCOPE)) return null;               // APIs, payment providers, everything else off-site
  const path = url.href.slice(SCOPE.length).split(/[?#]/)[0];
  if (req.mode === 'navigate') return 'page';
  if (!(path.startsWith('assets/') || path === 'favicon.ico' || /\.webmanifest$/.test(path))) return null;
  if (path === 'assets/config.js') return null;               // live keys
  if ([...url.searchParams.keys()].some(k => k !== 'v')) return null;
  if (/\.(js|css|json|webmanifest)$/.test(path)) return 'code';
  if (/\.(png|jpe?g|webp|avif|gif|svg|ico)$/.test(path)) return 'img';
  if (/\.woff2?$/.test(path)) return 'font';
  return null;                                                // video, downloads, course files
}
const storable = res => res && res.status === 200 && (res.type === 'basic' || res.type === 'cors') && !res.redirected && !/no-store|private/i.test(res.headers.get('Cache-Control') || '');

async function save(name, key, res, limit){
  try {
    const c = await caches.open(name);
    await c.put(key, res);
    const keys = await c.keys();
    for (let i = 0; i < keys.length - limit; i++) await c.delete(keys[i]);
  } catch (err) { /* storage full: the site still works from the network */ }
}
const pageKey = url => url.origin + url.pathname.replace(/\/$/, '/index.html');   // query strings are never written down
const neverPage = url => NEVER_PAGES.includes(url.pathname.split('/').pop());

/* Network first. 'no-cache' asks the server again each time, so a new file is never hidden by the browser's own cache. */
async function networkFirst(e, req, name, key, limit, keepIt){
  const c = await caches.open(name);
  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (keepIt && storable(res)) e.waitUntil(save(name, key, res.clone(), limit));
    return res;
  });
  if (!LOCAL){                                                // very slow signal: use the saved copy after 8 seconds
    const old = await c.match(key);
    if (old) return Promise.race([net, new Promise(ok => setTimeout(ok, 8000, old))]).catch(() => old);
  }
  try { return await net; }
  catch (err) { const old = await c.match(key); if (old) return old; throw err; }
}

async function page(e){
  const url = new URL(e.request.url), key = pageKey(url);
  try { return await networkFirst(e, e.request, C.pages, key, LIMIT.pages, !neverPage(url)); }
  catch (err) { return (await caches.match(new URL('offline.html', SCOPE).href)) || Response.error(); }
}

async function image(e, req){
  const c = await caches.open(C.img), old = await c.match(req);
  const net = fetch(req, { cache: 'no-cache' }).then(async res => {
    if (storable(res)){ const copy = res.clone(); e.waitUntil(copy.blob().then(b => b.size <= MAX_IMG ? save(C.img, req.url, new Response(b, { status: 200, headers: res.headers }), LIMIT.img) : null)); }
    return res;
  });
  if (old && !LOCAL){ e.waitUntil(net.catch(() => {})); return old; }          // show the saved picture, refresh it behind
  try { return await net; } catch (err) { if (old) return old; const core = await caches.match(req); if (core) return core; throw err; }
}

async function font(e, req, isCss){
  const c = await caches.open(C.font), old = await c.match(req.url);
  if (old && !isCss) return old;
  const net = fetch(req.url, { mode: 'cors', credentials: 'omit' }).then(res => { if (res.ok) e.waitUntil(save(C.font, req.url, res.clone(), LIMIT.font)); return res; });
  if (old){ e.waitUntil(net.catch(() => {})); return old; }
  return net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('Authorization') || req.headers.has('apikey') || req.headers.has('range') || req.cache === 'no-store') return;
  const url = new URL(req.url), k = kind(url, req);
  if (!k) return;
  if (k === 'page') e.respondWith(page(e));
  else if (k === 'code') e.respondWith(networkFirst(e, req, C.code, req.url, LIMIT.code, true).catch(async () => (await caches.match(req)) || Response.error()));
  else if (k === 'img') e.respondWith(image(e, req));
  else e.respondWith(font(e, req, k === 'fontcss'));
});

self.addEventListener('message', e => {
  const m = e.data || {};
  if (m.type === 'update') self.skipWaiting();
  if (m.type === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION);
  // the first visit loads before the worker is in charge, so the page tells it what it used
  if (m.type === 'keep' && Array.isArray(m.urls)) e.waitUntil(Promise.all(m.urls.slice(0, 80).map(async u => {
    try {
      const url = new URL(u), isPage = u === m.page, k = kind(url, { mode: isPage ? 'navigate' : 'no-cors' });
      if (!k || k === 'fontcss' || k === 'font' || (isPage && neverPage(url))) return;
      const key = isPage ? pageKey(url) : url.href, name = C[isPage ? 'pages' : k];
      if (await (await caches.open(name)).match(key)) return;
      const res = await fetch(url.href, { cache: 'no-cache' });
      if (!storable(res)) return;
      if (k === 'img' && (await res.clone().blob()).size > MAX_IMG) return;
      await save(name, key, res, LIMIT[isPage ? 'pages' : k]);
    } catch (err) {}
  })));
});

/* ---------- notifications ---------- */
const TITLES = { booked: 'New booking', cancelled: 'Booking cancelled', reminder: 'Your visit is tomorrow' };
function show(d){
  const desk = d.type !== 'reminder';
  return self.registration.showNotification(String(d.title || TITLES[d.type] || 'Salon Botanica').slice(0, 80), {
    body: String(d.body || '').slice(0, 180),
    icon: new URL('assets/pwa/' + (desk ? 'desk' : 'client') + '-192.png', SCOPE).href,
    badge: new URL('assets/pwa/badge-96.png', SCOPE).href,
    tag: d.tag || d.type || 'botanica',
    data: { url: d.url || (desk ? 'dashboard.html?app=1#calendar' : 'account.html?app=1') }
  });
}
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data.text() }; }
  e.waitUntil(show(d));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const info = e.notification.data || {};
  if (e.action === 'stop'){                                   // remember it; the next page that opens applies it
    e.waitUntil((async () => {
      const c = await caches.open(PREFIX + 'keep'), k = new URL('stopped.json', SCOPE).href, old = await c.match(k);
      const list = old ? await old.json() : [];
      list.push({ aud: info.aud, type: info.type });
      await c.put(k, new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
      (await self.clients.matchAll({ type: 'window' })).forEach(w => w.postMessage({ type: 'stop' }));
    })());
    return;
  }
  let url = new URL((e.notification.data && e.notification.data.url) || './', SCOPE);
  if (!url.href.startsWith(SCOPE)) url = new URL(SCOPE);
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = list.find(w => w.url.startsWith(SCOPE) && new URL(w.url).pathname === url.pathname);
    if (open){ await open.focus(); if (open.url !== url.href && open.navigate) await open.navigate(url.href).catch(() => {}); return; }
    await self.clients.openWindow(url.href);
  })());
});
