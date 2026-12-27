import { nextInt, type Random } from "@knit-arcade/game-module";

import { includesCell, isSame, neighboursOf, stepFrom } from "./cells.ts";
import { type Distances, measureDistances } from "./distances.ts";
import type { Command, Direction, Position, View } from "./messages.ts";
import type { Situation } from "./state.ts";
import { playOnFloor } from "./turn.ts";

export type Level = "beginner" | "average" | "careful";

interface Decision {
  readonly command: Command;
  /** The state of the random numbers of this player, for its next decision. */
  readonly random: Random;
}

const DIRECTIONS: readonly Direction[] = ["up", "right", "down", "left"];
const ACTIONS: readonly Command[] = [
  ...DIRECTIONS.map((direction): Command => ({ kind: "move", direction })),
  { kind: "wait" },
];

/** How often in 100 turns a player goes anywhere, and how often it waits for a monster that is two steps away. */
const HABITS = {
  beginner: { carelessness: 25, patience: 0 },
  average: { carelessness: 5, patience: 70 },
} as const;

/** Decides one turn with the skill of this level, from nothing but what a client gets. */
// [impl:dungeon-run/fr-021#1]
export function play(level: Level, view: View, random: Random): Decision {
  if (level === "careful") return { command: lookAhead(view), random };
  const { carelessness, patience } = HABITS[level];
  const mood = nextInt(random, 100);
  if (mood.value < carelessness) {
    const possible = DIRECTIONS.filter((direction) => {
      const cell = stepFrom(view.hero, direction);
      return cell !== undefined && !includesCell(view.walls, cell);
    });
    const { value, random: next } = nextInt(mood.random, possible.length);
    return { command: move(possible[value] ?? "up"), random: next };
  }
  const situation = readSituation(view);
  const isNear = situation.monsters.some(({ at }) => countSteps(at, view.hero) === 2);
  const wait = nextInt(mood.random, 100);
  const isWaiting = isNear && wait.value < patience;
  return {
    command: attackNeighbour(view) ?? (isWaiting ? { kind: "wait" } : walk(situation)),
    random: wait.random,
  };
}

/** What the rules need to know about the floor. Everything of it is in the view. */
function readSituation(view: View): Situation {
  const beetleActsNext = view.monsters.some(({ kind, actsNext }) => kind === "beetle" && actsNext);
  return { ...view, turnOnFloor: beetleActsNext ? 1 : 0 };
}

function attackNeighbour({ hero, monsters }: View): Command | undefined {
  const direction = DIRECTIONS.find((candidate) => {
    const cell = stepFrom(hero, candidate);
    return cell !== undefined && monsters.some(({ at }) => isSame(at, cell));
  });
  return direction && move(direction);
}

/** One step on the shortest way to the closed chest, and then to the staircase. */
function walk(situation: Situation): Command {
  const distance = measureToGoal(situation);
  const direction = DIRECTIONS.find((candidate) => {
    const cell = stepFrom(situation.hero, candidate);
    return cell !== undefined && distance(cell) < distance(situation.hero);
  });
  return direction === undefined ? { kind: "wait" } : move(direction);
}

function measureToGoal({ walls, stairs, chest, chestOpen }: Situation): Distances {
  return chestOpen ? measureDistances(stairs, walls) : measureDistances(chest, [...walls, stairs]);
}

/** The action with the best outcome after two turns. */
function lookAhead(view: View): Command {
  const situation = readSituation(view);
  let best: Command = { kind: "wait" };
  let highest = Number.NEGATIVE_INFINITY;
  for (const command of ACTIONS) {
    const value = rateAction(situation, command, 1);
    if (value > highest) {
      highest = value;
      best = command;
    }
  }
  return best;
}

/** What this action leads to, if the best ones follow in so many further turns. */
function rateAction(situation: Situation, command: Command, further: number): number {
  const turn = playOnFloor(situation, command);
  if (turn === undefined) return Number.NEGATIVE_INFINITY;
  if (turn.isCleared || turn.situation.health === 0 || further === 0) {
    return rate(turn.situation, turn.isCleared);
  }
  return Math.max(...ACTIONS.map((next) => rateAction(turn.situation, next, further - 1)));
}

const VALUES = { health: 100, chest: 200, floor: 50, monster: 12, step: 5, threat: 3 } as const;

/** Health is worth most, then the chest, then being close to the goal. A monster beside the hero is a threat. */
function rate(situation: Situation, isCleared: boolean): number {
  const { hero, health, chestOpen, monsters } = situation;
  if (health === 0) return -10_000;
  const kept = health * VALUES.health + (chestOpen ? VALUES.chest : 0);
  if (isCleared) return kept + VALUES.floor;
  const threats = neighboursOf(hero).filter((cell) =>
    monsters.some(({ at }) => isSame(at, cell)),
  ).length;
  return (
    kept -
    monsters.length * VALUES.monster -
    threats * VALUES.threat -
    measureToGoal(situation)(hero) * VALUES.step
  );
}

function countSteps(one: Position, other: Position): number {
  return Math.abs(one.x - other.x) + Math.abs(one.y - other.y);
}

function move(direction: Direction): Command {
  return { kind: "move", direction };
}
