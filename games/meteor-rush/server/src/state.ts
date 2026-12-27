import type { Random } from "@knit-arcade/game-module";

export const STEPS_PER_SECOND = 20;
/** The steps of a complete run, which are 120 seconds. */
export const STEPS = 2400;
/** The place above the field where meteors and stars appear. */
export const START_Y = -18;

export interface FallingObject {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Units in a step. */
  readonly fall: number;
}

/** A run is plain data. Every change makes a new one. */
export interface Run {
  readonly step: number;
  readonly shipX: number;
  /** Where the ship moves to, or null while it stays. */
  readonly target: number | null;
  readonly lives: number;
  /** The last step in which meteors have no effect. */
  readonly protectedUntil: number;
  /** Collected stars. */
  readonly stars: number;
  /** Lost lives. */
  readonly hits: number;
  readonly meteors: readonly FallingObject[];
  readonly fallingStars: readonly FallingObject[];
  /** The first free lane of the latest wave, or null before the first one. */
  readonly passage: number | null;
  /** The same of the next wave. It is known one wave ahead, because the stars need it. */
  readonly nextPassage: number;
  readonly lastId: number;
  readonly random: Random;
}
