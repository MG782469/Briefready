/**
 * Brief versions (Round 3, improvement 1). Every client message starts a new version of the brief:
 * v1 from the first request, v2 after the first reply, and so on. Each version keeps a snapshot, the
 * client message that caused it, the updates the freelancer applied while it was current, and a diff
 * against the version before it. Pure functions; the page keeps the list in session storage (and in
 * the opt-in on-device history), never on a server.
 */
import type { Brief, BriefItem, Section } from "./composer";
import type { Readiness } from "./types";

export interface SnapItem {
  slot: string;
  key: string;
  section: Section;
  text: string;
  provenance: BriefItem["provenance"];
  quote?: string;
  messageId?: string;
  decisionKey?: string;
  replaces?: BriefItem["replaces"];
}

export interface BriefVersion {
  n: number;
  /** the client message that caused this version */
  messageId: string;
  message: string;
  at: string;
  items: SnapItem[];
  readiness: { coverage: number; clarity: number; blockers: number; ready: boolean };
  /** client updates the freelancer applied while this version was current */
  applied: { id: string; text: string; at: string }[];
}

export type DiffKind = "changed" | "added" | "removed" | "moved" | "opened" | "settled";

export interface DiffEvent {
  kind: DiffKind;
  who: "client" | "you";
  text: string;
  from?: string;
  section?: Section;
  fromSection?: Section;
  quote?: string;
  messageId?: string;
  /** a changed answer that came in as a client update the freelancer applied */
  update?: { cue: string; fromQuote: string; fromMessageId: string };
}

const slotOf = (i: BriefItem): string =>
  i.slot ?? (i.provenance === "user_added" ? `u:${i.id}` : i.provenance === "user_attested" ? `a:${i.decisionKey ?? i.id}` : i.key ?? `i:${i.id}`);

export function snapshot(b: Brief): SnapItem[] {
  return b.items.map((i) => ({
    slot: i.provenance === "user_attested" ? `a:${i.decisionKey ?? i.id}` : slotOf(i),
    key: i.key ?? i.id,
    section: i.section,
    text: i.text,
    provenance: i.provenance,
    quote: i.quote,
    messageId: i.messageId,
    decisionKey: i.decisionKey,
    replaces: i.replaces,
  }));
}

const readinessOf = (r: Readiness) => ({ coverage: r.coverage, clarity: r.clarity, blockers: r.blockers, ready: r.readyToQuote });

const ORDER: Record<DiffKind, number> = { changed: 0, added: 1, removed: 2, moved: 3, settled: 4, opened: 5 };

/** What changed from one version of the brief to the next. */
export function diffVersions(prev: SnapItem[] | null, next: SnapItem[]): DiffEvent[] {
  if (!prev) return [];
  const group = (xs: SnapItem[]) => {
    const m = new Map<string, SnapItem[]>();
    for (const x of xs) m.set(x.slot, [...(m.get(x.slot) ?? []), x]);
    return m;
  };
  const P = group(prev);
  const N = group(next);
  const out: DiffEvent[] = [];
  const who = (x: SnapItem): DiffEvent["who"] => (x.provenance === "user_added" || x.provenance === "user_attested" ? "you" : "client");
  for (const slot of new Set([...P.keys(), ...N.keys()])) {
    const p = P.get(slot) ?? [];
    const n = N.get(slot) ?? [];
    const open = slot.startsWith("t:");
    if (!p.length) {
      for (const x of n) out.push({ kind: open ? "opened" : "added", who: who(x), text: x.text, section: x.section, quote: x.quote, messageId: x.messageId });
      continue;
    }
    if (!n.length) {
      for (const x of p) out.push({ kind: open ? "settled" : "removed", who: who(x), text: x.text, section: x.section, quote: x.quote, messageId: x.messageId });
      continue;
    }
    if (open) continue; // still open: only the reason wording changed
    const pt = p.map((x) => x.text).sort().join(" / ");
    const nt = n.map((x) => x.text).sort().join(" / ");
    const x = n[0];
    if (pt !== nt) {
      const u = n.find((y) => y.replaces)?.replaces;
      out.push({ kind: "changed", who: who(x), from: pt, text: nt, section: x.section, quote: x.quote, messageId: x.messageId, update: u ? { cue: u.cue, fromQuote: u.quote, fromMessageId: u.messageId } : undefined });
    } else if (p[0].section !== x.section) {
      out.push({ kind: "moved", who: who(x), text: x.text, fromSection: p[0].section, section: x.section, quote: x.quote, messageId: x.messageId });
    }
  }
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/**
 * The version list after an analysis lands. A new client message adds a version; the version before
 * it stays frozen as it was. Re-checking the same messages refreshes the current version.
 */
export function onAnalysis(versions: BriefVersion[], messages: string[], brief: Brief, readiness: Readiness, now = new Date()): BriefVersion[] {
  const n = messages.length;
  const make = (): BriefVersion => ({ n, messageId: `m${n}`, message: messages[n - 1], at: now.toISOString(), items: snapshot(brief), readiness: readinessOf(readiness), applied: [] });
  if (!versions.length || n === 1 || versions[0].message !== messages[0]) return n === 1 ? [make()] : backfill(messages, brief, readiness, now);
  if (n > versions[versions.length - 1].n) return [...versions, make()];
  return [...versions.slice(0, -1), { ...versions[versions.length - 1], items: snapshot(brief), readiness: readinessOf(readiness) }];
}

/** A thread opened without its earlier versions (e.g. from an old history entry): one version per message, only the last has a snapshot. */
function backfill(messages: string[], brief: Brief, readiness: Readiness, now: Date): BriefVersion[] {
  return messages.map((m, i) => ({
    n: i + 1,
    messageId: `m${i + 1}`,
    message: m,
    at: now.toISOString(),
    items: i === messages.length - 1 ? snapshot(brief) : [],
    readiness: readinessOf(readiness),
    applied: [],
  }));
}

/** Keeps the current version in step with the live brief (edits, applied updates). */
export function refreshCurrent(versions: BriefVersion[], brief: Brief, readiness: Readiness): BriefVersion[] {
  if (!versions.length) return versions;
  const last = versions[versions.length - 1];
  return [...versions.slice(0, -1), { ...last, items: snapshot(brief), readiness: readinessOf(readiness) }];
}

export function recordApplied(versions: BriefVersion[], u: { id: string; text: string }, undo = false, now = new Date()): BriefVersion[] {
  if (!versions.length) return versions;
  const last = versions[versions.length - 1];
  const applied = undo ? last.applied.filter((x) => x.id !== u.id) : [...last.applied.filter((x) => x.id !== u.id), { ...u, at: now.toISOString() }];
  return [...versions.slice(0, -1), { ...last, applied }];
}

/**
 * The fresh brief after a re-check, merged with what the freelancer did to the previous one: wording
 * edits and ticks on the same client item (same key), items they added or confirmed themselves,
 * edited and added questions, notes, and items they deleted (which a re-check must not bring back).
 */
export function mergeBrief(fresh: Brief, prev: Brief | null): Brief {
  if (!prev) return fresh;
  const prevByKey = new Map(prev.items.filter((i) => i.key && (i.provenance === "client" || i.provenance === "open")).map((i) => [i.key!, i]));
  const removed = new Set(prev.removed ?? []);
  const mine = prev.items.filter((i) => i.provenance === "user_added" || i.provenance === "user_attested");
  const attested = new Set(mine.filter((i) => i.provenance === "user_attested").map((i) => i.decisionKey));
  const items = fresh.items
    .filter((i) => !(i.key && removed.has(i.key)))
    .filter((i) => !(i.provenance === "open" && attested.has(i.decisionKey)))
    .map((i) => {
      const p = i.key ? prevByKey.get(i.key) : undefined;
      if (!p || p.provenance !== i.provenance || !(p.edited || p.done)) return i;
      return { ...i, text: p.edited ? p.text : i.text, edited: p.edited, originalText: p.edited ? i.text : undefined, done: p.done };
    });
  const editedQs = new Map(prev.questions.filter((q) => q.edited).map((q) => [q.id, q]));
  return {
    ...fresh,
    items: [...items, ...mine],
    // a decision you confirmed elsewhere is not asked again
    questions: [...fresh.questions.filter((q) => !(attested.has(q.id.replace(/^q-/, "")) && !editedQs.has(q.id))).map((q) => editedQs.get(q.id) ?? q), ...prev.questions.filter((q) => q.added)],
    notes: prev.notes,
    removed: prev.removed,
    lang: prev.lang ?? fresh.lang,
  };
}

/** A plain-text change log the freelancer can paste into WhatsApp or keep with the quote. */
export function versionsToText(versions: BriefVersion[]): string {
  const day = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const out: string[] = ["Scope change log"];
  for (const v of versions) {
    out.push("", `v${v.n} · ${day(v.at)} · ${v.n === 1 ? "first request" : "client reply"} (${v.messageId})`);
    const prev = versions.find((x) => x.n === v.n - 1);
    if (!prev) {
      out.push(`- Deliverables: ${v.items.filter((i) => i.section === "deliverables").map((i) => i.text).join(", ") || "none yet"}`);
      continue;
    }
    if (!prev.items.length) {
      out.push("- (earlier version not saved in this browser)");
      continue;
    }
    const ev = diffVersions(prev.items, v.items).filter((e) => e.kind !== "opened" && e.kind !== "settled");
    for (const e of ev) {
      const src = e.who === "you" ? " (by me)" : e.quote ? ` (client: "${e.quote}")` : "";
      if (e.kind === "changed") out.push(`- Changed: ${e.from} -> ${e.text}${src}`);
      else if (e.kind === "added") out.push(`- Added: ${e.text}${src}`);
      else if (e.kind === "removed") out.push(`- Removed: ${e.text}`);
      else if (e.kind === "moved") out.push(`- Moved: ${e.text}`);
    }
    if (!ev.length) out.push("- No change to the scope");
  }
  return out.join("\n");
}
