import type { Random } from "@knit-arcade/game-module";

import type { Event, MonsterKind, Position } from "./messages.ts";

/** Where everything is when the hero arrives on a floor. */
export interface FloorPlan {
  readonly walls: readonly Position[];
  readonly entrance: Position;
  readonly stairs: Position;
  readonly chest: Position;
  readonly moths: readonly Position[];
  readonly beetles: readonly Position[];
}

export interface Monster {
  /** The order in which the monsters act. */
  readonly number: number;
  readonly kind: MonsterKind;
  readonly at: Position;
  readonly health: number;
}

/** Everything that decides how a turn goes on one floor. A client sees all of it. */
export interface Situation {
  readonly walls: readonly Position[];
  readonly entrance: Position;
  readonly stairs: Position;
  readonly chest: Position;
  readonly chestOpen: boolean;
  readonly hero: Position;
  readonly health: number;
  /** Turns since the hero arrived. */
  readonly turnOnFloor: number;
  /** In the order of their numbers. */
  readonly monsters: readonly Monster[];
}

/** One attempt. */
export interface Run extends Situation {
  /** Only makes the next floors, so nothing that the player does changes them. Never leaves the module. */
  readonly random: Random;
  readonly floor: number;
  readonly turn: number;
  /** The time of play at the last step. */
  readonly playedMs: number;
  readonly cleared: number;
  /** Opened chests. */
  readonly chests: number;
  readonly lastTurn: readonly Event[];
  readonly status: "running" | "completed" | "defeated";
  /** Only has a meaning after a defeat. */
  readonly continueAllowed: boolean;
}

export const FLOORS = 5;
export const FULL_HEALTH = 10;
export const MAX_TURNS = 300;
export const MAX_PLAY_MS = 600_000;
