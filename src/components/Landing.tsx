"use client";
import { useEffect, useRef } from "react";
import { SAMPLES } from "@/lib/engine/samples";
import {
  Alert,
  ArrowRight,
  CheckCircle,
  FileText,
  Globe,
  Help,
  Layers,
  Lock,
  Message,
  Receipt,
  Scale,
  Search,
  Send,
  Shield,
  Sparkles,
  Target,
  Zap,
} from "./icons";
import { Button, Kbd, Logo } from "./ui";
import { HistoryPanel } from "./HistoryPanel";
import type { SavedReview } from "@/lib/history";

export interface ProviderStatus {
  provider: string | null;
  model: string | null;
  policy?: { url: string; note: string } | null;
}

const MAX = 6000;
const SAMPLE_ICON = [Target, Globe, Scale, Shield];

const GATE = [
  ["V1", "Schema", "Known decision, valid shape"],
  ["V2", "Exact quote", "Must be the client's literal words"],
  ["V3", "Numbers bind", "₹15k, 24 Dec must be in the quote"],
  ["V4", "Negation", "“No blog” becomes out of scope"],
  ["V5", "Modality", "Need vs. would like vs. if"],
  ["V6", "Context", "Old projects & examples don't count"],
  ["V7", "Conflicts", "Two answers → ask which is final"],
  ["V8", "Vagueness", "“jaldi”, “premium” aren't facts"],
  ["V9", "Verification", "One last AI check, else withheld"],
] as const;

/** Animated example built from the real "Hinglish WhatsApp (cafe)" sample and its tested output. */
function HeroPreview({ onTry }: { onTry: () => void }) {
  const d = (ms: number) => ({ animationDelay: `${ms}ms` });
  return (
    <div className="relative">
      <div className="absolute -inset-y-6 inset-x-0 -z-10 rounded-[32px] sm:-inset-6 bg-linear-to-br from-brand/10 via-violet-400/10 to-emerald-300/10 blur-2xl" aria-hidden />
      <div className="card overflow-hidden shadow-lift">
        <div className="flex items-center justify-between border-b border-line bg-slate-50/70 px-4 py-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold text-muted">
            <Message size={14} /> Example: what you get back
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted ring-1 ring-line">Read-only</span>
        </div>
        <div className="grid-dots bg-[#f3f1ec] px-4 py-4">
          <div className="chat-bubble rise max-w-[94%] bg-white px-3.5 py-2.5 text-[13.5px] leading-6 text-ink shadow-card" style={d(100)}>
            Hi bhai, mere cafe ke liye ek simple si website chahiye. <mark className="mark mark-ok">Menu aur contact page</mark> hona chahiye,{" "}
            <mark className="mark mark-warn">Instagram jaisa modern look</mark>. <mark className="mark mark-warn">Diwali se pehle ho jaye toh best</mark>.{" "}
            <mark className="mark mark-ok">Photos main bhej dunga</mark>. <mark className="mark mark-warn">Budget thoda kam hai</mark>.
            <span className="mt-1 block text-right text-[10px] text-muted">10:42 pm</span>
          </div>
        </div>
        <div className="relative px-4 pb-4 pt-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted">
            <Receipt size={14} className="text-brand" /> Brief, with a receipt for every line
          </div>
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {(
              [
                ["ok", "Menu page", "“Menu aur contact page”", 450],
                ["ok", "Client sends the photos", "“Photos main bhej dunga”", 600],
                ["warn", "Deadline", "“…toh best” is a preference, not a date", 750],
                ["warn", "Budget", "“thoda kam” is not an amount", 900],
                ["bad", "Goal, logo, revisions…", "never mentioned: will be asked", 1050],
              ] as const
            ).map(([tone, label, why, delay]) => {
              const Icon = tone === "ok" ? CheckCircle : tone === "warn" ? Help : Alert;
              const c = tone === "ok" ? "text-ok bg-ok-soft" : tone === "warn" ? "text-warn bg-warn-soft" : "text-bad bg-bad-soft";
              return (
                <li key={label} className="rise flex items-start gap-2.5 rounded-lg border border-line/70 bg-white px-2.5 py-2" style={d(delay)}>
                  <span className={`mt-px flex h-5 w-5 items-center justify-center rounded-full ${c}`}>
                    <Icon size={13} strokeWidth={2.5} />
                  </span>
                  <span className="min-w-0">
                    <span className="font-semibold text-ink">{label}</span>
                    <span className={`block truncate text-[12px] ${tone === "ok" ? "font-mono text-ok" : "text-muted"}`}>{why}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="rise mt-3 flex items-center justify-between gap-3 rounded-xl bg-ink px-3.5 py-2.5 text-white" style={d(1250)}>
            <p className="text-[12.5px] leading-snug text-slate-300">
              <b className="font-semibold text-white">Then:</b> a readiness score and the questions to send.
            </p>
            <button onClick={onTry} className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/20">
              Try this example <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Landing({
  text,
  setText,
  onSubmit,
  onSample,
  rulesOnly,
  setRulesOnly,
  error,
  status,
  history,
}: {
  text: string;
  setText: (t: string) => void;
  onSubmit: (t: string) => void;
  onSample: (i: number, run?: boolean) => void;
  rulesOnly: boolean;
  setRulesOnly: (v: boolean) => void;
  error: string | null;
  status: ProviderStatus | null;
  history: { on: boolean; setOn: (v: boolean) => void; onOpen: (r: SavedReview) => void; tick: number };
}) {
  const chars = text.length;
  const ok = text.trim().length > 0 && chars <= MAX;
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ta.current?.focus(), []);

  return (
    <main className="min-h-screen">
      <div className="hero-bg">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <nav className="flex items-center gap-1 text-sm">
            <a href="#how" className="hidden rounded-lg px-3 py-1.5 font-medium text-ink-2 hover:bg-white/70 sm:inline">
              How it works
            </a>
            <a href="#gate" className="hidden rounded-lg px-3 py-1.5 font-medium text-ink-2 hover:bg-white/70 sm:inline">
              Evidence Gate
            </a>
            <a href="/diagnostics" className="hidden rounded-lg px-3 py-1.5 font-medium text-ink-2 hover:bg-white/70 sm:inline">
              Benchmark
            </a>
            <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-medium text-ink-2 ring-1 ring-line">
              <Lock size={12} className="text-ok" /> No sign-in
            </span>
          </nav>
        </header>

        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12 lg:pt-10">
          <div className="min-w-0">
            <p className="rise inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-brand ring-1 ring-brand/15">
              <Sparkles size={13} /> For freelancers who quote from WhatsApp
            </p>
            <h1 className="rise mt-4 text-[30px] font-bold leading-[1.1] tracking-[-0.025em] text-ink sm:text-5xl" style={{ animationDelay: "60ms" }}>
              Vague client message in.{" "}
              <br className="hidden sm:block" />
              <span className="bg-linear-to-r from-brand via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">Quote-ready brief out.</span>
            </h1>
            <p className="rise mt-4 max-w-xl text-[16px] leading-relaxed text-ink-2" style={{ animationDelay: "120ms" }}>
              Every requirement in the brief comes with a <b className="font-semibold text-ink">receipt</b>: the client&apos;s exact words.
              Vague wording is marked <b className="font-semibold text-warn">Unclear</b>, things nobody mentioned are{" "}
              <b className="font-semibold text-bad">Missing</b>, and the gaps become questions you can send.
            </p>

            <form
              className="rise card mt-7 p-1.5 shadow-glow transition focus-within:ring-4 focus-within:ring-brand/15"
              style={{ animationDelay: "180ms" }}
              onSubmit={(e) => {
                e.preventDefault();
                if (ok) onSubmit(text.trim());
              }}
            >
              <div className="rounded-[11px] bg-white">
                <div className="flex items-center justify-between px-4 pb-1 pt-3">
                  <label htmlFor="req" className="text-sm font-semibold text-ink">
                    <span className="mr-1.5 rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">Start here</span>
                    Paste the client&apos;s message
                  </label>
                  <span className="hidden text-xs text-muted sm:inline">English · Hinglish · हिन्दी · मराठी · தமிழ்</span>
                </div>
                <textarea
                  id="req"
                  ref={ta}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ok) {
                      e.preventDefault();
                      onSubmit(text.trim());
                    }
                  }}
                  rows={5}
                  placeholder="e.g. Bhai ek professional website bana do, budget zyada nahi hai aur jaldi chahiye."
                  className="block w-full resize-y bg-transparent px-4 py-3 text-[15px] leading-relaxed text-ink outline-none placeholder:text-slate-400 focus-visible:outline-none"
                  aria-describedby="privacy"
                />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5">
                  <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2">
                    <span className="relative inline-flex">
                      <input type="checkbox" checked={rulesOnly} onChange={(e) => setRulesOnly(e.target.checked)} className="peer sr-only" />
                      <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
                      <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
                    </span>
                    Rules only <span className="text-muted">(no AI)</span>
                  </label>
                  <div className="flex w-full items-center gap-3 sm:w-auto">
                    <span className={`hidden text-xs tabular-nums sm:inline ${chars > MAX ? "font-semibold text-bad" : "text-muted"}`}>
                      {chars.toLocaleString()} / {MAX.toLocaleString()}
                    </span>
                    <span className="hidden items-center gap-1 text-xs text-muted md:flex">
                      <Kbd>Ctrl</Kbd>
                      <Kbd>Enter</Kbd>
                    </span>
                    <Button type="submit" variant="primary" size="lg" disabled={!ok} className="w-full sm:w-auto">
                      Build the brief <ArrowRight size={16} />
                    </Button>
                  </div>
                </div>
              </div>
            </form>
            {error && (
              <p className="fade-in mt-3 flex items-start gap-2 rounded-xl bg-bad-soft px-3.5 py-2.5 text-sm text-bad ring-1 ring-bad/15" role="alert">
                <Alert size={16} className="mt-0.5" /> {error}
              </p>
            )}

            <div className="rise mt-5" style={{ animationDelay: "240ms" }}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Or try a real sample</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SAMPLES.map((s, i) => {
                  const Icon = SAMPLE_ICON[i] ?? FileText;
                  const active = text === s.messages[0];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSample(i)}
                      className={`group flex min-w-0 items-center gap-3 rounded-xl border bg-white/80 px-3 py-2.5 text-left transition hover:-translate-y-px hover:border-brand/40 hover:bg-white hover:shadow-card ${active ? "border-brand ring-2 ring-brand/15" : "border-line"}`}
                    >
                      <span className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${active ? "bg-brand text-white" : "bg-brand-soft text-brand group-hover:bg-brand group-hover:text-white"}`}>
                        <Icon size={17} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-semibold text-ink">{s.label}</span>
                        <span className="block truncate text-xs text-muted">{s.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p id="privacy" className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
              <Shield size={14} className="mt-px text-ok" />
              <span>
                Phone numbers, emails and UPI IDs are masked before any AI call.{" "}
                {status === null
                  ? ""
                  : status.provider
                    ? `Text is processed by ${status.provider} (${status.model}). `
                    : "No AI provider is configured: samples show recorded output and your own text runs rules-only. "}
                {status?.policy && (
                  <>
                    {status.policy.note ? `${status.policy.note} ` : ""}
                    <a href={status.policy.url} target="_blank" rel="noreferrer" className="font-medium text-ink-2 underline decoration-line underline-offset-2 hover:text-brand">
                      Provider data policy
                    </a>
                    . Switch on Rules only to keep your text off any AI service.{" "}
                  </>
                )}
                Masking covers phone, email and UPI only, not names or addresses. Nothing is stored on a server; your session stays in this tab.
              </span>
            </p>

            <HistoryPanel {...history} />
          </div>

          <div className="rise min-w-0 lg:pt-14" style={{ animationDelay: "200ms" }}>
            <HeroPreview onTry={() => onSample(1, true)} />
          </div>
        </section>
      </div>

      <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-14">
        <h2 className="text-2xl font-bold tracking-tight">From “jaldi chahiye” to a scope you can quote</h2>
        <p className="mt-1 text-muted">Three steps, about ten seconds.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(
            [
              [Message, "Paste", "One message or the whole thread. The original is kept word for word and stays visible next to the brief."],
              [Search, "Check", "The AI only proposes. Code checks every quote, number, negation, condition and vague word before anything is called Confirmed."],
              [Send, "Send", "Edit the brief, then copy the ranked questions straight into WhatsApp or email. Paste the reply to re-check."],
            ] as const
          ).map(([Icon, h, p], i) => (
            <div key={h} className="card p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Icon size={19} />
                </span>
                <span className="font-mono text-xs text-muted">0{i + 1}</span>
              </div>
              <p className="mt-4 text-lg font-semibold">{h}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{p}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="gate" className="scroll-mt-6 border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                <Layers size={14} /> The Evidence Gate
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight">The AI proposes. Nine checks decide.</h2>
              <p className="mt-1 max-w-2xl text-muted">
                If a check can&apos;t run, the item is held back as Unclear. It is never quietly promoted to a fact.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-3 py-1 text-xs font-semibold text-ok">
              <Zap size={13} /> 28 automated tests
            </span>
          </div>
          <ol className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {GATE.map(([k, h, p]) => (
              <li key={k} className="flex items-start gap-3 rounded-xl border border-line bg-paper/60 p-3.5">
                <span className="rounded-md bg-ink px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">{k}</span>
                <span>
                  <span className="block text-sm font-semibold">{h}</span>
                  <span className="block text-[13px] text-muted">{p}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-xs text-muted">
        <Logo />
        <span>Built for CodeAstra India 2026 by team InnoVerse · the tool never contacts your client</span>
      </footer>
    </main>
  );
}
