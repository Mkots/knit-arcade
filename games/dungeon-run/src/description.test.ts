import type { View } from "@knit-arcade/dungeon-run-server/messages";
import { expect, it } from "vitest";

import { describeFloor, describeTurn } from "./description.ts";
import { VIEW } from "./stand-ins.ts";
import { en } from "./texts/en.ts";

it("describes the hero, the four cells around it, and the way to everything else", () => {
  expect(describeFloor(VIEW, en)).toEqual([
    "Your hero: row 1, column 2 of 7",
    "Above: the end of the floor",
    "Right: moth, 1 health, acts next turn",
    "Below: wall",
    "Left: chest",
    "Staircase: 4 right, 6 down",
    "Chest: 1 left",
    "Moth, 1 health, acts next turn: 1 right",
    "Button beetle, 2 health, rests next turn: 3 down",
  ]);
  const open: View = { ...VIEW, chestOpen: true, hero: { x: 0, y: 0 } };
  expect(describeFloor(open, en)).toContain("Open chest: where you stand");
});

it.each<[Partial<View>, string]>([
  [
    { lastTurn: [{ type: "stepped", direction: "left" }, { type: "chest_opened" }] },
    "You step left. You open the chest: 40 points. 7 health left.",
  ],
  [
    {
      health: 4,
      lastTurn: [
        { type: "attacked", number: 1, monster: "moth", isGone: true },
        {
          type: "monster_moved",
          number: 2,
          monster: "moth",
          from: { x: 1, y: 1 },
          to: { x: 1, y: 2 },
        },
        { type: "hurt", number: 4, monster: "beetle", damage: 2 },
      ],
    },
    "You hit the moth, and it is gone. A button beetle hits you. 4 health left.",
  ],
  [
    { floor: 2, lastTurn: [{ type: "stepped", direction: "down" }, { type: "floor_cleared" }] },
    "You step down. You take the stairs. You are on floor 2. 7 health left.",
  ],
  [
    { outcome: "defeated", turnsLeft: 0, lastTurn: [{ type: "waited" }, { type: "defeated" }] },
    "You wait. That was the last turn. 7 health left.",
  ],
  [
    { health: 5, lastTurn: [{ type: "continued" }] },
    "You go on. The monsters next to you are gone. 5 health left.",
  ],
])("tells a turn once, with the health that is left: %j", (changes, sentence) => {
  expect(describeTurn({ ...VIEW, ...changes }, en)).toBe(sentence);
});
