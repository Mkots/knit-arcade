import { randomUUIDv7 } from "node:crypto";

import type { LedgerEntry, Posted } from "@knit-arcade/api/wallet";
import { array, constantFrom, integer, nat, oneof, record, sample } from "fast-check";
import { expect, it } from "vitest";

import { findBreaches } from "../properties/invariants.ts";
import {
  describeEntry,
  describeExchange,
  describePayout,
  describePrize,
  describeStake,
  describeStitches,
  startWallet,
} from "./fixture.ts";

const OPERATIONS = 10_000;
const PLAYERS = 50;
const TOURNAMENTS = 5;
const AT_ONCE = 8;
/** The same operations in every run. Another number tries others. */
const SEED = Number(process.env["PROPERTY_SEED"] ?? 8);

const operation = record({
  action: constantFrom("stake", "payout", "stitches", "exchange", "entry", "prize"),
  player: nat(PLAYERS - 1),
  tournament: nat(TOURNAMENTS - 1),
  amount: integer({ min: 1, max: 400 }),
  /** One of three operations is about a key of before. */
  key: oneof(
    { weight: 4, arbitrary: record({ use: constantFrom("new"), place: nat() }) },
    { weight: 2, arbitrary: record({ use: constantFrom("again", "changed"), place: nat() }) },
  ),
});

type Operation = Parameters<Parameters<typeof operation.map>[0]>[0];

// [test:wallet/sc-001#1]
it(
  `leaves balanced books after ${OPERATIONS} random operations (PROPERTY_SEED=${SEED})`,
  { timeout: 600_000 },
  async () => {
    await using platform = await startWallet();
    const players: string[] = [];
    while (players.length < PLAYERS) players.push(await platform.createPlayer());
    const tournaments = Array.from({ length: TOURNAMENTS }, () => randomUUIDv7());
    // Without a longest length, some seeds ask for more operations than the memory holds.
    const operations = array(operation, {
      minLength: OPERATIONS,
      maxLength: OPERATIONS,
      size: "max",
    });
    const [drawn = []] = await sample(operations, { numRuns: 1, seed: SEED });

    const model = createModel(players);
    const asked: LedgerEntry[] = [];
    const surprises: string[] = [];
    const counts = { accepted: 0, replayed: 0, insufficient: 0, conflict: 0 };

    for (let start = 0; start < OPERATIONS; start += AT_ONCE) {
      const entries = drawn
        .slice(start, Math.min(start + AT_ONCE, OPERATIONS))
        .map((each) => plan({ players, tournaments, asked }, each));
      asked.push(...entries);
      const results = await Promise.allSettled(entries.map((entry) => platform.post(entry)));
      for (const [index, result] of results.entries()) {
        const entry = entries[index];
        if (entry === undefined) throw new Error("There is a result without its operation");
        const outcome = describe(result);
        counts[outcome] += 1;
        surprises.push(...model.compare(entry, outcome, entries));
        if (result.status === "fulfilled") surprises.push(...model.learn(entry, result.value));
      }
    }

    expect(surprises).toEqual([]);
    // Every kind of result has to appear, or the operations would prove little.
    expect(counts.accepted + counts.replayed + counts.insufficient + counts.conflict).toBe(
      OPERATIONS,
    );
    expect(Math.min(...Object.values(counts))).toBeGreaterThan(OPERATIONS / 100);
    const breaches = await findBreaches(platform.database, players, { sessions: "stand-ins" });
    expect(breaches).toEqual([]);
    const found = await Promise.all(players.map((player) => platform.balances(player)));
    expect(found).toEqual(players.map((player) => model.balances.get(player)));
  },
);

function describe(result: PromiseSettledResult<Posted>): Outcome {
  if (result.status === "fulfilled") return result.value.replayed ? "replayed" : "accepted";
  const { code } = Object(result.reason);
  if (code === "insufficient_balance") return "insufficient";
  if (code === "idempotency_conflict") return "conflict";
  throw result.reason;
}

function isRelated(one: LedgerEntry, other: LedgerEntry): boolean {
  return listOwners(one).some((owner) => listOwners(other).includes(owner));
}

/** What two operations can compete for: the key, the wallet and the escrow. */
function listOwners({ key, postings }: LedgerEntry): string[] {
  return [
    key,
    ...postings.flatMap((posting) => {
      if (posting.side === "player") return [posting.accountId];
      return posting.side === "escrow" ? [posting.tournamentId] : [];
    }),
  ];
}

interface Economy {
  readonly players: readonly string[];
  readonly tournaments: readonly string[];
  /** Every operation so far. */
  readonly asked: readonly LedgerEntry[];
}

/** Turns generated numbers into an operation, or into one that uses an earlier key again. */
function plan(
  { players, tournaments, asked }: Economy,
  { action, amount, key, ...places }: Operation,
): LedgerEntry {
  const player = players[places.player] ?? "";
  const tournament = tournaments[places.tournament] ?? "";
  const entry = {
    stake: () => describeStake(player, amount),
    payout: () => describePayout(player, amount),
    stitches: () => describeStitches(player, amount),
    exchange: () => describeExchange(player, { stitches: amount, beads: 1 + (amount >> 3) }),
    entry: () => describeEntry(player, tournament, amount),
    prize: () => describePrize(player, tournament, amount, asked.length),
  }[action]();
  const earlier = asked[key.place % Math.max(asked.length, 1)];
  if (key.use === "new" || earlier === undefined) return entry;
  return key.use === "again" ? earlier : { ...entry, key: earlier.key };
}

type Outcome = "accepted" | "replayed" | "insufficient" | "conflict";

/** What every player has, and what every key was used for. */
function createModel(players: readonly string[]) {
  const balances = new Map(players.map((player) => [player, { beads: 1000, stitches: 0 }]));
  const recorded = new Map<string, { entry: LedgerEntry; transactionId: string }>();

  /** What has to come out of an operation that competes with no other one. */
  function predict(entry: LedgerEntry): Outcome {
    const earlier = recorded.get(entry.key);
    if (earlier !== undefined) {
      return JSON.stringify(earlier.entry) === JSON.stringify(entry) ? "replayed" : "conflict";
    }
    const isCovered = entry.postings.every((posting) => {
      if (posting.side === "player") {
        return (balances.get(posting.accountId)?.[posting.currency] ?? 0) + posting.amount >= 0;
      }
      return posting.side !== "escrow" || readEscrow(posting.tournamentId) + posting.amount >= 0;
    });
    return isCovered ? "accepted" : "insufficient";
  }

  function readEscrow(tournament: string): number {
    return [...recorded.values()]
      .flatMap(({ entry }) => entry.postings)
      .filter((each) => each.side === "escrow" && each.tournamentId === tournament)
      .reduce((sum, { amount }) => sum + amount, 0);
  }

  /** Whoever shares a player, a tournament or a key with another operation of the group has no result that is known before. */
  function compare(entry: LedgerEntry, outcome: Outcome, group: readonly LedgerEntry[]): string[] {
    const isAlone = group.every((each) => each === entry || !isRelated(each, entry));
    if (!isAlone || outcome === predict(entry)) return [];
    return [`${entry.key} was ${outcome}, and not ${predict(entry)}`];
  }

  /** Follows an accepted operation, and complains if its key has another transaction already. */
  function learn(entry: LedgerEntry, { transactionId }: Posted): string[] {
    const earlier = recorded.get(entry.key);
    if (earlier !== undefined) {
      return transactionId === earlier.transactionId ? [] : [`${entry.key} has a second one`];
    }
    // The one that recorded it can be a later operation of the same group.
    recorded.set(entry.key, { entry, transactionId });
    for (const posting of entry.postings) {
      if (posting.side !== "player") continue;
      const balance = balances.get(posting.accountId);
      if (balance !== undefined) balance[posting.currency] += posting.amount;
    }
    return [];
  }

  return { balances, compare, learn };
}
