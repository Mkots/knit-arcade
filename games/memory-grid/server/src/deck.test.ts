import { createHash } from "node:crypto";

import { expect, test } from "vitest";

import memoryGrid from "./index.ts";
import { CARDS, PAIRS } from "./messages.ts";

const DEALS = 64_000;
/** So many deals take seconds, and longer on a busy machine. Their speed is not the question. */
const PATIENCE_MS = 60_000;

const seedOf = (number: number): string =>
  createHash("sha256").update(`deal ${number}`).digest("hex").slice(0, 32);

/** What is true for this order: which motif lies on which card, and which cards are a pair. */
function describeOrder(deck: readonly number[]): string[] {
  return deck.flatMap((motif, index) => {
    const partner = deck.indexOf(motif, index + 1);
    const pair = partner === -1 ? [] : [`cards ${index + 1} and ${partner + 1} are a pair`];
    return [`motif ${motif} is on card ${index + 1}`, ...pair];
  });
}

/** The facts whose number is further away from the expected one than five standard deviations. */
function findUnlikely(counts: ReadonlyMap<string, number>): string[] {
  return [...counts].flatMap(([fact, count]) => {
    const share = fact.startsWith("motif") ? 1 / PAIRS : 1 / (CARDS - 1);
    const deviation = Math.sqrt(DEALS * share * (1 - share));
    return Math.abs(count - DEALS * share) < 5 * deviation ? [] : [`${fact}: ${count}`];
  });
}

// [test:memory-grid/fr-001#1]
test(
  "Sixteen cards lie face down, and every order is equally likely",
  () => {
    const attempt = memoryGrid.create({ seed: seedOf(0) });
    expect(memoryGrid.view(attempt)).toEqual({
      cards: Array.from({ length: CARDS }, () => ({ state: "closed" })),
      pairs: 0,
      mismatches: 0,
      allowance: 10,
      remainingSeconds: 180,
      score: 0,
      lastTurn: null,
    });
    expect(attempt.deck.toSorted((a, b) => a - b).join("")).toBe("0011223344556677");

    const orders = Array.from(
      { length: DEALS },
      (_, number) => memoryGrid.create({ seed: seedOf(number) }).deck,
    );
    expect(new Set(orders.map(String)).size).toBeGreaterThan(DEALS * 0.999);
    const counts = new Map<string, number>();
    for (const fact of orders.flatMap(describeOrder)) counts.set(fact, (counts.get(fact) ?? 0) + 1);
    expect(counts.size).toBe(CARDS * PAIRS + (CARDS * (CARDS - 1)) / 2);
    expect(findUnlikely(counts)).toEqual([]);
  },
  PATIENCE_MS,
);
