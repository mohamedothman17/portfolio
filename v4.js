/* mohamedothman.site v4.1: all copy and work items come from content.js */
(() => {

const ROOT = document.documentElement.dataset.root || '';
const X = window.CONTENT, M = ROOT + 'media/', WA = '201027886089';
let L = document.documentElement.lang === 'ar' ? 'ar' : 'en', persona = null, liked = null, pkg = null, style = null;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const W = k => X.work.find(x => x.k === k);
const AR_WORK = {
 iforex:['iFOREX · إعلان تطبيق تداول','64 ثانية: المقدّم يتحدث والتطبيق يتحرك على هاتف ثلاثي الأبعاد، والمخططات والإشارات والرصيد تظهر مع كلامه.'],
 leader:['مدرب قيادة · فيديو حديث مباشر','3 دقائق و19 ثانية من لقطة مكتب واحدة: نصوص ثلاثية الأبعاد وكولاج ومشاهد بالذكاء الاصطناعي، بنسختين عربية وإنجليزية.'],
 deepal:['ديبال G318 · إعلان سيارة','تصوير داخل السيارة والمعرض: المدى والمقصورة والقيادة، مع نصوص متحركة متناغمة مع الإيقاع.'],
 tesla:['Tesla · فكرة إعلان بالذكاء الاصطناعي','السيارة ترتفع وسط الدخان، ثم يبدأ المقدّم.'],
 lays:['Lay’s كأس العالم · فكرة إعلان بالذكاء الاصطناعي','المقدّم داخل ملاعب وجماهير مولّدة بالذكاء الاصطناعي، بإيقاع يقارب 69 قطعاً في الدقيقة.'],
 deliveroo:['Deliveroo · توقع مباراة كأس العالم','صيغة توقع المباراة مع لاعبين بأسلوب الأنمي، والتطبيق جزء من القصة ليصبح الطلب جزءاً من اللعبة.'],
 v10car:['لاندكروزر · تعديل بالذكاء الاصطناعي','لاندكروزر عادية تتحول إلى نسخة للطرق الوعرة بالذكاء الاصطناعي، لقطة بعد لقطة.'],
 arsenal:['أرسنال · قصة المدفع','تاريخ النادي على After Effects: تحريك الشعار وبطاقات أرشيفية وخط زمني.'],
 aljazira:['نادي الجزيرة · إطلاق التطبيق','ديكور سينمائي، والتطبيق متحرك على الهاتف، وهوية النادي حاضرة في كل لقطة.'],
 okx2:['OKX · إعلان داخل المحتوى','32 ثانية: عدّاد وتتبع على الهاتف وعملات تتساقط على الإيقاع.'],
 kroos:['توني كروس · قصة كرة قدم','طوابع وصور مقصوصة وموشن جرافيك حول المقدّم.'],
 barcavlog:['برشلونة · فلوج سفر','ساغرادا فاميليا ومتحف النادي والمتجر، بإيقاع يقارب 124 قطعاً في الدقيقة وانتقالات متطابقة بين الأماكن.'],
 legendstore:['متجر ليجندز · فلوج','جولة في متجر تذكارات كرة القدم: كأس العالم الخاصة بروماريو والقمصان، على الإيقاع.'],
 ronaldo:['رونالدو · مونتاج حماسي','21 ثانية مبنية على الإيقاع.'],
 merengue:['ريال مدريد · أصل كلمة «ميرينغي»','أسلوب وثائقي بصور أرشيفية ونصوص عربية متحركة.'],
 greatest:['من الأشمل والأفضل تاريخياً؟ · قصة كرة قدم','مقارنة بين ثلاثة مدربين على لوحة نقاط متحركة تمتلئ قسماً بعد قسم.'],
 whatif:['ماذا لو يا عزيزي… · قصة كرة قدم','سيناريوهات خيالية بصور لاعبين مقصوصة ونصوص عربية متحركة، مثل ميسي في الدوري الإنجليزي.'],
 rivaldokaka:['ريفالدو وكاكا · أين لعبا معاً؟','سؤال كروي يُجاب عنه في 26 ثانية، ببطاقات اللاعبين وشعارات الأندية على الإيقاع.'],
 noon:['noon · إعلان مع صانع محتوى','المنتج داخل كلام المقدّم دون أن ينقطع الفيديو.']
};
Object.entries(AR_WORK).forEach(([k,v]) => { const w = W(k); if (w) w.ar = v; });
const AR_BC = {
 noon:['لقطات هاتف لصانع المحتوى وهو يتحدث، عدة لقطات طويلة.','تحوّلت إلى إعلان حديث مباشر، والمنتج والنصوص والصوت داخل الكلام.'],
 eyewa:['لقطات 4K أفقية من داخل المتجر.','تحوّلت إلى إعلان عمودي بهوك ونصوص على الشاشة وإيقاع.'],
 deepal:['لقطات السيارة والمقدّم كما وصلتني.','تحوّلت إلى إعلان بنصوص متحركة ومؤثرات صوتية ومباراة كرة قدم على شاشة السيارة.'],
 deliveroo:['لقطة طويلة لصانع المحتوى وهو يتحدث.','تحوّلت إلى إعلان مع لاعبين مرسومين والتطبيق على الشاشة، والكيس بألوان Deliveroo.']
};
(X.bcases||[]).forEach(b => { const v = AR_BC[b.k]; if (v) { b.raw.ar = v[0]; b.did.ar = v[1]; } });
const AR_CASES = {
 fahmawy:{tag:'فهماوي · شورتس تحديات كرة القدم', bigL:'مشاهدة على يوتيوب', stats:[['نحو 80','شورت تحديات منتجتها'],['2,335,635','مشاهدة لأعلى شورت'],['4','شورتس تجاوزت المليون']], did:'تشكيلات ومزادات لاعبين وترتيب الأفضل والأسوأ وتحديات بجوائز، مع ترك النتيجة للثواني الأخيرة.'},
 ibrahim:{tag:'إبراهيم · شورتس قصص كرة القدم', bigL:'مشاهدة على يوتيوب منذ أبريل 2026', stats:[['183','شورت منذ أبريل 2026'],['429,771','مشاهدة لأعلى شورت'],['396,043','مشاهدة للشورت الثاني']], did:'قصص كرة قدم بالعربية بصور لاعبين مقصوصة ونصوص متحركة ولوحات نقاط متحركة على After Effects.'}
};
X.cases.ar.forEach(c => Object.assign(c, AR_CASES[c.id] || {}));
if (X.proof && X.proof.ar) {
  X.proof.ar[1].q = 'سألته من 1 إلى 10 عن مدى ترشيحه لي، فردّ: «والله ١٠» (رسالة محوّلة)';
  X.proof.ar[2].q = '«والله انا الي يسعدني صراحة بكل امانه، ان شاء الله مكملين مع بعض». وفي رسالة لاحقة بعد ملاحظاته، ختمها بـ «10/10».';
  X.proof.ar[2].who = 'إبراهيم، صانع محتوى كرة قدم';
}
Object.assign(X.t.ar, {f_football:'كرة القدم', f_brand:'إعلانات', f_ai:'الذكاء الاصطناعي', f_long:'فيديوهات طويلة'});
const N = s => `<bdi class="n" dir="ltr">${s}</bdi>`;

/* ---------- copy: English is in the markup; Arabic is white professional Arabic ---------- */
const T = { en:{}, ar:{
  navCta:'ابدأ مشروعك', webH:'وأصمم الموقع أيضاً.', webP:'حجز ومتجر ودورات ولوحة تحكم تديرها بنفسك. افتح المواقع وجرّبها.', web1s:'موقع تصوّري وأفلام', web1h:'صالون بوتانيكا، أيرلندا', web1p:'صالون لصبغ الشعر: حجز أونلاين، وتجربة اللون قبل الحجز، وأكاديمية، ومتجر، ولوحة تحكم لصاحبة الصالون. لم يُنفَّذ بتكليف من الصالون.', web2s:'منصتي الخاصة، تعمل الآن', web2h:'أوسوم', web2p:'البحث النفسي من السؤال إلى النتيجة، بالعربية والإنجليزية.', webMore:'كيف أبني المواقع',
  kicker:'مونتير ومصمم مواقع للعلامات التجارية والوكالات وصنّاع المحتوى. مقيم في مصر بتوقيت القاهرة، وأعمل مع الخليج وأوروبا وأمريكا.',
  h1:'دفعت تكلفة التصوير والإعلان، فلا تخسر المشاهد في أول ثانيتين.',
  lede:'أُمنتج إعلانات العلامات التجارية وقصص كرة القدم وإعلانات الذكاء الاصطناعي، ليواصل الناس المشاهدة بعد الثواني الأولى. اختر من أنت، وتعرض الصفحة الأعمال الأقرب إليك أولاً.',
  whoL:'أنا هنا من أجل', pBrand:'علامة تجارية', pAgency:'وكالة', pCreator:'صانع محتوى', ctaBrief:'ابدأ مشروعك', ctaLab:'أوقف المونتاج',
  m1:'مشاهدات يوتيوب لشورتس منتجتها لقناتين', m2:'أعلى شورت منفرد', m3:'أول نسخة بعد وصول لقطاتك، للفيديوهات القصيرة',
  mNote:'يوتيوب فقط، دون احتساب المنصات الأخرى. قراءة المشاهدات بتاريخ 20 و21 نوفمبر 2026.',
  stripL:'علامات تجارية في إعلانات رعاية منتجتها', stripAi:'أفكار إعلانات بالذكاء الاصطناعي، غير مصنوعة لصالح العلامتين: <bdi dir="ltr">Lay’s • Tesla</bdi>',
  muteH:'أوقف المونتاج وشاهد الفرق.', muteP:'أربعة إعلانات حقيقية. أوقف أي مسار لترى اللقطات الخام التي وصلتني في اللحظة نفسها، بلا فلاتر أو خدع.',
  tV2:'الهوك والنص والجرافيك', tV1:'القص والإيقاع', layersL:'طبقات المونتاج العاملة', gotL:'ما وصلني', didL:'ما فعلته',
  fact:'وجدت <bdi dir="ltr">Facebook</bdi> مع <bdi dir="ltr">Nielsen</bdi> أن ما يصل إلى <bdi dir="ltr">47%</bdi> من قيمة الحملة المرئية يتحقق في أول ثلاث ثوانٍ.', factSrc:'المصدر: Meta',
  selH:'مختاراتي.', selP:'تسعة أعمال أبدأ بها: إعلانات حقيقية، ومشاهد بالذكاء الاصطناعي، ومؤثرات بصرية للسيارات، وموشن جرافيك. مرّر أو اضغط للتشغيل.',
  proofH:'قناتان لصنّاع محتوى، بأرقام يوتيوب.', proofP:'الأرقام بجانب كلام صنّاع المحتوى أنفسهم. قراءة المشاهدات بين 20 و27 نوفمبر 2026، يوتيوب فقط.',
  lightH:'بساطة مقصودة: هندسة الانتباه.', lightP:'أكثر شورتين مشاهدةً في هذه الصفحة من أبسطها مونتاجاً. البساطة قرار: هنا سبب بساطة كل عمل، والآلية النفسية التي تُبقي المشاهد.',
  quizQ:'اختبار سريع: أي أسلوب أبقى مشاهدين أكثر بعد الثانية الثالثة؟', quizA:'انتقالات كثيفة ولقطات سريعة ومؤثرات ثلاثية الأبعاد في كل مكان', quizB:'مقدّم واحد ولوحة نقاط فارغة بثلاث خانات من أول إطار',
  calcH:'أول ثلاث ثوانٍ، بأرقامك أنت.', calcP:'أدخل أرقام إعلان واحد من مدير الإعلانات. الحساب يجري في متصفحك، ولا يُحفظ شيء أو يُرسل.',
  cSpend:'الإنفاق (دولار)', cImp:'مرات الظهور', cPlays:'مشاهدات 3 ثوانٍ', cEx:'أرقام توضيحية، استبدلها بأرقامك.',
  o1:'من مرات الظهور انتهت قبل الثانية الثالثة', o2:'من الإنفاق ذهب إلى تلك المرات', cCta:'أصلح أول ثلاث ثوانٍ',
  offerH:'أربع طرق للعمل معاً.', offerP:'لكل مشروع سعر واحد ثابت ومكتوب قبل البدء، يحدده الطول والأسلوب والموعد.',
  term1:'سعر ثابت ومكتوب قبل البدء', term2:'نصف المبلغ عند البدء ونصفه عند التسليم، للمشروع الواحد', term3:'أول نسخة خلال 24 ساعة من وصول اللقطات، للفيديوهات القصيرة',
  fitYH:'مناسب لك إذا', fitY:'كنت تقيّم الفيديو بمدة المشاهدة والنتيجة، ولديك لقطات أو ملخص واضح، وتريد متخصصاً واحداً من الهوك حتى النسخة النهائية.',
  fitNH:'غير مناسب إذا', fitN:'كنت تحتاج كميات كبيرة بقالب واحد وبأقل سعر، وسأوضح ذلك في ردي الأول.',
  briefH:'ملخص مشروعك في 3 خطوات.', briefP:'ما تختاره هنا فقط يدخل في الرسالة، وتقرؤها قبل إرسال أي شيء.',
  q1:'ما المشروع الذي نبدأ به؟', q2:'كم فيديو؟', q3:'متى تحتاج أول فيديو؟',
  altL:'أضف بداية ثانية للاختبار', altN:'بدايتان على الفيديو نفسه تكشفان أيهما يُبقي المشاهد أكثر، وتُسعّر في عرضك المكتوب.',
  phName:'اسمك', phBrand:'العلامة التجارية أو القناة', phLink:'رابط اللقطات أو القناة (اختياري)', likedL:'أُضيف من اختياراتك:',
  notReady:'لست مستعداً لمشروع كامل الآن؟ أرسل رابطاً واحداً واذكر الغرض منه، وسأرد بأول ما سأغيّره.', notReadyA:'أرسل رابطاً',
  prevH:'معاينة الرسالة', send:'أرسل عبر واتساب', copy:'انسخ', copied:'تم النسخ', sendMail:'أرسل بالإيميل', orMail:'أو راسلني بالإيميل:',
  prevN:'لا يُرسل شيء حتى تضغط إرسال في واتساب. أرد بنفسي بثلاثة أسئلة على الأكثر، ثم سعر واحد ثابت وموعد مكتوب.',
  faqH:'أسئلة يطرحها العملاء أولاً.', archH:'أرشيف الأعمال الكامل.', archP:'كل الأعمال، من الأثقل مونتاجاً إلى الأبسط. اضغط على أي عمل عليه علامة «بساطة مقصودة» لترى الآلية التي وراءه.',
  foot:'مقيم في مصر بتوقيت القاهرة، ومتاح لمشاريع جديدة مع عملاء من الخليج وأوروبا وأمريكا.', avail:'أستقبل مشاريع جديدة هذا الأسبوع، وأول نسخة خلال 24 ساعة من وصول اللقطات للفيديوهات القصيرة.', calcL:'من أرقامي', calcMsg:'من أرقامي: {p} من مرات الظهور انتهت قبل الثانية الثالثة.'
}};
const EN2 = {
  stFinal:'Final edit, as it ran', stRaw:'Raw footage, as I received it', roFinal:'All tracks on: the ad as it ran.', roRaw:'Track off: this is the footage I was given, at the same moment.',
  offV2:'Without V2: no text and no graphics, so the first frame asks the viewer nothing.', offV1:'Without V1: the raw take as it was shot, with every pause still in.',
  quizRight:'Right. ', quizWrong:'It was B. ', quizBody:'The most viewed Short on this page (429,771 YouTube views, read 20 Nov 2026) is built on B. Heavy edits work too: Lay’s and Arsenal are in my selects. What matters is the mechanism, not the amount of effects.',
  whyL:'Why it is light', patL:'The mechanism that keeps people watching', ltTag:'light on purpose', selects:'Selects',
  archOpen:'Open the full archive ({n} more pieces)', archClose:'Close the archive', items:'pieces', copied:'Copied', sendMail:'Send by email', orMail:'Or email me:', seeCh:'See the channel', calcL:'From my numbers', calcMsg:'From my numbers: {p} of impressions ended before second 3.'
};
Object.assign(EN2, { gwL:'Looking for a specific style? Browse the full archive ({n} more edits):', likedL:'Added from your clicks:', styleL:'Style',
  availSlots:'{n} project slots open this week. First cut within 24 h of your footage, for short videos.', close:'Close' });
const AR2 = {
  gwL:'تبحث عن أسلوب محدد؟ تصفّح باقي الأرشيف ({n} عملاً إضافياً):', styleL:'الأسلوب', close:'إغلاق',
  availBrief:'أردّ بنفسي خلال ساعات بسعر واحد ثابت وموعد تسليم مكتوب.', drBarL:'تريد مشروعاً بهذا الأسلوب؟', drBarB:'ابدأ ملخص المشروع بهذا الأسلوب ←',
  footArch:'تصفّح الأرشيف كاملاً',
  stFinal:'النسخة النهائية كما نُشرت', stRaw:'اللقطات الخام كما وصلتني', roFinal:'كل المسارات تعمل: الإعلان كما نُشر.', roRaw:'المسار متوقف: هذه اللقطات التي وصلتني، في اللحظة نفسها.',
  offV2:'بدون V2: لا نص ولا جرافيك، فالإطار الأول لا يطرح أي سؤال على المشاهد.', offV1:'بدون V1: اللقطة الخام كما صُوّرت، بكل توقفاتها.',
  quizRight:'صحيح. ', quizWrong:'الإجابة هي B. ', quizBody:'أكثر شورت مشاهدةً في هذه الصفحة (<bdi dir="ltr">429,771</bdi> مشاهدة على يوتيوب، قراءة 20 نوفمبر 2026) مبني على B. والمونتاج الثقيل ينجح أيضاً، و<bdi dir="ltr">Lay’s</bdi> وأرسنال ضمن مختاراتي. المهم هو الآلية، لا كمية المؤثرات.',
  whyL:'لماذا هو بسيط', patL:'الآلية النفسية وراء الاحتفاظ', ltTag:'بساطة مقصودة', selects:'المختارات',
  archOpen:'افتح الأرشيف الكامل: <bdi dir="ltr">{n}</bdi> عملاً إضافياً', archClose:'أغلق الأرشيف', items:'عملاً', copied:'تم النسخ', seeCh:'شاهد القناة'
};
$$('[data-t]').forEach(e => { const k = e.dataset.t; if (L === 'en') T.en[k] = e.textContent.trim(); else if (T.ar[k] == null) T.ar[k] = e.textContent.trim(); });
$$('[data-ph]').forEach(e => { const k = e.dataset.ph; if (L === 'en') T.en[k] = e.placeholder; else if (T.ar[k] == null) T.ar[k] = e.placeholder; });
Object.assign(T.en, EN2); Object.assign(T.ar, AR2);
const t = k => (T[L][k] ?? T.en[k] ?? k);

/* ---------- curated by editing craft; persona re-wires monitor, selects and brief ---------- */
const PLAY = { none:['iforex','leader','deepal','tesla','lays','deliveroo','v10car','arsenal'], brand:['iforex','leader','deepal','deliveroo','lays','aljazira','tesla','okx2'], agency:['iforex','leader','deepal','lays','arsenal','tesla','v10car','aljazira'], creator:['iforex','leader','arsenal','kroos','barcavlog','legendstore','ronaldo','merengue'] };
const SEL = { none:['iforex','leader','deepal','deliveroo','lays','tesla','arsenal','v10car','aljazira'], brand:['iforex','leader','deepal','deliveroo','lays','tesla','okx2','aljazira','v10car'], agency:['iforex','leader','deepal','lays','arsenal','tesla','v10car','deliveroo','aljazira'], creator:['iforex','leader','arsenal','kroos','barcavlog','legendstore','ronaldo','merengue','madridtrip'] };
const RANK = ['iforex','leader','lays','arsenal','tesla','v10car','legendstore','deepal','barcavlog','ronaldo','kroos','merengue','madridtrip','aljazira','deliveroo','okx2','atleti','egypt','messispain','madrid','aiinterview','schoolsubjects','xabi','cola3d','colaletter','longform','reel5000','whatif','madridtitles','noonad','nooncard','okxanime','eyewa','noon','botim','lamine','katana','leagues','whoplayer','ronaldinho','rivaldokaka','greatest'];
const AUTH = 100000; /* only authority metrics are shown on cards */
const liveN = w => w && w.live ? +String(w.live.en).replace(/[^\d]/g,'') : 0;

const LIGHT = {
 greatest:{en:["One talking head and a scoreboard. Nothing else moves, so the eye goes straight to the empty slots.","Open loop: three empty bars are on screen from the first frame, so you stay to see them filled. A ranking also invites people to disagree in the comments."],ar:["مقدّم واحد ولوحة نقاط فقط. لا شيء آخر يتحرك، فتتجه العين مباشرة إلى الخانات الفارغة.","حلقة مفتوحة: ثلاث خانات فارغة تظهر من أول إطار، فيبقى المشاهد ليراها تمتلئ. والترتيب نفسه يدعو الجمهور إلى الاختلاف في التعليقات."]},
 whatif:{en:["A talking head with player cut-outs dropped in. No b-roll hunt, no heavy motion.","An impossible premise: “what if” opens a question nobody can answer alone, and every scenario pays it off with a new picture."],ar:["مقدّم مع صور لاعبين مقصوصة، بلا لقطات إضافية ولا حركة ثقيلة.","فرضية مستحيلة: «ماذا لو» تطرح سؤالاً لا يستطيع المشاهد الإجابة عنه وحده، وكل سيناريو يجيب عنه بصورة جديدة."]},
 rivaldokaka:{en:["26 seconds, one question, player cards on the beat.","Guess first, answer later: you guess before the cards land, and a guess makes the answer stick."],ar:["26 ثانية، وسؤال واحد، وبطاقات لاعبين على الإيقاع.","التخمين قبل الإجابة: يخمّن المشاهد قبل ظهور البطاقات، والتخمين يثبّت الإجابة في الذاكرة."]},
 leagues:{en:["One wide shot of the presenter. The work is in the league tiles and the crests.","Topic before the first word: league badges fill the first second, so you know the game and check your own picks against his."],ar:["لقطة واسعة واحدة للمقدّم، والعمل كله في مربعات الدوريات والشعارات.","الموضوع قبل الكلمة الأولى: شعارات الدوريات تملأ الثانية الأولى، فيعرف المشاهد اللعبة ويقارن توقعاته بتوقعات المقدّم."]},
 whoplayer:{en:["Two people, one game, one set.","Play along: a countdown and a childhood photo turn watching into guessing with the guest."],ar:["شخصان ولعبة واحدة وديكور واحد.","المشاركة في اللعب: العدّاد وصورة الطفولة يحوّلان المشاهدة إلى تخمين مع الضيف."]},
 ronaldinho:{en:["A debate on camera, with his best moments on the beat.","A two-sided question: “legend or overrated?” splits the audience, and a split audience comments."],ar:["نقاش أمام الكاميرا، مع أجمل لقطاته على الإيقاع.","سؤال بوجهين: «أسطورة أم مبالغ في تقديره؟» يقسم الجمهور، والجمهور المنقسم يعلّق."]},
 lamine:{en:["Match clips in framed windows beside the presenter.","Proof next to the claim: every opinion has its clip beside it, so you don’t have to trust him, you see it."],ar:["لقطات المباريات في نوافذ بجانب المقدّم.","الدليل بجانب الرأي: لكل رأي لقطته، فلا يحتاج المشاهد إلى التصديق، بل يرى بنفسه."]},
 madridtitles:{en:["42 seconds built around one question.","One question, one answer: no side stories, so nothing gives you a reason to leave."],ar:["42 ثانية مبنية حول سؤال واحد.","سؤال واحد وإجابة واحدة: لا قصص جانبية، فلا سبب يدفع المشاهد إلى المغادرة."]},
 noon:{en:["The product sits inside the creator’s talk. No ad break.","Integration, not interruption: you stay in the video you chose, and the product rides along."],ar:["المنتج داخل كلام صانع المحتوى، بلا فاصل إعلاني.","دمج لا مقاطعة: يبقى المشاهد في الفيديو الذي اختاره، والمنتج يرافقه."]},
 botim:{en:["A sponsored segment inside a World Cup prediction video.","Borrowed attention: the sponsor lives inside a format the audience already follows."],ar:["فقرة رعاية داخل فيديو توقعات كأس العالم.","انتباه مستعار: يظهر الراعي داخل صيغة يتابعها الجمهور أصلاً."]},
 okxanime:{en:["One wheel and anime players, leading into the offer.","Game first, offer second: the spin keeps you watching until the offer lands."],ar:["عجلة واحدة ولاعبون بأسلوب الأنمي، تقود إلى العرض.","اللعبة أولاً ثم العرض: الدوران يُبقي المشاهد حتى يصل العرض."]},
 nooncard:{en:["The cast and the joke carry it. The edit is timing.","Laugh, then product: the card shows up as part of the joke, so it doesn’t feel like an ad."],ar:["الممثلون والنكتة يحملون الفيديو، والمونتاج هنا توقيت.","الضحكة ثم المنتج: تظهر البطاقة جزءاً من النكتة، فلا يبدو الفيديو إعلاناً."]},
 noonad:{en:["A sketch on one lit set. The edit is timing and sound.","Laugh, then product: the order is part of the story, so the viewer never feels the ad start."],ar:["مشهد كوميدي على ديكور واحد، والمونتاج توقيت وصوت.","الضحكة ثم المنتج: الطلب جزء من القصة، فلا يشعر المشاهد متى بدأ الإعلان."]},
 katana:{en:["Screen recordings with zooms and arrows.","No waiting time: every pause is cut, so the tutorial moves as fast as you can follow."],ar:["تسجيل شاشة مع تكبير وأسهم.","بلا وقت انتظار: كل توقف مقصوص، فيتحرك الشرح بسرعة فهم المشاهد."]}
};
const LIGHT_SHOW = ['greatest','whatif','rivaldokaka','noon'];

/* ---------- offers: no public prices ---------- */
const OFFERS = {
 en:[
  {id:'pilot',tag:'Start here',h:'Pilot: one short video',li:['One short video or ad from your footage','First cut within 24 h of your footage','Two rounds of changes','First-project extra, pick one: a second opening, a thumbnail teardown or a size for another platform'],u:'Fixed written quote before work starts',b:'Request a pilot quote'},
  {id:'sprint',tag:'Recommended',h:'Campaign sprint',li:[`${N('4')} to ${N('8')} short cuts, or one hero ad with cutdowns`,'2 or 3 openings on the key video','Every size: '+N('9:16 • 4:5 • 1:1 • 16:9'),'Arabic and English captions','A style sheet for your brand'],u:'Scoped per campaign, fixed written quote',b:'Scope my sprint',feat:true},
  {id:'ai',tag:'Shots you can’t film',h:'AI scenes and AI ads',li:['A full AI ad concept, or AI and VFX shots blended into your real footage',N('Kling • Veo • Seedance • Blender • After Effects'),'Every AI element listed at handover'],u:'Timeline set in your quote',b:'Describe the shot'},
  {id:'monthly',tag:'After a first project',h:'Monthly partner',li:['A fixed delivery day each week','A 20-minute review each month','Your style sheet kept current','Thumbnails for YouTube Test & compare, quoted per video','Billed month by month, stop any month'],u:'Starts after a pilot',b:'Ask about monthly'}
 ],
 ar:[
  {id:'pilot',tag:'ابدأ من هنا',h:'تجربة: فيديو قصير واحد',li:['فيديو قصير أو إعلان واحد من لقطاتك','أول نسخة خلال 24 ساعة من وصول اللقطات','جولتا تعديل','إضافة لأول مشروع، تختار واحدة: بداية ثانية، أو مراجعة للصورة المصغرة، أو مقاس لمنصة أخرى'],u:'عرض سعر ثابت ومكتوب قبل البدء',b:'اطلب عرض سعر للتجربة'},
  {id:'sprint',tag:'الأنسب للحملات',h:'حملة متكاملة',li:[`من ${N('4')} إلى ${N('8')} فيديوهات قصيرة، أو إعلان رئيسي مع نسخ مختصرة`,'بدايتان أو ثلاث للفيديو الأهم','كل المقاسات: '+N('9:16 • 4:5 • 1:1 • 16:9'),'ترجمة عربية وإنجليزية','دليل أسلوب لعلامتك'],u:'يُحدد لكل حملة بعرض سعر مكتوب',b:'حدّد نطاق حملتك',feat:true},
  {id:'ai',tag:'لقطات يستحيل تصويرها',h:'مشاهد وإعلانات بالذكاء الاصطناعي',li:['فكرة إعلان كاملة بالذكاء الاصطناعي، أو لقطات ومؤثرات تُدمج في لقطاتك الحقيقية',N('Kling • Veo • Seedance • Blender • After Effects'),'قائمة بكل عنصر مصنوع بالذكاء الاصطناعي عند التسليم'],u:'الموعد يُحدد في عرض السعر',b:'صف اللقطة التي تريدها'},
  {id:'monthly',tag:'بعد أول مشروع',h:'شريك شهري',li:['يوم تسليم ثابت كل أسبوع','مراجعة شهرية لمدة 20 دقيقة','دليل الأسلوب محدّث باستمرار','صور مصغرة لاختبار يوتيوب، تُسعّر لكل فيديو','الدفع شهراً بشهر، ويمكنك التوقف في أي شهر'],u:'يبدأ بعد مشروع تجريبي',b:'اسأل عن الاشتراك الشهري'}
 ]
};
const PKG_MAP = { pilot:{many:0}, sprint:{many:1}, ai:{what:2}, monthly:{many:2} };

/* ---------- brief options ---------- */
const OPT = {
 what:{en:['Brand ad','Shorts or Reels','AI ad','Long video','Not sure yet','A website'],ar:['إعلان لعلامة تجارية','شورتس أو ريلز','إعلان بالذكاء الاصطناعي','فيديو طويل','لم أحدد بعد','موقع']},
 many:{en:['One to start','4 to 8','Every month'],ar:['فيديو واحد للبداية','من 4 إلى 8','كل شهر']},
 when:{en:['This week','This month','Planning ahead'],ar:['هذا الأسبوع','هذا الشهر','لاحقاً']}
};
const pick = {what:null,many:null,when:null};

/* ---------- FAQ (site answers; Arabic in professional register) ---------- */
const FAQ = {
 en: (X.faq && X.faq.en ? X.faq.en.slice(0,5) : []),
 ar:[
  ['أعمل في منطقة زمنية مختلفة، فهل سيبطئ العمل عن بُعد المشروع؟','لا. أعمل من مصر بتوقيت القاهرة، وهو يتقاطع مع يوم العمل في الخليج وأوروبا ومع صباح أمريكا. نتفق في البداية على قناة واحدة، غالباً واتساب، وعلى مواعيد التسليم. يمكنك إرسال ملاحظاتك في أي وقت، وأؤكد كل موعد تسليم كتابياً، وأنضم إلى مكالمة في وقت يناسبك عند الحاجة.'],
  ['كم جولة تعديل تشمل الخدمة؟','جولتان. الجولة تعني إرسال كل ملاحظاتك معاً وتطبيقها دفعة واحدة. أما الجولة الثالثة، أو تغيير الاتجاه بعد النسخة الأولى، فيُسعّر قبل أن أبدأ، فلا مفاجآت في الفاتورة.'],
  ['لمن تعود ملكية الفيديوهات النهائية وملفات المشروع؟','الفيديوهات النهائية ملكك بعد سداد الدفعة الأخيرة، وتستخدمها على أي قناة تديرها. إذا تضمّن الفيديو موسيقى مرخّصة أو لقطات أرشيفية أو مواد بالذكاء الاصطناعي، أوضح لك المصدر وشروط الترخيص قبل النشر. ملفات المشروع مثل ملفات After Effects غير مشمولة افتراضياً، وأوفرها عند الطلب بسعر نتفق عليه أولاً. وقد أعرض العمل النهائي في معرض أعمالي ما لم تطلب غير ذلك، وأوقّع اتفاقية عدم إفصاح عند الحاجة.'],
  ['كيف يتم الدفع؟','أرسل عرض سعر مكتوباً قبل بدء أي شيء. للمشروع الواحد، يبدأ العمل بنصف المبلغ ويُستحق النصف الآخر عند التسليم، وتُسلَّم الملفات النهائية بعد وصول الدفعة الأخيرة. وإذا تغيّر النطاق، أخبرك بالسعر قبل أي عمل إضافي.'],
  ['هل يمكنك مطابقة أسلوبنا الحالي؟','نعم. أرسل دليل علامتك وفيديوهاتك السابقة ومرجعاً أو اثنين يعجبانك. أطابق الخطوط والألوان والإيقاع والصوت، وأخبرك في ردي الأول إن رأيت ما يستحق التغيير ولماذا. وللعملاء المستمرين أحتفظ بدليل أسلوب، ليبدو كل فيديو من القناة نفسها.']
 ]
};

/* ---------- helpers ---------- */
const fmt = (sec, fps=25) => { const f=Math.floor(sec*fps); const ff=f%fps, s=Math.floor(f/fps)%60, m=Math.floor(f/fps/60)%60, h=Math.floor(f/fps/3600); return [h,m,s,ff].map(n=>String(n).padStart(2,'0')).join(':'); };
const title0 = w => w[L][0].split(' · ')[0];
const nf = n => Math.round(n).toLocaleString('en-US');

/* ---------- render ---------- */
function render(){
  document.documentElement.lang = L; document.documentElement.dir = L==='ar'?'rtl':'ltr';
  $('#lang').textContent = L==='ar'?'English':'العربية'; $('#lang').lang = L==='ar'?'en':'ar';
  $$('[data-t]').forEach(e => { const v = t(e.dataset.t); if (v) { if (/<bdi/.test(v)) e.innerHTML = v; else e.textContent = v; } });
  $$('[data-ph]').forEach(e => e.placeholder = t(e.dataset.ph));
  const sl = +((window.CONFIG || {}).slots || 0), av = $('[data-t="avail"]');
  if (sl > 0 && av) av.textContent = L==='ar' ? 'متاح ' + (sl===1 ? 'لمشروع جديد واحد' : sl===2 ? 'لمشروعين جديدين' : 'لـ' + sl + ' مشاريع جديدة') + ' هذا الأسبوع، وأول نسخة خلال 24 ساعة من وصول اللقطات للفيديوهات القصيرة.' : t('availSlots').replace('{n}', sl);
  $('#archClose').setAttribute('aria-label', t('close'));
  updateSel(); buildSelects(); buildGateway(); buildTabs(); setLabText(); buildCases(); buildQuiz(); buildLights(); calc();
  buildOffers(); buildChips(); buildFaq(); buildArchive(); updateMsg(); buildRuler(); onScroll();
}

/* ---------- ruler: scroll position as timecode (nothing timed or stored) ---------- */
const secs = () => $$('section[data-seq]');
const NAV = { en:{mute:'Edit off', selects:'Selects', webs:'Websites', first3:'First 3s', offer:'Offers', brief:'Brief', archive:'Archive'},
  ar:{mute:'تفكيك المونتاج', selects:'المختارات', webs:'المواقع', first3:'أول 3 ثوانٍ', offer:'الباقات', brief:'ملخص المشروع', archive:'الأرشيف'} };
function buildRuler(){
  const r = $('#ruler'); r.querySelectorAll('.mark').forEach(m=>m.remove());
  const H = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const keys = Object.keys(NAV.en);
  keys.forEach((k, i) => { const s = k==='archive' ? $('#archive') : document.querySelector(`section[data-seq="${k}"]`); if (!s) return;
    const a = document.createElement('a'); a.className = k==='archive' ? 'mark js-arch' : 'mark'; a.href = '#' + s.id; if (k==='archive') a.dataset.g = 'all';
    a.style[L==='ar'?'right':'left'] = ((i + 0.5) / keys.length * 100) + '%'; a.textContent = NAV[L][k]; a.dataset.seq = k; r.appendChild(a); });
  $$('section').forEach(s => { const tc = s.querySelector('.sec-tc'); if (tc) tc.textContent = fmt(Math.min(1, Math.max(0,(s.offsetTop-80)/H))*60); });
}
function onScroll(){
  const H = document.documentElement.scrollHeight - innerHeight, p = H>0 ? Math.min(1, scrollY/H) : 0;
  $('#tc').textContent = fmt(p*60); $('#rulerFill').style.width = (p*100)+'%'; $('#progM').style.width = (p*100)+'%';
  let cur = 'hook'; secs().forEach(s => { if (s.getBoundingClientRect().top < innerHeight*.45) cur = s.dataset.seq; });
  $$('.mark').forEach(m => m.classList.toggle('on', m.dataset.seq===cur));
}
addEventListener('scroll', onScroll, {passive:true}); addEventListener('resize', ()=>{buildRuler();onScroll();});

/* ---------- hero monitor ---------- */
const hv = $('#heroVid'); let pl = PLAY.none, pi = 0, hold;
function updateSel(){ const w = W(pl[pi]); if (!w) return; $('#monName').textContent = t('selects');
  $('#heroCount').textContent = (pi+1)+'/'+pl.length; $('#selTitle').textContent = w[L][0]; $('#selDesc').textContent = w[L][1]; }
let intro = false;
function playReel(){ intro = true; hv.poster = M + 'showreel.jpg'; hv.src = M + 'showreel.mp4'; hv.play().catch(()=>{});
  $('#monName').textContent = L==='ar' ? 'عرض الأعمال' : 'Showreel'; $('#heroCount').textContent = '▶';
  $('#selTitle').textContent = L==='ar' ? 'لقطات من شغلي في 20 ثانية' : 'My work in 20 seconds';
  $('#selDesc').textContent = L==='ar' ? 'إعلانات براندات، وقصص كورة، وإعلانات AI. بعدها تبدأ المختارات.' : 'Brand ads, football stories and AI ads. The selects start right after.';
  clearTimeout(hold); hold = setTimeout(()=>playSel(0), 23000); }
function playSel(i){ intro = false; pi = (i + pl.length) % pl.length; const k = pl[pi]; hv.poster = M + k + '.jpg'; hv.src = M + k + '.mp4'; hv.play().catch(()=>{}); updateSel();
  clearTimeout(hold); hold = setTimeout(()=>playSel(pi+1), 7000); }
hv.addEventListener('ended', ()=>playSel(intro ? 0 : pi+1));
hv.addEventListener('timeupdate', () => { $('#monTc').textContent = fmt(hv.currentTime); $('#heroScrub').style.width = Math.min(100, hv.currentTime/(intro ? (hv.duration||21) : 7)*100)+'%'; });
$('#heroNext').onclick = () => playSel(intro ? 0 : pi+1); $('#heroPrev').onclick = () => intro ? playSel(pl.length-1) : playSel(pi-1);
$$('.pill').forEach(b => b.onclick = () => {
  const on = b.getAttribute('aria-pressed') !== 'true';
  $$('.pill').forEach(x => x.setAttribute('aria-pressed','false')); b.setAttribute('aria-pressed', on);
  persona = on ? b.dataset.p : null; pl = PLAY[persona || 'none']; playSel(0);
  pick.what = persona==='brand'||persona==='agency' ? 0 : persona==='creator' ? 1 : null;
  buildSelects(); buildGateway(); buildOffers(); buildChips(); buildArchive(); updateMsg();
});

/* ---------- switch my edit off: real split clips (raw left, final right) ---------- */
const LAB = [{k:'deepal',name:'Deepal G318',f:'split-deepal'},{k:'deliveroo',name:'Deliveroo',f:'split-deliveroo'},{k:'eyewa',name:'Eyewa',f:'split-eyewa'},{k:'noon',name:'noon',f:'split-noon'}];
let labI = 0; const tracks = {v2:true,v1:true}; const lv = $('#labVid');
function loadLab(){ const a = LAB[labI]; lv.poster = M + a.f + '.jpg'; lv.src = M + a.f + '.mp4'; lv.play().catch(()=>{}); $('#labName').textContent = a.name; }
function buildTabs(){
  $('#labTabs').innerHTML = LAB.map((a,i)=>`<button class="tab" role="tab" aria-selected="${i===labI}" data-i="${i}">${a.name}</button>`).join('');
  $$('#labTabs .tab').forEach(b => b.onclick = () => { labI = +b.dataset.i; loadLab(); liked = LAB[labI].name + (L==='ar'?' (إعلان)':' ad'); showLiked(); buildTabs(); setLabText(); });
}
function setLabText(){ const a = LAB[labI], bc = (X.bcases||[]).find(b=>b.k===a.k) || {};
  $('#roRaw').textContent = bc.raw ? bc.raw[L] : ''; $('#roDid').textContent = bc.did ? bc.did[L] : ''; applyTracks(); }
function applyTracks(){
  const raw = !(tracks.v2 && tracks.v1), on = (tracks.v2?1:0) + (tracks.v1?1:0);
  lv.className = raw ? 'raw' : 'final';
  $('#labState').className = 'state' + (raw?' raw':''); $('#labState span').textContent = t(raw?'stRaw':'stFinal');
  $('#roH').textContent = t(raw ? 'roRaw' : 'roFinal');
  const lost = [!tracks.v2 && t('offV2'), !tracks.v1 && t('offV1')].filter(Boolean);
  $('#roLost').hidden = !lost.length; $('#roLost').textContent = lost.join(' ');
  $$('#segs i').forEach((s,i) => s.classList.toggle('off', i >= on)); $('#layersN').textContent = on + '/2';
  $$('.lane').forEach(l => l.classList.toggle('off', !tracks[l.dataset.track]));
}
$$('.lane .sw').forEach(s => s.onclick = () => { const k = s.closest('.lane').dataset.track; tracks[k] = !tracks[k]; s.setAttribute('aria-checked', tracks[k]); applyTracks(); });
lv.addEventListener('timeupdate', () => { $('#labTc').textContent = fmt(lv.currentTime);
  const lane = $('.lane-b'), tl = $('#tl'), r1 = lane.getBoundingClientRect(), r0 = tl.getBoundingClientRect(), p = lv.currentTime/(lv.duration||1);
  $('#lanePh').style.left = ((r1.left - r0.left) + p*r1.width) + 'px'; $('#lanePh').style.top = (r1.top - r0.top) + 'px'; });
lv.addEventListener('loadedmetadata', () => { $('#tlEnd').textContent = '00:' + String(Math.round(lv.duration)).padStart(2,'0'); });

/* ---------- selects ---------- */
function buildSelects(){
  $('#selGrid').innerHTML = SEL[persona || 'none'].map(k => { const w = W(k); if (!w) return '';
    return `<button class="sel" data-k="${k}"><div class="thumb"><img src="${M+k}.jpg" alt="" loading="lazy"><video data-src="${M+k}.mp4" poster="${M+k}.jpg" muted playsinline loop preload="none"></video></div>
      <div class="sel-b"><span>${X.t[L]['f_'+w.c]||w.c}</span><h3>${w[L][0]}</h3><p>${w[L][1]}</p></div></button>`; }).join('');
  $$('.sel').forEach(b => { const v = b.querySelector('video'); const go = () => { if (!v.src) v.src = v.dataset.src; v.play().catch(()=>{}); };
    b.onmouseenter = go; b.onfocus = go; b.onmouseleave = () => { v.pause(); b.classList.remove('playing'); };
    b.onclick = () => { b.classList.toggle('playing'); go(); liked = title0(W(b.dataset.k)); showLiked(); }; });
}

/* ---------- proof ---------- */
function buildCases(){
  const cs = X.cases[L], proof = X.proof[L];
  $('#cases').innerHTML = cs.map(c => { const qs = c.id==='fahmawy' ? proof.slice(0,2) : proof.slice(2,3);
    return `<article class="case"><div class="case-h"><h3>${c.tag.split(' · ')[0]}</h3><a class="case-link" data-c="${c.id}" href="${c.u}" target="_blank" rel="noopener">${t('seeCh')}</a></div>
      <div class="big">${c.big}</div><p class="big-l">${c.bigL}</p>
      <div class="facts">${c.stats.map(s=>`<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join('')}</div>
      <p class="case-did">${c.did}</p>
      ${qs.map(p=>`<div class="quote"><img src="${M+p.img}" alt="" loading="lazy"><div><p>${p.q}</p><cite>${p.who}</cite></div></div>`).join('')}</article>`; }).join('');
}

/* ---------- light on purpose: quiz with a true answer ---------- */
let quizPick = null;
function buildQuiz(){ $('#quiz').classList.toggle('done', quizPick!==null);
  $$('.qo').forEach(b => { b.setAttribute('aria-pressed', b.dataset.o===quizPick); b.onclick = () => { quizPick = b.dataset.o; buildQuiz(); }; });
  $('#quizA').innerHTML = quizPick===null ? '' : (quizPick==='B' ? t('quizRight') : t('quizWrong')) + t('quizBody'); }
function buildLights(){
  $('#lights').innerHTML = LIGHT_SHOW.map(k => { const w = W(k), d = LIGHT[k][L]; if (!w) return ''; const n = liveN(w);
    return `<article class="lt"><div class="thumb"><img src="${M+k}.jpg" alt="" loading="lazy"><video data-src="${M+k}.mp4" poster="${M+k}.jpg" muted playsinline loop preload="none"></video></div>
      <div><h3>${title0(w)}</h3>${n>=AUTH?`<span class="pv">${w.live.s}</span>`:''}<dl><div><dt>${t('whyL')}</dt><dd>${d[0]}</dd></div><div><dt>${t('patL')}</dt><dd>${d[1]}</dd></div></dl></div></article>`; }).join('');
  $$('.lt').forEach(a => { const v = a.querySelector('video'); a.onmouseenter = () => { if (!v.src) v.src = v.dataset.src; v.style.opacity = 1; v.play().catch(()=>{}); }; a.onmouseleave = () => v.pause(); });
}

/* ---------- first three seconds: the visitor's own numbers ---------- */
function calc(){
  const s = Math.max(0, +$('#cSpend').value || 0), i = Math.max(0, +$('#cImp').value || 0), p = Math.min(i, Math.max(0, +$('#cPlays').value || 0));
  const gone = i ? 1 - p/i : 0, usd = s * gone;
  $('#oPct').textContent = Math.round(gone*100) + '%'; $('#oUsd').textContent = '$' + nf(usd);
  $('#oMath').textContent = `$${nf(s)} × (1 − ${nf(p)} ÷ ${nf(i)}) = $${nf(usd)}`;
  const y0 = 10, y3 = 10 + gone*96;
  $('#cliff').innerHTML = `<line x1="0" y1="110" x2="300" y2="110" stroke="#2E2E36"/>
    <path d="M0 ${y0} L60 ${y0} C110 ${y0} 120 ${y3} 180 ${y3} L300 ${y3}" fill="none" stroke="#FF4D4D" stroke-width="2.5"/>
    <line x1="180" y1="0" x2="180" y2="110" stroke="#00E5FF" stroke-dasharray="3 4"/>
    <text x="0" y="120" fill="#5E5E6B" font-size="9" font-family="JetBrains Mono, monospace">00:00</text><text x="166" y="120" fill="#00E5FF" font-size="9" font-family="JetBrains Mono, monospace">00:03</text>`;
}
['#cSpend','#cImp','#cPlays'].forEach(s => $(s).addEventListener('input', calc));

/* ---------- offers ---------- */
function buildOffers(){
  $('#offers').innerHTML = OFFERS[L].map(o => `<article class="offer ${o.feat?'featured':''}"><span class="tag">${o.tag}</span><h3>${o.h}</h3><ul>${o.li.map(x=>`<li>${x}</li>`).join('')}</ul><p class="unit">${o.u}</p><a class="btn ${o.feat?'btn-signal':'btn-line'}" href="#brief" data-pkg="${o.id}">${o.b}</a></article>`).join('');
  $$('[data-pkg]').forEach(a => a.onclick = () => { pkg = a.dataset.pkg; Object.assign(pick, PKG_MAP[pkg]); buildChips(); updateMsg(); });
}

/* ---------- brief ---------- */
function buildChips(){
  $$('.chips').forEach(c => { const q = c.dataset.q;
    c.innerHTML = OPT[q][L].map((o,i)=>`<button class="chip" aria-pressed="${pick[q]===i}" data-i="${i}">${o}</button>`).join('');
    c.querySelectorAll('.chip').forEach(b => b.onclick = () => { pick[q] = pick[q]===+b.dataset.i ? null : +b.dataset.i; buildChips(); updateMsg(); }); });
}
let calcPct = null;
function showLiked(){
  const old = $('#liked'); if (old) old.remove();
  if (style || liked || calcPct) {
    const b = (id, txt) => `<button id="${id}">${txt}  ×</button>`;
    $('.brief .fields').insertAdjacentHTML('afterend', `<div class="liked" id="liked"><span>${t('likedL')}</span>`
      + (style ? b('styleBtn', t('styleL') + ': ' + GL[L][style]) : '') + (liked ? b('likedBtn', liked) : '') + (calcPct ? b('calcBtn', t('calcL') + ': ' + calcPct) : '') + `</div>`);
  }
  updateMsg(); }
document.addEventListener('click', e => { const b = e.target.closest('#liked button'); if (!b) return;
  if (b.id === 'likedBtn') liked = null; else if (b.id === 'calcBtn') calcPct = null; else style = null; showLiked(); });
$('#cCta').addEventListener('click', () => { calcPct = $('#oPct').textContent; showLiked(); });
['#fName','#fBrand','#fLink'].forEach(s => $(s).addEventListener('input', updateMsg)); $('#altHook').addEventListener('change', updateMsg);
function updateMsg(){
  const A = L==='ar', v = q => pick[q]===null ? '' : OPT[q][L][pick[q]];
  const name = $('#fName').value.trim(), brand = $('#fBrand').value.trim(), link = $('#fLink').value.trim();
  const pk = pkg ? OFFERS[L].find(o=>o.id===pkg).h : '';
  const lines = [A?'مرحباً محمد، وصلت إليك من موقعك \u2066mohamedothman.site\u2069.':'Hi Mohamed, I found you on mohamedothman.site.',
    pk && (A?'الباقة: ':'Package: ') + pk, v('what') && (A?'أحتاج: ':'I need: ') + v('what'), v('many') && (A?'العدد: ':'How many: ') + v('many'),
    $('#altHook').checked && (A?'أضف بداية ثانية للاختبار: نعم':'Add a second opening to test: yes'), v('when') && (A?'أول فيديو: ':'First one: ') + v('when'),
    link && (A?'الرابط: ':'Link: ') + link, style && (A?'الأسلوب: ':'Style: ') + GL[L][style], liked && (A?'أعجبني: ':'I liked: ') + liked, calcPct && t('calcMsg').replace('{p}', calcPct), [name, brand].filter(Boolean).join(A?'، ':', ')].filter(Boolean);
  const text = lines.join('\n'); $('#msg').textContent = text;
  $('#waBtn').href = `https://wa.me/${WA}?text=` + encodeURIComponent(text);
  { const mb = $('#mailBtn'); if (mb) mb.href = 'mailto:hello@mohamedothman.site?subject=' + encodeURIComponent(A ? 'مشروع فيديو من الموقع' : 'Video project from the site') + '&body=' + encodeURIComponent(text); }
  $('#nrLink').href = `https://wa.me/${WA}?text=` + encodeURIComponent(A ? 'مرحباً محمد، هذا فيديو أود معرفة رأيك فيه: ' : 'Hi Mohamed, here is a video I would like your view on: ');
}
$('#copyBtn').onclick = () => { const sel = () => { const r = document.createRange(); r.selectNodeContents($('#msg')); const g = getSelection(); g.removeAllRanges(); g.addRange(r); };
  try { navigator.clipboard.writeText($('#msg').textContent).then(()=>{ $('#copyBtn').textContent = t('copied'); setTimeout(()=>$('#copyBtn').textContent=t('copy'),1400); }).catch(sel); } catch(e){ sel(); } };

/* ---------- faq ---------- */
function buildFaq(){ $('#faqList').innerHTML = (FAQ[L]||[]).map(q=>`<details><summary>${q[0]}</summary><p>${q[1]}</p></details>`).join(''); }

/* ---------- archive: a drawer, opened from the selects, the ruler or the footer ---------- */
const GROUPS = ['brand','aicars','football','anim','vlog','all'];
const GL = { en:{brand:'Brand Ads', aicars:'AI & Cars', football:'Football Stories', anim:'Animation & 3D', vlog:'Vlogs', all:'All'},
  ar:{brand:'إعلانات البراندات', aicars:'الذكاء الاصطناعي والسيارات', football:'قصص كرة القدم', anim:'أنيميشن و3D', vlog:'فلوجات', all:'الكل'} };
const grpOf = w => (w.c==='brand' || w.k==='deepal') ? 'brand' : (w.c==='ai' || w.c==='cars') ? 'aicars' : GROUPS.includes(w.c) ? w.c : null;
const inG = (w, g) => g==='all' || (g==='brand' ? grpOf(w)==='brand' : g==='aicars' ? (w.c==='ai' || w.c==='cars') : w.c===g);
const gLabel = g => g==='all' ? `${GL[L].all} (${N(X.work.length)})` : GL[L][g];
const WHAT = { brand:0, aicars:2, football:1, anim:1, vlog:1 };
/* real brand commercials, then AI concepts, first for brands, agencies and new visitors; creators see stories, vlogs and explainers first */
const tier = w => persona==='creator' ? (['football','vlog','anim'].includes(w.c) ? 0 : 1)
  : (grpOf(w)==='brand' || w.k==='leader') ? 0 : ['lays','tesla','v10car'].includes(w.k) ? 1 : 2;
let F = 'all', lastK = null, toBrief = false, keepY = 0;
const dlg = $('#archive');
function buildGateway(){
  const more = X.work.length - SEL[persona||'none'].length;
  $('#gateway').innerHTML = `<p>${t('gwL').replace('{n}', N(more))}</p><div class="gw-pills">`
    + GROUPS.map(g => `<a class="gw-pill js-arch" href="#archive" data-g="${g}">${gLabel(g)}</a>`).join('') + `</div>`;
}
function buildArchive(){
  if (!dlg.open) return;
  $('#filters').innerHTML = GROUPS.map(g => `<button data-f="${g}" aria-pressed="${g===F}">${gLabel(g)}</button>`).join('');
  $$('#filters button').forEach(b => b.onclick = () => { F = b.dataset.f; buildArchive(); $('.dr-body').scrollTop = 0; });
  const on = $('#filters [aria-pressed="true"]'); if (on) on.scrollIntoView({block:'nearest', inline:'center'});
  const r = k => { const i = RANK.indexOf(k); return i<0 ? 999 : i; };
  const items = X.work.filter(w => inG(w, F)).sort((a,b) => (F==='all' ? tier(a)-tier(b) : 0) || r(a.k)-r(b.k));
  $('#binCount').textContent = items.length + ' ' + t('items');
  $('#grid').innerHTML = items.map(w => { const lt = LIGHT[w.k], n = liveN(w);
    return `<button class="item" data-k="${w.k}"><div class="thumb"><img src="${M+w.k}.jpg" alt="" loading="lazy"><video data-src="${M+w.k}.mp4" poster="${M+w.k}.jpg" muted playsinline loop preload="none"></video>${lt?`<div class="why"><b>${t('whyL')}</b>${lt[L][0]}<b>${t('patL')}</b>${lt[L][1]}</div>`:''}</div>
    <h4>${w[L][0]}</h4>${lt?`<span class="lt-tag">${t('ltTag')}</span>`:''}<p><span>${X.t[L]['f_'+w.c]||w.c}</span>${n>=AUTH?`<span class="pv">${w.live.s}</span>`:''}</p></button>`; }).join('');
  $$('.item').forEach(b => { const v = b.querySelector('video'); const go = () => { if (!v.src) v.src = v.dataset.src; v.play().catch(()=>{}); };
    b.onmouseenter = go; b.onfocus = go; b.onmouseleave = () => v.pause();
    b.onclick = () => { go(); if (b.querySelector('.why')) b.classList.toggle('open'); lastK = b.dataset.k; liked = title0(W(b.dataset.k)); showLiked(); }; });
}
function openArch(g){
  F = GROUPS.includes(g) ? g : 'all'; keepY = scrollY; toBrief = false;
  document.documentElement.style.setProperty('--sbw', (innerWidth - document.documentElement.clientWidth) + 'px');
  document.documentElement.classList.add('lock');
  dlg.showModal(); buildArchive(); $('.dr-body').scrollTop = 0;
}
document.addEventListener('click', e => { const a = e.target.closest('.js-arch'); if (!a) return; e.preventDefault(); openArch(a.dataset.g); });
$('#archClose').onclick = () => dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => {
  $$('#grid video').forEach(v => v.pause());
  document.documentElement.classList.remove('lock');
  if (toBrief) $('#brief').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  else window.scrollTo({top: keepY, behavior: 'instant'});
  toBrief = false;
});
$('#archBrief').onclick = () => {
  const g = F !== 'all' ? F : (lastK ? grpOf(W(lastK)) : null);
  if (g) { style = g; pick.what = WHAT[g]; }
  else if (pick.what === null && persona) pick.what = persona==='creator' ? 1 : 0;
  toBrief = true; dlg.close(); buildChips(); showLiked();
};
if (location.hash === '#archive') setTimeout(() => openArch('all'), 0);

loadLab(); render(); playReel(); setTimeout(()=>{buildRuler();onScroll();}, 400);

$$('.clip').forEach(c => { c.style.left = c.dataset.l + '%'; c.style.width = c.dataset.w + '%'; });
})();
