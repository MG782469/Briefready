import { NextResponse } from "next/server";
import { z } from "zod";
import { analyze, type Provider } from "@/lib/engine/pipeline";
import { getProvider } from "@/lib/server/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Development-only recorder for the benchmark (eval/record.ts). Runs one golden case through the
 * live pipeline and returns every provider call (prompt + raw answer) so the evaluation can be
 * replayed offline and in CI. Disabled in production builds: it echoes prompts back.
 */
const usage = (p: Provider) => p.lastUsage;

const Body = z.object({ messages: z.array(z.string().min(1)).min(1).max(8) });

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "not found" }, { status: 404 });
  const p = getProvider();
  if (!p) return NextResponse.json({ error: "no provider configured" }, { status: 503 });
  const { messages } = Body.parse(await req.json());
  const calls: Record<string, unknown>[] = [];
  const rec: Provider = {
    name: p.name,
    model: p.model,
    async complete(purpose, system, user, signal) {
      const t0 = Date.now();
      p.lastUsage = null;
      try {
        const response = await p.complete(purpose, system, user, signal);
        rec.model = p.model;
        const u = usage(p);
        rec.lastUsage = u;
        calls.push({ purpose, ok: true, ms: Date.now() - t0, model: p.model, tokensIn: u?.input, tokensOut: u?.output, user, response });
        return response;
      } catch (e) {
        rec.model = p.model;
        calls.push({ purpose, ok: false, ms: Date.now() - t0, model: p.model, user, error: e instanceof Error ? e.message.slice(0, 200) : String(e) });
        throw e;
      }
    },
  };
  const a = await analyze({ messages: messages.map((text) => ({ text })), provider: rec, mode: "ai" });
  return NextResponse.json({
    provider: p.name,
    calls,
    live: {
      mode: a.meta.mode,
      complete: a.meta.analysisComplete,
      totalMs: a.meta.timings.total,
      calls: a.meta.calls,
      degradedReason: a.meta.degradedReason,
      rejections: a.meta.gateRejections,
    },
  });
}
