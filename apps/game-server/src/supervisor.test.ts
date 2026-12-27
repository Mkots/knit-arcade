import { pino } from "pino";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { systemClock } from "./clock.ts";
import { pass } from "./stand-ins.ts";
import { type StartProcess, superviseWorker, type WorkerFailure } from "./supervisor.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Events = Parameters<StartProcess>[1];

function supervise() {
  const startedAt: number[] = [];
  const failures: WorkerFailure[] = [];
  const process = {
    answers: true,
    residentBytes: 50_000_000,
    events: undefined as Events | undefined,
  };
  const kill = vi.fn<() => void>(() => process.events?.onExit());
  const worker = superviseWorker({
    gameId: "tally",
    clock: systemClock,
    logger: pino({ level: "silent" }),
    startProcess: (_, events) => {
      startedAt.push(performance.now());
      process.events = events;
      queueMicrotask(() => {
        if (process.answers) events.onMessage({ type: "ready", version: "1.0.0" });
      });
      return {
        send: () => {
          if (process.answers) queueMicrotask(() => events.onMessage({ type: "alive" }));
        },
        kill,
        residentBytes: () => process.residentBytes,
      };
    },
    onMessage: () => undefined,
    onStart: () => undefined,
    onFailure: (reason) => failures.push(reason),
  });
  return { worker, process, startedAt, failures, kill };
}

describe("The supervisor", () => {
  it("starts a worker again after 1, 2, 4, 8, 16 and then every 30 seconds", async () => {
    const { process, startedAt, failures, worker } = supervise();
    await pass();
    const pauses: number[] = [];
    for (let failure = 0; failure < 7; failure += 1) {
      const failedAt = performance.now();
      process.events?.onExit();
      expect(worker.isReady()).toBe(false);
      // oxlint-disable-next-line no-await-in-loop -- one failure after the other
      await pass(30_000);
      pauses.push(Math.round((startedAt.at(-1) ?? 0) - failedAt));
      expect(startedAt).toHaveLength(failure + 2);
      expect(worker.isReady()).toBe(true);
    }
    expect(pauses).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]);
    expect(failures).toEqual(Array.from({ length: 7 }, () => "module_crash"));
  });

  it("begins with the shortest pause again after 60 seconds without a failure", async () => {
    const { process, startedAt } = supervise();
    await pass();
    process.events?.onExit();
    await pass(1000);
    process.events?.onExit();
    await pass(2000 + 60_000);
    process.events?.onExit();
    await pass(1000);
    expect(startedAt).toHaveLength(4);
  });

  it("ends a worker that does not answer for 2 seconds", async () => {
    const { process, failures, kill } = supervise();
    await pass(10_000);
    expect(kill).not.toHaveBeenCalled();
    process.answers = false;
    await pass(2000);
    expect(kill).not.toHaveBeenCalled();
    await pass(500);
    expect(kill).toHaveBeenCalledOnce();
    expect(failures).toEqual(["module_unresponsive"]);
  });

  it("ends a worker above 128 MB", async () => {
    const { process, failures, kill } = supervise();
    await pass(1000);
    process.residentBytes = 128 * 1024 * 1024 + 4096;
    await pass(500);
    expect(kill).toHaveBeenCalledOnce();
    expect(failures).toEqual(["module_crash"]);
  });

  it("starts nothing any more after it was stopped", async () => {
    const { worker, startedAt, failures } = supervise();
    await pass();
    worker.stop();
    await pass(60_000);
    expect(startedAt).toHaveLength(1);
    expect(failures).toEqual([]);
  });
});
