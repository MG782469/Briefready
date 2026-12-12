/**
 * Improvement 2 floors: the 30-case Hindi / Marathi / Tamil set (eval/multilingual.ts).
 * Floors only move up. Rules-only must never confirm anything wrong in these scripts.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aggregate, scoreCase, systemC, systemR, type CaseScore, type Recording } from "../eval/lib";
import { GOLDEN } from "../eval/golden";
import { MULTILINGUAL } from "../eval/multilingual";

describe("multilingual dataset", () => {
  it("has 10 cases per language, 3 held out each, unique ids", () => {
    for (const l of ["hi", "mr", "ta"] as const) {
      const xs = MULTILINGUAL.filter((g) => g.lang === l);
      expect(xs.length, l).toBe(10);
      expect(xs.filter((g) => g.split === "heldout").length, l).toBe(3);
    }
    const ids = [...MULTILINGUAL, ...GOLDEN].map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("every gold quote is an exact substring of its message, in the case's script", () => {
    for (const g of MULTILINGUAL) {
      const script = g.lang === "ta" ? /[஀-௿]/ : /[ऀ-ॿ]/;
      expect(g.messages.every((m) => script.test(m)), g.id).toBe(true);
      for (const c of [...g.confirmed, ...(g.allowed ?? [])]) {
        const msg = g.messages[Number((c.messageId ?? "m1").slice(1)) - 1];
        expect(msg.includes(c.quote), `${g.id}: ${c.quote}`).toBe(true);
      }
    }
  });
});

describe("rules-only floors on Hindi, Marathi and Tamil", () => {
  it("precision 100%, nothing unsupported, recall at or above the floor in every language", async () => {
    const scores: CaseScore[] = [];
    for (const g of MULTILINGUAL) scores.push(scoreCase(g, await systemR(g)));
    const all = aggregate(scores);
    expect(all.precision).toBe(100);
    expect(all.unsupported).toBe(0);
    expect(all.recall!).toBeGreaterThanOrEqual(30);
    for (const l of ["hi", "mr", "ta"]) {
      const m = aggregate(scores.filter((s) => s.lang === l));
      expect(m.precision, l).toBe(100);
      expect(m.recall!, l).toBeGreaterThanOrEqual(25);
    }
  });
});

describe("full system on the multilingual set (when recorded)", () => {
  const DIR = join(__dirname, "..", "eval", "recordings");
  const recorded = MULTILINGUAL.filter((g) => existsSync(join(DIR, `${g.id}.json`)));
  it.skipIf(!recorded.length)("never confirms a quote that is not in the client's text; precision at least 90%", async () => {
    const scores: CaseScore[] = [];
    for (const g of recorded) {
      const rec = JSON.parse(readFileSync(join(DIR, `${g.id}.json`), "utf8")) as Recording;
      scores.push(scoreCase(g, await systemC(g, rec)));
    }
    const all = aggregate(scores);
    expect(all.unsupported).toBe(0);
    expect(all.precision ?? 100).toBeGreaterThanOrEqual(90);
  });
});
