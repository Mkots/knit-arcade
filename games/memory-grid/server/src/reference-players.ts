import { nextInt, type Random, seedRandom } from "@knit-arcade/game-module";

import type { MemoryGridCommand, MemoryGridView } from "./messages.ts";

/** The chance in percent to remember a seen card until the next turn. */
export const REFERENCE_LEVELS = { beginner: 70, regular: 80, expert: 90 } as const;

export type ReferenceLevel = keyof typeof REFERENCE_LEVELS;

/** Decides on the next selection from what a player sees. */
export type ReferencePlayer = (view: MemoryGridView) => MemoryGridCommand;

/**
 * A program that plays like a person: it uses every pair that it remembers, and otherwise opens cards that it does not know. The
 * same seed gives the same decisions. One player is for one attempt.
 */
export function createReferencePlayer(seed: string, level: ReferenceLevel): ReferencePlayer {
  let random: Random = seedRandom(seed);
  /** The motif of each remembered card. */
  let memory = new Map<number, number>();

  const draw = (bound: number): number => {
    const drawn = nextInt(random, bound);
    random = drawn.random;
    return drawn.value;
  };
  const pick = (cards: readonly number[]): number | undefined =>
    cards.length === 0 ? undefined : cards[draw(cards.length)];

  return (view) => {
    const closed = listCards(view, "closed");
    const open = listCards(view, "open");
    const isNewTurn = open.length !== 1;
    for (const [index, card] of view.cards.entries()) {
      if (card.state === "open") memory.set(index + 1, card.motif);
      if (card.state === "found") memory.delete(index + 1);
    }
    if (isNewTurn) {
      memory = new Map([...memory].filter(() => draw(100) < REFERENCE_LEVELS[level]));
    }

    const [first] = open;
    const known = isNewTurn
      ? closed.find((card) => findMate(memory, card) !== undefined)
      : first && findMate(memory, first);
    const card =
      known ?? pick(closed.filter((candidate) => !memory.has(candidate))) ?? pick(closed);
    if (card === undefined) throw new Error("There is no closed card left");
    return { kind: "open", card };
  };
}

function listCards({ cards }: MemoryGridView, state: "closed" | "open"): number[] {
  return cards.flatMap((card, index) => (card.state === state ? [index + 1] : []));
}

/** Another remembered card with the same motif. */
function findMate(memory: ReadonlyMap<number, number>, card: number): number | undefined {
  const motif = memory.get(card);
  if (motif === undefined) return undefined;
  return [...memory].find(([other, seen]) => other !== card && seen === motif)?.[0];
}
