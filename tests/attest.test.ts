/**
 * "Agreed with the client elsewhere?" on a Review card (from the 3-user test): the freelancer closes an open
 * critical decision as "confirmed by you". It must never pass as the client's words, must survive a
 * re-check, must not be asked again, and Undo must give back exactly what was there.
 */
import { describe, expect, it } from "vitest";
import { attestDecision, attestedDecisions, unattestDecision } from "../src/lib/attest";
import { composeBrief } from "../src/lib/engine/composer";
import { analyze } from "../src/lib/engine/pipeline";
import { mergeBrief } from "../src/lib/engine/versions";

const review = async (texts: string[]) => {
  const a = await analyze({ messages: texts.map((text) => ({ text })), provider: null, mode: "rules" });
  return { a, brief: composeBrief(a) };
};

describe("agreed elsewhere", () => {
  it("closes the decision as confirmed by you, drops its question, and Undo restores both", async () => {
    const { brief } = await review(["We need Home, Menu and Contact pages."]);
    const open = brief.items.find((i) => i.provenance === "open" && i.decisionKey === "pages.list")!;
    expect(open).toBeTruthy();
    const hadQ = brief.questions.some((q) => q.id === "q-pages.list");

    const b1 = attestDecision(brief, "pages.list", "Pages", "call", "only Home, Menu and Contact");
    const item = b1.items.find((i) => i.decisionKey === "pages.list" && i.provenance === "user_attested")!;
    expect(item.section).toBe("deliverables");
    expect(item.text).toBe("Pages: only Home, Menu and Contact");
    expect(item.quote).toBeUndefined(); // never shown as the client's words
    expect(attestedDecisions(b1).get("pages.list")?.how).toBe("call");
    expect(b1.questions.some((q) => q.id === "q-pages.list")).toBe(false);
    expect(b1.items.some((i) => i.provenance === "open" && i.decisionKey === "pages.list")).toBe(false);

    // the same action twice changes nothing
    expect(attestDecision(b1, "pages.list", "Pages", "meeting", "something else")).toBe(b1);

    const b2 = unattestDecision(b1, "pages.list");
    expect(b2.items.find((i) => i.id === open.id)).toMatchObject({ provenance: "open", section: open.section, text: open.text });
    expect(b2.questions.some((q) => q.id === "q-pages.list")).toBe(hadQ);
    expect(attestedDecisions(b2).size).toBe(0);
  });

  it("an empty note is refused", async () => {
    const { brief } = await review(["We need Home, Menu and Contact pages."]);
    expect(attestDecision(brief, "pages.list", "Pages", "call", "   ")).toBe(brief);
  });

  it("works for a decision with no open line (Missing): a new 'confirmed by you' line, removed again by Undo", async () => {
    const { brief } = await review(["We need Home, Menu and Contact pages."]);
    const b1 = attestDecision(brief, "budget.extra", "Extra", "meeting", "₹25,000");
    expect(b1.items.filter((i) => i.provenance === "user_attested")).toHaveLength(1);
    expect(unattestDecision(b1, "budget.extra").items).toEqual(brief.items);
  });

  it("survives a client reply: kept, its open line and its question do not come back", async () => {
    const first = await review(["We need Home, Menu and Contact pages."]);
    const b1 = attestDecision(first.brief, "pages.list", "Pages", "call", "only these three");
    const next = await review(["We need Home, Menu and Contact pages.", "Budget is Rs 20,000."]);
    const merged = mergeBrief(next.brief, b1);
    expect(attestedDecisions(merged).get("pages.list")?.note).toBe("only these three");
    expect(merged.items.some((i) => i.provenance === "open" && i.decisionKey === "pages.list")).toBe(false);
    expect(merged.questions.some((q) => q.id === "q-pages.list")).toBe(false);
  });

  it("does not raise Clarity: the readiness numbers come from the client's words only", async () => {
    const { a, brief } = await review(["We need Home, Menu and Contact pages."]);
    attestDecision(brief, "pages.list", "Pages", "call", "only these three");
    const again = await analyze({ messages: [{ text: "We need Home, Menu and Contact pages." }], provider: null, mode: "rules" });
    expect(again.readiness.clarity).toBe(a.readiness.clarity);
  });
});
