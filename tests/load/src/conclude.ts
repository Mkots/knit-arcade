import { startResult } from "@knit-arcade/evidence";

import { judgeRun, judgeValidity, type Measured } from "./report.ts";
import type { Judgement } from "./samples.ts";
import { decideVerdict } from "./verdict.ts";

interface RunDescription {
  readonly seed: number;
  /** Without it, the run was only a rehearsal and says nothing about the platform. */
  readonly isComplete: boolean;
  /** What each service may use. */
  readonly limits: Readonly<Record<string, string>>;
  /** Whether the environment and the generator are as a valid run needs them. */
  readonly conditions: readonly Judgement[];
}

interface Conclusion {
  readonly verdict: ReturnType<typeof decideVerdict>;
  readonly judgements: readonly Judgement[];
}

/** Writes at once that a load run began. The returned function judges what was measured, and completes the report. */
export async function startReport(
  { seed, isComplete, limits, conditions }: RunDescription,
  context: Parameters<typeof startResult>[1],
): Promise<(measured: Measured) => Promise<Conclusion>> {
  const size = isComplete ? "full" : "small";
  const finish = await startResult({ layer: "load", size, seeds: [seed], limits }, context);
  return async (measured) => {
    const completeness: Judgement = {
      name: "complete runs",
      unit: "times",
      value: isComplete ? 1 : 0,
      limit: 1,
      met: isComplete,
    };
    const all = [completeness, ...conditions, ...judgeValidity(measured)];
    const judgements = judgeRun(measured);
    const verdict = decideVerdict({ conditions: all, judgements });
    await finish(verdict, [...all, ...judgements]);
    return { verdict, judgements: [...all, ...judgements] };
  };
}
