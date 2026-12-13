/**
 * Safe composer (plan V10). Takes only active, verified, conflict-free client records and
 * routes them: preferred / optional / conditional / unknown commitment -> Decide with client;
 * required inclusion -> Deliverables; unconditional exclusion -> Out of scope. Everything
 * else that is applicable and unsettled is rendered "To be confirmed". Provenance is kept
 * on every item, so user edits are never presented as the client's words.
 */
import { normValue } from "./gate";
import { defaultQLang, type QLang, type Translations } from "./i18n";
import { DECISION_BY_KEY, META_KEYS, decisionOf } from "./schema";
import type { Analysis, DecisionView, Reason, Requirement } from "./types";

export type Section = "deliverables" | "decide" | "out" | "tbc";

export interface BriefItem {
  id: string;
  /**
   * Stable across re-analysis (record ids are renumbered on every review): used to keep the
   * freelancer's edits after a client reply and to diff brief versions.
   */
  key?: string;
  /** One slot per single-valued decision ("5 pages" and "3 pages" share it), one per set member. */
  slot?: string;
  section: Section;
  text: string;
  provenance: "client" | "user_added" | "user_attested" | "open";
  quote?: string;
  messageId?: string;
  reqId?: string;
  decisionKey?: string;
  edited?: boolean;
  originalText?: string;
  attestation?: { how: string; date: string; note: string; was?: { text: string; section: Section; critical?: boolean; question?: BriefQuestion } };
  done?: boolean;
  /** open item that blocks quoting (critical decision group) */
  critical?: boolean;
  /** an applied client update: the earlier answer this item replaced (kept as history) */
  replaces?: { text: string; quote: string; messageId: string; cue: string };
}

export interface BriefQuestion {
  id: string;
  text: string;
  options: string[];
  edited?: boolean;
  added?: boolean;
  /** Hindi / Marathi / Tamil versions; dropped when the English text is edited (it would be stale) */
  tr?: Translations;
}

export interface Brief {
  title: string;
  summary: string;
  items: BriefItem[];
  questions: BriefQuestion[];
  notes: string;
  /** keys of client / open items the freelancer deleted, so a re-check does not bring them back */
  removed?: string[];
  /** the language the questions are sent in (starts as the client's own) */
  lang?: QLang;
}

export const SECTION_TITLE: Record<Section, string> = {
  deliverables: "Deliverables (confirmed by the client)",
  decide: "Decide with client (preferences & conditions)",
  out: "Out of scope (client excluded)",
  tbc: "To be confirmed",
};

const TRANSACTION_TEXT: Record<string, string> = {
  ordering: "online ordering",
  payment: "online payments",
  booking: "online bookings",
  info_only: "information-only website",
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function describe(r: Requirement): string {
  const v = r.value ?? r.subject ?? "";
  const neg = r.polarity === "exclude";
  let base: string;
  switch (r.decisionKey) {
    case "pages.list":
      base = `${cap(v.replace(/\s*pages?$/i, ""))} page`;
      break;
    case "pages.count":
      base = `${v} ${/^(1|one|ek)$/i.test(v.trim()) ? "page" : "pages"} in total`;
      break;
    case "features":
      base = cap(v);
      break;
    case "transactions": {
      const key = Object.keys(TRANSACTION_TEXT).find((k) => v.toLowerCase().includes(k.split("_")[0])) ?? "";
      base = cap(TRANSACTION_TEXT[key] ?? v);
      break;
    }
    case "deadline":
      base = `Timing: ${v}`;
      break;
    case "budget":
      {
        const num = /^\d+(-\d+)?$/.test(v);
        const amount = num ? v.split("-").map((x) => Number(x).toLocaleString("en-IN")).join("–") : v;
        base = `Budget: ${r.unit === "INR" ? "₹" : ""}${amount}${r.unit ? "" : num ? " (currency not stated)" : ""}`;
      }
      break;
    case "content.text.owner":
    case "content.images.owner":
    case "content.logo.owner": {
      const what = r.decisionKey.split(".")[1];
      const who = (r.owner ?? v).toLowerCase();
      base = /client|customer|me|i\b|we/.test(who) || who === "client" ? `Client provides the ${what}` : `Freelancer provides the ${what}`;
      break;
    }
    default: {
      const label = DECISION_BY_KEY[decisionOf(r.decisionKey)]?.label ?? r.decisionKey;
      base = `${label}: ${v}`;
    }
  }
  if (neg) base = `No ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
  if (r.modality === "preferred") return `${base} (preferred)`;
  if (r.modality === "optional") return `${base} (if possible)`;
  if (r.modality === "conditional") return `${base} (conditional)`;
  return base;
}

export function reasonText(reason: Reason | undefined, term?: string, note?: string): string {
  switch (reason) {
    case "vague_time":
      return `"${term ?? "?"}" is not a date`;
    case "vague_quality":
      return `"${term ?? "?"}" can be read many ways — ask for references`;
    case "vague_size":
      return `"${term ?? "?"}" does not say how much`;
    case "vague_budget":
      return `"${term ?? "?"}" is not an amount`;
    case "preference":
      return "stated as a preference, not a commitment";
    case "conditional":
      return "depends on a condition";
    case "conflict":
      return "the client gave different answers";
    case "update":
      return note ? `the client changed it (${note}); apply the update in Review` : "the client changed it; apply the update in Review";
    case "partial":
      return note ?? "only partly stated";
    case "past_context":
      return "about an earlier project, not this one";
    case "example":
      return "given as an example only";
    case "needs_check":
      return "mentioned, but could not be verified";
    case "not_mentioned":
      return "not mentioned";
    default:
      return "not analysed";
  }
}

const isSet = (key: string) => key !== "pages.count" && DECISION_BY_KEY[decisionOf(key)]?.valueType === "set";

/** Stable identity of a client item: the same claim gets the same key on every re-check. */
export function itemKey(r: Pick<Requirement, "decisionKey" | "value" | "polarity" | "modality">): string {
  return `c:${r.decisionKey}:${normValue(r.value)}:${r.polarity}:${r.modality}`;
}

/** One slot per single-valued decision ("5 pages" and "3 pages" share it), one per set member. */
export function itemSlot(r: Pick<Requirement, "decisionKey" | "value">): string {
  return isSet(r.decisionKey) ? `c:${r.decisionKey}:${normValue(r.value)}` : `c:${r.decisionKey}`;
}

export function composeBrief(a: Analysis): Brief {
  const items: BriefItem[] = [];
  const byId = new Map(a.requirements.map((r) => [r.id, r]));
  const usable = a.requirements.filter(
    (r) => r.provenance === "client" && r.status === "confirmed" && r.active && r.context === "current" && !r.conflicted && !META_KEYS.includes(r.decisionKey as (typeof META_KEYS)[number]),
  );
  for (const r of usable) {
    let section: Section;
    if (r.modality === "preferred" || r.modality === "optional" || r.modality === "conditional" || r.modality === "unknown") section = "decide";
    else if (r.polarity === "include") section = "deliverables";
    else section = "out";
    const u = r.appliedUpdate ? a.updates?.find((x) => x.id === r.appliedUpdate) : undefined;
    items.push({
      id: `b-${r.id}`,
      key: itemKey(r),
      slot: itemSlot(r),
      section,
      text: describe(r),
      provenance: "client",
      quote: r.evidence.map((e) => e.text).join(" … "),
      messageId: r.evidence[0].messageId,
      reqId: r.id,
      decisionKey: decisionOf(r.decisionKey),
      replaces: u ? { text: u.from.text, quote: u.from.quote.text, messageId: u.from.quote.messageId, cue: u.cue.text } : undefined,
    });
  }
  const open = a.decisions
    .filter((d) => d.applicability === "applicable" && !d.settled)
    .sort((x, y) => Number(!!y.group) - Number(!!x.group));
  for (const d of open) {
    const term = d.records.map((id) => byId.get(id)?.vagueTerm).find(Boolean);
    items.push({
      id: `t-${d.key}`,
      key: `t:${d.key}`,
      slot: `t:${d.key}`,
      section: "tbc",
      text: `${d.label} — ${reasonText(d.reason, term, d.note)}`,
      provenance: "open",
      decisionKey: d.key,
      critical: !!d.group,
    });
  }
  const type = a.projectType ?? "Website";
  const summary = [
    `${cap(type)} project${a.business ? ` for ${a.business}` : ""}.`,
    `Readiness: coverage ${a.readiness.coverage}%, clarity ${a.readiness.clarity}%, ${a.readiness.blockers}/${a.readiness.totalGroups} critical decisions open.`,
  ].join(" ");
  return {
    title: `Project brief — ${cap(type)}${a.business ? ` for ${a.business}` : ""}`,
    summary,
    items,
    questions: a.questions.map((q) => ({ id: q.id, text: q.text, options: q.options, ...(q.tr ? { tr: q.tr } : {}) })),
    notes: "",
    lang: defaultQLang(a.language),
  };
}

export function provenanceTag(i: BriefItem): string {
  if (i.provenance === "client") {
    const base = i.edited ? `client said: "${i.quote}" (${i.messageId ?? "m1"}) — wording edited by you` : `client: "${i.quote}"${i.messageId && i.messageId !== "m1" ? ` (${i.messageId})` : ""}`;
    return i.replaces ? `${base} — client update ("${i.replaces.cue}") applied by you; replaces ${i.replaces.messageId}: "${i.replaces.quote}"` : base;
  }
  if (i.provenance === "user_added") return "added by you";
  if (i.provenance === "user_attested") return `confirmed by you (${i.attestation?.how ?? "note"}, ${i.attestation?.date ?? ""}${i.attestation?.note ? `: ${i.attestation.note}` : ""}) — not in the client's messages`;
  return "open";
}

export function briefToMarkdown(b: Brief, messages: { id: string; originalText: string }[]): string {
  const out: string[] = [`# ${b.title}`, "", b.summary, ""];
  out.push("## Original request (quoted)", "");
  for (const m of messages) out.push(...m.originalText.split("\n").map((l) => `> ${l}`), "");
  for (const s of ["deliverables", "decide", "out", "tbc"] as Section[]) {
    const list = b.items.filter((i) => i.section === s);
    if (!list.length && s !== "tbc") continue;
    out.push(`## ${SECTION_TITLE[s]}`, "");
    if (s === "deliverables") for (const i of list) out.push(`- [${i.done ? "x" : " "}] ${i.text} — _${provenanceTag(i)}_`);
    else if (s === "tbc") {
      const line = (i: BriefItem) => `- ${i.text}${i.provenance !== "open" ? ` — _${provenanceTag(i)}_` : ""}`;
      const must = list.filter((i) => i.critical);
      const rest = list.filter((i) => !i.critical);
      if (must.length) out.push("**Must settle before quoting:**", "", ...must.map(line));
      if (must.length && rest.length) out.push("", "**Also to confirm:**", "");
      out.push(...rest.map(line));
    } else for (const i of list) out.push(`- ${i.text} — _${provenanceTag(i)}_`);
    if (!list.length) out.push("- Nothing open.");
    out.push("");
  }
  if (b.questions.length) {
    out.push("## Questions for the client", "");
    b.questions.forEach((q, i) => out.push(`${i + 1}. ${q.text}${q.options.length ? ` (${q.options.join(" / ")})` : ""}`));
    out.push("");
  }
  if (b.notes.trim()) out.push("## Notes (added by you)", "", b.notes.trim(), "");
  out.push("---", "_Generated with BriefReady. Items marked client cite the client's own words; anything else is labelled as yours or open._");
  return out.join("\n");
}

export function briefToPlain(b: Brief): string {
  const out: string[] = [b.title, ""];
  for (const s of ["deliverables", "decide", "out", "tbc"] as Section[]) {
    const list = b.items.filter((i) => i.section === s);
    if (!list.length) continue;
    out.push(`${SECTION_TITLE[s]}:`);
    for (const i of list) out.push(`- ${i.text}${i.provenance === "user_added" ? " (added by me)" : i.provenance === "user_attested" ? " (confirmed on call)" : ""}`);
    out.push("");
  }
  return out.join("\n").trim();
}

export type { DecisionView };
