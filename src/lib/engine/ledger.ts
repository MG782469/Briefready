/**
 * Requirement Ledger for the Client Reply Loop 2.0 (Round 3, improvement 1).
 *
 * A later client message can change an earlier answer. V7 already turns two different answers into
 * a conflict. This module looks at each conflict that spans messages and asks one question: did the
 * client SAY it is a change? ("Actually make it 3 pages", "budget 20k kar do", "gallery hata do",
 * "Online booking nahi chahiye"). If yes, it proposes an update: old quote and new quote side by side.
 *
 * Nothing is overwritten here. A proposal is applied only by the freelancer (applyUpdates), and only
 * when the newer answer passed the whole Evidence Gate: V1-V8, plus V9 verification or a tested fast
 * path. Without a cue, or when the newer answer could not be verified, the client is asked instead.
 */
import { describe } from "./composer";
import { decisionMap } from "./coverage";
import { normValue, negationNear } from "./gate";
import { CHANGE_CUE, matches } from "./lexicon";
import { buildQuestions } from "./questions";
import { DECISION_BY_KEY, decisionOf } from "./schema";
import { sentences } from "./text";
import type { Analysis, DecisionView, Message, Requirement, Span, UpdateProposal } from "./types";

/** A set member ("gallery") changes by polarity; anything else changes by value. */
function isSetKey(key: string): boolean {
  return key !== "pages.count" && DECISION_BY_KEY[decisionOf(key)]?.valueType === "set";
}

const msgIndex = (msgs: Message[], id: string) => msgs.findIndex((m) => m.id === id);

export interface Cue {
  text: string;
  messageId: string;
  start: number;
  end: number;
}

/**
 * The change cue for a record, if any: in the sentence that holds its quote, or in a short lead-in
 * sentence right before it ("Actually, one change. 3 pages kar do").
 */
export function changeCue(msg: Message, span: Span): Cue | null {
  const ss = sentences(msg.originalText);
  const i = ss.findIndex((s) => s.start <= span.start && span.start < s.end);
  if (i < 0) return null;
  const scopes = [ss[i]];
  const prev = ss[i - 1];
  if (prev && prev.text.split(/\s+/).length <= 8) scopes.push(prev);
  for (const sc of scopes) {
    const m = matches(CHANGE_CUE, sc.text)[0];
    if (m) return { text: m.text.replace(/,$/, ""), messageId: msg.id, start: sc.start + m.index, end: sc.start + m.index + m.text.replace(/,$/, "").length };
  }
  return null;
}

/**
 * Detects client updates among V7 conflicts. Marks each newer record with `pendingUpdate`; it never
 * changes a status. Call after resolveConflicts and before V9, so the newer records can be verified.
 */
export function detectUpdates(reqs: Requirement[], msgs: Message[]): UpdateProposal[] {
  const groups = new Map<string, Requirement[]>();
  for (const r of reqs) {
    if (!r.conflicted || !r.active || r.provenance !== "client") continue;
    const g = isSetKey(r.decisionKey) ? `${r.decisionKey}|${normValue(r.value)}` : r.decisionKey;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const out: UpdateProposal[] = [];
  for (const [g, list] of groups) {
    const set = isSetKey(list[0].decisionKey);
    const at = (r: Requirement) => [msgIndex(msgs, r.evidence[0].messageId), r.evidence[0].start] as const;
    const sorted = [...list].sort((a, b) => at(a)[0] - at(b)[0] || at(a)[1] - at(b)[1]);
    const val = (r: Requirement) => (set ? r.polarity : normValue(r.value));
    const latest = sorted[sorted.length - 1];
    const newVal = val(latest);
    let lastDiff = -1;
    sorted.forEach((r, i) => {
      if (val(r) !== newVal) lastDiff = i;
    });
    if (lastDiff < 0) continue;
    const old = sorted[lastDiff];
    const newer = sorted.slice(lastDiff + 1);
    // two answers inside one message are a contradiction, not an update
    if (at(newer[0])[0] <= at(old)[0]) continue;

    let cue: Cue | null = null;
    for (const r of newer) {
      const m = msgs.find((x) => x.id === r.evidence[0].messageId)!;
      cue = changeCue(m, r.evidence[0]);
      // "Online booking nahi chahiye" after "online booking chahiye": the negation itself is explicit
      if (!cue && set && r.polarity === "exclude") {
        const neg = negationNear(m.originalText, r.evidence[0].start, r.evidence[0].end);
        if (neg) {
          const idx = m.originalText.indexOf(neg, Math.max(0, r.evidence[0].start - 40));
          cue = { text: neg, messageId: m.id, start: idx, end: idx + neg.length };
        }
      }
      if (cue) break;
    }
    if (!cue) continue;

    const kind: UpdateProposal["kind"] = set ? (latest.polarity === "exclude" ? "remove" : "reinclude") : "replace";
    const chain: UpdateProposal["chain"] = [];
    for (const r of sorted) {
      const text = describe(r);
      if (chain[chain.length - 1]?.text !== text) chain.push({ messageId: r.evidence[0].messageId, text });
    }
    const id = `${g}|${newer[0].evidence[0].messageId}|${newVal}`;
    for (const r of newer) r.pendingUpdate = id;
    out.push({
      id,
      decisionKey: decisionOf(latest.decisionKey),
      recordKey: latest.decisionKey,
      kind,
      member: set ? normValue(latest.value) : undefined,
      from: { text: describe(old), quote: old.evidence[0], reqIds: sorted.slice(0, lastDiff + 1).filter((r) => val(r) !== newVal).map((r) => r.id) },
      to: { text: describe(newer[0]), quote: newer[0].evidence[0], reqIds: newer.map((r) => r.id) },
      cue,
      chain,
      applicable: false,
    });
  }
  return out;
}

/** A newer record may replace the old one only if it passed the whole Gate. */
export function passedGate(r: Requirement): boolean {
  return r.beforeConflict?.status === "confirmed" && (!!r.fastPath || !!r.verified);
}

/** After V9: which proposals the freelancer may apply in one click, and why not otherwise. */
export function finalizeUpdates(updates: UpdateProposal[], reqs: Requirement[], verificationRan: boolean): void {
  for (const u of updates) {
    const newer = reqs.filter((r) => u.to.reqIds.includes(r.id));
    u.applicable = newer.some(passedGate);
    if (!u.applicable) {
      const failed = newer.some((r) => r.checks.some((c) => c.name === "V9 Semantic verification" && c.result === "fail"));
      u.blockedReason = failed
        ? "The verifier did not find the new answer stated clearly, so it cannot replace the old one. Ask the client."
        : verificationRan
          ? "The new answer could not be verified, so it cannot replace the old one yet. Ask the client to confirm."
          : "The new answer could not be verified (AI unavailable), so it cannot replace the old one yet. Ask the client to confirm.";
    }
  }
}

/** Decisions whose only open point is a pending update say so, instead of "two different answers". */
export function markUpdateDecisions(decisions: DecisionView[], reqs: Requirement[], updates: UpdateProposal[]): void {
  for (const d of decisions) {
    if (d.reason !== "conflict") continue;
    const recs = reqs.filter((r) => d.records.includes(r.id) && r.conflicted && r.active);
    const pending = updates.filter((u) => !u.applied && u.applicable && u.decisionKey === d.key);
    if (!recs.length || !pending.length) continue;
    // every conflicted record must belong to an applicable proposal
    const covered = recs.every((r) => pending.some((u) => u.from.reqIds.includes(r.id) || u.to.reqIds.includes(r.id)));
    if (!covered) continue;
    d.reason = "update";
    d.note = pending.map((u) => `${u.from.text} → ${u.to.text}`).join("; ");
  }
}

/**
 * Applies the updates the freelancer accepted. Pure: returns a new Analysis. Old answers become
 * inactive (superseded) and keep their receipts in the ledger; the newer answer becomes Confirmed
 * only if it passed the Gate. Proposals that are not applicable are never applied.
 */
export function applyUpdates(a: Analysis, applied: readonly string[]): Analysis {
  const updates = (a.updates ?? []).map((u) => ({ ...u, applied: u.applicable && applied.includes(u.id) }));
  if (!updates.some((u) => u.applied)) {
    if (!updates.length) return a;
    const decisions = a.decisions.map((d) => ({ ...d }));
    markUpdateDecisions(decisions, a.requirements, updates);
    return { ...a, decisions, updates, questions: buildQuestions(decisions, a.requirements) };
  }
  const reqs = a.requirements.map((r) => ({ ...r, checks: [...r.checks] }));
  const byId = new Map(reqs.map((r) => [r.id, r]));
  for (const u of updates) {
    if (!u.applied) continue;
    const winner = u.to.reqIds.map((id) => byId.get(id)!).find(passedGate);
    for (const id of u.from.reqIds) {
      const r = byId.get(id);
      if (!r) continue;
      r.active = false;
      r.supersededBy = winner?.id;
      r.checks.push({ name: "Ledger", result: "pass", detail: `Replaced by the client's later answer in ${u.cue.messageId} ("${u.cue.text}"); you applied the update. Kept here as history.` });
    }
    for (const id of u.to.reqIds) {
      const r = byId.get(id);
      if (!r) continue;
      r.conflicted = false;
      r.appliedUpdate = u.id;
      if (passedGate(r)) {
        r.status = "confirmed";
        r.reason = undefined;
        r.checks.push({ name: "Ledger", result: "pass", detail: `Client update in ${u.cue.messageId} with the explicit cue "${u.cue.text}", applied by you. The quote passed the Gate${r.fastPath ? ` (tested pattern "${r.fastPath}")` : " and V9 verification"}.` });
      } else {
        r.status = "unclear";
        r.reason = "needs_check";
        r.checks.push({ name: "Ledger", result: "uncertain", detail: "Same new answer, but this quote was not verified on its own; another quote carries the update." });
      }
    }
  }
  const { decisions, readiness } = decisionMap(reqs, a.messages, a.meta.analysisComplete);
  markUpdateDecisions(decisions, reqs, updates);
  return { ...a, requirements: reqs, decisions, readiness, questions: buildQuestions(decisions, reqs), updates };
}
