import { includesCell, neighboursOf } from "./cells.ts";
import { measureDistances } from "./distances.ts";
import type { Event, MonsterKind } from "./messages.ts";
import type { FloorPlan, Monster, Situation } from "./state.ts";

const KINDS: Readonly<Record<MonsterKind, { health: number; damage: number; everyTurns: number }>> =
  {
    moth: { health: 1, damage: 1, everyTurns: 1 },
    beetle: { health: 2, damage: 2, everyTurns: 2 },
  };

/** Gives the monsters of a new floor their numbers, moths first. */
export function placeMonsters({ moths, beetles }: FloorPlan): readonly Monster[] {
  return [
    ...moths.map((at) => ({ kind: "moth" as const, at })),
    ...beetles.map((at) => ({ kind: "beetle" as const, at })),
  ].map(({ kind, at }, index) => ({ number: index + 1, kind, at, health: KINDS[kind].health }));
}

/** Whether a monster of this kind does something in this turn, counted since the hero arrived. */
export function actsIn(turnOnFloor: number, kind: MonsterKind): boolean {
  return turnOnFloor % KINDS[kind].everyTurns === 0;
}

/** Lets one monster after the other attack or come closer, as long as the hero has health. */
// [impl:dungeon-run/fr-005#1]
export function letMonstersAct(situation: Situation): {
  readonly situation: Situation;
  readonly events: readonly Event[];
} {
  const { walls, stairs, chest, chestOpen, hero, turnOnFloor } = situation;
  const blocked = [...walls, stairs, ...(chestOpen ? [] : [chest])];
  const distance = measureDistances(hero, blocked);
  const monsters = [...situation.monsters];
  const events: Event[] = [];
  let { health } = situation;
  for (const [index, monster] of monsters.entries()) {
    if (health === 0) break;
    if (!actsIn(turnOnFloor, monster.kind)) continue;
    const { number, kind, at } = monster;
    if (distance(at) === 1) {
      const left = loseHealth(health, KINDS[kind].damage);
      events.push({ type: "hurt", number, monster: kind, damage: health - left });
      health = left;
      continue;
    }
    const taken = monsters.map((other) => other.at);
    const to = neighboursOf(at).find(
      (cell) => distance(cell) < distance(at) && !includesCell(taken, cell),
    );
    if (to === undefined) continue;
    monsters[index] = { ...monster, at: to };
    events.push({ type: "monster_moved", number, monster: kind, from: at, to });
  }
  return { situation: { ...situation, health, monsters }, events };
}

// [impl:dungeon-run/fr-006#1]
function loseHealth(health: number, damage: number): number {
  return Math.max(0, health - damage);
}
