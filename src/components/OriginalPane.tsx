"use client";
import { useState } from "react";
import type { GapCard, Message, Requirement } from "@/lib/engine/types";
import { Eye, Lock, Message as MsgIcon, Reply, User } from "./icons";
import { Button, Spinner } from "./ui";

type Kind = "ok" | "warn" | "grey" | "check" | "ctx";
interface Range {
  start: number;
  end: number;
  kind: Kind;
  ids: string[];
  label: string;
}

const RANK: Record<Kind, number> = { check: 0, ctx: 1, grey: 2, ok: 3, warn: 4 };
const META = new Set(["project.type", "business"]);

function rangesFor(msgId: string, reqs: Requirement[], gaps: GapCard[], provisional: { start: number; end: number; messageId: string }[]): Range[] {
  const out: Range[] = [];
  for (const r of reqs) {
    for (const e of r.evidence) {
      if (e.messageId !== msgId) continue;
      const grey = r.context === "past" || r.context === "example";
      const ctx = META.has(r.decisionKey);
      const kind: Kind = ctx ? "ctx" : grey ? "grey" : r.status === "confirmed" ? "ok" : "warn";
      out.push({ start: e.start, end: e.end, kind, ids: [r.id], label: ctx ? "context" : grey ? "not about this project" : r.status });
    }
  }
  for (const g of gaps) if (g.span.messageId === msgId) out.push({ start: g.span.start, end: g.span.end, kind: "warn", ids: [`gap:${g.term}`], label: "vague" });
  for (const p of provisional) if (p.messageId === msgId) out.push({ start: p.start, end: p.end, kind: "check", ids: [], label: "checking" });
  return out;
}

function Highlighted({ text, ranges, hovered, onHover, onSelect }: { text: string; ranges: Range[]; hovered: string | null; onHover: (id: string | null) => void; onSelect: (id: string) => void }) {
  const cuts = new Set<number>([0, text.length]);
  for (const r of ranges) {
    cuts.add(Math.max(0, r.start));
    cuts.add(Math.min(text.length, r.end));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const piece = text.slice(a, b);
    const cover = ranges.filter((r) => r.start <= a && r.end >= b);
    if (!cover.length) {
      parts.push(<span key={a}>{piece}</span>);
      continue;
    }
    // narrowest, most important range wins the colour
    const top = [...cover].sort((x, y) => RANK[y.kind] - RANK[x.kind] || x.end - x.start - (y.end - y.start))[0];
    const ids = cover.flatMap((c) => c.ids);
    const hot = hovered !== null && ids.includes(hovered);
    const reqId = ids.find((id) => !id.startsWith("gap:"));
    parts.push(
      <mark
        key={a}
        className={`mark mark-${top.kind} ${hot ? "mark-hot" : ""}`}
        title={`${cover.map((c) => c.label).join(", ")}${reqId ? " · click to inspect" : ""}`}
        onMouseEnter={() => onHover(reqId ?? ids[0] ?? null)}
        onMouseLeave={() => onHover(null)}
        onClick={() => reqId && onSelect(reqId)}
      >
        {piece}
      </mark>,
    );
  }
  return <>{parts}</>;
}

export function OriginalPane({
  messages,
  requirements,
  gaps,
  provisional,
  hovered,
  onHover,
  onSelect,
  onReply,
  loading,
  sampleReply,
}: {
  messages: Message[];
  requirements: Requirement[];
  gaps: GapCard[];
  provisional: { start: number; end: number; messageId: string }[];
  hovered: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onReply: (text: string) => void;
  loading: boolean;
  sampleReply?: string;
}) {
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const send = () => {
    if (!reply.trim() || loading) return;
    onReply(reply.trim());
    setReply("");
    setOpen(false);
  };
  return (
    <section aria-label="Client's original words" className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e7f8ee] text-[#128c4b]">
            <MsgIcon size={16} />
          </span>
          <div>
            <h2 className="text-sm font-semibold leading-tight">Client&apos;s words</h2>
            <p className="flex items-center gap-1 text-[11px] text-muted">
              <Lock size={10} /> Quoted exactly, read-only
            </p>
          </div>
        </div>
        {loading ? (
          <span className="flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand">
            <Spinner className="h-3 w-3" /> checking
          </span>
        ) : (
          <span className="hidden items-center gap-1 text-[11px] text-muted sm:flex">
            <Eye size={12} /> Evidence Lens
          </span>
        )}
      </div>

      <div className="grid-dots flex flex-col gap-3 bg-[#f4f2ee] px-4 py-4">
        {messages.map((m, i) => (
          <article key={m.id} className="fade-in flex items-start gap-2.5" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-muted ring-1 ring-line">
              <User size={14} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-muted">
                {i === 0 ? "Client" : `Client · reply ${i}`}
                <span className="rounded bg-white/80 px-1 font-mono text-[10px] ring-1 ring-line">{m.id}</span>
              </p>
              <p className="chat-bubble whitespace-pre-wrap break-words bg-white px-3.5 py-2.5 text-[15px] leading-7 text-ink shadow-card">
                <Highlighted text={m.originalText} ranges={rangesFor(m.id, requirements, gaps, provisional)} hovered={hovered} onHover={onHover} onSelect={onSelect} />
              </p>
            </div>
          </article>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line px-4 py-2.5 text-[11px] text-muted">
        <span className="flex items-center gap-1">
          <i className="mark mark-ok inline-block h-2.5 w-3.5 cursor-default p-0" /> Confirmed
        </span>
        <span className="flex items-center gap-1">
          <i className="mark mark-warn inline-block h-2.5 w-3.5 cursor-default p-0" /> Vague / unclear
        </span>
        <span className="flex items-center gap-1">
          <i className="mark mark-grey inline-block h-2.5 w-3.5 cursor-default p-0" /> Not this project
        </span>
        <span className="basis-full text-muted/90 sm:ml-auto sm:basis-auto">
          <span className="[@media(hover:none)]:hidden">Hover a brief item to light up its words</span>
          <span className="hidden [@media(hover:none)]:inline">Tap a brief item to see the client&rsquo;s exact words</span>
        </span>
      </div>

      <div className="border-t border-line bg-slate-50/60 p-3">
        {!open ? (
          <button
            className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line-2 bg-white px-3 py-2.5 text-left transition hover:border-brand/50 hover:shadow-card"
            onClick={() => setOpen(true)}
            disabled={loading}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Reply size={15} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink">Client replied?</span>
              <span className="block text-xs text-muted">Paste it to re-check the brief. If the client changed an answer, you approve the update in one click.</span>
            </span>
          </button>
        ) : (
          <div className="fade-in flex flex-col gap-2">
            <label htmlFor="reply" className="text-xs font-semibold text-ink-2">
              Client reply <span className="font-normal text-muted">(added as m{messages.length + 1})</span>
            </label>
            <textarea
              id="reply"
              value={reply}
              autoFocus
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send();
              }}
              rows={3}
              placeholder="e.g. Actually make it 3 pages. Also add a gallery."
              className="w-full rounded-xl border border-line bg-white p-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" disabled={!reply.trim() || loading} onClick={send}>
                <Reply size={14} /> Add reply & re-check
              </Button>
              {sampleReply && (
                <Button variant="secondary" size="sm" onClick={() => setReply(sampleReply)}>
                  Use sample reply
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
