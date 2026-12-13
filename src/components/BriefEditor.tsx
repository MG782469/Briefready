"use client";
import { attestDecision } from "@/lib/attest";
import { useState } from "react";
import { SECTION_TITLE, briefToMarkdown, briefToPlain, type Brief, type BriefItem, type Section } from "@/lib/engine/composer";
import type { Message } from "@/lib/engine/types";
import { Alert, Ban, Check, CheckCircle, ChevronDown, Copy, Download, FileText, Help, Pencil, Plus, Quote, Scale, User, X } from "./icons";
import { Button, IconButton, toast, useCopy } from "./ui";

const SECTION_META: Record<Section, { help: string; Icon: typeof Check; tone: string }> = {
  deliverables: { help: "The client asked for these. Their own words are the receipt.", Icon: CheckCircle, tone: "text-ok bg-ok-soft" },
  decide: { help: "Said as a preference or a condition. Agree on these before quoting.", Icon: Scale, tone: "text-violet-700 bg-violet-50" },
  out: { help: "The client explicitly excluded these.", Icon: Ban, tone: "text-slate-600 bg-slate-100" },
  tbc: { help: "Open decisions. Nothing here is guessed.", Icon: Help, tone: "text-bad bg-bad-soft" },
};

function Provenance({ i }: { i: BriefItem }) {
  if (i.provenance === "client")
    return (
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]">
        <span className="inline-flex items-center gap-1 font-medium text-ok">
          <Quote size={11} /> client said
        </span>
        <span className="font-mono text-ink-2">“{i.quote}”</span>
        {i.messageId && <span className="font-mono text-[10px] text-muted">{i.messageId}</span>}
        {i.edited && (
          <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-1 text-violet-700">
            <Pencil size={10} /> wording edited by you
          </span>
        )}
        {i.replaces && (
          <span className="block w-full text-[11px] text-muted" title="The client changed this answer in a later message; you applied the update.">
            Client update (“{i.replaces.cue}”) applied by you · replaces {i.replaces.messageId}: <span className="font-mono line-through decoration-slate-300">“{i.replaces.quote}”</span>
          </span>
        )}
      </span>
    );
  if (i.provenance === "user_added")
    return (
      <span className="inline-flex items-center gap-1 rounded bg-brand-soft px-1.5 py-px text-[11px] font-medium text-brand">
        <User size={10} /> added by you · not from the client
      </span>
    );
  if (i.provenance === "user_attested")
    return (
      <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-1.5 py-px text-[11px] font-medium text-violet-700">
        <Check size={10} strokeWidth={3} /> confirmed by you · {i.attestation?.how}, {i.attestation?.date}
      </span>
    );
  return null;
}

function ItemRow({ i, onChange, onRemove, onAttest }: { i: BriefItem; onChange: (patch: Partial<BriefItem>) => void; onRemove: () => void; onAttest: (how: string, note: string) => void }) {
  const [attesting, setAttesting] = useState(false);
  const [how, setHow] = useState("call");
  const [note, setNote] = useState("");
  const open = i.section === "tbc" && i.provenance === "open";
  return (
    <li className="group -mx-2 rounded-xl px-2 py-1.5 transition hover:bg-slate-50">
      <div className="flex items-start gap-2.5">
        {i.section === "deliverables" ? (
          <input type="checkbox" checked={!!i.done} onChange={(e) => onChange({ done: e.target.checked })} className="mt-1.5 h-4 w-4 rounded accent-brand" aria-label={`Mark "${i.text}" done`} />
        ) : (
          <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${open ? (i.critical ? "bg-bad-500" : "bg-warn-500") : "bg-slate-300"}`} aria-hidden />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <input
            value={i.text}
            onChange={(e) =>
              onChange({
                text: e.target.value,
                edited: i.provenance === "client" ? e.target.value !== (i.originalText ?? i.text) : i.edited,
                originalText: i.originalText ?? i.text,
              })
            }
            className={`w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[14.5px] outline-none transition hover:border-line focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15 ${i.done ? "text-muted line-through" : "font-medium text-ink"}`}
            aria-label="Brief item text"
          />
          <div className="px-1">
            <Provenance i={i} />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          {open && (
            <button className="rounded-lg px-2 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-50" onClick={() => setAttesting((v) => !v)}>
              Agreed elsewhere?
            </button>
          )}
          <IconButton label={`Remove "${i.text}"`} tone="danger" onClick={onRemove}>
            <X size={15} />
          </IconButton>
        </div>
      </div>
      {attesting && (
        <div className="fade-in ml-4 mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-2.5 text-sm ring-1 ring-violet-200">
          <span className="w-full text-[12px] text-violet-800">Saved as “confirmed by you”, never as the client&apos;s words.</span>
          <select value={how} onChange={(e) => setHow(e.target.value)} className="h-8 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="Where it was confirmed">
            <option value="call">on a call</option>
            <option value="meeting">in a meeting</option>
            <option value="voice note">voice note</option>
            <option value="other chat">other chat</option>
          </select>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What was agreed, e.g. ₹25,000"
            className="h-8 min-w-40 flex-1 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-violet-400"
            aria-label="What was agreed"
          />
          <Button
            variant="dark"
            size="sm"
            disabled={!note.trim()}
            onClick={() => {
              onAttest(how, note.trim());
              setAttesting(false);
            }}
          >
            Save
          </Button>
        </div>
      )}
    </li>
  );
}

function AddRow({ onAdd, section }: { onAdd: (text: string) => void; section: Section }) {
  const [t, setT] = useState("");
  return (
    <form
      className="mt-1 flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (t.trim()) {
          onAdd(t.trim());
          setT("");
        }
      }}
    >
      <Plus size={14} className="ml-0.5 text-muted" />
      <input
        value={t}
        onChange={(e) => setT(e.target.value)}
        placeholder={section === "deliverables" ? "Add your own item (labelled “added by you”)" : "Add an item"}
        className="h-8 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 text-sm outline-none placeholder:text-slate-400 hover:border-line focus:border-brand focus:bg-white"
        aria-label={`Add an item to ${SECTION_TITLE[section]}`}
      />
      {t.trim() && (
        <Button type="submit" size="sm" variant="secondary">
          Add
        </Button>
      )}
    </form>
  );
}

export function BriefEditor({ brief, setBrief, messages }: { brief: Brief; setBrief: (b: Brief) => void; messages: Message[] }) {
  const copy = useCopy();
  const [allOpen, setAllOpen] = useState(false);
  const update = (id: string, patch: Partial<BriefItem>) => setBrief({ ...brief, items: brief.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  // a deleted client or open item is remembered, so a re-check after a reply does not bring it back
  const remove = (id: string) => {
    const it = brief.items.find((x) => x.id === id);
    const removed = it?.key && (it.provenance === "client" || it.provenance === "open") ? [...new Set([...(brief.removed ?? []), it.key])] : brief.removed;
    setBrief({ ...brief, items: brief.items.filter((x) => x.id !== id), removed });
  };
  const add = (section: Section, text: string) => setBrief({ ...brief, items: [...brief.items, { id: `u-${Date.now()}`, section, text, provenance: "user_added" }] });
  const attest = (id: string, how: string, note: string) => {
    const x = brief.items.find((i) => i.id === id);
    if (x?.decisionKey) return setBrief(attestDecision(brief, x.decisionKey, x.text.split(" — ")[0], how, note));
    const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    setBrief({
      ...brief,
      items: brief.items.map((x) =>
        x.id === id ? { ...x, section: "deliverables", provenance: "user_attested", text: `${x.text.split(" — ")[0]}: ${note}`, attestation: { how, date, note } } : x,
      ),
    });
  };
  const md = () => briefToMarkdown(brief, messages);
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const n = (s: Section) => brief.items.filter((i) => i.section === s).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={async () => (await copy(md())) && toast("Brief copied as Markdown")}>
          <Copy size={15} /> Copy brief
        </Button>
        <Button onClick={async () => (await copy(briefToPlain(brief))) && toast("Copied as plain text")}>
          <FileText size={15} /> Plain text
        </Button>
        <Button
          onClick={() => {
            const blob = new Blob([md()], { type: "text/markdown" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = "project-brief.md";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            toast("Downloaded project-brief.md");
          }}
        >
          <Download size={15} /> .md
        </Button>
        <span className="ml-auto hidden text-xs text-muted md:inline">Click any line to edit it</span>
      </div>

      <article className="card overflow-hidden">
        <header className="border-b border-line bg-linear-to-b from-slate-50/80 to-white px-5 pb-4 pt-5 sm:px-7">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Project brief · draft</p>
            <p className="font-mono text-[11px] text-muted">{today}</p>
          </div>
          <input
            value={brief.title}
            onChange={(e) => setBrief({ ...brief, title: e.target.value })}
            className="-mx-1 mt-1.5 w-full rounded-md border border-transparent bg-transparent px-1 text-2xl font-bold tracking-tight outline-none hover:border-line focus:border-brand focus:bg-white"
            aria-label="Brief title"
          />
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            <span className="rounded-full bg-ok-soft px-2 py-0.5 font-medium text-ok">{n("deliverables")} deliverables</span>
            {n("decide") > 0 && <span className="rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700">{n("decide")} to agree</span>}
            {n("out") > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">{n("out")} out of scope</span>}
            <span className="rounded-full bg-bad-soft px-2 py-0.5 font-medium text-bad">{brief.items.filter((i) => i.section === "tbc" && i.critical).length} blocking</span>
          </div>
          <div className="mt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Original request</p>
            {messages.map((m) => (
              <blockquote key={m.id} className="mt-1.5 whitespace-pre-wrap border-l-[3px] border-line-2 pl-3 text-[13.5px] italic leading-relaxed text-ink-2">
                {m.originalText}
                <span className="ml-1.5 font-mono text-[10px] not-italic text-muted">{m.id}</span>
              </blockquote>
            ))}
          </div>
        </header>

        {(["deliverables", "decide", "out", "tbc"] as Section[]).map((s) => {
          const list = brief.items.filter((i) => i.section === s);
          if (!list.length && (s === "decide" || s === "out")) return null;
          const { Icon, tone, help } = SECTION_META[s];
          const must = s === "tbc" ? list.filter((i) => i.critical || i.provenance !== "open") : list;
          const rest = s === "tbc" ? list.filter((i) => !i.critical && i.provenance === "open") : [];
          return (
            <section key={s} className="border-b border-line px-5 py-4 last:border-b-0 sm:px-7" aria-label={SECTION_TITLE[s]}>
              <div className="flex items-center gap-2.5">
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tone}`}>
                  <Icon size={15} />
                </span>
                <h3 className="font-semibold tracking-tight">{SECTION_TITLE[s]}</h3>
                <span className="text-sm tabular-nums text-muted">{list.length}</span>
              </div>
              <p className="ml-[38px] text-[12.5px] text-muted">{help}</p>
              {s === "tbc" && must.length > 0 && <p className="ml-[38px] mt-3 text-[11px] font-semibold uppercase tracking-wider text-bad">Must settle before quoting</p>}
              <ul className="ml-[30px] mt-1.5 flex flex-col">
                {must.map((i) => (
                  <ItemRow key={i.id} i={i} onChange={(p) => update(i.id, p)} onRemove={() => remove(i.id)} onAttest={(how, note) => attest(i.id, how, note)} />
                ))}
                {!list.length && (
                  <li className="flex items-center gap-2 py-1.5 text-sm text-muted">
                    {s === "tbc" ? (
                      <>
                        <CheckCircle size={15} className="text-ok" /> Nothing open. Ready to quote.
                      </>
                    ) : (
                      <>
                        <Alert size={15} /> Nothing confirmed yet.
                      </>
                    )}
                  </li>
                )}
              </ul>
              {rest.length > 0 && (
                <div className="ml-[38px] mt-3">
                  <button onClick={() => setAllOpen((v) => !v)} className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-warn" aria-expanded={allOpen}>
                    Also to confirm · {rest.length}
                    <ChevronDown size={13} className={`transition ${allOpen ? "rotate-180" : ""}`} />
                  </button>
                  {allOpen ? (
                    <ul className="-ml-2 mt-1 flex flex-col">
                      {rest.map((i) => (
                        <ItemRow key={i.id} i={i} onChange={(p) => update(i.id, p)} onRemove={() => remove(i.id)} onAttest={(how, note) => attest(i.id, how, note)} />
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {rest.map((i) => (
                        <span key={i.id} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[12px] text-ink-2">
                          {i.text.split(" — ")[0]}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
              <div className="ml-[30px]">
                <AddRow onAdd={(t) => add(s, t)} section={s} />
              </div>
            </section>
          );
        })}

        <section className="bg-slate-50/60 px-5 py-4 sm:px-7">
          <label htmlFor="notes" className="flex items-center gap-2 text-sm font-semibold">
            <Pencil size={14} className="text-muted" /> Your notes <span className="text-xs font-normal text-muted">exported as “added by you”</span>
          </label>
          <textarea
            id="notes"
            value={brief.notes}
            onChange={(e) => setBrief({ ...brief, notes: e.target.value })}
            rows={3}
            className="mt-2 w-full rounded-xl border border-line bg-white p-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
            placeholder="Pricing assumptions, internal notes…"
          />
        </section>
      </article>
    </div>
  );
}
