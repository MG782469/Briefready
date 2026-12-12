import type { Message, Span } from "./types";

export interface Segment {
  start: number;
  end: number;
  text: string;
}

/** Sentence segmentation that keeps offsets into the original text. */
export function sentences(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /(?:[^.!?।\n]|\.(?=\d))+[.!?।]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // "Rs. 20,000" / "e.g." should not split a sentence: merge very short fragments forward.
    const start = m.index + lead;
    const seg = { start, end: start + trimmed.length, text: trimmed };
    const prev = out[out.length - 1];
    if (prev && /(?:\b(?:rs|e\.g|i\.e|no|approx|etc)\.)$/i.test(prev.text)) {
      prev.end = seg.end;
      prev.text = text.slice(prev.start, prev.end);
    } else {
      out.push(seg);
    }
  }
  return out;
}

/** Clauses split further on commas / conjunctions; used for negation and binding scope. */
export function clauses(text: string): Segment[] {
  const out: Segment[] = [];
  for (const s of sentences(text)) {
    // a comma between two digits is a thousands separator ("Rs 20,000", "1,00,000"), not a clause break
    const re = /(?:[^,;:]|(?<=\d),(?=\d))+?(?=(?:(?<!\d),|,(?!\d)|;|:|\s+but\s+|\s+lekin\s+|\s+par\s+|\s+however\s+|$))/giu;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s.text))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const lead = m[0].length - m[0].trimStart().length;
      const t = m[0].trim();
      if (!t) continue;
      const start = s.start + m.index + lead;
      out.push({ start, end: start + t.length, text: t });
    }
  }
  return out;
}

export function sentenceAround(text: string, start: number, end: number): Segment {
  const ss = sentences(text);
  const hit = ss.find((s) => s.start <= start && s.end >= Math.min(end, s.end) && start < s.end);
  return hit ?? { start, end, text: text.slice(start, end) };
}

export function neighbourhood(text: string, start: number, end: number): { sentence: Segment; prev?: Segment; next?: Segment } {
  const ss = sentences(text);
  const i = ss.findIndex((s) => s.start <= start && start < s.end);
  if (i < 0) return { sentence: { start, end, text: text.slice(start, end) } };
  return { sentence: ss[i], prev: ss[i - 1], next: ss[i + 1] };
}

export function clauseAround(text: string, start: number): Segment {
  const cs = clauses(text);
  return cs.find((c) => c.start <= start && start < c.end) ?? sentenceAround(text, start, start + 1);
}

// ---------------------------------------------------------------- PII masking

const PII: { re: RegExp; token: string }[] = [
  { re: /[\w.+-]+@[\w-]+\.[\w.-]+/g, token: "[EMAIL]" },
  { re: /\b[\w.-]{2,}@(?:ok)?(?:upi|ybl|paytm|axl|ibl|oksbi|okaxis|okicici|okhdfcbank|apl|ptyes|ptsbi)\b/gi, token: "[UPI]" },
  { re: /(?:\+91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, token: "[PHONE]" },
];

/**
 * Masks phone numbers, emails and UPI IDs with SAME-LENGTH placeholders, so every
 * offset in the masked text is identical to the original. Spans found in what the
 * model saw therefore map straight back to the stored original text.
 */
export function maskPII(text: string): { masked: string; count: number } {
  let masked = text;
  let count = 0;
  for (const { re, token } of PII) {
    masked = masked.replace(re, (m) => {
      count++;
      return token.length <= m.length ? token.padEnd(m.length, "_") : "#".repeat(m.length);
    });
  }
  return { masked, count };
}

// ---------------------------------------------------------------- exact span location (V2)

const FOLD: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  " ": " ",
};

function foldWithMap(s: string): { folded: string; map: number[] } {
  let folded = "";
  const map: number[] = [];
  let lastSpace = false;
  for (let i = 0; i < s.length; i++) {
    let ch = FOLD[s[i]] ?? s[i];
    if (/\s/.test(ch)) {
      if (lastSpace) continue;
      ch = " ";
      lastSpace = true;
    } else lastSpace = false;
    folded += ch.toLowerCase();
    map.push(i);
  }
  return { folded, map };
}

/**
 * V2: the quote must be an exact contiguous piece of the message. Normalisation
 * (case, curly quotes, whitespace runs) is used ONLY to locate it; the stored span
 * text is always sliced from the original. Ellipses are rejected outright.
 */
export function locateExact(quote: string, msg: Message, searchIn?: string): Span | null {
  const q = quote.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (!q || q.includes("...") || q.includes("…")) return null;
  const haystack = searchIn ?? msg.originalText;
  let idx = haystack.indexOf(q);
  let start = -1;
  let end = -1;
  if (idx >= 0) {
    start = idx;
    end = idx + q.length;
  } else {
    const h = foldWithMap(haystack);
    const n = foldWithMap(q).folded.trim();
    idx = h.folded.indexOf(n);
    if (idx < 0) return null;
    start = h.map[idx];
    end = h.map[idx + n.length - 1] + 1;
  }
  return { messageId: msg.id, start, end, text: msg.originalText.slice(start, end) };
}

export function spanOverlap(a: Span, b: Span): boolean {
  return a.messageId === b.messageId && a.start < b.end && b.start < a.end;
}

export function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
