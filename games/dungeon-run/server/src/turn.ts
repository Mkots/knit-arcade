import { includesCell, isSame, stepFrom } from "./cells.ts";
import type { Command, Direction, Event } from "./messages.ts";
import { letMonstersAct } from "./monsters.ts";
import { endAfterTurn, enterFloor } from "./run.ts";
import { FLOORS, type Run, type Situation } from "./state.ts";

interface FloorTurn {
  readonly situation: Situation;
  readonly events: readonly Event[];
  /** The hero took the stairs, so no monster acted. */
  readonly isCleared: boolean;
}

/** One turn on a floor, or nothing if the hero cannot do that. */
export function playOnFloor(situation: Situation, command: Command): FloorTurn | undefined {
  const acted = letHeroAct(situation, command);
  if (acted === undefined) return undefined;
  if (isSame(acted.situation.hero, situation.stairs)) return { ...acted, isCleared: true };
  const answered = letMonstersAct({
    ...acted.situation,
    turnOnFloor: situation.turnOnFloor + 1,
  });
  return {
    situation: answered.situation,
    events: [...acted.events, ...answered.events],
    isCleared: false,
  };
}

/** One turn of a run with everything that follows from it, or nothing if it is impossible. */
// [impl:dungeon-run/fr-007#1]
export function playTurn(run: Run, command: Command): Run | undefined {
  const played = playOnFloor(run, command);
  if (played === undefined) return undefined;
  const { situation, events, isCleared } = played;
  const next: Run = {
    ...run,
    ...situation,
    turn: run.turn + 1,
    chests: run.chests + (situation.chestOpen && !run.chestOpen ? 1 : 0),
    lastTurn: events,
  };
  return endAfterTurn(isCleared ? clearFloor(next) : next);
}

function clearFloor(run: Run): Run {
  const cleared: Run = {
    ...run,
    cleared: run.cleared + 1,
    lastTurn: [...run.lastTurn, { type: "floor_cleared" }],
  };
  if (run.floor < FLOORS) return enterFloor(cleared, run.floor + 1);
  return {
    ...cleared,
    status: "completed",
    lastTurn: [...cleared.lastTurn, { type: "completed" }],
  };
}

type Action = Pick<FloorTurn, "situation" | "events">;

// [impl:dungeon-run/fr-004#1]
function letHeroAct(situation: Situation, command: Command): Action | undefined {
  if (command.kind === "wait") return { situation, events: [{ type: "waited" }] };
  const to = stepFrom(situation.hero, command.direction);
  if (to === undefined || includesCell(situation.walls, to)) return undefined;
  const target = situation.monsters.find(({ at }) => isSame(at, to));
  return target === undefined
    ? step({ ...situation, hero: to }, command.direction)
    : attack(situation, target.number);
}

/** The hero already stands on the new cell. */
function step(situation: Situation, direction: Direction): Action {
  const stepped: Event = { type: "stepped", direction };
  if (situation.chestOpen || !isSame(situation.hero, situation.chest)) {
    return { situation, events: [stepped] };
  }
  return {
    situation: { ...situation, chestOpen: true },
    events: [stepped, { type: "chest_opened" }],
  };
}

function attack(situation: Situation, target: number): Action {
  const events: Event[] = [];
  const monsters = situation.monsters.flatMap((monster) => {
    if (monster.number !== target) return [monster];
    const health = monster.health - 1;
    const isGone = health <= 0;
    events.push({ type: "attacked", number: target, monster: monster.kind, isGone });
    return isGone ? [] : [{ ...monster, health }];
  });
  return { situation: { ...situation, monsters }, events };
}
