import type { View } from "@knit-arcade/dungeon-run-server/messages";

/** A state in the middle of a run. */
export const VIEW: View = {
  floor: 3,
  health: 7,
  score: 280,
  chests: 1,
  turn: 40,
  turnsLeft: 260,
  secondsLeft: 500,
  walls: [
    { x: 1, y: 1 },
    { x: 4, y: 4 },
  ],
  entrance: { x: 6, y: 1 },
  stairs: { x: 5, y: 6 },
  chest: { x: 0, y: 0 },
  chestOpen: false,
  hero: { x: 1, y: 0 },
  monsters: [
    { number: 1, kind: "moth", at: { x: 2, y: 0 }, health: 1, actsNext: true },
    { number: 4, kind: "beetle", at: { x: 1, y: 3 }, health: 2, actsNext: false },
  ],
  lastTurn: [{ type: "waited" }],
  outcome: null,
};
