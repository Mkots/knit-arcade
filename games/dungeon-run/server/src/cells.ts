import type { Direction, Position } from "./messages.ts";

/** Cells in each row and each column of a floor. */
const SIZE = 7;

/** In the order in which a monster prefers them. */
const STEPS: Readonly<Record<Direction, Position>> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** All 49 cells, row after row. */
export const CELLS: readonly Position[] = Array.from({ length: SIZE * SIZE }, (_, index) => ({
  x: index % SIZE,
  y: Math.floor(index / SIZE),
}));

export function isSame(one: Position, other: Position): boolean {
  return one.x === other.x && one.y === other.y;
}

export function includesCell(cells: readonly Position[], cell: Position): boolean {
  return cells.some((other) => isSame(other, cell));
}

/** The next cell in this direction, or nothing at the border. */
export function stepFrom({ x, y }: Position, direction: Direction): Position | undefined {
  const step = STEPS[direction];
  const next = { x: x + step.x, y: y + step.y };
  return isInside(next.x) && isInside(next.y) ? next : undefined;
}

const NEIGHBOURS: readonly (readonly Position[])[] = CELLS.map((cell) => {
  const directions: readonly Direction[] = ["up", "right", "down", "left"];
  return directions
    .map((direction) => stepFrom(cell, direction))
    .filter((next) => next !== undefined);
});

/** The cells above, right, below and left, in this order and without those behind the border. */
export function neighboursOf(cell: Position): readonly Position[] {
  return NEIGHBOURS[indexOf(cell)] ?? [];
}

/** Whether both are the same cell or touch each other, also at a corner. */
export function isTouching(one: Position, other: Position): boolean {
  return Math.abs(one.x - other.x) <= 1 && Math.abs(one.y - other.y) <= 1;
}

export function indexOf({ x, y }: Position): number {
  return y * SIZE + x;
}

function isInside(coordinate: number): boolean {
  return coordinate >= 0 && coordinate < SIZE;
}
