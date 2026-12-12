/**
 * Lifecycle guard acceptance cases (plan 9.5): timeout, user cancel, fresh re-analysis of the
 * same message, and a late response for an older revision.
 */
import { describe, expect, it } from "vitest";
import { Lifecycle } from "../src/lib/lifecycle";

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("lifecycle guard", () => {
  it("accepts the active, unexpired response for the current revision exactly once", () => {
    const c = clock();
    const g = new Lifecycle(c.now);
    const id = g.start(1, 30000);
    expect(g.settle(id, 1)).toBe("accept");
    expect(g.settle(id, 1)).toBe("finalised"); // a duplicate late response cannot reopen it
  });

  it("timeout: a response after the deadline is discarded", () => {
    const c = clock();
    const g = new Lifecycle(c.now);
    const id = g.start(1, 30000);
    c.advance(30001);
    expect(g.settle(id, 1)).toBe("expired");
  });

  it("user cancel: the cancelled analysis can no longer land", () => {
    const g = new Lifecycle(clock().now);
    const id = g.start(1, 30000);
    g.cancel();
    expect(g.isActive(id)).toBe(false);
    expect(g.settle(id, 1)).toBe("cancelled");
  });

  it("fresh re-analysis of the same message: only the newest run may land", () => {
    const g = new Lifecycle(clock().now);
    const first = g.start(1, 30000);
    const second = g.start(1, 30000);
    expect(g.settle(first, 1)).toBe("stale_id");
    expect(g.settle(second, 1)).toBe("accept");
  });

  it("late response for an older revision: the reply analysis wins", () => {
    const g = new Lifecycle(clock().now);
    const before = g.start(1, 30000); // analysis of message 1
    const after = g.start(2, 30000); // client reply pasted: revision 2
    expect(g.settle(before, 1)).toBe("stale_id");
    expect(g.check(after, 1)).toBe("old_revision");
    expect(g.settle(after, 2)).toBe("accept");
  });

  it("new request (reset) blocks everything in flight", () => {
    const g = new Lifecycle(clock().now);
    const id = g.start(2, 30000);
    g.reset();
    expect(g.settle(id, 2)).toBe("cancelled");
  });
});

describe("extend (browser fallback after a timeout)", () => {
  it("gives the active run more time, never a cancelled or replaced one", () => {
    let t = 0;
    const g = new Lifecycle(() => t);
    const id = g.start(1, 100);
    t = 150;
    g.extend(id, 50);
    expect(g.settle(id, 1)).toBe("accept");
    const id2 = g.start(1, 100);
    g.cancel();
    t = 300;
    g.extend(id2, 1000);
    expect(g.settle(id2, 1)).toBe("cancelled");
    g.extend("other", 1000);
    expect(g.check("other", 1)).toBe("stale_id");
  });
});
