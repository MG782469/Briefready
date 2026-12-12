/**
 * Improvement 2: client questions in the client's own language and script.
 */
import { describe, expect, it } from "vitest";
import { composeBrief } from "../src/lib/engine/composer";
import { QUESTION_TR, detectLanguage } from "../src/lib/engine/i18n";
import { analyze } from "../src/lib/engine/pipeline";
import { inLang, questionsAsText } from "../src/lib/engine/questions";
import { DECISION_BY_KEY } from "../src/lib/engine/schema";

const rules = (...texts: string[]) => analyze({ messages: texts.map((text) => ({ text })), provider: null, mode: "rules" });

describe("language detection", () => {
  it.each([
    ["Need a website for my bakery with 5 pages.", "en"],
    ["Mujhe bakery ke liye website chahiye, 5 pages aur jaldi chahiye.", "hinglish"],
    ["मुझे अपनी बेकरी के लिए वेबसाइट चाहिए, बजट 20 हज़ार है।", "hi"],
    ["मला माझ्या बेकरीसाठी वेबसाइट हवी आहे, बजेट 20 हजार आहे.", "mr"],
    ["எங்கள் பேக்கரிக்கு ஒரு வெப்சைட் வேண்டும், பட்ஜெட் 20 ஆயிரம்.", "ta"],
    ["", "en"],
    ["😀 🙏", "en"],
  ])("%s → %s", (t, lang) => expect(detectLanguage([t])).toBe(lang));

  it("a few English words inside a Hindi message do not flip it to English", () => {
    expect(detectLanguage(["मुझे Home, Gallery और Contact पेज चाहिए, WhatsApp button भी।"])).toBe("hi");
  });
});

describe("fixed translations", () => {
  it("every decision question has a Hinglish, Hindi, Marathi and Tamil version", () => {
    for (const key of Object.keys(DECISION_BY_KEY)) {
      const row = QUESTION_TR[key];
      expect(row, key).toBeDefined();
      for (const l of ["hinglish", "hi", "mr", "ta"] as const) {
        expect(row[l][0].trim().length, `${key} ${l}`).toBeGreaterThan(5);
        expect(row[l][1].length, `${key} ${l} options`).toBe(DECISION_BY_KEY[key].options.length);
      }
    }
  });
  it("each translation is in its own script", () => {
    for (const [key, row] of Object.entries(QUESTION_TR)) {
      expect(/[ऀ-ॿ]/.test(row.hi[0]), `${key} hi`).toBe(true);
      expect(/[ऀ-ॿ]/.test(row.mr[0]), `${key} mr`).toBe(true);
      expect(/[஀-௿]/.test(row.ta[0]), `${key} ta`).toBe(true);
      expect(/^[\x00-\x7F—₹]+$/.test(row.hinglish[0]), `${key} hinglish is Latin script`).toBe(true);
    }
  });
});

describe("questions go out in the client's language", () => {
  it("a Hindi brief starts in Hindi, quotes the client's own words, and keeps the brief in English", async () => {
    const a = await rules("मुझे अपनी बेकरी के लिए वेबसाइट चाहिए। जल्दी से जल्दी चाहिए, बजट कम है।");
    expect(a.language).toBe("hi");
    const b = composeBrief(a);
    expect(b.lang).toBe("hi");
    const msg = questionsAsText(b.questions, "whatsapp", "hi");
    expect(msg).toMatch(/^नमस्ते!/);
    expect(msg).toContain('"जल्दी से जल्दी"');
    // the brief itself stays English
    expect(b.title).toMatch(/^Project brief/);
  });
  it("Marathi and Tamil briefs start in their own language", async () => {
    expect(composeBrief(await rules("मला वेबसाइट हवी आहे, लवकरात लवकर हवी.")).lang).toBe("mr");
    expect(composeBrief(await rules("எனக்கு ஒரு வெப்சைட் சீக்கிரம் வேண்டும்.")).lang).toBe("ta");
    expect(composeBrief(await rules("Mujhe website chahiye jaldi se, budget kam hai.")).lang).toBe("hinglish");
    expect(composeBrief(await rules("Need a website quickly.")).lang).toBe("en");
  });
  it("every generated question has all three versions", async () => {
    for (const t of ["Need a website.", "मुझे वेबसाइट चाहिए, होम और गैलरी पेज।", "Need Home and Gallery pages, online booking, logo I will send."]) {
      const a = await rules(t);
      for (const q of a.questions) for (const l of ["hinglish", "hi", "mr", "ta"] as const) expect(q.tr?.[l]?.text, `${q.id} ${l}`).toBeTruthy();
    }
  });
  it("Hinglish in, Hinglish out: the client's own words are quoted", async () => {
    const a = await rules("Bhai mere cafe ke liye website chahiye, jaldi chahiye, budget thoda kam hai.");
    expect(a.language).toBe("hinglish");
    const b = composeBrief(a);
    const msg = questionsAsText(b.questions, "whatsapp", b.lang);
    expect(msg).toMatch(/^Namaste!/);
    expect(msg).toMatch(/Aapne "[^"]*jaldi[^"]*" likha tha/);
  });
  it("a question with no translation is sent in English and says so", () => {
    const q = { text: "Any colour preference?", options: [] };
    expect(inLang(q, "ta")).toEqual({ text: "Any colour preference?", options: [], translated: false });
    expect(questionsAsText([q], "email", "ta")).toContain("Any colour preference?");
  });
  it("email in Marathi uses the Marathi wrapper and option label", () => {
    const out = questionsAsText([{ text: "x", options: ["a", "b"], tr: { mr: { text: "प्रश्न", options: ["हो", "नाही"] } } }], "email", "mr");
    expect(out).toContain("1. प्रश्न");
    expect(out).toContain("पर्याय: हो / नाही");
    expect(out.startsWith("नमस्कार,")).toBe(true);
  });
});
