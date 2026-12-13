"use client";
import { useEffect, useMemo, useState } from "react";
import { describe, reasonText } from "@/lib/engine/composer";
import type { Attestation } from "@/lib/attest";
import type { Analysis, DecisionView, Requirement, Status } from "@/lib/engine/types";
import { Alert, Ban, Check, ChevronDown, ChevronRight, Help, Layers, Quote, Sparkles, X, Zap } from "./icons";

export type AttestProps = { attested?: Map<string, Attestation>; onAttest?: (key: string, label: string, how: string, note: string) => void; onUnattest?: (key: string) => void };
import { Button, STATUS_META, StatusChip, Tag } from "./ui";

type Filter = "all" | Status;

const MOD_TONE: Record<string, "slate" | "brand" | "warn" | "violet"> = { required: "brand", preferred: "violet", optional: "violet", conditional: "warn", unknown: "slate" };

function RecordRow({ r, hovered, onHover, onInspect }: { r: Requirement; hovered: string | null; onHover: (id: string | null) => void; onInspect: (id: string) => void }) {
  const hot = hovered === r.id;
  const past = r.context === "past" || r.context === "example" || !!r.supersededBy;
  const m = STATUS_META[r.status];
  return (
    <li
      onMouseEnter={() => onHover(r.id)}
      onMouseLeave={() => onHover(null)}
      className={`group relative rounded-xl border px-3 py-2.5 transition ${hot ? "border-brand/50 bg-brand-soft/50 shadow-card" : "border-line/80 bg-slate-50/50 hover:border-line-2 hover:bg-white"}`}
    >
      <button onClick={() => onInspect(r.id)} onFocus={() => onHover(r.id)} onBlur={() => onHover(null)} className="absolute inset-0 rounded-xl" aria-label={`Inspect the checks for ${describe(r)}`} />
      <div className="pointer-events-none relative flex flex-wrap items-center gap-1.5">
        <span className={`h-2 w-2 rounded-full ${m.dot}`} aria-hidden />
        <span className={`text-sm font-semibold ${past ? "text-muted line-through decoration-slate-300" : "text-ink"}`}>{describe(r)}</span>
        {r.polarity === "exclude" && (
          <Tag tone="bad">
            <Ban size={10} /> excluded
          </Tag>
        )}
        {r.modality !== "required" && r.modality !== "unknown" && <Tag tone={MOD_TONE[r.modality]}>{r.modality}</Tag>}
        {r.conflicted && !r.supersededBy && (r.pendingUpdate ? <Tag tone="brand">update pending</Tag> : <Tag tone="bad">conflict</Tag>)}
        {r.supersededBy && <Tag tone="slate">replaced by a later answer</Tag>}
        {r.appliedUpdate && <Tag tone="ok">update applied by you</Tag>}
        {r.verified && (
          <Tag tone="ok" title="Passed the final semantic verification (V9)">
            <Check size={10} strokeWidth={3} /> verified
          </Tag>
        )}
        {r.fastPath && (
          <Tag tone="slate" title="Matched a tested pattern, so the AI check was skipped">
            <Zap size={10} /> tested pattern
          </Tag>
        )}
        {r.source === "rules" && <Tag tone="slate">rules</Tag>}
        <span className="ml-auto flex items-center gap-0.5 text-[11px] font-semibold text-brand opacity-0 transition group-hover:opacity-100">
          Inspect <ChevronRight size={12} />
        </span>
      </div>
      <div className="pointer-events-none relative mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
        {r.evidence.map((e, i) => (
          <span key={i} className="inline-flex max-w-full items-center gap-1 rounded-md bg-white px-1.5 py-0.5 font-mono text-[12px] text-ink-2 ring-1 ring-line">
            <Quote size={10} className="text-muted" />
            <span className="truncate">{e.text}</span>
            <span className="text-[10px] text-muted">{e.messageId}</span>
          </span>
        ))}
        {r.supersededBy ? <span className="text-muted">kept as history</span> : r.status !== "confirmed" && r.reason && <span className="text-warn">{reasonText(r.reason, r.vagueTerm)}</span>}
      </div>
    </li>
  );
}

/** "Agreed elsewhere?": close an open critical decision as "confirmed by you" (a call, a meeting, another chat). */
function AttestRow({ d, attested, onAttest, onUnattest }: { d: DecisionView } & AttestProps) {
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState("call");
  const [note, setNote] = useState("");
  const done = attested?.get(d.key);
  if (done)
    return (
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-violet-50 px-2.5 py-1.5 text-[13px] text-violet-900 ring-1 ring-violet-200" data-testid={`attested-${d.key}`}>
        <Check size={12} strokeWidth={3} className="text-violet-700" />
        <span>
          <b>Confirmed by you</b> ({done.how}, {done.date}): {done.note}
        </span>
        <span className="text-[12px] text-violet-700">Not in the client&apos;s messages.</span>
        {onUnattest && (
          <button className="ml-auto rounded-md px-1.5 py-0.5 text-[12px] font-semibold text-violet-800 hover:bg-violet-100" onClick={() => onUnattest(d.key)}>
            Undo
          </button>
        )}
      </div>
    );
  if (!onAttest) return null;
  if (!open)
    return (
      <button className="mt-2 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50" onClick={() => setOpen(true)}>
        Agreed with the client elsewhere?
      </button>
    );
  return (
    <div className="fade-in mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-2.5 text-sm ring-1 ring-violet-200">
      <span className="w-full text-[12px] text-violet-800">Saved as &ldquo;confirmed by you&rdquo;, never as the client&apos;s words. The verdict shows it separately; Clarity does not change.</span>
      <select value={how} onChange={(e) => setHow(e.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label={`Where ${d.label} was agreed`}>
        <option value="call">on a call</option>
        <option value="meeting">in a meeting</option>
        <option value="voice note">voice note</option>
        <option value="other chat">other chat</option>
      </select>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && note.trim() && (onAttest(d.key, d.label, how, note.trim()), setOpen(false))}
        placeholder={d.key === "pages.list" ? "e.g. only Home, Menu and Contact" : "What was agreed, e.g. ₹25,000"}
        className="h-8 min-w-40 flex-1 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-violet-400"
        aria-label={`What was agreed for ${d.label}`}
      />
      <Button
        variant="dark"
        size="sm"
        disabled={!note.trim()}
        onClick={() => {
          onAttest(d.key, d.label, how, note.trim());
          setOpen(false);
        }}
      >
        Save
      </Button>
      <button className="text-[12px] font-semibold text-muted hover:text-ink" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </div>
  );
}

function DecisionCard({ d, reqs, hovered, onHover, onInspect, i, attest }: { d: DecisionView; reqs: Requirement[]; hovered: string | null; onHover: (id: string | null) => void; onInspect: (id: string) => void; i: number; attest?: AttestProps }) {
  const recs = reqs.filter((r) => d.records.includes(r.id));
  const term = recs.find((r) => r.vagueTerm)?.vagueTerm;
  const m = STATUS_META[d.status];
  const reason =
    d.status === "missing" ? "Not mentioned by the client." : d.status === "not_analysed" ? "Not analysed (AI unavailable). Ask to be safe." : d.settled ? (d.closedBy ? `Settled in the client's own words: “${d.closedBy.text}” (${d.closedBy.messageId})` : "Settled in the client's own words.") : reasonText(d.reason, term, d.note);
  return (
    <article className="card fade-in relative overflow-hidden" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
      <span className={`absolute inset-y-0 left-0 w-1 ${m.rail}`} aria-hidden />
      <div className="py-3 pl-5 pr-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] font-semibold tracking-tight">{d.label}</h3>
          {d.group && (
            <Tag tone="slate" title="Critical: must be settled before quoting">
              critical
            </Tag>
          )}
          {d.module && (
            <Tag tone="brand" title="Became relevant because of something the client asked for">
              <Sparkles size={10} /> new
            </Tag>
          )}
          <span className="ml-auto">
            <StatusChip status={d.status} small />
          </span>
        </div>
        <p className={`mt-0.5 text-[13px] ${d.settled ? "text-ok" : "text-muted"}`}>
          {d.reason === "conflict" ? "The client gave two different answers. Ask which one is final." : d.reason === "update" ? "The client changed this answer. Apply the update at the top to settle it." : reason}
          {d.note && d.reason !== "partial" && !d.settled && <span className="block text-muted">{d.note}</span>}
        </p>
        {d.reason === "conflict" && <ConflictCallout recs={recs.filter((r) => r.conflicted)} />}
        {d.group && !d.settled && d.reason !== "update" && attest && <AttestRow d={d} {...attest} />}
        {recs.length > 0 && (
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {recs.map((r) => (
              <RecordRow key={r.id} r={r} hovered={hovered} onHover={onHover} onInspect={onInspect} />
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function ConflictCallout({ recs }: { recs: Requirement[] }) {
  if (recs.length < 2) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-stretch gap-2 rounded-xl bg-bad-soft/60 p-2 ring-1 ring-bad/15">
      {recs.map((r, i) => (
        <div key={r.id} className="flex items-center gap-2">
          {i > 0 && <span className="text-[11px] font-bold uppercase text-bad">vs</span>}
          <div className="rounded-lg bg-white px-2.5 py-1.5 shadow-card">
            <p className="font-mono text-[10px] text-muted">{r.evidence[0]?.messageId} said</p>
            <p className="text-sm font-semibold">{describe(r)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionHead({ title, n, tone, hint }: { title: string; n: number; tone: "bad" | "ok" | "slate" | "warn"; hint?: string }) {
  const c = { bad: "bg-bad-500", ok: "bg-ok-500", slate: "bg-slate-400", warn: "bg-warn-500" }[tone];
  return (
    <div className="mb-2 mt-1 flex items-baseline gap-2">
      <span className={`h-2 w-2 translate-y-[-1px] rounded-full ${c}`} aria-hidden />
      <h3 className="text-sm font-semibold">{title}</h3>
      <span className="text-xs tabular-nums text-muted">{n}</span>
      {hint && <span className="hidden text-xs text-muted sm:inline">· {hint}</span>}
    </div>
  );
}

export function Inspector({ r, onClose }: { r: Requirement; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const icon = { pass: Check, fail: X, uncertain: Help } as const;
  const tone = { pass: "bg-ok-soft text-ok", fail: "bg-bad-soft text-bad", uncertain: "bg-warn-soft text-warn" } as const;
  return (
    <div role="dialog" aria-modal="true" aria-label="Evidence Inspector" className="backdrop-in fixed inset-0 z-50 flex justify-end bg-ink/30 backdrop-blur-[2px]" onClick={onClose}>
      <div className="sheet-in flex h-full w-full max-w-[480px] flex-col bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
              <Layers size={12} /> Evidence Inspector
            </p>
            <h3 className="mt-1 text-lg font-bold leading-snug tracking-tight">{describe(r)}</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <StatusChip status={r.status} small />
              <Tag>{r.decisionKey}</Tag>
              <Tag>{r.polarity === "exclude" ? "exclusion" : "inclusion"}</Tag>
              <Tag>{r.modality}</Tag>
              <Tag>{r.context}</Tag>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink" aria-label="Close inspector" autoFocus>
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Receipt</p>
          {r.evidence.map((e, i) => (
            <figure key={i} className="receipt mt-2 rounded-t-xl bg-[#fbfaf6] px-4 pt-3 ring-1 ring-line">
              <blockquote className="font-mono text-[13.5px] leading-relaxed text-ink">“{e.text}”</blockquote>
              <figcaption className="mt-2 flex justify-between border-t border-dashed border-line-2 pt-2 font-mono text-[11px] text-muted">
                <span>message {e.messageId}</span>
                <span>
                  chars {e.start}–{e.end}
                </span>
              </figcaption>
            </figure>
          ))}
          <p className="mt-2 text-xs text-muted">{r.source === "ai" ? "Proposed by the AI, then checked by code." : "Found by the rule-based extractor."}</p>

          <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted">Checks</p>
          <ol className="relative mt-3 flex flex-col gap-3 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-line">
            {r.checks.map((c, i) => {
              const Icon = icon[c.result];
              return (
                <li key={i} className="relative flex gap-3">
                  <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${tone[c.result]}`} aria-label={c.result}>
                    <Icon size={13} strokeWidth={3} />
                  </span>
                  <span className="pt-0.5 text-sm">
                    <span className="font-semibold">{c.name}</span>
                    <span className="block text-[13px] leading-relaxed text-ink-2">{c.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          {r.status !== "confirmed" && r.reason && (
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
              <Alert size={16} className="mt-0.5" /> Held back from Confirmed: {reasonText(r.reason, r.vagueTerm)}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ReviewPanel({ a, hovered, onHover, onInspect, attest }: { a: Analysis; hovered: string | null; onHover: (id: string | null) => void; onInspect: (id: string) => void; attest?: AttestProps }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [showQuiet, setShowQuiet] = useState(false);
  const applicable = useMemo(() => a.decisions.filter((d) => d.applicability === "applicable"), [a.decisions]);
  const counts = useMemo(() => {
    const c: Record<Status, number> = { confirmed: 0, unclear: 0, missing: 0, not_analysed: 0 };
    for (const d of applicable) c[d.status]++;
    return c;
  }, [applicable]);
  const order: Record<Status, number> = { unclear: 0, missing: 1, not_analysed: 2, confirmed: 3 };
  const byStatus = (x: DecisionView, y: DecisionView) => order[x.status] - order[y.status] || y.weight - x.weight;

  const critical = applicable.filter((d) => d.group && !d.settled).sort(byStatus);
  const settled = applicable.filter((d) => d.settled).sort((x, y) => y.weight - x.weight);
  const otherOpen = applicable.filter((d) => !d.group && !d.settled);
  const otherLoud = otherOpen.filter((d) => d.records.length > 0).sort(byStatus);
  const otherQuiet = otherOpen.filter((d) => d.records.length === 0).sort((x, y) => y.weight - x.weight);
  const filtered = applicable.filter((d) => d.status === filter).sort((x, y) => Number(!!y.group) - Number(!!x.group) || y.weight - x.weight);

  const context = a.requirements.filter((r) => r.decisionKey === "project.type" || r.decisionKey === "business" || r.context === "past");
  const closed = a.decisions.filter((d) => d.applicability === "not_applicable");

  const chips: { k: Filter; label: string; n: number }[] = [
    { k: "all", label: "All", n: applicable.length },
    { k: "confirmed", label: "Confirmed", n: counts.confirmed },
    { k: "unclear", label: "Unclear", n: counts.unclear },
    { k: "missing", label: "Missing", n: counts.missing },
    ...(counts.not_analysed ? [{ k: "not_analysed" as Filter, label: "Not analysed", n: counts.not_analysed }] : []),
  ];
  const card = (d: DecisionView, i: number) => <DecisionCard key={d.key} d={d} reqs={a.requirements} hovered={hovered} onHover={onHover} onInspect={onInspect} i={i} attest={attest} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter decisions by status">
        {chips.map((c) => {
          const on = filter === c.k;
          const dot = c.k === "all" ? null : STATUS_META[c.k as Status].dot;
          return (
            <button
              key={c.k}
              onClick={() => setFilter(c.k)}
              aria-pressed={on}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${on ? "bg-ink text-white" : "bg-white text-ink-2 ring-1 ring-line hover:ring-line-2"}`}
            >
              {dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
              {c.label}
              <span className={`tabular-nums ${on ? "text-white/70" : "text-muted"}`}>{c.n}</span>
            </button>
          );
        })}
      </div>

      {a.gaps.length > 0 && (filter === "all" || filter === "unclear") && (
        <section className="card overflow-hidden" aria-label="Expectation gaps">
          <div className="flex items-center justify-between gap-2 border-b border-warn/15 bg-warn-soft/60 px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-warn">
              <Help size={15} /> Expectation gaps
            </p>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-warn/80">possible readings · not facts</span>
          </div>
          <ul className="grid gap-px bg-line sm:grid-cols-2">
            {a.gaps.map((g) => (
              <li key={g.term + g.span.start} className="bg-white p-3.5">
                <p className="flex items-center gap-2">
                  <span className="mark mark-warn cursor-default font-semibold">{g.term}</span>
                  <span className="text-[11px] text-muted">{g.category === "comparison" ? "reference" : g.category}</span>
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {g.readings.map((x) => (
                    <span key={x} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-ink-2">
                      {x}
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[13px] text-ink-2">
                  <span className="font-semibold text-ink">Ask:</span> {g.question}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {filter !== "all" ? (
        <div className="flex flex-col gap-2">
          {filtered.map(card)}
          {filtered.length === 0 && <p className="card p-5 text-center text-sm text-muted">Nothing with this status.</p>}
        </div>
      ) : (
        <>
          {critical.length > 0 && (
            <section>
              <SectionHead title="Settle before quoting" n={critical.length} tone="bad" hint="these block a quote" />
              <div className="flex flex-col gap-2">{critical.map(card)}</div>
            </section>
          )}
          {settled.length > 0 && (
            <section>
              <SectionHead title="Settled by the client" n={settled.length} tone="ok" />
              <div className="flex flex-col gap-2">{settled.map(card)}</div>
            </section>
          )}
          {otherOpen.length > 0 && (
            <section>
              <SectionHead title="Also open" n={otherOpen.length} tone="warn" hint="worth confirming, not blocking" />
              {otherLoud.length > 0 && <div className="mb-2 flex flex-col gap-2">{otherLoud.map(card)}</div>}
              {otherQuiet.length > 0 && (
                <div className="card p-3">
                  <button onClick={() => setShowQuiet((v) => !v)} className="flex w-full items-center justify-between text-left" aria-expanded={showQuiet}>
                    <span className="text-[13px] text-ink-2">
                      <b className="font-semibold text-ink">{otherQuiet.length} not mentioned</b> · {otherQuiet.slice(0, 4).map((d) => d.label).join(", ")}
                      {otherQuiet.length > 4 ? "…" : ""}
                    </span>
                    <ChevronDown size={16} className={`text-muted transition ${showQuiet ? "rotate-180" : ""}`} />
                  </button>
                  {showQuiet && (
                    <ul className="fade-in mt-3 grid gap-1.5 sm:grid-cols-2">
                      {otherQuiet.map((d) => (
                        <li key={d.key} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[13px]">
                          <span className={`h-1.5 w-1.5 rounded-full ${STATUS_META[d.status].dot}`} />
                          <span className="font-medium">{d.label}</span>
                          {d.module && (
                            <Tag tone="brand">
                              <Sparkles size={10} /> new
                            </Tag>
                          )}
                          <span className="ml-auto text-[11px] text-muted">{STATUS_META[d.status].label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          {(context.length > 0 || closed.length > 0) && (
            <details className="card group p-3">
              <summary className="flex list-none items-center justify-between text-[13px] font-semibold text-ink-2">
                Context & not applicable ({context.length + (closed.length ? 1 : 0)})
                <ChevronDown size={16} className="text-muted transition group-open:rotate-180" />
              </summary>
              <ul className="mt-3 flex flex-col gap-1.5">
                {context.map((r) => (
                  <RecordRow key={r.id} r={r} hovered={hovered} onHover={onHover} onInspect={onInspect} />
                ))}
              </ul>
              {closed.length > 0 && (
                <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-muted">
                  <b className="font-semibold text-ink-2">Not needed:</b> {closed.map((d) => d.label).join(", ")}. {closed[0].note}
                </p>
              )}
            </details>
          )}
        </>
      )}
    </div>
  );
}
