import { describe, expect, it } from "vitest";

import { describeJudgement, judgePage, type PageRun } from "./verdict.ts";

/** Within the strictest budgets of all pages. */
const GOOD: PageRun = {
  paint: 1200,
  blocking: 100,
  shift: 0.1,
  transfer: 400_000,
  performance: 98,
  accessibility: 95,
  bestPractices: 95,
  searchEngines: 95,
};

const LOBBY = { page: "/", type: "lobby", device: "phone", isListed: true } as const;
const repeat = (change: Partial<PageRun>): PageRun[] =>
  Array.from({ length: 5 }, () => ({ ...GOOD, ...change }));
const findFailures = (page: Parameters<typeof judgePage>[0]): string[] =>
  judgePage(page)
    .filter(({ met }) => !met)
    .map(describeJudgement);

describe("A page above one of its budgets", () => {
  // [test:platform-quality/fr-012#1]
  it.each([
    [{ paint: 2501 }, "largest contentful paint is 2501 ms, the budget is 2500 ms"],
    [{ blocking: 201 }, "total blocking time is 201 ms, the budget is 200 ms"],
    [{ shift: 0.101 }, "cumulative layout shift is 0.101, the budget is 0.1"],
    [{ transfer: 900_001 }, "transfer is 900001 bytes, the budget is 900000 bytes"],
    [{ performance: 84 }, "performance is 84 points, the budget is 85 points"],
    [{ accessibility: 94 }, "accessibility is 94 points, the budget is 95 points"],
    [{ bestPractices: 94 }, "best practices is 94 points, the budget is 95 points"],
    [{ searchEngines: 94 }, "search engines is 94 points, the budget is 95 points"],
  ])("fails with page, measure, budget and value: %j", (change, message) => {
    expect(findFailures({ ...LOBBY, runs: repeat(change) })).toEqual([
      `failed  / on a phone: ${message}`,
    ]);
  });

  it.each([
    ["lobby", "phone", { paint: 2500, blocking: 200, transfer: 900_000, performance: 85 }],
    ["lobby", "desktop", { paint: 1500, blocking: 100, performance: 95 }],
    ["game", "phone", { paint: 2500, blocking: 200, transfer: 800_000, performance: 85 }],
    ["game", "desktop", { paint: 1500, blocking: 100, performance: 95 }],
    ["tournament", "phone", { paint: 2500, blocking: 200, transfer: 600_000, performance: 85 }],
    ["tournament", "desktop", { paint: 1500, blocking: 100, performance: 95 }],
    ["editorial", "phone", { paint: 2000, blocking: 200, transfer: 400_000, performance: 90 }],
    ["editorial", "desktop", { paint: 1200, blocking: 100, performance: 98 }],
    ["play", "phone", { paint: 2500, blocking: 200, transfer: 600_000, performance: 80 }],
    ["play", "desktop", { paint: 1500, blocking: 100, performance: 90 }],
    ["player", "phone", { paint: 2500, blocking: 200, transfer: 600_000, performance: 85 }],
    ["player", "desktop", { paint: 1500, blocking: 100, performance: 95 }],
  ] as const)("has the budgets of its type: %s on a %s", (type, device, limits) => {
    const page = { page: "/page", type, device, isListed: true };
    expect(findFailures({ ...page, runs: repeat(limits) })).toEqual([]);
    const { performance, ...others } = limits;
    const beyond = Object.fromEntries(
      Object.entries(others).map(([name, limit]) => [name, limit + 1]),
    );
    const runs = repeat({ ...beyond, performance: performance - 1 });
    expect(findFailures({ ...page, runs })).toHaveLength(Object.keys(limits).length);
  });

  it("does not need a score for search engines if they may not list it", () => {
    const runs = repeat({ searchEngines: 40 });
    expect(findFailures({ ...LOBBY, isListed: false, runs })).toEqual([]);
  });
});

// [test:platform-quality/fr-012-median#1]
it("One of five runs of the lobby takes 6 seconds", () => {
  const [first = GOOD, second = GOOD, ...others] = repeat({});
  const slow = { ...GOOD, paint: 6000 };
  expect(findFailures({ ...LOBBY, runs: [first, slow, ...others] })).toEqual([]);
  // Three slow ones are the usual case and no accident.
  expect(findFailures({ ...LOBBY, runs: [slow, slow, slow, first, second] })).toHaveLength(1);
});
