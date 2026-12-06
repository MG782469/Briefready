import { NextResponse } from "next/server";
import { z } from "zod";
import { analyze, type PipelineEvent } from "@/lib/engine/pipeline";
import { fixtureKey, fixtureProvider, hasFixture } from "@/lib/engine/samples";
import type { Analysis } from "@/lib/engine/types";
import { getProvider } from "@/lib/server/provider";
import { cache, take } from "@/lib/server/ratelimit";
import { recordError, recordReview, type ReviewEvent } from "@/lib/server/telemetry";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

const MAX_CHARS = 6000;

const Body = z.object({
  messages: z.array(z.string().trim().min(1)).min(1).max(8),
  mode: z.enum(["ai", "rules"]).default("ai"),
  analysisId: z.string().max(64).optional(),
});
type BodyT = z.infer<typeof Body>;

/**
 * POST /api/analyze. Request text is never logged or stored (only the public sample texts are
 * cached). With `accept: application/x-ndjson` the response streams progress events (stage
 * timings, then the gated items with "checking" / "verified" states) and ends with the result.
 */
export async function POST(req: Request) {
  let body: BodyT;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Paste at least one client message." }, { status: 400 });
  }
  const total = body.messages.reduce((s, m) => s + m.length, 0);
  if (total > MAX_CHARS) {
    return NextResponse.json({ error: `Too long: ${total} characters. The limit is ${MAX_CHARS}; trim the thread to the relevant part.` }, { status: 413 });
  }
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const requestId = body.analysisId ?? Math.random().toString(36).slice(2);

  if (!(req.headers.get("accept") ?? "").includes("application/x-ndjson")) {
    try {
      return NextResponse.json(await review(body, ip, requestId, req.signal));
    } catch {
      recordError(requestId, "server_error");
      return NextResponse.json({ error: "Something went wrong on our side. Try again, or switch on rules-only mode." }, { status: 500 });
    }
  }

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        } catch {
          /* client went away */
        }
      };
      try {
        const result = await review(body, ip, requestId, req.signal, send);
        send({ type: "result", analysis: result });
      } catch {
        recordError(requestId, "server_error");
        send({ type: "error", error: "Something went wrong on our side. Try again, or switch on rules-only mode." });
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

async function review(body: BodyT, ip: string, requestId: string, signal: AbortSignal, onEvent?: (e: PipelineEvent) => void): Promise<Analysis & { cached?: boolean }> {
  const messages = body.messages.map((text) => ({ text }));
  const isSample = hasFixture(body.messages);
  const provider = getProvider();
  const base = { messages, analysisId: body.analysisId, signal, onEvent };
  const done = (a: Analysis, outcome: ReviewEvent["outcome"]) => {
    recordReview(a, requestId, outcome);
    return a;
  };

  // Rules-only toggle: nothing leaves the server.
  if (body.mode === "rules") return done(await analyze({ ...base, provider: null, mode: "rules" }), "rules_only");

  const key = provider ? `${provider.name}:${provider.model}:${fixtureKey(body.messages)}` : "";
  if (isSample && provider) {
    const hit = cache.get(key) as Analysis | undefined;
    if (hit) {
      recordReview(hit, requestId, "cached");
      return { ...hit, cached: true };
    }
  }

  const limited = !take(ip);
  if (provider && !limited) {
    const a = await analyze({ ...base, provider, mode: "ai" });
    if (a.meta.analysisComplete) {
      if (isSample) cache.set(key, a);
      return done(a, "complete");
    }
    // live provider failed: for the public samples fall back to the offline demo double
    if (isSample) {
      const f = await analyze({ ...base, provider: fixtureProvider(body.messages), mode: "ai", recorded: true });
      f.meta.degradedReason = `Live AI unavailable (${a.meta.degradedReason ?? "error"}); showing offline demo output for this sample. Gate, scoring and brief ran live.`;
      recordReview(a, requestId, "degraded");
      return done(f, "offline_demo");
    }
    return done(a, "degraded");
  }

  if (isSample) {
    const f = await analyze({ ...base, provider: fixtureProvider(body.messages), mode: "ai", recorded: true });
    f.meta.degradedReason = limited
      ? "Rate limit reached; showing offline demo output for this sample."
      : "No AI provider configured; showing offline demo output for this sample. Gate, scoring and brief ran live.";
    return done(f, "offline_demo");
  }
  const a = await analyze({ ...base, provider: null, mode: "rules" });
  a.meta.degradedReason = limited
    ? "Too many reviews from this network in the last minute; this one ran rules-only. Try again in a minute for the full AI review."
    : "AI unavailable: vague terms, dates, amounts, pages and negation are flagged; other decisions are Not analysed.";
  return done(a, provider ? "degraded" : "rules_only");
}
