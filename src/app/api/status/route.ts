import { NextResponse } from "next/server";
import { getProvider, listGeminiModels } from "@/lib/server/provider";
import { VERSIONS } from "@/lib/engine/types";

export const dynamic = "force-dynamic";

/** Data-use terms of each provider, linked from the privacy notice (plan 13.1). */
const POLICY: Record<string, { url: string; note: string }> = {
  gemini: { url: "https://ai.google.dev/gemini-api/terms", note: "On Google's free tier, submitted text may be used to improve Google products." },
  groq: { url: "https://groq.com/privacy-policy/", note: "" },
  openai: { url: "https://platform.openai.com/docs/guides/your-data", note: "" },
  anthropic: { url: "https://privacy.anthropic.com/", note: "" },
};

/** Which provider will process pasted text (shown in the privacy notice). Never returns keys. */
export async function GET(req: Request) {
  const p = getProvider();
  if (process.env.NODE_ENV !== "production" && new URL(req.url).searchParams.has("models")) {
    return NextResponse.json({ models: await listGeminiModels() });
  }
  return NextResponse.json({ provider: p?.name ?? null, model: p?.model ?? null, policy: p ? POLICY[p.name] ?? null : null, versions: VERSIONS });
}
