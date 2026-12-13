/**
 * Human-review bookkeeping: every id listed as reviewed must name a real case, once. A typo would
 * otherwise go unnoticed and /diagnostics would under-count (or a removed case would linger).
 */
import { describe, expect, it } from "vitest";
import { GOLDEN, REVIEWED_IDS } from "../eval/golden";
import { MULTILINGUAL, MULTILINGUAL_REVIEWED } from "../eval/multilingual";
import { THREADS, THREADS_REVIEWED } from "../eval/threads";

const sets = [
  { name: "golden set", ids: REVIEWED_IDS, cases: GOLDEN },
  { name: "reply threads", ids: THREADS_REVIEWED, cases: THREADS },
  { name: "multilingual set", ids: MULTILINGUAL_REVIEWED, cases: MULTILINGUAL },
];

describe("reviewed-id lists", () => {
  for (const { name, ids, cases } of sets) {
    it(`${name}: every reviewed id is a real case, listed once, and marks it reviewed`, () => {
      const known = new Set(cases.map((c) => c.id));
      expect(ids.filter((id) => !known.has(id))).toEqual([]);
      expect(new Set(ids).size).toBe(ids.length);
      expect(cases.filter((c) => c.reviewed).map((c) => c.id).sort()).toEqual([...ids].sort());
    });
  }
});
