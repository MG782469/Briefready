/**
 * Reply Loop 2.0 regression on the 20 labelled reply threads (eval/threads.ts).
 * Floors = the measured result (eval/REPORT.md); raise them, never lower them silently.
 */
import { describe, expect, it } from "vitest";
import { THREADS } from "../eval/threads";
import { runThreads } from "../eval/updates";
import { ALLOWED_KEYS } from "../src/lib/engine/schema";

const RULES_FLOORS = { precision: 100, recall: 50 };

describe("reply threads", () => {
  it("has 20 threads: 14 labelled updates, 6 traps, a held-out third", () => {
    expect(THREADS).toHaveLength(20);
    expect(new Set(THREADS.map((t) => t.id)).size).toBe(20);
    expect(THREADS.reduce((n, t) => n + t.updates.length, 0)).toBe(14);
    expect(THREADS.filter((t) => !t.updates.length)).toHaveLength(6);
    expect(THREADS.filter((t) => t.split === "heldout").length).toBeGreaterThanOrEqual(6);
    for (const t of THREADS) {
      expect(t.messages.length, t.id).toBeGreaterThanOrEqual(2);
      for (const u of t.updates) {
        expect(u.key.split("|").some((k) => ALLOWED_KEYS.has(k)), `${t.id}: ${u.key}`).toBe(true);
        expect(() => new RegExp(u.match, "i")).not.toThrow();
      }
    }
  });

  it("never overwrites silently, never proposes on a trap, and meets the floors", async () => {
    const r = await runThreads();
    // no AI: rules-only on every thread
    expect(r.R.all.silent).toBe(0);
    expect(r.R.all.trapsClean).toBe(r.R.all.trapThreads);
    expect(r.R.all.precision!).toBeGreaterThanOrEqual(RULES_FLOORS.precision);
    expect(r.R.all.recall!).toBeGreaterThanOrEqual(RULES_FLOORS.recall);
    // full system on whatever is recorded
    if (r.dataset.recorded) {
      expect(r.C.all.silent).toBe(0);
      expect(r.C.all.trapsClean).toBe(r.C.all.trapThreads);
      expect(r.C.all.precision ?? 100).toBeGreaterThanOrEqual(90);
    }
  });
});
