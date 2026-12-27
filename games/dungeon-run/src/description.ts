import type { Direction, Event, Position, View } from "@knit-arcade/dungeon-run-server/messages";

import type { Texts } from "./texts/en.ts";

const SIZE = 7;
const DIRECTIONS: readonly Direction[] = ["up", "right", "down", "left"];

export const STEPS: Readonly<Record<Direction, Position>> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** The current floor in words, one line for each thing: the hero, the four cells around it, and the way to everything else. */
// The tag of FR-015 belongs here.
export function describeFloor(view: View, texts: Texts): readonly string[] {
  const { floor } = texts;
  const { hero, stairs, chest, chestOpen, monsters } = view;
  const things: readonly (readonly [string, Position])[] = [
    [floor.stairs, stairs],
    [chestOpen ? capitalize(floor.openChest) : floor.chest, chest],
    ...monsters.map(
      ({ kind, health, actsNext, at }) => [floor.monster(kind, health, actsNext), at] as const,
    ),
  ];
  return [
    floor.hero(hero.y + 1, hero.x + 1),
    ...DIRECTIONS.map((direction) => floor.beside(direction, describeCell(view, direction, texts))),
    ...things.map(([what, at]) => floor.place(what, describeWay(hero, at, texts))),
  ];
}

/** What happened in the last turn, and how much health is left, as one text. */
export function describeTurn(view: View, texts: Texts): string {
  const { turn } = texts;
  const sentences = view.lastTurn.map((event) => describeEvent(event, texts));
  const isOnNewFloor = view.outcome === null && has(view, "floor_cleared");
  const isOutOfTurns = view.outcome === "defeated" && view.health > 0;
  return [
    ...sentences,
    isOnNewFloor ? turn.arrived(view.floor) : "",
    isOutOfTurns ? turn.lastTurn : "",
    turn.health(view.health),
  ]
    .filter((sentence) => sentence !== "")
    .join(" ");
}

function describeEvent(event: Event, { turn }: Texts): string {
  switch (event.type) {
    case "stepped":
      return turn.stepped(event.direction);
    case "waited":
      return turn.waited;
    case "attacked":
      return turn.attacked(event.monster, event.isGone);
    case "chest_opened":
      return turn.chestOpened;
    case "floor_cleared":
      return turn.floorCleared;
    case "hurt":
      return turn.hurt(event.monster);
    case "completed":
      return turn.completed;
    case "continued":
      return turn.continued;
    // Both are visible in the description of the floor, and in the health.
    case "monster_moved":
    case "defeated":
      return "";
  }
}

function describeCell(view: View, direction: Direction, { floor }: Texts): string {
  const at = stepFrom(view.hero, direction);
  if (at === undefined) return floor.border;
  if (view.walls.some((wall) => isSame(wall, at))) return floor.wall;
  const monster = view.monsters.find((other) => isSame(other.at, at));
  if (monster !== undefined) {
    return lowerCase(floor.monster(monster.kind, monster.health, monster.actsNext));
  }
  if (isSame(view.stairs, at)) return lowerCase(floor.stairs);
  if (isSame(view.chest, at)) return view.chestOpen ? floor.openChest : lowerCase(floor.chest);
  return floor.free;
}

function describeWay(from: Position, to: Position, { floor }: Texts): string {
  const across = to.x - from.x;
  const down = to.y - from.y;
  const parts = [
    across === 0 ? "" : floor.way(Math.abs(across), across > 0 ? "right" : "left"),
    down === 0 ? "" : floor.way(Math.abs(down), down > 0 ? "down" : "up"),
  ].filter((part) => part !== "");
  return parts.length === 0 ? floor.here : parts.join(", ");
}

export function isSame(one: Position, other: Position): boolean {
  return one.x === other.x && one.y === other.y;
}

function stepFrom({ x, y }: Position, direction: Direction): Position | undefined {
  const next = { x: x + STEPS[direction].x, y: y + STEPS[direction].y };
  const isInside = next.x >= 0 && next.x < SIZE && next.y >= 0 && next.y < SIZE;
  return isInside ? next : undefined;
}

function has(view: View, type: Event["type"]): boolean {
  return view.lastTurn.some((event) => event.type === type);
}

function capitalize(text: string): string {
  return text.slice(0, 1).toUpperCase() + text.slice(1);
}

function lowerCase(text: string): string {
  return text.slice(0, 1).toLowerCase() + text.slice(1);
}
