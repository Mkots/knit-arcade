import type { Direction, Position, View } from "@knit-arcade/dungeon-run-server/messages";

import { STEPS } from "./description.ts";

export type Actor = "hero" | number;

/** How a figure gets to where it already is. */
export interface Motion {
  /** Where it comes from. */
  readonly from?: Position;
  /** A short move towards a neighbour and back. */
  readonly towards?: Direction;
  readonly pose?: "attacking" | "hurt";
}

/** What moved in the last turn. Nothing does between two floors. */
export function planMotions(before: View, view: View): ReadonlyMap<Actor, Motion> {
  const motions = new Map<Actor, Motion>();
  if (before.floor !== view.floor) return motions;
  const add = (actor: Actor, motion: Motion): void => {
    motions.set(actor, { ...motions.get(actor), ...motion });
  };
  for (const event of view.lastTurn) {
    if (event.type === "stepped") add("hero", { from: before.hero });
    if (event.type === "monster_moved") add(event.number, { from: event.from });
    if (event.type === "attacked") {
      add("hero", { ...lunge(before.hero, findMonster(before, event.number)), pose: "attacking" });
    }
    if (event.type === "hurt") {
      add(event.number, {
        ...lunge(findMonster(view, event.number), view.hero),
        pose: "attacking",
      });
      add("hero", { pose: "hurt" });
    }
  }
  return motions;
}

function findMonster({ monsters }: View, number: number): Position | undefined {
  return monsters.find((monster) => monster.number === number)?.at;
}

function lunge(from: Position | undefined, to: Position | undefined): Motion {
  if (from === undefined || to === undefined) return {};
  const directions: readonly Direction[] = ["up", "right", "down", "left"];
  const towards = directions.find((direction) => {
    const step = STEPS[direction];
    return from.x + step.x === to.x && from.y + step.y === to.y;
  });
  return towards === undefined ? {} : { towards };
}

/** Where a figure is at this part of its motion, from 0 to 1, seen from its real place. In cells. */
export function placeAt(motion: Motion, at: Position, progress: number): Position {
  const offset = { x: 0, y: 0 };
  if (motion.from !== undefined) {
    const rest = (1 - progress) ** 2;
    offset.x += (motion.from.x - at.x) * rest;
    offset.y += (motion.from.y - at.y) * rest;
  }
  if (motion.towards !== undefined) {
    const reach = Math.sin(progress * Math.PI) * 0.35;
    offset.x += STEPS[motion.towards].x * reach;
    offset.y += STEPS[motion.towards].y * reach;
  }
  return { x: at.x + offset.x, y: at.y + offset.y };
}
