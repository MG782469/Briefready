"use client";
/**
 * The page the CLIENT opens (Scope Lock). The brief arrives inside the link's #fragment, which the
 * browser never sends to a server. Answers stay in this tab until the client sends the WhatsApp reply.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCircle, Copy, Download, Info, Lock, Pencil, Quote, Send, Shield } from "./icons";
import { Button, Logo, Toaster, toast, useCopy } from "./ui";
import { codeFromLink, decodeScope, isProtected, replyCode, replyMessage, SCOPE_SECTION, scopeHash, unprotectCode, type Answer, type ScopeDoc, type ScopeLine } from "@/lib/engine/scope";

type Loaded = { state: "loading" } | { state: "invalid" } | { state: "pin"; code: string } | { state: "ok"; doc: ScopeDoc; hash: string };

export function ScopeView() {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [answers, setAnswers] = useState<(Answer | null)[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [sent, setSent] = useState(false);
  const [preview, setPreview] = useState(false);
  const copy = useCopy();

  const show = useCallback((doc: ScopeDoc) => {
    const hash = scopeHash(doc);
    setLoaded({ state: "ok", doc, hash });
    const params = new URLSearchParams(window.location.search);
    setPreview(params.has("print") || params.has("preview"));
    try {
      const saved = JSON.parse(sessionStorage.getItem(`briefready.scope.${hash}`) ?? "null");
      setAnswers(saved?.answers?.length === doc.lines.length ? saved.answers : doc.lines.map(() => null));
      setNotes(saved?.notes ?? {});
      setSent(!!saved?.sent);
    } catch {
      setAnswers(doc.lines.map(() => null));
    }
    if (params.has("print")) setTimeout(() => window.print(), 400);
  }, []);

  // read the fragment (and follow it if the client pastes another link into the same tab)
  useEffect(() => {
    const load = async () => {
      const code = codeFromLink(window.location.hash);
      // a link locked with a PIN: nothing is shown until the client types the PIN
      if (code && isProtected(code)) return setLoaded({ state: "pin", code });
      const doc = code ? await decodeScope(code) : null;
      if (!doc) return setLoaded({ state: "invalid" });
      show(doc);
    };
    void load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [show]);

  // a refresh keeps the client's ticks (this tab only)
  useEffect(() => {
    if (loaded.state !== "ok" || !answers.length) return;
    try {
      sessionStorage.setItem(`briefready.scope.${loaded.hash}`, JSON.stringify({ answers, notes, sent }));
    } catch {
      /* private mode: answers simply do not survive a refresh */
    }
  }, [loaded, answers, notes, sent]);

  const done = answers.filter(Boolean).length;
  const complete = loaded.state === "ok" && answers.length > 0 && done === answers.length;
  const message = useMemo(() => (loaded.state === "ok" && complete ? replyMessage(loaded.doc, answers as Answer[], notes) : ""), [loaded, complete, answers, notes]);

  if (loaded.state === "loading") return <Shell><p className="py-20 text-center text-sm text-muted">Opening the scope…</p></Shell>;
  if (loaded.state === "pin") return <PinGate code={loaded.code} onOpen={show} />;
  if (loaded.state === "invalid")
    return (
      <Shell>
        <div className="card mx-auto mt-10 max-w-md p-6 text-center" role="alert">
          <Info size={22} className="mx-auto text-warn" />
          <h1 className="mt-2 text-lg font-bold">This link is incomplete</h1>
          <p className="mt-1 text-sm text-ink-2">Part of the link is missing or was changed, so the scope cannot be shown. Ask your freelancer to send the link again, and open it in full.</p>
        </div>
      </Shell>
    );

  const { doc, hash } = loaded;
  const set = (i: number, a: Answer) => {
    setAnswers((xs) => xs.map((x, j) => (j === i ? a : x)));
    setSent(false);
  };
  const changes = answers.filter((a) => a === "c").length;

  return (
    <Shell>
      <section className="card overflow-hidden">
        <div className="border-b border-line bg-linear-to-b from-slate-50/80 to-white px-5 pb-4 pt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Scope check · v{doc.ver}</p>
          <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{doc.t}</h1>
          <p className="mt-1 font-mono text-[11px] text-muted">
            {doc.at} · {doc.lines.length} line{doc.lines.length === 1 ? "" : "s"} · ref {hash}
          </p>
        </div>
        <div className="px-5 py-4 text-[14px] leading-relaxed text-ink-2 print:hidden">
          <p>
            Your freelancer wrote down what you asked for. <b className="text-ink">Each line shows your own words.</b> Tick <b className="text-ok">Yes</b> if a line is right, or <b className="text-warn">Change</b> if it is not,
            then send the reply on WhatsApp. This is what the quote will be based on.
          </p>
          <p className="mt-2 flex items-start gap-1.5 text-[12.5px] text-muted">
            <Shield size={14} className="mt-0.5 shrink-0" /> No account and no database: the scope is inside this link, and nothing you tick leaves your phone until you send the reply yourself.
          </p>
          {!preview && (
            <Button size="sm" className="mt-3" onClick={() => setAnswers(doc.lines.map((_, i) => (answers[i] === "c" ? "c" : "y")))}>
              {/* a line already marked "Change" keeps its change and its note */}
              <CheckCircle size={14} /> {answers.some((a) => a === "c") ? "Mark the rest as right" : "Everything is right"}
            </Button>
          )}
        </div>
      </section>

      {(["deliverables", "decide", "out"] as const).map((s) => {
        const lines = doc.lines.filter((l) => l.s === s);
        if (!lines.length) return null;
        return (
          <section key={s} className="mt-5" aria-label={SCOPE_SECTION[s]}>
            <h2 className="px-1 text-[12px] font-semibold uppercase tracking-wider text-muted">{SCOPE_SECTION[s]}</h2>
            <ol className="mt-2 flex flex-col gap-2.5">
              {lines.map((l) => (
                <LineCard
                  key={l.n}
                  line={l}
                  answer={answers[l.n - 1] ?? null}
                  note={notes[l.n] ?? ""}
                  preview={preview}
                  onAnswer={(a) => set(l.n - 1, a)}
                  onNote={(t) => {
                    setNotes((n) => ({ ...n, [l.n]: t.slice(0, 300) }));
                    setSent(false);
                  }}
                />
              ))}
            </ol>
          </section>
        );
      })}

      {doc.open.length > 0 && (
        <section className="mt-5 rounded-2xl bg-white/60 p-4 ring-1 ring-line" aria-label="Still to agree">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-muted">Still to agree (not part of this check)</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            {doc.open.length} point{doc.open.length === 1 ? " is" : "s are"} not decided yet. Your freelancer will ask you about {doc.open.length === 1 ? "it" : "them"} separately.
          </p>
          <details className="mt-1.5 text-[13px] text-ink-2 print:hidden">
            <summary className="cursor-pointer text-[12.5px] font-semibold text-brand">Show them</summary>
            <p className="mt-1.5">{doc.open.map((o) => o.x).join(" · ")}</p>
          </details>
          {/* a closed <details> is not printed, so the PDF gets its own copy of the list */}
          <ul className="mt-1.5 hidden list-disc pl-5 text-[13px] text-ink-2 print:block">
            {doc.open.map((o, i) => (
              <li key={i}>{o.x}</li>
            ))}
          </ul>
        </section>
      )}

      {complete && (
        <section className="mt-5 hidden rounded-2xl bg-white p-4 ring-1 ring-line print:block">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Reply code</p>
          <p className="mt-1 font-mono text-lg font-bold">{replyCode(hash, answers as Answer[])}</p>
        </section>
      )}

      {/* the reply: sticky on phones, never printed */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-lift print:hidden">
        {preview ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] text-ink-2">Preview: this is what your client sees.</p>
            <Button size="sm" className="ml-auto" onClick={() => window.print()}>
              <Download size={14} /> Save as PDF
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold" aria-live="polite">
                {done} of {doc.lines.length} answered{changes ? ` · ${changes} to change` : ""}
              </span>
              {complete && <span className="font-mono text-[12px] text-muted">{replyCode(hash, answers as Answer[])}</span>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:flex">
              <a
                href={complete ? `https://wa.me/?text=${encodeURIComponent(message)}` : undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!complete}
                onClick={(e) => {
                  if (!complete) {
                    e.preventDefault();
                    toast("Answer every line first");
                    return;
                  }
                  setSent(true);
                }}
                className={`col-span-2 inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-5 text-[15px] font-semibold text-white transition ${complete ? "bg-[#1fa855] hover:bg-[#178a45]" : "cursor-not-allowed bg-slate-300"}`}
              >
                <Send size={16} /> Send reply on WhatsApp
              </a>
              <Button
                size="md"
                disabled={!complete}
                onClick={async () => {
                  if (await copy(message)) {
                    setSent(true);
                    toast("Reply copied: paste it to your freelancer");
                  }
                }}
              >
                <Copy size={15} /> Copy reply
              </Button>
              <Button size="md" onClick={() => window.print()} aria-label="Save as PDF">
                <Download size={15} /> PDF
              </Button>
            </div>
            {sent && (
              <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-ok">
                <Check size={13} strokeWidth={3} /> Reply ready. If you change a tick, send it again.
              </p>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

function LineCard({ line, answer, note, preview, onAnswer, onNote }: { line: ScopeLine; answer: Answer | null; note: string; preview: boolean; onAnswer: (a: Answer) => void; onNote: (t: string) => void }) {
  const ring = answer === "y" ? "ring-ok/40" : answer === "c" ? "ring-warn/50" : "ring-line";
  return (
    <li className={`rounded-2xl bg-white p-4 shadow-card ring-1 ${ring} break-inside-avoid`} data-testid={`scope-line-${line.n}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 font-mono text-[12px] text-muted">{line.n}.</span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">{line.x}</p>
          {line.q ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-[13px] italic text-ink-2">
              <Quote size={12} className="mt-1 shrink-0 text-muted" />
              <span>
                You said: “{line.q}”{line.m && line.m !== "m1" ? <span className="ml-1 font-mono text-[10px] not-italic text-muted">({line.m})</span> : null}
              </span>
            </p>
          ) : (
            <p className="mt-1.5 text-[12.5px] text-muted">Added by your freelancer (not in your messages)</p>
          )}
          {answer && <p className={`mt-1.5 hidden text-[12px] font-semibold print:block ${answer === "y" ? "text-ok" : "text-warn"}`}>{answer === "y" ? "✅ Right" : `✏️ Change${note ? `: ${note}` : ""}`}</p>}
        </div>
      </div>
      {!preview && (
        <div className="mt-3 grid grid-cols-2 gap-2 print:hidden" role="group" aria-label={`Line ${line.n}: is this right?`}>
          <button
            type="button"
            aria-pressed={answer === "y"}
            onClick={() => onAnswer("y")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ring-1 transition ${answer === "y" ? "bg-ok text-white ring-ok" : "bg-white text-ink ring-line hover:bg-ok-soft"}`}
          >
            <Check size={15} strokeWidth={3} /> Yes, right
          </button>
          <button
            type="button"
            aria-pressed={answer === "c"}
            onClick={() => onAnswer("c")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ring-1 transition ${answer === "c" ? "bg-warn text-white ring-warn" : "bg-white text-ink ring-line hover:bg-warn-soft"}`}
          >
            <Pencil size={14} /> Change
          </button>
        </div>
      )}
      {answer === "c" && !preview && (
        <label className="mt-2 block print:hidden">
          <span className="sr-only">What should change in line {line.n}?</span>
          <textarea
            value={note}
            onChange={(e) => onNote(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="What should change? (optional)"
            className="w-full resize-none rounded-xl border border-line bg-paper/60 px-3 py-2 text-[14px] outline-none focus:border-warn focus:bg-white"
          />
        </label>
      )}
    </li>
  );
}

/** Asks for the PIN of a locked link. The PIN is checked in this browser only; a wrong PIN shows nothing. */
function PinGate({ code, onOpen }: { code: string; onOpen: (doc: ScopeDoc) => void }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const submit = async () => {
    if (!pin.trim() || busy) return;
    setBusy(true);
    setWrong(false);
    const inner = await unprotectCode(code, pin);
    const doc = inner ? await decodeScope(inner) : null;
    setBusy(false);
    if (doc) onOpen(doc);
    else setWrong(true);
  };
  return (
    <Shell>
      <form
        className="card mx-auto mt-10 max-w-md p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Lock size={22} className="text-brand" />
        <h1 className="mt-2 text-lg font-bold">This scope is protected with a PIN</h1>
        <p className="mt-1 text-sm text-ink-2">Your freelancer sends the PIN separately from the link, for example on a call or in another message.</p>
        <label htmlFor="scope-pin" className="mt-4 block text-[13px] font-semibold">
          PIN
        </label>
        <input
          id="scope-pin"
          type="password"
          autoComplete="off"
          autoFocus
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setWrong(false);
          }}
          className="mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-[15px] tracking-widest focus:border-brand focus:outline-none"
        />
        {wrong && (
          <p className="mt-2 text-[13px] text-bad" role="alert">
            That PIN does not open this link. Check the PIN with your freelancer, and that the link was opened in full.
          </p>
        )}
        <Button type="submit" variant="primary" className="mt-4 w-full" disabled={!pin.trim() || busy}>
          {busy ? "Checking…" : "Open the scope"}
        </Button>
        <p className="mt-3 flex items-start gap-1.5 text-[12px] text-muted">
          <Shield size={13} className="mt-0.5 shrink-0" /> The PIN is checked on this phone. It is never sent anywhere.
        </p>
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen pb-6">
      <header className="border-b border-line bg-white/85 print:border-0">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <Logo />
          <span className="ml-auto inline-flex items-center gap-1 text-[12px] text-muted">
            <Lock size={12} /> read-only scope
          </span>
        </div>
      </header>
      <div className="mx-auto max-w-2xl px-4 pt-5">{children}</div>
      <Toaster />
    </main>
  );
}
