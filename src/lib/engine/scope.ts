/**
 * Scope Lock (Round 3, Improvement 3). Pure and deterministic; no server, no database.
 *
 *  1. buildScope:   the brief's agreed lines (deliverables, to-agree, out of scope), each with the
 *                   client's own quote, plus the points still open. Frozen and hashed.
 *  2. encodeScope:  the document travels in the link's #fragment, which browsers never send to a
 *                   server, so the client's words do not reach us when the link is opened.
 *  3. reply:        the client marks every line yes / change on their phone; the answer comes back as
 *                   a WhatsApp message carrying a short code (BR-<hash>-<Y/C per line>).
 *  4. lock:         the freelancer pastes the reply; the code must match the version they sent.
 *  5. checkScope:   every later client message is labelled in scope / out of scope (change request) /
 *                   unclear, with the new quote and the locked line's quote side by side.
 *
 * Nothing here can mark anything Confirmed: it only compares what the Gate already confirmed.
 */
import { z } from "zod";
import { describe, itemKey, itemSlot, type Brief } from "./composer";
import { ADD_CUE, has } from "./lexicon";
import { DECISION_BY_KEY, decisionOf, META_KEYS } from "./schema";
import { sentenceAround } from "./text";
import type { Analysis, Span } from "./types";

// ------------------------------------------------------------------ the document

const LineSchema = z.object({
  n: z.number().int().min(1).max(200),
  s: z.enum(["deliverables", "decide", "out"]),
  x: z.string().min(1).max(300),
  q: z.string().max(600).optional(),
  m: z.string().max(8).optional(),
  k: z.string().max(200).optional(),
  sl: z.string().max(200).optional(),
});
const DocSchema = z.object({
  v: z.literal(1),
  t: z.string().max(160),
  ver: z.number().int().min(1).max(999),
  at: z.string().max(40),
  lines: z.array(LineSchema).min(1).max(120),
  open: z.array(z.object({ x: z.string().max(300), d: z.string().max(80) })).max(60),
});

export type ScopeLine = z.infer<typeof LineSchema>;
export type ScopeDoc = z.infer<typeof DocSchema>;
export type Answer = "y" | "c";

export const SCOPE_SECTION: Record<ScopeLine["s"], string> = {
  deliverables: "What I will deliver",
  decide: "To agree together",
  out: "Not included",
};

/** The brief as the client will see it: only lines that came from the client or that the freelancer wrote down. */
export function buildScope(brief: Brief, ver: number, at: Date): ScopeDoc {
  const order: ScopeLine["s"][] = ["deliverables", "decide", "out"];
  const lines: ScopeLine[] = [];
  for (const s of order)
    for (const i of brief.items.filter((x) => x.section === s && x.text.trim())) {
      lines.push({
        n: lines.length + 1,
        s,
        x: i.text.trim().slice(0, 300),
        ...(i.provenance === "client" && i.quote ? { q: i.quote.slice(0, 600), m: i.messageId ?? "m1" } : {}),
        ...(i.provenance === "client" && i.key ? { k: i.key, sl: i.slot } : {}),
      });
    }
  const open = [
    ...brief.items.filter((i) => i.section === "tbc" && i.provenance === "open" && i.decisionKey).map((i) => ({ x: i.text.split(" — ")[0].slice(0, 300), d: i.decisionKey! })),
    // the freelancer's own notes in "To be confirmed" go to the client too (they matched no decision)
    ...brief.items.filter((i) => i.section === "tbc" && i.provenance !== "open" && i.provenance !== "client" && i.text.trim()).map((i) => ({ x: i.text.trim().slice(0, 300), d: "note" })),
  ].slice(0, 60);
  return { v: 1, t: brief.title.slice(0, 160), ver, at: at.toISOString().slice(0, 10), lines, open };
}

/** 6-character FNV-1a fingerprint of the exact document the client signs. */
export function scopeHash(doc: ScopeDoc): string {
  const s = JSON.stringify(doc);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 36 ** 6).toString(36).padStart(6, "0");
}

// ------------------------------------------------------------------ link encoding (fragment only)

const b64url = (bytes: Uint8Array) => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** "z" + deflate when the browser can compress (all current ones), otherwise "j" + plain JSON. */
export async function encodeScope(doc: ScopeDoc): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(doc));
  if (typeof CompressionStream !== "undefined") {
    try {
      return "z" + b64url(await pipe(raw, new CompressionStream("deflate-raw")));
    } catch {
      /* fall through to plain */
    }
  }
  return "j" + b64url(raw);
}

/** Never throws: a broken, cut or tampered link gives null, and the page says so. */
export async function decodeScope(code: string): Promise<ScopeDoc | null> {
  try {
    const kind = code[0];
    const body = unb64url(code.slice(1));
    if (body.length > 64_000) return null;
    const bytes = kind === "z" ? await pipe(body, new DecompressionStream("deflate-raw")) : kind === "j" ? body : null;
    if (!bytes || bytes.length > 200_000) return null;
    const parsed = DocSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    if (!parsed.success) return null;
    const lines = parsed.data.lines;
    if (lines.some((l, i) => l.n !== i + 1)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export const scopeLink = (origin: string, code: string) => `${origin}/scope#d=${code}`;

/** The code from a pasted link or a bare fragment. */
export function codeFromLink(s: string): string | null {
  const m = /[#&]d=([zjp][A-Za-z0-9_-]+)/.exec(s) ?? /^([zjp][A-Za-z0-9_-]{20,})$/.exec(s.trim());
  return m ? m[1] : null;
}

// ------------------------------------------------------------------ optional PIN
// "p" + salt(16) | iv(12) | AES-GCM(kind byte + payload), with the key derived from the PIN (PBKDF2,
// SHA-256). The PIN is never in the link: without it the brief cannot be read, and a cut or changed
// link fails the GCM tag check instead of showing something else.

export const PIN_MIN = 6;
const PIN_ITERATIONS = 150_000;
const SALT = 16;
const IV = 12;

export const isProtected = (code: string) => code[0] === "p";

async function pinKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin.trim().normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: PIN_ITERATIONS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Locks a link code ("z…" or "j…") with a PIN of at least PIN_MIN characters. */
export async function protectCode(code: string, pin: string): Promise<string> {
  if (pin.trim().length < PIN_MIN) throw new Error(`The PIN needs at least ${PIN_MIN} characters.`);
  if (code[0] !== "z" && code[0] !== "j") throw new Error("Not a scope link code.");
  const payload = unb64url(code.slice(1));
  const plain = new Uint8Array(1 + payload.length);
  plain[0] = code.charCodeAt(0);
  plain.set(payload, 1);
  const salt = crypto.getRandomValues(new Uint8Array(SALT));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await pinKey(pin, salt), plain));
  const out = new Uint8Array(SALT + IV + ct.length);
  out.set(salt);
  out.set(iv, SALT);
  out.set(ct, SALT + IV);
  return "p" + b64url(out);
}

/** The inner link code, or null for a wrong PIN or a cut or changed link. Never throws. */
export async function unprotectCode(code: string, pin: string): Promise<string | null> {
  try {
    if (!isProtected(code) || !pin.trim()) return null;
    const body = unb64url(code.slice(1));
    if (body.length < SALT + IV + 17 || body.length > 64_000) return null;
    const key = await pinKey(pin, body.slice(0, SALT));
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: body.slice(SALT, SALT + IV) }, key, body.slice(SALT + IV)));
    const kind = String.fromCharCode(plain[0]);
    return kind === "z" || kind === "j" ? kind + b64url(plain.slice(1)) : null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ the client's answer

export interface ScopeReply {
  hash: string;
  answers: Answer[];
  notes: Record<number, string>;
}

export const replyCode = (hash: string, answers: Answer[]) => `BR-${hash}-${answers.map((a) => (a === "y" ? "Y" : "C")).join("")}`;

/** The WhatsApp message the client sends back. Human-readable, and the code at the end is what BriefReady checks. */
export function replyMessage(doc: ScopeDoc, answers: Answer[], notes: Record<number, string>): string {
  const lines = doc.lines.map((l, i) => {
    const a = answers[i] ?? "y";
    const note = (notes[l.n] ?? "").replace(/\s+/g, " ").trim();
    return a === "y" ? `${l.n}. ✅ ${l.x}` : `${l.n}. ✏️ ${l.x}${note ? ` → change: ${note}` : " → change"}`;
  });
  const changes = answers.filter((a) => a === "c").length;
  return [
    `Scope check: ${doc.t} (v${doc.ver})`,
    changes ? `${changes} line${changes > 1 ? "s" : ""} to change, the rest is right.` : "Everything is right. Go ahead.",
    "",
    ...lines,
    "",
    `Reply code: ${replyCode(scopeHash(doc), answers)}`,
  ].join("\n");
}

/** Reads a pasted WhatsApp reply (or just the code). Notes are optional; the code is required. */
export function parseReply(text: string): ScopeReply | null {
  const m = /BR-([0-9a-z]{6})-([YC]{1,200})(?![A-Za-z0-9])/i.exec(text);
  if (!m) return null;
  const answers = [...m[2].toUpperCase()].map((c) => (c === "Y" ? "y" : "c")) as Answer[];
  const notes: Record<number, string> = {};
  for (const n of text.matchAll(/^\s*(\d{1,3})\.\s.*?→\s*change:\s*(.+?)\s*$/gimu)) notes[Number(n[1])] = n[2].slice(0, 500);
  return { hash: m[1].toLowerCase(), answers, notes };
}

export type ReplyCheck = { ok: true } | { ok: false; reason: string };

export function verifyReply(doc: ScopeDoc, reply: ScopeReply): ReplyCheck {
  if (reply.hash !== scopeHash(doc)) return { ok: false, reason: "This reply code belongs to a different version of the brief. Send the client the latest link." };
  if (reply.answers.length !== doc.lines.length) return { ok: false, reason: `The code has ${reply.answers.length} answers but the brief has ${doc.lines.length} lines. Ask the client to send the reply again.` };
  return { ok: true };
}

// ------------------------------------------------------------------ the locked scope

export interface LockedScope {
  hash: string;
  ver: number;
  title: string;
  lockedAt: string;
  /** number of client messages when the scope was locked: later ones are checked against it */
  atMessages: number;
  /** lines the client said yes to: this is the agreed scope */
  lines: ScopeLine[];
  /** lines the client asked to change (not part of the agreed scope) */
  changes: { n: number; x: string; note: string }[];
  open: ScopeDoc["open"];
}

export function lockScope(doc: ScopeDoc, reply: ScopeReply, atMessages: number, now: Date): LockedScope {
  return {
    hash: scopeHash(doc),
    ver: doc.ver,
    title: doc.t,
    lockedAt: now.toISOString(),
    atMessages,
    lines: doc.lines.filter((_, i) => reply.answers[i] === "y"),
    changes: doc.lines.filter((_, i) => reply.answers[i] === "c").map((l) => ({ n: l.n, x: l.x, note: reply.notes[l.n] ?? "" })),
    open: doc.open,
  };
}

// ------------------------------------------------------------------ checking later messages

export type ScopeLabel = "in_scope" | "out_of_scope" | "unclear";

export interface ScopeFinding {
  id: string;
  label: ScopeLabel;
  text: string;
  reason: string;
  quote: Span;
  locked?: { n: number; x: string; q?: string; m?: string };
  needsCheck: boolean;
}

const msgIndex = (id: string) => Number(id.replace(/^m/, "")) - 1;
const sameClaim = (a: string | undefined, b: string) => !!a && a.split(":").slice(0, 4).join(":") === b.split(":").slice(0, 4).join(":");
const DELIVERABLE = new Set(["pages.list", "features", "transactions", "languages", "content.text.owner", "content.images.owner", "content.logo.owner", "design.style", "domain_hosting", "maintenance", "revisions"]);

export function checkScope(locked: LockedScope, a: Analysis): ScopeFinding[] {
  const out: ScopeFinding[] = [];
  const later = a.requirements.filter(
    (r) =>
      r.active &&
      r.provenance === "client" &&
      r.context === "current" &&
      !META_KEYS.includes(r.decisionKey as (typeof META_KEYS)[number]) &&
      r.evidence.some((e) => msgIndex(e.messageId) >= locked.atMessages),
  );
  const seen = new Set<string>();
  for (const r of later) {
    const key = itemKey(r);
    const slot = itemSlot(r);
    // a repeat is merged into the earlier record by the Gate: quote the part said after the lock
    const quote = r.evidence.find((e) => msgIndex(e.messageId) >= locked.atMessages)!;
    const dedupe = `${slot}|${quote.messageId}|${quote.start}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const line = locked.lines.find((l) => l.sl === slot);
    const lk = line ? { n: line.n, x: line.x, q: line.q, m: line.m } : undefined;
    const base = { id: `s-${r.id}`, text: describe(r), quote, needsCheck: r.status !== "confirmed" };
    const push = (label: ScopeLabel, reason: string, withLine = lk) => out.push({ ...base, label, reason, locked: withLine });

    if (line) {
      if (sameClaim(line.k, key)) push("in_scope", `Already agreed in line ${line.n}.`);
      else if (line.s === "out" && r.polarity === "include") push("out_of_scope", `Asks for something agreed as not included (line ${line.n}). This is a change request: price it before saying yes.`);
      else push("out_of_scope", `Changes agreed line ${line.n}. This is a change request: agree the new price or date before doing it.`);
      continue;
    }
    const decision = decisionOf(r.decisionKey);
    const sentence = sentenceAround(a.messages.find((m) => m.id === quote.messageId)?.originalText ?? quote.text, quote.start, quote.end).text;
    const wasOpen = locked.open.some((o) => o.d === decision);
    const deliverable = DELIVERABLE.has(decision) || !!DECISION_BY_KEY[decision]?.module;
    if (r.polarity === "exclude") push("in_scope", "Says no to something that is not in the agreed scope anyway.");
    else if (deliverable && has(ADD_CUE, sentence)) push("out_of_scope", "Asks for more than the agreed scope. This is a change request: price it before saying yes.");
    else if (wasOpen) push("unclear", "Answers a point that was still open at sign-off. Agree it with the client and add it to the scope.");
    else if (deliverable && r.status === "confirmed") push("out_of_scope", "New request, not in the agreed scope. This is a change request: price it before saying yes.");
    else push("unclear", "Could not tell whether this is part of the agreed scope. Ask the client.");
  }
  const rank: Record<ScopeLabel, number> = { out_of_scope: 0, unclear: 1, in_scope: 2 };
  return out.sort((x, y) => rank[x.label] - rank[y.label] || msgIndex(x.quote.messageId) - msgIndex(y.quote.messageId) || x.quote.start - y.quote.start);
}

/** What the freelancer's tab keeps (session + saved reviews): the version they sent, and the locked scope. */
export interface ScopeState {
  sent?: { doc: ScopeDoc; code: string; at: string; /** set when the link is locked with a PIN (kept in this browser only) */ pin?: string };
  locked?: LockedScope;
}

/** WhatsApp text the freelancer sends with the link. */
export const shareMessage = (link: string, withPin = false) =>
  `Hi! Before I send the quote, please check the project scope. Every line is in your own words. Tick yes or change on each line and send me the reply: ${link}` +
  (withPin ? "\nThe page is protected with a PIN. I will send you the PIN separately." : "");

/** WhatsApp text for the change requests found after the lock. */
export function changeRequestMessage(locked: LockedScope, findings: ScopeFinding[]): string {
  const out = findings.filter((f) => f.label === "out_of_scope");
  return [
    `Thanks! These go beyond the scope we agreed (v${locked.ver}), so I will send a separate price and date for them:`,
    ...out.map((f, i) => `${i + 1}. ${f.text}: "${f.quote.text}"${f.locked ? ` (agreed: ${f.locked.x})` : ""}`),
    "",
    "Everything else stays as agreed.",
  ].join("\n");
}
