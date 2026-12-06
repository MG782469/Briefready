/**
 * Fault injection (plan 14.3, MSW): the real Gemini adapter talks to a mocked HTTP endpoint that
 * returns 429s, 5xx, invalid JSON, empty output, slow answers or a missing model. The pipeline must
 * degrade with the right semantics: never invent "Missing", never Confirm without verification,
 * stay inside 3 calls and the deadline.
 */
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { analyze } from "../src/lib/engine/pipeline";
import { getProvider } from "../src/lib/server/provider";
import { take } from "../src/lib/server/ratelimit";

const URL_RE = /generativelanguage\.googleapis\.com\/v1beta\/models\/([^:/]+):generateContent/;
const TEXT = "I need a website with Home and Contact pages. Budget Rs 20,000, launch by 20 Jan. Payments would be nice.";

const answer = (text: string) => HttpResponse.json({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20 } });
const EXTRACT = JSON.stringify({
  requirements: [
    { decisionKey: "pages.list", value: "Home", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "Home and Contact pages" }] },
    { decisionKey: "budget", value: "Rs 20,000", unit: "INR", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "Budget Rs 20,000" }] },
    { decisionKey: "deadline", value: "20 Jan", modality: "required", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "launch by 20 Jan" }] },
    { decisionKey: "transactions", value: "payment", modality: "preferred", polarity: "include", context: "current", evidence: [{ messageId: "m1", quote: "Payments would be nice" }] },
  ],
});

type Body = { systemInstruction: { parts: { text: string }[] }; contents: { parts: { text: string }[] }[] };
const isVerify = (b: Body) => b.systemInstruction.parts[0].text.includes("strict verifier");
const verifyAll = (b: Body) => JSON.stringify({ results: [...b.contents[0].parts[0].text.matchAll(/ID: (\S+)/g)].map((m) => ({ id: m[1], verdict: "supported", reason: "stated" })) });

const server = setupServer();
let seq = 0;
const calls: { model: string; verify: boolean }[] = [];

function use(handler: (b: Body, model: string, n: number) => Promise<Response> | Response) {
  server.use(
    http.post(URL_RE, async ({ request }) => {
      const model = URL_RE.exec(request.url)![1];
      const b = (await request.json()) as Body;
      calls.push({ model, verify: isVerify(b) });
      return handler(b, model, calls.length);
    }),
  );
}

function provider(models: string[]) {
  process.env.GEMINI_API_KEY = "test-key-not-real";
  process.env.GEMINI_MODEL = models.map((m) => `${m}-${seq}`).join(",");
  delete process.env.LLM_PROVIDER;
  return getProvider()!;
}

const run = (p = provider(["m"]), extra: Partial<Parameters<typeof analyze>[0]> = {}) => analyze({ messages: [{ text: TEXT }], provider: p, mode: "ai", ...extra });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  seq++;
  calls.length = 0;
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("fault injection against the Gemini adapter", () => {
  it("baseline: extract + verify, 2 calls, tokens recorded", async () => {
    use((b) => answer(isVerify(b) ? verifyAll(b) : EXTRACT));
    const a = await run();
    expect(a.meta.analysisComplete).toBe(true);
    expect(a.meta.verificationRan).toBe(true);
    expect(a.meta.calls).toBe(2);
    expect(a.meta.callLog.every((c) => c.tokensIn === 100)).toBe(true);
    expect(a.requirements.find((r) => r.decisionKey === "budget")!.status).toBe("confirmed");
  });

  it("429 on every call: degraded rules-only, nothing Missing, at most 3 calls", async () => {
    use(() => HttpResponse.json({ error: { message: "quota" } }, { status: 429 }));
    const a = await run();
    expect(a.meta.analysisComplete).toBe(false);
    expect(a.meta.mode).toBe("rules");
    expect(a.meta.degradedReason).toMatch(/rate limit/);
    expect(a.meta.calls).toBeLessThanOrEqual(3);
    expect(a.decisions.some((d) => d.status === "missing")).toBe(false);
    expect(a.decisions.some((d) => d.status === "not_analysed")).toBe(true);
    expect(a.readiness.readyToQuote).toBe(false);
  });

  it("invalid JSON once: one repair retry inside the budget, then a complete review", async () => {
    use((b, _m, n) => answer(n === 1 ? "Sure! Here are the requirements: {oops" : isVerify(b) ? verifyAll(b) : EXTRACT));
    const a = await run();
    expect(a.meta.analysisComplete).toBe(true);
    expect(a.meta.callLog[0].ok).toBe(false);
    expect(a.meta.calls).toBe(3);
  });

  it("empty output from the model: degraded, never treated as 'nothing to extract'", async () => {
    use(() => HttpResponse.json({ candidates: [{ content: { parts: [] } }] }));
    const a = await run();
    expect(a.meta.analysisComplete).toBe(false);
    expect(a.decisions.some((d) => d.status === "missing")).toBe(false);
  });

  it("timeout: a hanging provider is cut at the deadline and the review degrades", async () => {
    use(async () => {
      await delay(20_000);
      return answer(EXTRACT);
    });
    const t0 = Date.now();
    const a = await run(provider(["m"]), { deadlineMs: 2000 });
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(a.meta.analysisComplete).toBe(false);
    expect(a.meta.degradedReason).toMatch(/timed out|deadline/);
  });

  it("verification fails (HTTP 500): extracted items needing it stay Unclear, never Confirmed", async () => {
    use((b) => (isVerify(b) ? HttpResponse.json({}, { status: 500 }) : answer(EXTRACT)));
    const a = await run();
    expect(a.meta.analysisComplete).toBe(true);
    expect(a.meta.verificationRan).toBe(false);
    const budget = a.requirements.find((r) => r.decisionKey === "budget")!;
    expect(budget.status).toBe("unclear");
    expect(budget.reason).toBe("needs_check");
    expect(budget.checks.at(-1)!.detail).toMatch(/withheld from Confirmed/);
    // tested fast paths (explicit date) do not depend on verification
    expect(a.requirements.find((r) => r.decisionKey === "deadline")!.status).toBe("confirmed");
    expect(a.meta.calls).toBeLessThanOrEqual(3);
  });

  it("missing model (404): circuit breaker skips it and the retry goes to the next model", async () => {
    use((b, model) => (model.startsWith("gone") ? HttpResponse.json({ error: { message: "not found" } }, { status: 404 }) : answer(isVerify(b) ? verifyAll(b) : EXTRACT)));
    const a = await run(provider(["gone", "ok"]));
    expect(a.meta.analysisComplete).toBe(true);
    expect(calls[0].model).toMatch(/^gone/);
    expect(calls[1].model).toMatch(/^ok/);
    expect(calls.filter((c) => c.model.startsWith("gone"))).toHaveLength(1); // cooled down after one 404
  });

  it("5xx once: retried with backoff; verification still gets the last slot", async () => {
    use((b, _m, n) => (n === 1 ? HttpResponse.json({}, { status: 503 }) : answer(isVerify(b) ? verifyAll(b) : EXTRACT)));
    const a = await run(provider(["flaky", "steady"]));
    expect(a.meta.analysisComplete).toBe(true);
    expect(a.meta.verificationRan).toBe(true);
    expect(a.meta.calls).toBe(3);
    expect(a.meta.callLog.map((c) => c.purpose)).toEqual(["extract", "extract", "verify"]);
  });

  it("user cancel: the in-flight call is aborted and nothing more is called", async () => {
    use(async () => {
      await delay(10_000);
      return answer(EXTRACT);
    });
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 150);
    const t0 = Date.now();
    const a = await run(provider(["m"]), { signal: ac.signal });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(a.meta.analysisComplete).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("verifier says not_supported: the item is Unclear with the verifier's reason", async () => {
    use((b) =>
      answer(isVerify(b) ? JSON.stringify({ results: [...b.contents[0].parts[0].text.matchAll(/ID: (\S+)/g)].map((m) => ({ id: m[1], verdict: "not_supported", reason: "about another project" })) }) : EXTRACT),
    );
    const a = await run();
    const budget = a.requirements.find((r) => r.decisionKey === "budget")!;
    expect(budget.status).toBe("unclear");
    expect(budget.checks.at(-1)!.result).toBe("fail");
  });
});

describe("abuse limits", () => {
  it("per-IP token bucket allows 12 reviews a minute, then refuses", () => {
    const ip = `test-${Math.random()}`;
    const results = Array.from({ length: 13 }, () => take(ip));
    expect(results.filter(Boolean)).toHaveLength(12);
    expect(results[12]).toBe(false);
  });
});
