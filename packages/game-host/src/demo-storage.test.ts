import { expect, it } from "vitest";

import { createDemoStorage } from "./demo-storage.ts";

const NONE = { revision: 0, formatVersion: null, document: null, savedAt: null };

function open() {
  const clock = { now: 0 };
  const storage = createDemoStorage(() => clock.now);
  return {
    clock,
    load: () => storage["storage.load"]({}),
    save: (runs: number, expectedRevision: number, formatVersion = 1) =>
      storage["storage.save"]({ document: { runs }, formatVersion, expectedRevision }),
  };
}

it("keeps the last document, and starts without one", () => {
  const { load, save } = open();
  expect(load()).toEqual({ ok: true, result: NONE });
  expect(save(1, 0)).toMatchObject({ result: { saved: true, revision: 1 } });
  expect(save(2, 1, 3)).toMatchObject({ result: { saved: true, revision: 2 } });
  expect(load()).toMatchObject({
    result: { revision: 2, formatVersion: 3, document: { runs: 2 }, savedAt: expect.any(String) },
  });
});

it("answers a repeated save like the first one", () => {
  const { load, save } = open();
  const first = save(1, 0);
  expect(save(1, 0)).toEqual(first);
  expect(load()).toMatchObject({ result: { revision: 1 } });
});

it("refuses an outdated revision with the present document, and an older format", () => {
  const { save } = open();
  expect(save(1, 0, 2)).toMatchObject({ ok: true });
  expect(save(2, 0, 2)).toMatchObject({
    result: { saved: false, code: "storage_conflict", current: { document: { runs: 1 } } },
  });
  expect(save(2, 1, 1)).toMatchObject({ code: "storage_format_outdated" });
});

it("slows down a game that saves all the time", () => {
  const { clock, save } = open();
  for (let revision = 0; revision < 5; revision += 1) {
    expect(save(revision, revision)).toMatchObject({ ok: true });
  }
  expect(save(5, 5)).toMatchObject({ code: "rate_limited", retryAfterMs: 2000 });
  clock.now = 2000;
  expect(save(5, 5)).toMatchObject({ result: { saved: true, revision: 6 } });
});
