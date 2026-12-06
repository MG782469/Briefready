import { z } from "zod";

/** Versions recorded on every review (plan 10.3: schema versioning). */
export const VERSIONS = {
  schema: "website-1.0",
  prompt: "extract-v2",
  gate: "gate-2.0-r2",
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
  verified?: boolean;
  conflicted?: boolean;
  active: boolean;
  revision: number;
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
  projectType: string | null;
  business: string | null;
  meta: AnalysisMeta;
}
