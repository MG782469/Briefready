"use client";
import { useEffect, useState } from "react";
import { deleteThread, listReviews, setHistoryEnabled, type SavedReview } from "@/lib/history";
import { Clock, Trash } from "./icons";
import { toast } from "./ui";

/** Opt-in history saved in this browser only (IndexedDB). Off by default; turning it off deletes it. */
export function HistoryPanel({ on, setOn, onOpen, tick }: { on: boolean; setOn: (v: boolean) => void; onOpen: (r: SavedReview) => void; tick: number }) {
  const [items, setItems] = useState<SavedReview[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!on) {
      setItems([]);
      return;
    }
    listReviews()
      .then(setItems)
      .catch(() => setItems([]));
  }, [on, tick]);

  // newest version of each conversation, with its version count
  const threads = [...new Map(items.map((r) => [r.thread, r])).values()].map((r) => ({
    latest: items.filter((x) => x.thread === r.thread).sort((a, b) => b.version - a.version)[0],
    versions: items.filter((x) => x.thread === r.thread).length,
  }));

  async function toggle(v: boolean) {
    setBusy(true);
    try {
      await setHistoryEnabled(v);
      setOn(v);
      toast(v ? "History on: new reviews are saved in this browser only" : "History off: everything saved was deleted");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 rounded-xl border border-line bg-white/70 px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <Clock size={15} className="text-muted" /> History
          <span className="font-normal text-muted">{on ? "saved in this browser only" : "off: nothing is kept after you close the tab"}</span>
        </p>
        <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-ink-2">
          <span className="relative inline-flex">
            <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)} className="peer sr-only" aria-label="Save reviews in this browser" />
            <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
          </span>
          Save reviews
        </label>
      </div>
      {on && (
        <ul className="mt-2 flex flex-col gap-1" aria-label="Saved reviews">
          {threads.length === 0 && <li className="text-xs text-muted">No saved reviews yet. Finished reviews appear here, one entry per conversation.</li>}
          {threads.map(({ latest, versions }) => (
            <li key={latest.thread} className="group flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
              <button onClick={() => onOpen(latest)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[13px] font-medium text-ink">{latest.title}</span>
                <span className="block truncate text-xs text-muted">
                  v{latest.version}
                  {versions > 1 ? ` (${versions} versions)` : ""} · {new Date(latest.savedAt).toLocaleString()} · &ldquo;{latest.messages[0].slice(0, 60)}
                  {latest.messages[0].length > 60 ? "…" : ""}&rdquo;
                </span>
              </button>
              <button
                onClick={async () => {
                  await deleteThread(latest.thread);
                  setItems(await listReviews());
                  toast("Deleted from this browser");
                }}
                className="rounded-md p-1.5 text-muted opacity-60 transition hover:bg-bad-soft hover:text-bad group-hover:opacity-100"
                aria-label={`Delete ${latest.title}`}
                title="Delete"
              >
                <Trash size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
