import { expect, it, vi } from "vitest";

import { checkReadiness } from "./readiness.ts";

const up = (): Promise<void> => Promise.resolve();
const down = (): Promise<void> => Promise.reject(new Error("refused"));
const hanging = (): Promise<void> => new Promise(() => {});

it("is ready if every dependency answers", async () => {
  expect(await checkReadiness({ database: up, valkey: up })).toEqual({
    status: "ready",
    dependencies: { database: "up", valkey: "up" },
  });
});

it("names the dependency that fails", async () => {
  expect(await checkReadiness({ database: up, valkey: down })).toEqual({
    status: "unavailable",
    dependencies: { database: "up", valkey: "down" },
  });
});

it("waits for all hanging dependencies together, not one after the other", async () => {
  vi.useFakeTimers();
  const readiness = checkReadiness({ database: hanging, valkey: hanging }, 2000);
  await vi.advanceTimersByTimeAsync(2000);
  expect((await readiness).dependencies).toEqual({ database: "down", valkey: "down" });
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});
