/**
 * Explicit normalisation map (plan V3 / 14.3). Values are normalised only to COMPARE
 * them with the quoted span; the quote is always stored as written. A currency, year
 * or unit that is not stated is never added.
 */

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const TAMIL_DIGITS = "௦௧௨௩௪௫௬௭௮௯";

export const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
  // Hindi (Devanagari)
  "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10, "बारह": 12, "पंद्रह": 15, "बीस": 20,
  // Marathi (Devanagari)
  "दोन": 2, "पाच": 5, "सहा": 6, "नऊ": 9, "दहा": 10, "बारा": 12, "पंधरा": 15, "वीस": 20,
  // Tamil
  "ஒன்று": 1, "ஒரு": 1, "இரண்டு": 2, "மூன்று": 3, "நான்கு": 4, "ஐந்து": 5, "ஆறு": 6, "ஏழு": 7, "எட்டு": 8, "ஒன்பது": 9, "பத்து": 10, "பன்னிரண்டு": 12, "பதினைந்து": 15, "இருபது": 20,
};
/** Words that are also common verbs or articles: a number only before a page / money word. */
const AMBIGUOUS_WORDS = new Set(["do", "दो", "ஒரு"]);
const UNIT_AFTER = /^\s*(?:pages?|पेज|पन्न|पृष्ठ|पान|பக்க|பேஜ்|हज|ह\u095B|लाख|करोड|ஆயிர|லட்ச|கோடி)/iu;

export const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Month names in Hindi, Marathi and Tamil (Improvement 2). Nukta spellings are matched in either Unicode form. */
const INDIC_MONTHS: [string, number][] = [
  ["जनवरी", 1], ["फ़रवरी", 2], ["फरवरी", 2], ["मार्च", 3], ["अप्रैल", 4], ["मई", 5], ["जून", 6], ["जुलाई", 7], ["अगस्त", 8],
  ["सितंबर", 9], ["सितम्बर", 9], ["अक्टूबर", 10], ["अक्तूबर", 10], ["नवंबर", 11], ["नवम्बर", 11], ["दिसंबर", 12], ["दिसम्बर", 12],
  ["जानेवारी", 1], ["फेब्रुवारी", 2], ["एप्रिल", 4], ["मे", 5], ["जुलै", 7], ["ऑगस्ट", 8], ["सप्टेंबर", 9], ["ऑक्टोबर", 10], ["नोव्हेंबर", 11], ["डिसेंबर", 12],
  ["ஜனவரி", 1], ["பிப்ரவரி", 2], ["மார்ச்", 3], ["ஏப்ரல்", 4], ["மே", 5], ["ஜூன்", 6], ["ஜூலை", 7], ["ஆகஸ்ட்", 8], ["செப்டம்பர்", 9], ["அக்டோபர்", 10], ["நவம்பர்", 11], ["டிசம்பர்", 12],
];
/** Short month names that are also other words: no suffix allowed ("में" is not May). */
const SHORT_MONTHS = new Set(["मई", "मे", "மே"]);

/** Devanagari and Tamil digits to ASCII, one character for one, so every offset stays the same. */
export function devanagariToAscii(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d))).replace(/[௦-௯]/g, (d) => String(TAMIL_DIGITS.indexOf(d)));
}
export const indicDigitsToAscii = devanagariToAscii;

export interface NumberHit {
  value: number;
  raw: string;
  index: number;
  money: boolean;
  currency: string | null;
}

// currency before / after, and magnitude words, in English, Hinglish, Hindi, Marathi and Tamil
const CUR_PRE = "₹|rs\\.?|inr|rupees?|रु\\.?|रू\\.?|ரூ\\.?";
const MULT_WORDS = "k|thousand|hazaar|hazar|lakhs|lakh|lac|l|crore|cr|ह(?:\\u095B|ज\\u093C?)ार|लाख|करो(?:\\u095C|ड\\u093C?)|कोटी|ஆயிர[\\p{L}\\p{M}]*|லட்ச[\\p{L}\\p{M}]*|கோடி";
const CUR_SUF = "rupees?|rs|inr|\\/-|रुपये|रुपए|रुपया|रुपयां?(?:चे|ची|त|मध्ये)?|ரூபாய்[\\p{L}\\p{M}]*|ரூ\\.?";
const MONEY_RE = new RegExp(`(${CUR_PRE})?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s?(?:(${MULT_WORDS})(?![\\p{L}]))?(?:\\s?(${CUR_SUF}))?`, "giu");

/** Magnitude of a multiplier word in any of the supported languages (1 when there is none). */
export function multiplier(word: string): number {
  const u = word.toLowerCase().normalize("NFC");
  if (!u) return 1;
  if (u === "k" || u.startsWith("thou") || u.startsWith("haz") || u.startsWith("ह") || u.startsWith("ஆயிர")) return 1000;
  if (u.startsWith("la") || u === "l" || u.startsWith("लाख") || u.startsWith("லட்ச")) return 100000;
  if (u === "cr" || u.startsWith("crore") || u.startsWith("करो") || u.startsWith("कोटी") || u.startsWith("கோடி")) return 10000000;
  return 1;
}

/** All numbers in a text, with k / lakh multipliers resolved and number words mapped. */
export function numbersIn(text: string): NumberHit[] {
  const t = devanagariToAscii(text);
  const out: NumberHit[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(MONEY_RE.source, MONEY_RE.flags);
  while ((m = re.exec(t))) {
    if (!m[2]) continue;
    const v = parseFloat(m[2].replace(/,/g, "")) * multiplier(m[3] || "");
    const currency = m[1] || m[4] ? "INR" : null;
    // the match may start on the space before the number: point the hit at the number itself
    const lead = m[0].length - m[0].trimStart().length;
    out.push({ value: v, raw: m[0].trim(), index: m.index + lead, money: !!(m[1] || m[3] || m[4]), currency });
  }
  // "8-10k", "8 se 10 hazaar", "1 to 2 lakh": the multiplier after the range applies to both ends
  for (const r of rangesIn(t)) {
    const lo = out.find((h) => h.index === r.loIndex);
    if (lo && !lo.money && r.mult > 1 && lo.value * r.mult <= r.hi) {
      lo.value *= r.mult;
      lo.money = true;
      lo.currency = lo.currency ?? r.currency;
    }
  }
  const keys = Object.keys(WORDS).sort((a, b) => b.length - a.length);
  const wre = new RegExp(`(?<![\\p{L}\\p{M}])(${keys.join("|")})(?![\\p{L}\\p{M}])`, "giu");
  while ((m = wre.exec(t))) {
    // "do" (English verb), "दो" (Hindi "give"), "ஒரு" (Tamil "a"): numbers only before a page / money word
    const word = m[1].toLowerCase();
    const rest = t.slice(m.index + m[0].length);
    if (AMBIGUOUS_WORDS.has(word) && !UNIT_AFTER.test(rest)) continue;
    // "पाँच हज़ार", "ஐந்து ஆயிரம்": a number word followed by a magnitude is money
    const mm = new RegExp(`^\\s?(${MULT_WORDS})(?![\\p{L}])`, "iu").exec(rest);
    const mult = mm && !/^\s?(k|l|cr)$/i.test(mm[0]) ? multiplier(mm[1]) : 1;
    out.push({ value: WORDS[word] * mult, raw: mult > 1 ? m[0] + mm![0] : m[0], index: m.index, money: mult > 1, currency: null });
  }
  return out;
}

export interface RangeHit {
  lo: number;
  hi: number;
  mult: number;
  raw: string;
  index: number;
  loIndex: number;
  currency: string | null;
}

const RANGE_RE = new RegExp(
  `(${CUR_PRE})?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:-|–|—|to|se|tak|से|ते|முதல்)\\s*(${CUR_PRE})?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s?(${MULT_WORDS})?(?![\\p{L}])`,
  "giu",
);

/** Money ranges: "8-10k" → 8000–10000, "Rs 15,000 to 20,000", "1 se 2 lakh". */
export function rangesIn(text: string): RangeHit[] {
  const t = devanagariToAscii(text);
  const out: RangeHit[] = [];
  const re = new RegExp(RANGE_RE.source, RANGE_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const u = m[5] || "";
    const mult = multiplier(u);
    const a = parseFloat(m[2].replace(/,/g, ""));
    const hi = parseFloat(m[4].replace(/,/g, "")) * mult;
    // "8-10k": the low end takes the multiplier only if it is written without its own magnitude
    const lo = mult > 1 && a * mult <= hi ? a * mult : a;
    if (!(lo < hi)) continue;
    const currency = m[1] || m[3] ? "INR" : null;
    if (!currency && !u) continue; // "2-3 pages", "10-12 days" are not money
    out.push({ lo, hi, mult, raw: m[0].trim(), index: m.index, loIndex: m.index + m[0].indexOf(m[2], m[1]?.length ?? 0), currency });
  }
  return out;
}

/** Normalise a candidate value ("15k", "Rs 15,000", "three") to a number, if it is one. */
export function valueToNumber(value: string | null): number | null {
  if (!value) return null;
  const hits = numbersIn(value);
  return hits.length === 1 ? hits[0].value : hits.length ? hits[0].value : null;
}

export interface DateHit {
  raw: string;
  index: number;
  day?: number;
  month?: number;
  year?: number;
  event?: string;
}

const DATE_RE = new RegExp(
  [
    `(\\d{1,2})(?:st|nd|rd|th)?\\s+(${Object.keys(MONTHS).join("|")})[a-z]*\\.?(?:,?\\s+(\\d{4}))?`,
    `(${Object.keys(MONTHS).join("|")})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`,
    `(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{2,4}))?`,
    `(diwali|holi|christmas|new year|eid|navratri|dussehra|pongal|onam|raksha bandhan|independence day)`,
  ].join("|"),
  "giu",
);

/** Spellings to accept: both nukta forms, no nukta, and for Tamil the stem an inflection attaches to ("டிசம்பர்" → "டிசம்பருக்குள்"). */
const nuktaForms = (w: string) => [...new Set([w, w.normalize("NFD"), w.normalize("NFD").replace(/\u093C/g, ""), ...(w.endsWith("\u0BCD") && w.length > 3 ? [w.slice(0, -1)] : [])])];
const INDIC_MONTH_ALT = INDIC_MONTHS.flatMap(([w]) => nuktaForms(w))
  .sort((a, b) => b.length - a.length)
  .join("|");
const INDIC_DATE_RE = new RegExp(`(?<![\\p{N}])(\\d{1,2})\\s*(${INDIC_MONTH_ALT})([\\p{L}\\p{M}]*)|(${INDIC_MONTH_ALT})([\\p{L}\\p{M}]*)\\s*(\\d{1,2})(?![\\d])`, "gu");
const indicMonth = (w: string) => INDIC_MONTHS.find(([m]) => nuktaForms(m).includes(w) || m === w.normalize("NFC"))?.[1];

function indicDates(t: string): DateHit[] {
  const out: DateHit[] = [];
  const re = new RegExp(INDIC_DATE_RE.source, INDIC_DATE_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const [month, suffix, day] = m[1] ? [m[2], m[3], m[1]] : [m[4], m[5], m[6]];
    if (SHORT_MONTHS.has(month.normalize("NFC")) && suffix) continue; // "में" is not "मे" (May)
    const n = indicMonth(month);
    if (!n || +day < 1 || +day > 31) continue;
    out.push({ raw: m[0], index: m.index, day: +day, month: n });
  }
  return out;
}

export function datesIn(text: string): DateHit[] {
  const t = devanagariToAscii(text);
  const out: DateHit[] = indicDates(t);
  const re = new RegExp(DATE_RE.source, DATE_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const hit: DateHit = { raw: m[0], index: m.index };
    if (m[1]) {
      hit.day = +m[1];
      hit.month = MONTHS[m[2].toLowerCase().slice(0, 3)] ?? MONTHS[m[2].toLowerCase().slice(0, 4)];
      if (m[3]) hit.year = +m[3];
    } else if (m[4]) {
      hit.month = MONTHS[m[4].toLowerCase().slice(0, 3)];
      hit.day = +m[5];
      if (m[6]) hit.year = +m[6];
    } else if (m[7]) {
      hit.day = +m[7];
      hit.month = +m[8];
      if (m[9]) hit.year = +m[9] < 100 ? 2000 + +m[9] : +m[9];
      if (hit.month > 12) continue;
    } else if (m[10]) {
      hit.event = m[10].toLowerCase();
    }
    out.push(hit);
  }
  return out;
}

export function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.0001;
}
