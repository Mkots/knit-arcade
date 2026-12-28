import type { View } from "@knit-arcade/dungeon-run-server/messages";

/** Floor 3 in the middle of a run. All four cells around the hero are free. */
export const VIEW: View = {
  floor: 3,
  health: 7,
  score: 360,
  chests: 3,
  turn: 40,
  turnsLeft: 260,
  secondsLeft: 500,
  walls: [
    { x: 1, y: 1 },
    { x: 5, y: 1 },
    { x: 1, y: 5 },
    { x: 5, y: 5 },
    { x: 0, y: 3 },
    { x: 4, y: 6 },
    { x: 2, y: 0 },
    { x: 6, y: 4 },
  ],
  entrance: { x: 3, y: 6 },
  stairs: { x: 6, y: 0 },
  chest: { x: 0, y: 6 },
  chestOpen: true,
  hero: { x: 3, y: 3 },
  monsters: [
    { number: 1, kind: "moth", at: { x: 3, y: 0 }, health: 1, actsNext: true },
    { number: 4, kind: "beetle", at: { x: 6, y: 6 }, health: 2, actsNext: false },
  ],
  lastTurn: [{ type: "waited" }],
  outcome: null,
};

/** The state after so many more turns, in which nothing happened. */
export function waitOn(view: View, turns = 1): View {
  return {
    ...view,
    turn: view.turn + turns,
    turnsLeft: view.turnsLeft - turns,
    lastTurn: [{ type: "waited" }],
  };
}

/** The hero hits the moth, and the beetle hits the hero. */
export const FIGHT: View = {
  ...waitOn(VIEW),
  health: 5,
  hero: { x: 6, y: 5 },
  monsters: VIEW.monsters.filter(({ kind }) => kind === "beetle"),
  lastTurn: [
    { type: "attacked", number: 1, monster: "moth", isGone: true },
    { type: "hurt", number: 4, monster: "beetle", damage: 2 },
  ],
};

export const DEFEATED: View = {
  ...waitOn(VIEW, 2),
  health: 0,
  lastTurn: [
    { type: "waited" },
    { type: "hurt", number: 4, monster: "beetle", damage: 2 },
    { type: "defeated" },
  ],
  outcome: "defeated",
};
