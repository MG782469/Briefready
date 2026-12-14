import type { Metadata } from "next";
import Link from "next/link";
import report from "../../../eval/report.json";
import { ArrowRight, Info, Layers, Shield, Zap } from "@/components/icons";
import { Logo } from "@/components/ui";
import { VERSIONS } from "@/lib/engine/types";
import { liveStats } from "@/lib/server/telemetry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Diagnostics · BriefReady", description: "Measured precision, recall, abstention, latency and the ablation study." };

type M = {
  briefs: number;
  claims: number;
  confirmedOut: number;
  precision: number | null;
  recall: number | null;
  abstention: number | null;
  missingRecall: number | null;
  unsupported: number;
  p50ms: number | null;
  p95ms: number | null;
  callsPerReview: number;
  tokensPerReview: number | null;
  incomplete: number;
};
type Sys = { label: string; all: M; tune: M; heldout: M; byCategory: Record<string, M>; byLang: Record<string, M> };

const R = report as unknown as {
  generatedAt: string;
  versions: typeof VERSIONS;
  dataset: { cases: number; recorded: number; heldout: number; claims: number; reviewed: number };
  recordedWindow: { from: string; to: string } | null;
  models: Record<string, number>;
  systems: Record<"A" | "B" | "C" | "R", Sys>;
  live: { reviews: number; p50ms: number | null; p95ms: number | null; extractP50ms: number | null; verifyP50ms: number | null; callsPerReview: number | null; recoveryRate: number | null; fallbackRate: number | null; attempts: number; rejectionReasons: { reason: string; count: number }[] };
  failures: { id: string; kind: string; key: string; quote: string; value: string | null }[];
  updates?: {
    dataset: { threads: number; goldUpdates: number; traps: number; recorded: number; heldout: number; reviewed: number };
    C: { all: U; heldout: U };
    R: { all: U; heldout: U; byLang: Record<string, U> };
    errorsC: { id: string; kind: string; key: string; detail: string }[];
    errorsR: { id: string; kind: string; key: string; detail: string }[];
  };
  multilingual?: {
    dataset: { cases: number; byLang: Record<string, number>; claims: number; heldout: number; recorded: number; reviewed: number };
    C: { all: M; heldout: M; byLang: Record<string, M> } | null;
    R: { all: M; heldout: M; byLang: Record<string, M> };
    errorsC: { id: string; kind: string; key: string; quote: string }[];
    wrongR: { id: string; kind: string; key: string; quote: string }[];
  };
  blind?: {
    dataset: { cases: number; claims: number; recorded: number; reviewed: number };
    firstRun: { commit: string; precision: number | null; recall: number | null; unsupported: number; missingRecall: number | null; confirmedOut: number; bugs: string[] } | null;
    C: M | null;
    R: M;
    errorsC: { id: string; kind: string; key: string; quote: string }[];
  };
  blind2?: {
    dataset: { cases: number; claims: number; recorded: number; reviewed: number };
    C: M | null;
    R: M;
    errorsC: { id: string; kind: string; key: string; quote: string }[];
  };
};
type U = { threads: number; goldUpdates: number; proposals: number; precision: number | null; recall: number | null; silent: number; appliedOk: number; blocked: number; trapThreads: number; trapsClean: number };
const updRow = (label: string, m: U) => [label, m.threads, m.goldUpdates, m.proposals, pct(m.precision), pct(m.recall), m.silent, m.appliedOk, m.blocked, `${m.trapsClean} of ${m.trapThreads}`];
const UPD_HEAD = ["", "Threads", "Gold updates", "Proposals", "Precision", "Recall", "Silent overwrites", "Applied correctly", "Blocked", "Traps clean"];

const pct = (x: number | null) => (x === null ? "n/a" : `${x}%`);
const sec = (ms: number | null) => (ms === null ? "n/a" : `${(ms / 1000).toFixed(1)} s`);
const CAT: Record<string, string> = {
  explicit: "Explicit English",
  vague: "Vague / incomplete",
  hinglish: "Hinglish & Hindi",
  negation: "Negation / exclusions",
  optional: "Optional / conditional",
  past_example: "Past context / examples",
  conflict: "Conflicts & replies",
  adversarial: "Injection / adversarial / Unicode",
};
const LANG: Record<string, string> = { en: "English", hinglish: "Hinglish", hi: "Hindi (Devanagari)", mr: "Marathi", ta: "Tamil" };

function Tile({ label, value, hint, tone = "ink" }: { label: string; value: string; hint: string; tone?: "ok" | "warn" | "bad" | "ink" }) {
  const c = { ok: "text-ok", warn: "text-warn", bad: "text-bad", ink: "text-ink" }[tone];
  return (
    <div className="bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${c}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl ring-1 ring-line">
      <table className="w-full min-w-[640px] border-collapse bg-white text-sm">
        <thead>
          <tr className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2 ${j === 0 ? "font-medium text-ink" : "tabular-nums text-ink-2"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const metricRow = (label: string, m: M) => [label, m.briefs, m.claims, m.confirmedOut, pct(m.precision), pct(m.recall), pct(m.abstention), pct(m.missingRecall), m.unsupported];
const METRIC_HEAD = ["", "Briefs", "Gold claims", "Confirmed out", "Precision", "Recall", "Abstention", "Missing recall", "Unsupported"];

export default function Diagnostics() {
  const C = R.systems.C;
  const live = liveStats();
  const tone = (x: number | null, good: number, ok: number) => (x === null ? "ink" : x >= good ? "ok" : x >= ok ? "warn" : "bad");
  return (
    <main className="min-h-screen pb-16">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-5">
          <Link href="/" className="rounded-lg">
            <Logo />
          </Link>
          <span className="h-6 w-px bg-line" />
          <span className="text-sm font-semibold">Diagnostics</span>
          <Link href="/" className="ml-auto inline-flex items-center gap-1 rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">
            Try it <ArrowRight size={14} />
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 pt-8">
        <h1 className="text-3xl font-bold tracking-tight">Measured, not claimed</h1>
        <p className="mt-2 max-w-3xl text-ink-2">
          BriefReady is scored on a labelled set of {R.dataset.cases} client requests ({R.dataset.claims} claims that should be Confirmed). The live model&apos;s answers were recorded
          once and replayed through the current code, so these numbers are reproducible with <code className="rounded bg-slate-100 px-1 text-[13px]">npm run eval</code>.
        </p>
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-warn-soft px-3.5 py-2 text-[13px] text-ink-2 ring-1 ring-warn/20">
          <Info size={15} className="mt-0.5 shrink-0 text-warn" />
          <span>
            Labels: {R.dataset.reviewed} of {R.dataset.cases} human-reviewed so far; inputs and labels were drafted with AI help. {R.dataset.cases} briefs are a workable test, not proof of
            general reliability. Precision is never shown without recall and abstention.
          </span>
        </p>

        <h2 className="mt-10 flex items-center gap-2 text-lg font-bold">
          <Shield size={18} className="text-brand" /> Full system on the golden set
        </h2>
        <div className="card mt-3 grid grid-cols-2 gap-px overflow-hidden bg-line p-0 md:grid-cols-4">
          <Tile label="Confirmed precision" value={pct(C.all.precision)} hint={`target ≥ 98% · ${C.all.confirmedOut} items confirmed`} tone={tone(C.all.precision, 98, 90)} />
          <Tile label="Explicit recall" value={pct(C.all.recall)} hint="target ≥ 95% · gold claims confirmed" tone={tone(C.all.recall, 95, 75)} />
          <Tile label="Abstention" value={pct(C.all.abstention)} hint="withheld as Unclear or not analysed" tone={C.all.abstention === null ? "ink" : C.all.abstention <= 5 ? "ok" : C.all.abstention <= 20 ? "warn" : "bad"} />
          <Tile label="Missing recall" value={pct(C.all.missingRecall)} hint="unmentioned decisions marked Missing" tone={tone(C.all.missingRecall, 95, 85)} />
          <Tile label="Latency p50 / p95" value={`${sec(R.live.p50ms)} / ${sec(R.live.p95ms)}`} hint="server time, live runs · target p95 ≤ 8 s" tone={R.live.p95ms !== null && R.live.p95ms <= 8000 ? "ok" : "warn"} />
          <Tile label="AI calls per review" value={String(R.live.callsPerReview ?? "n/a")} hint="hard budget: 3 calls, 15 s" />
          <Tile label="Fallback rate" value={pct(R.live.fallbackRate)} hint={`incomplete live attempts, of ${R.live.attempts}`} />
          <Tile label="Unsupported claims" value={String(C.all.unsupported)} hint="Confirmed without a verbatim quote" tone={C.all.unsupported === 0 ? "ok" : "bad"} />
        </div>

        <h2 className="mt-10 flex items-center gap-2 text-lg font-bold">
          <Layers size={18} className="text-brand" /> Ablation: what the Evidence Gate adds
        </h2>
        <p className="mt-1 text-sm text-muted">All AI systems read the same recorded model output; only the checks differ. A and B have no decision map, so Missing recall does not apply.</p>
        <div className="mt-3">
          <Table
            head={[...METRIC_HEAD.slice(0, -1).map((h, i) => (i === 0 ? "System" : h)), "Unsupported", "Tokens / review"]}
            rows={(["A", "B", "C", "R"] as const).map((k) => [...metricRow(R.systems[k].label, R.systems[k].all), R.systems[k].all.tokensPerReview ?? "n/a"])}
          />
        </div>

        <h2 className="mt-10 text-lg font-bold">Held-out vs tuning split</h2>
        <p className="mt-1 text-sm text-muted">Held-out cases ({R.dataset.heldout}) are never used to tune prompts, lexicons or the Gate.</p>
        <div className="mt-3">
          <Table head={METRIC_HEAD} rows={[metricRow("Tuning", C.tune), metricRow("Held-out", C.heldout)]} />
        </div>

        <h2 className="mt-10 text-lg font-bold">By category</h2>
        <div className="mt-3">
          <Table head={METRIC_HEAD} rows={Object.entries(C.byCategory).map(([k, m]) => metricRow(CAT[k] ?? k, m))} />
        </div>

        <h2 className="mt-10 text-lg font-bold">By language</h2>
        <div className="mt-3">
          <Table head={METRIC_HEAD} rows={Object.entries(C.byLang).map(([k, m]) => metricRow(LANG[k] ?? k, m))} />
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="card p-5">
            <h2 className="font-bold">Gate rejections (benchmark runs)</h2>
            <p className="mt-1 text-sm text-muted">Model proposals the Gate refused outright.</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {R.live.rejectionReasons.length === 0 && <li className="text-muted">None.</li>}
              {R.live.rejectionReasons.map((r) => (
                <li key={r.reason} className="flex justify-between gap-3">
                  <span className="text-ink-2">{r.reason}</span>
                  <span className="font-semibold tabular-nums">{r.count}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">
              Stage latency p50: extraction {sec(R.live.extractP50ms)}, verification {sec(R.live.verifyP50ms)}. Recovery pass ran in {pct(R.live.recoveryRate)} of reviews.
            </p>
          </div>
          <div className="card p-5">
            <h2 className="flex items-center gap-2 font-bold">
              <Zap size={16} className="text-brand" /> This server, live
            </h2>
            <p className="mt-1 text-sm text-muted">Since {live.since.slice(0, 16).replace("T", " ")} UTC (resets on restart). Metadata only, never client text.</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              <li className="flex justify-between">
                <span className="text-ink-2">Reviews</span>
                <span className="font-semibold tabular-nums">{live.reviews}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-ink-2">Latency p50 / p95</span>
                <span className="font-semibold tabular-nums">
                  {sec(live.p50ms)} / {sec(live.p95ms)}
                </span>
              </li>
              <li className="flex justify-between">
                <span className="text-ink-2">AI calls per review</span>
                <span className="font-semibold tabular-nums">{live.callsPerReview ?? "n/a"}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-ink-2">Fallback rate</span>
                <span className="font-semibold tabular-nums">{pct(live.fallbackRate)}</span>
              </li>
              {Object.entries(live.outcomes).map(([k, v]) => (
                <li key={k} className="flex justify-between text-xs text-muted">
                  <span>{k.replace(/_/g, " ")}</span>
                  <span className="tabular-nums">{v}</span>
                </li>
              ))}
              {Object.entries(live.errors).map(([k, v]) => (
                <li key={k} className="flex justify-between text-xs text-bad">
                  <span>error: {k.replace(/_/g, " ")}</span>
                  <span className="tabular-nums">{v}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {R.updates && (
          <section id="updates" className="mt-10 scroll-mt-20">
            <h2 className="text-lg font-bold">Reply Loop 2.0: does it catch the client changing an answer?</h2>
            <p className="mt-1 text-sm text-muted">
              {R.updates.dataset.threads} reply threads, {R.updates.dataset.goldUpdates} labelled changes and {R.updates.dataset.traps} traps where nothing may be proposed (a plain second answer, an addition, the same
              value again, a past reference). Recorded live: {R.updates.dataset.recorded} of {R.updates.dataset.threads}. Labels reviewed by a human: {R.updates.dataset.reviewed} of {R.updates.dataset.threads}. A proposal never
              changes the brief until you apply it, so a silent overwrite must be 0.
            </p>
            <div className="mt-3">
              <Table
                head={UPD_HEAD}
                rows={[
                  ...(R.updates.dataset.recorded ? [updRow("Full system (recorded)", R.updates.C.all), updRow("Full system, held-out", R.updates.C.heldout)] : []),
                  updRow("Rules only (all threads)", R.updates.R.all),
                  updRow("Rules only, held-out", R.updates.R.heldout),
                  ...Object.entries(R.updates.R.byLang).map(([k, m]) => updRow(`Rules only · ${LANG[k] ?? k}`, m)),
                ]}
              />
            </div>
            {R.updates.C.all.blocked > 0 && (
              <p className="mt-2 text-xs text-muted">
                Blocked on the full system: the newer quote did not pass verification in the recording, so the update is shown but cannot be applied. Reported as measured.
              </p>
            )}
            {R.updates.errorsC.length + R.updates.errorsR.length > 0 && (
              <div className="mt-3">
                <Table head={["Thread", "System", "Kind", "Decision", "Detail"]} rows={[...R.updates.errorsC.map((e) => [e.id, "Full", e.kind.replace(/_/g, " "), e.key, e.detail]), ...R.updates.errorsR.map((e) => [e.id, "Rules", e.kind.replace(/_/g, " "), e.key, e.detail])]} />
              </div>
            )}
          </section>
        )}

        {R.multilingual && (
          <section id="multilingual" className="mt-10 scroll-mt-20">
            <h2 className="text-lg font-bold">Hindi, Marathi and Tamil: precision and recall by language</h2>
            <p className="mt-1 text-sm text-muted">
              {R.multilingual.dataset.cases} requests written in Devanagari and Tamil script ({Object.entries(R.multilingual.dataset.byLang).map(([l, n]) => `${n} ${LANG[l] ?? l}`).join(", ")}), {R.multilingual.dataset.claims} labelled claims,{" "}
              {R.multilingual.dataset.heldout} held out. Recorded live: {R.multilingual.dataset.recorded} of {R.multilingual.dataset.cases}. Labels reviewed by a human: {R.multilingual.dataset.reviewed} of{" "}
              {R.multilingual.dataset.cases}. The Marathi and Tamil text has not been checked by a native speaker yet, and the rules for these languages were written by the same author, so rules-only
              numbers here are not a blind test.
            </p>
            <div className="mt-3">
              <Table
                head={METRIC_HEAD}
                rows={[
                  ...(R.multilingual.C ? [metricRow("Full system (recorded)", R.multilingual.C.all), metricRow("Full system, held-out", R.multilingual.C.heldout), ...Object.entries(R.multilingual.C.byLang).map(([k, m]) => metricRow(`Full system · ${LANG[k] ?? k}`, m))] : []),
                  metricRow("Rules only (all)", R.multilingual.R.all),
                  metricRow("Rules only, held-out", R.multilingual.R.heldout),
                  ...Object.entries(R.multilingual.R.byLang).map(([k, m]) => metricRow(`Rules only · ${LANG[k] ?? k}`, m)),
                ]}
              />
            </div>
            {!R.multilingual.C && <p className="mt-2 text-xs text-muted">No live recordings for this set yet: only rules-only numbers are shown. They are not an estimate of the full system.</p>}
            {R.multilingual.errorsC.length + R.multilingual.wrongR.length > 0 && (
              <div className="mt-3">
                <Table head={["Case", "System", "Kind", "Decision", "Quote"]} rows={[...R.multilingual.errorsC.map((e) => [e.id, "Full", e.kind.replace(/_/g, " "), e.key, `“${e.quote}”`]), ...R.multilingual.wrongR.map((e) => [e.id, "Rules", e.kind.replace(/_/g, " "), e.key, `“${e.quote}”`])]} />
              </div>
            )}
          </section>
        )}

        {R.blind && (
          <section id="blind" className="mt-10 scroll-mt-20">
            <h2 className="text-lg font-bold">Blind test: 10 real client messages</h2>
            <p className="mt-1 text-sm text-muted">
              {R.blind.dataset.cases} messages from real client chats, anonymised by the team leader, {R.blind.dataset.claims} labelled claims. The labels were committed before the system was run on these
              messages. Recorded live: {R.blind.dataset.recorded} of {R.blind.dataset.cases}. Labels reviewed by a human: {R.blind.dataset.reviewed} of {R.blind.dataset.cases}.
            </p>
            {R.blind.firstRun && (
              <p className="mt-2 text-sm">
                <b>First run, before any fix (the blind number):</b> precision {pct(R.blind.firstRun.precision)}, recall {pct(R.blind.firstRun.recall)}, {R.blind.firstRun.unsupported} unsupported. It found{" "}
                {R.blind.firstRun.bugs.length} bugs, which were then fixed: {R.blind.firstRun.bugs.join("; ")}. The table below is after the fixes, so it is no longer blind.
              </p>
            )}
            <div className="mt-3">
              <Table head={METRIC_HEAD} rows={[...(R.blind.C ? [metricRow(R.blind.firstRun ? "Full system (after the fixes)" : "Full system (first run)", R.blind.C)] : []), metricRow("Rules only", R.blind.R)]} />
            </div>
            {R.blind.errorsC.length > 0 && (
              <div className="mt-3">
                <Table head={["Case", "System", "Kind", "Decision", "Quote"]} rows={R.blind.errorsC.map((e) => [e.id, "Full", e.kind.replace(/_/g, " "), e.key, `“${e.quote}”`])} />
              </div>
            )}
          </section>
        )}

        {R.blind2 && (
          <section id="blind-2" className="mt-10 scroll-mt-20">
            <h2 className="text-lg font-bold">Blind test 2: re-measured on 10 new real client messages</h2>
            <p className="mt-1 text-sm text-muted">
              {R.blind2.dataset.cases} new messages from real client chats, supplied after the fixes above were merged, {R.blind2.dataset.claims} labelled claims. Labels were committed before the first
              run, and this is that first run with nothing changed since: a blind number for the fixed system. Labels reviewed by a human: {R.blind2.dataset.reviewed} of {R.blind2.dataset.cases}.
            </p>
            <div className="mt-3">
              <Table head={METRIC_HEAD} rows={[...(R.blind2.C ? [metricRow("Full system (first run, blind)", R.blind2.C)] : []), metricRow("Rules only", R.blind2.R)]} />
            </div>
            {R.blind2.errorsC.length > 0 && (
              <div className="mt-3">
                <Table head={["Case", "System", "Kind", "Decision", "Quote"]} rows={R.blind2.errorsC.map((e) => [e.id, "Full", e.kind.replace(/_/g, " "), e.key, `“${e.quote}”`])} />
              </div>
            )}
          </section>
        )}

        <h2 className="mt-10 text-lg font-bold">Every error of the full system</h2>
        <p className="mt-1 text-sm text-muted">
          missed = not extracted · withheld = kept as Unclear · wrong_confirmed = confirmed but not in the labels · missing_not_reported = an unmentioned decision not marked Missing.
        </p>
        <div className="mt-3">
          <Table head={["Case", "Kind", "Decision", "Quote / value"]} rows={R.failures.map((f) => [f.id, f.kind.replace(/_/g, " "), f.key, `${f.quote ? `“${f.quote}”` : ""}${f.value ? ` → ${f.value}` : ""}`])} />
        </div>

        <p className="mt-10 font-mono text-[11px] text-muted">
          Report {R.generatedAt.slice(0, 16).replace("T", " ")} UTC · recorded{" "}
          {R.recordedWindow ? `${R.recordedWindow.from.slice(0, 10)}` : "n/a"} · models {Object.keys(R.models).join(", ") || "n/a"} · {R.versions.schema} · {R.versions.prompt} · {R.versions.gate} (running: {VERSIONS.gate})
        </p>
      </div>
    </main>
  );
}
