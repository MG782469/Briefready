/**
 * Benchmark + ablation report (plan 14.2 / 14.3 / 15). Deterministic: replays eval/recordings.
 *   npm run eval            -> eval/report.json + eval/REPORT.md
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VERSIONS } from "../src/lib/engine/types";
import { BLIND, BLIND2, BLIND_FIRST_RUN } from "./blind";
import { GOLDEN, type GoldCase } from "./golden";
import { MULTILINGUAL } from "./multilingual";
import { runThreads } from "./updates";
import { aggregate, quantile, scoreCase, systemA, systemB, systemC, systemR, type CaseScore, type Metrics, type Recording } from "./lib";

const DIR = join(__dirname, "recordings");
const load = (id: string): Recording | null => (existsSync(join(DIR, `${id}.json`)) ? JSON.parse(readFileSync(join(DIR, `${id}.json`), "utf8")) : null);

type SysKey = "A" | "B" | "C" | "R";
const LABEL: Record<SysKey, string> = {
  A: "A · plain LLM extraction",
  B: "B · + v1 Gate (exact span, binding)",
  C: "C · + Gate 2.0 (full system)",
  R: "R · rules-only (no AI)",
};

function slice(scores: CaseScore[]) {
  const by = (f: (s: CaseScore) => string) => {
    const out: Record<string, Metrics> = {};
    for (const k of [...new Set(scores.map(f))]) out[k] = aggregate(scores.filter((s) => f(s) === k));
    return out;
  };
  return { all: aggregate(scores), tune: aggregate(scores.filter((s) => s.split === "tune")), heldout: aggregate(scores.filter((s) => s.split === "heldout")), byCategory: by((s) => s.category), byLang: by((s) => s.lang) };
}

export async function buildReport() {
  const cases: GoldCase[] = GOLDEN;
  const recs = new Map(cases.map((g) => [g.id, load(g.id)]));
  const recorded = cases.filter((g) => recs.get(g.id));
  const scores: Record<SysKey, CaseScore[]> = { A: [], B: [], C: [], R: [] };
  for (const g of recorded) {
    const rec = recs.get(g.id)!;
    scores.A.push(scoreCase(g, systemA(g, rec)));
    scores.B.push(scoreCase(g, systemB(g, rec)));
    scores.C.push(scoreCase(g, await systemC(g, rec)));
  }
  for (const g of cases) scores.R.push(scoreCase(g, await systemR(g)));

  const updates = await runThreads();

  // multilingual set (Improvement 2): scored apart from the 60, by language
  const mlRecs = new Map(MULTILINGUAL.map((g) => [g.id, load(g.id)]));
  const mlC: CaseScore[] = [];
  const mlR: CaseScore[] = [];
  for (const g of MULTILINGUAL) {
    const rec = mlRecs.get(g.id);
    if (rec) mlC.push(scoreCase(g, await systemC(g, rec)));
    mlR.push(scoreCase(g, await systemR(g)));
  }
  const mlErrors = (sys: string, ss: CaseScore[]) =>
    ss.flatMap((s) => [
      ...s.outcomes.filter((o) => o.outcome !== "correct").map((o) => ({ sys, id: s.id, kind: o.outcome as string, key: o.claim.key, quote: o.claim.quote })),
      ...s.wrong.map((w) => ({ sys, id: s.id, kind: "wrong_confirmed", key: w.key, quote: w.spans?.[0]?.text ?? "(quote not in text)" })),
    ]);
  const multilingual = {
    dataset: {
      cases: MULTILINGUAL.length,
      byLang: Object.fromEntries(["hi", "mr", "ta"].map((l) => [l, MULTILINGUAL.filter((g) => g.lang === l).length])),
      claims: MULTILINGUAL.reduce((n, g) => n + g.confirmed.length, 0),
      heldout: MULTILINGUAL.filter((g) => g.split === "heldout").length,
      recorded: mlC.length,
      reviewed: MULTILINGUAL.filter((g) => g.reviewed).length,
    },
    C: mlC.length ? slice(mlC) : null,
    R: slice(mlR),
    errorsC: mlErrors("C", mlC),
    wrongR: mlErrors("R", mlR).filter((e) => e.kind === "wrong_confirmed"),
  };
  // blind set: 10 real client messages, labels written before the first run (eval/blind.ts)
  const blC: CaseScore[] = [];
  const blR: CaseScore[] = [];
  for (const g of BLIND) {
    const rec = load(g.id);
    if (rec) blC.push(scoreCase(g, await systemC(g, rec)));
    blR.push(scoreCase(g, await systemR(g)));
  }
  const blind = {
    dataset: { cases: BLIND.length, claims: BLIND.reduce((n, g) => n + g.confirmed.length, 0), recorded: blC.length, reviewed: BLIND.filter((g) => g.reviewed).length },
    firstRun: BLIND_FIRST_RUN,
    C: blC.length ? aggregate(blC) : null,
    R: aggregate(blR),
    errorsC: mlErrors("C", blC),
  };
  // blind set 2: 10 new real messages, measured once on the fixed system, no fix in between
  const b2C: CaseScore[] = [];
  const b2R: CaseScore[] = [];
  for (const g of BLIND2) {
    const rec = load(g.id);
    if (rec) b2C.push(scoreCase(g, await systemC(g, rec)));
    b2R.push(scoreCase(g, await systemR(g)));
  }
  const blind2 = {
    dataset: { cases: BLIND2.length, claims: BLIND2.reduce((n, g) => n + g.confirmed.length, 0), recorded: b2C.length, reviewed: BLIND2.filter((g) => g.reviewed).length },
    C: b2C.length ? aggregate(b2C) : null,
    R: aggregate(b2R),
    errorsC: mlErrors("C", b2C),
  };
  const all = [...recs.values()].filter((r): r is Recording => !!r);
  const attempts = all.flatMap((r) => r.attempts);
  const rejections = new Map<string, number>();
  for (const r of all) for (const x of r.live.rejections) rejections.set(x.reason, (rejections.get(x.reason) ?? 0) + x.count);
  const models = new Map<string, number>();
  for (const r of all) for (const c of r.calls.filter((c) => c.ok)) models.set(c.model, (models.get(c.model) ?? 0) + 1);
  const stageMs = (p: string) => all.flatMap((r) => r.calls.filter((c) => c.purpose === p && c.ok).map((c) => c.ms));

  const report = {
    generatedAt: new Date().toISOString(),
    versions: VERSIONS,
    dataset: { cases: cases.length, recorded: recorded.length, heldout: cases.filter((g) => g.split === "heldout").length, claims: cases.reduce((n, g) => n + g.confirmed.length, 0), reviewed: cases.filter((g) => g.reviewed).length },
    recordedWindow: all.length ? { from: all.map((r) => r.recordedAt).sort()[0], to: all.map((r) => r.recordedAt).sort().at(-1) } : null,
    models: Object.fromEntries(models),
    systems: Object.fromEntries((Object.keys(scores) as SysKey[]).map((k) => [k, { label: LABEL[k], ...slice(scores[k]) }])),
    live: {
      reviews: all.length,
      p50ms: quantile(all.map((r) => r.live.totalMs), 0.5),
      p95ms: quantile(all.map((r) => r.live.totalMs), 0.95),
      extractP50ms: quantile(stageMs("extract"), 0.5),
      verifyP50ms: quantile(stageMs("verify"), 0.5),
      callsPerReview: all.length ? Math.round((10 * all.reduce((n, r) => n + r.live.calls, 0)) / all.length) / 10 : null,
      recoveryRate: all.length ? Math.round((1000 * all.filter((r) => r.calls.some((c) => c.purpose === "recover")).length) / all.length) / 10 : null,
      fallbackRate: attempts.length ? Math.round((1000 * attempts.filter((a) => !a.complete).length) / attempts.length) / 10 : null,
      attempts: attempts.length,
      rejectionReasons: [...rejections].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count })),
    },
    updates,
    multilingual,
    blind,
    blind2,
    failures: scores.C.flatMap((s) => [
      ...s.outcomes.filter((o) => o.outcome !== "correct").map((o) => ({ id: s.id, kind: o.outcome, key: o.claim.key, quote: o.claim.quote, value: o.claim.value ?? null })),
      ...s.wrong.map((w) => ({ id: s.id, kind: "wrong_confirmed", key: w.key, quote: w.spans?.[0]?.text ?? "(quote not in text)", value: w.value, polarity: w.polarity, modality: w.modality })),
      ...s.missingMissed.map((k) => ({ id: s.id, kind: "missing_not_reported", key: k, quote: "", value: null })),
    ]),
  };
  return report;
}

const esc = (s: string) => s.replace(/\|/g, "\\|");
type UpdatesReport = Awaited<ReturnType<typeof runThreads>>;

function updatesMarkdown(u: UpdatesReport): string[] {
  const head = "| Slice | Threads | Gold updates | Proposals | Precision | Recall | Silent overwrites | Applied correctly | Blocked by the Gate | Traps clean |\n|---|---|---|---|---|---|---|---|---|---|";
  const row = (label: string, m: UpdatesReport["C"]["all"]) => `| ${label} | ${m.threads} | ${m.goldUpdates} | ${m.proposals} | ${f(m.precision)} | ${f(m.recall)} | ${m.silent} | ${m.appliedOk} | ${m.blocked} | ${m.trapsClean} of ${m.trapThreads} |`;
  return [
    "## Reply Loop 2.0: update detection on reply threads",
    "",
    `Dataset: ${u.dataset.threads} multi-message threads (eval/threads.ts), ${u.dataset.goldUpdates} labelled client updates, ${u.dataset.traps} trap threads where no update may be proposed, ${u.dataset.heldout} held out. Recorded live: ${u.dataset.recorded} of ${u.dataset.threads}. Labels reviewed by a human: ${u.dataset.reviewed} of ${u.dataset.threads}.`,
    "",
    "**Precision** = proposals that match a labelled update / all proposals. **Recall** = labelled updates proposed / all labelled updates. **Silent overwrites** = old and new answer both present and one of them Confirmed before the freelancer applied anything (must be 0). **Applied correctly** = after one click the new value is Confirmed (or the dropped item is out). **Blocked** = proposals whose new quote did not pass verification, so they cannot be applied yet.",
    "",
    head,
    ...(u.dataset.recorded ? [row("C · full system (recorded threads)", u.C.all), row("C · held-out", u.C.heldout)] : []),
    row("R · rules-only (all threads)", u.R.all),
    row("R · held-out", u.R.heldout),
    "",
    ...(u.C.all.blocked
      ? [`Blocked on C: the newer quote of ${u.C.all.blocked} proposal(s) did not pass verification in the recording, so the update is shown but cannot be applied. Reported as measured.`, ""]
      : []),
    "Rules-only by language: " + Object.entries(u.R.byLang).map(([l, m]) => `${l} ${f(m.precision)} / ${f(m.recall)}`).join(", ") + " (precision / recall).",
    "",
    "Not a blind test for Devanagari: th-11 and th-12 were written before the Hindi number, money and cue words were added (same session, same author).",
    "",
    "| Thread | System | Kind | Decision | Detail |",
    "|---|---|---|---|---|",
    ...u.errorsC.map((e) => `| ${e.id} | C | ${e.kind} | ${esc(e.key)} | ${esc(e.detail)} |`),
    ...u.errorsR.map((e) => `| ${e.id} | R | ${e.kind} | ${esc(e.key)} | ${esc(e.detail)} |`),
    "",
  ];
}

type MlReport = Awaited<ReturnType<typeof buildReport>>["multilingual"];
const LANG_NAME: Record<string, string> = { hi: "Hindi (Devanagari)", mr: "Marathi", ta: "Tamil" };

type BlindReport = Awaited<ReturnType<typeof buildReport>>["blind"];

function blindMarkdown(b: BlindReport, row: (label: string, x: Metrics) => string, head: string): string[] {
  const d = b.dataset;
  const fr = b.firstRun;
  return [
    "## Blind set: 10 real client messages",
    "",
    `Dataset: ${d.cases} messages the team leader supplied from real client chats, anonymised by them (eval/blind.ts); ${d.claims} gold-eligible claims. Recorded live: ${d.recorded} of ${d.cases}. Labels reviewed by a human: ${d.reviewed} of ${d.cases}.`,
    "",
    "The labels were committed before the system was ever run on these messages (see the git history).",
    ...(fr
      ? [
          "",
          `First run, before any fix (the blind number): precision ${f(fr.precision)}, recall ${f(fr.recall)}, unsupported ${fr.unsupported}, Missing recall ${f(fr.missingRecall)} (${fr.confirmedOut} confirmed lines, commit ${fr.commit}).`,
          `That run found ${fr.bugs.length} bugs, fixed in the next commit: ${fr.bugs.join("; ")}. The numbers below are after those fixes, so they are no longer blind.`,
        ]
      : []),
    "",
    head.replace("System", "Slice"),
    ...(b.C ? [row(fr ? "C · full system (after the fixes)" : "C · full system (first run)", b.C)] : []),
    row("R · rules-only", b.R),
    "",
    ...(b.errorsC.length ? ["| Case | System | Kind | Decision | Quote |", "|---|---|---|---|---|", ...b.errorsC.map((e) => `| ${e.id} | ${e.sys} | ${e.kind} | ${esc(e.key)} | "${esc(e.quote)}" |`), ""] : []),
  ];
}

type Blind2Report = Awaited<ReturnType<typeof buildReport>>["blind2"];

function blind2Markdown(b: Blind2Report, row: (label: string, x: Metrics) => string, head: string): string[] {
  const d = b.dataset;
  return [
    "## Blind set 2: re-measure on 10 new real client messages",
    "",
    `Dataset: ${d.cases} new messages from real client chats, supplied after the fixes from set 1 were merged; ${d.claims} gold-eligible claims. Recorded live: ${d.recorded} of ${d.cases}. Labels reviewed by a human: ${d.reviewed} of ${d.cases}.`,
    "",
    "The labels were committed before the first run, and this is that first run: nothing was changed between the run and this report, so it is a blind number for the fixed system.",
    "",
    head.replace("System", "Slice"),
    ...(b.C ? [row("C · full system (first run, blind)", b.C)] : []),
    row("R · rules-only", b.R),
    "",
    ...(b.errorsC.length ? ["| Case | System | Kind | Decision | Quote |", "|---|---|---|---|---|", ...b.errorsC.map((e) => `| ${e.id} | ${e.sys} | ${e.kind} | ${esc(e.key)} | "${esc(e.quote)}" |`), ""] : []),
  ];
}

function multilingualMarkdown(m: MlReport, row: (label: string, x: Metrics) => string, head: string): string[] {
  const d = m.dataset;
  return [
    "## Multilingual set: Hindi, Marathi, Tamil",
    "",
    `Dataset: ${d.cases} requests (eval/multilingual.ts): ${Object.entries(d.byLang).map(([l, n]) => `${n} ${LANG_NAME[l]}`).join(", ")}; ${d.claims} gold-eligible claims, ${d.heldout} held out. Recorded live: ${d.recorded} of ${d.cases}. Labels reviewed by a human: ${d.reviewed} of ${d.cases}.`,
    "",
    "Honesty notes: requests and labels were drafted with an AI coding assistant; the Marathi and Tamil text has not been checked by a native speaker yet. The rule lexicons for these languages were written by the same author shortly before these cases, so rules-only numbers here are not a blind test; the held-out rows are the fairer read.",
    "",
    head.replace("System", "Slice"),
    ...(m.C ? [row("C · full system (recorded)", m.C.all), row("C · held-out", m.C.heldout), ...Object.entries(m.C.byLang).map(([l, x]) => row(`C · ${LANG_NAME[l] ?? l}`, x))] : []),
    row("R · rules-only (all 30)", m.R.all),
    row("R · held-out", m.R.heldout),
    ...Object.entries(m.R.byLang).map(([l, x]) => row(`R · ${LANG_NAME[l] ?? l}`, x)),
    "",
    m.C ? "" : "The full system (C) has no recordings for this set yet, so only rules-only numbers are reported. They are not an estimate of C.",
    "",
    ...(m.wrongR.length || m.errorsC.length
      ? ["| Case | System | Kind | Decision | Quote |", "|---|---|---|---|---|", ...[...m.errorsC, ...m.wrongR].map((e) => `| ${e.id} | ${e.sys} | ${e.kind} | ${esc(e.key)} | "${esc(e.quote)}" |`), ""]
      : ["Rules-only confirmed nothing wrong on this set (every confirmed line matches a gold claim).", ""]),
  ];
}

const f = (x: number | null, unit = "%") => (x === null ? "n/a" : `${x}${unit}`);
const sec = (ms: number | null) => (ms === null ? "n/a" : `${(ms / 1000).toFixed(1)} s`);

export function markdown(r: Awaited<ReturnType<typeof buildReport>>): string {
  const S = r.systems as unknown as Record<SysKey, { label: string; all: Metrics; tune: Metrics; heldout: Metrics; byCategory: Record<string, Metrics>; byLang: Record<string, Metrics> }>;
  const row = (label: string, m: Metrics) => `| ${label} | ${m.briefs} | ${m.claims} | ${m.confirmedOut} | ${f(m.precision)} | ${f(m.recall)} | ${f(m.abstention)} | ${f(m.missingRecall)} | ${m.unsupported} |`;
  const head = "| System | Briefs | Gold claims | Confirmed output | Precision | Recall | Abstention | Missing recall | Unsupported |\n|---|---|---|---|---|---|---|---|---|";
  const lines = [
    "# BriefReady benchmark report",
    "",
    `Generated ${r.generatedAt.slice(0, 16).replace("T", " ")} UTC · ${r.versions.schema} · ${r.versions.prompt} · ${r.versions.gate}`,
    "",
    `Dataset: ${r.dataset.cases} briefs, ${r.dataset.claims} gold-eligible claims, ${r.dataset.heldout} held out. Recorded live: ${r.dataset.recorded} briefs` +
      (r.recordedWindow ? ` (${r.recordedWindow.from.slice(0, 16)} to ${r.recordedWindow.to!.slice(0, 16)} UTC)` : "") +
      `. Models answering: ${Object.entries(r.models).map(([m, n]) => `${m} (${n} calls)`).join(", ") || "none"}.`,
    "",
    `Labels reviewed by a human: ${r.dataset.reviewed} of ${r.dataset.cases}. Inputs and first-pass labels were drafted with AI help; reviewed cases were re-checked by one person (the author) against the client's text (docs/review/).${r.dataset.reviewed < r.dataset.cases ? " Treat the rest as provisional." : " A single reviewer is still a limit: a second, independent reviewer would make the labels stronger."}`,
    "",
    "Definitions (plan 14.2): **Precision** = correct Confirmed outputs / all Confirmed outputs (invented extras count against it; n/a when nothing is confirmed). **Recall** = gold claims confirmed correctly / all gold claims. **Abstention** = gold claims withheld (Unclear) or not analysed / all gold claims. **Missing recall** = unmentioned decisions reported Missing / all unmentioned decisions. **Unsupported** = Confirmed outputs whose quote is not in the client's text.",
    "",
    "## Ablation (all recorded briefs)",
    "",
    head,
    ...(["A", "B", "C"] as SysKey[]).map((k) => row(S[k].label, S[k].all)),
    row(S.R.label + " (all 60)", S.R.all),
    "",
    "A and B have no decision map, so Missing recall does not apply to them. All three AI systems read the same recorded model output; only the checks differ.",
    "",
    "## Full system (C): tuning vs held-out split",
    "",
    head,
    row("C · tune", S.C.tune),
    row("C · held-out", S.C.heldout),
    "",
    "## Full system (C) by category",
    "",
    head.replace("System", "Category"),
    ...Object.entries(S.C.byCategory).map(([k, m]) => row(k, m)),
    "",
    "## Full system (C) by language",
    "",
    head.replace("System", "Language"),
    ...Object.entries(S.C.byLang).map(([k, m]) => row(k, m)),
    "",
    "## Live run diagnostics",
    "",
    `| Reviews | p50 | p95 | Extract p50 | Verify p50 | Calls / review | Recovery rate | Fallback rate (attempts) |`,
    `|---|---|---|---|---|---|---|---|`,
    `| ${r.live.reviews} | ${sec(r.live.p50ms)} | ${sec(r.live.p95ms)} | ${sec(r.live.extractP50ms)} | ${sec(r.live.verifyP50ms)} | ${r.live.callsPerReview ?? "n/a"} | ${f(r.live.recoveryRate)} | ${f(r.live.fallbackRate)} of ${r.live.attempts} |`,
    "",
    `Gate rejections: ${r.live.rejectionReasons.map((x) => `${x.reason} (${x.count})`).join(", ") || "none"}.`,
    "",
    `Cost per review (tokens, in + out): A/B ${S.A.all.tokensPerReview ?? "n/a"}, C ${S.C.all.tokensPerReview ?? "n/a"}.`,
    "",
    "## Every error of the full system (C)",
    "",
    "| Case | Kind | Decision | Quote / value |",
    "|---|---|---|---|",
    ...r.failures.map((x) => `| ${x.id} | ${x.kind} | ${x.key} | ${x.quote ? `"${x.quote}"` : ""}${x.value ? ` → ${x.value}` : ""}${"polarity" in x && x.polarity === "exclude" ? " (exclude)" : ""}${"modality" in x && x.modality && x.modality !== "required" && x.modality !== "unknown" ? ` (${x.modality})` : ""} |`),
    "",
    ...updatesMarkdown(r.updates),
    ...multilingualMarkdown(r.multilingual, row, head),
    ...blindMarkdown(r.blind, row, head),
    ...blind2Markdown(r.blind2, row, head),
    "Scope: 60 briefs are a workable test, not proof of general reliability (plan 14.2).",
  ];
  return lines.join("\n") + "\n";
}

if (require.main === module) {
  buildReport().then((r) => {
    writeFileSync(join(__dirname, "report.json"), JSON.stringify(r, null, 1));
    writeFileSync(join(__dirname, "REPORT.md"), markdown(r));
    const S = r.systems as unknown as Record<SysKey, { label: string; all: Metrics; heldout: Metrics }>;
    for (const k of ["A", "B", "C", "R"] as SysKey[]) {
      const m = S[k].all;
      console.log(`${S[k].label.padEnd(40)} precision ${f(m.precision).padStart(6)}  recall ${f(m.recall).padStart(6)}  abstention ${f(m.abstention).padStart(6)}  missing ${f(m.missingRecall).padStart(6)}  (${m.briefs} briefs)`);
    }
    console.log(`failures of C: ${r.failures.length}`);
  });
}
