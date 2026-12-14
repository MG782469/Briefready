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
