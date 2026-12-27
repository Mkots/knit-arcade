import type { Profile } from "./profiles.ts";

/** What a run measures for each season, and the unit of it. */
export const MEASURES = {
  "wish to play": "percent",
  "growth of beads": "beads per active player",
  "median balance": "beads",
  "median level": "level",
  "owners of an item after their first season": "percent",
  "loss through tournaments": "beads",
  "XP of the richest tenth": "percent",
  "prizes of the luckiest tenth": "percent",
} as const;
export type MeasureName = keyof typeof MEASURES;

interface Limit {
  readonly measure: MeasureName;
  readonly group: Profile | "all";
  readonly min?: number;
  readonly max?: number;
}

export const WISH_TO_PLAY: MeasureName = "wish to play";

/** What the economy has to keep in each judged season with each seed. */
export const LIMITS: readonly Limit[] = [
  { measure: WISH_TO_PLAY, group: "new", min: 99 },
  { measure: WISH_TO_PLAY, group: "casual", min: 99 },
  { measure: WISH_TO_PLAY, group: "regular", min: 99 },
  { measure: WISH_TO_PLAY, group: "heavy", min: 95 },
  { measure: "growth of beads", group: "all", max: 1000 },
  { measure: "median balance", group: "regular", min: 100, max: 3000 },
  { measure: "median level", group: "casual", min: 5, max: 12 },
  { measure: "median level", group: "regular", min: 14, max: 25 },
  { measure: "median level", group: "heavy", min: 25, max: 55 },
  { measure: "owners of an item after their first season", group: "regular", min: 80 },
  { measure: "loss through tournaments", group: "regular", max: 300 },
  { measure: "XP of the richest tenth", group: "all", max: 50 },
];

/** The median performance that the reference players of each game reach. */
export const REFERENCE_PERFORMANCE = { min: 400, max: 600 } as const;
