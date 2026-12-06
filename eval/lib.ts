/**
 * Evaluation harness (plan 14.2 / 14.3): replays recorded provider outputs through
 * four systems and scores them against the golden set.
 *
 *   A  plain LLM extraction: the model's records as it labelled them (past / example dropped)
 *   B  + v1 Gate: schema, exact span, entity binding; model labels trusted, no verification
 *   C  + Gate 2.0: the full pipeline (V1-V9, recovery, conflicts, verification) = the product
 *   R  rules-only degraded mode (no AI)
 *
 * Everything here is deterministic: the only live input is the recording of what the model said.
 */
import { analyze, ProviderError, type Provider, type Purpose } from "../src/lib/engine/pipeline";
import { gateAll, resetIds } from "../src/lib/engine/gate";
import { META_KEYS } from "../src/lib/engine/schema";
import { datesIn, valueToNumber } from "../src/lib/engine/normalize";
import { locateExact, maskPII } from "../src/lib/engine/text";
import { CandidateSchema, type Analysis, type Message, type Span } from "../src/lib/engine/types";
import type { GoldCase, GoldClaim } from "./golden";

// ------------------------------------------------------------------ recordings

export interface RecordedCall {
  purpose: Purpose;
  ok: boolean;
  ms: number;
  model: string;
  tokensIn?: number;
  tokensOut?: number;
  user?: string;
  response?: string;
  error?: string;
}

export interface Recording {
  id: string;
  recordedAt: string;
  provider: string;
  calls: RecordedCall[];
  live: { mode: string; complete: boolean; totalMs: number; calls: number; degradedReason?: string; rejections: { reason: string; count: number }[] };
  attempts: { at: string; complete: boolean; degradedReason?: string }[];
}

function blocks(user: string) {
  return user
    .split(/\n\n(?=ID: )/)
    .map((b) => ({ id: /ID: (\S+)/.exec(b)?.[1] ?? "", claim: /CLAIM: (.*)/.exec(b)?.[1] ?? "", quote: /QUOTE: "([\s\S]*?)"\n/.exec(b)?.[1] ?? "" }))
    .filter((b) => b.id);
}

/**
 * Provider double that answers exactly as the live model did when the case was recorded: the
 * recorded calls of each purpose are replayed in order, failures included (a bad-JSON first answer
 * followed by a repaired one replays as exactly that). Verification verdicts are mapped onto the
 * new record ids by claim + quote, so a Gate change that renumbers records still replays.
 */
export function replayProvider(rec: Recording): Provider {
  const queue: Record<Purpose, RecordedCall[]> = { extract: [], recover: [], verify: [] };
  for (const c of rec.calls) queue[c.purpose].push(c);
  return {
    name: `replay:${rec.provider}`,
    model: rec.calls.find((c) => c.ok)?.model ?? "recorded",
    async complete(purpose: Purpose, _system: string, user: string) {
      const c = queue[purpose].shift();
      if (!c) {
        if (purpose === "recover") return JSON.stringify({ requirements: [] });
        throw new ProviderError(`no recorded ${purpose} call left`, 503);
      }
      if (!c.ok || !c.response) {
        const status = Number(/HTTP (\d{3})/.exec(c.error ?? "")?.[1]) || (/abort|timed out/i.test(c.error ?? "") ? undefined : 503);
        throw new ProviderError(c.error ?? "recorded failure", status);
      }
      if (purpose !== "verify") return c.response;
      let out: { results?: { id: string; verdict: string; reason?: string }[] };
      try {
        out = JSON.parse(c.response.trim().replace(/^```(?:json)?/i, "").replace(/```$/, ""));
      } catch {
        return c.response; // replay the same invalid answer
      }
      const bs = blocks(c.user ?? "");
      const recorded = (out.results ?? []).map((r) => ({ ...r, block: bs.find((b) => b.id === r.id) }));
      const results = blocks(user).flatMap((b) => {
        const m = recorded.find((r) => r.block?.claim === b.claim && r.block?.quote === b.quote) ?? recorded.find((r) => r.block?.quote === b.quote);
        return m ? [{ id: b.id, verdict: m.verdict, reason: m.reason }] : [];
      });
      return JSON.stringify({ results });
    },
  };
}

// ------------------------------------------------------------------ systems

export interface OutClaim {
  key: string;
  value: string | null;
  polarity: "include" | "exclude";
  modality: string;
  spans: Span[] | null; // null = quote not found in the client text (unsupported)
  status: "confirmed" | "unclear";
}

export interface SystemOutput {
  claims: OutClaim[]; // every record the system produced (confirmed or not)
  complete: boolean;
  missing: Set<string> | null; // decisions reported Missing (null = system has no decision map)
  ms: number | null;
  calls: number;
  tokens: number | null;
}

const toMessages = (texts: string[]): Message[] => texts.map((t, i) => ({ id: `m${i + 1}`, role: "client", version: i + 1, originalText: t }));
const isMeta = (k: string) => (META_KEYS as readonly string[]).includes(k);

/** The extraction the pipeline actually used: the first recorded answer that parses as JSON. */
function extracted(rec: Recording | null): unknown[] | null {
  for (const c of rec?.calls.filter((x) => x.purpose === "extract" && x.ok && x.response) ?? []) {
    try {
      const t = c.response!.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "");
      const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      return Array.isArray(j?.requirements) ? j.requirements : [];
    } catch {
      /* the pipeline retried: try the next answer */
    }
  }
  return null;
}

const recTokens = (rec: Recording | null, purposes: Purpose[]) => {
  const cs = rec?.calls.filter((c) => purposes.includes(c.purpose)) ?? [];
  if (!cs.length || cs.some((c) => c.ok && c.tokensIn === undefined)) return null;
  return cs.reduce((s, c) => s + (c.tokensIn ?? 0) + (c.tokensOut ?? 0), 0);
};

export function systemA(gc: GoldCase, rec: Recording | null): SystemOutput {
  const raw = extracted(rec);
  const msgs = toMessages(gc.messages);
  const extractMs = rec?.calls.filter((c) => c.purpose === "extract").reduce((s, c) => s + c.ms, 0) ?? null;
  if (!raw) return { claims: [], complete: false, missing: null, ms: extractMs, calls: rec?.calls.filter((c) => c.purpose === "extract").length ?? 0, tokens: recTokens(rec, ["extract"]) };
  const claims: OutClaim[] = [];
  for (const r of raw) {
    const p = CandidateSchema.safeParse(r);
    if (!p.success) continue;
    const c = p.data;
    if (c.context === "past" || c.context === "example") continue;
    const spans: Span[] = [];
    for (const e of c.evidence) {
      const m = msgs.find((x) => x.id === e.messageId) ?? msgs[0];
      const s = locateExact(e.quote, m);
      if (s) spans.push(s);
    }
    claims.push({ key: c.decisionKey, value: c.value, polarity: c.polarity, modality: c.modality, spans: spans.length ? spans : null, status: "confirmed" });
  }
  return { claims, complete: true, missing: null, ms: extractMs, calls: rec!.calls.filter((c) => c.purpose === "extract").length, tokens: recTokens(rec, ["extract"]) };
}

export function systemB(gc: GoldCase, rec: Recording | null): SystemOutput {
  const raw = extracted(rec);
  const msgs = toMessages(gc.messages);
  const extractMs = rec?.calls.filter((c) => c.purpose === "extract").reduce((s, c) => s + c.ms, 0) ?? null;
  if (!raw) return { claims: [], complete: false, missing: null, ms: extractMs, calls: rec?.calls.filter((c) => c.purpose === "extract").length ?? 0, tokens: recTokens(rec, ["extract"]) };
  resetIds();
  const seen = Object.fromEntries(msgs.map((m) => [m.id, maskPII(m.originalText).masked]));
  const g = gateAll(raw, msgs, seen, "ai", "receipt");
  const claims = g.accepted.map((r) => ({
    key: r.decisionKey,
    value: r.value,
    polarity: r.polarity,
    modality: r.modality,
    spans: r.evidence,
    status: r.status === "confirmed" ? ("confirmed" as const) : ("unclear" as const),
  }));
  return { claims, complete: true, missing: null, ms: extractMs, calls: rec!.calls.filter((c) => c.purpose === "extract").length, tokens: recTokens(rec, ["extract"]) };
}

function fromAnalysis(a: Analysis): Omit<SystemOutput, "ms" | "calls" | "tokens"> {
  return {
    claims: a.requirements
      .filter((r) => r.provenance === "client")
      .map((r) => ({
        key: r.decisionKey,
        value: r.value,
        polarity: r.polarity,
        modality: r.modality,
        spans: r.evidence,
        status: r.status === "confirmed" ? ("confirmed" as const) : ("unclear" as const),
      })),
    complete: a.meta.analysisComplete,
    missing: new Set(a.decisions.filter((d) => d.status === "missing").map((d) => d.key)),
  };
}

export async function systemC(gc: GoldCase, rec: Recording | null): Promise<SystemOutput & { analysis: Analysis }> {
  const a = await analyze({ messages: gc.messages.map((text) => ({ text })), provider: rec ? replayProvider(rec) : null, mode: rec ? "ai" : "rules", recorded: true });
  return { ...fromAnalysis(a), analysis: a, ms: rec ? rec.live.totalMs : null, calls: rec ? rec.live.calls : 0, tokens: recTokens(rec, ["extract", "recover", "verify"]) };
}

export async function systemR(gc: GoldCase): Promise<SystemOutput> {
  const t0 = Date.now();
  const a = await analyze({ messages: gc.messages.map((text) => ({ text })), provider: null, mode: "rules" });
  return { ...fromAnalysis(a), ms: Date.now() - t0, calls: 0, tokens: 0 };
}

// ------------------------------------------------------------------ scoring

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/\b(pages?|section)\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const TRANSACTION_WORDS: Record<string, RegExp> = {
  booking: /book|reserv|appointment|slot/i,
  payment: /pay|razorpay|upi|gateway|donat|checkout/i,
  ordering: /order|store|shop|e-?commerce|cart|sell/i,
  info_only: /info|enquir|call|contact/i,
};

export function valueMatches(gold: string | undefined, out: string | null): boolean {
  if (!gold) return true;
  if (out === null) return false;
  const gd = datesIn(gold);
  if (gd.length) {
    const od = datesIn(out);
    return od.some((d) => d.day === gd[0].day && d.month === gd[0].month);
  }
  const gn = valueToNumber(gold);
  if (gn !== null && /\d|^(one|two|three|four|five|six|seven|eight|nine|ten)$/i.test(gold.trim())) {
    const on = valueToNumber(out);
    return on !== null && Math.abs(on - gn) < 0.5;
  }
  if (TRANSACTION_WORDS[gold]) return gold === out || TRANSACTION_WORDS[gold].test(out);
  const a = norm(gold);
  const b = norm(out);
  return !!a && !!b && (a.includes(b) || b.includes(a));
}

function goldSpan(gc: GoldCase, g: GoldClaim): Span {
  const id = g.messageId ?? "m1";
  const text = gc.messages[Number(id.slice(1)) - 1];
  const start = text.indexOf(g.quote);
  if (start < 0) throw new Error(`${gc.id}: gold quote not found: "${g.quote}"`);
  return { messageId: id, start, end: start + g.quote.length, text: g.quote };
}

function claimMatches(gc: GoldCase, g: GoldClaim, o: OutClaim): boolean {
  if (!g.key.split("|").includes(o.key)) return false;
  if (!o.spans) return false;
  const gs = goldSpan(gc, g);
  if (!o.spans.some((s) => s.messageId === gs.messageId && s.start < gs.end && gs.start < s.end)) return false;
  if (g.polarity !== "any" && (g.polarity ?? "include") !== o.polarity) return false;
  if (g.modality && g.modality !== o.modality) return false;
  if (!g.modality && (o.modality === "optional" || o.modality === "conditional")) return false; // a firm need reported as a maybe is wrong
  return valueMatches(g.value, o.value);
}

export type Outcome = "correct" | "withheld" | "not_analysed" | "missed";

export interface CaseScore {
  id: string;
  category: string;
  lang: string;
  split: string;
  eligible: number;
  outcomes: { claim: GoldClaim; outcome: Outcome }[];
  confirmedOut: number;
  confirmedCorrect: number;
  unsupported: number; // confirmed outputs whose quote is not in the client text
  wrong: OutClaim[];
  missingGold: number;
  missingHit: number;
  missingMissed: string[];
  complete: boolean;
  ms: number | null;
  calls: number;
  tokens: number | null;
}

export function scoreCase(gc: GoldCase, out: SystemOutput): CaseScore {
  const confirmed = out.claims.filter((c) => c.status === "confirmed" && !isMeta(c.key));
  const used = new Set<number>();
  const outcomes: CaseScore["outcomes"] = [];
  for (const g of gc.confirmed) {
    const i = confirmed.findIndex((o, k) => !used.has(k) && claimMatches(gc, g, o));
    if (i >= 0) {
      used.add(i);
      outcomes.push({ claim: g, outcome: "correct" });
      continue;
    }
    const held = out.claims.some((o) => o.status !== "confirmed" && g.key.split("|").includes(o.key) && o.spans?.some((s) => {
      const gs = goldSpan(gc, g);
      return s.messageId === gs.messageId && s.start < gs.end && gs.start < s.end;
    }));
    outcomes.push({ claim: g, outcome: held ? "withheld" : out.complete ? "missed" : "not_analysed" });
  }
  // remaining confirmed outputs: correct if they restate a matched gold claim or match an allowed one
  let correct = used.size;
  const wrong: OutClaim[] = [];
  confirmed.forEach((o, k) => {
    if (used.has(k)) return;
    const dup = gc.confirmed.some((g) => claimMatches(gc, g, o));
    const ok = dup || (gc.allowed ?? []).some((g) => {
      if (!g.key.split("|").includes(o.key) || !o.spans) return false;
      const gs = goldSpan(gc, g);
      if (!o.spans.some((s) => s.messageId === gs.messageId && s.start < gs.end && gs.start < s.end)) return false;
      if (g.polarity && g.polarity !== "any" && g.polarity !== o.polarity) return false;
      if (g.modality && g.modality !== o.modality) return false;
      return valueMatches(g.value, o.value);
    });
    if (ok) correct++;
    else wrong.push(o);
  });
  const missingHit = out.missing ? gc.missing.filter((k) => out.missing!.has(k)).length : 0;
  return {
    id: gc.id,
    category: gc.category,
    lang: gc.lang,
    split: gc.split,
    eligible: gc.confirmed.length,
    outcomes,
    confirmedOut: confirmed.length,
    confirmedCorrect: correct,
    unsupported: confirmed.filter((c) => !c.spans).length,
    wrong,
    missingGold: out.missing ? gc.missing.length : 0,
    missingHit,
    missingMissed: out.missing ? gc.missing.filter((k) => !out.missing!.has(k)) : [],
    complete: out.complete,
    ms: out.ms,
    calls: out.calls,
    tokens: out.tokens,
  };
}

export interface Metrics {
  briefs: number;
  claims: number;
  confirmedOut: number;
  precision: number | null; // null = no Confirmed output (N/A, never 100%)
  recall: number | null;
  abstention: number | null;
  missingRecall: number | null;
  unsupported: number;
  outcomes: Record<Outcome, number>;
  p50ms: number | null;
  p95ms: number | null;
  callsPerReview: number;
  tokensPerReview: number | null;
  incomplete: number;
}

const pct = (a: number, b: number) => (b === 0 ? null : Math.round((1000 * a) / b) / 10);

export function quantile(xs: number[], q: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)];
}

export function aggregate(scores: CaseScore[]): Metrics {
  const outcomes: Record<Outcome, number> = { correct: 0, withheld: 0, not_analysed: 0, missed: 0 };
  for (const s of scores) for (const o of s.outcomes) outcomes[o.outcome]++;
  const claims = scores.reduce((n, s) => n + s.eligible, 0);
  const confirmedOut = scores.reduce((n, s) => n + s.confirmedOut, 0);
  const correct = scores.reduce((n, s) => n + s.confirmedCorrect, 0);
  const mg = scores.reduce((n, s) => n + s.missingGold, 0);
  const ms = scores.map((s) => s.ms).filter((x): x is number => x !== null);
  const tok = scores.map((s) => s.tokens);
  return {
    briefs: scores.length,
    claims,
    confirmedOut,
    precision: pct(correct, confirmedOut),
    recall: pct(outcomes.correct, claims),
    abstention: pct(outcomes.withheld + outcomes.not_analysed, claims),
    missingRecall: mg ? pct(scores.reduce((n, s) => n + s.missingHit, 0), mg) : null,
    unsupported: scores.reduce((n, s) => n + s.unsupported, 0),
    outcomes,
    p50ms: quantile(ms, 0.5),
    p95ms: quantile(ms, 0.95),
    callsPerReview: Math.round((10 * scores.reduce((n, s) => n + s.calls, 0)) / Math.max(1, scores.length)) / 10,
    tokensPerReview: tok.every((t) => t !== null) && tok.length ? Math.round(tok.reduce((a, b) => a! + b!, 0)! / tok.length) : null,
    incomplete: scores.filter((s) => !s.complete).length,
  };
}
