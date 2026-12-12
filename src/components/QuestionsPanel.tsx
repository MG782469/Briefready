"use client";
import { useState } from "react";
import type { Brief, BriefQuestion } from "@/lib/engine/composer";
import { CLIENT_LANG_NAME, QLANGS, QLANG_NAME, type ClientLang, type QLang } from "@/lib/engine/i18n";
import { inLang, questionsAsText } from "@/lib/engine/questions";
import type { Question } from "@/lib/engine/types";
import { ArrowDown, ArrowUp, Info, Mail, Message, Pencil, Plus, Send, Trash } from "./icons";
import { Button, IconButton, toast, useCopy } from "./ui";

function QuestionCard({
  q,
  i,
  total,
  why,
  lang,
  onChange,
  onMove,
  onRemove,
}: {
  q: BriefQuestion;
  i: number;
  total: number;
  why?: Question;
  lang: QLang;
  onChange: (patch: Partial<BriefQuestion>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [editOpts, setEditOpts] = useState(false);
  const view = inLang(q, lang);
  // English edits make the fixed translations stale, so they are dropped; edits in another
  // language change only that language's text.
  const edit = (p: { text?: string; options?: string[] }) =>
    lang === "en"
      ? onChange({ ...p, edited: true, tr: undefined })
      : onChange({ edited: true, tr: { ...q.tr, [lang]: { text: p.text ?? view.text, options: p.options ?? view.options } } });
  return (
    <li className="card group fade-in p-4" style={{ animationDelay: `${i * 40}ms` }}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${i < 3 ? "bg-brand text-white" : "bg-slate-100 text-ink-2"}`}>{i + 1}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <textarea
            value={view.text}
            rows={2}
            autoFocus={q.added && !q.text}
            placeholder="Type your question…"
            lang={lang === "hinglish" ? "hi-Latn" : lang}
            onChange={(e) => edit({ text: e.target.value })}
            className="-mx-1 w-full resize-none rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[14.5px] font-medium leading-snug outline-none hover:border-line focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
            aria-label={`Question ${i + 1}`}
          />
          {editOpts ? (
            <input
              value={view.options.join(" / ")}
              autoFocus
              onBlur={() => setEditOpts(false)}
              onKeyDown={(e) => e.key === "Enter" && setEditOpts(false)}
              onChange={(e) => edit({ options: e.target.value.split("/").map((s) => s.trim()).filter(Boolean) })}
              placeholder="Answer options, separated by /"
              className="h-8 w-full rounded-lg border border-brand bg-white px-2 text-[13px] outline-none ring-2 ring-brand/15"
              aria-label={`Answer options for question ${i + 1}`}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {view.options.map((o) => (
                <span key={o} className="rounded-full border border-line bg-white px-2.5 py-0.5 text-[12.5px] text-ink-2">
                  {o}
                </span>
              ))}
              <button onClick={() => setEditOpts(true)} className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium text-muted hover:bg-slate-100 hover:text-ink">
                <Pencil size={11} /> {view.options.length ? "Edit options" : "Add options"}
              </button>
            </div>
          )}
          {!view.translated && view.text.trim() && (
            <p className="text-[11.5px] font-medium text-amber-700">No {QLANG_NAME[lang]} version: this one goes in English unless you rewrite it here.</p>
          )}
          {why && !q.added && (
            <p className="flex items-start gap-1.5 text-[11.5px] text-muted">
              <Info size={12} className="mt-px" />
              <span>
                Ranked here: {why.why} <span className="font-mono">priority {why.priority}</span>
              </span>
            </p>
          )}
          {q.added && <p className="text-[11.5px] font-medium text-brand">Added by you</p>}
        </div>
        <div className="flex shrink-0 flex-col opacity-100 transition sm:opacity-40 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <IconButton label="Move up" onClick={() => onMove(-1)} className={i === 0 ? "invisible" : ""}>
            <ArrowUp size={15} />
          </IconButton>
          <IconButton label="Move down" onClick={() => onMove(1)} className={i === total - 1 ? "invisible" : ""}>
            <ArrowDown size={15} />
          </IconButton>
          <IconButton label="Remove question" tone="danger" onClick={onRemove}>
            <Trash size={14} />
          </IconButton>
        </div>
      </div>
    </li>
  );
}

/** Renders WhatsApp's *bold* and _italic_ markers the way the app shows them. */
function WhatsAppText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, i) =>
        /^\*[^*]+\*$/.test(part) ? (
          <b key={i}>{part.slice(1, -1)}</b>
        ) : /^_[^_]+_$/.test(part) ? (
          <i key={i} className="text-ink-2">
            {part.slice(1, -1)}
          </i>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export function QuestionsPanel({
  brief,
  setBrief,
  ranked,
  pendingUpdates = 0,
  onReviewUpdates,
  clientLang,
}: {
  brief: Brief;
  setBrief: (b: Brief) => void;
  ranked: Question[];
  pendingUpdates?: number;
  onReviewUpdates?: () => void;
  clientLang?: ClientLang;
}) {
  const copy = useCopy();
  const [style, setStyle] = useState<"whatsapp" | "email">("whatsapp");
  const qs = brief.questions;
  const lang: QLang = brief.lang ?? "en";
  const set = (questions: BriefQuestion[]) => setBrief({ ...brief, questions });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= qs.length) return;
    const next = [...qs];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  const usable = qs.filter((q) => inLang(q, lang).text.trim());
  const preview = questionsAsText(usable, style, lang);

  return (
    <div className="flex flex-col gap-3">
      {pendingUpdates > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-brand-soft px-3.5 py-2 text-[13px] text-brand ring-1 ring-brand/15" role="status">
          <Info size={15} /> The client changed {pendingUpdates === 1 ? "an answer" : `${pendingUpdates} answers`}. Apply {pendingUpdates === 1 ? "it" : "them"} first so these questions are up to date.
          {onReviewUpdates && (
            <button className="font-semibold underline underline-offset-2" onClick={onReviewUpdates}>
              Review updates
            </button>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!usable.length} onClick={async () => (await copy(questionsAsText(usable, "whatsapp", lang))) && toast("Copied for WhatsApp")}>
          <Message size={15} /> Copy for WhatsApp
        </Button>
        <Button disabled={!usable.length} onClick={async () => (await copy(questionsAsText(usable, "email", lang))) && toast("Copied for email")}>
          <Mail size={15} /> Copy for email
        </Button>
        <span className="ml-auto hidden text-xs text-muted md:inline">The tool never contacts your client</span>
      </div>
      <div className="flex flex-wrap items-center gap-2" data-testid="question-lang">
        <span className="text-[13px] font-medium text-ink-2">Send in</span>
        <div className="flex flex-wrap rounded-lg bg-slate-100 p-0.5 text-[13px] font-semibold" role="radiogroup" aria-label="Language of the questions">
          {QLANGS.map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={lang === l}
              lang={l === "hinglish" ? "hi-Latn" : l}
              onClick={() => setBrief({ ...brief, lang: l })}
              className={`rounded-md px-2.5 py-1 transition ${lang === l ? "bg-white text-ink shadow-card" : "text-muted hover:text-ink"}`}
            >
              {QLANG_NAME[l]}
            </button>
          ))}
        </div>
        {clientLang && clientLang !== "en" && (
          <span className="text-[12px] text-muted">
            Client writes in {CLIENT_LANG_NAME[clientLang]}. The brief stays in English.
          </span>
        )}
      </div>
      <p className="text-[13px] text-muted">
        {qs.length ? `${qs.length} question${qs.length === 1 ? "" : "s"}, most important first` : "No open questions"}: ranked by how much each answer unblocks, divided by how hard it is to answer. Edit anything before you send.
      </p>

      <ol className="flex flex-col gap-2">
        {qs.map((q, i) => (
          <QuestionCard
            key={q.id}
            q={q}
            i={i}
            total={qs.length}
            why={ranked.find((x) => x.id === q.id)}
            lang={lang}
            onChange={(p) => set(qs.map((x) => (x.id === q.id ? { ...x, ...p } : x)))}
            onMove={(d) => move(i, d)}
            onRemove={() => set(qs.filter((x) => x.id !== q.id))}
          />
        ))}
      </ol>
      <button
        onClick={() => set([...qs, { id: `uq-${Date.now()}`, text: "", options: [], added: true }])}
        className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line-2 py-3 text-sm font-semibold text-ink-2 transition hover:border-brand/50 hover:bg-white hover:text-brand"
      >
        <Plus size={15} /> Add a question
      </button>

      {usable.length > 0 && (
        <section className="card mt-2 overflow-hidden" aria-label="Message preview">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Send size={14} className="text-brand" /> What your client will get
            </p>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold" role="tablist" aria-label="Preview format">
              {(["whatsapp", "email"] as const).map((k) => (
                <button key={k} role="tab" aria-selected={style === k} onClick={() => setStyle(k)} className={`rounded-md px-2.5 py-1 transition ${style === k ? "bg-white text-ink shadow-card" : "text-muted"}`}>
                  {k === "whatsapp" ? "WhatsApp" : "Email"}
                </button>
              ))}
            </div>
          </div>
          {style === "whatsapp" ? (
            <div className="grid-dots flex justify-end bg-[#efeae2] p-4">
              <div lang={lang === "hinglish" ? "hi-Latn" : lang} className="max-w-[88%] whitespace-pre-wrap rounded-[18px_4px_18px_18px] bg-[#d9fdd3] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink shadow-card">
                <WhatsAppText text={preview} />
                <span className="mt-1 block text-right text-[10px] text-[#5d7a5a]">now ✓✓</span>
              </div>
            </div>
          ) : (
            <pre lang={lang === "hinglish" ? "hi-Latn" : lang} className="whitespace-pre-wrap bg-white p-4 font-sans text-[13.5px] leading-relaxed text-ink-2">{preview}</pre>
          )}
        </section>
      )}
    </div>
  );
}
