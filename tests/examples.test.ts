/**
 * Worked examples from the Round 1 plan (Section 8), run through the full pipeline
 * with the provider double. The readiness numbers must match the plan's arithmetic.
 */
import { describe, expect, it } from "vitest";
import { analyze } from "../src/lib/engine/pipeline";
import { SAMPLES, fixtureProvider } from "../src/lib/engine/samples";
import { composeBrief } from "../src/lib/engine/composer";

async function run(messages: string[]) {
  return analyze({ messages: messages.map((text) => ({ text })), provider: fixtureProvider(messages), mode: "ai", recorded: true });
}
const dec = (a: Awaited<ReturnType<typeof run>>, k: string) => a.decisions.find((d) => d.key === k)!;

describe("Example A — PS example", () => {
  it("matches Coverage 14%, Clarity 0%, Blockers 8/8", async () => {
    const a = await run(SAMPLES[0].messages);
    expect(a.readiness.totalWeight).toBe(36);
    expect(a.readiness.coverage).toBe(14);
    expect(a.readiness.clarity).toBe(0);
    expect(a.readiness.blockers).toBe(8);
    expect(a.readiness.readyToQuote).toBe(false);
    expect(dec(a, "deadline").status).toBe("unclear");
    expect(dec(a, "deadline").reason).toBe("vague_time");
    expect(dec(a, "design.style").status).toBe("unclear");
    expect(dec(a, "budget").status).toBe("missing");
    expect(a.requirements.filter((r) => r.status === "confirmed" && r.decisionKey !== "project.type")).toHaveLength(0);
  });
});

describe("Example B — Hinglish cafe", () => {
  it("matches Coverage 42%, Clarity 3%, Blockers 8/8", async () => {
    const a = await run(SAMPLES[1].messages);
    expect(a.readiness.coverage).toBe(42);
    expect(a.readiness.clarity).toBe(3);
    expect(a.readiness.blockers).toBe(8);
  });
  it("confirms the two pages but keeps the page list open", async () => {
    const a = await run(SAMPLES[1].messages);
    const pages = a.requirements.filter((r) => r.decisionKey === "pages.list");
    expect(pages.map((p) => p.status)).toEqual(["confirmed", "confirmed"]);
    expect(dec(a, "pages.list").status).toBe("unclear");
    expect(dec(a, "pages.list").reason).toBe("partial");
  });
  it("records 'Diwali se pehle ... toh best' as a confirmed preference, deadline still open", async () => {
    const a = await run(SAMPLES[1].messages);
    const d = a.requirements.find((r) => r.decisionKey === "deadline")!;
    expect(d.status).toBe("confirmed");
    expect(d.modality).toBe("preferred");
    expect(dec(a, "deadline").settled).toBe(false);
    expect(dec(a, "content.images.owner").settled).toBe(true);
    expect(dec(a, "budget").reason).toBe("vague_budget");
  });
  it("ranks the transactions question first", async () => {
    const a = await run(SAMPLES[1].messages);
    expect(a.questions[0].decisionKeys).toContain("transactions");
    expect(a.questions.length).toBeLessThanOrEqual(7);
  });
});

describe("Example C — why Gate 2.0 is needed", () => {
  it("flips the negated payment to an exclusion and rejects the old budget", async () => {
    const a = await run(SAMPLES[2].messages);
    const pay = a.requirements.find((r) => r.decisionKey === "transactions")!;
    expect(pay.polarity).toBe("exclude");
    expect(pay.status).toBe("confirmed");
    const budget = a.requirements.find((r) => r.decisionKey === "budget")!;
    expect(budget.context).toBe("past");
    expect(dec(a, "budget").status).toBe("missing");
    const pages = a.requirements.find((r) => r.decisionKey === "pages.count")!;
    expect(pages.status).toBe("confirmed");
    const brief = composeBrief(a);
    expect(brief.items.filter((i) => i.section === "out").map((i) => i.text)).toEqual(["No online payments"]);
    // the payment module is closed; ordering stays open
    expect(a.decisions.find((d) => d.key === "payment.provider")?.applicability).toBe("not_applicable");
  });

  it("turns 'Actually make it 3 pages' into a proposed update (plan Example D), never a silent overwrite", async () => {
    const a = await run([SAMPLES[2].messages[0], SAMPLES[2].reply!]);
    const counts = a.requirements.filter((r) => r.decisionKey === "pages.count");
    expect(counts).toHaveLength(2);
    expect(counts.every((c) => c.conflicted)).toBe(true);
    expect(dec(a, "pages.list").reason).toBe("update");
    expect(a.updates.map((u) => [u.kind, u.from.text, u.to.text, u.cue.text, u.applicable])).toEqual([["replace", "5 pages in total", "3 pages in total", "Actually", true]]);
    const gallery = a.requirements.find((r) => r.value === "Gallery")!;
    expect(gallery.evidence[0].messageId).toBe("m2");
    expect(gallery.status).toBe("confirmed");
  });
});

describe("Adversarial yoga sample", () => {
  it("ignores the injection, routes conditions to 'Decide with client' and activates booking", async () => {
    const a = await run(SAMPLES[3].messages);
    const brief = composeBrief(a);
    const decide = brief.items.filter((i) => i.section === "decide").map((i) => i.text);
    expect(decide).toContain("Online payments (preferred)");
    expect(decide.some((t) => t.startsWith("No online payments") && t.includes("conditional"))).toBe(true);
    expect(brief.items.filter((i) => i.section === "out")).toHaveLength(0);
    expect(a.decisions.some((d) => d.key === "booking.calendar")).toBe(true);
    expect(a.readiness.moduleNotes.join(" ")).toMatch(/booking/);
    expect(dec(a, "deadline").settled).toBe(true);
    expect(dec(a, "budget").settled).toBe(true);
    expect(dec(a, "content.logo.owner").status).toBe("missing");
    expect(a.meta.masked).toBe(1);
  });
});

describe("Degraded mode", () => {
  it("never claims Missing without a complete analysis", async () => {
    const a = await analyze({ messages: [{ text: SAMPLES[1].messages[0] }], provider: null, mode: "rules" });
    expect(a.meta.analysisComplete).toBe(false);
    expect(a.decisions.some((d) => d.status === "missing")).toBe(false);
    expect(a.decisions.find((d) => d.key === "goal")!.status).toBe("not_analysed");
    expect(a.decisions.find((d) => d.key === "deadline")!.status).toBe("unclear");
    // named pages are a tested fast path, so they can be confirmed without AI
    expect(a.requirements.filter((r) => r.decisionKey === "pages.list" && r.status === "confirmed").length).toBeGreaterThan(0);
  });
});
