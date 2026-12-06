/**
 * Metamorphic + normalisation tests (plan 14.3). Different wordings of the same request must
 * give the same normalised requirements; values are normalised but quotes stay as written, and
 * nothing unstated (currency, year) is ever added.
 */
import { describe, expect, it } from "vitest";
import { gateAll, resetIds } from "../src/lib/engine/gate";
import { analyze } from "../src/lib/engine/pipeline";
import { hintsFor } from "../src/lib/engine/rules";
import { datesIn, numbersIn, valueToNumber } from "../src/lib/engine/normalize";
import { maskPII } from "../src/lib/engine/text";
import type { Message } from "../src/lib/engine/types";

const msg = (t: string): Message => ({ id: "m1", role: "client", version: 1, originalText: t });

/** The same request three ways (plan 14.3). Currency is stated in all three. */
const VARIANTS = [
  { text: "Build a 3-page website for Rs 15,000", pages: ["3", "3-page website"], budget: ["Rs 15,000", "for Rs 15,000"] },
  { text: "Rs 15,000 is my budget. I need three pages.", pages: ["three", "I need three pages"], budget: ["Rs 15,000", "Rs 15,000 is my budget"] },
  { text: "Bhai 3 pages ki website, budget Rs 15k", pages: ["3", "3 pages ki website"], budget: ["Rs 15k", "budget Rs 15k"] },
];

function normalised(text: string, pages: string[], budget: string[]) {
  resetIds();
  const m = msg(text);
  const { accepted } = gateAll(
    [
      { decisionKey: "pages.count", value: pages[0], modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: pages[1] }] },
      { decisionKey: "budget", value: budget[0], unit: "INR", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: budget[1] }] },
    ],
    [m],
    { m1: maskPII(text).masked },
    "ai",
  );
  return accepted.map((r) => ({ key: r.decisionKey, value: r.value, unit: r.unit, polarity: r.polarity, context: r.context })).sort((a, b) => a.key.localeCompare(b.key));
}

describe("metamorphic: three wordings, one meaning", () => {
  it("the Gate normalises all three to pages = 3 and budget = 15000 INR", () => {
    const outs = VARIANTS.map((v) => normalised(v.text, v.pages, v.budget));
    expect(outs[0]).toEqual([
      { key: "budget", value: "15000", unit: "INR", polarity: "include", context: "current" },
      { key: "pages.count", value: "3", unit: null, polarity: "include", context: "current" },
    ]);
    expect(outs[1]).toEqual(outs[0]);
    expect(outs[2]).toEqual(outs[0]);
  });

  it("the stored quote stays exactly as the client wrote it", () => {
    resetIds();
    const v = VARIANTS[2];
    const { accepted } = gateAll([{ decisionKey: "budget", value: "15000", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "BUDGET rs 15K" }] }], [msg(v.text)], { m1: v.text }, "ai");
    expect(accepted[0].evidence[0].text).toBe("budget Rs 15k");
  });

  it("rules-only mode finds the same page count and amount in every wording", async () => {
    for (const v of VARIANTS) {
      const hints = hintsFor(msg(v.text));
      expect(hints.filter((h) => h.kind === "money").map((h) => valueToNumber(h.span.text))).toEqual([15000]);
      const a = await analyze({ messages: [{ text: v.text }], provider: null, mode: "rules" });
      const count = a.requirements.find((r) => r.decisionKey === "pages.count");
      expect(count && valueToNumber(count.value)).toBe(3);
    }
  });

  it("adding a polite greeting or changing case does not change the result", () => {
    const base = normalised(VARIANTS[0].text, VARIANTS[0].pages, VARIANTS[0].budget);
    const t = "Hello sir, hope you are well! " + VARIANTS[0].text.toUpperCase();
    const louder = normalised(t, ["3", "3-PAGE WEBSITE"], ["RS 15,000", "FOR RS 15,000"]);
    expect(louder).toEqual(base);
  });

  it("moving the money from one clause to another keeps the value", () => {
    const a = numbersIn("budget is Rs 15,000 and 3 pages").filter((n) => n.money).map((n) => n.value);
    const b = numbersIn("3 pages, and the budget is Rs 15,000").filter((n) => n.money).map((n) => n.value);
    expect(a).toEqual(b);
  });
});

describe("normalisation (plan 14.3)", () => {
  it('"budget 15k" -> 15000 with currency unknown', () => {
    const [n] = numbersIn("budget 15k");
    expect(n.value).toBe(15000);
    expect(n.currency).toBeFalsy();
  });

  it('"20 Dec" -> day + month, year unknown', () => {
    const [d] = datesIn("live by 20 Dec");
    expect(d.day).toBe(20);
    expect(d.month).toBe(12);
    expect(d.year ?? null).toBeNull();
  });

  it('"three pages" -> 3', () => {
    expect(valueToNumber("three")).toBe(3);
  });

  it("an unstated currency is never added, even if the model says INR", () => {
    resetIds();
    const t = "budget 15k";
    const { accepted } = gateAll([{ decisionKey: "budget", value: "15000", unit: "INR", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "budget 15k" }] }], [msg(t)], { m1: t }, "ai");
    expect(accepted[0].value).toBe("15000");
    expect(accepted[0].unit).toBeNull();
  });

  it("an unstated year is removed from a date value", () => {
    resetIds();
    const t = "Launch by 20 Jan.";
    const { accepted } = gateAll([{ decisionKey: "deadline", value: "20 Jan 2027", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "Launch by 20 Jan" }] }], [msg(t)], { m1: t }, "ai");
    expect(accepted[0].value).not.toMatch(/2027/);
  });

  it('"25 hazaar" and "1.5 lakh" are read as amounts', () => {
    expect(numbersIn("Budget 25 hazaar hai")[0].value).toBe(25000);
    expect(numbersIn("budget 1.5 lakh")[0].value).toBe(150000);
  });
});

import { rangesIn as _rangesIn, numbersIn as _numbersIn } from "../src/lib/engine/normalize";
import { gateOne as _gateOne } from "../src/lib/engine/gate";
import { maskPII as _maskPII } from "../src/lib/engine/text";

describe("budget ranges", () => {
  it("'8-10k', '8 se 10 hazaar' and 'Rs 15,000 to 20,000' read as ranges", () => {
    expect(_rangesIn("Budget 8-10k ke aas-paas")[0]).toMatchObject({ lo: 8000, hi: 10000 });
    expect(_rangesIn("8 se 10 hazaar tak")[0]).toMatchObject({ lo: 8000, hi: 10000 });
    expect(_rangesIn("Rs 15,000 to 20,000")[0]).toMatchObject({ lo: 15000, hi: 20000, currency: "INR" });
    expect(_rangesIn("2-3 pages in 10-12 days")).toHaveLength(0);
    expect(_numbersIn("8-10k").map((n) => n.value)).toEqual([8000, 10000]);
  });
  it("a budget range binds as the whole range, never as one end", () => {
    const text = "Budget wahi 8-10k ke aas-paas socha hai.";
    const m = { id: "m1", originalText: text, seenText: _maskPII(text).masked } as never;
    for (const value of ["8", "8-10k", "8000-10000", "10k"]) {
      const r = _gateOne({ decisionKey: "budget", value, evidence: [{ messageId: "m1", quote: "8-10k" }] }, [m], { m1: _maskPII(text).masked }, "ai");
      expect("rejectReason" in r ? null : r.value).toBe("8000-10000");
    }
  });
});
