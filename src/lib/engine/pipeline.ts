/**
 * Orchestrator (plan 9.1 / 10.1): bounded, deterministic control flow around at most
 * 3 provider calls and a 12 s server budget. Order: extract -> Gate V1-V8 ->
 * optional recovery (+ same Gate) -> V7 conflicts -> ONE batched verification (always
 * last) -> decision map -> scoring -> questions. The LLM proposes; code decides.
 */
import { detectLanguage } from "./i18n";
import { buildGaps, buildQuestions } from "./questions";
import { decisionMap } from "./coverage";
import { dedupe, gateAll, resetIds, resolveConflicts, type SeenText } from "./gate";
import { detectUpdates, finalizeUpdates, markUpdateDecisions } from "./ledger";
import { EXTRACT_SYSTEM, VERIFY_SYSTEM, extractUser, recoverUser, verifyUser } from "./prompts";
import { hintsFor, ruleCandidates } from "./rules";
import { maskPII, neighbourhood, spanOverlap } from "./text";
import { VERSIONS, type Analysis, type AnalysisMeta, type Hint, type Message, type Requirement } from "./types";

export type Purpose = "extract" | "recover" | "verify";

export interface Provider {
  name: string;
  model: string;
  /** Token usage of the last completed call, when the provider reports it. */
  lastUsage?: { input: number; output: number } | null;
  complete(purpose: Purpose, system: string, user: string, signal: AbortSignal): Promise<string>;
}

/** Progress events for progressive rendering (plan 6.1). Never carry raw client text beyond quotes already shown. */
export type PipelineEvent =
  | { type: "stage"; stage: "rules" | "extract" | "gate" | "recover" | "verify" | "score"; ms: number }
  | { type: "gated"; items: { key: string; value: string | null; state: "checking" | "verified" | "unclear"; quote: string }[] };

export class ProviderError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

export interface AnalyzeInput {
  messages: { id?: string; text: string }[];
  provider: Provider | null;
  mode: "ai" | "rules";
  recorded?: boolean;
  maxCalls?: number;
  deadlineMs?: number;
  analysisId?: string;
  /** Aborts in-flight provider calls (user cancel / client disconnect). */
  signal?: AbortSignal;
  onEvent?: (e: PipelineEvent) => void;
}

class Budget {
  used = 0;
  log: AnalysisMeta["callLog"] = [];
  constructor(public max: number, public deadline: number, public signal?: AbortSignal) {}
  get remaining() {
    return this.max - this.used;
  }
  get timeLeft() {
    return this.deadline - Date.now();
  }
}

function parseJSON(raw: string): unknown {
  const t = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "");
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("no JSON object");
  return JSON.parse(t.slice(a, b + 1));
}

/** read after the await: the provider sets it during the call */
const usageOf = (p: Provider) => p.lastUsage;

async function callJSON(p: Provider, budget: Budget, purpose: Purpose, system: string, user: string): Promise<unknown> {
  let lastErr: unknown;
  // one call, plus at most one retry/repair, all drawn from the same budget
  for (let attempt = 0; attempt < 2; attempt++) {
    if (budget.remaining <= 0) throw new Error("call budget exhausted");
    if (budget.timeLeft < 800) throw new Error("deadline reached");
    if (budget.signal?.aborted) throw new Error("cancelled");
    budget.used++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(budget.timeLeft, 10000));
    const onAbort = () => ctrl.abort();
    budget.signal?.addEventListener("abort", onAbort);
    const t0 = Date.now();
    p.lastUsage = null;
    try {
      const raw = await p.complete(purpose, system, attempt === 0 ? user : `${user}\n\nYour previous answer was not valid JSON. Return ONLY the JSON object.`, ctrl.signal);
      const json = parseJSON(raw);
      const u = usageOf(p);
      budget.log.push({ purpose, ok: true, ms: Date.now() - t0, model: p.model, tokensIn: u?.input, tokensOut: u?.output });
      return json;
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      budget.log.push({ purpose, ok: false, ms: Date.now() - t0, model: p.model, error: msg.slice(0, 120) });
      if (budget.signal?.aborted) break;
      const status = e instanceof ProviderError ? e.status : undefined;
      const retryable = status === 429 || (status !== undefined && status >= 500) || e instanceof SyntaxError || msg.includes("JSON");
      // verification must keep a slot unless this IS the verification call
      const reserve = purpose === "verify" ? 0 : 1;
      if (!retryable || budget.remaining - reserve <= 0) break;
      await new Promise((r) => setTimeout(r, 300 + Math.random() * 400));
    } finally {
      clearTimeout(timer);
      budget.signal?.removeEventListener("abort", onAbort);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function shortError(e: unknown): string {
  if (e instanceof ProviderError && e.status) return e.status === 429 ? "provider rate limit" : `provider HTTP ${e.status}`;
  const m = e instanceof Error ? e.message : String(e);
  return /abort/i.test(m) ? "timed out" : m.slice(0, 60);
}

function uncoveredHints(hints: Hint[], reqs: Requirement[]): Hint[] {
  return hints.filter((h) => !reqs.some((r) => r.evidence.some((e) => spanOverlap(e, h.span))));
}

function hintDecision(h: Hint): string {
  if (h.kind !== "owner") return h.kind === "page_count" ? "pages.count" : h.decisionKey;
  const t = h.span.text.toLowerCase();
  return /logo/.test(t) ? "content.logo.owner" : /photo|image|pic/.test(t) ? "content.images.owner" : "content.text.owner";
}

let hintCounter = 0;
function unresolvedHint(h: Hint): Requirement {
  return {
    id: `h${++hintCounter}`,
    decisionKey: hintDecision(h),
    subject: h.kind,
    value: h.span.text,
    unit: null,
    owner: null,
    modality: "unknown",
    polarity: "include",
    context: "current",
    status: "unclear",
    reason: "needs_check",
    evidence: [h.span],
    checks: [
      { name: "V2 Exact span", result: "pass", detail: `Rule hint at ${h.span.messageId}[${h.span.start}-${h.span.end}].` },
      { name: "Recovery", result: "uncertain", detail: "Rules found this but the extractor did not represent it; kept as Unclear, never Missing." },
    ],
    provenance: "client",
    source: "rules",
    needsVerify: false,
    active: true,
    revision: 1,
    labelDoubt: true, // the extractor left it out
  };
}

const SCORED = (r: Requirement) => r.decisionKey !== "project.type" && r.decisionKey !== "business";

/** What the progress view may show before verification: fast-path items are final, others are "checking". */
function progressItems(reqs: Requirement[]) {
  return reqs.filter(SCORED).map((r) => ({
    key: r.decisionKey,
    value: r.value,
    quote: r.evidence[0].text,
    state: r.status !== "confirmed" ? ("unclear" as const) : r.fastPath ? ("verified" as const) : ("checking" as const),
  }));
}

export async function analyze(input: AnalyzeInput): Promise<Analysis> {
  const t0 = Date.now();
  const timings: Record<string, number> = {};
  const emit = input.onEvent ?? (() => {});
  const mark = (k: string, since: number) => {
    timings[k] = Date.now() - since;
    const stage = ({ rules: "rules", "extract+gate": "gate", recover: "recover", verify: "verify", score: "score" } as const)[k as "rules"];
    if (stage) emit({ type: "stage", stage, ms: timings[k] });
  };
  resetIds();
  hintCounter = 0;

  const messages: Message[] = input.messages.map((m, i) => ({ id: m.id ?? `m${i + 1}`, role: "client", version: i + 1, originalText: m.text }));
  const seen: SeenText = {};
  let masked = 0;
  for (const m of messages) {
    const r = maskPII(m.originalText);
    seen[m.id] = r.masked;
    masked += r.count;
  }
  const budget = new Budget(input.maxCalls ?? 3, t0 + (input.deadlineMs ?? 15000), input.signal);
  const meta: AnalysisMeta = {
    analysisId: input.analysisId ?? Math.random().toString(36).slice(2),
    mode: input.mode === "rules" || !input.provider ? "rules" : input.recorded ? "recorded" : "ai",
    provider: input.mode === "ai" ? input.provider?.name ?? null : null,
    model: input.mode === "ai" ? input.provider?.model ?? null : null,
    calls: 0,
    callLog: [],
    timings,
    versions: VERSIONS,
    analysisComplete: false,
    verificationRan: false,
    recoveryRan: false,
    gateRejections: [],
    masked,
  };

  // 2. rule pre-pass
  let s = Date.now();
  const hints = messages.flatMap(hintsFor);
  mark("rules", s);

  // 3-4. extraction + Gate
  let reqs: Requirement[] = [];
  const rejections: string[] = [];
  const useAI = input.mode === "ai" && !!input.provider;
  const seenMsgs = messages.map((m) => ({ id: m.id, text: seen[m.id] }));
  if (useAI) {
    s = Date.now();
    try {
      const out = (await callJSON(input.provider!, budget, "extract", EXTRACT_SYSTEM, extractUser(seenMsgs, hints))) as { requirements?: unknown[] };
      const list = Array.isArray(out?.requirements) ? out.requirements : [];
      const g = gateAll(list, messages, seen, "ai");
      reqs = g.accepted;
      rejections.push(...g.rejected.map((x) => x.reason));
      meta.analysisComplete = true;
    } catch (e) {
      meta.degradedReason = `AI extraction unavailable (${shortError(e)}).`;
      meta.mode = "rules";
    }
    mark("extract+gate", s);
  }
  if (!meta.analysisComplete) {
    const g = gateAll(messages.flatMap(ruleCandidates), messages, seen, "rules");
    reqs = g.accepted;
    rejections.push(...g.rejected.map((x) => x.reason));
    if (!useAI) meta.degradedReason = "Rules-only mode: vague terms, dates, amounts, pages and negation are checked; other decisions are Not analysed.";
  }

  emit({ type: "gated", items: progressItems(reqs) });

  // 5. recovery (only if a slot remains for the final verification)
  let missingHints = uncoveredHints(hints, reqs);
  if (meta.analysisComplete && missingHints.length && budget.remaining >= 2 && budget.timeLeft > 4000) {
    s = Date.now();
    try {
      const out = (await callJSON(input.provider!, budget, "recover", EXTRACT_SYSTEM, recoverUser(seenMsgs, missingHints))) as { requirements?: unknown[] };
      const g = gateAll(Array.isArray(out?.requirements) ? out.requirements : [], messages, seen, "ai");
      // the recovery pass often repeats records it already gave: merge them, never show a page twice
      reqs = dedupe([...reqs, ...g.accepted]);
      rejections.push(...g.rejected.map((x) => x.reason));
      meta.recoveryRan = true;
    } catch {
      /* recovery is optional */
    }
    mark("recover", s);
    missingHints = uncoveredHints(hints, reqs);
  }
  // uncovered relevant hints stay Unclear (needs_check), never Missing
  reqs.push(...missingHints.map(unresolvedHint));

  // V7 conflicts, then the ledger: which of them did the client explicitly call a change?
  resolveConflicts(reqs, messages);
  const updates = detectUpdates(reqs, messages);

  // 6. V9 batched semantic verification — always the last provider call. A newer answer that
  // proposes an update is verified too (same batch, no extra call), so applying it later stays inside the Gate.
  const pendingCheck = (r: Requirement) => !!r.pendingUpdate && r.beforeConflict?.status === "confirmed" && r.beforeConflict.needsVerify && !r.fastPath;
  const toVerify = reqs.filter((r) => (r.status === "confirmed" && r.needsVerify && !r.fastPath) || pendingCheck(r));
  if (toVerify.length === 0) meta.verificationRan = true;
  else {
    s = Date.now();
    let verdicts: Record<string, { verdict: string; reason?: string }> = {};
    let ok = false;
    if (useAI && meta.analysisComplete && budget.remaining >= 1) {
      try {
        const items = toVerify.map((r) => {
          const m = messages.find((x) => x.id === r.evidence[0].messageId)!;
          const nb = neighbourhood(seen[m.id], r.evidence[0].start, r.evidence[0].end);
          return { r, context: [nb.prev?.text, nb.sentence.text, nb.next?.text].filter(Boolean).join(" ") };
        });
        const out = (await callJSON(input.provider!, budget, "verify", VERIFY_SYSTEM, verifyUser(items))) as { results?: { id: string; verdict: string; reason?: string }[] };
        verdicts = Object.fromEntries((out?.results ?? []).map((x) => [x.id, x]));
        ok = true;
        meta.verificationRan = true;
      } catch {
        ok = false;
      }
    }
    for (const r of toVerify) {
      const v = verdicts[r.id];
      if (ok && v?.verdict === "supported") {
        r.verified = true;
        r.checks.push({ name: "V9 Semantic verification", result: "pass", detail: `Verifier: supported${v.reason ? ` — ${v.reason}` : ""}.` });
      } else {
        // a pending update keeps its conflict status; it simply cannot be applied
        if (!pendingCheck(r)) {
          r.status = "unclear";
          r.reason = "needs_check";
        }
        r.checks.push({
          name: "V9 Semantic verification",
          result: ok && v?.verdict === "not_supported" ? "fail" : "uncertain",
          detail: !ok ? "Verification unavailable (rules-only, budget or provider failure): withheld from Confirmed." : v ? `Verifier: ${v.verdict}${v.reason ? ` — ${v.reason}` : ""}.` : "Verifier gave no answer for this item: withheld.",
        });
      }
    }
    mark("verify", s);
  }

  finalizeUpdates(updates, reqs, meta.verificationRan);

  // 7. coverage, scoring, questions
  s = Date.now();
  const { decisions, readiness } = decisionMap(reqs, messages, meta.analysisComplete);
  markUpdateDecisions(decisions, reqs, updates);
  const questions = buildQuestions(decisions, reqs);
  const gaps = buildGaps(messages);
  mark("score", s);

  const meta1 = reqs.find((r) => r.decisionKey === "project.type" && r.context === "current");
  const biz = reqs.find((r) => r.decisionKey === "business" && r.context === "current");
  const typeGuess = /\b(website|site|web ?app|app|landing page|store)\b/i.exec(messages.map((m) => m.originalText).join(" "))?.[1];

  if (input.provider && meta.provider) meta.model = input.provider.model;
  meta.calls = budget.used;
  meta.callLog = budget.log;
  const counts = new Map<string, number>();
  for (const r of rejections) counts.set(r, (counts.get(r) ?? 0) + 1);
  meta.gateRejections = [...counts].map(([reason, count]) => ({ reason, count }));
  timings.total = Date.now() - t0;

  return {
    messages,
    requirements: reqs,
    decisions,
    readiness,
    questions,
    gaps,
    updates,
    projectType: meta1?.value ?? (typeGuess ? typeGuess.toLowerCase() : null),
    business: biz?.value ?? null,
    language: detectLanguage(messages.map((m) => m.originalText)),
    meta,
  };
}
