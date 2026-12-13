/**
 * Improvement 2: exact-span matching (V2) and offsets for Devanagari (Hindi, Marathi) and Tamil.
 * A receipt must be an exact slice of what the client typed, even when the model returns the same
 * words in another Unicode form (precomposed vs decomposed nukta, with or without zero-width joiners),
 * and it must never cut a letter from its vowel sign.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { locateExact, maskPII } from "../src/lib/engine/text";
import type { Message } from "../src/lib/engine/types";

const msg = (originalText: string): Message => ({ id: "m1", role: "client", version: 1, originalText });
const fold = (s: string) => s.replace(/[‌‍]/g, "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
const MARK = /[\p{M}‌‍]/u;
const clean = (t: string, start: number, end: number) => !MARK.test(t[start] ?? "") && !MARK.test(t[end] ?? "");

describe("V2 on Indic scripts: examples", () => {
  const PRE = "ज़"; // ज़ precomposed
  const DEC = "ज़"; // ज + ़

  it.each([
    ["precomposed text, decomposed quote", `हमें ${PRE}रूरी पेज चाहिए।`, `${DEC}रूरी पेज`],
    ["decomposed text, precomposed quote", `हमें ${DEC}रूरी पेज चाहिए।`, `${PRE}रूरी पेज`],
    ["Tamil with a zero-width non-joiner the model dropped", "எங்களுக்கு ஐந்து பக்க‌ங்கள் வேண்டும்.", "ஐந்து பக்கங்கள் வேண்டும்"],
    ["Marathi with curly quotes and double spaces", "आम्हाला  पाच पाने हवी आहेत.", "“पाच पाने हवी”"],
  ])("%s", (_, text, quote) => {
    const s = locateExact(quote, msg(text))!;
    expect(s).not.toBeNull();
    expect(text.slice(s.start, s.end)).toBe(s.text);
    expect(fold(s.text)).toBe(fold(quote.replace(/[“”]/g, "")));
    expect(clean(text, s.start, s.end)).toBe(true);
  });

  it("does not match a letter inside a different letter (ज is not ज़)", () => {
    expect(locateExact("ज", msg(`${PRE}रूरी`))).toBeNull();
    expect(locateExact("ज", msg(`${DEC}रूरी`))).toBeNull();
    expect(locateExact("क", msg("कि"))).toBeNull(); // क without its vowel sign
  });

  it("keeps offsets when phone numbers are masked inside Devanagari and Tamil text", () => {
    for (const t of ["मेरा नंबर 9876543210 है, पाच पाने हवी.", "என் எண் 9876543210, ஐந்து பக்கங்கள் வேண்டும்."]) {
      const { masked } = maskPII(t);
      expect(masked.length).toBe(t.length);
      const s = locateExact("ஐந்து பக்கங்கள்", msg(t)) ?? locateExact("पाच पाने", msg(t))!;
      expect(t.slice(s.start, s.end)).toBe(s.text);
    }
  });
});

// ------------------------------------------------------------------ property tests

const DEVA_BASE = [..."कखगजडढफयरलसहनमतपबवशअआइउएओ", ..."क़ख़ग़ज़ड़ढ़फ़य़"];
const DEVA_MARK = [..."ािीुूेैोौंँ्", "़"];
const TAMIL_BASE = [..."கஙசஞடணதநபமயரலவழளறனஅஇஉஎஒ"];
const TAMIL_MARK = [..."ாிீுூெேைொோௌ்"];

const cluster = (bases: string[], marks: string[]) =>
  fc.tuple(fc.constantFrom(...bases), fc.array(fc.constantFrom(...marks), { maxLength: 2 }), fc.boolean()).map(([b, ms, zw]) => b + ms.join("") + (zw && ms.length ? "‍" : ""));
const word = fc.oneof(fc.array(cluster(DEVA_BASE, DEVA_MARK), { minLength: 1, maxLength: 5 }), fc.array(cluster(TAMIL_BASE, TAMIL_MARK), { minLength: 1, maxLength: 5 }), fc.constantFrom(["5"], ["Rs"], ["20,000"], ["pages"]));
const text = fc.array(word, { minLength: 1, maxLength: 12 });

/** The model may return the quote in any normalisation form, with or without joiners. */
const variant = fc.constantFrom<(s: string) => string>(
  (s) => s,
  (s) => s.normalize("NFC"),
  (s) => s.normalize("NFD"),
  (s) => s.replace(/[‌‍]/g, ""),
  (s) => s.replace(/ज़/g, "ज़"),
  (s) => s.replace(/ /g, "  "),
);

describe("V2 on Indic scripts: properties", () => {
  it("any run of whole words, in any Unicode form, is found as an exact slice on letter boundaries", () => {
    fc.assert(
      fc.property(text, fc.nat(), fc.nat(), variant, (words, a, b, v) => {
        const tokens = words.map((w) => w.join(""));
        const t = tokens.join(" ");
        const i = a % tokens.length;
        const j = i + 1 + (b % (tokens.length - i));
        const quote = v(tokens.slice(i, j).join(" "));
        if (!fold(quote)) return;
        const s = locateExact(quote, msg(t));
        expect(s).not.toBeNull();
        expect(t.slice(s!.start, s!.end)).toBe(s!.text);
        expect(fold(s!.text)).toBe(fold(quote));
        expect(clean(t, s!.start, s!.end)).toBe(true);
      }),
      { numRuns: 400 },
    );
  });

  it("whatever is asked, a returned span is an exact slice that never splits a letter", () => {
    fc.assert(
      fc.property(text, fc.string({ maxLength: 12 }), fc.nat(), fc.nat(), (words, junk, a, b) => {
        const t = words.map((w) => w.join("")).join(" ");
        const i = a % t.length;
        const quote = t.slice(i, i + 1 + (b % 8)) + (b % 3 === 0 ? junk : "");
        const s = locateExact(quote, msg(t));
        if (!s) return;
        expect(t.slice(s.start, s.end)).toBe(s.text);
        expect(clean(t, s.start, s.end)).toBe(true);
        expect(s.end).toBeGreaterThan(s.start);
      }),
      { numRuns: 400 },
    );
  });

  it("masking never shifts an offset in Indic text", () => {
    fc.assert(
      fc.property(text, fc.constantFrom("9876543210", "+91 98765 43210", "client@example.com", "shop@okaxis"), (words, pii) => {
        const t = `${words.map((w) => w.join("")).join(" ")} ${pii} ${words.map((w) => w.join("")).join(" ")}`;
        expect(maskPII(t).masked.length).toBe(t.length);
      }),
      { numRuns: 200 },
    );
  });
});
