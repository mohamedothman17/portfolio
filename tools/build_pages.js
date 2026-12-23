/* Builds static SEO pages: /services/<slug>/, /work/<slug>/, /guides/<slug>/ and sitemap.xml.
   Inputs: content.js, _drafts/services.json, _drafts/articles/*.md
   Run from portfolio-site: node tools/build_pages.js */
const fs = require('fs'), path = require('path');
global.window = {}; require(path.resolve('content.js')); const X = window.CONTENT;
const S = 'https://mohamedothman.site/', TODAY = new Date().toISOString().slice(0, 10);
const W = k => X.work.find(w => w.k === k);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CSP = `default-src 'self'; script-src 'self' https://cloud.umami.is; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self' https://gateway.umami.is https://cloud.umami.is; object-src 'none'; base-uri 'self'; form-action 'none'`;
const WA = 'https://wa.me/201027886089?text=' + encodeURIComponent('Hi Mohamed, I found you on mohamedothman.site.');

function md(src) { // small markdown: ## h2, ### h3, lists, **b**, [a](u), paragraphs
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, '<a href="$2">$1</a>');
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of src.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) { close(); continue; }
    let m;
    if ((m = l.match(/^###\s+(.*)/))) { close(); out.push(`<h3>${inl(m[1])}</h3>`); }
    else if ((m = l.match(/^##\s+(.*)/))) { close(); out.push(`<h2>${inl(m[1])}</h2>`); }
    else if (/^#\s+/.test(l)) { close(); }
    else if ((m = l.match(/^[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inl(m[1])}</li>`); }
    else if ((m = l.match(/^\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inl(m[1])}</li>`); }
    else { close(); out.push(`<p>${inl(l)}</p>`); }
  }
  close(); return out.join('\n');
}
function front(src) {
  const m = src.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/); const meta = {};
  if (!m) return { meta, body: src };
  for (const line of m[1].split(/\r?\n/)) { const k = line.match(/^(\w+):\s*(.*)$/); if (k) meta[k[1]] = k[2].replace(/^["']|["']$/g, ''); }
  return { meta, body: src.slice(m[0].length) };
}
function page({ url, title, desc, body, schema, depth = 2 }) {
  const up = '../'.repeat(depth);
  return `<!doctype html>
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
<meta property="og:image" content="${S}media/og-v3.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="64x64" href="${up}media/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${up}pages.css">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="${up}"><img src="${up}media/logo-mo.svg" alt="" width="30" height="30">Mohamed Othman</a>
<nav><a class="hide-s" href="${up}services/youtube-shorts-editor/">Services</a><a class="hide-s" href="${up}work/fahmawy/">Work</a><a class="hide-s" href="${up}guides/">Guides</a><a class="btn btn-signal btn-sm" href="${up}#brief">Start a project</a></nav></div></header>
<main class="wrap">
${body}
</main>
<footer><div class="wrap"><span>Mohamed Othman · Freelance video editor · Cairo time (UTC+2): full EU workday, US mornings</span><span><a href="mailto:hello@mohamedothman.site">hello@mohamedothman.site</a> · <a href="https://www.instagram.com/othman00o/">Instagram</a> · <a href="${up}ar/">العربية</a></span></div></footer>
</body></html>
`;
}
const person = { '@type': 'Person', '@id': S + '#person', name: 'Mohamed Othman', url: S };
const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: S + it[1] })) });
const crumbHtml = (items, up) => `<p class="crumbs">${items.map((it, i) => i === items.length - 1 ? esc(it[0]) : `<a href="${up + it[1]}">${esc(it[0])}</a>`).join(' / ')}</p>`;
const clip = (k, up) => { const w = W(k); if (!w) return ''; return `<a class="card" href="${up}#archive"><video src="${up}media/${k}.mp4" poster="${up}media/${k}.jpg" muted playsinline loop preload="none" controls></video><div><b>${esc(w.en[0])}</b>${w.live ? esc(w.live.en) : ''}</div></a>`; };
const ctaHtml = (line, up) => `<section class="cta"><h2>${esc(line || 'Have footage that needs to hold attention?')}</h2><p>Send a short brief. You get one fixed price and a date in writing.</p><div class="row"><a class="btn btn-signal" href="${up}#brief">Start a project</a><a class="btn" href="${WA}">WhatsApp</a><a class="btn" href="mailto:hello@mohamedothman.site">hello@mohamedothman.site</a></div></section>`;

const written = [];
function write(rel, html) { const f = path.join(rel, 'index.html'); fs.mkdirSync(rel, { recursive: true }); fs.writeFileSync(f, html); written.push(rel.replace(/\\/g, '/') + '/'); }

/* ---------- services ---------- */
const svcFile = '_drafts/services.json'; const services = fs.existsSync(svcFile) ? JSON.parse(fs.readFileSync(svcFile, 'utf8')) : [];
const SVC_NAMES = services.map(s => [s.slug, s.h1]);
for (const s of services) {
  const url = `services/${s.slug}/`, up = '../../';
  const items = [['Home', ''], ['Services', `services/${services[0].slug}/`], [s.h1, url]];
  const P = (s.proof && s.proof.numbers || []).map(n => [n, String(n).match(/^([\d.,]+\s*[MK]?\+?)\s+(.*)$/)]);
  const nums = P.filter(x => x[1]).map(x => `<div class="num"><b>${esc(x[1][1])}</b><span>${esc(x[1][2])}</span></div>`).join('');
  const facts = P.filter(x => !x[1]).map(x => `<li>${esc(x[0])}</li>`).join('');
  const body = `${crumbHtml(items, up)}<p class="kicker">Service</p><h1>${esc(s.h1)}</h1><p class="lead">${esc(s.intro)}</p>
<p><a class="btn btn-signal" href="${up}#brief">Start a project</a></p>
<h2>What you get</h2><ul class="ticks">${(s.get || []).map(g => `<li>${esc(g)}</li>`).join('')}</ul>
<h2>Proof</h2>${nums ? `<div class="nums">${nums}</div>` : ''}${facts ? `<ul class="ticks">${facts}</ul>` : ''}<div class="grid">${(s.proof && s.proof.workKeys || []).map(k => clip(k, up)).join('')}</div>
<h2>How it works</h2><ol class="steps">${(s.steps || []).map(x => `<li>${esc(x)}</li>`).join('')}</ol>
<h2>Questions</h2>${(s.faq || []).map(q => `<details><summary>${esc(q[0])}</summary><p>${esc(q[1])}</p></details>`).join('')}
${ctaHtml(s.cta, up)}
<h2>Other services</h2><div class="more">${SVC_NAMES.filter(n => n[0] !== s.slug).map(n => `<a href="${up}services/${n[0]}/"><b>${esc(n[1])}</b>See the service</a>`).join('')}</div>`;
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Service', name: s.h1, description: s.description, url: S + url, provider: person, areaServed: ['United States', 'Europe', 'United Kingdom', 'Gulf', 'Worldwide'], serviceType: s.h1 },
    { '@type': 'FAQPage', mainEntity: (s.faq || []).map(q => ({ '@type': 'Question', name: q[0], acceptedAnswer: { '@type': 'Answer', text: q[1] } })) },
    crumbs(items)] };
  write(url.slice(0, -1), page({ url, title: s.title, desc: s.description, body, schema }));
}

/* ---------- case studies ---------- */
const CASE_CLIPS = { fahmawy: ['schoolsubjects'], ibrahim: ['greatest', 'whatif'] };
for (const c of X.cases.en) {
  const url = `work/${c.id}/`, up = '../../', name = c.tag.split(' · ')[0];
  const items = [['Home', ''], ['Work', 'work/fahmawy/'], [name, url]];
  const title = `${name}: ${c.big} ${c.bigL} · case study`.slice(0, 70);
  const desc = `${c.tag}. ${c.big} ${c.bigL}. ${c.did}`.slice(0, 158);
  const body = `${crumbHtml(items, up)}<p class="kicker">Case study</p><h1>${esc(c.tag)}</h1>
<div class="nums"><div class="num"><b>${esc(c.big)}</b><span>${esc(c.bigL)}</span></div>${c.stats.map(st => `<div class="num"><b>${esc(st[0])}</b><span>${esc(st[1])}</span></div>`).join('')}</div>
<h2>What I did</h2><p class="lead">${esc(c.did)}</p>
<p>Figures are public YouTube counts on the creator's channel. <a href="${esc(c.u)}">See the channel</a>.</p>
<h2>Examples</h2><div class="grid">${(CASE_CLIPS[c.id] || []).map(k => clip(k, up)).join('')}</div>
${ctaHtml('Want Shorts built the same way for your channel?', up)}
<h2>More work</h2><div class="more">${X.cases.en.filter(o => o.id !== c.id).map(o => `<a href="${up}work/${o.id}/"><b>${esc(o.tag)}</b>${esc(o.big)} ${esc(o.bigL)}</a>`).join('')}<a href="${up}work/brand-ads/"><b>Brand ads and AI ads</b>Cars, food, fintech and apps</a></div>`;
  const schema = { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: title, description: desc, author: person, publisher: person, url: S + url, image: S + 'media/og-v3.jpg', dateModified: TODAY }, crumbs(items)] };
  write(url.slice(0, -1), page({ url, title, desc, body, schema }));
}
{ // brand ads collection
  const url = 'work/brand-ads/', up = '../../';
  const keys = X.work.filter(w => ['brand', 'cars', 'ai'].includes(w.c)).map(w => w.k);
  const items = [['Home', ''], ['Work', 'work/fahmawy/'], ['Brand ads and AI ads', url]];
  const title = 'Brand ads and AI video ads · Mohamed Othman, video editor';
  const desc = 'Car, food, fintech and app ads, creator integrations and AI video concepts, cut for the first two seconds and for people who watch on mute.';
  const body = `${crumbHtml(items, up)}<p class="kicker">Work</p><h1>Brand ads and AI ads</h1><p class="lead">${esc(desc)}</p>
<div class="grid">${keys.map(k => clip(k, up)).join('')}</div>
${ctaHtml('Need an ad that holds attention past the first second?', up)}`;
  const schema = { '@context': 'https://schema.org', '@graph': [{ '@type': 'CollectionPage', name: title, description: desc, url: S + url, author: person }, crumbs(items)] };
  write(url.slice(0, -1), page({ url, title, desc, body, schema }));
}

/* ---------- guides ---------- */
const artDir = '_drafts/articles'; const arts = fs.existsSync(artDir) ? fs.readdirSync(artDir).filter(f => f.endsWith('.md')) : [];
const guideList = [];
for (const f of arts) {
  const slug = f.replace(/\.md$/, ''); const { meta, body } = front(fs.readFileSync(path.join(artDir, f), 'utf8'));
  const url = `guides/${slug}/`, up = '../../', h1 = meta.h1 || meta.title;
  guideList.push([slug, h1, meta.description]);
  const items = [['Home', ''], ['Guides', 'guides/'], [h1, url]];
  const html = `${crumbHtml(items, up)}<p class="kicker">Guide</p><h1>${esc(h1)}</h1><p class="crumbs">By Mohamed Othman · ${TODAY}</p><div class="article">${md(body)}</div>${ctaHtml('', up)}`;
  const schema = { '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: meta.title, description: meta.description, author: person, publisher: person, url: S + url, image: S + 'media/og-v3.jpg', datePublished: TODAY, dateModified: TODAY }, crumbs(items)] };
  write(url.slice(0, -1), page({ url, title: meta.title, desc: meta.description, body: html, schema }));
}
if (guideList.length) {
  const url = 'guides/', up = '../';
  const body = `${crumbHtml([['Home', ''], ['Guides', url]], up)}<p class="kicker">Guides</p><h1>Guides on short-form video</h1><p class="lead">Practical notes on hooks, retention and turning footage you already have into Shorts and Reels.</p><div class="more">${guideList.map(g => `<a href="${up}guides/${g[0]}/"><b>${esc(g[1])}</b>${esc(g[2] || '')}</a>`).join('')}</div>`;
  write('guides', page({ url, title: 'Guides on short-form video · Mohamed Othman', desc: 'Practical guides on Shorts and Reels: hooks, retention, pricing and turning existing footage into vertical video.', body, schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Guides', url: S + url, author: person }, depth: 1 }));
}

/* ---------- sitemap ---------- */
let sm = fs.readFileSync('sitemap.xml', 'utf8').replace(/\s*<url><loc>https:\/\/mohamedothman\.site\/(services|work(?!\/(?:websites|salon-botanica|osom)\/)|guides)\/[^<]*<\/loc><lastmod>[^<]*<\/lastmod><\/url>/g, '');
sm = sm.replace('</urlset>', written.map(u => `  <url><loc>${S + u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n') + '\n</urlset>');
fs.writeFileSync('sitemap.xml', sm);
fs.writeFileSync('_drafts/built.json', JSON.stringify(written, null, 1));
console.log('built', written.length, 'pages:\n' + written.join('\n'));
