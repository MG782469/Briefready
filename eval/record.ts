/**
 * Records live provider outputs for the golden set and the reply threads (eval/threads.ts) through the running dev server
 * (POST /api/dev/record). Usage:  npm run dev  then  npm run eval:record [-- --force] [-- id ...]
 * Paced for free-tier rate limits. A case whose live review was incomplete is retried once after
 * a pause; every attempt is kept, so the fallback rate in the report stays honest.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BLIND, BLIND2 } from "./blind";
import { GOLDEN } from "./golden";
import { MULTILINGUAL } from "./multilingual";
import { THREADS } from "./threads";
import type { Recording } from "./lib";

const BASE = process.env.BRIEFREADY_URL ?? "http://localhost:3210";
const DIR = join(__dirname, "recordings");
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function once(messages: string[]) {
  // the dev server answers 500 while it recompiles; wait and try again (not a provider failure)
  for (let i = 0; ; i++) {
    const res = await fetch(`${BASE}/api/dev/record`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages }) });
    if (res.ok) return (await res.json()) as Omit<Recording, "id" | "recordedAt" | "attempts">;
    const body = (await res.text()).slice(0, 200);
    if (i >= 8) throw new Error(`HTTP ${res.status}: ${body}`);
    console.log(`  dev server answered ${res.status}; retrying in 15 s`);
    await sleep(15_000);
  }
}

async function main() {
  mkdirSync(DIR, { recursive: true });
  // threads that reuse a golden recording (th-01..th-04 -> cf-01..cf-04) are recorded once, as the golden case
  const cases = [...GOLDEN.map((g) => ({ id: g.id, messages: g.messages })), ...THREADS.filter((t) => !t.recording).map((t) => ({ id: t.id, messages: t.messages })), ...MULTILINGUAL.map((g) => ({ id: g.id, messages: g.messages })), ...BLIND.map((g) => ({ id: g.id, messages: g.messages })), ...BLIND2.map((g) => ({ id: g.id, messages: g.messages }))];
  const todo = cases.filter((g) => (only.length ? only.includes(g.id) : true)).filter((g) => force || !existsSync(join(DIR, `${g.id}.json`)));
  console.log(`recording ${todo.length} case(s) against ${BASE}`);
  for (const g of todo) {
    const file = join(DIR, `${g.id}.json`);
    const prev: Recording | null = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
    const attempts: Recording["attempts"] = prev?.attempts ?? [];
    let r = await once(g.messages);
    attempts.push({ at: new Date().toISOString(), complete: r.live.complete, degradedReason: r.live.degradedReason });
    if (!r.live.complete) {
      console.log(`  ${g.id}: incomplete (${r.live.degradedReason}); retrying in 40 s`);
      await sleep(40_000);
      r = await once(g.messages);
      attempts.push({ at: new Date().toISOString(), complete: r.live.complete, degradedReason: r.live.degradedReason });
    }
    const out: Recording = { id: g.id, recordedAt: new Date().toISOString(), ...r, attempts };
    writeFileSync(file, JSON.stringify(out, null, 1));
    console.log(`  ${g.id}: ${r.live.complete ? "ok" : "INCOMPLETE"} ${r.live.totalMs} ms, ${r.live.calls} call(s), model ${r.calls.find((c) => c.ok)?.model ?? "-"}`);
    await sleep(Number(process.env.RECORD_PACE_MS ?? 6000));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
