import { CELLS } from "./cells.ts";
import type { Position } from "./messages.ts";
import type { FloorPlan } from "./state.ts";

/** One floor for each level, for a seed that gives no valid one. */
const DRAWINGS = [
  `E..#...
   .#...#.
   ....m..
   .#.C.#.
   ..#...b
   .#..m.#
   ......S`,
  `E...#..
   .#.....
   ...m.#.
   #.#..b.
   ..Cm..#
   .#..#..
   .b.m..S`,
  `...#..S
   .#..b..
   E..m.#.
   ..#....
   .#..b.#
   ...m.#m
   #..b..C`,
  `S..b.#C
   .#....m
   ..m#.b.
   #...m..
   .b.#..#
   .#..b#.
   ..m...E`,
  `Cm.b..S
   .#.#.b.
   ..m...#
   #.b.#.m
   ...b...
   .#.#.#.
   ..E..mb`,
];

export function takeFixedFloor(floor: number): FloorPlan {
  const drawing = DRAWINGS[floor - 1];
  if (drawing === undefined) throw new RangeError(`There is no floor ${floor}`);
  return readDrawing(drawing);
}

/** `#` wall, `E` entrance, `S` staircase, `C` chest, `m` moth, `b` beetle, `.` free. */
export function readDrawing(drawing: string): FloorPlan {
  const signs = drawing.replaceAll(/\s/g, "");
  const find = (sign: string): Position[] => CELLS.filter((_, index) => signs[index] === sign);
  const findOne = (sign: string): Position => {
    const [cell] = find(sign);
    if (cell === undefined) throw new RangeError(`A floor needs ${sign}`);
    return cell;
  };
  return {
    walls: find("#"),
    entrance: findOne("E"),
    stairs: findOne("S"),
    chest: findOne("C"),
    moths: find("m"),
    beetles: find("b"),
  };
}
