/**
 * Rule pre-pass (plan step 2). Runs in the browser for instant feedback and on the
 * server to produce hints for the extractor and the recovery pass. In degraded mode
 * (no AI) the same detectors produce candidates that go through the same Gate.
 */
import { COMPARISON, NEGATION, VAGUE, type VagueCategory, matches, has } from "./lexicon";
import { WORDS, datesIn, indicDigitsToAscii, numbersIn } from "./normalize";
import { clauseAround, sentenceAround } from "./text";
import type { Candidate, Hint, Message, Span } from "./types";

export interface VagueHit {
  category: VagueCategory | "comparison";
  term: string;
  span: Span;
}

export const PAGE_NAMES = [
  "home", "homepage", "about", "about us", "contact", "contact us", "menu", "gallery", "services", "service",
  "blog", "shop", "store", "products", "product", "pricing", "faq", "faqs", "testimonials", "reviews",
  "portfolio", "team", "careers", "booking", "bookings", "schedule", "classes", "courses", "events", "news",
  "login", "cart", "checkout", "privacy policy", "terms",
];

const PAGE_RE = new RegExp(`(?<![\\p{L}])(${PAGE_NAMES.map((p) => p.replace(/ /g, "\\s+")).join("|")})(?![\\p{L}])`, "giu");
const PAGE_COUNT_RE = /(?<![\p{L}\d])(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch)\s*-?\s*(?:pages?|page ki|pg)(?![\p{L}])(?!\s+(?:aur|more|extra|additional|और)(?![\p{L}\p{M}]))/giu;

/** Page counts in Hindi, Marathi and Tamil: "3 पेज", "तीन पन्ने", "पाच पाने", "5 பக்கங்கள்". */
const INDIC_NUM = `[0-9\u0966-\u096F\u0BE6-\u0BEF]{1,2}|${Object.keys(WORDS).filter((k) => /[^\x00-\x7F]/.test(k)).sort((a, b) => b.length - a.length).join("|")}`;
const INDIC_PAGE_COUNT_RE = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}])(${INDIC_NUM})\\s*-?\\s*(?:पेज|पन्ने|पन्नों|पृष्ठ|पाने|पानं|पानांची|पानांचे|பக்கங்கள்|பக்கம்|பக்க|பேஜ்)[\\p{L}\\p{M}]*(?![\\p{L}\\p{M}])(?!\\s+(?:और|आणखी|மேலும்|கூட)(?![\\p{L}\\p{M}]))`,
  "gu",
);
/** Words that say "pages" in any supported language (used to read a page name as a page). */
const PAGE_WORD = /pages?|पेज|पन्न|पृष्ठ|पान|பக்க|பேஜ்/iu;
/** "about 6-7 pages": "about" means roughly, and "6-7" counts pages (found by the blind test on real client messages). */
const ABOUT_NUMBER = /^about\s*(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)(?![a-z])/i;
const COUNT_AFTER = /^\s*(?:pages?|products?|items?|sections?|पेज|पन्ने)(?![\p{L}\p{M}])/iu;
const approxAbout = (text: string, at: number, word: string) => /^about$/i.test(word) && ABOUT_NUMBER.test(text.slice(at));

/** Common page names written in Devanagari or Tamil, mapped to the English name the brief uses. */
const INDIC_PAGES: { re: RegExp; value: string }[] = [
  { re: /(?<![\p{L}\p{M}])(होम|मुखपृष्ठ|ஹோம்|முகப்பு)(?![\p{L}\p{M}])/gu, value: "home" },
  { re: /(?<![\p{L}\p{M}])(अबाउट|हमारे बारे में|आमच्याबद्दल|आमच्या विषयी|எங்களைப் பற்றி)/gu, value: "about" },
  { re: /(?<![\p{L}\p{M}])(संपर्क|कॉन्टैक्ट|कॉन्टॅक्ट|தொடர்பு|காண்டாக்ட்)[\p{L}\p{M}]*/gu, value: "contact" },
  { re: /(?<![\p{L}\p{M}])(गैलरी|गॅलरी|फोटो गैलरी|கேலரி|புகைப்படங்கள்)[\p{L}\p{M}]*/gu, value: "gallery" },
  { re: /(?<![\p{L}\p{M}])(मेनू|मेन्यू|மெனு)[\p{L}\p{M}]*/gu, value: "menu" },
  { re: /(?<![\p{L}\p{M}])(सेवाएं|सेवाएँ|सर्विसे(?:\u095B|\u091C\u093C?)|सेवा|சேவைகள்|சர்வீஸ்)[\p{L}\p{M}]*/gu, value: "services" },
  { re: /(?<![\p{L}\p{M}])(क्लासेस|क्लासेज़|क्लास|வகுப்புகள்)(?![\p{L}\p{M}])/gu, value: "classes" },
  { re: /(?<![\p{L}\p{M}])(रूम्स|कमरे|அறைகள்)(?![\p{L}\p{M}])/gu, value: "rooms" },
  { re: /(?<![\p{L}\p{M}])(ब्लॉग|வலைப்பதிவு|பிளாக்)[\p{L}\p{M}]*/gu, value: "blog" },
];

/**
 * The English name of a page the AI named in Hindi, Marathi or Tamil ("होम" -> "Home",
 * "संपर्क पेज" -> "Contact"), so the brief stays in English while the quote stays as written.
 * Returns null for a Latin-script value or a name with no known English page.
 */
export function englishPageName(value: string): string | null {
  const v = value.trim().replace(/\s*(?:पेज|पेजेस|पृष्ठ|पान|पाने|பக்கம்|பக்கங்கள்)$/u, "");
  if (!v || /[A-Za-z]/.test(v)) return null;
  for (const p of INDIC_PAGES) {
    const hit = matches(p.re, v)[0];
    if (hit && hit.index === 0 && hit.text.length >= v.length - 1) return p.value.charAt(0).toUpperCase() + p.value.slice(1);
  }
  return null;
}

/** True when a page name (English, or its Hindi / Marathi / Tamil name) appears in the text. */
export function pageNamedIn(text: string, value: string): boolean {
  const v = value.trim().toLowerCase();
  if (text.toLowerCase().includes(v)) return true;
  return INDIC_PAGES.some((p) => p.value === v && matches(p.re, text).length > 0);
}

const TRANSACTION_RE: { re: RegExp; value: string }[] = [
  { re: /(?<![\p{L}])(order(?:s|ing)?(?: online)?|online order(?:s|ing)?|online (?:store|shop|dukaan)|e-?commerce|buy|cart|checkout|khareed\w*|delivery)(?![\p{L}])/giu, value: "ordering" },
  { re: /(?<![\p{L}])(online payments?|payments? gateway|payment gateway|pay online|payments?|upi payments?|razorpay|paytm)(?![\p{L}])/giu, value: "payment" },
  { re: /(?<![\p{L}])(book(?:ing|ings)?(?: online)?|appointments?|reservations?|slots?)(?![\p{L}])/giu, value: "booking" },
  // Hindi / Marathi / Tamil
  { re: /(?<![\p{L}\p{M}])(ऑनलाइन ऑर्डर|ऑर्डर|ऑनलाइन दुकान|ஆர்டர்|ஆன்லைன் ஆர்டர்)[\p{L}\p{M}]*/gu, value: "ordering" },
  { re: /(?<![\p{L}\p{M}])(ऑनलाइन पेमेंट|पेमेंट|भुगतान|ऑनलाइन पैसे|பணம் செலுத்த|கட்டணம்|பேமெண்ட்)[\p{L}\p{M}]*/gu, value: "payment" },
  { re: /(?<![\p{L}\p{M}])(ऑनलाइन बुकिंग|बुकिंग|अपॉइंटमेंट|आरक्षण|புக்கிங்|முன்பதிவு|அப்பாயின்ட்மென்ட்)[\p{L}\p{M}]*/gu, value: "booking" },
];

const OWNER_RE: { re: RegExp; owner: "client" | "freelancer" }[] = [
  {
    re: /(?<![\p{L}])((?:i|we|main|mai|hum)\s+(?:will\s+|'ll\s+|can\s+)?(?:provide|send|give|share|supply|bhej|de)\w*(?:\s+\w+){0,5}|(?:photos?|images?|pics?|content|text|logo)\s+(?:main|mai|hum|i|we)\s+(?:bhej|de|send|provide)\w*(?:\s+\w+)?)/giu,
    owner: "client",
  },
  {
    re: /(?<![\p{L}])((?:you|aap|tum)\s+(?:will\s+|should\s+|can\s+|have to\s+)?(?:write|create|design|make|likh|bana)\w*(?:\s+\w+){0,4}|(?:i|we)\s+need\s+you\s+to\s+(?:write|create|design|make)(?:\s+\w+){0,4})/giu,
    owner: "freelancer",
  },
];

const BUDGET_CUE = /budget|price|cost|paisa|paise|rate|charges?|बजट|बजेट|कीमत|क़ीमत|किंमत|खर्च|दाम|रुपय|रुपये|सस्त|स्वस्त|பட்ஜெட்|விலை|செலவு|ரூபாய்|cheap|sasta|affordable|₹|\brs\b/iu;

function spanOf(msg: Message, start: number, end: number): Span {
  return { messageId: msg.id, start, end, text: msg.originalText.slice(start, end) };
}

export function vagueHits(msg: Message): VagueHit[] {
  const out: VagueHit[] = [];
  const text = msg.originalText;
  for (const cat of Object.keys(VAGUE) as VagueCategory[]) {
    for (const m of matches(VAGUE[cat].re, text)) {
      // budget-vague words only count near a budget cue ("low" alone is too broad)
      if (cat === "budget") {
        const clause = clauseAround(text, m.index).text;
        if (!BUDGET_CUE.test(clause)) continue;
        // "agar budget kam pada toh ..." is a condition, not a statement about the budget
        if (/(?<![\p{L}\p{M}])(agar|if|in case|अगर|यदि|जर|இருந்தால்)(?![\p{L}\p{M}])/iu.test(clause)) continue;
      }
      // "thoda" / "low" inside a budget clause belongs to the budget, not to size
      if (cat === "size" && BUDGET_CUE.test(clauseAround(text, m.index).text)) continue;
      // "fast" is vague for a deadline, not for "fast-loading"
      if (cat === "time" && /^\s*-?\s*(load|loading|website|site|speed)/i.test(text.slice(m.index + m.text.length))) continue;
      out.push({ category: cat, term: m.text, span: spanOf(msg, m.index, m.index + m.text.length) });
    }
  }
  for (const m of matches(COMPARISON, text)) {
    out.push({ category: "comparison", term: m.text, span: spanOf(msg, m.index, m.index + m.text.length) });
  }
  // drop hits nested inside longer hits of the same category
  return out
    .filter((h, i) => !out.some((o, j) => j !== i && o.category === h.category && o.span.start <= h.span.start && o.span.end >= h.span.end && o.term.length > h.term.length))
    .sort((a, b) => a.span.start - b.span.start);
}

export function hintsFor(msg: Message): Hint[] {
  const text = msg.originalText;
  const out: Hint[] = [];
  for (const d of datesIn(text)) if (!(/^[\d\s/.–-]+$/.test(d.raw) && COUNT_AFTER.test(text.slice(d.index + d.raw.length)))) out.push({ kind: "date", decisionKey: "deadline", span: spanOf(msg, d.index, d.index + d.raw.length) });
  for (const n of numbersIn(text)) {
    if (!n.money) continue;
    out.push({ kind: "money", decisionKey: "budget", span: spanOf(msg, n.index, n.index + n.raw.length) });
  }
  for (const m of matches(PAGE_COUNT_RE, text)) out.push({ kind: "page_count", decisionKey: "pages.list", span: spanOf(msg, m.index, m.index + m.text.length) });
  for (const m of matches(INDIC_PAGE_COUNT_RE, text)) out.push({ kind: "page_count", decisionKey: "pages.list", span: spanOf(msg, m.index, m.index + m.text.length) });
  for (const { re } of INDIC_PAGES)
    for (const m of matches(re, text))
      if (PAGE_WORD.test(sentenceAround(text, m.index, m.index + m.text.length).text))
        out.push({ kind: "page", decisionKey: "pages.list", span: spanOf(msg, m.index, m.index + m.text.length) });
  for (const s of matches(PAGE_RE, text)) {
    const sent = sentenceAround(text, s.index, s.index + s.text.length).text;
    if (/pages?|section|tab/i.test(sent) && !approxAbout(text, s.index, s.text)) out.push({ kind: "page", decisionKey: "pages.list", span: spanOf(msg, s.index, s.index + s.text.length) });
  }
  for (const { re } of OWNER_RE)
    for (const m of matches(re, text)) {
      if (!/photo|image|pic|content|text|logo|copy|writ|likh/i.test(m.text)) continue;
      out.push({ kind: "owner", decisionKey: "content", span: spanOf(msg, m.index, m.index + m.text.length) });
    }
  for (const { re } of TRANSACTION_RE)
    for (const m of matches(re, text)) out.push({ kind: "transaction", decisionKey: "transactions", span: spanOf(msg, m.index, m.index + m.text.length) });
  return out;
}

/** Degraded-mode extractor: only what the rules can read. Everything else is "Not analysed". */
export function ruleCandidates(msg: Message): Candidate[] {
  const text = msg.originalText;
  const out: Candidate[] = [];
  const add = (c: Omit<Candidate, "subject" | "unit" | "owner" | "modality" | "context"> & Partial<Candidate>) =>
    out.push({ subject: "", unit: null, owner: null, modality: "unknown", context: "unknown", ...c } as Candidate);

  for (const h of vagueHits(msg)) {
    if (h.category === "comparison") {
      add({ decisionKey: "design.style", value: h.term, polarity: "include", evidence: [{ messageId: msg.id, quote: h.term }] });
      continue;
    }
    const decision = VAGUE[h.category].decision[0];
    add({ decisionKey: decision, value: h.term, polarity: "include", evidence: [{ messageId: msg.id, quote: h.term }] });
  }
  for (const m of matches(PAGE_COUNT_RE, text)) {
    add({ decisionKey: "pages.count", subject: "page count", value: m.text.match(/\w+/)?.[0] ?? null, polarity: "include", evidence: [{ messageId: msg.id, quote: m.text }] });
  }
  for (const m of matches(INDIC_PAGE_COUNT_RE, text)) {
    const word = m.text.match(new RegExp(`^(?:${INDIC_NUM})`, "u"))?.[0] ?? "";
    const n = /^[^\p{L}]+$/u.test(word) ? Number(indicDigitsToAscii(word)) : WORDS[word];
    if (!n) continue;
    add({ decisionKey: "pages.count", subject: "page count", value: String(n), polarity: "include", evidence: [{ messageId: msg.id, quote: m.text }] });
  }
  for (const { re, value } of INDIC_PAGES) {
    for (const m of matches(re, text)) {
      const s = sentenceAround(text, m.index, m.index + m.text.length);
      if (!PAGE_WORD.test(s.text)) continue;
      add({ decisionKey: "pages.list", subject: "page", value, polarity: has(NEGATION, s.text) ? "exclude" : "include", evidence: [{ messageId: msg.id, quote: s.text }] });
    }
  }
  for (const m of matches(PAGE_RE, text)) {
    const s = sentenceAround(text, m.index, m.index + m.text.length);
    if (!PAGE_WORD.test(s.text) || approxAbout(text, m.index, m.text)) continue;
    const neg = has(NEGATION, s.text);
    add({ decisionKey: "pages.list", subject: "page", value: m.text, polarity: neg ? "exclude" : "include", evidence: [{ messageId: msg.id, quote: s.text }] });
  }
  for (const n of numbersIn(text)) {
    if (!n.money) continue;
    const c = clauseAround(text, n.index);
    add({ decisionKey: "budget", value: String(n.value), unit: n.currency, polarity: "include", evidence: [{ messageId: msg.id, quote: c.text }] });
  }
  for (const d of datesIn(text)) {
    const c = clauseAround(text, d.index);
    add({ decisionKey: "deadline", value: d.raw, polarity: "include", evidence: [{ messageId: msg.id, quote: c.text }] });
  }
  for (const { re, value } of TRANSACTION_RE) {
    for (const m of matches(re, text)) {
      const c = clauseAround(text, m.index);
      add({ decisionKey: "transactions", value, polarity: has(NEGATION, c.text) ? "exclude" : "include", evidence: [{ messageId: msg.id, quote: c.text }] });
    }
  }
  for (const { re, owner } of OWNER_RE) {
    for (const m of matches(re, text)) {
      const kinds: [RegExp, string][] = [
        [/photo|image|pic/i, "content.images.owner"],
        [/logo/i, "content.logo.owner"],
        [/content|text|copy|writ|likh/i, "content.text.owner"],
      ];
      for (const [kre, key] of kinds)
        if (kre.test(m.text)) add({ decisionKey: key, value: owner, owner, polarity: "include", evidence: [{ messageId: msg.id, quote: m.text }] });
    }
  }
  return out;
}
