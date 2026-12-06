/**
 * Explicit normalisation map (plan V3 / 14.3). Values are normalised only to COMPARE
 * them with the quoted span; the quote is always stored as written. A currency, year
 * or unit that is not stated is never added.
 */

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
};

export const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

export function devanagariToAscii(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

export interface NumberHit {
  value: number;
  raw: string;
  index: number;
  money: boolean;
  currency: string | null;
}

const MONEY_RE =
  /(₹|rs\.?|inr|rupees?)?\s?(\d[\d,]*(?:\.\d+)?)\s?(?:(k|thousand|hazaar|hazar|lakhs|lakh|lac|l|crore|cr)(?![\p{L}]))?(?:\s?(rupees?|rs|inr|\/-))?/giu;

/** All numbers in a text, with k / lakh multipliers resolved and number words mapped. */
export function numbersIn(text: string): NumberHit[] {
  const t = devanagariToAscii(text);
  const out: NumberHit[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(MONEY_RE.source, MONEY_RE.flags);
  while ((m = re.exec(t))) {
    if (!m[2]) continue;
    let v = parseFloat(m[2].replace(/,/g, ""));
    const mult = (m[3] || "").toLowerCase();
    if (mult === "k" || mult === "thousand" || mult === "hazaar" || mult === "hazar") v *= 1000;
    else if (mult.startsWith("la") || mult === "l") v *= 100000;
    else if (mult === "cr" || mult === "crore") v *= 10000000;
    const currency = m[1] || m[4] ? "INR" : null;
    out.push({ value: v, raw: m[0].trim(), index: m.index, money: !!(m[1] || m[3] || m[4]), currency });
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
  const wre = new RegExp(`(?<![\\p{L}])(${Object.keys(WORDS).join("|")})(?![\\p{L}])`, "giu");
  while ((m = wre.exec(t))) {
    // "do" is also an English verb; accept only before page/pages.
    const word = m[1].toLowerCase();
    if (word === "do" && !/^\s*pages?/i.test(t.slice(m.index + m[0].length))) continue;
    out.push({ value: WORDS[word], raw: m[0], index: m.index, money: false, currency: null });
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

const RANGE_RE =
  /(₹|rs\.?|inr)?\s?(\d[\d,]*(?:\.\d+)?)\s*(?:-|–|—|to|se|tak)\s*(₹|rs\.?)?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|hazaar|hazar|lakhs|lakh|lac|l|crore|cr)?(?![\p{L}])/giu;

/** Money ranges: "8-10k" → 8000–10000, "Rs 15,000 to 20,000", "1 se 2 lakh". */
export function rangesIn(text: string): RangeHit[] {
  const t = devanagariToAscii(text);
  const out: RangeHit[] = [];
  const re = new RegExp(RANGE_RE.source, RANGE_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const u = (m[5] || "").toLowerCase();
    const mult = !u ? 1 : u === "k" || u.startsWith("thou") || u.startsWith("haz") ? 1000 : u.startsWith("la") || u === "l" ? 100000 : 10000000;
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

export function datesIn(text: string): DateHit[] {
  const t = devanagariToAscii(text);
  const out: DateHit[] = [];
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
