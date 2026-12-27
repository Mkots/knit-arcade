import { FAILED_SHARE, MEASURES, type Measure, TIME_LIMITS } from "./limits.ts";

/** One request or command, and what became of it. */
export interface Sample {
  readonly measure: Measure;
  /** The planned instant. A sample belongs to the phase in which it was planned. */
  readonly at: number;
  /** From the planned instant to the answer. */
  readonly ms: number;
  /** A refusal is what a rule demands, such as too few beads. It is no failure. */
  readonly outcome: "answered" | "refused" | "failed";
  /** Why it was refused or failed. */
  readonly code?: string;
}

export interface Phase {
  readonly from: number;
  readonly to: number;
}

export interface Judgement {
  readonly name: string;
  readonly unit: string;
  readonly value: number;
  readonly limit: number;
  readonly met: boolean;
}

export function selectPhase(samples: readonly Sample[], { from, to }: Phase): Sample[] {
  return samples.filter(({ at }) => at >= from && at < to);
}

/** Compares both percentiles of each measure with their limits. A measure without an answer fails. */
// [impl:platform-quality/fr-007#1]
export function judgeTimes(samples: readonly Sample[]): Judgement[] {
  return MEASURES.flatMap((measure) => {
    const { name, p95, p99 } = TIME_LIMITS[measure];
    const times = samples
      .filter((sample) => sample.measure === measure && sample.outcome === "answered")
      .map(({ ms }) => ms)
      .toSorted((a, b) => a - b);
    if (times.length === 0) {
      return [{ name: `${name}, answers`, unit: "answers", value: 0, limit: 1, met: false }];
    }
    return [
      judgeTime(`${name}, 95th percentile`, findPercentile(times, 95), p95),
      judgeTime(`${name}, 99th percentile`, findPercentile(times, 99), p99),
    ];
  });
}

function judgeTime(name: string, value: number, limit: number): Judgement {
  return { name, unit: "ms", value, limit, met: value <= limit };
}

/** The smallest of the sorted values that is not exceeded by this percentage of them. */
export function findPercentile(sorted: readonly number[], percentage: number): number {
  const value = sorted[Math.ceil((sorted.length * percentage) / 100) - 1];
  if (value === undefined) throw new Error("There is no value to choose from");
  return value;
}

export function judgeFailures(samples: readonly Sample[]): Judgement {
  const failed = samples.filter(({ outcome }) => outcome === "failed").length;
  const share = samples.length === 0 ? 1 : failed / samples.length;
  return {
    name: "failed requests and commands",
    unit: "share",
    value: share,
    limit: FAILED_SHARE,
    met: share < FAILED_SHARE,
  };
}

/** How often each reason was given, for the report. */
export function countCodes(
  samples: readonly Sample[],
  outcome: "refused" | "failed",
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const sample of samples) {
    if (sample.outcome !== outcome) continue;
    const code = sample.code ?? "unknown";
    counts[code] = (counts[code] ?? 0) + 1;
  }
  return counts;
}
