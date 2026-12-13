/**
 * Dynamic schema coverage + decision map + Readiness 2.0 (plan 9.4, 9.6).
 * Record support and decision settlement are independent: a Confirmed preference
 * leaves its decision open. Only client records count; user edits never do.
 */
import { COMPLETE_LIST, LIST_CLOSED, LIST_DONE, PAGE_WORD, has } from "./lexicon";
import { valueToNumber } from "./normalize";
import { ALL_DECISIONS, BASE_DECISIONS, CRITICAL_GROUPS, MODULE_DECISIONS, MODULE_LABEL, type DecisionDef, type ModuleKey, decisionOf } from "./schema";
import { sentenceAround, sentences } from "./text";
import type { DecisionView, Message, Readiness, Reason, Requirement } from "./types";

const isCurrent = (r: Requirement) => r.active && r.provenance === "client" && (r.context === "current" || r.context === "example" || r.context === "unknown");
const eligible = (r: Requirement) => isCurrent(r) && r.context === "current" && r.status === "confirmed" && !r.conflicted;
const unconditional = (r: Requirement) => r.modality === "required" || r.modality === "unknown";
const settles = (r: Requirement) => (r.polarity === "include" && r.modality === "required") || (r.polarity === "exclude" && unconditional(r));

export function activeModules(reqs: Requirement[]): { active: Set<ModuleKey>; closed: Set<ModuleKey>; infoOnly: boolean } {
  const active = new Set<ModuleKey>();
  const closed = new Set<ModuleKey>();
  let infoOnly = false;
  for (const r of reqs) {
    if (!isCurrent(r) || r.context !== "current") continue;
    const v = (r.value ?? "").toLowerCase();
    if (r.decisionKey === "transactions") {
      const mod: ModuleKey | null = v.includes("order") ? "ordering" : v.includes("pay") ? "payment" : v.includes("book") ? "booking" : null;
      if (v.includes("info")) {
        if (r.status === "confirmed" && r.modality === "required") infoOnly = true;
        continue;
      }
      if (!mod) continue;
      if (r.polarity === "exclude" && r.status === "confirmed" && unconditional(r)) closed.add(mod);
      else if (r.polarity === "include") active.add(mod);
    }
    if ((r.decisionKey === "features" || r.decisionKey === "pages.list") && /blog|article|post/.test(v) && r.polarity === "include") active.add("blog");
    if (r.decisionKey === "languages" && r.polarity === "include" && /hindi|marathi|tamil|telugu|gujarati|bengali|kannada|punjabi|both|multi|\band\b|,/.test(v)) active.add("multilingual");
  }
  for (const c of closed) active.delete(c);
  if (infoOnly) {
    for (const m of ["ordering", "payment", "booking"] as ModuleKey[]) active.delete(m);
  }
  return { active, closed, infoOnly };
}

function completenessCue(r: Requirement, msgs: Message[]): boolean {
  return r.evidence.some((s) => {
    const m = msgs.find((x) => x.id === s.messageId);
    if (!m) return false;
    return has(COMPLETE_LIST, sentenceAround(m.originalText, s.start, s.end).text);
  });
}

/**
 * Reply Loop: the client answers "Is that the full list?" in a later message ("Yes, that's the full list",
 * "bas yahi pages", "बस इतने ही पेज"). The quote is the client's own words, so the page list is settled.
 * Only at or after the message that named the last page, never in a question or a "not the full list".
 */
export function listClosedBy(members: Requirement[], msgs: Message[]): { messageId: string; text: string } | null {
  const last = Math.max(...members.map((m) => msgs.findIndex((x) => x.id === m.evidence[0]?.messageId)));
  if (last < 0) return null;
  for (const m of msgs.slice(last)) {
    for (const s of sentences(m.originalText)) {
      const t = s.text.trim();
      if (!t || /[?？]\s*$/.test(t) || /\b(not|isn'?t|nahi hai)\s+(the\s+)?(full|complete)\b/i.test(t)) continue;
      if (has(LIST_CLOSED, t) || (has(LIST_DONE, t) && has(PAGE_WORD, t))) return { messageId: m.id, text: t };
    }
  }
  return null;
}

function decide(def: DecisionDef, reqs: Requirement[], msgs: Message[], complete: boolean): DecisionView {
  const records = reqs.filter((r) => decisionOf(r.decisionKey) === def.key && r.provenance === "client");
  const current = records.filter(isCurrent);
  const mentioned = current.some((r) => r.status === "confirmed" || r.status === "unclear");
  const elig = current.filter(eligible);
  let settled = false;
  let note: string | undefined;
  let closedBy: DecisionView["closedBy"];
  let partial = false;

  if (def.key === "pages.list") {
    const members = elig.filter((r) => r.decisionKey === "pages.list" && r.polarity === "include" && r.modality === "required");
    const countRec = elig.find((r) => r.decisionKey === "pages.count" && unconditional(r));
    const count = countRec ? valueToNumber(countRec.value) : null;
    const names = new Set(members.map((m) => (m.value ?? "").toLowerCase()));
    const shown = [...new Set(members.map((m) => (m.value ?? "").replace(/^./, (c) => c.toUpperCase())))];
    const closedReply = names.size > 0 && count === null ? listClosedBy(members, msgs) : null;
    if (count !== null && names.size === count) settled = true;
    else if (names.size > 0 && count === null && members.some((m) => completenessCue(m, msgs))) settled = true;
    else if (closedReply) {
      settled = true;
      closedBy = closedReply;
    }
    else if (count !== null && names.size > count) note = `Client named ${names.size} pages but said ${count}.`;
    else if (count !== null && names.size === 0) note = `${count} pages stated, but which ones is open.`;
    else if (names.size > 0) note = `Named so far: ${shown.join(", ")}. Is that the full list?`;
    partial = !settled && (names.size > 0 || count !== null);
  } else if (def.key === "transactions") {
    const resolved = new Map<string, boolean>();
    for (const r of elig) {
      const v = (r.value ?? "").toLowerCase();
      if (v.includes("info") && r.modality === "required") settled = true;
      for (const m of ["order", "pay", "book"]) if (v.includes(m) && settles(r)) resolved.set(m, true);
    }
    if (!settled && resolved.size === 3) settled = true;
    if (!settled && elig.length) {
      partial = true;
      const parts: string[] = [];
      for (const r of elig) parts.push(`${r.polarity === "exclude" ? "no " : ""}${r.value}${r.modality !== "required" && r.modality !== "unknown" ? ` (${r.modality})` : ""}`);
      note = `Stated: ${[...new Set(parts)].join(", ")}. The rest is open.`;
    }
  } else if (def.valueType === "set") {
    const members = elig.filter((r) => settles(r));
    if (members.length && members.some((m) => completenessCue(m, msgs))) settled = true;
    else if (def.key === "languages" && members.length) settled = true;
    partial = !settled && members.length > 0;
    if (partial) note = `Named so far: ${[...new Set(members.map((m) => `${m.polarity === "exclude" ? "no " : ""}${m.value}`))].join(", ")}. Is that everything?`;
  } else {
    const blocking = current.some((r) => r.status === "unclear" && (r.reason === "conflict" || r.reason?.startsWith("vague")));
    settled = !blocking && elig.some(settles);
  }

  let status: DecisionView["status"];
  let reason: Reason | undefined;
  if (settled) status = "confirmed";
  else if (mentioned) {
    status = "unclear";
    const rs = current.map((r) => r.reason).filter(Boolean) as Reason[];
    reason =
      rs.find((x) => x === "conflict") ??
      rs.find((x) => x.startsWith("vague")) ??
      (partial ? "partial" : undefined) ??
      (elig.some((r) => r.modality === "conditional") ? "conditional" : undefined) ??
      (elig.some((r) => r.modality === "preferred" || r.modality === "optional") ? "preference" : undefined) ??
      rs.find((x) => x === "example") ??
      "needs_check";
  } else {
    status = complete ? "missing" : "not_analysed";
    reason = complete ? "not_mentioned" : undefined;
  }

  return {
    key: def.key,
    label: def.label,
    group: def.group,
    weight: def.weight,
    module: def.module,
    applicability: "applicable",
    status,
    reason,
    settled,
    mentioned: mentioned || settled,
    records: records.map((r) => r.id),
    note,
    ...(closedBy ? { closedBy } : {}),
  };
}

const halfUp = (n: number) => Math.floor(n + 0.5);

export function decisionMap(reqs: Requirement[], msgs: Message[], complete: boolean): { decisions: DecisionView[]; readiness: Readiness } {
  const { active, closed } = activeModules(reqs);
  const defs = [...BASE_DECISIONS, ...MODULE_DECISIONS.filter((d) => d.module && active.has(d.module))];
  const decisions = defs.map((d) => decide(d, reqs, msgs, complete));
  // closed capabilities: shown collapsed as not applicable
  for (const d of MODULE_DECISIONS) {
    if (d.module && closed.has(d.module)) {
      decisions.push({
        key: d.key, label: d.label, weight: d.weight, module: d.module, group: d.group,
        applicability: "not_applicable", status: "confirmed", settled: true, mentioned: true, records: [],
        note: `Not needed: the client excluded ${MODULE_LABEL[d.module]}.`,
      });
    }
  }
  const applicable = decisions.filter((d) => d.applicability === "applicable");
  const totalWeight = applicable.reduce((s, d) => s + d.weight, 0);
  const mentionedWeight = applicable.filter((d) => d.mentioned).reduce((s, d) => s + d.weight, 0);
  const settledWeight = applicable.filter((d) => d.settled).reduce((s, d) => s + d.weight, 0);
  const blockerGroups = CRITICAL_GROUPS.filter((g) => applicable.some((d) => d.group === g && !d.settled));
  const moduleNotes = [...active].map((m) => {
    const n = MODULE_DECISIONS.filter((d) => d.module === m).length;
    return `${n} new decisions became relevant because ${MODULE_LABEL[m]} was mentioned.`;
  });
  const readiness: Readiness = {
    complete,
    coverage: totalWeight ? halfUp((100 * mentionedWeight) / totalWeight) : 0,
    clarity: totalWeight ? halfUp((100 * settledWeight) / totalWeight) : 0,
    blockers: blockerGroups.length,
    blockerGroups,
    totalGroups: CRITICAL_GROUPS.length,
    readyToQuote: complete && blockerGroups.length === 0,
    totalWeight,
    mentionedWeight,
    settledWeight,
    moduleNotes,
  };
  return { decisions, readiness };
}

export { ALL_DECISIONS };
