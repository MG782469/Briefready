/**
 * Property-based tests (plan 14.3, fast-check): invariants that must hold for ANY input,
 * not just the examples we thought of.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { composeBrief } from "../src/lib/engine/composer";
import { decisionMap } from "../src/lib/engine/coverage";
import { gateAll, resetIds } from "../src/lib/engine/gate";
import { analyze, type Provider } from "../src/lib/engine/pipeline";
import { ALLOWED_KEYS, BASE_DECISIONS } from "../src/lib/engine/schema";
import { locateExact, maskPII } from "../src/lib/engine/text";
import type { Message, Requirement } from "../src/lib/engine/types";

const KEYS = [...ALLOWED_KEYS];
const WORDS = ["website", "need", "pages", "Home", "Menu", "Contact", "budget", "Rs", "15,000", "20k", "not", "nahi", "chahiye", "by", "20", "Jan", "if", "possible", "my", "old", "site", "jaldi", "modern", "booking", "payment", "online", "we", "will", "provide", "photos", "agar", "toh", ".", ",", "!"];

/** Client-like text built from a vocabulary that hits the lexicons. */
const clientText = fc
  .array(fc.oneof(fc.constantFrom(...WORDS), fc.string({ minLength: 1, maxLength: 6 }), fc.constantFrom("9876543210", "a.b@example.com", "shop@okaxis", "🙏", "मुझे", "\n")), { minLength: 1, maxLength: 40 })
  .map((ws) => ws.join(" "));

/** A candidate whose quote is either a real substring, a mangled one, or invented. */
const candidateFor = (text: string) =>
  fc.record({
    decisionKey: fc.oneof(fc.constantFrom(...KEYS), fc.string()),
    value: fc.oneof(fc.constant(null), fc.constantFrom("5", "Rs 15,000", "20 Jan", "Home", "jaldi"), fc.string({ maxLength: 8 })),
    modality: fc.constantFrom("required", "preferred", "optional", "conditional", "unknown", "bogus"),
    polarity: fc.constantFrom("include", "exclude"),
    context: fc.constantFrom("current", "past", "example", "unknown"),
    quote: fc.oneof(
      fc.tuple(fc.nat(text.length), fc.nat(30)).map(([a, n]) => text.slice(a, a + 1 + n)),
      fc.tuple(fc.nat(text.length), fc.nat(30)).map(([a, n]) => text.slice(a, a + 1 + n).toUpperCase().replace(/ /g, "  ")),
      fc.string({ minLength: 1, maxLength: 20 }),
    ),
  });

const msg = (t: string, id = "m1"): Message => ({ id, role: "client", version: 1, originalText: t });

describe("Gate invariants", () => {
  it("every accepted record's evidence is sliced verbatim from the original message", () => {
    fc.assert(
      fc.property(clientText.chain((t) => fc.tuple(fc.constant(t), fc.array(candidateFor(t), { maxLength: 12 }))), ([text, cands]) => {
        resetIds();
        const m = msg(text);
        const seen = { m1: maskPII(text).masked };
        const raw = cands.map((c) => ({ ...c, evidence: [{ messageId: "m1", quote: c.quote }] }));
        const { accepted } = gateAll(raw, [m], seen, "ai");
        for (const r of accepted) {
          expect(r.evidence.length).toBeGreaterThan(0);
          for (const s of r.evidence) expect(text.slice(s.start, s.end)).toBe(s.text);
          expect(ALLOWED_KEYS.has(r.decisionKey)).toBe(true);
          expect(r.provenance).toBe("client");
        }
      }),
      { numRuns: 300 },
    );
  });

  it("nothing about a past project or an example is ever Confirmed", () => {
    fc.assert(
      fc.property(clientText.chain((t) => fc.tuple(fc.constant(t), fc.array(candidateFor(t), { maxLength: 8 }))), ([text, cands]) => {
        resetIds();
        const { accepted } = gateAll(cands.map((c) => ({ ...c, evidence: [{ messageId: "m1", quote: c.quote }] })), [msg(text)], { m1: maskPII(text).masked }, "ai");
        for (const r of accepted) if (r.context === "past" || r.context === "example") expect(r.status).not.toBe("confirmed");
      }),
      { numRuns: 200 },
    );
  });
});

describe("PII masking", () => {
  it("keeps every offset: same length, and non-PII characters untouched", () => {
    fc.assert(
      fc.property(clientText, (text) => {
        const { masked } = maskPII(text);
        expect(masked.length).toBe(text.length);
        expect(masked).not.toMatch(/9876543210|a\.b@example\.com|shop@okaxis/);
      }),
      { numRuns: 300 },
    );
  });

  it("a quote located in the masked text maps to the same offsets in the original", () => {
    fc.assert(
      fc.property(clientText, fc.nat(200), fc.nat(20), (text, a, n) => {
        const { masked } = maskPII(text);
        const q = masked.slice(a % Math.max(1, masked.length), (a % Math.max(1, masked.length)) + 1 + n).trim();
        if (!q || q.includes("...")) return;
        const s = locateExact(q, msg(text), masked);
        if (s) expect(s.text).toBe(text.slice(s.start, s.end));
      }),
      { numRuns: 300 },
    );
  });
});

describe("Readiness", () => {
  const userRecord = (key: string, provenance: "user_added" | "user_attested"): Requirement => ({
    id: `u-${key}`,
    decisionKey: key,
    subject: "",
    value: "something",
    unit: null,
    owner: null,
    modality: "required",
    polarity: "include",
    context: "current",
    status: "confirmed",
    evidence: [],
    checks: [],
    provenance,
    source: "ai",
    needsVerify: false,
    active: true,
    revision: 1,
  });

  it("user-added or user-attested items never raise Coverage or Clarity", () => {
    fc.assert(
      fc.property(fc.subarray(BASE_DECISIONS.map((d) => d.key)), fc.constantFrom("user_added", "user_attested") as fc.Arbitrary<"user_added" | "user_attested">, (keys, prov) => {
        const m = [msg("Need a website.")];
        const before = decisionMap([], m, true).readiness;
        const after = decisionMap(keys.map((k) => userRecord(k, prov)), m, true).readiness;
        expect(after.clarity).toBe(before.clarity);
        expect(after.coverage).toBe(before.coverage);
        expect(after.blockers).toBe(before.blockers);
      }),
    );
  });

  it("an incomplete analysis never reports Missing and is never ready to quote", async () => {
    await fc.assert(
      fc.asyncProperty(clientText, async (text) => {
        const a = await analyze({ messages: [{ text }], provider: null, mode: "rules" });
        expect(a.decisions.some((d) => d.status === "missing")).toBe(false);
        expect(a.readiness.readyToQuote).toBe(false);
      }),
      { numRuns: 60 },
    );
  });
});

describe("Composer provenance integrity", () => {
  it("every client-provenance brief item carries a quote that exists in the client's messages", async () => {
    const quoteFrom = (t: string) => fc.tuple(fc.nat(t.length), fc.nat(25)).map(([a, n]) => t.slice(a, a + 1 + n));
    await fc.assert(
      fc.asyncProperty(
        clientText.chain((t) => fc.tuple(fc.constant(t), fc.array(fc.record({ k: fc.constantFrom(...KEYS), q: quoteFrom(t), v: fc.constantFrom("Home", "5", "Rs 15,000", null) }), { maxLength: 8 }))),
        async ([text, cs]) => {
          const p: Provider = {
            name: "double",
            model: "double",
            async complete(purpose, _s, user) {
              if (purpose === "verify") return JSON.stringify({ results: [...user.matchAll(/ID: (\S+)/g)].map((m) => ({ id: m[1], verdict: "supported" })) });
              return JSON.stringify({ requirements: cs.map((c) => ({ decisionKey: c.k, value: c.v, modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: c.q }] })) });
            },
          };
          const a = await analyze({ messages: [{ text }], provider: p, mode: "ai" });
          const b = composeBrief(a);
          for (const i of b.items.filter((x) => x.provenance === "client")) {
            expect(i.quote).toBeTruthy();
            // several spans of one merged record are shown joined with " … "
            for (const part of i.quote!.split(" … ")) expect(text).toContain(part);
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});
