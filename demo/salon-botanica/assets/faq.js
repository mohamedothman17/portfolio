/* faq.html: keep the deposit answer in step with payment settings, and the FAQPage schema in step with what is on screen. */
function faqSync(){
  const d = window.BotanicaPay && window.BotanicaPay.settings().deposit, el = document.getElementById('faqDeposit');
  if (el && d) el.textContent = !d.on ? 'No, not at the moment.' : 'Yes, for some colour. When you book online we ask for a deposit of ' + (d.kind === 'pct' ? d.value + '%' : '€' + d.value) + ' on colour and balayage' + (d.minPrice ? ' from €' + d.minPrice : '') + '.';
  const ld = document.getElementById('faqLd'); if (!ld) return;
  ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [...document.querySelectorAll('main details:not([hidden])')].map(q => ({ '@type': 'Question', name: q.querySelector('summary').textContent.trim(), acceptedAnswer: { '@type': 'Answer', text: q.querySelector('p').textContent.trim() } })) });
}
addEventListener('botanica:prices', faqSync);
addEventListener('load', faqSync);
