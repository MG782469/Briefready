/**
 * Golden-set regression (plan 14.3 / 15: "golden set on every prompt/model/gate change").
 * Deterministic: replays the recorded live model outputs in eval/recordings through the
 * current code and fails if the measured quality drops below the floors below.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GOLDEN } from "../eval/golden";
import { aggregate, scoreCase, systemA, systemC, type CaseScore, type Recording } from "../eval/lib";
import { ALLOWED_KEYS, BASE_DECISIONS } from "../src/lib/engine/schema";

/** Floors = the measured result (eval/REPORT.md) minus a small margin; raise them, never lower them silently. */
const FLOORS = { precision: 96, recall: 88, missingRecall: 98 };

const DIR = join(__dirname, "..", "eval", "recordings");
const load = (id: string): Recording | null => (existsSync(join(DIR, `${id}.json`)) ? JSON.parse(readFileSync(join(DIR, `${id}.json`), "utf8")) : null);

describe("golden dataset", () => {
  it("has the planned 60 cases in the planned categories (plan 14.1)", () => {
    expect(GOLDEN).toHaveLength(60);
    const n = (c: string) => GOLDEN.filter((g) => g.category === c).length;
    expect([n("explicit"), n("vague"), n("hinglish"), n("negation"), n("optional"), n("past_example"), n("conflict"), n("adversarial")]).toEqual([10, 10, 10, 8, 6, 6, 4, 6]);
    expect(new Set(GOLDEN.map((g) => g.id)).size).toBe(60);
    expect(GOLDEN.filter((g) => g.split === "heldout").length).toBeGreaterThanOrEqual(15);
  });

  it("every gold quote is an exact substring of its message and every key exists", () => {
    const base = new Set(BASE_DECISIONS.map((d) => d.key));
    for (const g of GOLDEN) {
      for (const c of [...g.confirmed, ...(g.allowed ?? [])]) {
        const text = g.messages[Number((c.messageId ?? "m1").slice(1)) - 1];
        expect(text, `${g.id}: ${c.quote}`).toContain(c.quote);
        for (const k of c.key.split("|")) expect(ALLOWED_KEYS.has(k), `${g.id}: ${k}`).toBe(true);
      }
      for (const k of g.missing) expect(base.has(k), `${g.id}: ${k}`).toBe(true);
    }
  });
});

const recorded = GOLDEN.filter((g) => load(g.id));

describe.skipIf(recorded.length < 60)("golden set replay (recorded live outputs)", () => {
  it("full system meets the quality floors, and every Confirmed item has a valid receipt", async () => {
    const scores: CaseScore[] = [];
    for (const g of recorded) {
      const out = await systemC(g, load(g.id));
      for (const r of out.analysis.requirements.filter((x) => x.status === "confirmed")) {
        for (const s of r.evidence) expect(g.messages[Number(s.messageId.slice(1)) - 1].slice(s.start, s.end)).toBe(s.text);
      }
      scores.push(scoreCase(g, out));
    }
    const m = aggregate(scores);
    expect(m.precision!).toBeGreaterThanOrEqual(FLOORS.precision);
    expect(m.recall!).toBeGreaterThanOrEqual(FLOORS.recall);
    expect(m.missingRecall!).toBeGreaterThanOrEqual(FLOORS.missingRecall);
    expect(m.unsupported).toBe(0);
  });

  it("the Gate never does worse than plain extraction on precision (ablation A vs C)", async () => {
    const a = aggregate(recorded.map((g) => scoreCase(g, systemA(g, load(g.id)))));
    const c = aggregate(await Promise.all(recorded.map(async (g) => scoreCase(g, await systemC(g, load(g.id))))));
    expect(c.precision!).toBeGreaterThanOrEqual(a.precision!);
  });
});
