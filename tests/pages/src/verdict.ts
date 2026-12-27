import type { PageType } from "@knit-arcade/web/page-type";

import {
  BLOCKING_BUDGET,
  type Device,
  PAGE_BUDGETS,
  SCORE_BUDGET,
  SHIFT_BUDGET,
} from "./budgets.ts";

/** What one run of Lighthouse found on a page. */
export interface PageRun {
  readonly paint: number;
  readonly blocking: number;
  readonly shift: number;
  readonly transfer: number;
  readonly performance: number;
  readonly accessibility: number;
  readonly bestPractices: number;
  readonly searchEngines: number;
}

interface MeasuredPage {
  readonly page: string;
  readonly type: PageType;
  readonly device: Device;
  /** If search engines may list the page. */
  readonly isListed: boolean;
  readonly runs: readonly PageRun[];
}

interface Judgement {
  readonly name: string;
  readonly unit: string;
  readonly value: number;
  readonly limit: number;
  readonly met: boolean;
  readonly page: string;
  readonly device: Device;
}

/** Compares the median of each measure with the budget for the type of the page. */
// [impl:platform-quality/fr-012#1]
export function judgePage({ page, type, device, isListed, runs }: MeasuredPage): Judgement[] {
  const budget = PAGE_BUDGETS[type];
  const judge =
    (isMet: (value: number, limit: number) => boolean) =>
    (name: string, measure: keyof PageRun, limit: number, unit: string): Judgement => {
      const value = findMedian(runs.map((run) => run[measure]));
      return { name, unit, value, limit, met: isMet(value, limit), page, device };
    };
  const atMost = judge((value, limit) => value <= limit);
  const atLeast = judge((value, limit) => value >= limit);
  return [
    atMost("largest contentful paint", "paint", budget.paint[device], "ms"),
    atMost("total blocking time", "blocking", BLOCKING_BUDGET[device], "ms"),
    atMost("cumulative layout shift", "shift", SHIFT_BUDGET, ""),
    ...(device === "phone" ? [atMost("transfer", "transfer", budget.transfer, "bytes")] : []),
    atLeast("performance", "performance", budget.performance[device], "points"),
    atLeast("accessibility", "accessibility", SCORE_BUDGET, "points"),
    atLeast("best practices", "bestPractices", SCORE_BUDGET, "points"),
    ...(isListed ? [atLeast("search engines", "searchEngines", SCORE_BUDGET, "points")] : []),
  ];
}

export function describeJudgement(judgement: Judgement): string {
  const { name, unit, value, limit, met, page, device } = judgement;
  const [found, budget] = [value, limit].map((number) => `${round(number)} ${unit}`.trimEnd());
  return `${met ? "passed" : "failed"}  ${page} on a ${device}: ${name} is ${found}, the budget is ${budget}`;
}

const round = (value: number): number => Math.round(value * 1000) / 1000;

function findMedian(values: readonly number[]): number {
  const median = values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
  if (median === undefined || values.length % 2 === 0) {
    throw new Error("A median needs an odd number of runs");
  }
  return median;
}
