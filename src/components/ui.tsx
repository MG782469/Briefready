"use client";
import { useEffect, useState, type ReactNode } from "react";
import type { Status } from "@/lib/engine/types";
import { Alert, Check, CheckCircle, Help, Minus } from "./icons";

export const STATUS_META: Record<Status, { label: string; Icon: typeof Check; chip: string; dot: string; rail: string }> = {
  confirmed: { label: "Confirmed", Icon: CheckCircle, chip: "bg-ok-soft text-ok ring-ok/20", dot: "bg-ok-500", rail: "bg-ok-500" },
  unclear: { label: "Unclear", Icon: Help, chip: "bg-warn-soft text-warn ring-warn/25", dot: "bg-warn-500", rail: "bg-warn-500" },
  missing: { label: "Missing", Icon: Alert, chip: "bg-bad-soft text-bad ring-bad/20", dot: "bg-bad-500", rail: "bg-bad-500" },
  not_analysed: { label: "Not analysed", Icon: Minus, chip: "bg-slate-100 text-slate-600 ring-slate-300", dot: "bg-slate-400", rail: "bg-slate-300" },
};

export function StatusChip({ status, small }: { status: Status; small?: boolean }) {
  const m = STATUS_META[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-semibold ring-1 ring-inset ${m.chip} ${small ? "px-1.5 py-px text-[11px]" : "px-2 py-0.5 text-xs"}`}
      aria-label={`Status: ${m.label}`}
    >
      <m.Icon size={small ? 11 : 12} strokeWidth={2.5} />
      {m.label}
    </span>
  );
}

type Tone = "slate" | "brand" | "ok" | "warn" | "bad" | "violet";
const TONES: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-600",
  brand: "bg-brand-soft text-brand",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  violet: "bg-violet-50 text-violet-700",
};

export function Tag({ children, tone = "slate", title }: { children: ReactNode; tone?: Tone; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  size = "md",
  disabled,
  type = "button",
  className = "",
  title,
  ...aria
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
  title?: string;
  "aria-label"?: string;
}) {
  const v = {
    primary: "bg-brand text-white shadow-[0_1px_0_rgb(255_255_255/0.15)_inset,0_6px_16px_-6px_rgb(79_70_229/0.6)] hover:bg-brand-600",
    dark: "bg-ink text-white hover:bg-ink-2",
    secondary: "bg-white text-ink ring-1 ring-inset ring-line hover:ring-line-2 hover:bg-slate-50",
    ghost: "text-ink-2 hover:bg-slate-100",
    danger: "text-bad hover:bg-bad-soft",
  }[variant];
  const s = { sm: "h-8 px-2.5 text-[13px] rounded-lg", md: "h-9 px-3.5 text-sm rounded-lg", lg: "h-11 px-5 text-[15px] rounded-xl" }[size];
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      {...aria}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none ${v} ${s} ${className}`}
    >
      {children}
    </button>
  );
}

export function IconButton({ children, onClick, label, tone = "default", className = "" }: { children: ReactNode; onClick: () => void; label: string; tone?: "default" | "danger"; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-ink ${tone === "danger" ? "hover:bg-bad-soft hover:text-bad" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`spin inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line-2 bg-white px-1.5 py-px font-mono text-[11px] text-muted shadow-[0_1px_0_var(--color-line-2)]">{children}</kbd>;
}

export function Logo({ dark }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-[10px] bg-linear-to-br from-brand to-violet-500 text-white shadow-[0_6px_16px_-6px_rgb(79_70_229/0.7)]">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 3h14v18l-2.3-1.4L14.3 21 12 19.6 9.7 21l-2.4-1.4L5 21z" />
          <path d="m8.5 11 2.2 2.2 4.8-4.8" />
        </svg>
      </span>
      <span className={`text-[17px] font-bold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
        Brief<span className="text-brand">Ready</span>
      </span>
    </span>
  );
}

/** Horizontal meter. */
export function Meter({ value, tone }: { value: number; tone: "ok" | "warn" | "bad" | "brand" }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setW(value));
    return () => cancelAnimationFrame(t);
  }, [value]);
  const c = { ok: "bg-ok-500", warn: "bg-warn-500", bad: "bg-bad-500", brand: "bg-brand" }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden>
      <div className={`bar-fill h-full rounded-full ${c}`} style={{ width: `${Math.max(w, value > 0 ? 3 : 0)}%` }} />
    </div>
  );
}

// ------------------------------------------------------------------ toasts
const EVT = "briefready:toast";
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent(EVT, { detail: message }));
}
export function Toaster() {
  const [items, setItems] = useState<{ id: number; message: string }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { id, message: (e as CustomEvent<string>).detail }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 2200);
    };
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] lg:bottom-6 flex flex-col items-center gap-2" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="pop flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lift">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ok-500">
            <Check size={12} strokeWidth={3} />
          </span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function useCopy() {
  return async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  };
}
