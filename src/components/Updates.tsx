"use client";
import { useState } from "react";
import { SECTION_TITLE } from "@/lib/engine/composer";
import type { UpdateProposal } from "@/lib/engine/types";
import { diffVersions, versionsToText, type BriefVersion, type DiffEvent } from "@/lib/engine/versions";
import { Alert, ArrowRight, Check, ChevronDown, Clock, Copy, Quote, Refresh } from "./icons";
import { Button, Tag, toast, useCopy } from "./ui";

const KIND_LABEL: Record<UpdateProposal["kind"], string> = { replace: "changed", remove: "removed", reinclude: "asked for again" };

/** One client update: the old answer and the new one side by side, applied only by a click. */
function UpdateCard({ u, onApply, onUndo }: { u: UpdateProposal; onApply: (id: string) => void; onUndo: (id: string) => void }) {
  return (
    <li className={`rounded-xl border p-3 ${u.applied ? "border-ok/30 bg-ok-soft/40" : u.applicable ? "border-brand/25 bg-white" : "border-warn/30 bg-warn-soft/40"}`} data-testid="update-card">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] font-semibold">{u.to.text.replace(/^No /, "")}</span>
        <Tag tone={u.applied ? "ok" : "brand"}>{u.applied ? "applied by you" : `client ${KIND_LABEL[u.kind]} it`}</Tag>
        <span className="text-[11px] text-muted">
          cue <span className="mark mark-brand cursor-default px-1 font-semibold">{u.cue.text}</span> in {u.cue.messageId}
        </span>
      </div>
      <div className="mt-2 grid items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr]">
        <Side label={`${u.from.quote.messageId} said`} quote={u.from.quote.text} value={u.from.text} old={!!u.applied} />
        <span className="flex items-center justify-center text-muted" aria-hidden>
          <ArrowRight size={16} className="rotate-90 sm:rotate-0" />
        </span>
        <Side label={`${u.to.quote.messageId} says`} quote={u.to.quote.text} value={u.to.text} />
      </div>
      {u.chain.length > 2 && (
        <p className="mt-2 text-[12px] text-muted">
          History: {u.chain.map((c) => `${c.text} (${c.messageId})`).join(" → ")}
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {u.applied ? (
          <>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-ok">
              <Check size={12} strokeWidth={3} /> In the brief. The old answer is kept in Versions.
            </span>
            <Button size="sm" variant="ghost" onClick={() => onUndo(u.id)}>
              Undo
            </Button>
          </>
        ) : u.applicable ? (
          <>
            <Button size="sm" variant="primary" onClick={() => onApply(u.id)}>
              <Check size={14} /> Apply update
            </Button>
            <span className="text-[12px] text-muted">Nothing changes until you apply it.</span>
          </>
        ) : (
          <span className="flex items-start gap-1.5 text-[12px] text-warn">
            <Alert size={13} className="mt-0.5 shrink-0" /> {u.blockedReason}
          </span>
        )}
      </div>
    </li>
  );
}

function Side({ label, quote, value, old }: { label: string; quote: string; value: string; old?: boolean }) {
  return (
    <div className={`rounded-lg bg-white px-2.5 py-2 shadow-card ring-1 ring-line ${old ? "opacity-60" : ""}`}>
      <p className="font-mono text-[10px] text-muted">{label}</p>
      <p className="mt-0.5 flex items-start gap-1 font-mono text-[12px] text-ink-2">
        <Quote size={10} className="mt-1 shrink-0 text-muted" />“{quote}”
      </p>
      <p className={`mt-1 text-sm font-semibold ${old ? "line-through decoration-slate-400" : ""}`}>{value}</p>
    </div>
  );
}

export function ClientUpdates({ updates, onApply, onUndo }: { updates: UpdateProposal[]; onApply: (id: string) => void; onUndo: (id: string) => void }) {
  if (!updates.length) return null;
  const pending = updates.filter((u) => u.applicable && !u.applied).length;
  return (
    <section className="card overflow-hidden" aria-label="Client updates">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/15 bg-brand-soft/60 px-4 py-2.5">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-brand">
          <Refresh size={15} /> The client changed {updates.length === 1 ? "an answer" : `${updates.length} answers`}
        </p>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-brand/80">{pending ? `${pending} waiting for you` : "all handled"}</span>
      </div>
      <ul className="flex flex-col gap-2 p-3">
        {updates.map((u) => (
          <UpdateCard key={u.id} u={u} onApply={onApply} onUndo={onUndo} />
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- versions

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const label = (t: string) => t.split(" — ")[0];

function EventRow({ e }: { e: DiffEvent }) {
  const who = e.who === "you" ? <Tag tone="brand">by you</Tag> : null;
  const receipt = e.quote && e.who === "client" && (
    <span className="ml-1 font-mono text-[11px] text-muted">
      “{e.quote}” {e.messageId}
    </span>
  );
  if (e.kind === "changed")
    return (
      <li className="text-[13px]">
        <span className="font-semibold text-brand">Changed</span> <span className="text-muted line-through decoration-slate-300">{e.from}</span> → <b className="font-semibold">{e.text}</b> {who}
        {receipt}
        {e.update && (
          <span className="block text-[12px] text-muted">
            Client update (“{e.update.cue}”), applied by you. Was {e.update.fromMessageId}: “{e.update.fromQuote}”.
          </span>
        )}
      </li>
    );
  if (e.kind === "added")
    return (
      <li className="text-[13px]">
        <span className="font-semibold text-ok">Added</span> {e.text} {who}
        {receipt}
      </li>
    );
  if (e.kind === "removed")
    return (
      <li className="text-[13px]">
        <span className="font-semibold text-bad">No longer in the brief</span> <span className="line-through decoration-slate-300">{e.text}</span> {who}
      </li>
    );
  if (e.kind === "moved")
    return (
      <li className="text-[13px]">
        <span className="font-semibold text-violet-700">Moved</span> {e.text}: {SECTION_TITLE[e.fromSection!].split(" (")[0]} → {SECTION_TITLE[e.section!].split(" (")[0]}
      </li>
    );
  return null;
}

function Delta({ now, before, label: l, invert }: { now: number; before?: number; label: string; invert?: boolean }) {
  const d = before === undefined ? 0 : now - before;
  const good = invert ? d < 0 : d > 0;
  return (
    <span className="tabular-nums">
      {l} <b className="font-semibold text-ink">{now}{l === "Blockers" ? "" : "%"}</b>
      {d !== 0 && <span className={good ? "text-ok" : "text-bad"}> ({d > 0 ? "+" : ""}{d})</span>}
    </span>
  );
}

export function VersionsPanel({ versions }: { versions: BriefVersion[] }) {
  const copy = useCopy();
  const [openMsg, setOpenMsg] = useState<number | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[13px] text-ink-2">Every client message makes a new version of the brief. Older versions stay as they were.</p>
        <Button size="sm" onClick={async () => (await copy(versionsToText(versions))) && toast("Change log copied")}>
          <Copy size={14} /> Copy change log
        </Button>
      </div>
      <ol className="flex flex-col gap-3">
        {[...versions].reverse().map((v) => {
          const prev = versions.find((x) => x.n === v.n - 1);
          const events = prev ? diffVersions(prev.items.length ? prev.items : null, v.items) : [];
          const main = events.filter((e) => e.kind !== "settled" && e.kind !== "opened");
          const settled = events.filter((e) => e.kind === "settled").map((e) => label(e.text));
          const opened = events.filter((e) => e.kind === "opened").map((e) => label(e.text));
          const current = v.n === versions[versions.length - 1].n;
          return (
            <li key={v.n} className="card p-4" data-testid={`version-${v.n}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-ink px-2 py-0.5 font-mono text-[12px] font-bold text-white">v{v.n}</span>
                {current && <Tag tone="brand">current</Tag>}
                <span className="flex items-center gap-1 text-[12px] text-muted">
                  <Clock size={12} /> {when(v.at)}
                </span>
                <span className="ml-auto flex flex-wrap gap-x-3 text-[12px] text-ink-2">
                  <Delta label="Coverage" now={v.readiness.coverage} before={prev?.readiness.coverage} />
                  <Delta label="Clarity" now={v.readiness.clarity} before={prev?.readiness.clarity} />
                  <Delta label="Blockers" now={v.readiness.blockers} before={prev?.readiness.blockers} invert />
                </span>
              </div>
              <button className="mt-2 block w-full text-left" onClick={() => setOpenMsg(openMsg === v.n ? null : v.n)} aria-expanded={openMsg === v.n}>
                <span className="text-[12px] font-medium text-muted">
                  {v.n === 1 ? "From the client's request" : "Caused by the client's reply"} <span className="font-mono">{v.messageId}</span>
                  <ChevronDown size={12} className={`ml-1 inline transition ${openMsg === v.n ? "rotate-180" : ""}`} />
                </span>
                <span className={`chat-bubble mt-1 block whitespace-pre-wrap break-words bg-[#f4f2ee] px-3 py-2 text-[13.5px] text-ink ${openMsg === v.n ? "" : "line-clamp-2"}`}>{v.message}</span>
              </button>
              {v.n === 1 ? (
                <p className="mt-2 text-[13px] text-ink-2">
                  First brief: {v.items.filter((i) => i.section === "deliverables").length} deliverables, {v.items.filter((i) => i.section === "out").length} out of scope, {v.items.filter((i) => i.section === "tbc").length} to be confirmed.
                </p>
              ) : !prev?.items.length ? (
                <p className="mt-2 text-[13px] text-muted">The earlier version was not saved in this browser, so there is no diff for this one.</p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {main.map((e, i) => (
                    <EventRow key={i} e={e} />
                  ))}
                  {settled.length > 0 && (
                    <li className="text-[13px]">
                      <span className="font-semibold text-ok">No longer open</span> {settled.join(", ")}
                    </li>
                  )}
                  {opened.length > 0 && (
                    <li className="text-[13px]">
                      <span className="font-semibold text-warn">Newly open</span> {opened.join(", ")}
                    </li>
                  )}
                  {!events.length && <li className="text-[13px] text-muted">No change to the brief.</li>}
                </ul>
              )}
              {v.applied.length > 0 && (
                <p className="mt-2 rounded-lg bg-ok-soft/60 px-2.5 py-1.5 text-[12px] text-ok">
                  You applied: {v.applied.map((a) => `${a.text} (${when(a.at)})`).join("; ")}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
