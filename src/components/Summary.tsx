"use client";
import { useEffect, useState } from "react";
import { CRITICAL_GROUPS } from "@/lib/engine/schema";
import type { Attestation } from "@/lib/attest";
import type { Analysis } from "@/lib/engine/types";
import { Alert, ArrowRight, Check, CheckCircle, Info, Layers, Shield, Sparkles, X } from "./icons";
import { Button, Meter, Spinner } from "./ui";

/** Readiness at a glance: verdict, coverage, clarity and the 8 critical groups. */
export function Summary({ a, onAsk, questions, attested }: { a: Analysis; onAsk: () => void; questions: number; attested?: Map<string, Attestation> }) {
  const r = a.readiness;
  // critical areas whose every open decision you confirmed elsewhere: closed by you, shown apart from the client's words
  const byYou = r.blockerGroups.filter((g) => {
    const open = a.decisions.filter((d) => d.applicability === "applicable" && d.group === g && !d.settled);
    return open.length > 0 && open.every((d) => attested?.has(d.key));
  });
  if (!r.complete) {
    return (
      <div className="card fade-in flex flex-wrap items-center gap-4 p-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Info size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Partial analysis: no readiness score</p>
          <p className="text-sm text-muted">The AI was unavailable, so decisions that were not detected by rules are marked “Not analysed” instead of Missing.</p>
        </div>
        {questions > 0 && (
          <Button variant="primary" onClick={onAsk}>
            Questions for the client <ArrowRight size={15} />
          </Button>
        )}
      </div>
    );
  }
  const stillOpen = r.blockers - byYou.length;
  const ready = r.readyToQuote || stillOpen === 0;
  const closed = r.totalGroups - stillOpen;
  return (
    <div className="card fade-in grid grid-cols-2 gap-px overflow-hidden bg-line p-0 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)]">
      <div className="col-span-2 flex items-center gap-3.5 bg-white p-4 lg:col-span-1">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${ready ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
          {ready ? <CheckCircle size={24} /> : <Alert size={24} />}
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Verdict</p>
          <p className="text-lg font-bold leading-tight tracking-tight">{ready ? "Ready to quote" : "Not ready to quote"}</p>
          <p className="text-[13px] text-muted" data-testid="verdict-detail">
            {r.readyToQuote
              ? "Every critical decision is settled by the client."
              : ready
                ? `Every critical area is settled; ${byYou.length} confirmed by you, not in the client's messages.`
                : `${stillOpen} of ${r.totalGroups} critical areas still open${byYou.length ? `; ${byYou.length} confirmed by you` : ""}`}
          </p>
        </div>
      </div>
      <Metric
        label="Coverage"
        value={r.coverage}
        tone="brand"
        help={`${r.mentionedWeight} of ${r.totalWeight} weighted decisions were mentioned at all`}
        caption="decisions mentioned"
      />
      <Metric
        label="Clarity"
        value={r.clarity}
        tone={r.clarity >= 80 ? "ok" : r.clarity >= 40 ? "warn" : "bad"}
        help={`${r.settledWeight} of ${r.totalWeight} weighted decisions are settled in the client's own words`}
        caption="decisions settled"
      />
      <div className="col-span-2 flex flex-col justify-between gap-2 bg-white p-4 lg:col-span-1">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Critical areas</p>
          <p className="text-xs font-semibold tabular-nums text-ink-2">
            {closed}/{r.totalGroups} settled
          </p>
        </div>
        <ul className="flex flex-wrap gap-1" aria-label="Critical decision groups">
          {allGroups(r.blockerGroups).map(([g, open]) => {
            const mine = open && byYou.includes(g);
            return (
              <li
                key={g}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${mine ? "bg-violet-50 text-violet-800 ring-1 ring-violet-200" : open ? "bg-bad-soft text-bad" : "bg-ok-soft text-ok"}`}
                title={mine ? "Confirmed by you, not in the client's messages" : open ? "Open: must be settled before quoting" : "Settled by the client"}
              >
                {open && !mine ? <X size={10} strokeWidth={3} /> : <Check size={10} strokeWidth={3} />}
                {g}
                {mine && <span className="text-[10px] font-semibold">(you)</span>}
              </li>
            );
          })}
        </ul>
        {questions > 0 && (
          <button onClick={onAsk} className="group mt-1 inline-flex items-center gap-1 self-start text-[13px] font-semibold text-brand">
            Ask the client {questions} question{questions === 1 ? "" : "s"}
            <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
    </div>
  );
}

function allGroups(open: string[]): [string, boolean][] {
  return (CRITICAL_GROUPS as string[]).map((g) => [g, open.includes(g)]);
}

function Metric({ label, value, tone, help, caption }: { label: string; value: number; tone: "ok" | "warn" | "bad" | "brand"; help: string; caption: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const color = { ok: "text-ok", warn: "text-warn", bad: "text-bad", brand: "text-ink" }[tone];
  return (
    <div className="flex flex-col justify-between gap-2 bg-white p-4" title={help}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={`text-2xl font-bold tabular-nums tracking-tight sm:text-3xl ${color}`}>
        {n}
        <span className="text-lg">%</span>
      </p>
      <div>
        <Meter value={value} tone={tone} />
        <p className="mt-1.5 text-xs text-muted">{caption}</p>
      </div>
    </div>
  );
}

const STEPS = [
  ["Masking phone, email & UPI", Shield, "rules"],
  ["AI proposes requirements", Sparkles, "extract"],
  ["Evidence Gate checks every quote", Layers, "gate"],
  ["Final verification & scoring", CheckCircle, "score"],
] as const;

export interface Progress {
  stages: Partial<Record<"rules" | "extract" | "gate" | "recover" | "verify" | "score", number>>;
  items: { key: string; value: string | null; state: "checking" | "verified" | "unclear"; quote: string }[];
}
export const EMPTY_PROGRESS: Progress = { stages: {}, items: [] };

/**
 * Shown while the request is analysed. Stages advance on the server's own progress events;
 * after the Gate, the records found so far appear: fast-path items are final ("verified"),
 * the rest say "checking" until verification ends. Nothing is labelled Confirmed here.
 */
export function Working({ rulesOnly, progress }: { rulesOnly: boolean; progress: Progress }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setS((Date.now() - t0) / 1000), 150);
    return () => clearInterval(id);
  }, [rulesOnly]);
  const st = progress.stages;
  const i = st.score !== undefined ? 4 : st.gate !== undefined ? 3 : st.rules !== undefined ? (rulesOnly ? 2 : 1) : 0;
  const items = progress.items;
  return (
    <div className="card fade-in p-5" role="status" aria-live="polite">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Building your brief…</p>
        <span className="font-mono text-xs tabular-nums text-muted">{s.toFixed(1)}s</span>
      </div>
      <ol className="mt-4 flex flex-col gap-3">
        {STEPS.map(([label, Icon], k) => {
          const state = k < i ? "done" : k === i ? "now" : "next";
          return (
            <li key={label} className="flex items-center gap-3 text-sm">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full transition ${state === "done" ? "bg-ok-soft text-ok" : state === "now" ? "bg-brand text-white shadow-glow" : "bg-slate-100 text-slate-400"}`}
              >
                {state === "done" ? <Check size={15} strokeWidth={3} /> : state === "now" ? <Spinner className="h-3.5 w-3.5" /> : <Icon size={15} />}
              </span>
              <span className={state === "next" ? "text-muted" : "font-medium text-ink"}>{label}</span>
            </li>
          );
        })}
      </ol>
      {items.length > 0 ? (
        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Found so far · {items.filter((x) => x.state === "checking").length} being verified
          </p>
          <ul className="mt-2 flex flex-col gap-1.5" data-testid="progress-items">
            {items.slice(0, 12).map((x, k) => (
              <li key={k} className="rise flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[13px]" style={{ animationDelay: `${k * 40}ms` }}>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${x.state === "verified" ? "bg-ok-soft text-ok" : x.state === "unclear" ? "bg-warn-soft text-warn" : "bg-slate-200 text-ink-2"}`}
                >
                  {x.state === "checking" ? <Spinner className="h-2.5 w-2.5" /> : x.state === "verified" ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                  {x.state === "verified" ? "verified" : x.state === "unclear" ? "needs a question" : "checking"}
                </span>
                <span className="truncate text-ink-2">&ldquo;{x.quote}&rdquo;</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-2" aria-hidden>
          {[0, 1, 2].map((k) => (
            <div key={k} className="h-14 animate-pulse rounded-xl bg-slate-100" style={{ animationDelay: `${k * 120}ms` }} />
          ))}
        </div>
      )}
      <p className="mt-3 text-center text-xs text-muted">Nothing unverified is ever shown as Confirmed. Vague words on the left are marked “checking” for now.</p>
    </div>
  );
}
