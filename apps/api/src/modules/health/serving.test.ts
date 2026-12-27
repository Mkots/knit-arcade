import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Probe } from "./readiness.ts";
import { createHealthRoutes } from "./routes.ts";

const up: Probe = () => Promise.resolve();
const answerAfter =
  (milliseconds: number): Probe =>
  () =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));
const down: Probe = () => Promise.reject(new Error("refused"));

async function ask(path: string, probes: { database: Probe; valkey: Probe }) {
  const response = await createHealthRoutes(probes).request(path);
  return { status: response.status, body: await response.json() };
}

const serving = { status: 200, body: { status: "serving", dependencies: { database: "up" } } };
const unavailable = {
  status: 503,
  body: { status: "unavailable", dependencies: { database: "down" } },
};

describe("The check of the container", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("serves without the ephemeral store, which the readiness still names", async () => {
    const probes = { database: up, valkey: down };
    expect(await ask("/serving", probes)).toEqual(serving);
    expect(await ask("/ready", probes)).toEqual({
      status: 503,
      body: { status: "unavailable", dependencies: { database: "up", valkey: "down" } },
    });
  });

  it("does not ask the ephemeral store", async () => {
    const valkey = vi.fn<Probe>(up);
    await ask("/serving", { database: up, valkey });
    expect(valkey).not.toHaveBeenCalled();
  });

  it("does not serve without the database", async () => {
    expect(await ask("/serving", { database: down, valkey: up })).toEqual(unavailable);
  });

  it("gives the database 3 seconds", async () => {
    const inTime = ask("/serving", { database: answerAfter(2999), valkey: up });
    const late = ask("/serving", { database: answerAfter(3001), valkey: up });
    await vi.advanceTimersByTimeAsync(3000);
    expect([await inTime, await late]).toEqual([serving, unavailable]);
  });
});
