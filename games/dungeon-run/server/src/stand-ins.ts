import { readDrawing } from "./fixed-floors.ts";
import type { Command, Direction, Event } from "./messages.ts";
import { placeMonsters } from "./monsters.ts";
import { startRun } from "./run.ts";
import type { Run } from "./state.ts";
import { playTurn } from "./turn.ts";

export const SEED = "0123456789abcdef0123456789abcdef";

/** A run on a drawn floor, with the hero on its entrance. The first beetles are the first ones of the drawing, row after row. */
export function drawRun(drawing: string, changes: Partial<Run> = {}): Run {
  const plan = readDrawing(drawing);
  return {
    ...startRun(SEED),
    walls: plan.walls,
    entrance: plan.entrance,
    stairs: plan.stairs,
    chest: plan.chest,
    hero: plan.entrance,
    monsters: placeMonsters(plan),
    ...changes,
  };
}

export const WAIT: Command = { kind: "wait" };

export function move(direction: Direction): Command {
  return { kind: "move", direction };
}

/** Plays possible turns. */
export function playAll(run: Run, commands: readonly Command[]): Run {
  return commands.reduce((state, command) => {
    const next = playTurn(state, command);
    if (next === undefined) throw new Error(`${JSON.stringify(command)} is impossible`);
    return next;
  }, run);
}

export function eventTypes(run: Run): Event["type"][] {
  return run.lastTurn.map(({ type }) => type);
}
