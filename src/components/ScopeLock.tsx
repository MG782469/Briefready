"use client";
/**
 * Freelancer side of Scope Lock: send the brief for sign-off, read the client's reply code, lock the
 * agreed lines, and later see each new client message labelled against the locked scope.
 */
import { useMemo, useState } from "react";
import { Alert, Check, CheckCircle, ChevronDown, Copy, Download, Eye, Lock, Pencil, Quote, Send } from "./icons";
import { Button, Tag, toast, useCopy } from "./ui";
import type { Brief } from "@/lib/engine/composer";
import {
  buildScope,
  changeRequestMessage,
  encodeScope,
  lockScope,
  parseReply,
  PIN_MIN,
  protectCode,
  scopeHash,
  scopeLink,
  shareMessage,
  verifyReply,
  type LockedScope,
  type ScopeFinding,
  type ScopeReply,
  type ScopeState,
} from "@/lib/engine/scope";

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);
/** 8 random digits: easy to say on a call or type on a phone. */
const randomPin = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => n % 10).join("");

async function openScope(brief: Brief, ver: number, mode: "print" | "preview") {
  // open the tab first (popup blockers allow it only inside the click), then point it at the link
  const w = window.open("about:blank", "_blank");
  const code = await encodeScope(buildScope(brief, ver, new Date()));
  const url = `${origin()}/scope?${mode}=1#d=${code}`;
  if (w) w.location.href = url;
  else window.location.href = url;
}

export function ScopePanel({ brief, ver, messagesCount, scope, setScope }: { brief: Brief; ver: number; messagesCount: number; scope: ScopeState; setScope: (s: ScopeState) => void }) {
  const copy = useCopy();
  const [replyText, setReplyText] = useState("");
  const [reply, setReply] = useState<{ parsed: ScopeReply } | { error: string } | null>(null);
  const [confirmUnlock, setConfirmUnlock] = useState(false);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const pinShort = pin.trim().length > 0 && pin.trim().length < PIN_MIN;
  const current = useMemo(() => buildScope(brief, ver, new Date(scope.sent?.at ?? Date.now())), [brief, ver, scope.sent?.at]);
  const signable = current.lines.length;
  const stale = !!scope.sent && scopeHash({ ...current, at: scope.sent.doc.at }) !== scopeHash(scope.sent.doc);
  const link = scope.sent ? scopeLink(origin(), scope.sent.code) : "";

  async function create() {
    // a new link for a changed brief keeps the PIN of the one it replaces
    const p = (pin.trim() || scope.sent?.pin || "").trim();
    if (p && p.length < PIN_MIN) return;
    const doc = buildScope(brief, ver, new Date());
    const plain = await encodeScope(doc);
    const code = p ? await protectCode(plain, p) : plain;
    setScope({ ...scope, sent: { doc, code, at: new Date().toISOString(), ...(p ? { pin: p } : {}) } });
    setReply(null);
    setReplyText("");
    toast(p ? "Sign-off link ready, locked with a PIN: send the PIN separately" : "Sign-off link ready: send it to the client");
  }

  function check() {
    if (!scope.sent) return;
    const parsed = parseReply(replyText);
    if (!parsed) return setReply({ error: "No reply code found. It looks like BR-abc123-YYCY and is at the end of the client's message." });
    const v = verifyReply(scope.sent.doc, parsed);
    setReply(v.ok ? { parsed } : { error: v.reason });
  }

  function lock() {
    if (!scope.sent || !reply || !("parsed" in reply)) return;
    setScope({ ...scope, locked: lockScope(scope.sent.doc, reply.parsed, messagesCount, new Date()) });
    setReply(null);
    setReplyText("");
    toast("Scope locked: later messages are checked against it");
  }

  // ------------------------------------------------------------------ locked
  if (scope.locked) {
    const L = scope.locked;
    return (
      <section className="card overflow-hidden ring-1 ring-ok/30" aria-label="Scope Lock" data-testid="scope-locked">
        <div className="flex flex-wrap items-center gap-2 bg-ok-soft/70 px-4 py-3">
          <Lock size={16} className="text-ok" />
          <p className="text-sm font-semibold text-ok">
            Scope locked · v{L.ver} · {new Date(L.lockedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
          </p>
          <span className="text-[12px] text-ink-2">
            {L.lines.length} line{L.lines.length === 1 ? "" : "s"} agreed by the client{L.changes.length ? ` · ${L.changes.length} change request${L.changes.length > 1 ? "s" : ""}` : ""}
          </span>
          <span className="ml-auto font-mono text-[11px] text-muted">ref {L.hash}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <p className="mr-auto text-[13px] text-ink-2">New client messages are labelled in scope, out of scope (change request) or unclear in the Review tab.</p>
          <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <ChevronDown size={14} className={open ? "rotate-180" : ""} /> {open ? "Hide" : "Show"} lines
          </Button>
          {confirmUnlock ? (
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setScope({ sent: scope.sent });
                setConfirmUnlock(false);
                toast("Scope unlocked");
              }}
            >
              Click again to unlock
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setConfirmUnlock(true)}>
              Unlock
            </Button>
          )}
        </div>
        {open && (
          <ol className="border-t border-line px-4 py-3 text-[13px]">
            {L.lines.map((l) => (
              <li key={l.n} className="flex gap-2 py-1">
                <Check size={13} strokeWidth={3} className="mt-1 text-ok" />
                <span>
                  <b className="font-semibold">{l.x}</b>
                  {l.q && <span className="ml-1.5 italic text-muted">“{l.q}”</span>}
                </span>
              </li>
            ))}
            {L.changes.map((c) => (
              <li key={c.n} className="flex gap-2 py-1 text-warn">
                <Pencil size={13} className="mt-1" />
                <span>
                  {c.x}
                  {c.note && <span className="ml-1.5 text-ink-2">→ {c.note}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  // ------------------------------------------------------------------ send + paste reply
  const r = reply && "parsed" in reply ? reply.parsed : null;
  const yes = r ? r.answers.filter((a) => a === "y").length : 0;
  return (
    <section className="card p-4" aria-label="Scope Lock" data-testid="scope-panel">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Lock size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Scope Lock: get the client&apos;s sign-off before you quote</h3>
          <p className="mt-0.5 text-[13px] text-ink-2">
            The client opens a link on their phone, sees every line with their own words, ticks yes or change, and sends you the reply on WhatsApp. No account, and nothing is stored on a server.
          </p>
        </div>
      </div>

      <ol className="mt-3 flex flex-col gap-3">
        <li className="rounded-xl bg-paper/70 p-3 ring-1 ring-line">
          <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">1 · Send the scope</p>
          {signable === 0 ? (
            <p className="mt-1 text-[13px] text-ink-2">Nothing is confirmed yet. Settle at least one line (or add your own) before asking for a sign-off.</p>
          ) : !scope.sent ? (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px]">
                <label htmlFor="scope-pin-set" className="font-semibold text-ink-2">
                  PIN (optional)
                </label>
                <input
                  id="scope-pin-set"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={`at least ${PIN_MIN} characters`}
                  autoComplete="off"
                  className="h-8 w-44 rounded-lg border border-line bg-white px-2 font-mono text-[12.5px] focus:border-brand focus:outline-none"
                />
                <Button size="sm" variant="ghost" onClick={() => setPin(randomPin())}>
                  Make one
                </Button>
                <span className={pinShort ? "text-warn" : "text-muted"}>
                  {pinShort ? `The PIN needs at least ${PIN_MIN} characters.` : "Only someone with the PIN can open the link. Send the PIN separately."}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => void create()} disabled={pinShort}>
                <Send size={14} /> Create sign-off link ({signable} line{signable === 1 ? "" : "s"})
              </Button>
              <Button size="sm" onClick={() => void openScope(brief, ver, "preview")}>
                <Eye size={14} /> Preview
              </Button>
              <Button size="sm" onClick={() => void openScope(brief, ver, "print")}>
                <Download size={14} /> PDF
              </Button>
              </div>
            </>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <div className="flex gap-2">
                <input readOnly value={link} aria-label="Sign-off link" onFocus={(e) => e.currentTarget.select()} className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 font-mono text-[11.5px] text-ink-2" />
                <Button size="sm" onClick={async () => (await copy(link)) && toast("Link copied")}>
                  <Copy size={14} /> Copy
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareMessage(link, !!scope.sent.pin))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1fa855] px-2.5 text-[13px] font-semibold text-white hover:bg-[#178a45]"
                >
                  <Send size={14} /> Send on WhatsApp
                </a>
                <a href={`${link.replace("/scope#", "/scope?preview=1#")}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[13px] font-semibold ring-1 ring-inset ring-line hover:bg-slate-50">
                  <Eye size={14} /> Preview
                </a>
                <a href={`${link.replace("/scope#", "/scope?print=1#")}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[13px] font-semibold ring-1 ring-inset ring-line hover:bg-slate-50">
                  <Download size={14} /> PDF
                </a>
                <span className="self-center font-mono text-[11px] text-muted">v{scope.sent.doc.ver} · ref {scopeHash(scope.sent.doc)}</span>
              </div>
              {scope.sent.pin && (
                <p className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-soft/60 px-2.5 py-1.5 text-[12.5px] text-ink-2" data-testid="scope-pin-note">
                  <Lock size={13} className="text-brand" />
                  <span>
                    Locked with PIN <b className="font-mono tracking-widest text-ink">{scope.sent.pin}</b>. Send the PIN separately, not in the same message as the link.
                  </span>
                  <Button size="sm" variant="ghost" onClick={async () => (await copy(scope.sent?.pin ?? "")) && toast("PIN copied")}>
                    <Copy size={13} /> Copy PIN
                  </Button>
                </p>
              )}
              {stale && (
                <p className="flex flex-wrap items-center gap-2 rounded-lg bg-warn-soft px-2.5 py-1.5 text-[12.5px] text-warn" role="status">
                  <Alert size={14} /> The brief changed after you sent this link. Send a new one, so the client signs what you will deliver.
                  <Button size="sm" variant="ghost" onClick={() => void create()}>
                    New link
                  </Button>
                </p>
              )}
            </div>
          )}
        </li>

        {scope.sent && (
          <li className="rounded-xl bg-paper/70 p-3 ring-1 ring-line">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">2 · Paste the client&apos;s reply</p>
            <textarea
              value={replyText}
              onChange={(e) => {
                setReplyText(e.target.value);
                setReply(null);
              }}
              rows={3}
              aria-label="Client's reply"
              placeholder="Paste the WhatsApp reply here, or just the code (BR-…)"
              className="mt-2 w-full resize-y rounded-lg border border-line bg-white px-2.5 py-2 text-[13px] outline-none focus:border-brand"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={check} disabled={!replyText.trim()}>
                <CheckCircle size={14} /> Check reply
              </Button>
              {reply && "error" in reply && (
                <span className="text-[12.5px] text-bad" role="alert">
                  {reply.error}
                </span>
              )}
            </div>
            {r && (
              <div className="mt-3" data-testid="scope-reply">
                <ol className="flex flex-col gap-1 text-[13px]">
                  {scope.sent.doc.lines.map((l, i) => (
                    <li key={l.n} className="flex gap-2">
                      {r.answers[i] === "y" ? <Check size={14} strokeWidth={3} className="mt-0.5 shrink-0 text-ok" /> : <Pencil size={13} className="mt-0.5 shrink-0 text-warn" />}
                      <span className={r.answers[i] === "y" ? "text-ink" : "text-warn"}>
                        {l.x}
                        {r.answers[i] === "c" && <span className="text-ink-2">{r.notes[l.n] ? ` → ${r.notes[l.n]}` : " → the client wants this changed"}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button variant="primary" size="sm" onClick={lock} disabled={yes === 0}>
                    <Lock size={14} /> Lock scope ({yes} of {r.answers.length} lines)
                  </Button>
                  {yes < r.answers.length && <span className="text-[12.5px] text-ink-2">Lines marked for change stay out of the locked scope until you agree them and send a new link.</span>}
                </div>
              </div>
            )}
          </li>
        )}
      </ol>
    </section>
  );
}

const LABEL: Record<ScopeFinding["label"], { title: string; tone: "bad" | "warn" | "ok" }> = {
  out_of_scope: { title: "Out of scope · change request", tone: "bad" },
  unclear: { title: "Unclear", tone: "warn" },
  in_scope: { title: "In scope", tone: "ok" },
};

/** Review tab: every later client message, labelled against the locked scope, with both quotes. */
export function ScopeCheck({ locked, findings }: { locked: LockedScope; findings: ScopeFinding[] }) {
  const copy = useCopy();
  const out = findings.filter((f) => f.label === "out_of_scope").length;
  if (!findings.length) return null;
  return (
    <section className="card overflow-hidden" aria-label="Scope check" data-testid="scope-check">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-slate-50/80 px-4 py-2.5">
        <Lock size={15} className="text-ink-2" />
        <p className="text-sm font-semibold">Scope check against the locked scope (v{locked.ver})</p>
        <span className="ml-auto text-[12px] text-muted">
          {out} change request{out === 1 ? "" : "s"} · {findings.length} item{findings.length === 1 ? "" : "s"} in later messages
        </span>
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {findings.map((f) => {
          const m = LABEL[f.label];
          return (
            <li key={f.id} className="px-4 py-3" data-testid={`scope-finding-${f.label}`}>
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone={m.tone}>{m.title}</Tag>
                <span className="text-sm font-semibold">{f.text}</span>
                {f.needsCheck && <Tag tone="warn">not verified</Tag>}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-white p-2 ring-1 ring-line">
                  <p className="font-mono text-[10.5px] text-muted">{f.quote.messageId} · client now says</p>
                  <p className="mt-0.5 flex gap-1 text-[13px] italic text-ink-2">
                    <Quote size={11} className="mt-1 shrink-0 text-muted" />“{f.quote.text}”
                  </p>
                </div>
                <div className={`rounded-lg p-2 ring-1 ${f.locked ? "bg-ok-soft/40 ring-ok/20" : "bg-slate-50 ring-line"}`}>
                  <p className="font-mono text-[10.5px] text-muted">{f.locked ? `locked line ${f.locked.n}${f.locked.m ? ` · ${f.locked.m}` : ""}` : "locked scope"}</p>
                  {f.locked ? (
                    <p className="mt-0.5 text-[13px]">
                      <b className="font-semibold">{f.locked.x}</b>
                      {f.locked.q && <span className="ml-1 italic text-ink-2">“{f.locked.q}”</span>}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[13px] text-muted">Not in the agreed lines.</p>
                  )}
                </div>
              </div>
              <p className={`mt-1.5 text-[12.5px] ${m.tone === "bad" ? "text-bad" : m.tone === "warn" ? "text-warn" : "text-ok"}`}>{f.reason}</p>
            </li>
          );
        })}
      </ul>
      {out > 0 && (
        <div className="border-t border-line px-4 py-2.5">
          <Button size="sm" onClick={async () => (await copy(changeRequestMessage(locked, findings))) && toast("Change-request message copied for WhatsApp")}>
            <Copy size={14} /> Copy change-request message
          </Button>
        </div>
      )}
    </section>
  );
}
