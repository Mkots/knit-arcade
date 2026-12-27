import { expect, it } from "vitest";

import { canPlay, type ClientEvent, type ClientState, reduce, START } from "./client-state.ts";
import { VIEW } from "./stand-ins.ts";

function after(...events: readonly ClientEvent[]): ClientState {
  return events.reduce(reduce, START);
}

const RUNNING: readonly ClientEvent[] = [
  { type: "requested" },
  { type: "started", mode: "paid" },
  { type: "state", view: VIEW },
];
const NEXT = { ...VIEW, turn: 41, turnsLeft: 259 };

function afterState(changes: object): ClientState {
  return after(...RUNNING, { type: "state", view: { ...NEXT, ...changes } });
}

it("loads until the first state arrives, and does not tell its last turn", () => {
  expect(after(...RUNNING.slice(0, 2))).toMatchObject({ stage: "loading", mode: "paid" });
  const running = after(...RUNNING);
  expect(running).toMatchObject({ stage: "playing", view: VIEW, news: undefined });
  expect(canPlay(running)).toBe(true);
});

it("tells a new turn once, and not again when only the time has passed", () => {
  const next = after(...RUNNING, { type: "state", view: NEXT });
  expect(next.news).toEqual(NEXT);
  const later = reduce(next, { type: "state", view: { ...NEXT, secondsLeft: 499 } });
  expect(later.view?.secondsLeft).toBe(499);
  expect(later.news).toBe(next.news);
});

it("warns when 30 turns or 60 seconds are left", () => {
  expect(afterState({ turnsLeft: 31, secondsLeft: 61 })).toMatchObject({
    isFewTurns: false,
    isLittleTime: false,
  });
  expect(afterState({ turnsLeft: 30 })).toMatchObject({ isFewTurns: true, isLittleTime: false });
  expect(afterState({ secondsLeft: 60 })).toMatchObject({ isFewTurns: false, isLittleTime: true });
});

it("goes from a defeat over the offer back to the run", () => {
  const defeated = { ...NEXT, health: 0, outcome: "defeated" };
  const offered = after(
    ...RUNNING,
    { type: "state", view: defeated },
    { type: "offered", endsAt: 30_000 },
  );
  expect(offered).toMatchObject({ stage: "offered", endsAt: 30_000 });
  expect(canPlay(offered)).toBe(false);
  const declined = reduce(offered, { type: "purchase", purchase: "insufficient_balance" });
  expect(declined).toMatchObject({ stage: "offered", purchase: "insufficient_balance" });
  const continued = { ...defeated, health: 5, outcome: null, lastTurn: [{ type: "continued" }] };
  const goingOn = reduce(offered, { type: "state", view: continued });
  expect(goingOn).toMatchObject({ stage: "playing", news: continued, purchase: "idle" });
});

it("blocks the input during a pause, and while the player is asked about leaving", () => {
  const paused = after(...RUNNING, { type: "paused", endsAt: 60_000 });
  expect(paused.stage).toBe("paused");
  expect(canPlay(paused)).toBe(false);
  expect(canPlay(reduce(paused, { type: "resumed" }))).toBe(true);
  expect(canPlay(after(...RUNNING, { type: "leaving", isLeaving: true }))).toBe(false);
});

it("counts refused moves, until a turn is played", () => {
  const twice = after(
    ...RUNNING,
    { type: "refused", reason: "blocked" },
    { type: "refused", reason: "blocked" },
  );
  expect(twice.refusal).toEqual({ reason: "blocked", count: 2 });
  const later = { ...VIEW, secondsLeft: 499 };
  expect(reduce(twice, { type: "state", view: later }).refusal).toBe(twice.refusal);
  expect(reduce(twice, { type: "state", view: NEXT }).refusal).toBeUndefined();
});

it("starts another run without anything of the last one", () => {
  const ended = after(...RUNNING, { type: "ended", outcome: "defeated", score: 280 });
  expect(ended).toMatchObject({ stage: "ended", end: { outcome: "defeated", score: 280 } });
  expect(reduce(ended, { type: "started", mode: "paid" })).toEqual({
    ...START,
    stage: "loading",
    mode: "paid",
  });
});

it("stops at a state that it does not understand, and when the platform closes the game", () => {
  expect(after(...RUNNING, { type: "state", view: { level: 3 } })).toMatchObject({
    stage: "problem",
    problem: "outdated",
  });
  const closed = after(...RUNNING, { type: "problem", problem: "closed" });
  expect(reduce(closed, { type: "ended", outcome: "failed", score: null })).toBe(closed);
});
