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

/** Zero-width joiner / non-joiner: rendering hints in Devanagari and Tamil that models often drop or add. */
const ZW = /[\u200c\u200d]/g;
const MARK = /[\p{M}\u200c\u200d]/u;

/**
 * A base character with its combining marks (Devanagari and Tamil vowel signs, nukta, virama,
 * anusvara...). Unicode normalisation never reaches across these boundaries, so each cluster can be
 * normalised on its own while keeping its offsets into the original text.
 */
function clusters(s: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const re = /[\s\S](?:[\p{M}\u200c\u200d])*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

/**
 * Folded copy of a text for LOCATING a quote only: NFC (so a precomposed ज़ and ज + ़ compare equal),
 * zero-width joiners dropped, case, curly quotes and whitespace runs folded. Every folded character
 * maps back to the start and end of the original cluster it came from.
 */
function foldWithMap(s: string): { folded: string; starts: number[]; ends: number[] } {
  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let lastSpace = false;
  for (const c of clusters(s)) {
    let piece = s.slice(c.start, c.end).replace(ZW, "").normalize("NFC");
    piece = [...piece].map((ch) => FOLD[ch] ?? ch).join("");
    if (!piece) continue;
    if (/^\s+$/.test(piece)) {
      if (lastSpace) continue;
      piece = " ";
      lastSpace = true;
    } else lastSpace = false;
    piece = piece.toLowerCase();
    for (let k = 0; k < piece.length; k++) {
      folded += piece[k];
      starts.push(c.start);
      ends.push(c.end);
    }
  }
  return { folded, starts, ends };
}

/**
 * V2: the quote must be an exact contiguous piece of the message. Normalisation
 * (Unicode NFC, zero-width joiners, case, curly quotes, whitespace runs) is used ONLY to
 * locate it; the stored span text is always sliced from the original, on cluster
 * boundaries, so a receipt never splits a Devanagari or Tamil letter from its vowel sign.
 * Ellipses are rejected outright.
 */
export function locateExact(quote: string, msg: Message, searchIn?: string): Span | null {
  const q = quote.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (!q || q.includes("...") || q.includes("…")) return null;
  const haystack = searchIn ?? msg.originalText;
  const mark = (i: number) => i < haystack.length && MARK.test(haystack[i]);
  let start = -1;
  let end = -1;
  // exact match, unless it cuts a letter from its vowel sign / nukta ("ज" inside "ज़" is another letter)
  for (let idx = haystack.indexOf(q); idx >= 0; idx = haystack.indexOf(q, idx + 1)) {
    if (!mark(idx) && !mark(idx + q.length)) {
      start = idx;
      end = idx + q.length;
      break;
    }
  }
  if (start < 0) {
    const h = foldWithMap(haystack);
    const n = foldWithMap(q).folded.trim();
    if (!n) return null;
    for (let idx = h.folded.indexOf(n); idx >= 0; idx = h.folded.indexOf(n, idx + 1)) {
      const last = idx + n.length - 1;
      const cleanStart = idx === 0 || h.starts[idx - 1] !== h.starts[idx];
      const cleanEnd = last === h.folded.length - 1 || h.starts[last + 1] !== h.starts[last];
      if (cleanStart && cleanEnd) {
        start = h.starts[idx];
        end = h.ends[last];
        break;
      }
    }
    if (start < 0) return null;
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
