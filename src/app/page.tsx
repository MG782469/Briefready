"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BriefEditor } from "@/components/BriefEditor";
import { Clock, Copy, FileText, Info, Layers, ListChecks, Message, Plus, Sparkles, X } from "@/components/icons";
import { Landing, type ProviderStatus } from "@/components/Landing";
import { OriginalPane } from "@/components/OriginalPane";
import { QuestionsPanel } from "@/components/QuestionsPanel";
import { Inspector, ReviewPanel } from "@/components/ReviewPanel";
import { Summary, Working } from "@/components/Summary";
import { ScopeCheck, ScopePanel } from "@/components/ScopeLock";
import { ClientUpdates, VersionsPanel } from "@/components/Updates";
import { Button, Logo, Toaster, toast, useCopy } from "@/components/ui";
import { briefToMarkdown, composeBrief, type Brief } from "@/lib/engine/composer";
import { applyUpdates } from "@/lib/engine/ledger";
import { checkScope, type ScopeState } from "@/lib/engine/scope";
import { mergeBrief, onAnalysis, recordApplied, refreshCurrent, type BriefVersion } from "@/lib/engine/versions";
import { inLang, questionsAsText } from "@/lib/engine/questions";
import { vagueHits } from "@/lib/engine/rules";
import { SAMPLES } from "@/lib/engine/samples";
import type { Analysis, Message as Msg } from "@/lib/engine/types";
import { attestDecision, attestedDecisions, unattestDecision } from "@/lib/attest";
import { historyEnabled, saveReview, type SavedReview } from "@/lib/history";
import { Lifecycle } from "@/lib/lifecycle";
import { EMPTY_PROGRESS, type Progress } from "@/components/Summary";

const STORE = "briefready.session.v2";
type Tab = "review" | "brief" | "questions" | "versions";

/** Reviews saved before Round 3 have no `updates`. */
const normalize = (a: Analysis): Analysis => ({ ...a, updates: a.updates ?? [] });

/** A refusal from our own API, with its HTTP status (4xx = fix the input, 5xx / 429 = fall back). */
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export default function Home() {
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<string[]>([]);
  /** the server's review, before any update the freelancer applied */
  const [raw, setRaw] = useState<Analysis | null>(null);
  const [applied, setApplied] = useState<string[]>([]);
  const [versions, setVersions] = useState<BriefVersion[]>([]);
  const [scope, setScope] = useState<ScopeState>({});
  const analysis = useMemo(() => (raw ? applyUpdates(raw, applied) : null), [raw, applied]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const attested = useMemo(() => attestedDecisions(brief), [brief]);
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
  const appliedRef = useRef<string[]>([]);
  appliedRef.current = applied;
  const versionsRef = useRef<BriefVersion[]>([]);
  versionsRef.current = versions;
  const scopeRef = useRef<ScopeState>({});
  scopeRef.current = scope;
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
        setRaw(normalize(s.analysis));
        setApplied(s.applied ?? []);
        setVersions(s.versions ?? []);
        setScope(s.scope ?? {});
        setBrief(s.brief);
        setSampleReply(s.sampleReply);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (raw && brief) {
      try {
        sessionStorage.setItem(STORE, JSON.stringify({ messages, analysis: raw, brief, sampleReply, applied, versions, scope }));
      } catch {
        /* storage full or blocked: the session simply is not restored on refresh */
      }
    }
  }, [raw, brief, messages, sampleReply, applied, versions, scope]);

  // the current version follows the live brief (edits, applied updates); older versions stay frozen
  useEffect(() => {
    if (brief && analysis) setVersions((v) => refreshCurrent(v, brief, analysis.readiness));
  }, [brief, analysis]);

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
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, 30000);
    let a: Analysis | null = null;
    let fallback: string | null = null;
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        body: JSON.stringify({ messages: msgs, mode: rulesOnly ? "rules" : "ai", analysisId: id }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new HttpError(res.status, json.error ?? "Something went wrong.");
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
    } catch (e) {
      if (!guard.current.isActive(id)) return;
      const status = e instanceof HttpError ? e.status : 0;
      // your own cancel, or input the server refused (empty, too long): say so and stop
      if ((ac.signal.aborted && !timedOut) || (status >= 400 && status < 500 && status !== 429)) {
        guard.current.cancel();
        setError(ac.signal.aborted ? "Cancelled. Try again, or switch on rules-only mode." : e instanceof Error ? e.message : "Something went wrong.");
        setMessages(raw ? prevMessages : []);
        clearTimeout(timer);
        if (guard.current.owns(id)) setLoading(false);
        return;
      }
      // the server could not be reached, failed or was too slow: the rules run in this browser instead,
      // so a result still appears (labelled rules-only; nothing is sent anywhere)
      fallback = timedOut ? "The server took too long" : status === 429 ? "Too many reviews right now" : status ? "The server had a problem" : "No connection to the server";
      guard.current.extend(id, 10000);
      try {
        const { analyze } = await import("@/lib/engine/pipeline");
        a = await analyze({ messages: msgs.map((text) => ({ text })), provider: null, mode: "rules" });
      } catch {
        guard.current.cancel();
        setError(`${fallback}. Try again in a moment.`);
        setMessages(raw ? prevMessages : []);
        clearTimeout(timer);
        if (guard.current.owns(id)) setLoading(false);
        return;
      }
    }
    try {
      if (!a) return;
      // lifecycle guard: only the active, unexpired analysis of the current revision may land
      const verdict = guard.current.settle(id, msgs.length);
      if (verdict !== "accept") {
        if (verdict === "expired") {
          setError("The review took too long and was discarded. Try again, or switch on rules-only mode.");
          setMessages(raw ? prevMessages : []);
        }
        return;
      }
      // the freelancer's applied updates and edits carry over; a new client message adds a brief version
      const view = applyUpdates(a, appliedRef.current);
      const merged = mergeBrief(composeBrief(view), briefRef.current);
      const nextVersions = onAnalysis(versionsRef.current, msgs, merged, view.readiness);
      setBrief(merged);
      setRaw(a);
      setVersions(nextVersions);
      setMobile("panel");
      const locked = scopeRef.current.locked;
      const outOfScope = locked && msgs.length > locked.atMessages ? checkScope(locked, view).filter((f) => f.label === "out_of_scope").length : 0;
      if (a.updates.some((u) => u.applicable && !appliedRef.current.includes(u.id))) {
        setTab("review");
        toast("The client changed an answer: review the update");
      } else if (outOfScope) {
        setTab("review");
        toast(`${outOfScope} change request${outOfScope > 1 ? "s" : ""} outside the locked scope`);
      }
      if (historyOn) void saveReview({ messages: msgs, analysis: a, brief: merged, applied: appliedRef.current, versions: nextVersions, scope: scopeRef.current }).then(() => setHistoryTick((t) => t + 1));
      if (fallback) toast(`${fallback}: showing a rules-only result worked out in your browser. Try again later for the full check.`);
    } finally {
      clearTimeout(timer);
      if (guard.current.owns(id)) setLoading(false);
    }
  }

  function cancel() {
    ctrl.current?.abort();
    guard.current.cancel();
    setLoading(false);
    if (!raw) setMessages([]);
    else setMessages(raw.messages.map((m) => m.originalText));
  }

  /** One click: the client's newer answer replaces the older one (only if it passed the Gate). */
  function setUpdate(id: string, undo: boolean) {
    if (!raw || !brief) return;
    const u = raw.updates.find((x) => x.id === id);
    if (!u || (!undo && !u.applicable)) return;
    const next = undo ? applied.filter((x) => x !== id) : [...new Set([...applied, id])];
    const view = applyUpdates(raw, next);
    const merged = mergeBrief(composeBrief(view), brief);
    setApplied(next);
    setBrief(merged);
    setVersions((v) => recordApplied(refreshCurrent(v, merged, view.readiness), { id, text: `${u.from.text} → ${u.to.text}` }, undo));
    toast(undo ? "Update undone" : "Update applied: brief and questions refreshed");
  }

  function openSaved(e: SavedReview) {
    ctrl.current?.abort();
    guard.current.reset();
    setMessages(e.messages);
    setRaw(normalize(e.analysis));
    setApplied(e.applied ?? []);
    setVersions(e.versions ?? onAnalysis([], e.messages, e.brief, e.analysis.readiness));
    setScope(e.scope ?? {});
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
    setRaw(null);
    setApplied([]);
    setVersions([]);
    setScope({});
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
  const scopeFindings = useMemo(() => (scope.locked && analysis ? checkScope(scope.locked, analysis) : []), [scope.locked, analysis]);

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

        {analysis && brief && !loading && <Summary a={analysis} attested={attested} questions={brief.questions.length} onAsk={() => {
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
                        ["versions", "Versions", versions.length, Clock],
                      ] as const
                    ).map(([k, label, n, Icon]) => (
                      <button
                        key={k}
                        role="tab"
                        aria-selected={tab === k}
                        onClick={() => setTab(k as Tab)}
                        className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[12.5px] font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-sm ${tab === k ? "bg-ink text-white shadow-card" : "text-ink-2 hover:bg-slate-50"}`}
                      >
                        <Icon size={15} className="hidden sm:block" />
                        {label}
                        <span className={`rounded-full px-1.5 text-[10.5px] tabular-nums sm:text-[11px] ${tab === k ? "bg-white/15" : "bg-slate-100 text-muted"}`}>{n}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div key={tab} className="fade-in">
                  {tab === "review" && (
                    <div className="flex flex-col gap-4">
                      {scope.locked && <ScopeCheck locked={scope.locked} findings={scopeFindings} />}
                      <ClientUpdates updates={analysis.updates} onApply={(id) => setUpdate(id, false)} onUndo={(id) => setUpdate(id, true)} />
                      <ReviewPanel
                        a={analysis}
                        hovered={hovered}
                        onHover={setHovered}
                        onInspect={setInspect}
                        attest={{
                          attested,
                          onAttest: (key, label, how, note) => {
                            setBrief((b) => (b ? attestDecision(b, key, label, how, note) : b));
                            toast(`${label}: confirmed by you`);
                          },
                          onUnattest: (key) => setBrief((b) => (b ? unattestDecision(b, key) : b)),
                        }}
                      />
                    </div>
                  )}
                  {tab === "brief" && (
                    <div className="flex flex-col gap-4">
                      <ScopePanel brief={brief} ver={Math.max(1, versions.length)} messagesCount={messages.length} scope={scope} setScope={setScope} />
                      <BriefEditor brief={brief} setBrief={setBrief} messages={analysis.messages} />
                    </div>
                  )}
                  {tab === "questions" && (
                    <QuestionsPanel brief={brief} setBrief={setBrief} ranked={analysis.questions} clientLang={analysis.language} pendingUpdates={analysis.updates.filter((u) => u.applicable && !u.applied).length} onReviewUpdates={() => setTab("review")} />
                  )}
                  {tab === "versions" && <VersionsPanel versions={versions} />}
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
  const lang = brief.lang ?? "en";
  const qs = brief.questions.filter((q) => inLang(q, lang).text.trim());
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur lg:hidden" data-testid="mobile-copy-bar">
      <div className="mx-auto flex max-w-xl gap-2">
        <Button variant="primary" className="flex-1" disabled={!qs.length} onClick={async () => (await copy(questionsAsText(qs, "whatsapp", lang))) && toast("Questions copied for WhatsApp")}>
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
