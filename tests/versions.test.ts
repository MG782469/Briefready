/**
 * Brief versions v1 -> v2 -> v3 with diffs, and the freelancer's edits surviving a client reply.
 */
import { describe, expect, it } from "vitest";
import { composeBrief, type Brief } from "../src/lib/engine/composer";
import { applyUpdates } from "../src/lib/engine/ledger";
import { analyze } from "../src/lib/engine/pipeline";
import { SAMPLES, fixtureProvider } from "../src/lib/engine/samples";
import { diffVersions, mergeBrief, onAnalysis, recordApplied, refreshCurrent, snapshot } from "../src/lib/engine/versions";

const run = (messages: string[]) => analyze({ messages: messages.map((text) => ({ text })), provider: fixtureProvider(messages), mode: "ai", recorded: true });
const trap = [SAMPLES[2].messages[0], SAMPLES[2].reply!];

describe("brief versions", () => {
  it("v1 -> v2 on a reply; applying the update shows as a change with both receipts", async () => {
    const a1 = await run(trap.slice(0, 1));
    const b1 = composeBrief(a1);
    let versions = onAnalysis([], trap.slice(0, 1), b1, a1.readiness, new Date("2026-12-12T10:00:00Z"));
    expect(versions.map((v) => [v.n, v.messageId])).toEqual([[1, "m1"]]);

    const raw = await run(trap);
    const b2 = mergeBrief(composeBrief(raw), b1);
    versions = onAnalysis(versions, trap, b2, raw.readiness, new Date("2026-12-12T11:00:00Z"));
    expect(versions.map((v) => [v.n, v.messageId, v.message])).toEqual([
      [1, "m1", trap[0]],
      [2, "m2", trap[1]],
    ]);
    // before applying: 5 pages left the deliverables (now open), the gallery was added
    const pending = diffVersions(versions[0].items, versions[1].items);
    expect(pending.find((e) => e.kind === "removed")?.text).toBe("5 pages in total");
    expect(pending.find((e) => e.kind === "added")).toMatchObject({ text: "Gallery page", messageId: "m2", who: "client" });

    const applied = applyUpdates(raw, [raw.updates[0].id]);
    const b3 = mergeBrief(composeBrief(applied), b2);
    versions = recordApplied(refreshCurrent(versions, b3, applied.readiness), { id: raw.updates[0].id, text: "5 pages in total → 3 pages in total" });
    const diff = diffVersions(versions[0].items, versions[1].items);
    expect(diff[0]).toMatchObject({ kind: "changed", from: "5 pages in total", text: "3 pages in total", messageId: "m2", update: { cue: "Actually", fromMessageId: "m1" } });
    expect(versions[1].applied.map((x) => x.text)).toEqual(["5 pages in total → 3 pages in total"]);
    // v1 stays frozen
    expect(versions[0].items.some((i) => i.text === "5 pages in total")).toBe(true);
  });

  it("a third message adds v3 and keeps v1 and v2 unchanged", async () => {
    const a = await run(trap.slice(0, 1));
    const b = composeBrief(a);
    const v2 = onAnalysis(onAnalysis([], trap.slice(0, 1), b, a.readiness), trap, b, a.readiness);
    const v3 = onAnalysis(v2, [...trap, "Budget 15k hai."], b, a.readiness);
    expect(v3.map((v) => v.n)).toEqual([1, 2, 3]);
    expect(v3[0]).toEqual(v2[0]);
    expect(v3[1]).toEqual(v2[1]);
    // re-checking the same messages refreshes the current version instead of adding one
    expect(onAnalysis(v3, [...trap, "Budget 15k hai."], b, a.readiness)).toHaveLength(3);
    // a new first message starts a new thread
    expect(onAnalysis(v3, ["Different request."], b, a.readiness)).toHaveLength(1);
  });
});

describe("mergeBrief keeps the freelancer's work across a reply", () => {
  it("keeps wording edits, ticks, own items, notes and deletions", async () => {
    const a1 = await run(trap.slice(0, 1));
    const b1 = composeBrief(a1);
    const out = b1.items.find((i) => i.section === "out")!;
    const pages = b1.items.find((i) => i.text === "5 pages in total")!;
    const goal = b1.items.find((i) => i.key === "t:goal")!;
    const edited: Brief = {
      ...b1,
      notes: "Call on Monday",
      removed: [goal.key!],
      items: [
        ...b1.items.filter((i) => i.id !== goal.id).map((i) => (i.id === out.id ? { ...i, text: "No payment gateway", edited: true, originalText: i.text } : i.id === pages.id ? { ...i, done: true } : i)),
        { id: "u-1", section: "deliverables", text: "Hosting for one year", provenance: "user_added" },
      ],
    };
    const fresh = composeBrief(await run(trap));
    const merged = mergeBrief(fresh, edited);
    expect(merged.items.find((i) => i.key === out.key)).toMatchObject({ text: "No payment gateway", edited: true, originalText: "No online payments" });
    expect(merged.items.some((i) => i.text === "Hosting for one year" && i.provenance === "user_added")).toBe(true);
    expect(merged.items.some((i) => i.key === "t:goal")).toBe(false);
    expect(merged.notes).toBe("Call on Monday");
    // the edit belongs to that exact client answer: a different answer does not inherit it
    expect(merged.items.find((i) => i.text === "Gallery page")?.edited).toBeFalsy();
  });

  it("snapshots are plain data (safe to store)", async () => {
    const a = await run(trap.slice(0, 1));
    const s = snapshot(composeBrief(a));
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(new Set(s.map((x) => x.slot)).size).toBeGreaterThan(5);
  });
});
