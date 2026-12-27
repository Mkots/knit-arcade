import type { startResult } from "@knit-arcade/evidence";

import { LIMITS, MEASURES, REFERENCE_PERFORMANCE, WISH_TO_PLAY } from "./limits.ts";
import type { Measured } from "./measures.ts";
import type { ReferenceGame } from "./reference-games.ts";
import { type Change, describeChange } from "./variants.ts";

/** One line of the report. Without a limit, a measure is only shown. */
export type Line = Parameters<Awaited<ReturnType<typeof startResult>>>[1][number];

function compare(line: Line, { min, max }: { readonly min?: number; readonly max?: number }) {
  const lines: Line[] = [];
  if (min !== undefined) {
    lines.push({ ...line, name: `${line.name}, at least`, limit: min, met: line.value >= min });
  }
  if (max !== undefined) {
    lines.push({ ...line, name: `${line.name}, at most`, limit: max, met: line.value <= max });
  }
  return lines.length === 0 ? [line] : lines;
}

/** Every measure of a run with its limit, whether it is met or not. */
// [impl:platform-quality/fr-019#1]
export function judge(measured: readonly Measured[], seed: number): Line[] {
  return measured.flatMap(({ measure, group, season, value }) => {
    const line = { name: measure, value, unit: MEASURES[measure], profile: group, season, seed };
    const limit = LIMITS.find((each) => each.measure === measure && each.group === group);
    return compare(line, limit ?? {});
  });
}

export function judgeGames(games: readonly ReferenceGame[]): Line[] {
  return games.flatMap(({ gameId, performance }) =>
    compare(
      { name: `median performance in ${gameId}`, value: performance, unit: "performance" },
      REFERENCE_PERFORMANCE,
    ),
  );
}

const rename = (line: Line, name: string): Line => ({ ...line, name });
const isBroken = ({ met }: Line): boolean => met === false;
const nameOf = ({ name, profile = "all" }: Line): string => `${name}, ${profile}`;

interface ChangedRun {
  readonly change: Change;
  readonly measured: readonly Measured[];
}

/**
 * Names each limit that a change breaks and that holds without it. The wish to play has to survive every change, so it is named even if it
 * is broken anyway.
 */
export function judgeChanges(
  unchanged: readonly Measured[],
  changed: readonly ChangedRun[],
  seed: number,
): Line[] {
  const before = new Set(judge(unchanged, seed).filter(isBroken).map(nameOf));
  return changed.flatMap(({ change, measured }) => {
    const title = describeChange(change);
    const broken = judge(measured, seed).filter(isBroken);
    const lines = broken.filter(
      (line) => line.name.startsWith(WISH_TO_PLAY) || !before.has(nameOf(line)),
    );
    const limits = new Set(lines.map(nameOf)).size;
    return [
      { name: `limits broken with ${title}`, value: limits, unit: "limits", seed },
      ...lines.map((line) => rename(line, `${line.name}, with ${title}`)),
    ];
  });
}

interface Exploitation {
  readonly name: string;
  /** In beads, for each player and season. */
  readonly without: number;
  readonly gain: number;
}

/** Nothing that somebody does on purpose may be worth more than the same life without it. */
export function judgeExploitations(exploitations: readonly Exploitation[], seed: number): Line[] {
  return exploitations.map(({ name, without, gain }) => {
    const value = gain - without;
    const line = { name: `gain by ${name}`, profile: "optimizer", seed };
    return { ...line, value, unit: "beads in a season", limit: 0, met: value <= 0 };
  });
}

interface Parts {
  readonly seeds: readonly Line[];
  readonly games: readonly Line[];
  readonly changes: readonly Line[];
  readonly exploitations: readonly Line[];
}

/**
 * Every limit has to be met with every seed. A change of a number may break other limits than the wish to play, and is only named then.
 */
export function decide({ seeds, games, changes, exploitations }: Parts): "passed" | "failed" {
  const decisive = [
    ...seeds,
    ...games,
    ...changes.filter(({ name }) => name.startsWith(WISH_TO_PLAY)),
    ...exploitations,
  ];
  return decisive.length > 0 && !decisive.some(isBroken) ? "passed" : "failed";
}

const round = (value: number): number => Math.round(value * 100) / 100;

export function describeLine(line: Line): string {
  const { name, profile, season, seed, value, unit, limit, met } = line;
  const place = [profile, season, seed === undefined ? undefined : `seed ${seed}`]
    .filter((part) => part !== undefined)
    .join(", ");
  const state = met === undefined ? "shown " : met ? "met   " : "missed";
  const compared = limit === undefined ? "" : `, the limit is ${limit}`;
  return `${state} ${name} (${place}): ${round(value)}${compared} ${unit}`;
}
