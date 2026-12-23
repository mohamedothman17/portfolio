/* Salon Botanica demo: data layer.
   One interface, two adapters:
   - DEMO (default): everything lives in localStorage, seeded with the salon's real menu, hours and team names
     plus clearly fictional sample clients and bookings. No backend needed.
   - SUPABASE: set window.SB_CONFIG = { mode:'supabase', url:'https://xxx.supabase.co', anonKey:'...' } in
     assets/config.js and load supabase-js v2 before this file. Tables and RLS are in supabase/schema.sql.
   Every method returns a Promise so pages never care which adapter is live. */
/* Every code the salon gives out: 10 characters from the browser's secure random source, then 2 worked out from the salon's name and those 10.
   So no two are alike, the name is inside without being readable, and a mistyped code is noticed. Same sum as salon_code() in supabase/security.sql.
   The random part is what makes a code hard to guess. The last 2 only catch typing mistakes. */
(function(){
  'use strict';
  const SET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', NAME = 'SALON BOTANICA';
  const mark = body => { let h = 7; for (const c of NAME + body) h = (h * 31 + c.charCodeAt(0)) % 1000003; return SET[h % 32] + SET[Math.floor(h / 32) % 32]; };
  const make = () => { const b = [...crypto.getRandomValues(new Uint8Array(10))].map(x => SET[x % 32]).join(''); return (b + mark(b)).replace(/(.{4})(?=.)/g, '$1-'); };
  const ok = code => { const c = String(code).toUpperCase().replace(/^(BOT|BP|BA)-/, '').replace(/[^A-Z0-9]/g, ''); return c.length === 12 && mark(c.slice(0, 10)) === c.slice(10); };
  window.BotanicaCode = { make, ok };
})();

(function(){
  'use strict';
  const KEY = 'sb-demo-v1';
  const VERSION = 4;

  /* ---------------- helpers ---------------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
  const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const toTime = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
  const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const DAY_NAMES = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' };
  const dayKey = s => DAYS[parseISO(s).getDay()];
  const uid = p => (p || 'id') + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const today = () => iso(new Date());
  const money = v => v == null ? 'Ask the salon' : '€' + Number(v).toFixed(2);
  const fmtDur = m => m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + pad(m % 60) : '') : m + ' min';
  const fmtDate = (s, opts) => parseISO(s).toLocaleDateString('en-IE', Object.assign({ weekday: 'short', day: 'numeric', month: 'short' }, opts || {}));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- seed: real salon facts ---------------- */
  // Salon hours from the Shortcuts page (seen 19 Dec 2026).
  const SALON_HOURS = {
    mon: null, tue: ['10:00', '18:00'], wed: ['10:00', '18:00'], thu: ['10:00', '18:00'],
    fri: ['09:30', '19:00'], sat: ['09:00', '16:30'], sun: null
  };
  // Every bookable service, duration and "from" price from https://home.shortcutssoftware.com/salonbotanica (read 19 Dec 2026).
  const CATS = [
    { id: 'colour', name: 'Colour', blurb: 'Tint or semi-permanent roots, root touch-ups, French glossing.' },
    { id: 'balayage', name: 'Highlights & balayage', blurb: 'Botanica balayage, face framing, T-bar, half or full head, American tailoring.' },
    { id: 'cutting', name: 'Cutting', blurb: 'Wash, cut and blowdry, or a full restyle.' },
    { id: 'styling', name: 'Styling & upstyles', blurb: 'Blowdries straight or curly, GHD curls, occasion upstyles.' },
    { id: 'treatments', name: 'Treatments', blurb: 'Gloss treatment, Olaplex, metal detox, mask.' },
    { id: 'addons', name: 'Add-ons', blurb: 'Extras added to a main service in the salon.' }
  ];
  const S = (id, cat, name, dur, price, extra) => Object.assign({ id, cat, name, duration: dur, price, bookable: cat !== 'addons', active: true }, extra || {});
  const SERVICES = [
    S('col-gloss-bd', 'colour', 'French glossing & blowdry', 105, 124.99),
    S('col-gloss-cut', 'colour', 'French glossing, cut & blowdry', 120, 139.99),
    S('col-root-cut', 'colour', 'Root touch-up + cut & blowdry', 120, 109.99),
    S('col-root-curly', 'colour', 'Root touch-up + curly blowdry', 75, 105.00),
    S('col-semi-bd', 'colour', 'Semi-permanent, roots only & blowdry', 105, 94.99),
    S('col-semi-cut', 'colour', 'Semi-permanent, roots only, blowdry & cut', 120, 109.99),
    S('col-tint-bd', 'colour', 'Tint, roots only & blowdry', 105, 94.99),
    S('bal-amer-bd', 'balayage', 'American tailoring & blowdry', 135, 159.99),
    S('bal-amer-cut', 'balayage', 'American tailoring, cut & blowdry', 135, 174.99),
    S('bal-half-bd', 'balayage', 'Balayage half head & blowdry', 135, 149.99),
    S('bal-bot-half-cut', 'balayage', 'Botanica balayage half head, cut & blowdry', 150, 164.99),
    S('bal-bot-full-bd', 'balayage', 'Botanica balayage full head & blowdry', 150, 179.99),
    S('bal-bot-full-cut', 'balayage', 'Botanica balayage full head, cut & blowdry', 165, 194.99),
    S('bal-face-bd', 'balayage', 'Face framing & blowdry', 120, 119.99),
    S('bal-face-cut', 'balayage', 'Face framing, cut & blowdry', 165, 134.99),
    S('bal-hh-bd', 'balayage', 'Half head highlights & blowdry', 135, 134.99),
    S('bal-hh-cut', 'balayage', 'Half head highlights, blowdry & cut', 150, 149.99),
    S('bal-fh-bd', 'balayage', 'Full head highlights & blowdry', 150, 164.99),
    S('bal-fh-cut', 'balayage', 'Full head highlights, cut & blowdry', 165, 179.99),
    S('bal-tbar-bd', 'balayage', 'T-bar highlights & blowdry', 105, 114.99),
    S('bal-tbar-cut', 'balayage', 'T-bar highlights, cut & blowdry', 120, 129.99),
    S('cut-wcb', 'cutting', 'Wash, cut & blowdry', 45, 69.99),
    S('cut-restyle', 'cutting', 'Restyle', 60, 74.99),
    S('cut-child', 'cutting', "Children's cut", 15, null),
    S('sty-bd-short', 'styling', 'Blowdry, straight, above shoulder', 30, 34.99),
    S('sty-bd-long', 'styling', 'Blowdry, straight, long', 30, 39.99),
    S('sty-bd-curly', 'styling', 'Blowdry, curly / bouncy, above shoulder', 45, 39.99),
    S('sty-ghd', 'styling', 'GHD curls', 30, 39.99),
    S('sty-wash-ghd', 'styling', 'Wash & GHD', 45, 44.99),
    S('sty-junior', 'styling', 'Junior blowdry', 40, 25.00),
    S('sty-upstyle', 'styling', 'Upstyle', 45, 59.99),
    S('tr-gloss', 'treatments', 'Gloss treatment', 15, 29.99),
    S('tr-olaplex', 'treatments', 'Olaplex', 15, 30.00),
    S('tr-detox', 'treatments', 'Metal detox', 15, 21.00),
    S('tr-mask', 'treatments', 'Mask', 15, 10.50),
    S('ad-toner', 'addons', 'Bespoke toner', 15, 40.00),
    S('ad-toner-col', 'addons', 'Toner with colour service', 15, 25.00),
    S('ad-gloss', 'addons', 'Gloss (added to a colour)', 15, 25.00),
    S('ad-precolour', 'addons', 'Pre-colour', 15, 39.99),
    S('ad-hh', 'addons', 'Half head highlights', 30, 42.00),
    S('ad-15', 'addons', '15 lights', 15, 25.00),
    S('ad-ends', 'addons', 'Colour on ends', 15, 25.00),
    S('ad-packets', 'addons', 'Extra packets', 15, 25.00),
    S('ad-ammonia', 'addons', 'Ammonia-free colour', 0, 6.00),
    S('ad-ext', 'addons', 'Blowdrying extensions', 30, 21.00),
    S('ad-pin', 'addons', 'Curly / pin up', 30, 10.50),
    S('ad-fringe', 'addons', 'Fringe trim', 0, 5.50)
  ];
  // What each service is and how to choose (copy deck, 22 Dec 2026). Shared by booking, the price list and the cards.
  const DESC = {"col-tint-bd":["Permanent colour on the new growth, and the one that covers grey. It goes on at the root, sits, gets rinsed, and then you’re blowdried. Your lengths aren’t touched. Hair grows about a centimetre a month, so you’ll start seeing a line again around week six.","Want the grey gone? This. Want it blurred? Semi-permanent, for the same price."],"col-semi-bd":["For the first few greys, or if you don’t fancy being tied to a root appointment. It’s softer than a tint and washes out bit by bit, so there’s no hard line as it goes. By week eight most of it has left, faster if you wash your hair every day.","It takes the edge off grey without hiding it. If that would annoy you, book the tint."],"col-semi-cut":["The same soft root colour with a cut and blowdry straight after. Two hours in total. Good for anyone who comes every couple of months anyway, since the colour and the ends tend to run out together.","€15 more than without the cut."],"col-root-cut":["Roots and a cut in one sitting, for when the parting and the split ends have both been on the list a while. You leave blowdried. The root will want doing again in about six weeks. The cut has longer in it.","A wash, cut and blowdry on its own is €69.99, so if you need both, do both here."],"col-root-curly":["Roots done, then dried curly instead of straight. At an hour and a quarter it’s the shortest colour booking we have. The colour lasts like any touch-up. The curls last until you wash them.","Going out that night? This one. Otherwise tint and a straight blowdry is about €10 less."],"col-gloss-bd":["For colour that was lovely in September and has gone a bit flat. Colour goes on at the root and a sheer gloss goes through the lengths, so the two meet without a join. People say you look well before they notice your hair. The shine eases off over about six weeks, and the root grows in as normal.","Only after shine? The gloss treatment is €29.99, under Treatments."],"col-gloss-cut":["French glossing, with a cut before the blowdry. Gloss shows up split ends as well as it shows up shine, so if you can’t remember your last trim, do the two together. At ten weeks the gloss will have faded and the shape will still be there.","€15 and fifteen minutes more than the gloss alone."],"bal-half-bd":["Lightener painted by hand through the top and sides, strongest at the ends, with next to nothing at the root. Then it’s rinsed and blowdried. At ten weeks you’ll have two or three centimetres of your own colour up top and it’ll look as if you meant it. Three months between visits is common.","First balayage? Start with a half head. Going lighter next time is easy. Going back isn’t."],"bal-bot-half-cut":["A half head of balayage plus a cut and blowdry, two and a half hours. If you’re losing length, get it done in the same visit, because the lightest hair is at the ends and that’s the bit that gets cut. The colour will be fine at ten weeks. The ends might want a look.","€15 more than the half head without a cut."],"bal-bot-full-bd":["Painted all the way round, including underneath. It suits long or thick hair that would swallow a half head, and anyone who wears it up. If it starts looking brassy at week eight, that’s the toner fading and not the balayage. A toner tops it up.","€30 more than a half head. Hair always down? You may not need it."],"bal-bot-full-cut":["Full head of balayage, a cut and a blowdry. It’s the dearest thing on the menu and takes two and three quarter hours. Going from dark to properly light can take more than one visit, so tell us in the notes what’s on your hair now. Ten weeks on, the regrowth should be soft enough to leave.","Had a cut in the last month? Skip it and save the €15."],"bal-face-bd":["A few lighter pieces around your face and nothing anywhere else. It’s a small change that you happen to see every time you look in a mirror. Good for a first colour. By week ten there’s a couple of centimetres of root above it, and on a face frame that’s hard to spot.","T-bar does your parting as well. Face framing leaves it alone, so there’s less to keep up."],"bal-face-cut":["Lighter pieces at the front, with a cut and blowdry built around them. Allow two and three quarter hours. Bring a photo that shows the front of someone’s hair. Everyone brings the back. It grows out softly and there’s nothing urgent at ten weeks.","Changing your fringe or front layers? Book this, so the light goes where the new shape is."],"bal-tbar-bd":["Foils along your parting and round your hairline, which is where people look. The back stays as it is. It’s how a lot of people stretch out the time between bigger highlight appointments. Foils start close to the root, so expect to see it at six to eight weeks.","Hair up most days? The back will show. Go for the half head, €20 more."],"bal-tbar-cut":["Parting and hairline foils, then a cut and blowdry, in two hours. Handy if you’re having a fringe or layers cut in, since the bright pieces and the new shape are in the same place. Root shows from about week six. The cut will see you past ten.","For €20 more, the half head with a cut takes in the top and sides too."],"bal-hh-bd":["Fine foils through the top and sides, with your own colour left underneath. With your hair down it reads as blonde. Foils lift brighter than paint does, and you pay for it in upkeep: six to eight weeks and the root is asking for you.","Bright and even, choose highlights. Soft at the root, choose balayage, €15 more."],"bal-hh-cut":["Half head of foils with a blowdry and cut, two and a half hours. If your ends are carrying old blonde, the driest of it can come off while the fresh goes in up top. The root will need you by week eight. The cut won’t.","It costs the same as a half head of balayage with no cut. That’s the decision, really."],"bal-fh-bd":["Foils everywhere, underneath included. For people who want to be properly blonde. It takes two and a half hours with the blowdry. The brighter you go, the clearer the root, so plan for six to eight weeks.","€30 over a half head. Worth it if your hair lives in a ponytail."],"bal-fh-cut":["The full head of foils, plus a cut and blowdry. Two and three quarter hours, so eat first and bring a book. At week eight, a T-bar might be enough to tide you over before the whole head needs doing again.","Full head balayage with a cut is €15 more and much softer at the root."],"cut-wcb":["For keeping what you have. Washed, cut and blowdried in forty-five minutes. Most cuts hold for six to ten weeks before they start to drop. Fringes and short crops give up sooner.","Same shape, this one. New shape, Restyle, €5 more."],"cut-restyle":["An hour, because changing the shape starts with talking about it. A fringe, a few inches off, the layers you’ve been mentioning for a year. Bring photos, and include one you hate, which helps more than you’d think. You’ll be used to it by week six and know by week ten if you want it again.","If your sister would notice, it’s a restyle."],"cut-child":["Fifteen minutes in the chair, a bit more if they’re suspicious. Expect to be back in six to eight weeks, and sooner for the fringe. The price isn’t listed, so give us a ring.","Old enough to want it blowdried? Junior blowdry, €25."],"sty-bd-short":["Smooth and straight, for hair above the shoulder. Half an hour. It’ll last until you wash it or get caught in the rain.","Past your shoulders? Book the long one, €5 more."],"sty-bd-long":["A straight blowdry for hair past the shoulder. It’s booked for half an hour, so say in the notes if you’ve a lot of it. Sleep with it loosely tied up and you should get a second day.","GHD curls are the same price. It comes down to straight or curly."],"sty-bd-curly":["Big, bouncy and done with a round brush, for shorter hair. It takes a quarter of an hour more than straight because it’s built up in sections. It’ll drop a little by evening, which is when it looks best anyway.","This one’s listed for hair above the shoulder. Longer? Look at GHD curls."],"sty-ghd":["Curls or waves with the irons, on hair you’ve already washed and dried at home. Thirty minutes. They stay until you brush them out or wash them.","Not washed? Wash and GHD is €5 more."],"sty-wash-ghd":["Washed, dried and curled in forty-five minutes. For a wedding you’re a guest at, a birthday, or a Friday that’s looking promising.","Want it up? Upstyle, €59.99."],"sty-junior":["A blowdry for younger clients, forty minutes so nobody’s rushed. Good before a communion, or a birthday that’s being taken very seriously.","The age limit isn’t on the menu, so ring if you’re not sure."],"sty-upstyle":["Hair up and pinned so it stays up. Bring a photo and whatever’s going in it: a clip, a comb, a veil. Forty-five minutes. It comes down that night, one pin at a time.","More than one of you? Use the debs and weddings form and we’ll plan the times together."],"tr-gloss":["Shine, for hair that’s in decent shape and still looks dull. It washes out gradually, so by week six you’ll be back to normal.","Roots due as well? Book French glossing instead."],"tr-olaplex":["A bond treatment. It works on the links inside the hair that bleach and heat break. It’s for hair that’s been lightened more than once and feels a bit like elastic when it’s wet. It won’t mend split ends. Only scissors do that.","Bleached: Olaplex. Just dry: the mask, €10.50."],"tr-detox":["Tap water leaves tiny amounts of metal in your hair, copper mainly. L’Oréal, who make this, say that can throw colour off and add to breakage. You won’t see anything at week six. That’s more or less the point.","Ask about it before highlights or balayage. Less use if you never colour."],"tr-mask":["Conditioning, left on for longer than anyone manages at home. For hair that’s dry, tired or freshly coloured. It feels softer for a few washes.","The cheapest thing you can book, and an easy one to add to a colour."],"ad-toner":["Takes the yellow or orange out of lightened hair. This is the price when toner is all you’re having. It softens over four to eight weeks.","Having colour that day? It’s €25."],"ad-toner-col":["The same idea, done at the end of a colour. Most often it’s for blonde.","€15 less than having toner by itself."],"ad-gloss":["A layer of shine over the colour you’ve just had. It eases off in about six weeks.","About €5 less than booking the gloss treatment separately."],"ad-hh":["Half a head of highlights added on to another colour.","Only want the highlights? Book them as a service, blowdry included."],"ad-15":["Fifteen lighter pieces, put where they’ll show. It’s enough to break up one flat colour.","Want more than that? Ask about the half head add-on, €42."],"ad-ends":["Takes the colour down to your ends, for when they’ve faded to a different shade from the root.","Worth it every second or third root appointment for most people."],"ad-packets":["More foils than the booking allows for. Long, thick hair sometimes needs them.","Your stylist will tell you before they go in."],"ad-ammonia":["Swaps your colour for one without ammonia. There’s less of a smell. It’s still hair colour, so the patch test still applies.","Ask when you book if the smell bothers you."],"ad-ext":["Extra time to blowdry hair with extensions in, gently.","Tell us about the extensions in the notes."],"ad-pin":["A few curls or pins to finish off a blowdry.","Want the whole lot up? That’s an upstyle, €59.99."],"ad-fringe":["A fringe trim between cuts. Put the kitchen scissors down.","€5.50. There’s no cheaper way to like your hair again."]};
  // "We'd say no if" (copy deck round 2), and which service is the same one with a cut added (booking and the price list show the pair once).
  const SKIP = {"col-tint-bd": "you’ve only a few greys. You’d be signing up for a root every six weeks. Semi-permanent is the same price.", "col-semi-bd": "you want the grey gone completely. This will only blur it.", "col-gloss-bd": "you’re hoping to go lighter. Gloss adds tone and shine. It doesn’t lift.", "bal-half-bd": "you want an even blonde from the root down. That’s highlights.", "bal-bot-full-bd": "your hair is breaking. We’d look after that first and paint it later.", "bal-face-bd": "you want people to say you’ve gone blonde. They’ll say you look well.", "bal-tbar-bd": "you wear it up most days. The back will give you away.", "bal-hh-bd": "you can’t get in every six to eight weeks. The root shows sooner than you’d like.", "bal-fh-bd": "it’s your first time going lighter. Start with a half head and see if you like the upkeep.", "cut-restyle": "you’ve just had bad news. Come in, have the blowdry, and we’ll cut it in a fortnight if you still want to.", "tr-olaplex": "your hair’s only dry. The mask is €10.50.", "sty-bd-long": "it’s lashing and you’re walking home."};
  const WITH_CUT = {"col-gloss-bd": "col-gloss-cut", "col-semi-bd": "col-semi-cut", "col-tint-bd": "col-root-cut", "bal-amer-bd": "bal-amer-cut", "bal-half-bd": "bal-bot-half-cut", "bal-bot-full-bd": "bal-bot-full-cut", "bal-face-bd": "bal-face-cut", "bal-hh-bd": "bal-hh-cut", "bal-fh-bd": "bal-fh-cut", "bal-tbar-bd": "bal-tbar-cut"};
  const describe = x => { if (DESC[x.id]){ x.desc = DESC[x.id][0]; x.choose = DESC[x.id][1]; } if (SKIP[x.id]) x.skip = SKIP[x.id]; if (WITH_CUT[x.id]) x.withCut = WITH_CUT[x.id]; };
  SERVICES.forEach(describe);
  // "Known for" tags come only from credits on the salon's own posts. No credit, no tag.
  const KNOWN = {"emma-sophie": ["French gloss", "Balayage"], "emma": ["Balayage", "Toning"], "isolde": ["Honey blonde", "Summer balayage"], "katie": ["Copper", "Bronze balayage", "Gloss"], "tegan": ["Balayage", "Blowdries", "IHF Star Team 2026"]};
  const BIOS = {"emma-sophie":"Emma Sophie owns the place and runs the academy. In 2026 she judged at the IHF Championships, so she’s used to telling people the truth about hair, kindly, with a clipboard. Bring her the photo. If there’s a better version of it for you, she’ll have it.","emma":"The other Emma. Senior stylist, and the one behind the toned-down December balayage in the gallery. If you’re after soft and a bit deeper for winter, start there.","isolde":"Senior stylist. Have a look at the honey blonde in the gallery, dark at the root and golden by the ends. That’s one of Isolde’s.","louise":"Senior stylist. Ask for Louise by name when you book.","jen":"Jen is a senior stylist and the newest here, since November 2026. So her diary is worth a look if everyone else is full.","katie":"Senior stylist. The copper in the gallery is Katie’s, and so is the bronze. If you’ve been thinking about going warmer, that’s your woman.","philip":"Senior stylist. Ask for Philip by name when you book.","tegan":"Tegan made the Irish Hairdressers Federation Star Team for 2026. The bouncy golden balayage in the gallery is hers. So is the blowdry on Emma Sophie’s one, which tells you how things work around here."};
  const HERO_VARIANTS = [{"name": "A. Live now", "h1": "We teach colour. So we know when to say no.", "line": "Hair colour salon and academy on North Street, Swords. If a colour won’t suit you we’ll say so, and tell you what will.", "proofTitle": "We got to the final in 2024.", "proofLine": "Hair Salon Team of the Year, at the Professional Beauty and HJ Awards. We went on teaching, and in 2026 Emma Sophie was a judge at the IHF Championships.", "film": "Judge your colour at week eight.", "tryTitle": "Try it on before you ask us", "tryLede": "Add a photo and answer a few questions. You’ll see the colour on your own hair, what to book, what it costs, and anything we’d want to talk about first."}, {"name": "B. Talk you out of it", "h1": "We teach colour. We’ll also talk you out of it.", "line": "Hair colour salon and academy in Swords. Not all of it. Just the bit you’d be sorry about in March.", "proofTitle": "Finalists, Hair Salon Team of the Year 2024.", "proofLine": "At the Professional Beauty and HJ Awards. Somebody else won. The people who train here learn from the same team that got there.", "film": "Here’s what we’d talk you into.", "tryTitle": "Go on, show us what you want.", "tryLede": "Put it on your own photo first. If it’s a good idea you’ll know. If it isn’t, you’ve saved us the conversation."}, {"name": "C. Ask us for copper", "h1": "Ask us for copper. We might say no.", "line": "We teach colour in this room, on North Street in Swords. Whatever the answer is, you’ll get the reason with it.", "proofTitle": "We got as far as the final.", "proofLine": "Hair Salon Team of the Year 2024, at the Professional Beauty and HJ Awards. We didn’t win. Another team did, and fair play to them.", "film": "Four yeses, with prices.", "tryTitle": "Copper? Let’s see it.", "tryLede": "Add a photo, pick the shade and look at it on your own head. Then ask us."}, {"name": "D. Bring the photo", "h1": "Bring the photo. We’ll tell you if it’s you.", "line": "Hair colour salon and academy in Swords. We teach this, so you’ll get a straight answer and a better idea.", "proofTitle": "We’ve been judged on this.", "proofLine": "Finalists, Hair Salon Team of the Year 2024, Professional Beauty and HJ Awards. Another team took it home. So we know how it feels to hear the truth, and we’ll be nice about yours.", "film": "What’s in the photo, probably.", "tryTitle": "Start with your photo now.", "tryLede": "You don’t have to wait until you’re in the chair. Add a picture of your hair, tell us the look, and see how close it can get."}, {"name": "E. When to stop", "h1": "The best thing we teach is when to stop.", "line": "Salon Botanica, hair colour and an academy on North Street, Swords. It goes for your hair too.", "proofTitle": "A final, and then back to work.", "proofLine": "We were up for Hair Salon Team of the Year 2024 at the Professional Beauty and HJ Awards. We came home without it. Emma Sophie has since judged at the IHF Championships.", "film": "Enough colour, and no more.", "tryTitle": "Stop at the preview if you like.", "tryLede": "See the shade on your own hair and what it would take. Nothing’s booked until you say so."}, { h1: 'Swords’ award-finalist colour salon.', line: 'Sit down. What are we doing with it?' }, { h1: 'Hair colour salon on North Street, Swords', line: 'Balayage, highlights and French glossing.' }, { h1: 'Balayage and hair colour in Swords', line: 'Emma Sophie’s salon on North Street. Half head balayage from €149.99.' }, { h1: 'Salon Botanica, hairdressers in Swords', line: 'Colour is most of what we do. Open Tuesday to Saturday.' }];
  const ALL_CATS = ['colour', 'balayage', 'cutting', 'styling', 'treatments'];
  // Team names and roles from the owner's brief. Specialities are generic and marked "to confirm".
  // Working days are a SAMPLE rota (the salon's real rota is not known) so the calendar shows variety.
  const ST = (id, name, role, off, cats, spec, order) => ({ id, name, role, off, cats, specialities: spec, photo: '', bio: '', active: true, order });
  const STAFF = [
    Object.assign(ST('emma-sophie', 'Emma Sophie', 'Owner', [], ALL_CATS, ['Bespoke colour', 'Balayage', 'Colour correction'], 1), { photo: 'assets/media/staff/emma-sophie.jpg' }),
    ST('emma', 'Emma', 'Senior Stylist', ['wed'], ALL_CATS, ['Balayage', 'Blonding', 'Cutting'], 2),
    ST('isolde', 'Isolde', 'Senior Stylist', ['tue'], ALL_CATS, ['Colour', 'Glossing', 'Lived-in blonde'], 3),
    Object.assign(ST('lou', 'Lou', 'Senior Stylist', ['thu'], ALL_CATS, ['Precision cutting', 'Restyles'], 4), { active: false }),   // to confirm with the salon
    ST('louise', 'Louise', 'Senior Stylist', ['sat'], ALL_CATS, ['Highlights', 'Face framing'], 5),
    Object.assign(ST('jen', 'Jen', 'Senior Stylist', ['fri'], ALL_CATS, ['Upstyles', 'Occasion hair'], 6), { photo: 'assets/media/staff/jen.jpg' }),
    ST('katie', 'Katie', 'Senior Stylist', ['wed'], ALL_CATS, ['Curly hair', 'Blowdries'], 7),
    ST('philip', 'Philip', 'Senior Stylist', ['tue'], ALL_CATS, ['Cutting', 'Colour'], 8),
    ST('tegan', 'Tegan', 'Junior Stylist', ['thu'], ALL_CATS, ['Blowdries', 'GHD curls', 'Treatments'], 9)
  ];
  STAFF.forEach(x => { x.bio = BIOS[x.id] || ''; if (KNOWN[x.id]){ x.specialities = KNOWN[x.id].slice(); x.specialitiesConfirmed = true; } });
  const COURSES = [
    { id: 'in-salon', no: '01', title: 'In-salon training', kind: 'Training', format: 'On the salon floor, beside working stylists', length: 'Ongoing, by arrangement',
      summary: 'You work beside the stylists, watch how they talk to a client, then have a go yourself. It starts with washing and drying. Colour comes when you’re ready for it.',
      who: 'New stylists, and anyone coming back after a few years out.', covers: ['Consultation and client care', 'Shampoo, blowdry and finishing', 'Colour application under supervision', 'Salon routine and hygiene'] },
    { id: 'college', no: '02', title: 'College courses', kind: 'Course', format: 'Structured course, salon-based practicals', length: 'Course length on request',
      summary: 'The full grounding: cutting, colour theory and styling, in order, with practicals in the salon.',
      who: 'People starting from scratch.', covers: ['Cutting foundations', 'Colour theory', 'Styling and upstyles', 'Assessments on live models'] },
    { id: 'short', no: '03', title: 'Short courses & workshops', kind: 'Workshop', format: 'One focused skill per session', length: 'Half or full day, on request',
      summary: 'One skill per session. Come in with a gap, balayage or upstyles for example, and work on just that.',
      who: 'Stylists already working who want one more thing on their list.', covers: ['Balayage and freehand painting', 'Glossing and toning', 'Occasion upstyles', 'Blowdry and GHD finishing'] },
    { id: 'apprenticeship', no: '04', title: 'Apprenticeship', kind: 'Apprenticeship', format: 'Earn while you learn, with @hairdressingapprenticeship.ie', length: 'Intake dates on request',
      summary: 'A paid job in a salon while you train. The national hairdressing apprenticeship takes at least three years, four days in five at work and the rest in college, and leads to a QQI Level 6.',
      who: 'School leavers, and people who’ve had enough of the office.', covers: ['Paid work in a busy salon', 'College days with the apprenticeship programme', 'Mentoring from senior stylists'] },
    { id: 'competitions', no: '05', title: 'Competitions prep', kind: 'Coaching', format: 'Coaching for hair competitions', length: 'Before each competition',
      summary: 'Picking a look, finding a model and practising against the clock, before you stand in front of a judge. Emma Sophie has been one.',
      who: 'Anyone with an entry form and a model.', covers: ['Choosing a look and a model', 'Practice sessions and timing', 'Photography and presentation'] }
  ];

  // Days the salon is shut on top of the weekly closed days. To confirm with the salon; edit here or through saveSettings({ closures }).
  // 23 to 29 Dec: the salon's own notice "Closed Wed 23 Dec, reopen Wed 30 Dec" (assets/media/demo-content/info-christmas-hours-2026.jpg).
  const CLOSURES = [
    { date: '2026-12-23', label: 'Christmas break' },
    { date: '2026-12-24', label: 'Christmas break' },
    { date: '2026-12-25', label: 'Christmas Day' },
    { date: '2026-12-26', label: "St Stephen's Day" },
    { date: '2026-12-27', label: 'Christmas break' },
    { date: '2026-12-28', label: 'Christmas break' },
    { date: '2026-12-29', label: 'Christmas break' },
    { date: '2027-01-01', label: "New Year's Day" }
  ];
  const closureFor = (settings, date) => ((settings && settings.closures) || []).find(c => c && c.date === date) || null;
  // Gallery: the owner adds items later (kind 'before-after' needs both photos). These seeds are empty frames, not client results.
  const GALLERY = [
    { id: 'g-ph-1', kind: 'placeholder', title: 'Balayage', stylistId: '', serviceId: 'bal-half-bd', hairType: '', before: '', after: '', source: '', sourceUrl: '', order: 1 },
    { id: 'g-ph-2', kind: 'placeholder', title: 'French glossing', stylistId: '', serviceId: 'col-gloss-bd', hairType: '', before: '', after: '', source: '', sourceUrl: '', order: 2 },
    { id: 'g-ph-3', kind: 'placeholder', title: 'Occasion upstyle', stylistId: '', serviceId: 'sty-upstyle', hairType: '', before: '', after: '', source: '', sourceUrl: '', order: 3 }
  ];
  // "23 to 29 December, 1 January"
  const closedText = dates => { const d = [...dates].sort(), f = (x, o) => parseISO(x).toLocaleDateString('en-IE', o), out = [];
    for (let i = 0; i < d.length; i++){ let j = i; while (d[j + 1] === addDays(d[j], 1)) j++;
      out.push(j === i ? f(d[i], { day: 'numeric', month: 'long' }) : (d[i].slice(0, 7) === d[j].slice(0, 7) ? f(d[i], { day: 'numeric' }) : f(d[i], { day: 'numeric', month: 'long' })) + ' to ' + f(d[j], { day: 'numeric', month: 'long' })); i = j; }
    return out.join(', '); };
  const POLICY = 'Can’t make it? Ring us on 01 559 0783 as early as you can and we’ll move it.';

  /* ---------------- seed: fictional sample data ---------------- */
  function rng(seed){ let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const CLIENT_NAMES = ['Aoife Byrne', 'Ciara Murphy', 'Niamh Kelly', "Sinéad O'Brien", 'Orla Walsh', 'Róisín Ryan', 'Gráinne Doyle', 'Clodagh McCarthy', 'Saoirse Nolan', 'Méabh Kennedy', 'Siobhán Lynch', 'Aisling Brennan', 'Deirdre Quinn', 'Fiona Gallagher', 'Emer Fitzgerald', 'Laura Healy', 'Rachel Moran', 'Sarah Dunne', 'Hannah Keane', 'Chloe Farrell', 'Eimear Daly', 'Caoimhe Burke', 'Sorcha Byrne', 'Tara Hughes', 'Leah Carroll', 'Megan Reilly', 'Amy Doherty', 'Jessica Power', 'Lisa Hayes', 'Grace Maguire', 'Conor Walsh', 'Seán Kavanagh', 'Darragh Flynn', 'Cian Murray', 'Eoin Nolan', 'Ellen Foley', 'Kate Whelan', 'Zoe Barry'];

  function seed(){
    const r = rng(20261219);
    const pick = a => a[Math.floor(r() * a.length)];
    const t = today();
    const clients = CLIENT_NAMES.map((n, i) => {
      const [first, ...rest] = n.split(' ');
      const slug = (first[0] + rest.join('')).toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
      return { id: 'c' + (i + 1), name: n, phone: '087 000 0' + pad(i + 10).slice(-3).padStart(3, '0'), email: slug + '@example.com', notes: i % 5 === 0 ? 'Prefers a quiet appointment. Patch test on file (sample note).' : (i % 7 === 0 ? 'Sensitive scalp, use the ammonia-free option (sample note).' : ''), marketing: r() > 0.4, created: addDays(t, -200 + i * 3), sample: true };
    });
    const bookable = SERVICES.filter(s => s.bookable && s.price != null);
    const bookings = [];
    for (let off = -21; off <= 21; off++){
      const date = addDays(t, off), dk = dayKey(date), sh = SALON_HOURS[dk];
      if (!sh || CLOSURES.some(c => c.date === date)) continue;
      STAFF.forEach(st => {
        if (st.active === false || st.off.includes(dk)) return;
        let m = toMin(sh[0]) + (r() < 0.5 ? 0 : 30);
        const end = toMin(sh[1]);
        const fill = off < 0 ? 0.78 : off < 7 ? 0.62 : 0.32;
        while (m < end - 30){
          const opts = bookable.filter(s => st.cats.includes(s.cat) && m + s.duration <= end);
          if (!opts.length) break;
          const svc = pick(opts);
          if (r() < fill){
            const cl = pick(clients);
            let status = 'booked';
            if (off < 0) status = r() < 0.06 ? 'no-show' : 'done';
            bookings.push({ id: uid('b'), date, start: toTime(m), duration: svc.duration, staffId: st.id, serviceId: svc.id, clientId: cl.id, status, price: svc.price, notes: '', source: r() < 0.55 ? 'online' : 'phone', created: addDays(date, -Math.floor(r() * 20) - 1), sample: true });
            m += svc.duration + (r() < 0.5 ? 0 : 15);
          } else m += 30;
        }
      });
    }
    // today: earlier appointments have already arrived or finished
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    bookings.filter(b => b.date === t).forEach(b => { const s = toMin(b.start); if (s + b.duration <= nowMin) b.status = 'done'; else if (s <= nowMin) b.status = 'arrived'; });

    const sessions = [];
    const nextOpen = (s) => { let d = s; for (let i = 0; i < 7; i++){ if (SALON_HOURS[dayKey(d)] && dayKey(d) !== 'sat' && !CLOSURES.some(c => c.date === d)) return d; d = addDays(d, 1); } return d; };
    const plan = { 'in-salon': [9, 30, 51], college: [23, 79], short: [12, 26, 40, 61], apprenticeship: [44], competitions: [33, 68] };
    const seats = { 'in-salon': 6, college: 14, short: 8, apprenticeship: 4, competitions: 6 };
    Object.keys(plan).forEach(cid => plan[cid].forEach((o, k) => {
      const d = nextOpen(addDays(t, o));
      const titles = { short: ['Balayage & freehand', 'Glossing & toning', 'Occasion upstyles', 'Blowdry & GHD finishing'] };
      sessions.push({ id: uid('s'), courseId: cid, title: (titles[cid] || [])[k] || '', date: d, start: '10:00', end: cid === 'short' ? '14:00' : '17:00', seats: seats[cid], sampleDate: true });
    }));
    const enrolments = [
      { id: uid('e'), sessionId: sessions[3].id, name: 'Aisling Brennan', email: 'aisling.b@example.com', phone: '087 000 0201', level: 'Qualified stylist', message: 'Keen on freehand painting.', status: 'confirmed', created: addDays(t, -6), sample: true },
      { id: uid('e'), sessionId: sessions[3].id, name: 'Tara Hughes', email: 'tara.h@example.com', phone: '087 000 0202', level: 'Second-year student', message: '', status: 'pending', created: addDays(t, -2), sample: true },
      { id: uid('e'), sessionId: sessions[0].id, name: 'Megan Reilly', email: 'megan.r@example.com', phone: '087 000 0203', level: 'Beginner', message: 'Returning to hairdressing after a break.', status: 'pending', created: addDays(t, -1), sample: true }
    ];
    const models = [
      { id: uid('m'), name: 'Leah Carroll', email: 'leah.c@example.com', phone: '087 000 0301', hairType: 'Fine, straight', length: 'Shoulder', wants: 'Soft balayage', days: ['tue', 'wed'], photo: '', status: 'pending', created: addDays(t, -3), sample: true },
      { id: uid('m'), name: 'Zoe Barry', email: 'zoe.b@example.com', phone: '087 000 0302', hairType: 'Thick, wavy', length: 'Long', wants: 'Cut and blowdry', days: ['thu', 'fri'], photo: '', status: 'pending', created: addDays(t, -1), sample: true },
      { id: uid('m'), name: 'Kate Whelan', email: 'kate.w@example.com', phone: '087 000 0303', hairType: 'Curly', length: 'Medium', wants: 'Curly cut', days: ['wed'], photo: '', status: 'approved', created: addDays(t, -9), sample: true }
    ];
    const vouchers = [
      { id: uid('v'), code: 'BOT-XMAS-7K2Q', amount: 50, status: 'active', note: 'Sample code', created: addDays(t, -12), sample: true },
      { id: uid('v'), code: 'BOT-GIFT-4MZP', amount: 100, status: 'active', note: 'Sample code', created: addDays(t, -30), sample: true },
      { id: uid('v'), code: 'BOT-GIFT-9TQA', amount: 75, status: 'redeemed', note: 'Sample code', created: addDays(t, -60), sample: true }
    ];
    const timeOff = [{ id: uid('t'), staffId: 'katie', from: addDays(t, 16), to: addDays(t, 20), reason: 'Holiday (sample)' }];
    return {
      version: VERSION, seeded: t,
      staff: STAFF.map(s => {
        const hours = {}; Object.keys(SALON_HOURS).forEach(d => { hours[d] = SALON_HOURS[d] && !s.off.includes(d) ? SALON_HOURS[d].slice() : null; });
        const o = Object.assign({}, s, { hours }); delete o.off; return o;
      }),
      categories: CATS, services: SERVICES, courses: COURSES, sessions, enrolments, models, clients, bookings, timeOff, vouchers, gallery: JSON.parse(JSON.stringify(GALLERY)),
      settings: {
        salonHours: JSON.parse(JSON.stringify(SALON_HOURS)),
        slotStep: 15,
        closures: JSON.parse(JSON.stringify(CLOSURES)),
        whatsapp: '',        // business WhatsApp number; the floating button stays hidden while empty
        demoContent: true,   // false hides all trial content from Google and social at once
        demoMedia: {},       // per item: { removed, approved, file }
        louChecked: true,
        demoHideFaces: false,
        copyV: 3,
        showHold: false,   // true shows lines that state a policy the salon has not agreed yet
        proof: { clients: '', returning: '' },   // the salon's own figures; hidden while empty, never estimated
        heroVariants: HERO_VARIANTS, // opening texts to choose from in the website editor
        season: 'auto',
        offers: {
          xmas: { on: true, title: 'Hair for the thirtieth, and thirty-first.', text: 'We’re closed from Wednesday 23 to Tuesday 29 December. Back on Wednesday 30, and open New Year’s Eve for anyone going out.' },
          newyear: { on: true, title: 'January, and your roots.', text: 'December’s colour starts to show around now. A root touch-up is from €109.99 with a cut, and French glossing is from €124.99.' }
        },
        reminders: {
          r24: { on: true, channel: 'email', text: 'Hi {first}, a reminder of your {service} with {stylist} at Salon Botanica tomorrow at {time}. Need to change it? Call 01 559 0783.' },
          r2: { on: false, channel: 'sms', text: 'Hi {first}, see you at {time} today at Salon Botanica, North St, Swords.' }
        },
        deposit: { on: false, percent: 20 },
        cancellation: POLICY,
        servicesEdited: false
      }
    };
  }

  /* ---------------- DEMO adapter (localStorage) ---------------- */
  function DemoAdapter(){
    let db = null;
    const load = () => {
      if (db) return db;
      try { const raw = localStorage.getItem(KEY); if (raw){ const d = JSON.parse(raw); if (d.version === VERSION) db = d; } } catch (e) {}
      if (!db){ db = seed(); fillSaturdays(db); save(); }
      else if (upgrade(db)) save();
      return db;
    };
    const save = () => {
      try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
      catch (e) { console.warn('Demo storage full', e); return false; }
    };
    const clone = v => JSON.parse(JSON.stringify(v));
    // Demo only: the next open Saturday and the three before it are full, so the full-day alert has something to show. Sample bookings, nothing else is touched.
  function fillSaturdays(d){
    const t = today(), s = d.settings, sats = [];
    for (let i = 1; i <= 14 && !sats.length; i++){ const x = addDays(t, i); if (dayKey(x) === 'sat' && s.salonHours.sat && !closureFor(s, x)) sats.push(x); }
    for (let i = 1, n = 0; i <= 28 && n < 3; i++){ const x = addDays(t, -i); if (dayKey(x) === 'sat' && !closureFor(s, x)){ sats.push(x); n++; } }
    let k = 0;
    sats.forEach(date => d.staff.filter(x => x.active !== false && x.hours && x.hours.sat).forEach(st => {
      if ((d.timeOff || []).some(x => x.staffId === st.id && date >= x.from && date <= x.to)) return;
      const menu = d.services.filter(x => x.active !== false && x.bookable && x.price != null && st.cats.includes(x.cat)).sort((a, b) => b.duration - a.duration);
      const z = Math.min(toMin(st.hours.sat[1]), toMin(s.salonHours.sat[1])); let m = Math.max(toMin(st.hours.sat[0]), toMin(s.salonHours.sat[0]));
      const put = to => { for (;;){ const fit = menu.filter(x => x.duration <= Math.min(to - m, 120)); if (!fit.length) break; const sv = fit[k % Math.min(3, fit.length)], cl = d.clients[(k * 7) % d.clients.length]; k++;
        d.bookings.push({ id: uid('b'), date, start: toTime(m), duration: sv.duration, staffId: st.id, serviceId: sv.id, clientId: cl.id, status: date < t ? 'done' : 'booked', price: sv.price, notes: '', source: k % 2 ? 'online' : 'phone', created: addDays(date, -(k % 12) - 1), sample: true }); m += sv.duration; } };
      d.bookings.filter(b => b.date === date && b.staffId === st.id && b.status !== 'cancelled').sort((a, b) => toMin(a.start) - toMin(b.start)).forEach(b => { put(toMin(b.start)); m = Math.max(m, toMin(b.start) + b.duration); });
      put(z);
    }));
    s.demoFull = 1;
  }
    // Bring a stored demo database up to date without wiping what the visitor has done.
    function upgrade(d){
      const s = d.settings; let changed = false;
      const set = (o, k, v) => { if (o[k] === undefined){ o[k] = v; changed = true; } };
      if (!s.closures){ s.closures = clone(CLOSURES); d.bookings = (d.bookings || []).filter(b => !(b.sample && closureFor(s, b.date))); changed = true; }
      const lou = (d.staff || []).find(x => x.id === 'lou'); if (lou && !s.louChecked){ lou.active = false; s.louChecked = true; d.bookings = (d.bookings || []).filter(b => !(b.sample && b.staffId === 'lou')); changed = true; }
      if (s.copyV !== 3){ changed = true; s.heroVariants = HERO_VARIANTS;   // v21: skip lines, cut pairs, known-for tags, the owner's new line, full opening texts
        (d.services || []).forEach(describe);
        (d.staff || []).forEach(x => { if (KNOWN[x.id] && !x.specialitiesConfirmed){ x.specialities = KNOWN[x.id].slice(); x.specialitiesConfirmed = true; } if (x.id === 'emma-sophie' && (!x.bio || /^Emma Sophie owns the place\. In 2026 she was also/.test(x.bio))) x.bio = BIOS[x.id]; }); }
      if (s.copyV !== 2 && s.copyV !== 3){ s.heroVariants = HERO_VARIANTS; s.cancellation = POLICY; if (s.offers) s.offers = seed().settings.offers;
        (d.staff || []).forEach(x => { if (!x.bio && BIOS[x.id]) x.bio = BIOS[x.id]; if (x.id === 'tegan' && !x.cats.includes('colour')) x.cats = ALL_CATS.slice(); });
        d.courses = clone(COURSES); }
      s.copyV = 3;
      set(s, 'whatsapp', ''); set(s, 'demoContent', true); set(s, 'demoMedia', {}); set(s, 'demoHideFaces', false); if (CLOSURES.some(c => !closureFor(s, c.date))){ s.closures = s.closures.concat(CLOSURES.filter(c => !closureFor(s, c.date))); d.bookings = (d.bookings || []).filter(b => !(b.sample && closureFor(s, b.date))); changed = true; } set(d, 'gallery', clone(GALLERY));
      if (/Sample wording/.test(s.cancellation || '')){ s.cancellation = POLICY; changed = true; }
      (d.services || []).forEach(x => { if (x.id === 'ad-gloss' && x.name === 'Gloss'){ x.name = 'Gloss (added to a colour)'; changed = true; } });
      (d.courses || []).forEach(c => { if (/\(to confirm\)/.test(c.length || '')){ c.length = 'Half or full day, on request'; changed = true; } });
      if (!s.demoFull && (d.bookings || []).some(b => b.sample)){ fillSaturdays(d); changed = true; }
      return changed;
    }
    const P = v => Promise.resolve(clone(v));
    return {
      mode: 'demo',
      list(table){ return P(load()[table] || []); },
      get(table, id){ return P((load()[table] || []).find(r => r.id === id) || null); },
      insert(table, row){ const d = load(); row = Object.assign({ id: uid(table[0]) }, row); (d[table] = d[table] || []).push(row); if (!save()) { d[table].pop(); return Promise.reject(new Error('Storage is full. Try a smaller photo.')); } return P(row); },
      update(table, id, patch){ const d = load(); const r = (d[table] || []).find(x => x.id === id); if (!r) return Promise.reject(new Error('Not found')); const before = clone(r); Object.assign(r, patch); if (!save()){ Object.assign(r, before); return Promise.reject(new Error('Storage is full. Try a smaller photo.')); } return P(r); },
      remove(table, id){ const d = load(); d[table] = (d[table] || []).filter(r => r.id !== id); save(); return P(true); },
      settings(){ return P(load().settings); },
      saveSettings(patch){ const d = load(); d.settings = Object.assign(d.settings, patch); save(); return P(d.settings); },
      snapshot(){ return P(load()); },
      reset(){ db = seed(); fillSaturdays(db); save(); return P(true); },
      // another tab may have booked since we last read: take the stored copy (keeps what we have if storage cannot be read)
      refresh(){ try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.version === VERSION) db = d; } catch (e) {} }
    };
  }

  /* ---------------- SUPABASE adapter ---------------- */
  // Same method names. Column names are snake_case in Postgres; map() converts both ways.
  function SupabaseAdapter(cfg){
    if (!window.supabase || !window.supabase.createClient) throw new Error('supabase-js not loaded');
    const sb = window.supabase.createClient(cfg.url, cfg.anonKey);
    const TABLE = { staff: 'staff', services: 'services', categories: 'service_categories', courses: 'courses', sessions: 'course_sessions', enrolments: 'enrolments', models: 'model_applications', clients: 'clients', bookings: 'bookings', timeOff: 'time_off', vouchers: 'vouchers', gallery: 'gallery' };
    const snake = s => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
    const camel = s => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    const map = (o, f) => { if (Array.isArray(o)) return o.map(x => map(x, f)); if (!o || typeof o !== 'object') return o; const r = {}; Object.keys(o).forEach(k => r[f(k)] = o[k]); return r; };
    const out = ({ data, error }) => { if (error) throw error; return map(data, camel); };
    return {
      mode: 'supabase', client: sb,
      // visitors may read the dates of time off, never the reason (column grant in schema.sql)
      async list(t){ const cols = t === 'timeOff' && !(await sb.auth.getSession()).data.session ? 'id,staff_id,from,to' : '*'; return out(await sb.from(TABLE[t]).select(cols)); },
      async get(t, id){ return out(await sb.from(TABLE[t]).select('*').eq('id', id).maybeSingle()); },
      async insert(t, row){
        // Public pages write through RPCs so clients never get raw table access.
        if (t === 'bookings' && !(await sb.auth.getSession()).data.session) return out(await sb.rpc('create_booking', { p: map(row, snake) }));
        if (t === 'enrolments' && !(await sb.auth.getSession()).data.session) return out(await sb.rpc('create_enrolment', { p: map(row, snake) }));
        return out(await sb.from(TABLE[t]).insert(map(row, snake)).select().single());
      },
      async update(t, id, patch){ return out(await sb.from(TABLE[t]).update(map(patch, snake)).eq('id', id).select().single()); },
      async remove(t, id){ out(await sb.from(TABLE[t]).delete().eq('id', id)); return true; },
      async settings(){ const r = out(await sb.from('settings').select('value').eq('key', 'salon').maybeSingle()); return r ? r.value : {}; },
      async saveSettings(patch){ const cur = await this.settings(); const v = Object.assign(cur, patch); out(await sb.from('settings').upsert({ key: 'salon', value: v })); return v; },
      // Public visitors only see busy intervals (no names) through the busy_slots() function.
      async busy(from, to){ return out(await sb.rpc('busy_slots', { p_from: from, p_to: to })); },
      async snapshot(){ const keys = Object.keys(TABLE); const vals = await Promise.all(keys.map(k => this.list(k).catch(() => []))); const o = {}; keys.forEach((k, i) => o[k] = vals[i]); o.settings = await this.settings(); return o; },
      async reset(){ throw new Error('Reset is only available in demo mode'); }
    };
  }

  const cfg = window.SB_CONFIG || { mode: 'demo' };
  let A;
  try { A = cfg.mode === 'supabase' ? SupabaseAdapter(cfg) : DemoAdapter(); }
  catch (e) { console.warn('Falling back to demo data:', e.message); A = DemoAdapter(); }

  /* ---------------- domain logic shared by both adapters ---------------- */
  function staffDayHours(st, settings, date, timeOff){
    const dk = dayKey(date);
    const salon = settings.salonHours[dk];
    const own = st.hours && st.hours[dk];
    if (!salon || !own || st.active === false || closureFor(settings, date)) return null;
    if ((timeOff || []).some(t => t.staffId === st.id && date >= t.from && date <= t.to)) return null;
    const s = Math.max(toMin(salon[0]), toMin(own[0])), e = Math.min(toMin(salon[1]), toMin(own[1]));
    return e > s ? [s, e] : null;
  }
  const live = b => b.status !== 'cancelled' && b.status !== 'no-show';
  const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;

  /* ---------------- booking: availability ---------------- */
  const NOTICE = 60; // an online booking today needs this many minutes' notice
  const clock = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const does = (st, svc) => st.active !== false && st.cats.includes(svc.cat);
  const byOrder = (a, b) => (a.order || 0) - (b.order || 0);

  // One stylist, one day. state: free | closed | off | full | short (no gap long enough) | long (longer than the working day) | late (too late today)
  function personDay(st, svc, date, c){
    const salonShut = !c.settings.salonHours[dayKey(date)] || !!closureFor(c.settings, date);
    if (salonShut || date < today()) return { state: 'closed', times: [] };
    const h = staffDayHours(st, c.settings, date, c.timeOff); if (!h) return { state: 'off', times: [] };
    const dur = Math.max(svc.duration, 15), step = c.settings.slotStep || 15;
    const first = date === today() ? clock() + NOTICE : 0;
    const busy = c.bookings.filter(b => b.date === date && b.staffId === st.id && live(b) && b.id !== c.ignoreId).map(b => [toMin(b.start), toMin(b.start) + b.duration]);
    const free = (m, len) => !busy.some(([a, z]) => overlaps(m, m + len, a, z));
    const times = [];
    for (let m = h[0]; m + dur <= h[1]; m += step) if (m >= first && free(m, dur)) times.push(toTime(m));
    if (times.length) return { state: 'free', times };
    if (dur > h[1] - h[0]) return { state: 'long', times };
    if (h[1] - dur < first) return { state: 'late', times };
    for (let m = h[0]; m + 15 <= h[1]; m += step) if (m >= first && free(m, 15)) return { state: 'short', times };
    return { state: 'full', times };
  }
  const groupSlots = list => { const slots = new Map(); list.forEach(([id, times]) => times.forEach(t => { if (!slots.has(t)) slots.set(t, []); slots.get(t).push(id); })); return [...slots.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([time, staff]) => ({ time, staff })); };

  async function diaryData(from, to){
    if (A.refresh) A.refresh();
    const [staff, services, bookings, settings, timeOff] = await Promise.all([A.list('staff'), A.list('services'), A.busy ? A.busy(from, to) : A.list('bookings'), A.settings(), A.list('timeOff')]);
    return { staff: staff.slice().sort(byOrder), services, bookings, settings, timeOff };
  }

  // Free start times for one service on one date. staffId may be 'any'.
  async function availability(serviceId, staffId, date, opts){
    const c = await diaryData(date, date);
    c.ignoreId = (opts || {}).ignoreId;
    const svc = c.services.find(s => s.id === serviceId);
    if (!svc) return [];
    return groupSlots(c.staff.filter(s => does(s, svc) && (staffId === 'any' || s.id === staffId)).map(s => [s.id, personDay(s, svc, date, c).times]));
  }

  // The same rules read once, so the booking page can ask about many days without reloading. No client names leave this function.
  async function diary(serviceId, days){
    const c = await diaryData(today(), addDays(today(), days || 42));
    const svc = c.services.find(s => s.id === serviceId);
    const people = svc ? c.staff.filter(s => does(s, svc)) : [];
    function day(staffId, date){
      if (!svc) return { state: 'none', times: [] };
      const open = c.settings.salonHours[dayKey(date)] && !closureFor(c.settings, date) && date >= today();
      if (!open) return { state: 'closed', times: [] };
      if (staffId !== 'any'){ const p = people.find(s => s.id === staffId); return p ? personDay(p, svc, date, c) : { state: 'none', times: [] }; }
      if (!people.length) return { state: 'none', times: [] };
      const all = people.map(p => [p.id, personDay(p, svc, date, c)]);
      const slots = groupSlots(all.map(([id, r]) => [id, r.times]));
      if (slots.length) return { state: 'free', times: slots.map(s => s.time) };
      const seen = all.map(x => x[1].state).filter(s => s !== 'off');
      return { state: !seen.length ? 'off' : ['late', 'short', 'full', 'long'].find(s => seen.includes(s)), times: [] };
    }
    return { service: svc || null, people, day };
  }

  // "Any": the stylist with the fewest minutes booked that day, then fewest bookings, then list order.
  async function fairest(ids, date){
    const [staff, rows] = await Promise.all([A.list('staff'), A.busy ? A.busy(date, date) : A.list('bookings')]);
    const load = id => rows.filter(b => b.date === date && b.staffId === id && live(b)).reduce((t, b) => [t[0] + b.duration, t[1] + 1], [0, 0]);
    const order = id => (staff.find(s => s.id === id) || {}).order || 0;
    return ids.slice().sort((a, b) => { const x = load(a), y = load(b); return x[0] - y[0] || x[1] - y[1] || order(a) - order(b); })[0];
  }

  async function findClient(name, email, phone){
    const clients = await A.list('clients');
    const e = (email || '').trim().toLowerCase(), p = (phone || '').replace(/\D/g, '');
    return clients.find(c => (e && c.email && c.email.toLowerCase() === e) || (p && c.phone && c.phone.replace(/\D/g, '') === p)) || null;
  }

  const taken = msg => Object.assign(new Error(msg || 'Somebody just took that time. Pick another one and carry on.'), { code: 'taken' });
  async function makeBooking(b){
    if (A.refresh) A.refresh();
    const svc = await A.get('services', b.serviceId);
    if (!svc) throw new Error('Unknown service');
    // A.availability, not the local function: modules that need a longer gap (offers with extras) wrap it
    const free = await A.availability(b.serviceId, b.staffId, b.date, { ignoreId: b.id });
    const slot = free.find(s => s.time === b.start);
    if (!slot && !b.force) throw taken();
    const any = b.staffId === 'any';
    let staffId = any ? (slot ? await fairest(slot.staff, b.date) : null) : b.staffId;
    // Live: the create_booking() database function re-checks under a lock, picks the stylist for 'any' and upserts the client (anon has no table access).
    if (A.mode === 'supabase'){
      if (any && !(await A.client.auth.getSession()).data.session) staffId = 'any';
      try {
        const r = await A.insert('bookings', { date: b.date, start: b.start, staffId, serviceId: svc.id, name: b.name, phone: b.phone || '', email: b.email || '', notes: b.notes || '', voucher: b.voucher || '', marketing: !!b.marketing, anyStylist: any });
        if (r && r.start) r.start = r.start.slice(0, 5);
        return r;
      } catch (e) { if (/just been taken|bookings_no_overlap|Outside working hours|off that day|salon is closed|notice/i.test(e.message || '')) throw taken(); throw e; }
    }
    let client = b.clientId ? await A.get('clients', b.clientId) : await findClient(b.name, b.email, b.phone);
    if (!client) client = await A.insert('clients', { name: b.name, phone: b.phone || '', email: b.email || '', notes: '', marketing: !!b.marketing, created: today() });
    const row = { date: b.date, start: b.start, duration: svc.duration, staffId, serviceId: svc.id, clientId: client.id, status: 'booked', price: svc.price, notes: b.notes || '', source: b.source || 'online', voucher: b.voucher || '', created: today(), anyStylist: any };
    return A.insert('bookings', row);
  }
  // Bookings are made one at a time (across tabs too where the browser has locks), and the same request sent twice books once.
  let queue = Promise.resolve();
  const inFlight = new Map();
  function createBooking(b){
    const key = JSON.stringify([b.date, b.start, b.serviceId, b.staffId, b.name, b.email, b.phone]);
    if (inFlight.has(key)) return inFlight.get(key);
    const run = () => navigator.locks ? navigator.locks.request('sb-booking', () => makeBooking(b)) : makeBooking(b);
    const p = queue.then(run);
    queue = p.catch(() => {});
    inFlight.set(key, p);
    const done = () => inFlight.delete(key); p.then(done, done);
    return p;
  }

  /* ---------------- booking: waitlist ---------------- */
  // Writes to the owner's waitlist in assets/mod-crm.js (same store, same shape). Nothing is sent.
  async function joinWaitlist(w){
    const CRM = window.BotanicaCRM;
    if (A.mode !== 'demo' || !CRM) throw new Error('Ring us on 01 559 0783 and we’ll put you on the list.');
    await CRM.ready();
    if (A.refresh) A.refresh();
    const svc = await A.get('services', w.serviceId);
    if (!svc) throw new Error('Unknown service');
    let client = await findClient(w.name, w.email, w.phone);
    if (!client) client = await A.insert('clients', { name: w.name, phone: w.phone || '', email: w.email || '', notes: '', marketing: false, created: today() });
    const fail = () => new Error('We couldn’t save that here. Ring us on 01 559 0783.');
    let store; try { store = JSON.parse(localStorage.getItem('botanica.crm.v1')); } catch (e) {}
    if (!store || store.version !== 1 || !Array.isArray(store.waitlist)) throw fail();
    const staffId = w.staffId || 'any';
    let entry = store.waitlist.find(x => x.clientId === client.id && x.from === w.date && x.to === w.date && x.serviceId === svc.id && x.staffId === staffId && x.status === 'waiting');
    if (!entry){
      entry = { id: uid('w'), clientId: client.id, cat: svc.cat, serviceId: svc.id, staffId, from: w.date, to: w.date, created: new Date().toISOString().slice(0, 19), status: 'waiting' };
      store.waitlist.push(entry);
      try { localStorage.setItem('botanica.crm.v1', JSON.stringify(store)); } catch (e) { throw fail(); }
    }
    return entry;
  }

  async function seatsLeft(sessionId){
    const [s, en] = await Promise.all([A.get('sessions', sessionId), A.list('enrolments')]);
    if (!s) return 0;
    return Math.max(0, s.seats - en.filter(e => e.sessionId === sessionId && e.status !== 'declined' && e.status !== 'cancelled').length);
  }

  if (A.refresh) window.addEventListener('storage', e => { if (e.key === KEY) A.refresh(); });

  /* ---------------- portraits (monogram frames until real headshots arrive) ---------------- */
  const initials = n => n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  function portrait(st, opts){
    opts = opts || {};
    const cls = 'portrait' + (opts.size ? ' portrait--' + opts.size : '') + (st.photo ? ' has-photo' : '');
    const cap = opts.caption === false ? '' : `<span class="portrait-cap"><span class="pc-name">${esc(st.name)}</span>${opts.role === false ? '' : `<span class="pc-role">${esc(st.role)}</span>`}</span>`;
    const inner = st.photo
      ? `<img src="${st.photo}" alt="${esc(opts.alt != null ? opts.alt : 'Portrait of ' + st.name)}" loading="lazy" decoding="async">`
      : `<span class="portrait-mono" aria-hidden="true"><span class="pm-leaf"></span><span class="pm-init">${esc(initials(st.name))}</span></span>${opts.alt === '' ? '' : `<span class="sr">${esc(st.name)}, portrait to come</span>`}`;
    return `<span class="${cls}" data-staff="${esc(st.id)}">${inner}<span class="portrait-grain" aria-hidden="true"></span><span class="portrait-rule" aria-hidden="true"></span>${cap}</span>`;
  }

  /* ---------------- calendar file (.ics) ---------------- */
  function ics(o){
    const dt = (d, t) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
    const endT = toTime(toMin(o.start) + Math.max(o.duration, 15));
    const escI = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Salon Botanica demo//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Dublin', 'BEGIN:STANDARD', 'DTSTART:19701025T020000', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:19700329T010000', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0100', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT', 'END:VTIMEZONE',
      'BEGIN:VEVENT', 'UID:' + o.id + '@salonbotanica.demo', 'DTSTAMP:' + stamp,
      'DTSTART;TZID=Europe/Dublin:' + dt(o.date, o.start), 'DTEND;TZID=Europe/Dublin:' + dt(o.date, endT),
      'SUMMARY:' + escI(o.title), 'DESCRIPTION:' + escI(o.description), 'LOCATION:' + escI("Salon Botanica, Saint Fintan's, Unit 6, North Street, Swords, Co. Dublin, K67 FP63"),
      'BEGIN:VALARM', 'TRIGGER:-PT24H', 'ACTION:DISPLAY', 'DESCRIPTION:' + escI(o.title + ' tomorrow'), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }
  function download(name, text, type){
    const blob = new Blob([text], { type: type || 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csv(rows, cols){
    const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [cols.map(c => q(c.label)).join(','), ...rows.map(r => cols.map(c => q(typeof c.get === 'function' ? c.get(r) : r[c.get])).join(','))].join('\r\n');
  }
  // Downscale an uploaded image to a 4:5 JPEG data URL (keeps localStorage small).
  function imageToDataURL(file, w, h, q){
    w = w || 640; h = h || 800;
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('Please choose an image file.'));
      const fr = new FileReader();
      fr.onerror = () => rej(new Error('Could not read that file.'));
      fr.onload = () => { const img = new Image(); img.onload = () => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r;
        x.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) * 0.3), sw, sh, 0, 0, w, h);
        res(c.toDataURL('image/jpeg', q || 0.82));
      }; img.onerror = () => rej(new Error('That image could not be opened.')); img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }

  window.SBAPI = Object.assign(A, {
    closureFor, closedText,
    availability, diary, createBooking, joinWaitlist, findClient, seatsLeft, staffDayHours, portrait, ics, download, csv, imageToDataURL,
    util: { pad, iso, parseISO, addDays, toMin, toTime, dayKey, uid, today, money, fmtDur, fmtDate, esc, initials, DAYS, DAY_NAMES, overlaps, live }
  });
})();
