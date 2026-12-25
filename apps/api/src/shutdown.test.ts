import { pino } from "pino";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createShutdown } from "./shutdown.ts";

const logger = pino({ level: "silent" });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// [test:engineering-foundation/fr-006-limits#1]
describe("createShutdown", () => {
  it("runs the steps once and in their order, also if the signal repeats", async () => {
    const calls: string[] = [];
    const exit = vi.fn();
    const steps = ["server", "database"].map((name) => () => Promise.resolve(calls.push(name)));
    const shutdown = createShutdown({ logger, steps, exit });
    await Promise.all([shutdown(), shutdown()]);
    expect(calls).toEqual(["server", "database"]);
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("closes the rest and reports a failure if a step fails", async () => {
    const last = vi.fn(() => Promise.resolve());
    const exit = vi.fn();
    const steps = [() => Promise.reject(new Error("broken")), last];
    await createShutdown({ logger, steps, exit })();
    expect(last).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("gives up after 10 seconds", async () => {
    const exit = vi.fn();
    void createShutdown({ logger, steps: [() => new Promise(() => {})], exit })();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });
});
