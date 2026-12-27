import { readdir } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { renderPhases } from "./phases-reporter.ts";
import { divide } from "./schedule.ts";

const findFiles = async () =>
  (await readdir(new URL(".", import.meta.url))).filter((name) => name.endsWith(".test.ts"));

describe("The runners of these tests", () => {
  // [test:fast-verification/fr-001#1]
  it.each([1, 5, 20])("have every file exactly once if there are %i", async (count) => {
    const files = await findFiles();
    const parts = divide([...files, "unknown.test.ts"], count);
    expect(parts).toHaveLength(count);
    expect(parts.flat().toSorted()).toEqual([...files, "unknown.test.ts"].toSorted());
  });

  it("agree on the files of each one, in whatever order they find them", async () => {
    const files = await findFiles();
    expect(divide(files.toReversed(), 5)).toEqual(divide(files, 5));
  });

  it("do not start two of the longest files together", () => {
    const parts = divide(["static", "recovery", "restore", "update-stack"], 2);
    expect(parts).toEqual([
      ["restore", "update-stack"],
      ["recovery", "static"],
    ]);
  });

  // [test:fast-verification/fr-006#1]
  it("show the slowest phases first, and names in one cell", () => {
    const table = renderPhases([
      { phase: "a | b", seconds: 1 },
      { phase: "c", seconds: 20.04 },
    ]);
    expect(table.split("\n").slice(2, 4)).toEqual(["| c | 20.0 |", "| a \\| b | 1.0 |"]);
  });
});
