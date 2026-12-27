import { type Stake, stakeSchema } from "@knit-arcade/contracts";

import type { LaunchChoice } from "../play/launch-choice.ts";

/** What a paid session can cost, the smallest first. */
export const STAKES: readonly Stake[] = stakeSchema.options.map(({ value }) => value);

export const DEMO: LaunchChoice = { mode: "demo" };

/** What the play page gets for a stake. The key belongs to this one confirmation, so repeating the start charges nothing. */
export function makeChoice(
  stake: Stake,
  tournamentId: string | undefined,
  createKey: () => string,
): LaunchChoice {
  return {
    mode: "paid",
    stake,
    ...(tournamentId !== undefined && { tournamentId }),
    operationKey: createKey(),
  };
}

/** The stakes that a balance covers. */
export function coveredStakes(beads: number): readonly Stake[] {
  return STAKES.filter((stake) => stake <= beads);
}
