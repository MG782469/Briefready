"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BriefEditor } from "@/components/BriefEditor";
import { Copy, FileText, Info, Layers, ListChecks, Message, Plus, Sparkles, X } from "@/components/icons";
import { Landing, type ProviderStatus } from "@/components/Landing";
import { OriginalPane } from "@/components/OriginalPane";
import { QuestionsPanel } from "@/components/QuestionsPanel";
import { Inspector, ReviewPanel } from "@/components/ReviewPanel";
import { Summary, Working } from "@/components/Summary";
import { Button, Logo, Toaster, toast, useCopy } from "@/components/ui";
import { briefToMarkdown, composeBrief, type Brief } from "@/lib/engine/composer";
import { questionsAsText } from "@/lib/engine/questions";
import { vagueHits } from "@/lib/engine/rules";
import { SAMPLES } from "@/lib/engine/samples";
import type { Analysis, Message as Msg } from "@/lib/engine/types";
import { historyEnabled, saveReview, type SavedReview } from "@/lib/history";
import { Lifecycle } from "@/lib/lifecycle";
import { EMPTY_PROGRESS, type Progress } from "@/components/Summary";

const STORE = "briefready.session.v1";
type Tab = "review" | "brief" | "questions";

export default function Home() {
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rulesOnly, setRulesOnly] = useState(false);
  const [tab, setTab] = useState<Tab>("review");
  const [mobile, setMobile] = useState<"original" | "panel">("panel");
  const [hovered, setHovered] = useState<string | null>(null);
  const [inspect, setInspect] = useState<string | null>(null);
  const [sampleReply, setSampleReply] = useState<string | undefined>();
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const guard = useRef(new Lifecycle());
  const ctrl = useRef<AbortController | null>(null);
  const briefRef = useRef<Brief | null>(null);
  briefRef.current = brief;
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [historyOn, setHistoryOn] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);

  useEffect(() => {
    setHistoryOn(historyEnabled());
    fetch("/api/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus({ provider: null, model: null }));
    try {
      const s = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
      if (s?.analysis && s?.brief) {
        setMessages(s.messages);
        setAnalysis(s.analysis);
        setBrief(s.brief);
        setSampleReply(s.sampleReply);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (analysis && brief) sessionStorage.setItem(STORE, JSON.stringify({ messages, analysis, brief, sampleReply }));
  }, [analysis, brief, messages, sampleReply]);

  async function run(msgs: string[]) {
    ctrl.current?.abort();
    const id = guard.current.start(msgs.length, 30000);
    const ac = new AbortController();
    ctrl.current = ac;
    const prevMessages = messages;
    setLoading(true);
    setError(null);
    setMessages(msgs);
    setMobile("original");
    setProgress(EMPTY_PROGRESS);
    window.scrollTo({ top: 0 });
    const timer = setTimeout(() => ac.abort(), 30000);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        body: JSON.stringify({ messages: msgs, mode: rulesOnly ? "rules" : "ai", analysisId: id }),
        signal: ac.signal,
      });
      let a: Analysis | null = null;
      if (!res.ok || !res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
        a = json as Analysis;
      } else {
        // progressive rendering: stage timings and gated items arrive before the result
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const ev = JSON.parse(line);
            if (!guard.current.isActive(id)) break;
            if (ev.type === "stage") setProgress((p) => ({ ...p, stages: { ...p.stages, [ev.stage]: ev.ms } }));
            else if (ev.type === "gated") setProgress((p) => ({ ...p, items: ev.items }));
            else if (ev.type === "result") a = ev.analysis as Analysis;
            else if (ev.type === "error") throw new Error(ev.error);
          }
        }
        if (!a) throw new Error("The connection closed before the review finished. Try again.");
      }
      // lifecycle guard: only the active, unexpired analysis of the current revision may land
      const verdict = guard.current.settle(id, msgs.length);
      if (verdict !== "accept") {
        if (verdict === "expired") {
          setError("The review took too long and was discarded. Try again, or switch on rules-only mode.");
          setMessages(analysis ? prevMessages : []);
        }
        return;
      }
      const fresh = composeBrief(a);
      const prev = briefRef.current;
      const mine = prev ? prev.items.filter((i) => i.provenance === "user_added" || i.provenance === "user_attested") : [];
      const merged: Brief = prev ? { ...fresh, items: [...fresh.items, ...mine], notes: prev.notes, questions: [...fresh.questions, ...prev.questions.filter((q) => q.added)] } : fresh;
      setBrief(merged);
      setAnalysis(a);
      setMobile("panel");
      if (historyOn) void saveReview({ messages: msgs, analysis: a, brief: merged }).then(() => setHistoryTick((t) => t + 1));
    } catch (e) {
      if (!guard.current.isActive(id)) return;
      guard.current.cancel();
      setError(ac.signal.aborted ? "Cancelled or timed out. Try again, or switch on rules-only mode." : e instanceof Error ? e.message : "Network error.");
      setMessages(analysis ? prevMessages : []);
    } finally {
      clearTimeout(timer);
      if (guard.current.owns(id)) setLoading(false);
    }
  }

  function cancel() {
    ctrl.current?.abort();
    guard.current.cancel();
    setLoading(false);
    if (!analysis) setMessages([]);
    else setMessages(analysis.messages.map((m) => m.originalText));
  }

  function openSaved(e: SavedReview) {
    ctrl.current?.abort();
    guard.current.reset();
    setMessages(e.messages);
    setAnalysis(e.analysis);
    setBrief(e.brief);
    setSampleReply(undefined);
    setTab("review");
    setMobile("panel");
    setLoading(false);
    setError(null);
  }

  function reset() {
    ctrl.current?.abort();
    guard.current.reset();
    setLoading(false);
    setAnalysis(null);
    setBrief(null);
    setMessages([]);
    setError(null);
    setTab("review");
    setSampleReply(undefined);
    setText("");
    sessionStorage.removeItem(STORE);
  }

  const msgObjs: Msg[] = useMemo(() => messages.map((t, i) => ({ id: `m${i + 1}`, role: "client", version: i + 1, originalText: t })), [messages]);
  const provisional = useMemo(() => (loading ? msgObjs.flatMap((m) => vagueHits(m).map((h) => h.span)) : []), [loading, msgObjs]);
  const inspected = analysis?.requirements.find((r) => r.id === inspect);

  // ------------------------------------------------------------------ input screen
  if (messages.length === 0) {
    return (
      <>
        <Landing
          text={text}
          setText={setText}
          onSubmit={(t) => run([t])}
          onSample={(i, go) => {
            const s = SAMPLES[i];
            setText(s.messages[0]);
            setSampleReply(s.reply);
            if (go) run([s.messages[0]]);
          }}
          rulesOnly={rulesOnly}
          setRulesOnly={setRulesOnly}
          error={error}
          status={status}
          history={{ on: historyOn, setOn: setHistoryOn, onOpen: openSaved, tick: historyTick }}
        />
        <Toaster />
      </>
    );
  }

  // ------------------------------------------------------------------ workspace
  const meta = analysis?.meta;
  const openCount = analysis ? analysis.decisions.filter((d) => d.applicability === "applicable" && !d.settled).length : 0;
  const title = analysis
    ? `${(analysis.projectType ?? "website").replace(/^./, (c) => c.toUpperCase())}${analysis.business ? ` · ${analysis.business}` : ""}`
    : "New brief";
  const engine = !meta ? null : meta.mode === "ai" ? `${meta.provider} · ${meta.model}` : meta.mode === "recorded" ? "Recorded demo output" : "Rules only";

  return (
    <main className="min-h-screen pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-5">
          <button onClick={reset} title="Start a new request" className="rounded-lg">
            <Logo />
          </button>
          <span className="hidden h-6 w-px bg-line sm:block" />
          <div className="hidden min-w-0 items-center gap-2 sm:flex">
            <span className="truncate text-sm font-semibold">{title}</span>
            {engine && (
              <span className="hidden items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-ink-2 md:inline-flex">
                <Sparkles size={11} className={meta?.mode === "ai" ? "text-brand" : "text-muted"} />
                {engine}
              </span>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {loading && (
              <Button variant="ghost" size="sm" onClick={cancel}>
                <X size={14} /> Cancel
              </Button>
            )}
            <Button variant="dark" size="sm" onClick={reset}>
              <Plus size={15} /> New request
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-4 pt-5 sm:px-5">
        {error && (
          <p className="fade-in mb-4 flex items-center gap-2 rounded-xl bg-bad-soft px-4 py-2.5 text-sm text-bad ring-1 ring-bad/15" role="alert">
            <Info size={16} /> {error}
          </p>
        )}

        {analysis && brief && !loading && <Summary a={analysis} questions={brief.questions.length} onAsk={() => {
          setTab("questions");
          setMobile("panel");
        }} />}

        {analysis && brief && !loading && meta && (meta.degradedReason || (meta.analysisComplete && !meta.verificationRan) || analysis.readiness.moduleNotes.length > 0) && (
          <div className="mt-3 flex flex-col gap-2">
            {meta.degradedReason && (
              <Notice tone="warn" title={meta.mode === "recorded" ? "Offline demo output" : meta.analysisComplete ? "Note" : "Degraded mode"}>
                {meta.degradedReason}
              </Notice>
            )}
            {meta.analysisComplete && !meta.verificationRan && (
              <Notice tone="warn" title="Verification did not run">
                Items outside tested patterns are held as Unclear.
              </Notice>
            )}
            {analysis.readiness.moduleNotes.length > 0 && (
              <Notice tone="brand" title="Scope grew">
                {analysis.readiness.moduleNotes.join(" ")}
              </Notice>
            )}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-white p-1 ring-1 ring-line lg:hidden" role="tablist" aria-label="Pane">
          {(["original", "panel"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={mobile === v}
              onClick={() => setMobile(v)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${mobile === v ? "bg-ink text-white" : "text-ink-2"}`}
            >
              {v === "original" ? <Message size={15} /> : <FileText size={15} />}
              {v === "original" ? "Client's words" : "Analysis"}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className={`${mobile === "original" ? "block" : "hidden"} lg:block`}>
            <div className="lg:sticky lg:top-[76px]">
              <OriginalPane
                messages={msgObjs}
                requirements={loading ? [] : analysis?.requirements ?? []}
                gaps={loading ? [] : analysis?.gaps ?? []}
                provisional={provisional}
                hovered={hovered}
                onHover={setHovered}
                onSelect={(id) => setInspect(id)}
                onReply={(t) => run([...messages, t])}
                loading={loading}
                sampleReply={messages.length === 1 ? sampleReply : undefined}
              />
            </div>
          </div>

          <div className={`${mobile === "panel" ? "block" : "hidden"} min-w-0 lg:block`}>
            {loading || !analysis || !brief ? (
              <Working rulesOnly={rulesOnly} progress={progress} />
            ) : (
              <>
                <div className="sticky top-14 z-20 -mx-1 mb-3 bg-paper/90 px-1 pb-2 pt-1 backdrop-blur">
                  <div className="flex gap-1 rounded-xl bg-white p-1 ring-1 ring-line" role="tablist" aria-label="Result views">
                    {(
                      [
                        ["review", "Review", openCount, Layers],
                        ["brief", "Brief", brief.items.length, FileText],
                        ["questions", "Questions", brief.questions.length, ListChecks],
                      ] as const
                    ).map(([k, label, n, Icon]) => (
                      <button
                        key={k}
                        role="tab"
                        aria-selected={tab === k}
                        onClick={() => setTab(k as Tab)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition sm:px-3 ${tab === k ? "bg-ink text-white shadow-card" : "text-ink-2 hover:bg-slate-50"}`}
                      >
                        <Icon size={15} className="hidden sm:block" />
                        {label}
                        <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === k ? "bg-white/15" : "bg-slate-100 text-muted"}`}>{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div key={tab} className="fade-in">
                  {tab === "review" && <ReviewPanel a={analysis} hovered={hovered} onHover={setHovered} onInspect={setInspect} />}
                  {tab === "brief" && <BriefEditor brief={brief} setBrief={setBrief} messages={analysis.messages} />}
                  {tab === "questions" && <QuestionsPanel brief={brief} setBrief={setBrief} ranked={analysis.questions} />}
                </div>
                {meta && (
                  <p className="mt-8 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
                    <span>{engine}</span>
                    <span>{meta.calls} AI call{meta.calls === 1 ? "" : "s"}</span>
                    <span>{(meta.timings.total / 1000).toFixed(1)} s</span>
                    <span>{meta.gateRejections.reduce((s, g) => s + g.count, 0)} rejected by the Gate</span>
                    {meta.masked ? <span>{meta.masked} contact detail(s) masked</span> : null}
                    <span>
                      {meta.versions.schema} · {meta.versions.gate}
                    </span>
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {analysis && brief && !loading && <MobileCopyBar brief={brief} messages={analysis.messages} />}
      {inspected && <Inspector r={inspected} onClose={() => setInspect(null)} />}
      <Toaster />
    </main>
  );
}

/** Mobile only (plan 12): the two things a freelancer copies, always one tap away. */
function MobileCopyBar({ brief, messages }: { brief: Brief; messages: Msg[] }) {
  const copy = useCopy();
  const qs = brief.questions.filter((q) => q.text.trim());
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur lg:hidden" data-testid="mobile-copy-bar">
      <div className="mx-auto flex max-w-xl gap-2">
        <Button variant="primary" className="flex-1" disabled={!qs.length} onClick={async () => (await copy(questionsAsText(qs, "whatsapp"))) && toast("Questions copied for WhatsApp")}>
          <Copy size={15} /> Copy questions
        </Button>
        <Button className="flex-1" onClick={async () => (await copy(briefToMarkdown(brief, messages))) && toast("Brief copied as Markdown")}>
          <FileText size={15} /> Copy brief
        </Button>
      </div>
    </div>
  );
}

function Notice({ tone, title, children }: { tone: "warn" | "brand"; title: string; children: React.ReactNode }) {
  const c = tone === "warn" ? "bg-warn-soft text-warn ring-warn/20" : "bg-brand-soft text-brand ring-brand/15";
  return (
    <p className={`fade-in flex items-start gap-2 rounded-xl px-3.5 py-2 text-[13px] ring-1 ${c}`}>
      <Info size={15} className="mt-0.5" />
      <span>
        <b className="font-semibold">{title}.</b> <span className="text-ink-2">{children}</span>
      </span>
    </p>
  );
}
