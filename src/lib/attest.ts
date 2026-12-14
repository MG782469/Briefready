/**
 * "Agreed elsewhere": the freelancer confirmed an open decision with the client on a call, in a meeting
 * or in another chat. Saved as "confirmed by you", never as the client's words: Clarity (the client's
 * own words) does not change; the verdict shows the area as closed by you, separately.
 */
import type { Brief, BriefItem } from "./engine/composer";

export type Attestation = { how: string; date: string; note: string };

/** decision key → what the freelancer recorded */
export function attestedDecisions(brief: Brief | null): Map<string, Attestation> {
  const out = new Map<string, Attestation>();
  for (const i of brief?.items ?? []) if (i.provenance === "user_attested" && i.decisionKey && i.attestation) out.set(i.decisionKey, i.attestation);
  return out;
}

const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Closes one open decision as "confirmed by you". Its open line and its question are kept for Undo. */
export function attestDecision(brief: Brief, key: string, label: string, how: string, note: string): Brief {
  if (attestedDecisions(brief).has(key) || !note.trim()) return brief;
  const qid = `q-${key}`;
  const question = brief.questions.find((q) => q.id === qid && !q.edited && !q.added);
  const open = brief.items.find((i) => i.provenance === "open" && i.decisionKey === key);
  const attestation = (was: BriefItem | undefined) => ({ how, date: today(), note: note.trim(), was: { text: was?.text ?? "", section: was?.section ?? ("tbc" as const), critical: was?.critical, question } });
  const items: BriefItem[] = open
    ? brief.items.map((i) => (i === open ? { ...i, section: "deliverables", provenance: "user_attested", text: `${label}: ${note.trim()}`, attestation: attestation(open) } : i))
    : [...brief.items, { id: `a-${key}-${Date.now().toString(36)}`, section: "deliverables", provenance: "user_attested", decisionKey: key, text: `${label}: ${note.trim()}`, attestation: attestation(undefined) }];
  return { ...brief, items, questions: question ? brief.questions.filter((q) => q !== question) : brief.questions };
}

/** Undo: the open line and its question come back as they were. */
export function unattestDecision(brief: Brief, key: string): Brief {
  const item = brief.items.find((i) => i.provenance === "user_attested" && i.decisionKey === key);
  if (!item) return brief;
  const was = item.attestation?.was;
  const items: BriefItem[] = was?.text
    ? brief.items.map((i) => (i === item ? { ...i, section: was.section, provenance: "open", text: was.text, critical: was.critical, attestation: undefined } : i))
    : brief.items.filter((i) => i !== item);
  const q = was?.question;
  return { ...brief, items, questions: q && !brief.questions.some((x) => x.id === q.id) ? [...brief.questions, q] : brief.questions };
}
