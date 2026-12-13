import type { ClientLang, Translations } from "./i18n";
import { z } from "zod";

/** Versions recorded on every review (plan 10.3: schema versioning). */
export const VERSIONS = {
  schema: "website-1.0",
  prompt: "extract-v2",
  gate: "gate-2.1-r3",
  ledger: "ledger-1.0",
} as const;

export const ModalitySchema = z.enum(["required", "preferred", "optional", "conditional", "unknown"]);
export const PolaritySchema = z.enum(["include", "exclude"]);
export const ContextSchema = z.enum(["current", "past", "example", "unknown"]);

export type Modality = z.infer<typeof ModalitySchema>;
export type Polarity = z.infer<typeof PolaritySchema>;
export type ReqContext = z.infer<typeof ContextSchema>;

export type Status = "confirmed" | "unclear" | "missing" | "not_analysed";

export type Reason =
  | "vague_time"
  | "vague_quality"
  | "vague_size"
  | "vague_budget"
  | "preference"
  | "conditional"
  | "conflict"
  | "past_context"
  | "example"
  | "needs_check"
  | "partial"
  | "update"
  | "not_mentioned";

export type Provenance = "client" | "user_added" | "user_attested";

export interface Message {
  id: string; // m1, m2 ...
  role: "client";
  version: number;
  originalText: string; // immutable, byte-for-byte what was pasted
}

export interface Span {
  messageId: string;
  start: number;
  end: number;
  text: string; // always original text, never paraphrased
}

export interface Check {
  name: string; // V1..V9
  result: "pass" | "fail" | "uncertain";
  detail: string;
}

/** One candidate as proposed by the LLM (or the rule extractor in degraded mode). */
export const CandidateSchema = z.object({
  decisionKey: z.string().min(1),
  subject: z.string().optional().default(""),
  value: z
    .union([z.string(), z.number(), z.null()])
    .optional()
    .transform((v) => (v === undefined || v === null ? null : String(v))),
  unit: z.string().nullable().optional().transform((v) => v ?? null),
  owner: z.string().nullable().optional().transform((v) => v ?? null),
  modality: ModalitySchema.catch("unknown"),
  polarity: PolaritySchema.catch("include"),
  context: ContextSchema.catch("unknown"),
  evidence: z
    .array(z.object({ messageId: z.string().default("m1"), quote: z.string().min(1) }))
    .min(1),
});
export type Candidate = z.infer<typeof CandidateSchema>;

export interface Requirement {
  id: string;
  decisionKey: string;
  subject: string;
  value: string | null;
  unit: string | null;
  owner: string | null;
  modality: Modality;
  polarity: Polarity;
  context: ReqContext;
  status: Status;
  reason?: Reason;
  vagueTerm?: string;
  evidence: Span[];
  checks: Check[];
  provenance: Provenance;
  source: "ai" | "rules";
  fastPath?: string;
  needsVerify: boolean;
  forceVerify?: boolean;
  /** The extractor's label is not what the text says: it left this answer out (rules found it), or called a single answer
   *  "excluded" with no negation nearby. V7 reads such a record as the client wrote it when a later message answers differently. */
  labelDoubt?: boolean;
  verified?: boolean;
  conflicted?: boolean;
  /** What the record was before V7 marked it conflicted (Reply Loop 2.0 uses it to decide if an update may be applied). */
  beforeConflict?: { status: Status; reason?: Reason; needsVerify: boolean };
  /** Id of the client update this newer record proposes (never applied without the freelancer's click). */
  pendingUpdate?: string;
  /** Set when an applied update replaced this record: the id of the record that replaced it. */
  supersededBy?: string;
  /** Set on the newer record once the freelancer applied the update. */
  appliedUpdate?: string;
  active: boolean;
  revision: number;
}

/**
 * Reply Loop 2.0: a later client message changed an earlier answer AND said so explicitly
 * ("actually", "make it", "uski jagah", "hata do", a negation of an earlier request). The update is
 * only proposed: the brief keeps both answers open until the freelancer applies it in one click.
 */
export interface UpdateProposal {
  id: string;
  /** decision the update belongs to (pages.count -> pages.list) */
  decisionKey: string;
  /** the record key that changed (pages.count, budget, pages.list ...) */
  recordKey: string;
  kind: "replace" | "remove" | "reinclude";
  /** for set decisions: the member that changed ("gallery", "booking") */
  member?: string;
  from: { text: string; quote: Span; reqIds: string[] };
  to: { text: string; quote: Span; reqIds: string[] };
  /** the explicit change cue in the newer message */
  cue: { text: string; messageId: string; start: number; end: number };
  /** every value this decision took, oldest first */
  chain: { messageId: string; text: string }[];
  /** the newer answer passed the whole Gate (V1-V8 plus V9 or a tested fast path) */
  applicable: boolean;
  blockedReason?: string;
  applied?: boolean;
}

export interface GapCard {
  term: string;
  category: "time" | "quality" | "size" | "budget" | "comparison";
  span: Span;
  readings: string[];
  question: string;
}

export interface DecisionView {
  key: string;
  label: string;
  group?: string;
  weight: number;
  module?: string;
  applicability: "applicable" | "not_applicable";
  status: Status;
  reason?: Reason;
  settled: boolean;
  mentioned: boolean;
  records: string[]; // requirement ids
  note?: string;
  /** The client's own sentence that closed a list ("Yes, that's the full list"): the receipt for settling it. */
  closedBy?: { messageId: string; text: string };
}

export interface Readiness {
  complete: boolean;
  coverage: number; // integer %
  clarity: number; // integer %
  blockers: number;
  blockerGroups: string[];
  totalGroups: number;
  readyToQuote: boolean;
  totalWeight: number;
  mentionedWeight: number;
  settledWeight: number;
  moduleNotes: string[];
}

export interface Question {
  id: string;
  decisionKeys: string[];
  text: string;
  options: string[];
  priority: number;
  why: string;
  /** the same question in Hindi, Marathi and Tamil (fixed text, see i18n.ts) */
  tr?: Translations;
}

export interface Hint {
  kind: "date" | "money" | "page" | "page_count" | "owner" | "transaction";
  decisionKey: string;
  span: Span;
}

export interface AnalysisMeta {
  analysisId: string;
  mode: "ai" | "rules" | "recorded";
  provider: string | null;
  model: string | null;
  calls: number;
  callLog: { purpose: string; ok: boolean; ms: number; model?: string; tokensIn?: number; tokensOut?: number; error?: string }[];
  timings: Record<string, number>;
  versions: typeof VERSIONS;
  analysisComplete: boolean;
  verificationRan: boolean;
  recoveryRan: boolean;
  degradedReason?: string;
  gateRejections: { reason: string; count: number }[];
  masked: number;
}

export interface Analysis {
  messages: Message[];
  requirements: Requirement[];
  decisions: DecisionView[];
  readiness: Readiness;
  questions: Question[];
  gaps: GapCard[];
  /** client updates detected across messages (Reply Loop 2.0); empty for a single message */
  updates: UpdateProposal[];
  projectType: string | null;
  business: string | null;
  /** the language the client writes in (detected from the messages) */
  language?: ClientLang;
  meta: AnalysisMeta;
}
