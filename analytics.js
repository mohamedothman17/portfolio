/* Visit counter that respects privacy: Umami (no cookies, no banner needed).
   It stays off until you paste your Umami website id into config.js (umami: "...").
   Counts: brief buttons, brief steps and sends, WhatsApp and email, the gift card,
   behind the edit unlocks, work filters and the case study links. */
(() => {
const C = window.CONFIG || {}, id = (C.umami || '').trim();
const queue = [];
window.moTrack = (name, data) => {
  if (!id) return;
  try { if (window.umami && window.umami.track) window.umami.track(name, data); else queue.push([name, data]); } catch (e) {}
};
if (!id) return;
const s = document.createElement('script');
s.defer = true; s.src = C.umamiSrc || 'https://cloud.umami.is/script.js'; s.dataset.websiteId = id;
s.onload = () => {
  const t = setInterval(() => { if (window.umami && window.umami.track) { clearInterval(t); queue.splice(0).forEach(([n, d]) => window.umami.track(n, d)); } }, 300);
  setTimeout(() => clearInterval(t), 15000);
};
document.head.appendChild(s);

document.addEventListener('click', e => {
  const a = e.target.closest('a,button'); if (!a) return;
  const sec = a.closest('section'), from = sec ? (sec.id || sec.className.split(' ')[0]) : 'nav';
  if (a.matches('a[href="#brief"]')) moTrack('cta_brief', { from });
  else if (a.matches('a[href*="wa.me"]')) moTrack(a.closest('#form') ? 'brief_sent_whatsapp' : 'contact_whatsapp', { from });
  else if (a.matches('a[href^="mailto:"], a[href*="mail.google.com"]')) moTrack('contact_email', { from });
  else if (a.matches('#mailInstead')) moTrack('brief_sent_email');
  else if (a.matches('#next')) moTrack('brief_next', { step: ($('#stepCount') || {}).textContent || '' });
  else if (a.matches('.js-arch')) moTrack('work_more', { from, g: a.dataset.g });
  else if (a.matches('#archBrief')) moTrack('archive_brief');
  else if (a.matches('#filters button')) moTrack('work_filter', { f: a.dataset.f });
  else if (a.matches('.case-link')) moTrack('case_channel', { c: a.dataset.c });
  else if (a.matches('#nowOpen')) moTrack('work_watch');
  else if (a.matches('#lang')) moTrack('language');
}, true);
function $(s) { return document.querySelector(s); }
})();
