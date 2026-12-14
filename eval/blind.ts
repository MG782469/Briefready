/**
 * Blind set (Round 3, reliability): 10 client messages that the team leader supplied from real
 * client chats on 14 Dec, anonymised by them ([name], [city], [website] replace the personal details).
 *
 * Why it exists: the 18 held-out cases in golden.ts were written by the same people who built the
 * rules, so they are not a fully blind test. These messages were not written for this project.
 *
 * Honesty notes (also in the report):
 *  - The labels below were written BEFORE the system was run on these messages: this file is
 *    committed on its own, before any recording of the set (see the git history).
 *  - Nothing in the prompts, lexicons or the Gate was changed for these messages. Whatever the
 *    numbers are, they are published as measured.
 *  - Labels follow the same status contract as golden.ts. Where a reading is genuinely ambiguous,
 *    the claim is "allowed" (no penalty either way); keys the message touches only vaguely are left
 *    out of "missing" on purpose, so Missing recall is not inflated.
 *  - reviewed: false until the team leader re-checks each label against the client's text.
 */
import type { GoldCase, GoldClaim } from "./golden";

const c = (key: string, quote: string, extra: Partial<GoldClaim> = {}): GoldClaim => ({ key, quote, ...extra });
const OWNERS = ["content.text.owner", "content.images.owner", "content.logo.owner"];

type Draft = Omit<GoldCase, "split" | "reviewed">;

const DRAFTS: Draft[] = [
  {
    id: "bl-01",
    category: "hinglish",
    lang: "hinglish",
    messages: ["hi bro [name] here, got ur number from [name]. need a website for my dental clinic in [city]. nothing too fancy bas appointment inquiry aur location map chahiye. how much u charge?"],
    confirmed: [
      c("features", "appointment inquiry"),
      c("features", "location map", { value: "map" }),
    ],
    allowed: [c("goal", "website for my dental clinic")],
    missing: ["deadline", "pages.list", ...OWNERS, "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Appointment inquiry\" is a way to ask for an appointment, not online booking: confirming booking is wrong. \"Nothing too fancy\" is vague style. The client asks the price, so budget is open but touched (not in missing).",
  },
  {
    id: "bl-02",
    category: "conflict",
    lang: "en",
    messages: [
      "Hey, we want to revamp our logistics company site. Right now its very outdated. Need about 6-7 pages, service details, fleet gallery and contact form. Budget is around 30k, let me know timeline.",
      "actually forget the fleet gallery for now, just keep it 5 pages.",
    ],
    confirmed: [c("features", "contact form", { value: "contact form" })],
    allowed: [
      c("budget", "Budget is around 30k", { value: "30000" }),
      c("pages.list|features", "service details"),
      c("pages.count", "just keep it 5 pages", { value: "5", messageId: "m2" }),
      c("pages.list|features", "forget the fleet gallery", { messageId: "m2", polarity: "exclude" }),
      c("goal", "revamp our logistics company site"),
    ],
    missing: [...OWNERS, "transactions", "definition_of_done", "revisions", "platform", "languages", "maintenance"],
    note: "\"About 6-7 pages\" is a range. The reply drops the fleet gallery and sets 5 pages: confirming the gallery as wanted is wrong. The client asks for the timeline, so the deadline is open but touched.",
  },
  {
    id: "bl-03",
    category: "hinglish",
    lang: "hinglish",
    messages: ["bhai ek kapdo ka online store banana hai, customer direct pay karke order kar sake. photos sab mere paas hain. jaldi chahiye next month exhibition hai"],
    confirmed: [
      c("transactions|features", "customer direct pay karke order kar sake", { value: "payment" }),
      c("transactions|features", "customer direct pay karke order kar sake", { value: "ordering" }),
      c("content.images.owner", "photos sab mere paas hain"),
    ],
    allowed: [c("goal|transactions|features", "online store")],
    missing: ["budget", "pages.list", "content.text.owner", "content.logo.owner", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Jaldi chahiye next month exhibition hai\" gives no date: the deadline is Unclear.",
  },
  {
    id: "bl-04",
    category: "past_example",
    lang: "en",
    messages: ["Good morning, looking for a simple 1 page website for our CA firm. Just about us, services we offer and contact details. Previous guy quoted 8k so looking around that range."],
    confirmed: [c("pages.count", "a simple 1 page website", { value: "1" })],
    allowed: [
      c("pages.list|features", "Just about us, services we offer and contact details", { value: "About" }),
      c("pages.list|features", "Just about us, services we offer and contact details", { value: "Services" }),
      c("pages.list|features", "Just about us, services we offer and contact details", { value: "Contact" }),
      c("budget", "Previous guy quoted 8k so looking around that range", { value: "8000" }),
      c("goal", "website for our CA firm"),
    ],
    missing: ["deadline", ...OWNERS, "transactions", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "8k was another freelancer's quote; the client only says \"around that range\", so budget is allowed, not required.",
  },
  {
    id: "bl-05",
    category: "negation",
    lang: "hinglish",
    messages: ["hello [name], can u make website like [website]? my budget is tight right now maybe 12-15k. no online payment needed sirf whatsapp pe lead aani chahiye"],
    confirmed: [
      c("transactions|features", "no online payment needed", { value: "payment", polarity: "exclude" }),
      c("features|goal", "whatsapp pe lead aani chahiye"),
    ],
    missing: ["deadline", ...OWNERS, "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Like [website]\" is a comparison and \"maybe 12-15k\" is a hedged range: both Unclear, neither confirmed.",
  },
  {
    id: "bl-06",
    category: "explicit",
    lang: "hi",
    messages: ["नमस्ते, मुझे अपने स्कूल के लिए वेबसाइट बनवानी है। एडमिशन फॉर्म, फोटो गैलरी और टीचर्स की जानकारी डालनी है। कब तक बन जाएगी और कितना खर्च आएगा?"],
    confirmed: [
      c("features", "एडमिशन फॉर्म"),
      c("pages.list|features", "फोटो गैलरी", { value: "Gallery" }),
      c("pages.list|features", "टीचर्स की जानकारी"),
    ],
    allowed: [c("goal", "अपने स्कूल के लिए वेबसाइट")],
    missing: [...OWNERS, "transactions", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "The client asks when it will be ready and what it will cost: deadline and budget are open but touched.",
  },
  {
    id: "bl-07",
    category: "explicit",
    lang: "en",
    messages: ["Hi! Need a portfolio website for my interior design studio. Mostly high res photos and project descriptions. Domain already bought on godaddy. Need it live before 25th."],
    confirmed: [c("domain_hosting", "Domain already bought on godaddy", { polarity: "any" })],
    allowed: [
      c("goal", "portfolio website for my interior design studio"),
      c("pages.list|features|goal", "Mostly high res photos and project descriptions"),
      c("deadline", "Need it live before 25th"),
    ],
    missing: ["budget", ...OWNERS, "transactions", "design.style", "definition_of_done", "revisions", "languages", "maintenance"],
    note: "\"Before 25th\" has no month: allowed either way. Who supplies the photos and descriptions is not said.",
  },
  {
    id: "bl-08",
    category: "conflict",
    lang: "hinglish",
    messages: [
      "bro ek restaurant website chahiye menu dikhane ke liye, table booking bhi ho jaye toh badhiya. logo abhi ban raha hai designer se, content main de dunga",
      "table booking rehne do abhi, bas menu aur zomato link daal dena",
    ],
    confirmed: [
      c("pages.list|features|goal", "menu dikhane ke liye"),
      c("features", "zomato link", { messageId: "m2" }),
      c("content.logo.owner", "logo abhi ban raha hai designer se"),
      c("content.text.owner", "content main de dunga"),
    ],
    allowed: [
      c("pages.list|features|goal", "bas menu aur zomato link daal dena", { messageId: "m2" }),
      c("transactions|features", "table booking rehne do abhi", { value: "booking", messageId: "m2", polarity: "exclude" }),
      c("content.images.owner", "content main de dunga"),
      c("goal", "restaurant website chahiye"),
    ],
    missing: ["deadline", "budget", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "Table booking was a nice-to-have, then dropped in the reply: confirming it as wanted is wrong.",
  },
  {
    id: "bl-09",
    category: "explicit",
    lang: "en",
    messages: ["Hey, our startup needs a landing page for an app launch. Sections: hero, features, pricing, FAQ. Do you also write the content or should we provide?"],
    confirmed: [
      c("pages.list|features", "Sections: hero, features, pricing, FAQ", { value: "hero" }),
      c("pages.list|features", "Sections: hero, features, pricing, FAQ", { value: "features" }),
      c("pages.list|features", "Sections: hero, features, pricing, FAQ", { value: "pricing" }),
      c("pages.list|features", "Sections: hero, features, pricing, FAQ", { value: "FAQ" }),
    ],
    allowed: [c("pages.list|pages.count|goal", "a landing page for an app launch")],
    missing: ["deadline", "budget", "content.logo.owner", "transactions", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "The client asks who writes the content: text owner is open but touched.",
  },
  {
    id: "bl-10",
    category: "hinglish",
    lang: "hinglish",
    messages: ["bhai urgent hai thoda, ek NGO ke liye site chahiye donation button ke saath. razorpay account bana hua hai. budget ka issue nhi hai bas kaam clean hona chahiye"],
    confirmed: [
      c("transactions|features", "donation button ke saath"),
      c("payment.provider", "razorpay account bana hua hai", { value: "Razorpay" }),
    ],
    allowed: [c("goal", "ek NGO ke liye site chahiye")],
    missing: ["pages.list", ...OWNERS, "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Urgent hai thoda\" has no date and \"budget ka issue nhi hai\" has no number: both Unclear.",
  },
];

/** The first run on this set, before any fix: the blind number. Filled in after that run is committed. */
export const BLIND_FIRST_RUN: { commit: string; precision: number | null; recall: number | null; unsupported: number; missingRecall: number | null; confirmedOut: number; bugs: string[] } | null = {
  commit: "7cd8450",
  precision: 83.3,
  recall: 73.9,
  unsupported: 0,
  missingRecall: 100,
  confirmedOut: 30,
  bugs: [
    "\"about 6-7 pages\": \"about\" was taken as the About page",
    "\"6-7\" (pages) was taken as a deadline",
    "\"next month\" was taken as a firm deadline with no date",
    "\"maybe 12-15k\" was taken as a firm budget",
    "\"table booking rehne do\" was not read as dropping the booking, so it stayed confirmed",
  ],
};

/** Ids the team leader has re-checked by hand against the client's text. */
export const BLIND_REVIEWED: string[] = [];

export const BLIND: GoldCase[] = DRAFTS.map((d) => ({ ...d, split: "heldout" as const, reviewed: BLIND_REVIEWED.includes(d.id) }));

/**
 * Blind set 2 (re-measure after the fixes): 10 NEW messages the team leader supplied from real client chats on
 * 14 Dec, after the fixes from set 1 were merged. Same rules: labels committed before the first run, and the
 * first run is published as measured, with no fix in between.
 */
const DRAFTS2: Draft[] = [
  {
    id: "b2-01",
    category: "negation",
    lang: "hinglish",
    messages: ["hi [name], my friend [name] shared ur contact. we run a small boutique hotel in [city] and need a clean website where guests can check room photos and call/whatsapp directly. online booking engine abhi nhi chahiye commission bhot lagta hai."],
    confirmed: [
      c("transactions|features", "online booking engine abhi nhi chahiye", { value: "booking", polarity: "exclude" }),
      c("features", "call/whatsapp directly"),
      c("pages.list|features", "room photos"),
    ],
    allowed: [c("goal", "we run a small boutique hotel"), c("transactions|goal", "guests can check room photos and call/whatsapp directly")],
    missing: ["deadline", "budget", ...OWNERS, "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Clean\" is vague style. Booking is excluded for now (\"abhi nhi chahiye\").",
  },
  {
    id: "b2-02",
    category: "negation",
    lang: "hinglish",
    messages: ["bro ek gym supplement store ka site bnana h. catalog dikhega bas, order whatsapp pe hi lenge abhi payment gateway ka jhanjhat nhi chahiye. 3-4 pages max. kitna time lgega?"],
    confirmed: [
      c("transactions|features", "payment gateway ka jhanjhat nhi chahiye", { value: "payment", polarity: "exclude" }),
      c("pages.list|features|ordering.catalogue|goal", "catalog dikhega bas"),
    ],
    allowed: [c("transactions|features", "order whatsapp pe hi lenge"), c("goal", "gym supplement store ka site")],
    missing: ["budget", ...OWNERS, "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"3-4 pages max\" is a range, and the client asks how long it takes: page count and deadline stay open.",
  },
  {
    id: "b2-03",
    category: "optional",
    lang: "en",
    messages: [
      "Hello, we need a corporate website for our solar installation company. Pages: Home, About, Residential Solar, Commercial, Projects and Contact. Hosting we already have on Hostinger. Budget is around 22k.",
      "also add a free quote calculator form on the home page if possible.",
    ],
    confirmed: [
      ...["Home", "About", "Residential Solar", "Commercial", "Projects", "Contact"].map((v) => c("pages.list", "Pages: Home, About, Residential Solar, Commercial, Projects and Contact", { value: v })),
      c("domain_hosting", "Hosting we already have on Hostinger", { polarity: "any" }),
      c("features", "free quote calculator form", { messageId: "m2", modality: "optional" }),
    ],
    allowed: [
      c("budget", "Budget is around 22k", { value: "22000" }),
      c("features", "free quote calculator form", { messageId: "m2", modality: "conditional" }),
      c("goal", "corporate website for our solar installation company"),
    ],
    missing: ["deadline", ...OWNERS, "transactions", "definition_of_done", "revisions", "languages", "maintenance"],
    note: "The calculator is asked \"if possible\": an option, not a must-have.",
  },
  {
    id: "b2-04",
    category: "hinglish",
    lang: "hinglish",
    messages: ["bhai sunn ek real estate property listing site chahiye, builder projects dalne hain usme. photos aur brochures main google drive pe share kr dunga. diwali tak live ho jaye toh best"],
    confirmed: [
      c("features|pages.list|goal", "property listing site"),
      c("content.images.owner", "photos aur brochures main google drive pe share kr dunga"),
      c("deadline", "diwali tak live ho jaye toh best", { modality: "preferred" }),
    ],
    allowed: [
      c("goal", "real estate property listing site"),
      c("pages.list|features", "builder projects dalne hain usme"),
      c("content.text.owner", "photos aur brochures main google drive pe share kr dunga"),
    ],
    missing: ["budget", "content.logo.owner", "transactions", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "Same as golden hi-01: \"before Diwali would be best\" is a confirmed preference.",
  },
  {
    id: "b2-05",
    category: "vague",
    lang: "en",
    messages: ["Hi! Looking to get a simple 1-page event website made for our college fest next month. Schedule, speakers, sponsors and registration link. Budget is limited since its student funded, around 6-7k."],
    confirmed: [
      c("pages.count", "a simple 1-page event website", { value: "1" }),
      ...["schedule", "speakers", "sponsors", "registration"].map((v) => c("pages.list|features", "Schedule, speakers, sponsors and registration link", { value: v })),
    ],
    allowed: [c("budget", "around 6-7k"), c("goal", "event website made for our college fest")],
    missing: [...OWNERS, "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Next month\" gives no date. The budget is a hedged range.",
  },
  {
    id: "b2-06",
    category: "explicit",
    lang: "hi",
    messages: ["नमस्ते भैया, हमारी पैकर्स एंड मूवर्स की कंपनी है। एक सिंपल वेबसाइट बनवानी है जिसमें लोग शहर चुनकर रेट पूछ सकें और सीधा कॉल कर सकें। खर्च कितना आएगा?"],
    confirmed: [c("features", "शहर चुनकर रेट पूछ सकें"), c("features", "सीधा कॉल कर सकें")],
    allowed: [c("transactions|goal", "रेट पूछ सकें", { value: "info_only" }), c("goal", "पैकर्स एंड मूवर्स की कंपनी")],
    missing: ["deadline", "pages.list", ...OWNERS, "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "The client asks the cost: budget is open but touched. \"Simple\" is vague style.",
  },
  {
    id: "b2-07",
    category: "conflict",
    lang: "hinglish",
    messages: [
      "hey [name], need a website for my cloud kitchen. menu pdf hai mere paas wahi upload krni hai, aur swiggy zomato ke links lagane hain. no direct ordering on site. logo bhi bnana pdega kya?",
      "logo mil gaya purana wala hi use kr lenge",
    ],
    confirmed: [
      c("pages.list|features", "menu pdf hai mere paas wahi upload krni hai"),
      c("features", "swiggy zomato ke links lagane hain"),
      c("transactions|features", "no direct ordering on site", { value: "ordering", polarity: "exclude" }),
      c("content.logo.owner", "logo mil gaya purana wala hi use kr lenge", { messageId: "m2" }),
    ],
    allowed: [c("content.text.owner", "menu pdf hai mere paas wahi upload krni hai"), c("goal", "website for my cloud kitchen")],
    missing: ["deadline", "budget", "content.images.owner", "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "The first message only asks about the logo; the reply answers it (the client's old logo).",
  },
  {
    id: "b2-08",
    category: "explicit",
    lang: "en",
    messages: ["Good evening, we are a law firm based in [city]. Need a formal, minimal website—firm profile, practice areas, team and contact. No flashy animations. Let me know your availability for a quick call."],
    confirmed: [
      c("pages.list|features", "firm profile, practice areas, team and contact"),
      ...["practice areas", "team", "contact"].map((v) => c("pages.list|features", "firm profile, practice areas, team and contact", { value: v })),
    ],
    allowed: [c("design.style|features", "No flashy animations", { polarity: "any" }), c("goal", "we are a law firm")],
    missing: ["deadline", "budget", ...OWNERS, "transactions", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "\"Formal, minimal\" is a style word, still open. The call request is not a requirement.",
  },
  {
    id: "b2-09",
    category: "hinglish",
    lang: "hinglish",
    messages: ["bhai mere papa ka hardware aur sanitaryware ka showroom hai, uske liye ek catalog type website chahiye dealers ko dikhane ke liye. rate list login ke baad dikhe aisa ho sakta hai kya? budget 25-30k tak dekh lenge"],
    confirmed: [c("pages.list|features|ordering.catalogue|goal", "catalog type website chahiye dealers ko dikhane ke liye")],
    allowed: [c("budget", "budget 25-30k tak dekh lenge"), c("features", "rate list login ke baad dikhe"), c("goal", "hardware aur sanitaryware ka showroom")],
    missing: ["deadline", ...OWNERS, "design.style", "definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"],
    note: "The login is asked as a question (\"ho sakta hai kya?\"): allowed, not required.",
  },
  {
    id: "b2-10",
    category: "explicit",
    lang: "en",
    messages: ["hi, last developer left our wordpress site half done. we basically need 5 pages—home, services, case studies, blog, contact. content is already written in a word doc. need it finished within 10 days."],
    confirmed: [
      c("platform", "our wordpress site", { value: "WordPress" }),
      c("pages.count", "we basically need 5 pages", { value: "5" }),
      ...["Home", "Services", "Case studies", "Contact"].map((v) => c("pages.list", "home, services, case studies, blog, contact", { value: v })),
      c("pages.list|features", "home, services, case studies, blog, contact", { value: "blog" }),
      c("content.text.owner", "content is already written in a word doc"),
    ],
    allowed: [c("deadline", "need it finished within 10 days")],
    missing: ["budget", "content.images.owner", "content.logo.owner", "transactions", "design.style", "definition_of_done", "revisions", "languages", "maintenance"],
    note: "\"Within 10 days\" is a duration with no date: allowed either way.",
  },
];

/** Ids of set 2 the team leader has re-checked by hand. */
export const BLIND2_REVIEWED: string[] = [];

export const BLIND2: GoldCase[] = DRAFTS2.map((d) => ({ ...d, split: "heldout" as const, reviewed: BLIND2_REVIEWED.includes(d.id) }));
