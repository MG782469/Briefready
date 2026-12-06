import "server-only";
import { ProviderError, type Provider, type Purpose } from "../engine/pipeline";

/**
 * Provider adapter (plan 11): one interface, several fast structured-output models.
 * Keys are server-only environment variables; swap with LLM_PROVIDER, no code change.
 *   GEMINI_API_KEY   -> Google Gemini (default chain gemini-3.1-flash-lite -> 3.5-flash-lite -> ...)
 *   GROQ_API_KEY     -> Groq, OpenAI-compatible (default llama-3.3-70b-versatile)
 *   OPENAI_API_KEY   -> OpenAI (default gpt-4o-mini)
 *   ANTHROPIC_API_KEY-> Anthropic (default claude-haiku-5-5)
 */

async function post(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ProviderError(`HTTP ${res.status}: ${text.slice(0, 160)}`, res.status);
  }
  return res.json();
}

/**
 * Gemini model chain. Measured on 5 Dec 2026 (free tier, one bakery request, extract + verify):
 * 3.1-flash-lite ~6 s, 3.5-flash-lite ~7 s, flash-lite-latest ~10 s, 3.5-flash hit quota (429).
 * GEMINI_MODEL may pin a comma-separated chain. A model that returns 429/404/5xx is skipped
 * for 60 s (circuit breaker) and the pipeline's single retry moves to the next model.
 */
const DEFAULT_GEMINI_CHAIN = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash"];
const cooldown = new Map<string, number>();
let noThinkingLevel = false;

export async function listGeminiModels(): Promise<string[]> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return [];
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
  if (!res.ok) return [`HTTP ${res.status}`];
  const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, ""));
}

function gemini(key: string, chain: string[]): Provider {
  const pick = () => chain.find((m) => (cooldown.get(m) ?? 0) < Date.now()) ?? chain[0];
  const p: Provider = {
    name: "gemini",
    model: pick(),
    async complete(_p: Purpose, system: string, user: string, signal: AbortSignal) {
      const model = pick();
      p.model = model;
      // keep latency low: no thinking on 2.5, lowest thinking level on newer models
      const thinking = model.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : /gemini-[3-9]/.test(model) && !noThinkingLevel ? { thinkingConfig: { thinkingLevel: "low" } } : {};
      const body = (extra: object) => ({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 8192, ...extra },
      });
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      let j;
      try {
        try {
          j = await post(url, { "x-goog-api-key": key }, body(thinking), signal);
        } catch (e) {
          if (!(e instanceof ProviderError && e.status === 400 && /thinking/i.test(e.message))) throw e;
          noThinkingLevel = true;
          j = await post(url, { "x-goog-api-key": key }, body({}), signal);
        }
      } catch (e) {
        if (e instanceof ProviderError && (e.status === 429 || e.status === 404 || (e.status ?? 0) >= 500)) {
          cooldown.set(model, Date.now() + 60_000);
          // make the pipeline's one retry go to the next model, even on 404
          if (e.status === 404) throw new ProviderError(e.message, 503);
        }
        throw e;
      }
      const u = j?.usageMetadata;
      if (u) p.lastUsage = { input: u.promptTokenCount ?? 0, output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
      const text = j?.candidates?.[0]?.content?.parts?.filter((x: { thought?: boolean }) => !x.thought).map((x: { text?: string }) => x.text ?? "").join("") ?? "";
      if (!text) throw new ProviderError("empty response", 502);
      return text;
    },
  };
  return p;
}

function openaiCompatible(name: string, base: string, key: string, model: string): Provider {
  const p: Provider = {
    name,
    model,
    async complete(_p: Purpose, system: string, user: string, signal: AbortSignal) {
      const j = await post(
        `${base}/chat/completions`,
        { authorization: `Bearer ${key}` },
        {
          model,
          temperature: 0,
          max_tokens: 4096,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        },
        signal,
      );
      if (j?.usage) p.lastUsage = { input: j.usage.prompt_tokens ?? 0, output: j.usage.completion_tokens ?? 0 };
      const text = j?.choices?.[0]?.message?.content ?? "";
      if (!text) throw new ProviderError("empty response", 502);
      return text;
    },
  };
  return p;
}

function anthropic(key: string, model: string): Provider {
  const p: Provider = {
    name: "anthropic",
    model,
    async complete(_p: Purpose, system: string, user: string, signal: AbortSignal) {
      const j = await post(
        "https://api.anthropic.com/v1/messages",
        { "x-api-key": key, "anthropic-version": "2023-06-01" },
        { model, max_tokens: 4096, temperature: 0, system, messages: [{ role: "user", content: user }] },
        signal,
      );
      if (j?.usage) p.lastUsage = { input: j.usage.input_tokens ?? 0, output: j.usage.output_tokens ?? 0 };
      const text = (j?.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
      if (!text) throw new ProviderError("empty response", 502);
      return text;
    },
  };
  return p;
}

export function getProvider(): Provider | null {
  const env = process.env;
  const pick = (env.LLM_PROVIDER ?? "").toLowerCase();
  if (pick === "none") return null; // explicit rules-only / offline-demo deployment (used by E2E tests)
  const order = pick ? [pick] : ["gemini", "groq", "openai", "anthropic"];
  for (const p of order) {
    if (p === "gemini" && env.GEMINI_API_KEY) return gemini(env.GEMINI_API_KEY, env.GEMINI_MODEL ? env.GEMINI_MODEL.split(",").map((m) => m.trim()).filter(Boolean) : DEFAULT_GEMINI_CHAIN);
    if (p === "groq" && env.GROQ_API_KEY) return openaiCompatible("groq", "https://api.groq.com/openai/v1", env.GROQ_API_KEY, env.GROQ_MODEL ?? "llama-3.3-70b-versatile");
    if (p === "openai" && env.OPENAI_API_KEY) return openaiCompatible("openai", "https://api.openai.com/v1", env.OPENAI_API_KEY, env.OPENAI_MODEL ?? "gpt-4o-mini");
    if (p === "anthropic" && env.ANTHROPIC_API_KEY) return anthropic(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL ?? "claude-haiku-5-5");
  }
  return null;
}
