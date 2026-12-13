"use client";
/**
 * Opt-in, on-device review history (plan 13.1). Off by default: the session copy lives in
 * sessionStorage only. When the user switches it on, each finished review is saved to
 * IndexedDB in this browser, versioned per conversation (v1 = first message, v2 = after a
 * reply ...). Nothing is sent anywhere. Turning it off deletes everything saved.
 */
import type { Brief } from "./engine/composer";
import type { Analysis } from "./engine/types";
import type { ScopeState } from "./engine/scope";
import type { BriefVersion } from "./engine/versions";
import { hash } from "./engine/text";

const FLAG = "briefready.history.optin";
const DB = "briefready";
const STORE = "reviews";

export interface SavedReview {
  key: string; // thread:version
  thread: string;
  version: number;
  savedAt: number;
  title: string;
  messages: string[];
  analysis: Analysis;
  brief: Brief;
  /** Round 3: updates the freelancer applied, and the brief versions of this thread */
  applied?: string[];
  versions?: BriefVersion[];
  /** Round 3 Scope Lock: the sign-off link sent and the locked scope */
  scope?: ScopeState;
}

export function historyEnabled(): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(FLAG) === "1" && "indexedDB" in window;
  } catch {
    return false;
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" }).createIndex("savedAt", "savedAt");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(r ? r.result : undefined);
    };
    t.onerror = () => reject(t.error);
  });
}

export async function setHistoryEnabled(on: boolean): Promise<void> {
  if (on) localStorage.setItem(FLAG, "1");
  else {
    localStorage.removeItem(FLAG);
    await clearHistory();
  }
}

export async function saveReview(e: { messages: string[]; analysis: Analysis; brief: Brief; applied?: string[]; versions?: BriefVersion[]; scope?: ScopeState }): Promise<void> {
  if (!historyEnabled()) return;
  const thread = hash(e.messages[0]);
  const version = e.messages.length;
  const title = `${(e.analysis.projectType ?? "website").replace(/^./, (c) => c.toUpperCase())}${e.analysis.business ? ` · ${e.analysis.business}` : ""}`;
  const rec: SavedReview = { key: `${thread}:${version}`, thread, version, savedAt: Date.now(), title, ...e };
  await tx("readwrite", (s) => s.put(rec));
}

export async function listReviews(): Promise<SavedReview[]> {
  if (!historyEnabled()) return [];
  const all = ((await tx("readonly", (s) => s.getAll())) as SavedReview[] | undefined) ?? [];
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteThread(thread: string): Promise<void> {
  const all = await listReviews();
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction(STORE, "readwrite");
    for (const r of all.filter((x) => x.thread === thread)) t.objectStore(STORE).delete(r.key);
    t.oncomplete = () => {
      db.close();
      resolve();
    };
    t.onerror = () => reject(t.error);
  });
}

export async function clearHistory(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  await tx("readwrite", (s) => s.clear());
}
