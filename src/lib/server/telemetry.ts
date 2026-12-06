import "server-only";
import type { Analysis } from "../engine/types";

/**
 * Observability (plan 15). One structured JSON log line per review and an in-memory rolling
 * window for /diagnostics. Never stores or logs client text: only ids, versions, timings,
 * call counts, tokens, Gate rejection reasons and fallback categories.
 */
export interface ReviewEvent {
  at: number;
  requestId: string;
  mode: string;
  outcome: "complete" | "degraded" | "offline_demo" | "rules_only" | "cached" | "error";
  ms: number;
  calls: number;
  tokens: number | null;
  rejections: number;
  errorCategory?: string;
}

const WINDOW = 200;
const events: ReviewEvent[] = [];
const startedAt = Date.now();

function category(reason: string | undefined): string | undefined {
  if (!reason) return undefined;
  if (/rate limit|429/i.test(reason)) return "rate_limit";
  if (/timed out|deadline|abort/i.test(reason)) return "timeout";
  if (/JSON/i.test(reason)) return "bad_json";
  if (/HTTP 5|5\d\d/i.test(reason)) return "provider_5xx";
  if (/No AI provider|not configured|^AI unavailable:/i.test(reason)) return "no_provider";
  if (/Rules-only/i.test(reason)) return undefined;
  return "other";
}

export function recordReview(a: Analysis, requestId: string, outcome: ReviewEvent["outcome"]) {
  const log = a.meta.callLog;
  const tokens = log.length && log.every((c) => !c.ok || c.tokensIn !== undefined) ? log.reduce((s, c) => s + (c.tokensIn ?? 0) + (c.tokensOut ?? 0), 0) : null;
  const e: ReviewEvent = {
    at: Date.now(),
    requestId,
    mode: a.meta.mode,
    outcome,
    ms: a.meta.timings.total ?? 0,
    calls: a.meta.calls,
    tokens,
    rejections: a.meta.gateRejections.reduce((s, g) => s + g.count, 0),
    errorCategory: category(a.meta.degradedReason),
  };
  events.push(e);
  if (events.length > WINDOW) events.shift();
  // structured log line: metadata only, never the request body
  console.log(
    JSON.stringify({
      evt: "review",
      ...e,
      versions: a.meta.versions,
      model: a.meta.model,
      timings: a.meta.timings,
      callLog: log.map(({ purpose, ok, ms, model, tokensIn, tokensOut }) => ({ purpose, ok, ms, model, tokensIn, tokensOut })),
      gateRejections: a.meta.gateRejections,
    }),
  );
}

export function recordError(requestId: string, errorCategory: string) {
  events.push({ at: Date.now(), requestId, mode: "error", outcome: "error", ms: 0, calls: 0, tokens: null, rejections: 0, errorCategory });
  if (events.length > WINDOW) events.shift();
  console.log(JSON.stringify({ evt: "review_error", requestId, errorCategory }));
}

export function liveStats() {
  const ms = events.filter((e) => e.outcome !== "cached" && e.outcome !== "error").map((e) => e.ms).sort((a, b) => a - b);
  const q = (p: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.ceil(p * ms.length) - 1)] : null);
  const ai = events.filter((e) => e.mode !== "rules" || e.outcome === "degraded");
  const by = <K extends string>(f: (e: ReviewEvent) => K | undefined) => {
    const m: Record<string, number> = {};
    for (const e of events) {
      const k = f(e);
      if (k) m[k] = (m[k] ?? 0) + 1;
    }
    return m;
  };
  return {
    since: new Date(startedAt).toISOString(),
    reviews: events.length,
    p50ms: q(0.5),
    p95ms: q(0.95),
    callsPerReview: events.length ? Math.round((10 * events.reduce((s, e) => s + e.calls, 0)) / events.length) / 10 : null,
    fallbackRate: ai.length ? Math.round((1000 * ai.filter((e) => e.outcome === "degraded" || e.outcome === "offline_demo").length) / ai.length) / 10 : null,
    outcomes: by((e) => e.outcome),
    errors: by((e) => e.errorCategory),
  };
}
