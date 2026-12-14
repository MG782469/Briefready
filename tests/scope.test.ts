/**
 * Scope Lock (Round 3, Improvement 3): the share link, the client's reply code, the locked scope and
 * the in scope / out of scope / unclear labels on later messages.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { composeBrief } from "../src/lib/engine/composer";
import { analyze, type Provider } from "../src/lib/engine/pipeline";
import {
  buildScope,
  checkScope,
  codeFromLink,
  decodeScope,
  encodeScope,
  isProtected,
  lockScope,
  parseReply,
  protectCode,
  replyCode,
  replyMessage,
  scopeHash,
  scopeLink,
  shareMessage,
  unprotectCode,
  verifyReply,
  type Answer,
  type ScopeDoc,
} from "../src/lib/engine/scope";

type Rec = { decisionKey: string; value: string | null; quote: string; messageId?: string; polarity?: string; modality?: string };

function scripted(records: Rec[]): Provider {
  return {
    name: "test",
    model: "scripted",
    async complete(purpose, _s, user) {
      if (purpose === "verify") return JSON.stringify({ results: [...user.matchAll(/^ID: (\S+)$/gm)].map((x) => ({ id: x[1], verdict: "supported" })) });
      if (purpose === "recover") return JSON.stringify({ requirements: [] });
      return JSON.stringify({
        requirements: records.map((r) => ({
          decisionKey: r.decisionKey,
          value: r.value,
          unit: null,
          modality: r.modality ?? "required",
          polarity: r.polarity ?? "include",
          context: "current",
          evidence: [{ messageId: r.messageId ?? "m1", quote: r.quote }],
        })),
      });
    },
  };
}

const M1 = "We need a website for our bakery with Home, Menu and Contact pages. I do not want online payments. Budget is Rs 30,000.";
const R1: Rec[] = [
  { decisionKey: "pages.list", value: "Home", quote: "Home, Menu and Contact pages" },
  { decisionKey: "pages.list", value: "Menu", quote: "Home, Menu and Contact pages" },
  { decisionKey: "pages.list", value: "Contact", quote: "Home, Menu and Contact pages" },
  { decisionKey: "transactions", value: "payment", quote: "I do not want online payments", polarity: "exclude" },
  { decisionKey: "budget", value: "30000", quote: "Budget is Rs 30,000" },
];

async function signedOff() {
  const a = await analyze({ messages: [{ text: M1 }], provider: scripted(R1), mode: "ai" });
  const doc = buildScope(composeBrief(a), 1, new Date("2026-12-12T10:00:00Z"));
  const answers = doc.lines.map(() => "y" as Answer);
  return { a, doc, locked: lockScope(doc, parseReply(replyMessage(doc, answers, {}))!, 1, new Date("2026-12-12T11:00:00Z")) };
}

describe("the scope document", () => {
  it("sends the freelancer's own 'To be confirmed' notes to the client as points still to agree", async () => {
    const a = await analyze({ messages: [{ text: M1 }], provider: scripted(R1), mode: "ai" });
    const brief = composeBrief(a);
    brief.items.push({ id: "u1", section: "tbc", text: "Hosting: I will suggest a plan on the call", provenance: "user_added" } as (typeof brief.items)[number]);
    const doc = buildScope(brief, 1, new Date("2026-12-12T10:00:00Z"));
    expect(doc.open).toContainEqual({ x: "Hosting: I will suggest a plan on the call", d: "note" });
    expect(doc.lines.some((l) => l.x.startsWith("Hosting"))).toBe(false);
    expect(await decodeScope(await encodeScope(doc))).toEqual(doc);
  });

  it("lists every agreed line with the client's own quote, and the points still open", async () => {
    const { doc } = await signedOff();
    expect(doc.lines.map((l) => [l.n, l.s, l.x, l.q])).toEqual([
      [1, "deliverables", "Home page", "Home, Menu and Contact pages"],
      [2, "deliverables", "Menu page", "Home, Menu and Contact pages"],
      [3, "deliverables", "Contact page", "Home, Menu and Contact pages"],
      [4, "deliverables", "Budget: Rs 30,000", "Budget is Rs 30,000"],
      [5, "out", "No online payments", "I do not want online payments"],
    ].map(([n, s, x, q]) => [n, s, expect.stringMatching(new RegExp(String(x).split(":")[0], "i")), q]));
    expect(doc.open.map((o) => o.d)).toContain("deadline");
    expect(doc.lines.every((l) => l.k && l.sl)).toBe(true);
  });

  it("round-trips through the link fragment, compressed, and the link never carries it to the server", async () => {
    const { doc } = await signedOff();
    const code = await encodeScope(doc);
    expect(code[0]).toBe("z");
    const link = scopeLink("https://briefready.example", code);
    expect(new URL(link).search).toBe(""); // nothing in the query string: only the #fragment holds the brief
    expect(new URL(link).hash.startsWith("#d=")).toBe(true);
    expect(codeFromLink(link)).toBe(code);
    expect(await decodeScope(codeFromLink(link)!)).toEqual(doc);
  });

  it("refuses a broken, cut or tampered link instead of crashing", async () => {
    const { doc } = await signedOff();
    const code = await encodeScope(doc);
    expect(await decodeScope("")).toBeNull();
    expect(await decodeScope("zzzz")).toBeNull();
    expect(await decodeScope(code.slice(0, code.length / 2))).toBeNull();
    const plain = (x: unknown) => "j" + Buffer.from(JSON.stringify(x)).toString("base64url");
    expect(await decodeScope(plain(doc))).toEqual(doc);
    expect(await decodeScope(plain({ ...doc, v: 2 }))).toBeNull();
    expect(await decodeScope(plain({ ...doc, lines: [] }))).toBeNull();
    expect(await decodeScope(plain({ ...doc, lines: [{ ...doc.lines[0], n: 7 }] }))).toBeNull();
    // any single-character change either fails to decode or yields a different fingerprint
    for (let i = 1; i < code.length; i += 7) {
      const c = code[i] === "A" ? "B" : "A";
      const bad = await decodeScope(code.slice(0, i) + c + code.slice(i + 1));
      if (bad) expect(JSON.stringify(bad) === JSON.stringify(doc) || scopeHash(bad) !== scopeHash(doc)).toBe(true);
    }
  });
});

describe("a link locked with a PIN", () => {
  it("opens only with the right PIN, gives the same brief and reply code, and never carries the PIN", async () => {
    const { doc } = await signedOff();
    const plain = await encodeScope(doc);
    const code = await protectCode(plain, "4829 13");
    expect(isProtected(code)).toBe(true);
    const link = scopeLink("https://briefready.example", code);
    expect(new URL(link).search).toBe("");
    expect(link).not.toContain("4829");
    expect(codeFromLink(link)).toBe(code);
    // without the PIN the brief is unreadable: no client words appear in the link
    expect(await decodeScope(code)).toBeNull();
    expect(Buffer.from(code.slice(1), "base64url").toString("latin1")).not.toContain("pages");
    // spaces around the PIN do not matter; the PIN itself does
    const inner = await unprotectCode(code, " 4829 13 ");
    expect(inner).toBe(plain);
    const back = await decodeScope(inner!);
    expect(back).toEqual(doc);
    expect(scopeHash(back!)).toBe(scopeHash(doc));
    expect(await unprotectCode(code, "482913")).toBeNull();
    expect(await unprotectCode(code, "")).toBeNull();
    // the same brief and PIN give a different link each time (fresh salt and IV)
    expect(await protectCode(plain, "4829 13")).not.toBe(code);
  });

  it("refuses a cut or changed link, a short PIN, and a code that is not a scope", async () => {
    const { doc } = await signedOff();
    const code = await protectCode(await encodeScope(doc), "correct horse");
    expect(await unprotectCode(code.slice(0, code.length - 4), "correct horse")).toBeNull();
    for (let i = 2; i < code.length; i += 11) {
      const c = code[i] === "A" ? "B" : "A";
      expect(await unprotectCode(code.slice(0, i) + c + code.slice(i + 1), "correct horse")).toBeNull();
    }
    expect(await unprotectCode("p", "correct horse")).toBeNull();
    expect(await unprotectCode(await encodeScope(doc), "correct horse")).toBeNull();
    await expect(protectCode(await encodeScope(doc), "12345")).rejects.toThrow(/at least 6/);
    await expect(protectCode("pXYZ", "correct horse")).rejects.toThrow();
  });

  it("the WhatsApp message says the PIN comes separately, and does not contain it", () => {
    const msg = shareMessage("https://briefready.example/scope#d=pABC", true);
    expect(msg).toMatch(/protected with a PIN/);
    expect(msg).toMatch(/separately/);
    expect(shareMessage("https://briefready.example/scope#d=zABC")).not.toMatch(/PIN/);
  });
});

describe("the client's reply", () => {
  it("comes back as a readable WhatsApp message whose code BriefReady checks", async () => {
    const { doc } = await signedOff();
    const answers: Answer[] = ["y", "c", "y", "y", "y"];
    const text = replyMessage(doc, answers, { 2: "Call it Our Cakes" });
    expect(text).toContain("2. ✏️");
    expect(text).toContain("→ change: Call it Our Cakes");
    expect(text).toContain(`Reply code: ${replyCode(scopeHash(doc), answers)}`);
    const r = parseReply(`Hi! here it is\n${text}\nthanks`)!;
    expect(r.answers).toEqual(answers);
    expect(r.notes).toEqual({ 2: "Call it Our Cakes" });
    expect(verifyReply(doc, r)).toEqual({ ok: true });
  });

  it("accepts the bare code, and rejects a code for another version or of the wrong length", async () => {
    const { doc } = await signedOff();
    const h = scopeHash(doc);
    expect(parseReply(`br-${h}-yyyyy`)?.answers).toEqual(["y", "y", "y", "y", "y"]);
    expect(parseReply("no code here")).toBeNull();
    expect(verifyReply(doc, parseReply("BR-000000-YYYYY")!)).toMatchObject({ ok: false, reason: expect.stringMatching(/different version/) });
    expect(verifyReply(doc, parseReply(`BR-${h}-YY`)!)).toMatchObject({ ok: false, reason: expect.stringMatching(/2 answers but the brief has 5/) });
  });

  it("locks only the lines the client said yes to; the rest are change requests", async () => {
    const { doc } = await signedOff();
    const locked = lockScope(doc, parseReply(replyMessage(doc, ["y", "c", "y", "y", "y"], { 2: "drop it" }))!, 1, new Date());
    expect(locked.lines.map((l) => l.n)).toEqual([1, 3, 4, 5]);
    expect(locked.changes).toEqual([{ n: 2, x: doc.lines[1].x, note: "drop it" }]);
  });

  it("property: any answers and notes survive the message round trip", async () => {
    const { doc } = await signedOff();
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom<Answer>("y", "c"), { minLength: 5, maxLength: 5 }),
        fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0 && !/[\n\r→]/.test(s)),
        async (answers, note) => {
          const notes = Object.fromEntries(answers.map((a, i) => [i + 1, a === "c" ? note : ""]).filter(([, v]) => v));
          const r = parseReply(replyMessage(doc, answers, notes))!;
          expect(r.answers).toEqual(answers);
          for (const [n, v] of Object.entries(notes)) expect(r.notes[Number(n)]).toBe(String(v).replace(/\s+/g, " ").trim());
          expect(verifyReply(doc, r).ok).toBe(true);
        },
      ),
      { numRuns: 40 },
    );
  });
});

describe("later messages against the locked scope", () => {
  const later = async (m2: string, recs: Rec[]) => {
    const { locked } = await signedOff();
    const a = await analyze({ messages: [{ text: M1 }, { text: m2 }], provider: scripted([...R1, ...recs.map((r) => ({ ...r, messageId: "m2" }))]), mode: "ai" });
    return checkScope(locked, a).map((f) => [f.label, f.text, f.quote.text, f.locked?.n ?? null]);
  };

  it("labels an extra page as out of scope (a change request), with the new quote", async () => {
    expect(await later("Ek page aur add kar do, Gallery.", [{ decisionKey: "pages.list", value: "Gallery", quote: "Ek page aur add kar do, Gallery" }])).toEqual([["out_of_scope", "Gallery page", "Ek page aur add kar do, Gallery", null]]);
  });

  it("labels asking for something agreed as not included as out of scope, quoting the locked line", async () => {
    const f = await later("Actually we need online payments too.", [{ decisionKey: "transactions", value: "payment", quote: "we need online payments too" }]);
    expect(f).toEqual([["out_of_scope", expect.stringMatching(/payments/i), "we need online payments too", 5]]);
  });

  it("labels a repeated, already agreed line as in scope", async () => {
    expect(await later("Just to confirm: Home, Menu and Contact pages.", [{ decisionKey: "pages.list", value: "Menu", quote: "Home, Menu and Contact pages" }])).toEqual([["in_scope", "Menu page", "Home, Menu and Contact pages", 2]]);
  });

  it("labels a changed budget as out of scope against the locked line", async () => {
    const f = await later("Budget is Rs 25,000 now.", [{ decisionKey: "budget", value: "25000", quote: "Budget is Rs 25,000" }]);
    expect(f.map((x) => [x[0], x[3]])).toEqual([["out_of_scope", 4]]);
  });

  it("labels an answer to a point that was open at sign-off as unclear", async () => {
    expect(await later("Deadline is 20 January.", [{ decisionKey: "deadline", value: "20 January", quote: "Deadline is 20 January" }])).toEqual([["unclear", expect.any(String), "Deadline is 20 January", null]]);
  });

  it("ignores everything said before the lock", async () => {
    const { a, locked } = await signedOff();
    expect(checkScope(locked, a)).toEqual([]);
  });
});

describe("a document never confirms anything", () => {
  it("is built from the brief only; decoding untrusted JSON gives plain data", async () => {
    const evil: ScopeDoc = { v: 1, t: "<img src=x onerror=alert(1)>", ver: 1, at: "2026-12-12", lines: [{ n: 1, s: "deliverables", x: "<script>alert(1)</script>" }], open: [] };
    const back = await decodeScope(await encodeScope(evil));
    expect(back?.lines[0].x).toBe("<script>alert(1)</script>"); // rendered as text by React, never as HTML
  });
});
