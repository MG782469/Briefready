/**
 * Lifecycle guard (plan 9.5 / 10.3). A response may update the screen only if
 *  1. its analysisId is the active analysis,
 *  2. that analysis was not cancelled or finalised,
 *  3. its deadline has not expired, and
 *  4. its base revision (number of client messages it was built from) is still current.
 * A late response can never reopen a finalised analysis.
 */
export type RunState = "running" | "cancelled" | "finalised";

export interface Run {
  id: string;
  revision: number;
  deadline: number;
  state: RunState;
}

export type Verdict = "accept" | "stale_id" | "cancelled" | "finalised" | "expired" | "old_revision";

export class Lifecycle {
  private run: Run | null = null;
  private revision = 0;
  constructor(private now: () => number = () => Date.now()) {}

  /** Starts a new analysis of `revision` messages; any earlier one becomes stale. */
  start(revision: number, timeoutMs: number, id = Math.random().toString(36).slice(2)): string {
    this.revision = revision;
    this.run = { id, revision, deadline: this.now() + timeoutMs, state: "running" };
    return id;
  }

  check(id: string, revision: number): Verdict {
    const r = this.run;
    if (!r || r.id !== id) return "stale_id";
    if (r.state === "cancelled") return "cancelled";
    if (r.state === "finalised") return "finalised";
    if (this.now() > r.deadline) return "expired";
    if (revision !== this.revision) return "old_revision";
    return "accept";
  }

  /** Accepts the response and finalises the run, or explains why it was discarded. */
  settle(id: string, revision: number): Verdict {
    const v = this.check(id, revision);
    if (v === "accept") this.run!.state = "finalised";
    return v;
  }

  /** More time for the active run (used when the browser falls back to rules-only after a timeout). */
  extend(id: string, ms: number): void {
    if (this.run?.id === id && this.run.state === "running") this.run.deadline = Math.max(this.run.deadline, this.now() + ms);
  }

  cancel(): void {
    if (this.run && this.run.state === "running") this.run.state = "cancelled";
  }

  /** The user started over: nothing in flight may land. */
  reset(): void {
    this.cancel();
    this.revision = 0;
  }

  /** This run is the latest one started (whatever its state). */
  owns(id: string): boolean {
    return this.run?.id === id;
  }

  isActive(id: string): boolean {
    return this.run?.id === id && this.run.state === "running";
  }
}
