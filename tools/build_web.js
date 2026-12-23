/* Builds /work/websites/, /work/salon-botanica/, /work/osom/ and adds them to sitemap.xml.
   Run from portfolio-site: node tools/build_web.js */
const fs = require('fs'), path = require('path');
const S = 'https://mohamedothman.site/', TODAY = new Date().toISOString().slice(0, 10), up = '../../';
const CSP = `default-src 'self'; script-src 'self' https://cloud.umami.is; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self' https://gateway.umami.is https://cloud.umami.is; object-src 'none'; base-uri 'self'; form-action 'none'`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WA = 'https://wa.me/201027886089?text=' + encodeURIComponent('Hi Mohamed, I saw your websites on mohamedothman.site.');
const DEMO = up + 'demo/salon-botanica/';
const img = (n, alt, w = 1440, h = 900) => `<img src="${up}media/web/${n}.webp" alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy">`;
const fig = (n, alt, cap) => `<figure class="shot">${img(n, alt)}<figcaption>${cap}</figcaption></figure>`;
const vid = (n, poster, cap, cls) => `<figure class="shot ${cls || ''}"><video src="${up}media/web/${n}.mp4" poster="${up}media/web/${poster}.webp" controls playsinline preload="none"></video><figcaption>${cap}</figcaption></figure>`;
const cta = h => `<section class="cta"><h2>${esc(h)}</h2><p>Tell me what you do and send a link to what you have now. You get one fixed price and a date in writing.</p><div class="row"><a class="btn btn-signal" href="${up}#brief">Start a project</a><a class="btn" href="${WA}">WhatsApp</a><a class="btn" href="mailto:hello@mohamedothman.site">hello@mohamedothman.site</a></div></section>`;
const person = { '@type': 'Person', '@id': S + '#person', name: 'Mohamed Othman', url: S };
function page(url, name, title, desc, og, body, type) {
  const items = [['Home', ''], ['Websites', 'work/websites/']]; if (url !== 'work/websites/') items.push([name, url]);
  const crumbs = `<p class="crumbs">${items.map((it, i) => i === items.length - 1 ? esc(it[0]) : `<a href="${up + it[1]}">${esc(it[0])}</a>`).join(' / ')}</p>`;
  const schema = { '@context': 'https://schema.org', '@graph': [Object.assign({ name: title, description: desc, url: S + url }, type), { '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: S + it[1] })) }] };
  const html = `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${S + url}">
<meta property="og:type" content="article">
<meta property="og:url" content="${S + url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${S}media/web/${og}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="64x64" href="${up}media/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}pages.css">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="${up}"><img src="${up}media/logo-mo.svg" alt="" width="30" height="30">Mohamed Othman</a>
<nav><a class="hide-s" href="${up}work/websites/">Websites</a><a class="hide-s" href="${up}work/brand-ads/">Video work</a><a class="hide-s" href="${up}guides/">Guides</a><a class="btn btn-signal btn-sm" href="${up}#brief">Start a project</a></nav></div></header>
<main class="wrap wide">
${crumbs}${body}
</main>
<footer><div class="wrap"><span>Mohamed Othman · Video editing and websites · Cairo time (UTC+2)</span><span><a href="mailto:hello@mohamedothman.site">hello@mohamedothman.site</a> · <a href="https://www.instagram.com/othman00o/">Instagram</a> · <a href="${up}ar/">العربية</a></span></div></footer>
</body></html>
`;
  fs.mkdirSync(url, { recursive: true }); fs.writeFileSync(path.join(url, 'index.html'), html);
}
const card = (href, n, alt, b, t) => `<a class="card site" href="${href}">${img(n, alt)}<div><b>${b}</b>${t}</div></a>`;
const FAQ = [
  ['Can I change the site myself?', 'Yes. You get an owner area where you change words, photos, prices and offers, see the result, then publish. You don’t need to ring me to fix a price.'],
  ['We already use a booking app. Do we have to leave it?', 'No. The site can send people to the app you use now. If you want your own booking system later, it can be added.'],
  ['Who owns it?', 'You do: the domain, the site and your content, once the final payment is made.'],
  ['Can you make the videos too?', 'Yes, that is my main work. The film, the reels and the site come from one person, so they look like the same business.'],
];
page('work/websites/', 'Websites', 'Websites and booking systems · Mohamed Othman', 'Websites with booking, a shop, courses and an owner area you can run yourself, designed and built by Mohamed Othman. Open the live examples.', 'og-web.jpg',
`<p class="kicker">Websites</p><h1>The video gets them interested. The site gets them booked.</h1>
<p class="lead">I design and build websites for businesses people visit, book or buy from, and the owner area behind them. Both examples below are open. Click through them before you write to me.</p>
<div class="pair">${card(up + 'work/salon-botanica/', 'home', 'Salon Botanica concept site, home page', 'Salon Botanica', 'Concept for a hair colour salon in Swords, Ireland: booking, academy, shop, owner dashboard and two films')}${card(up + 'work/osom/', 'osom', 'OSOM platform, English page', 'OSOM', 'My own live platform for psychology research, in Arabic and English')}</div>
<h2>What I can build</h2><ul class="ticks"><li>A site in your own look, using your real photos and your words</li><li>Online booking by service, person and time</li><li>A shop, gift vouchers, courses and client accounts</li><li>An owner dashboard: diary, clients, messages, offers and results</li><li>Phone first, in English, Arabic or both</li><li>The film and reels to go with it</li></ul>
<h2>How it works</h2><ol class="steps"><li>You send me your business and whatever you have now. I send back a fixed price and a date in writing.</li><li>You get a working version on a private link and try it on your phone.</li><li>You send your notes. I change it, connect your domain and put it live.</li><li>I show you how to run it, and you decide if you want me to keep looking after it.</li></ol>
<h2>Questions</h2>${FAQ.map(q => `<details><summary>${esc(q[0])}</summary><p>${esc(q[1])}</p></details>`).join('')}
${cta('Need a site people can book from?')}`,
{ '@type': 'Service', serviceType: 'Website design and development', provider: person, areaServed: ['Europe', 'United Kingdom', 'United States', 'Gulf', 'Worldwide'] });

page('work/salon-botanica/', 'Salon Botanica', 'Salon Botanica: concept website and films · Mohamed Othman', 'A concept site for a hair colour salon in Swords, Ireland: booking, colour try-on, academy, shop, an owner dashboard and two short films. Open it and try it.', 'og-web.jpg',
`<p class="kicker">Concept website and films</p><h1>A salon that teaches colour, given a site that says so.</h1>
<p class="lead">Salon Botanica is a real hair colour salon and academy on North Street in Swords, Ireland. I liked what they do and built this for them on my own time. It is a concept: the salon did not commission it.</p>
<p class="row"><a class="btn btn-signal" href="${DEMO}">Open the site</a><a class="btn" href="${DEMO}book.html">Try the booking</a><a class="btn" href="${DEMO}tryon.html">Try a hair colour</a></p>
<p class="note">Bookings there are a demo and nothing is sent. To book the real salon, ring 01 559 0783.</p>
${fig('home', 'Home page: We teach colour. So we know when to say no.', 'The home page. Scrolling walks you in through the salon’s own front door.')}
<h2>What a client can do</h2>
<ul class="ticks"><li>Say what they want done, pick a stylist and take a free time</li><li>See a new colour on a photo of their own hair before they book</li><li>Buy a gift voucher, a product or a course</li><li>Keep their bookings in one account</li></ul>
<div class="pair">${fig('book', 'Booking page, choosing a service', 'Booking starts with what you want the hair to do.')}${fig('shop', 'Shop page with hair products', 'The shop. These bottles are placeholders until the salon picks its range.')}</div>
<h2>What the owner sees</h2>
<p>Behind the site there is a dashboard made for someone who is on her feet all day. It is private, so here are pictures of it. Every name, booking and amount in them is sample data.</p>
${fig('desk', 'Owner dashboard overview', 'The day at a glance: who is in, who is busiest, the next free time, and what the website brought in.')}
<div class="pair">${fig('diary', 'Diary with one column for each stylist', 'The diary, one column for each stylist. Drag a booking to move it.')}${fig('editor', 'Website editor with live preview', 'She changes words and photos herself and sees the page as she types.')}${fig('full', 'Page warning that a Saturday is full', 'It tells her a Saturday is full while there is still time to add hours.')}${fig('results', 'Results page with visitors and bookings', 'What brings people in, and who comes back.')}</div>
<h2>The films</h2>
<div class="films">${vid('botanica-film', 'film', 'The site and the dashboard, in 43 seconds.')}${vid('new-leaf', 'new-leaf', 'A New Leaf: a short vertical film for the new year.', 'tall')}</div>
<h2>My part</h2><p>All of it: the idea, the words, the design, the build, the films and the sound. Some hair and product pictures were made with AI. The salon front and the team are the salon’s own photos.</p>
${cta('Want this for your business?')}`,
{ '@type': 'CreativeWork', creator: person, image: S + 'media/web/og-web.jpg' });

page('work/osom/', 'OSOM', 'OSOM: psychology research platform · Mohamed Othman', 'OSOM is a live Arabic and English platform for psychology research and measurement, designed and built by Mohamed Othman. Free, and it runs in the browser.', 'og-osom.jpg',
`<p class="kicker">Live platform</p><h1>OSOM takes a psychology study from question to result.</h1>
<p class="lead">This one is my own project. It is live, it is free, and it runs in the browser in Arabic and English.</p>
<p class="row"><a class="btn btn-signal" href="https://osom.site/en/">Open OSOM</a><a class="btn" href="https://osom.site/" lang="ar">النسخة العربية</a></p>
${fig('osom', 'OSOM English page: Psychology research, from question to result', 'The English page.')}
<h2>What people do there</h2><ul class="ticks"><li>Researchers plan a study and choose the right statistical test</li><li>Specialists organise their thinking about a case</li><li>Parents play short thinking games with their child</li><li>Students use the theory library, the glossary and the question bank</li></ul>
<div class="pair">${fig('osom-app', 'OSOM Arabic opening screen', 'The Arabic opening screen.')}${fig('osom-lab', 'Calculation labs in OSOM', 'The labs: reliability, validity, item analysis and more, with the steps shown.')}</div>
<h2>My part</h2><p>The idea, the design and the build. The hard part was making something that heavy feel calm, in two languages that read in opposite directions.</p>
${cta('Have an idea that needs to become a working site?')}`,
{ '@type': 'WebApplication', applicationCategory: 'EducationalApplication', operatingSystem: 'Web', creator: person, sameAs: 'https://osom.site/' });

let sm = fs.readFileSync('sitemap.xml', 'utf8').replace(/\s*<url><loc>https:\/\/mohamedothman\.site\/work\/(websites|salon-botanica|osom)\/<\/loc><lastmod>[^<]*<\/lastmod><\/url>/g, '');
sm = sm.replace('</urlset>', ['websites', 'salon-botanica', 'osom'].map(u => `  <url><loc>${S}work/${u}/</loc><lastmod>${TODAY}</lastmod></url>`).join('\n') + '\n</urlset>');
fs.writeFileSync('sitemap.xml', sm); console.log('built 3 pages');
