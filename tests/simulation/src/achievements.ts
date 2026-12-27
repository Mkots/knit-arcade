import {
  type AchievementRule,
  boundsOf,
  createFirstSet,
  MAX_IN_SEASON,
  seasonOf,
} from "@knit-arcade/api/rules";

import { GAMES } from "./profiles.ts";

const EPOCH = new Date(0);

/** The first set without its opening week, and the opening week as the example of all that are limited to a time. */
function readFirstSet() {
  const lasting: AchievementRule[] = [];
  let example: { readonly rule: AchievementRule; readonly lengthMs: number } | undefined;
  for (const { id, document } of createFirstSet(EPOCH)) {
    const { metric, minimumPerformance, gameId, period, thresholds } = document;
    const rule = {
      id,
      metric,
      gameId,
      minimumPerformance,
      thresholds,
      countsFrom: EPOCH,
      withdrawnAt: null,
    };
    if (period.kind === "window") {
      const lengthMs = Date.parse(period.endsOn) - Date.parse(period.startsOn);
      example = { rule: { ...rule, period: { kind: "permanent" } }, lengthMs };
    } else {
      lasting.push({ ...rule, period });
    }
  }
  if (example === undefined) throw new Error("The first set has no achievement for a time");
  return { lasting, example };
}

const FIRST_SET = readFirstSet();

/**
 * What counts in a season: the lasting achievements, and as many limited ones as the platform allows beside them, from the first day of the
 * season on and each for another game.
 */
function describeSeason(seasonId: string): readonly AchievementRule[] {
  const { lasting, example } = FIRST_SET;
  const { startsAt } = boundsOf(seasonId);
  const seasonal = lasting.filter(({ period }) => period.kind === "season").length;
  const endsAt = new Date(startsAt.getTime() + example.lengthMs);
  const limitTo = (gameId: string): AchievementRule => ({
    ...example.rule,
    id: `${gameId} in the first days of ${seasonId}`,
    gameId,
    period: { kind: "window", startsAt, endsAt },
  });
  const limited = GAMES.slice(0, MAX_IN_SEASON - seasonal).map(limitTo);
  return [...lasting, ...limited];
}

const seasons = new Map<string, readonly AchievementRule[]>();

/** The achievements that are in force at an instant. */
export function achievementsAt(instant: Date): readonly AchievementRule[] {
  const seasonId = seasonOf(instant);
  const known = seasons.get(seasonId) ?? describeSeason(seasonId);
  seasons.set(seasonId, known);
  return known;
}
