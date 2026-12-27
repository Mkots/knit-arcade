import { PUNCTUAL_MS, PUNCTUAL_SHARE } from "./limits.ts";
import type { Judgement } from "./samples.ts";

interface Findings {
  /** What has to hold before a run says anything about the platform. */
  readonly conditions: readonly Judgement[];
  readonly judgements: readonly Judgement[];
}

/** A run under wrong conditions is invalid, whatever it measured. */
// [impl:platform-quality/fr-011#1]
export function decideVerdict({
  conditions,
  judgements,
}: Findings): "passed" | "failed" | "invalid" {
  if (!areMet(conditions)) return "invalid";
  return areMet(judgements) ? "passed" : "failed";
}

function areMet(judgements: readonly Judgement[]): boolean {
  return judgements.length > 0 && judgements.every(({ met }) => met);
}

/** Judges the generator itself by how long after its planned instant each command was sent. */
export function judgePunctuality(delays: readonly number[]): Judgement {
  const punctual = delays.filter((delay) => delay <= PUNCTUAL_MS).length;
  const share = delays.length === 0 ? 0 : punctual / delays.length;
  return {
    name: "commands sent in time",
    unit: "share",
    value: share,
    limit: PUNCTUAL_SHARE,
    met: share >= PUNCTUAL_SHARE,
  };
}
