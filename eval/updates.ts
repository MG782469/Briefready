/**
 * Update-detection scoring (Round 3, Improvement 1). Deterministic: replays recordings.
 *
 *   precision  = proposals that match a gold update / all proposals (traps make this honest)
 *   recall     = gold updates proposed / all gold updates
 *   silent     = gold-update decisions that came out Confirmed BEFORE the freelancer applied
 *                anything (the old or the new value taken on its own). Must be 0.
 *   applied ok = detected updates that, after one click (applyUpdates), leave the decision with the
 *                new value Confirmed (replace / reinclude) or the dropped item out of the brief (remove)
 *   blocked    = proposals the Gate refused to make applicable (new quote failed verification)
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "../src/lib/engine/pipeline";
import { applyUpdates } from "../src/lib/engine/ledger";
import type { Analysis, Requirement, UpdateProposal } from "../src/lib/engine/types";
import { replayProvider, type Recording } from "./lib";
import { THREADS, type GoldUpdate, type ThreadCase } from "./threads";

const DIR = join(__dirname, "recordings");
export const threadRecording = (t: ThreadCase): Recording | null => {
  const f = join(DIR, `${t.recording ?? t.id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};

const keyOk = (gold: string, ...keys: (string | undefined)[]) => gold.split("|").some((k) => keys.includes(k));
const rx = (g: GoldUpdate) => new RegExp(g.match, "i");

function proposalMatches(g: GoldUpdate, p: UpdateProposal): boolean {
  if (p.kind !== g.kind) return false;
  if (!keyOk(g.key, p.decisionKey, p.recordKey, p.member?.toLowerCase())) {
    // set decisions: "transactions|features|booking" may name the member instead of the key
    if (!(p.member && rx(g).test(p.member))) return false;
  }
  const said = g.kind === "replace" ? p.to.text : `${p.member ?? ""} ${p.to.text} ${p.from.text}`;
  return rx(g).test(said);
}

/** The client's records for a gold update: same record key, and for a dropped / re-added item, that item. */
const goldRecs = (g: GoldUpdate, reqs: Requirement[]) =>
  reqs.filter((r) => r.active && r.provenance === "client" && keyOk(g.key, r.decisionKey) && (g.kind === "replace" || rx(g).test(String(r.value ?? ""))));

export interface ThreadScore {
  id: string;
  lang: string;
  split: string;
  gold: number;
  proposals: number;
  correct: number;
  detected: number;
  silent: number;
  appliedOk: number;
  blocked: number;
  falsePositives: { key: string; kind: string; to: string }[];
  missed: GoldUpdate[];
}

export function scoreThread(t: ThreadCase, a: Analysis): ThreadScore {
  const props = a.updates ?? [];
  const used = new Set<string>();
  let detected = 0;
  const missed: GoldUpdate[] = [];
  for (const g of t.updates) {
    const p = props.find((x) => !used.has(x.id) && proposalMatches(g, x));
    if (p) {
      used.add(p.id);
      detected++;
    } else missed.push(g);
  }
  // silent overwrite: the old and the new answer both exist, and one of them came out Confirmed
  // before the freelancer applied anything
  let silent = 0;
  for (const g of t.updates) {
    const recs = goldRecs(g, a.requirements);
    const msgs = new Set(recs.map((r) => r.evidence[0]?.messageId));
    if (msgs.size > 1 && recs.some((r) => r.status === "confirmed")) silent++;
  }
  // one click: apply every applicable proposal, then check the gold outcome
  const after = applyUpdates(a, props.filter((p) => p.applicable).map((p) => p.id));
  let appliedOk = 0;
  for (const g of t.updates) {
    const p = props.find((x) => used.has(x.id) && proposalMatches(g, x));
    if (!p || !p.applicable) continue;
    const recs = goldRecs(g, after.requirements);
    if (g.kind === "remove") {
      if (!recs.some((r) => r.status === "confirmed" && r.polarity === "include" && rx(g).test(`${r.value ?? ""}`))) appliedOk++;
    } else if (recs.some((r) => r.status === "confirmed" && r.appliedUpdate && rx(g).test(`${r.value ?? ""} ${p.to.text}`))) appliedOk++;
  }
  return {
    id: t.id,
    lang: t.lang,
    split: t.split,
    gold: t.updates.length,
    proposals: props.length,
    correct: used.size,
    detected,
    silent,
    appliedOk,
    blocked: props.filter((p) => !p.applicable).length,
    falsePositives: props.filter((p) => !used.has(p.id)).map((p) => ({ key: p.decisionKey, kind: p.kind, to: p.to.text })),
    missed,
  };
}

export interface UpdateMetrics {
  threads: number;
  goldUpdates: number;
  proposals: number;
  precision: number | null;
  recall: number | null;
  silent: number;
  appliedOk: number;
  blocked: number;
  trapThreads: number;
  trapsClean: number;
}

const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);

export function aggregateUpdates(s: ThreadScore[]): UpdateMetrics {
  const sum = (f: (x: ThreadScore) => number) => s.reduce((n, x) => n + f(x), 0);
  const traps = s.filter((x) => x.gold === 0);
  return {
    threads: s.length,
    goldUpdates: sum((x) => x.gold),
    proposals: sum((x) => x.proposals),
    precision: pct(sum((x) => x.correct), sum((x) => x.proposals)),
    recall: pct(sum((x) => x.detected), sum((x) => x.gold)),
    silent: sum((x) => x.silent),
    appliedOk: sum((x) => x.appliedOk),
    blocked: sum((x) => x.blocked),
    trapThreads: traps.length,
    trapsClean: traps.filter((x) => x.proposals === 0).length,
  };
}

/** Full system on the recorded threads, and rules-only on all 20. */
export async function runThreads() {
  const C: ThreadScore[] = [];
  const R: ThreadScore[] = [];
  for (const t of THREADS) {
    const rec = threadRecording(t);
    if (rec) {
      const a = await analyze({ messages: t.messages.map((text) => ({ text })), provider: replayProvider(rec), mode: "ai", recorded: true });
      C.push(scoreThread(t, a));
    }
    const r = await analyze({ messages: t.messages.map((text) => ({ text })), provider: null, mode: "rules" });
    R.push(scoreThread(t, r));
  }
  const slice = (s: ThreadScore[]) => ({
    all: aggregateUpdates(s),
    tune: aggregateUpdates(s.filter((x) => x.split === "tune")),
    heldout: aggregateUpdates(s.filter((x) => x.split === "heldout")),
    byLang: Object.fromEntries([...new Set(s.map((x) => x.lang))].map((l) => [l, aggregateUpdates(s.filter((x) => x.lang === l))])),
  });
  return {
    dataset: { threads: THREADS.length, goldUpdates: THREADS.reduce((n, t) => n + t.updates.length, 0), traps: THREADS.filter((t) => !t.updates.length).length, recorded: C.length, heldout: THREADS.filter((t) => t.split === "heldout").length, reviewed: THREADS.filter((t) => t.reviewed).length },
    C: slice(C),
    R: slice(R),
    errorsC: C.flatMap((x) => [...x.missed.map((m) => ({ id: x.id, kind: "missed", key: m.key, detail: `${m.kind} /${m.match}/` })), ...x.falsePositives.map((f) => ({ id: x.id, kind: "false_positive", key: f.key, detail: `${f.kind} → ${f.to}` })), ...(x.silent ? [{ id: x.id, kind: "silent_overwrite", key: "", detail: "" }] : [])]),
    errorsR: R.flatMap((x) => [...x.missed.map((m) => ({ id: x.id, kind: "missed", key: m.key, detail: `${m.kind} /${m.match}/` })), ...x.falsePositives.map((f) => ({ id: x.id, kind: "false_positive", key: f.key, detail: `${f.kind} → ${f.to}` }))]),
  };
}
