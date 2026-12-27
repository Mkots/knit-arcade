import type { Reason } from "@knit-arcade/contracts";

import { boundsOf, seasonAfter, seasonOf } from "../seasons/index.ts";
import { type AchievementRule, MAX_IN_SEASON, MAX_PERMANENT } from "./rules.ts";

type Known = Pick<AchievementRule, "period" | "withdrawnAt">;

/** Says why there is no place for one more achievement, or nothing if there is one. */
// [impl:achievements/fr-011#1]
export function checkLimits(
  period: AchievementRule["period"],
  known: readonly Known[],
  now: Date,
): Reason[] {
  if (period.kind === "permanent") {
    const { length } = known.filter(
      (each) => each.period.kind === "permanent" && each.withdrawnAt === null,
    );
    return length < MAX_PERMANENT
      ? []
      : refuse(`There are ${MAX_PERMANENT} permanent achievements already`);
  }
  const limited = known.filter((each) => each.period.kind !== "permanent");
  // One of every season is in the present one as well, and only windows make a later one fuller.
  const windows = [period, ...limited.map((each) => each.period)].filter(isWindow);
  const seasons = new Set([seasonOf(now), ...windows.flatMap(seasonsOf)]);
  const full = [...seasons]
    .filter((id) => id >= seasonOf(now) && touches(period, id))
    .toSorted()
    .find((id) => limited.filter((each) => takesPlace(each, id)).length >= MAX_IN_SEASON);
  return full === undefined
    ? []
    : refuse(`The season ${full} has ${MAX_IN_SEASON} achievements already`);
}

const refuse = (message: string): Reason[] => [{ field: "period", code: "limit_reached", message }];

type Window = Extract<AchievementRule["period"], { kind: "window" }>;
const isWindow = (period: AchievementRule["period"]): period is Window => period.kind === "window";

/** Every season in which a window lies at least partly. */
function seasonsOf({ startsAt, endsAt }: Window): string[] {
  const seasons = [];
  for (let id = seasonOf(startsAt); boundsOf(id).startsAt < endsAt; id = seasonAfter(id)) {
    seasons.push(id);
  }
  return seasons;
}

const touches = (period: AchievementRule["period"], seasonId: string): boolean =>
  !isWindow(period) || seasonsOf(period).includes(seasonId);

/** What was withdrawn in a season, after it had begun to count, still belongs to it, because players could earn it. */
function takesPlace({ period, withdrawnAt }: Known, seasonId: string): boolean {
  if (!touches(period, seasonId)) return false;
  if (withdrawnAt === null) return true;
  const { startsAt } = boundsOf(seasonId);
  return withdrawnAt >= startsAt && (!isWindow(period) || withdrawnAt >= period.startsAt);
}
