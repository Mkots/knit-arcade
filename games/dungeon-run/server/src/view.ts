import type { View } from "./messages.ts";
import { actsIn } from "./monsters.ts";
import { countScore } from "./score.ts";
import { MAX_PLAY_MS, MAX_TURNS, type Run } from "./state.ts";

const SECOND_MS = 1000;

/** Names each field that a player may see. The run also knows what comes next, so it is never copied as a whole. */
// [impl:dungeon-run/fr-011#1]
export function describeView(run: Run): View {
  return {
    floor: run.floor,
    health: run.health,
    score: countScore(run),
    chests: run.chests,
    turn: run.turn,
    turnsLeft: MAX_TURNS - run.turn,
    secondsLeft: Math.max(0, Math.ceil((MAX_PLAY_MS - run.playedMs) / SECOND_MS)),
    walls: [...run.walls],
    entrance: run.entrance,
    stairs: run.stairs,
    chest: run.chest,
    chestOpen: run.chestOpen,
    hero: run.hero,
    monsters: run.monsters.map(({ number, kind, at, health }) => ({
      number,
      kind,
      at,
      health,
      actsNext: actsIn(run.turnOnFloor + 1, kind),
    })),
    lastTurn: [...run.lastTurn],
    outcome: run.status === "running" ? null : run.status,
  };
}
