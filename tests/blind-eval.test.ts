/**
 * The blind set: 10 real client messages (eval/blind.ts), labels committed before the first run.
 * The first run found 5 bugs; these tests keep them fixed on the recorded live answers.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aggregate, scoreCase, systemC, type CaseScore, type Recording } from "../eval/lib";
import { BLIND, BLIND2, BLIND_FIRST_RUN } from "../eval/blind";
import { GOLDEN } from "../eval/golden";
import { MULTILINGUAL } from "../eval/multilingual";

const DIR = join(__dirname, "..", "eval", "recordings");
const load = (id: string) => JSON.parse(readFileSync(join(DIR, `${id}.json`), "utf8")) as Recording;

describe("blind dataset", () => {
  it("has 10 cases with unique ids and exact gold quotes", () => {
    expect(BLIND).toHaveLength(10);
    const ids = [...BLIND, ...BLIND2, ...GOLDEN, ...MULTILINGUAL].map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of [...BLIND, ...BLIND2])
      for (const c of [...g.confirmed, ...(g.allowed ?? [])]) {
        const msg = g.messages[Number((c.messageId ?? "m1").slice(1)) - 1];
        expect(msg.includes(c.quote), `${g.id}: ${c.quote}`).toBe(true);
      }
  });
  it("keeps the first-run (blind) numbers on record", () => {
    expect(BLIND_FIRST_RUN?.precision).toBe(83.3);
    expect(BLIND_FIRST_RUN?.recall).toBe(73.9);
    expect(BLIND_FIRST_RUN?.bugs).toHaveLength(5);
  });
});

describe("full system on the blind set (recorded live answers)", () => {
  const recorded = BLIND.filter((g) => existsSync(join(DIR, `${g.id}.json`)));
  it.skipIf(recorded.length < BLIND.length)("nothing unsupported, and the five bugs from the first run stay fixed", async () => {
    const scores: CaseScore[] = [];
    for (const g of recorded) scores.push(scoreCase(g, await systemC(g, load(g.id))));
    const all = aggregate(scores);
    expect(all.unsupported).toBe(0);
    expect(all.precision!).toBeGreaterThanOrEqual(95);
    const wrong = scores.flatMap((s) => s.wrong.map((w) => `${s.id}:${w.key}`));
    for (const bug of ["bl-02:deadline", "bl-02:pages.list", "bl-03:deadline", "bl-05:budget", "bl-08:transactions"]) expect(wrong, bug).not.toContain(bug);
  });
});

describe("blind set 2: re-measure on 10 new real messages (recorded live answers)", () => {
  const recorded = BLIND2.filter((g) => existsSync(join(DIR, `${g.id}.json`)));
  it("has 10 cases", () => expect(BLIND2).toHaveLength(10));
  it.skipIf(recorded.length < BLIND2.length)("never confirms a quote that is not in the client's text; precision at least 90%", async () => {
    const scores: CaseScore[] = [];
    for (const g of recorded) scores.push(scoreCase(g, await systemC(g, load(g.id))));
    const all = aggregate(scores);
    expect(all.unsupported).toBe(0);
    expect(all.precision!).toBeGreaterThanOrEqual(90);
  });
});
