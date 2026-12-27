import { ITEM_LEVELS } from "@knit-arcade/contracts";

/** The item of each level that has one. */
export type LevelTrack = ReadonlyMap<number, string>;

/** The number of the item for level 5 among those that come with the platform. The others follow it. */
const FIRST_ITEM = 6;

/** For every season without a track of its own. It is no definition, so nobody can change or withdraw it. */
export const DEFAULT_TRACK: LevelTrack = new Map(
  ITEM_LEVELS.map((level, index) => [
    level,
    `00000000-0000-7000-8015-${String(FIRST_ITEM + index).padStart(12, "0")}`,
  ]),
);
