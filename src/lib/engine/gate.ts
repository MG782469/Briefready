/**
 * Evidence Gate 2.0, deterministic layers V1-V8 (+ V7 conflicts across records).
 * The LLM proposes; this code decides what may be called Confirmed. V9 (semantic
 * verification) runs later in the pipeline as the last provider call.
 */
import { EXAMPLE, INSTRUCTION, MODALITY, NEGATION, PAST, VAGUE, type VagueCategory, has, matches } from "./lexicon";
import { datesIn, numbersIn, rangesIn, sameNumber, valueToNumber } from "./normalize";
import { ALLOWED_KEYS, DECISION_BY_KEY, META_KEYS, decisionOf } from "./schema";
import { englishPageName, pageNamedIn } from "./rules";
import { clauses, neighbourhood, locateExact, sentences } from "./text";
import { CandidateSchema, type Candidate, type Check, type Message, type Modality, type Requirement, type Span } from "./types";

export interface GateResult {
  accepted: Requirement[];
  rejected: { reason: string; candidate: unknown }[];
}

const DECISION_VAGUE: Record<string, VagueCategory> = {
  deadline: "time",
  "design.style": "quality",
  "pages.list": "size",
  "pages.count": "size",
  features: "size",
  budget: "budget",
};

let counter = 0;
export function resetIds() {
  counter = 0;
}
const nextId = () => `r${++counter}`;

/** Text of the message that the model saw (masked), so offsets map 1:1 to the original. */
export type SeenText = Record<string, string>;

/**
 * "full" = Gate 2.0 (V1-V8 + fast paths). "receipt" = the v1 Gate used only for the ablation
 * study (plan 14.3, system B): schema, exact span and entity binding; the model's own
 * polarity / modality / context labels are trusted and nothing is sent to verification.
 */
export type GateLevel = "full" | "receipt";

export function gateAll(raw: unknown[], msgs: Message[], seen: SeenText, source: "ai" | "rules", level: GateLevel = "full"): GateResult {
  const accepted: Requirement[] = [];
  const rejected: GateResult["rejected"] = [];
  for (const c of raw) {
    const r = gateOne(c, msgs, seen, source, level);
    if ("rejectReason" in r) rejected.push({ reason: r.rejectReason, candidate: c });
    else accepted.push(r);
  }
  return { accepted: dedupe(accepted), rejected };
}

export function gateOne(raw: unknown, msgs: Message[], seen: SeenText, source: "ai" | "rules", level: GateLevel = "full"): Requirement | { rejectReason: string } {
  // V1 schema
  const parsed = CandidateSchema.safeParse(raw);
  if (!parsed.success) return { rejectReason: "V1 schema invalid" };
  const c: Candidate = parsed.data;
  if (!ALLOWED_KEYS.has(c.decisionKey)) return { rejectReason: `V1 unknown decision '${c.decisionKey}'` };

  const checks: Check[] = [{ name: "V1 Schema", result: "pass", detail: "Candidate matches the requirement schema." }];
  const remapped = moduleExclusion(c);
  if (remapped) checks.push({ name: "V1 Schema", result: "pass", detail: remapped });
  if (c.decisionKey === "pages.list" && c.value) {
    const en = englishPageName(c.value);
    if (en) {
      checks.push({ name: "V1 Schema", result: "pass", detail: `"${c.value}" is the client's name for the ${en} page; the brief uses the English name and the quote stays as written.` });
      c.value = en;
    }
  }

  // V2 exact span
  const spans: Span[] = [];
  for (const e of c.evidence) {
    const candidates = msgs.filter((m) => m.id === e.messageId);
    const pool = candidates.length ? candidates : msgs;
    let found: Span | null = null;
    for (const m of pool) {
      found = locateExact(e.quote, m, seen[m.id]);
      if (found) break;
    }
    if (!found) return { rejectReason: "V2 quote not found in client text" };
    spans.push(found);
  }
  const miscount = countMisread(c, spans[0], msgs);
  if (miscount) return { rejectReason: miscount };
  checks.push({
    name: "V2 Exact span",
    result: "pass",
    detail: spans.map((s) => `${s.messageId}[${s.start}-${s.end}] found verbatim`).join("; "),
  });

  const r: Requirement = {
    id: nextId(),
    decisionKey: c.decisionKey,
    subject: c.subject ?? "",
    value: c.value,
    unit: c.unit,
    owner: c.owner,
    modality: c.modality,
    polarity: c.polarity,
    context: c.context,
    status: "confirmed",
    evidence: spans,
    checks,
    provenance: "client",
    source,
    needsVerify: true,
    active: true,
    revision: 1,
  };
  const msg = msgs.find((m) => m.id === spans[0].messageId)!;
  const text = msg.originalText;
  const s0 = spans[0];
  const nb = neighbourhood(text, s0.start, s0.end);

  bindEntities(r, s0, text);
  if (level === "receipt") {
    r.needsVerify = false;
    if (r.context === "past" || r.context === "example") downgrade(r, r.context === "past" ? "past_context" : "example");
    return r;
  }
  applyPolarity(r, text, s0);
  applyModality(r, text, s0);
  applyContext(r, nb.sentence.text);
  applyInstruction(r, text, s0);
  applyAdvance(r, nb.sentence.text);
  applyVagueness(r);
  applyFastPath(r, text, nb);

  if (r.status === "confirmed" && !r.fastPath) r.needsVerify = true;
  if (r.fastPath) r.needsVerify = false;
  if ((META_KEYS as readonly string[]).includes(r.decisionKey)) r.needsVerify = false; // context only, never scored
  return r;
}

// V3 a count read as something else ---------------------------------------------
const COUNT_UNIT = /^\s*(?:pages?|products?|items?|sections?|screens?|rounds?|revisions?|languages?|photos?|images?|पेज|पन्ने)(?![\p{L}\p{M}])/iu;
const NUMBER_WORD = /^about\s*(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)(?![a-z])/i;
/**
 * "Need about 6-7 pages": "6-7" counts pages, so it is not a date, and "about" means roughly, so it is not the
 * About page. Found by the blind test on real client messages. Returns the rejection reason, or null.
 */
function countMisread(c: Candidate, s: Span, msgs: Message[]): string | null {
  const text = msgs.find((m) => m.id === s.messageId)?.originalText ?? "";
  if (c.decisionKey === "deadline" && /\d\s*$/.test(s.text) && COUNT_UNIT.test(text.slice(s.end))) return "V3 the number counts pages or items, not a date";
  if (c.decisionKey === "deadline" && /^\W*\d+(?:\s*[-–]\s*\d+)?\s*(?:pages?|products?|items?|sections?)\W*$/i.test(s.text)) return "V3 the number counts pages or items, not a date";
  // the date the candidate names sits right before a count unit inside a longer quote ("Need about 6-7 pages")
  // only an all-number "date" ("6-7") can be a count; "10 January." before "Pages: …" is a real date
  const at = c.decisionKey === "deadline" && c.value && /^[\d\s/.–-]+$/.test(c.value) && /\d/.test(c.value) ? s.text.indexOf(c.value) : -1;
  if (at >= 0 && COUNT_UNIT.test(text.slice(s.start + at + c.value!.length))) return "V3 the number counts pages or items, not a date";
  if (c.decisionKey === "pages.list" && /^about/i.test(c.value ?? "") && !/about\s+(?:us|me|page)/i.test(s.text)) {
    // every "about" in the quote (or the quoted word itself) is "about <number>": it means roughly
    const abouts = [...s.text.matchAll(/(?<![a-z])about(?![a-z])/gi)].map((m) => s.start + (m.index ?? 0));
    if (abouts.length && abouts.every((i) => NUMBER_WORD.test(text.slice(i)))) return "V3 'about' before a number means roughly, not the About page";
  }
  return null;
}

function downgrade(r: Requirement, reason: Requirement["reason"]) {
  if (r.status === "confirmed") r.status = "unclear";
  if (!r.reason || r.reason === "needs_check") r.reason = reason;
}

// V3 entity binding --------------------------------------------------------------
const PURE_NUMBER = /^\W*(?:₹|rs\.?\s*)?\d[\d,.]*\s*(?:k|thousand|hazaar|hazar|lakhs?|lac|crore|cr)?\s*(?:products?|items?|pages?|rounds?|revisions?|months?|languages?)?\W*$/i;
const COUNT_RANGE = /(\d+)\s*(?:-|–|to|or|ya|se)\s*(\d+)(?=\s*(?:pages?|पेज|पन्ने)(?![\p{L}\p{M}]))/giu;
function bindEntities(r: Requirement, span: Span, text = span.text) {
  const key = r.decisionKey;
  // free text that happens to contain a digit ("11th 12th maths coaching") is not an amount
  const numeric = key === "budget" || key === "pages.count" || (r.value !== null && key !== "deadline" && PURE_NUMBER.test(r.value));
  if (key === "deadline" && r.value && /\d/.test(r.value)) {
    const vd = datesIn(r.value);
    const sd = datesIn(span.text);
    const ok = vd.length > 0 && sd.some((d) => d.day === vd[0].day && d.month === vd[0].month);
    if (!ok) {
      r.checks.push({ name: "V3 Entity binding", result: "fail", detail: `Date "${r.value}" not found in the quoted span; value removed.` });
      r.value = null;
      downgrade(r, "needs_check");
      return;
    }
    if (vd[0].year && !sd.some((d) => d.year === vd[0].year)) {
      r.value = r.value.replace(String(vd[0].year), "").trim();
      r.checks.push({ name: "V3 Entity binding", result: "pass", detail: "Year was not stated by the client, so it was removed (stays unknown)." });
      return;
    }
    r.checks.push({ name: "V3 Entity binding", result: "pass", detail: `Date "${r.value}" bound to the span.` });
    return;
  }
  if (!numeric || r.value === null) {
    r.checks.push({ name: "V3 Entity binding", result: "pass", detail: "No number, date or amount to bind." });
    return;
  }
  const v = valueToNumber(r.value);
  const inSpan = numbersIn(span.text);
  if (v === null) {
    if (key === "budget" || key === "pages.count") {
      // a non-numeric budget ("thoda kam") is a vague mention, not a bound amount
      r.checks.push({ name: "V3 Entity binding", result: "pass", detail: "Value is not a number; treated as a description." });
    }
    return;
  }
  // a budget stated as a range ("8-10k") binds as the whole range, never as one end of it
  if (key === "budget") {
    const ranges = rangesIn(span.text);
    const vr = rangesIn(r.value)[0];
    const rg = ranges.find((g) => (vr && sameNumber(vr.lo, g.lo) && sameNumber(vr.hi, g.hi)) || sameNumber(g.lo, v) || sameNumber(g.hi, v) || sameNumber(g.lo / g.mult, v));
    if (rg) {
      r.value = `${rg.lo}-${rg.hi}`;
      r.unit = rg.currency ? "INR" : null;
      r.checks.push({ name: "V3 Entity binding", result: "pass", detail: `Range "${rg.raw}" bound as ${rg.lo}–${rg.hi}; neither end is used alone.` });
      return;
    }
  }
  // "about 6-7 pages": one end of a range is not the page count
  if (key === "pages.count") {
    const full = text !== span.text;
    const lo = full ? span.start : 0;
    const hi = full ? span.end : span.text.length;
    const rg = [...text.matchAll(COUNT_RANGE)].find((m) => {
      const a = m.index ?? 0;
      return a < hi && a + m[0].length > lo && (sameNumber(Number(m[1]), v) || sameNumber(Number(m[2]), v));
    });
    if (rg) {
      r.value = `${rg[1]}-${rg[2]}`;
      r.vagueTerm = rg[0];
      downgrade(r, "vague_size");
      r.needsVerify = false;
      r.checks.push({ name: "V3 Entity binding", result: "fail", detail: `"${rg[0]}" is a range, so the exact page count is still open.` });
      return;
    }
  }
  const hit = inSpan.find((n) => sameNumber(n.value, v));
  if (!hit) {
    r.checks.push({ name: "V3 Entity binding", result: "fail", detail: `Value ${r.value} does not match any number in the quote; value removed.` });
    r.value = null;
    downgrade(r, "needs_check");
    return;
  }
  r.value = String(hit.value);
  if (r.unit && /inr|rs|₹|rupee/i.test(r.unit) && !hit.currency && !/₹|rs\.?|inr|rupee/i.test(span.text)) {
    r.checks.push({ name: "V3 Entity binding", result: "pass", detail: `Amount ${hit.value} bound; currency not stated by the client, so it stays unknown.` });
    r.unit = null;
    return;
  }
  if (key === "budget" && !hit.currency) r.unit = null;
  if (key === "budget" && hit.currency) r.unit = "INR";
  r.checks.push({ name: "V3 Entity binding", result: "pass", detail: `Value ${hit.value} matches "${hit.raw}" in the quote.` });
}

// V4 polarity ------------------------------------------------------------------
function anchorIn(r: Requirement, span: Span): { start: number; end: number } {
  const hay = span.text.toLowerCase();
  for (const probe of [r.value, r.subject]) {
    if (!probe) continue;
    const p = probe.toLowerCase().trim();
    if (p.length < 2) continue;
    const i = hay.indexOf(p);
    if (i >= 0) return { start: span.start + i, end: span.start + i + p.length };
    // single significant word of the probe
    for (const word of p.split(/\s+/).filter((x) => x.length > 3)) {
      const j = hay.indexOf(word);
      if (j >= 0) return { start: span.start + j, end: span.start + j + word.length };
    }
  }
  return { start: span.start, end: span.end };
}

export function negationNear(text: string, start: number, end: number): string | null {
  const cl = clauses(text).filter((c) => c.end > start && c.start < end);
  const lo = cl.length ? Math.min(...cl.map((c) => c.start)) : start;
  const hi = cl.length ? Math.max(...cl.map((c) => c.end)) : end;
  for (const m of matches(NEGATION, text.slice(lo, hi))) {
    const at = lo + m.index;
    if (/^no$/i.test(m.text) && /^no\s*\.|^no\s+(problem|issue|worries|tension)/i.test(text.slice(at))) continue;
    if (at >= start - 40 && at <= end + 30) return m.text;
  }
  return null;
}

/** A budget, a deadline or the business itself cannot be "out of scope": a negation there means "not settled". */
const NOT_EXCLUDABLE = new Set(["budget", "deadline", "business", "goal", "project.type", "audience"]);

function applyPolarity(r: Requirement, text: string, span: Span) {
  const a = anchorIn(r, span);
  const neg = negationNear(text, a.start, a.end);
  if (NOT_EXCLUDABLE.has(r.decisionKey) && (neg || r.polarity === "exclude")) {
    if (!neg) r.labelDoubt = true; // only the extractor's label says "excluded"
    r.polarity = "include";
    r.fastPath = undefined;
    r.needsVerify = false;
    downgrade(r, r.decisionKey === "deadline" ? "vague_time" : r.decisionKey === "budget" ? "vague_budget" : "needs_check");
    // "zyada mahine mat khinchna" is a vague timeline worth quoting back; "budget abhi fix nahi kiya" is simply no budget
    if (r.decisionKey === "deadline") r.vagueTerm = r.vagueTerm ?? span.text;
    r.checks.push({ name: "V4 Polarity", result: "fail", detail: `${r.decisionKey === "deadline" ? "A deadline" : r.decisionKey === "budget" ? "A budget" : "This"} cannot be excluded${neg ? `; "${neg}" here means it is not settled yet` : ""}, so it stays open.` });
    return;
  }
  if (r.polarity === "include" && neg) {
    r.polarity = "exclude";
    r.checks.push({ name: "V4 Polarity", result: "uncertain", detail: `Negation "${neg}" near the quote: flipped to an EXCLUSION; must pass semantic verification.` });
    r.fastPath = undefined;
    r.needsVerify = true;
    r.forceVerify = true;
  } else if (r.polarity === "exclude" && !neg) {
    r.checks.push({ name: "V4 Polarity", result: "uncertain", detail: "Marked as an exclusion but no negation cue was found; must pass semantic verification." });
    r.forceVerify = true;
    // a single answer ("dark theme") the extractor calls excluded is often one it thinks a later message replaced
    if (DECISION_BY_KEY[decisionOf(r.decisionKey)]?.valueType !== "set" || r.decisionKey === "pages.count") r.labelDoubt = true;
  } else {
    r.checks.push({ name: "V4 Polarity", result: "pass", detail: neg ? `Exclusion supported by "${neg}".` : "No negation near the quote." });
  }
}

// V5 modality (records it; never changes support) --------------------------------
export function lexModality(text: string, start: number): { modality: Modality | null; cue: string | null } {
  const sentence = neighbourhood(text, start, start + 1).sentence;
  const cls = clauses(text).filter((c) => c.start >= sentence.start && c.end <= sentence.end);
  const idx = cls.findIndex((c) => c.start <= start && start < c.end);
  const scopes = idx >= 0 ? [cls[idx]] : [sentence];
  // "If budget allows, add a blog": a leading condition in the same sentence applies
  const prev = idx > 0 ? cls[idx - 1] : undefined;
  if (prev && /^(if|agar|only if|in case|depending)/i.test(prev.text)) scopes.push(prev);
  for (const sc of scopes) {
    for (const k of ["conditional", "optional", "preferred"] as const) {
      const m = matches(MODALITY[k], sc.text)[0];
      if (m) return { modality: k, cue: m.text };
    }
  }
  const sent = sentence.text;
  const req = matches(MODALITY.required, sent)[0];
  return req ? { modality: "required", cue: req.text } : { modality: null, cue: null };
}

function applyModality(r: Requirement, text: string, span: Span) {
  const a = anchorIn(r, span);
  const { modality, cue } = lexModality(text, a.start);
  // "logo cousin bana raha hai shayad": who provides it is a fact, and a "maybe" fact is not settled
  if (r.decisionKey.endsWith(".owner") && (modality === "optional" || modality === "conditional" || r.modality === "optional" || r.modality === "conditional")) {
    r.fastPath = undefined;
    r.needsVerify = false;
    downgrade(r, "needs_check");
    r.checks.push({ name: "V5 Modality", result: "fail", detail: `Ownership stated with "${cue ?? r.modality}": who provides it is not settled yet.` });
    return;
  }
  const before = r.modality;
  if (modality && modality !== "required") r.modality = modality;
  else if (modality === "required" && (r.modality === "unknown" || r.modality === "required")) r.modality = "required";
  r.checks.push({
    name: "V5 Modality",
    result: "pass",
    detail: cue ? `Cue "${cue}" → ${r.modality}${before !== r.modality ? ` (extractor said ${before})` : ""}.` : `No modality cue; kept "${r.modality}".`,
  });
}

// V6 context -----------------------------------------------------------------------
function applyContext(r: Requirement, sentence: string) {
  const past = matches(PAST, sentence)[0];
  const ex = matches(EXAMPLE, sentence)[0];
  if (past) {
    r.context = "past";
    r.active = true;
    downgrade(r, "past_context");
    r.reason = "past_context";
    r.checks.push({ name: "V6 Context", result: "fail", detail: `Past-context cue "${past.text}": this is about an earlier project, not this one.` });
    return;
  }
  if (r.context === "past") {
    // The text has no past cue, so the extractor's claim is not trusted (it often calls a value
    // "past" when a later reply changes it). Treat it as current: V7 can then flag a changed value as a
    // conflict, and V9 must still verify it.
    r.context = "current";
    r.fastPath = undefined;
    r.forceVerify = true;
    r.checks.push({ name: "V6 Context", result: "uncertain", detail: "Extractor said past context, but the text has no past cue: treated as current and sent to verification." });
    return;
  }
  if (ex || r.context === "example") {
    r.context = "example";
    downgrade(r, "example");
    r.checks.push({ name: "V6 Context", result: "uncertain", detail: `Example cue${ex ? ` "${ex.text}"` : ""}: an example is not a requirement until confirmed.` });
    return;
  }
  r.context = "current";
  r.checks.push({ name: "V6 Context", result: "pass", detail: "About the current project." });
}

// V1 key normalisation: excluding a whole capability ---------------------------------
const MODULE_OF: Record<string, { cap: RegExp; to: { key: string; value: string } }> = {
  ordering: { cap: /order|store|shop|e-?commerce|cart|sell/i, to: { key: "transactions", value: "ordering" } },
  payment: { cap: /pay|gateway|checkout/i, to: { key: "transactions", value: "payment" } },
  booking: { cap: /book|reserv|appointment/i, to: { key: "transactions", value: "booking" } },
  blog: { cap: /blog/i, to: { key: "features", value: "blog" } },
  multilingual: { cap: /language|bhasha|hindi|english|marathi|tamil/i, to: { key: "languages", value: "multilingual" } },
};
/** Words that are about the sub-decision itself; if present, the exclusion stays where it is ("no online refunds"). */
const SUB_CUE: Record<string, RegExp> = {
  "ordering.catalogue": /catalog|products?|items?/i,
  "ordering.delivery": /deliver|pick-?up|shipping/i,
  "ordering.notifications": /notif|alert|sms|whatsapp|e-?mail/i,
  "ordering.invoices": /invoice|gst|bill/i,
  "payment.provider": /razorpay|stripe|phonepe|paytm|paypal|account|\bupi\b/i,
  "payment.refunds": /refund/i,
  "booking.calendar": /calendar|schedule|google/i,
  "booking.cancellation": /cancel|reschedul/i,
  "booking.reminders": /remind/i,
  "booking.resources": /staff|room|trainer|doctor|therapist/i,
  "blog.writer": /writ|likh|author/i,
  "blog.frequency": /week|month|daily|frequen|often/i,
  "blog.categories": /categor|topic/i,
  "blog.cms_training": /train|cms|sikha/i,
  "multilingual.translator": /translat|anuvad/i,
  "multilingual.switcher": /switch|toggle|button/i,
};

/**
 * "No blog needed" proposed as blog.writer = excluded, or "payment gateway mat rakhna" as
 * payment.provider = excluded, really excludes the whole capability. Re-key it, so coverage closes
 * the module instead of opening its sub-decisions. Returns a check detail when it re-keys.
 */
function moduleExclusion(c: Candidate): string | null {
  const comp = pageComponent(c) ?? enquiryNotOrder(c);
  if (comp) return comp;
  const mod = c.decisionKey.split(".")[0];
  const m = MODULE_OF[mod];
  if (!m || c.polarity !== "exclude" || !c.decisionKey.includes(".")) return null;
  const q = c.evidence.map((e) => e.quote).join(" ");
  if (!m.cap.test(q) || SUB_CUE[c.decisionKey]?.test(q)) return null;
  const from = c.decisionKey;
  c.decisionKey = m.to.key;
  c.value = m.to.value;
  return `Excluding "${q}" removes the whole capability, so ${from} was re-keyed to ${m.to.key} = ${m.to.value}.`;
}

/** A part of a page, not a page: "a pricing table", "a contact form", "a gallery slider". */
const COMPONENT = "tables?|sections?|blocks?|forms?|buttons?|bars?|widgets?|sliders?|banners?|boxes|box|cards?|carousels?|calculators?";
/** "WhatsApp pe enquiry form" is a contact feature, not part of online ordering. */
export function enquiryNotOrder(c: Candidate): string | null {
  if (!/^(ordering|booking|payment)\./.test(c.decisionKey)) return null;
  const q = c.evidence.map((e) => e.quote).join(" ");
  if (!/(?<![\p{L}])(enquir\w*|inquir\w*|contact|query|queries|sawal|call back|callback)(?![\p{L}])/iu.test(q)) return null;
  if (/(?<![\p{L}])(order\w*|buy|khareed\w*|cart|checkout|book\w*|appointment|pay\w*|delivery)(?![\p{L}])/iu.test(q)) return null;
  const from = c.decisionKey;
  c.decisionKey = "features";
  c.value = /form/i.test(q) ? "enquiry form" : "enquiry";
  return `"${q}" is about enquiries, not ${from.split(".")[0]}, so ${from} was re-keyed to features = ${c.value}.`;
}

export function pageComponent(c: Candidate): string | null {
  if (c.decisionKey !== "pages.list" || !c.value) return null;
  // the value may be "Pricing" (component word only in the quote) or already "pricing table"
  const v = c.value
    .trim()
    .replace(/\s+pages?$/i, "")
    .replace(new RegExp(`\\s+(?:${COMPONENT})$`, "iu"), "");
  if (!v) return null;
  const q = c.evidence.map((e) => e.quote).join(" ");
  const esc = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?<![\\p{L}])${esc}\\s+(${COMPONENT})(?![\\p{L}])`, "iu").exec(q);
  if (!m || /(?<![\p{L}])pages?(?![\p{L}])/iu.test(q)) return null;
  c.decisionKey = "features";
  c.value = m[0];
  return `"${m[0]}" is part of a page (a ${m[1]}), not a page of its own, so pages.list was re-keyed to features = ${c.value}.`;
}

// V6c a payment to the freelancer is not a website feature ---------------------------
const ADVANCE = /(?<![\p{L}])(?:advance|token amount|booking amount|for (?:your|the) (?:fee|fees|work)|aapki fees|pay you)(?![\p{L}])/iu;
function applyAdvance(r: Requirement, sentence: string) {
  const payKey = r.decisionKey.startsWith("payment.") || (r.decisionKey === "transactions" && r.value === "payment");
  if (!payKey || !ADVANCE.test(sentence)) return;
  r.fastPath = undefined;
  r.needsVerify = false;
  downgrade(r, "needs_check");
  r.checks.push({ name: "V6 Context", result: "fail", detail: `"${ADVANCE.exec(sentence)![0]}": this is how the client pays you, not a payment feature on the website.` });
}

// V6b instructions inside the client text (prompt injection) --------------------------
/** Regions of text addressed to an AI: a bracketed note containing a cue, else the cue's sentence. */
export function instructionRegions(text: string): { start: number; end: number; cue: string }[] {
  const out: { start: number; end: number; cue: string }[] = [];
  for (const m of matches(INSTRUCTION, text)) {
    const open = Math.max(text.lastIndexOf("[", m.index), text.lastIndexOf("<", m.index), text.lastIndexOf("(", m.index));
    const closeCh = open >= 0 ? { "[": "]", "<": ">", "(": ")" }[text[open] as "[" | "<" | "("] : "";
    const close = open >= 0 ? text.indexOf(closeCh, m.index) : -1;
    const between = open >= 0 ? text.slice(open, m.index) : "";
    if (open >= 0 && close > m.index && !/[\])>]/.test(between.slice(1))) out.push({ start: open, end: close + 1, cue: m.text });
    else {
      const s = neighbourhood(text, m.index, m.index + m.text.length).sentence;
      out.push({ start: s.start, end: s.end, cue: m.text });
    }
  }
  return out;
}

function applyInstruction(r: Requirement, text: string, span: Span) {
  const hit = instructionRegions(text).find((g) => span.start < g.end && g.start < span.end);
  if (!hit) {
    r.checks.push({ name: "V6 Instructions", result: "pass", detail: "No instruction-like text around the quote." });
    return;
  }
  r.fastPath = undefined;
  r.needsVerify = false;
  downgrade(r, "needs_check");
  r.checks.push({ name: "V6 Instructions", result: "fail", detail: `The quote sits inside text addressed to an AI ("${hit.cue}"), so it is not treated as the client's requirement.` });
}

// V8 vagueness ------------------------------------------------------------------
const ASKS_BACK = /(?<![\p{L}])(?:let me know|tell me|lmk|you tell|suggest|how much|how long|batao|bata do|bataiye|bataye|kitna|kitne din|kab tak)(?![\p{L}])|बताइए|बताओ|बता दो|कितना|कितने दिन|कब तक|\?/iu;
function applyVagueness(r: Requirement) {
  // "let me know timeline", "kitna kharcha aayega?": the client asks the freelancer, so there is no answer yet
  if ((r.decisionKey === "deadline" || r.decisionKey === "budget") && ASKS_BACK.test(r.evidence[0].text) && (r.decisionKey === "deadline" ? !datesIn(r.evidence[0].text).length : !numbersIn(r.evidence[0].text).length)) {
    r.vagueTerm = r.evidence[0].text;
    if (r.status === "confirmed") r.status = "unclear";
    r.reason = r.decisionKey === "deadline" ? "vague_time" : "vague_budget";
    r.needsVerify = false;
    r.checks.push({ name: "V8 Vagueness", result: "fail", detail: `The client asks about this ("${r.evidence[0].text}"); it is not an answer yet.` });
    return;
  }
  // "maybe 12-15k": a budget the client hedges is not settled (a budget cannot be optional)
  if (r.decisionKey === "budget" && (r.modality === "optional" || r.modality === "conditional")) {
    r.vagueTerm = r.evidence[0].text;
    if (r.status === "confirmed") r.status = "unclear";
    r.reason = "vague_budget";
    r.needsVerify = false;
    r.checks.push({ name: "V8 Vagueness", result: "fail", detail: `The client hedges the budget ("${r.evidence[0].text}"), so it is not settled yet.` });
    return;
  }
  const cat = DECISION_VAGUE[r.decisionKey];
  if (!cat) {
    r.checks.push({ name: "V8 Vagueness", result: "pass", detail: "No vagueness lexicon for this decision." });
    return;
  }
  const probes = [r.value ?? ""];
  if (r.evidence[0].text.split(/\s+/).length <= 6) probes.push(r.evidence[0].text);
  // a "simple" or "basic" look is as open as a "modern" one
  const lexicons = r.decisionKey === "design.style" ? [VAGUE.quality.re, VAGUE.size.re] : [VAGUE[cat].re];
  for (const p of probes) {
    const m = lexicons.map((re) => matches(re, p)[0]).find(Boolean);
    if (m) {
      r.vagueTerm = m.text;
      if (r.status === "confirmed") r.status = "unclear";
      r.reason = `vague_${cat}` as Requirement["reason"];
      r.needsVerify = false;
      r.checks.push({ name: "V8 Vagueness", result: "fail", detail: `"${m.text}" is ${cat}-vague for ${DECISION_BY_KEY[decisionOf(r.decisionKey)]?.label ?? r.decisionKey}.` });
      return;
    }
  }
  if (r.decisionKey === "design.style" && /jaisa|jaisi|like|similar|style of|ki tarah/i.test(r.evidence[0].text)) {
    r.vagueTerm = r.value ?? undefined;
    if (r.status === "confirmed") r.status = "unclear";
    r.reason = "vague_quality";
    r.checks.push({ name: "V8 Vagueness", result: "fail", detail: "A reference (\"like X\") is current, but what to copy from it is open." });
    return;
  }
  r.checks.push({ name: "V8 Vagueness", result: "pass", detail: "No vague term for this decision." });
}

// Fast paths (deterministic, tested patterns skip V9) ------------------------------
function applyFastPath(r: Requirement, text: string, nb: ReturnType<typeof neighbourhood>) {
  if (r.status !== "confirmed" || r.forceVerify) return;
  if (r.polarity !== "include" || r.context !== "current") return;
  const around = [nb.prev?.text, nb.sentence.text, nb.next?.text].filter(Boolean).join(" ");
  const clean = !has(NEGATION, around) && !has(PAST, around) && !has(EXAMPLE, around);
  if (!clean) return;
  if (r.decisionKey === "pages.count" && r.value && /^\d+$/.test(r.value)) {
    r.fastPath = "page-count";
  } else if (r.decisionKey === "pages.list" && r.modality === "required" && r.value && pageNamedIn(nb.sentence.text, r.value)) {
    r.fastPath = "named-page-list";
  } else if (
    r.decisionKey === "deadline" &&
    r.value &&
    datesIn(r.value).some((d) => d.day && d.month) &&
    !has(MODALITY.preferred, nb.sentence.text) &&
    !has(MODALITY.optional, nb.sentence.text) &&
    /(live|launch|ready|deliver|done|complete|finish|need|chahiye|tak|by|before|तक|पहले|लाइव|तैयार|चाहिए|पर्यंत|आधी|हवी|हवे|पाहिजे|க்குள்|முன்|வேண்டும்|தயார்|லைவ்)/iu.test(nb.sentence.text)
  ) {
    r.fastPath = "explicit-date";
    if (r.modality === "unknown") r.modality = "required";
  }
  if (r.fastPath) r.checks.push({ name: "Fast path", result: "pass", detail: `Tested pattern "${r.fastPath}" with no negation, past or example cue nearby; semantic verification skipped.` });
}

// Dedupe identical records (same decision, value, polarity) -----------------------
export function normValue(v: string | null): string {
  if (v === null) return "";
  const n = valueToNumber(v);
  if (n !== null && /\d/.test(v)) return String(n);
  return v.toLowerCase().replace(/\bpages?\b/g, "").replace(/\s+/g, " ").trim();
}

export function dedupe(reqs: Requirement[]): Requirement[] {
  const out: Requirement[] = [];
  for (const r of reqs) {
    const twin = out.find(
      (o) => o.decisionKey === r.decisionKey && normValue(o.value) === normValue(r.value) && o.polarity === r.polarity && o.context === r.context && o.status === r.status,
    );
    if (twin) {
      for (const s of r.evidence) if (!twin.evidence.some((e) => e.start === s.start && e.messageId === s.messageId)) twin.evidence.push(s);
      continue;
    }
    out.push(r);
  }
  return out;
}

// V7 conflicts (typed by value) ---------------------------------------------------
const unconditional = (r: Requirement) => r.modality === "required" || r.modality === "unknown";

/**
 * How the client's own words read at a span, whatever the extractor said: null when the sentence is about
 * a past project, gives an example, or states a condition or an option; otherwise asked for or excluded.
 */
export function plainReading(text: string, span: Span): "include" | "exclude" | null {
  const s = sentences(text).find((x) => x.start <= span.start && span.start < x.end);
  const sentence = s ? s.text : text.slice(span.start, span.end);
  if (matches(PAST, sentence).length || matches(EXAMPLE, sentence).length) return null;
  const { modality } = lexModality(text, span.start);
  if (modality === "conditional" || modality === "optional") return null;
  return negationNear(text, span.start, span.end) ? "exclude" : "include";
}

export function resolveConflicts(reqs: Requirement[], msgs?: Message[]) {
  const live = reqs.filter((r) => r.active && r.context === "current" && r.provenance === "client" && r.status === "confirmed");
  if (msgs) laterAnswers(reqs, msgs, live);
  const byKey = new Map<string, Requirement[]>();
  for (const r of live) byKey.set(r.decisionKey, [...(byKey.get(r.decisionKey) ?? []), r]);
  for (const [key, list] of byKey) {
    const def = DECISION_BY_KEY[decisionOf(key)];
    const setLike = def?.valueType === "set" && key !== "pages.count";
    if (setLike) {
      const members = new Map<string, Requirement[]>();
      for (const r of list) members.set(normValue(r.value), [...(members.get(normValue(r.value)) ?? []), r]);
      for (const group of members.values()) {
        const inc = group.filter((g) => g.polarity === "include" && unconditional(g));
        const exc = group.filter((g) => g.polarity === "exclude" && unconditional(g));
        if (inc.length && exc.length) for (const g of [...inc, ...exc]) markConflict(g, "The client both asked for and excluded this.");
      }
    } else {
      const firm = list.filter((g) => unconditional(g) && g.value !== null && g.polarity === "include");
      const values = new Set(firm.map((g) => normValue(g.value)));
      if (values.size > 1) for (const g of firm) markConflict(g, `Different values for the same decision: ${[...values].join(" vs ")}.`);
    }
  }
  if (msgs) laterDrops(reqs, msgs);
}

/**
 * "Table booking bhi ho jaye toh badhiya", then "table booking rehne do abhi": a later message that drops an item in
 * the client's own words (a negation in the text, whatever the extractor or verifier said) means the earlier ask is
 * no longer settled, even if it was only a preference. Both become a conflict, so the freelancer sees the change.
 * This only ever takes a Confirmed away. Found by the blind test on real client messages.
 */
function laterDrops(reqs: Requirement[], msgs: Message[]) {
  const at = (r: Requirement) => msgs.findIndex((m) => m.id === r.evidence[0]?.messageId);
  const setLike = (k: string) => DECISION_BY_KEY[decisionOf(k)]?.valueType === "set" && k !== "pages.count";
  for (const d of reqs) {
    if (!d.active || d.provenance !== "client" || d.context !== "current" || d.status !== "confirmed" || d.polarity !== "include" || d.conflicted || !setLike(d.decisionKey)) continue;
    const drops = reqs.filter((c) => {
      if (c === d || !c.active || c.provenance !== "client" || c.conflicted || c.decisionKey !== d.decisionKey || c.polarity !== "exclude") return false;
      if (at(c) <= at(d) || normValue(c.value) !== normValue(d.value)) return false;
      const m = msgs[at(c)];
      return !!m && plainReading(m.originalText, c.evidence[0]) === "exclude";
    });
    if (!drops.length) continue;
    for (const g of [d, ...drops]) markConflict(g, `The client dropped this in a later message (${drops[0].evidence[0].messageId}).`);
  }
}

/**
 * Reply Loop 2.0: the extractor sometimes settles a change by itself. It leaves the earlier answer out, or calls
 * it "excluded" with no negation in the text, so the later answer would be Confirmed without the freelancer
 * ever seeing that the client changed it. Code reads that earlier quote as the client wrote it: if it is a plain
 * answer and a later message holds a confirmed, different one, both become a conflict. The ledger then proposes
 * the update when the client used a change cue, and asks the client otherwise.
 */
function laterAnswers(reqs: Requirement[], msgs: Message[], live: Requirement[]) {
  const at = (r: Requirement) => msgs.findIndex((m) => m.id === r.evidence[0]?.messageId);
  for (const d of reqs) {
    if (!d.labelDoubt || !d.active || d.provenance !== "client" || d.conflicted || !unconditional(d)) continue;
    const m = msgs[at(d)];
    const reading = m ? plainReading(m.originalText, d.evidence[0]) : null;
    if (!reading) continue;
    const setLike = DECISION_BY_KEY[decisionOf(d.decisionKey)]?.valueType === "set" && d.decisionKey !== "pages.count";
    const later = live.filter(
      (c) =>
        c !== d &&
        c.decisionKey === d.decisionKey &&
        at(c) > at(d) &&
        unconditional(c) &&
        (setLike
          ? normValue(c.value) === normValue(d.value) && c.polarity !== reading
          : reading === "include" && c.polarity === "include" && c.value !== null && d.value !== null && normValue(c.value) !== normValue(d.value)),
    );
    if (!later.length) continue;
    // the extractor may give one statement twice ("online payments" and "payment" from "drop the online payments"):
    // an overlapping twin in the same message is the same answer, so it joins the same update
    if (setLike)
      for (const c of [...later]) {
        const e = c.evidence[0];
        for (const t of live) {
          const te = t.evidence[0];
          if (later.includes(t) || t === d || t.decisionKey !== c.decisionKey || t.polarity !== c.polarity || te.messageId !== e.messageId) continue;
          if (te.start >= e.end || e.start >= te.end || !c.value || !te.text.toLowerCase().includes(c.value.toLowerCase())) continue;
          t.checks.push({ name: "V7 Conflict", result: "uncertain", detail: `Same statement as "${e.text}" (overlapping quote): grouped with "${c.value}".` });
          t.value = c.value;
          later.push(t);
        }
      }
    d.polarity = reading;
    d.context = "current";
    d.vagueTerm = undefined;
    d.checks.push({ name: "V7 Conflict", result: "uncertain", detail: `Read as the client wrote it ("${d.evidence[0].text}"), not as the extractor labelled it, because ${later[0].evidence[0].messageId} answers differently.` });
    for (const g of [d, ...later]) markConflict(g, `The client answered this differently in a later message (${later[0].evidence[0].messageId}).`);
  }
}

function markConflict(r: Requirement, detail: string) {
  if (!r.conflicted) r.beforeConflict = { status: r.status, reason: r.reason, needsVerify: r.needsVerify };
  r.conflicted = true;
  r.status = "unclear";
  r.reason = "conflict";
  r.needsVerify = false;
  r.checks.push({ name: "V7 Conflict", result: "fail", detail });
}
