import type { MeasureName } from "./limits.ts";
import { type Profile, PROFILES } from "./profiles.ts";
import type { Season, SeasonOfPlayer } from "./season.ts";

export interface Measured {
  readonly measure: MeasureName;
  readonly group: Profile | "all";
  readonly season: string;
  readonly value: number;
}

const TENTH = 10;

export function median(values: readonly number[]): number {
  const sorted = values.toSorted((one, other) => one - other);
  const middle = sorted.length / 2;
  return ((sorted[Math.ceil(middle) - 1] ?? 0) + (sorted[Math.floor(middle)] ?? 0)) / 2;
}

const sum = <Value>(values: readonly Value[], amount: (value: Value) => number): number =>
  values.reduce((total, value) => total + amount(value), 0);

/** Nothing out of nothing is 0. */
const share = (part: number, whole: number): number => (whole === 0 ? 0 : (100 * part) / whole);

type Players = readonly SeasonOfPlayer[];

/** Which part of an amount goes to the tenth of the players who are first by something else. */
function shareOfTenth(
  players: Players,
  rank: (player: SeasonOfPlayer) => number,
  amount: (player: SeasonOfPlayer) => number,
): number {
  const first = players
    .toSorted((one, other) => rank(other) - rank(one))
    .slice(0, Math.ceil(players.length / TENTH));
  return share(sum(first, amount), sum(players, amount));
}

type Calculate = (players: Players) => number;

/** Each of them is measured in every season. */
const CALCULATIONS: readonly (readonly [MeasureName, Calculate])[] = [
  [
    "wish to play",
    (players) =>
      share(
        sum(players, ({ played }) => played),
        sum(players, ({ wished }) => wished),
      ),
  ],
  ["growth of beads", measureGrowth],
  ["median balance", (players) => median(players.map(({ endBeads }) => endBeads))],
  ["median level", (players) => median(players.map(({ level }) => level))],
  ["loss through tournaments", measureLoss],
  [
    "XP of the richest tenth",
    // Who came later had no balance at the start of the season.
    (players) =>
      shareOfTenth(
        players.filter(({ isOld }) => isOld),
        ({ startBeads }) => startBeads,
        ({ xp }) => xp,
      ),
  ],
  [
    "prizes of the luckiest tenth",
    (players) =>
      shareOfTenth(
        players.filter(({ entries }) => entries > 0),
        ({ prizes }) => prizes,
        ({ prizes }) => prizes,
      ),
  ],
];

/** Without what the platform gives to everybody who registers. */
function measureGrowth(players: Players): number {
  const active = players.filter(({ activeDays }) => activeDays > 0).length;
  const growth = sum(
    players,
    ({ endBeads, startBeads, granted }) => endBeads - startBeads - granted,
  );
  return active === 0 ? 0 : growth / active;
}

/** The mean of those who entered. It is negative for those who win more than they pay. */
function measureLoss(players: Players): number {
  const entered = players.filter(({ entries }) => entries > 0);
  const loss = sum(entered, ({ entries, prizes }) => entries - prizes);
  return entered.length === 0 ? 0 : loss / entered.length;
}

/** Everything for each profile and for all together, in the seasons that are judged. */
export function measure(seasons: readonly Season[], judgedFrom: number): Measured[] {
  const beginners = (seasons[0]?.players ?? []).filter(({ isOld }) => isOld);
  const groups = ["all", ...PROFILES] as const;
  return groups.flatMap((group) => {
    const select = (players: Players): Players =>
      group === "all" ? players : players.filter(({ profile }) => profile === group);
    const first = select(beginners);
    const owners = first.filter(({ itemsBought }) => itemsBought > 0);
    const ownership: Measured = {
      measure: "owners of an item after their first season",
      group,
      season: seasons[0]?.id ?? "",
      value: share(owners.length, first.length),
    };
    return seasons
      .slice(judgedFrom)
      .flatMap(({ id: season, players }) =>
        CALCULATIONS.map(([name, calculate]): Measured => {
          const value = calculate(select(players));
          return { measure: name, group, season, value };
        }),
      )
      .concat(ownership);
  });
}

/** What a player gained on average in one judged season. Stitches count as the beads that they can become. */
export function measureGain(
  seasons: readonly Season[],
  judgedFrom: number,
  beadsForStitch: number,
): number {
  const played = seasons.slice(judgedFrom).flatMap(({ players }) => players);
  const gain = sum(
    played,
    ({ startBeads, endBeads, startStitches, endStitches }) =>
      endBeads - startBeads + (endStitches - startStitches) * beadsForStitch,
  );
  return played.length === 0 ? 0 : gain / played.length;
}
