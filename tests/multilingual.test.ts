/**
 * Improvement 2: Hindi (Devanagari), Marathi and Tamil in the rule layer.
 * Rules-only analysis (no AI), so every result here is reproducible offline.
 */
import { describe, expect, it } from "vitest";
import { ADD_CUE, CHANGE_CUE, MODALITY, NEGATION, PAST, has } from "../src/lib/engine/lexicon";
import { analyze } from "../src/lib/engine/pipeline";
import { vagueHits } from "../src/lib/engine/rules";
import type { Message } from "../src/lib/engine/types";

const msg = (text: string): Message => ({ id: "m1", role: "client", version: 1, originalText: text });
const rules = (...texts: string[]) => analyze({ messages: texts.map((text) => ({ text })), provider: null, mode: "rules" });
const pick = async (text: string, key: string) => (await rules(text)).requirements.filter((r) => r.decisionKey === key);

describe("lexicon: negation", () => {
  it.each([
    ["hi", "ब्लॉग नहीं चाहिए"],
    ["hi", "ब्लॉग नही चाहिए"],
    ["mr", "ब्लॉग नको"],
    ["mr", "पेमेंट नाही"],
    ["mr", "लॉगिन असू नये"],
    ["ta", "பிளாக் வேண்டாம்"],
    ["ta", "பேமெண்ட் இல்லை"],
  ])("%s: %s", (_lang, text) => expect(has(NEGATION, text)).toBe(true));

  it("does not fire inside a longer word", () => {
    expect(has(NEGATION, "नहींतर")).toBe(false);
    expect(has(NEGATION, "माहिती")).toBe(false);
  });
});

describe("lexicon: modality, past, cues", () => {
  it("reads must / nice-to-have / optional in all three languages", () => {
    expect(has(MODALITY.required, "गैलरी ज़रूरी है")).toBe(true);
    expect(has(MODALITY.required, "गैलरी जरूरी है")).toBe(true); // nukta skipped
    expect(has(MODALITY.required, "गॅलरी पाहिजे")).toBe(true);
    expect(has(MODALITY.required, "கேலரி வேண்டும்")).toBe(true);
    expect(has(MODALITY.optional, "शक्य असल्यास ब्लॉग")).toBe(true);
    expect(has(MODALITY.optional, "முடிந்தால் பிளாக்")).toBe(true);
  });
  it("reads references to the old site", () => {
    expect(has(PAST, "पुरानी वेबसाइट में ब्लॉग था")).toBe(true);
    expect(has(PAST, "जुनी वेबसाइट")).toBe(true);
    expect(has(PAST, "பழைய வெப்சைட்")).toBe(true);
  });
  it("reads change and add cues", () => {
    expect(has(CHANGE_CUE, "माफ़ कीजिए, 3 पेज ही")).toBe(true);
    expect(has(CHANGE_CUE, "माफ कीजिए, 3 पेज ही")).toBe(true); // nukta skipped
    expect(has(CHANGE_CUE, "खरं तर बजेट 30 हजार")).toBe(true);
    expect(has(CHANGE_CUE, "மன்னிக்கவும், பட்ஜெட் 30 ஆயிரம்")).toBe(true);
    expect(has(ADD_CUE, "आणखी एक पान")).toBe(true);
    expect(has(ADD_CUE, "இன்னொரு பக்கம்")).toBe(true);
  });
});

describe("vague words", () => {
  const cats = (t: string) => vagueHits(msg(t)).map((h) => h.category);
  it.each([
    ["जल्दी से जल्दी चाहिए", "time"],
    ["लवकरात लवकर हवी", "time"],
    ["சீக்கிரம் வேண்டும்", "time"],
    ["वेबसाइट छान दिसली पाहिजे", "quality"],
    ["அழகான வெப்சைட்", "quality"],
    ["साधी वेबसाइट", "size"],
    ["சிம்பிள் வெப்சைட்", "size"],
  ])("%s → %s", (t, cat) => expect(cats(t)).toContain(cat));

  it("budget words count only near a budget cue", () => {
    expect(cats("बजेट कमी आहे")).toContain("budget");
    expect(cats("பட்ஜெட் குறைந்த")).toContain("budget");
    expect(cats("पेज कमी ठेवा")).not.toContain("budget");
  });
});

describe("rules mode reads Indic facts", () => {
  it("page counts in digits, Indic digits and number words", async () => {
    for (const [t, n] of [
      ["मुझे 3 पेज की वेबसाइट चाहिए", "3"],
      ["मुझे ३ पेज की वेबसाइट चाहिए", "3"],
      ["तीन पन्ने काफ़ी हैं", "3"],
      ["पाच पानांची वेबसाइट हवी", "5"],
      ["ஐந்து பக்கங்கள் வேண்டும்", "5"],
      ["௪ பக்கங்கள்", "4"],
    ] as const) {
      const r = await pick(t, "pages.count");
      expect(r.map((x) => x.value), t).toEqual([n]);
    }
  });
  it("an extra page is not a page count", async () => {
    expect(await pick("एक पेज और जोड़ दो", "pages.count")).toEqual([]);
    expect(await pick("ஒரு பக்கம் மேலும் வேண்டும்", "pages.count")).toEqual([]);
  });
  it("budgets in rupaye, hazaar, laakh and aayiram", async () => {
    for (const [t, n] of [
      ["बजट 25 हज़ार है", 25000],
      ["बजट 25 हजार है", 25000],
      ["बजेट २० हजार रुपये", 20000],
      ["பட்ஜெட் 20 ஆயிரத்துக்குள்", 20000],
      ["बजट डेढ़ लाख नहीं, 1 लाख", 100000],
    ] as const) {
      const r = await pick(t, "budget");
      expect(r.map((x) => Number(x.value)), t).toContain(n);
    }
  });
  it("deadlines with Indic month names", async () => {
    expect((await pick("15 दिसंबर तक चाहिए", "deadline")).length).toBe(1);
    expect((await pick("15 डिसेंबरपर्यंत हवी", "deadline")).length).toBe(1);
    expect((await pick("15 டிசம்பருக்குள் வேண்டும்", "deadline")).length).toBe(1);
  });
  it("payments, bookings and orders, with negation", async () => {
    const pay = await pick("ऑनलाइन पेमेंट नहीं चाहिए", "transactions");
    expect(pay.map((r) => [r.value, r.polarity])).toContainEqual(["payment", "exclude"]);
    const book = await pick("ऑनलाइन बुकिंग हवी", "transactions");
    expect(book.map((r) => [r.value, r.polarity])).toContainEqual(["booking", "include"]);
    const ta = await pick("முன்பதிவு வேண்டாம்", "transactions");
    expect(ta.map((r) => [r.value, r.polarity])).toContainEqual(["booking", "exclude"]);
  });
  it("page names are mapped to the English page", async () => {
    const r = await pick("होम, गैलरी और संपर्क पेज चाहिए", "pages.list");
    expect(r.map((x) => x.value).sort()).toEqual(["contact", "gallery", "home"]);
    const ta = await pick("முகப்பு, கேலரி பக்கங்கள் வேண்டும்", "pages.list");
    expect(ta.map((x) => x.value).sort()).toEqual(["gallery", "home"]);
  });
  it("every quote is an exact slice of the client's message", async () => {
    const texts = ["होम, गैलरी और संपर्क पेज चाहिए। बजट 25 हज़ार है, 15 दिसंबर तक।", "முகப்பு, கேலரி பக்கங்கள் வேண்டும். பட்ஜெட் 20 ஆயிரத்துக்குள்."];
    for (const t of texts) {
      const a = await rules(t);
      expect(a.requirements.length).toBeGreaterThan(0);
      for (const r of a.requirements) for (const e of r.evidence) expect(t.slice(e.start, e.end)).toBe(e.text);
    }
  });
});

describe("Devanagari spellings", () => {
  it("VAGUE entries accept both nukta forms", () => {
    expect(vagueHits(msg("\u095B्यादा महंगा नहीं होना चाहिए यही बजट है")).some((h) => h.category === "budget")).toBe(true);
    expect(vagueHits(msg("\u091C\u093C्यादा महंगा नहीं होना चाहिए यही बजट है")).some((h) => h.category === "budget")).toBe(true);
    expect(vagueHits(msg("ज्यादा महंगा नहीं होना चाहिए यही बजट है")).some((h) => h.category === "budget")).toBe(true);
  });
});

describe("AI-named Indic pages get their English name", () => {
  it("maps Hindi, Marathi and Tamil page names, keeps unknown ones", async () => {
    const { englishPageName } = await import("../src/lib/engine/rules");
    expect(englishPageName("होम")).toBe("Home");
    expect(englishPageName("संपर्क पेज")).toBe("Contact");
    expect(englishPageName("गॅलरी")).toBe("Gallery");
    expect(englishPageName("மெனு")).toBe("Menu");
    expect(englishPageName("தொடர்பு பக்கம்")).toBe("Contact");
    expect(englishPageName("Home")).toBeNull();
    expect(englishPageName("पूछताछ")).toBeNull();
  });

  it("the gate files an AI page named in Devanagari under its English name, quote unchanged", async () => {
    const { gateOne } = await import("../src/lib/engine/gate");
    const text = "होम, गैलरी और संपर्क पेज चाहिए।";
    const r = gateOne(
      { decisionKey: "pages.list", value: "गैलरी", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "होम, गैलरी और संपर्क पेज चाहिए" }] },
      [{ id: "m1", originalText: text, maskedText: text, at: 0 } as never],
      {},
      "ai",
      "receipt",
    );
    expect("rejectReason" in r).toBe(false);
    if ("rejectReason" in r) return;
    expect(r.value).toBe("Gallery");
    expect(text.slice(r.evidence[0].start, r.evidence[0].end)).toBe("होम, गैलरी और संपर्क पेज चाहिए");
  });
});
