import { execFile } from "node:child_process";
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

import { startReport } from "./conclude.ts";
import type { Judgement } from "./samples.ts";
import { good } from "./stand-ins.ts";
import { decideVerdict, judgePunctuality } from "./verdict.ts";

const met: Judgement = { name: "a", unit: "ms", value: 1, limit: 2, met: true };
const missed: Judgement = { ...met, value: 3, met: false };

/** 100 commands, of which so many left the generator in time. */
const sendInTime = (count: number): number[] =>
  Array.from({ length: 100 }, (_, index) => (index < count ? 50 : 51));

const verdictFor = (count: number): string =>
  decideVerdict({ conditions: [judgePunctuality(sendInTime(count))], judgements: [met] });

describe("A load run", () => {
  it("passes or fails by its limits", () => {
    expect(decideVerdict({ conditions: [met], judgements: [met, met] })).toBe("passed");
    expect(decideVerdict({ conditions: [met], judgements: [met, missed] })).toBe("failed");
  });

  it("is invalid under wrong conditions, whatever it measured", () => {
    for (const judgements of [[met], [missed]]) {
      expect(decideVerdict({ conditions: [met, missed], judgements })).toBe("invalid");
    }
  });

  it("does not pass without a condition or a measure", () => {
    expect(decideVerdict({ conditions: [], judgements: [met] })).toBe("invalid");
    expect(decideVerdict({ conditions: [met], judgements: [] })).toBe("failed");
  });
});

// [test:platform-quality/fr-011-slow#1]
it("The load generator sends 97 percent of its commands in time", () => {
  expect(verdictFor(97)).toBe("invalid");
  expect(verdictFor(98)).toBe("invalid");
  expect(verdictFor(99)).toBe("passed");
  expect(judgePunctuality([]).met).toBe(false);
});

// [test:platform-quality/fr-011-production#1]
it("The load test gets https://knit-arcade.win as its target", async () => {
  const program = fileURLToPath(new URL("main.ts", import.meta.url));
  const options = [program, "--target", "https://knit-arcade.win"];
  // Without a path, it cannot even start Docker.
  const failure = promisify(execFile)(process.execPath, options, { env: {} });
  await expect(failure).rejects.toMatchObject({
    code: 2,
    stdout: "",
    stderr: "knit-arcade.win belongs to production. Tests need stores of their own\n",
  });
});

// [test:platform-quality/fr-011#1]
it("A load report names commit, seed, environment, limits, measures and verdict", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-load-"));
  const read = async (): Promise<unknown> =>
    JSON.parse(await readFile(join(directory.path, "load.json"), "utf8"));
  const commit = "a".repeat(40);
  const conclude = await startReport(
    { seed: 7, isComplete: true, limits: { api: "384 MiB, processors 0-3" }, conditions: [met] },
    {
      directory: directory.path,
      run: async (_program, [command]) => (command === "rev-parse" ? commit : ""),
      now: () => new Date("2026-12-27T12:00:00Z"),
    },
  );
  const processor = expect.any(String);
  const start = {
    layer: "load",
    size: "full",
    commit,
    dirty: false,
    seeds: [7],
    environment: { processor, limits: { api: "384 MiB, processors 0-3" } },
  };
  // Whoever is killed leaves this behind.
  expect(await read()).toMatchObject({ ...start, verdict: "running", measures: [] });

  await conclude(good);
  const measures = expect.arrayContaining([
    { name: "command, 95th percentile", unit: "ms", value: 10, limit: 100, met: true },
    { name: "restarts of api", unit: "times", value: 0, limit: 0, met: true },
    { name: "commands sent in time", unit: "share", value: 1, limit: 0.99, met: true },
  ]);
  expect(await read()).toMatchObject({ ...start, verdict: "passed", measures });

  await conclude({ ...good, breaches: 1 });
  expect(await read()).toMatchObject({ verdict: "failed" });
  await conclude({ ...good, delays: [] });
  expect(await read()).toMatchObject({ verdict: "invalid" });
});
