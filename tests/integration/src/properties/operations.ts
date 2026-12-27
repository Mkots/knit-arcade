import { randomUUID } from "node:crypto";

import type { LedgerEntry } from "@knit-arcade/api/wallet";
import { array, boolean, constant, constantFrom, integer, nat, oneof, record } from "fast-check";

import {
  describeExchange,
  describePayout,
  describeStake,
  describeStitches,
  type TestWallet,
} from "../wallet/fixture.ts";

const HOUR_MS = 60 * 60 * 1000;

export const PLAYERS = 2;

const player = nat(PLAYERS - 1);
const amount = integer({ min: 1, max: 1200 });

/**
 * One operation of a player, of an administrator or of time. Each owner adds its own ones here: until paid sessions (007) and rewards (014)
 * exist, the wallet gets the transactions that they will post. The shop and the exchange have sequences of their own in
 * `shop-properties.test.ts` and `exchange-properties.test.ts`.
 */
const operation = oneof(
  record({
    name: constant("transaction"),
    kind: constantFrom("stake", "payout", "stitches", "exchange"),
    player,
    amount,
  }),
  record({ name: constantFrom("refill", "email bonus", "close account"), player }),
  record({ name: constant("adjustment"), player, amount, isRemoval: boolean() }),
  record({ name: constant("repeat the last one"), player }),
  record({ name: constant("wait"), hours: integer({ min: 1, max: 30 }) }),
);

export const operations = array(operation, { maxLength: 50, size: "max" });

/** What other modules will post. */
const TRANSACTIONS = {
  stake: describeStake,
  payout: describePayout,
  stitches: describeStitches,
  exchange: (accountId: string, beads: number) =>
    describeExchange(accountId, { stitches: beads * 10, beads }),
};

type Operation = Parameters<Parameters<typeof operation.map>[0]>[0];

/** What a test expects of a player. */
export interface Expected {
  readonly id: string;
  beads: number;
  stitches: number;
  isClosed: boolean;
  hasBonus: boolean;
  /** The last transaction of another module, and whether the ledger accepted it. */
  last?: { readonly entry: LedgerEntry; isRecorded: boolean };
  /** The day of the last refill. */
  refilledOn?: string;
}

interface Economy {
  readonly platform: TestWallet;
  readonly players: readonly Expected[];
  /** How the platform posts. The test of a defect passes a broken one. */
  readonly post: (entry: LedgerEntry) => Promise<unknown>;
}

/** Carries out one operation, and follows in the expected state what has to come out of it by the rules. */
export async function carryOut(economy: Economy, each: Operation): Promise<void> {
  const { platform, players } = economy;
  if (each.name === "wait") {
    platform.clock.moveBy(each.hours * HOUR_MS);
    return undefined;
  }
  const expected = players[each.player];
  if (expected === undefined) throw new Error("There is no such player");
  switch (each.name) {
    case "refill":
      return refill(platform, expected);
    case "email bonus":
      return grantBonus(platform, expected);
    case "adjustment":
      return adjust(platform, expected, each.isRemoval ? -each.amount : each.amount);
    case "close account":
      return closeAccount(platform, expected);
    case "repeat the last one":
      return expected.last && tryToPost(economy, expected, expected.last.entry);
    case "transaction":
      return tryToPost(economy, expected, TRANSACTIONS[each.kind](expected.id, each.amount));
  }
}

async function tryToPost({ post }: Economy, expected: Expected, entry: LedgerEntry): Promise<void> {
  if (expected.last?.entry.key !== entry.key) expected.last = { entry, isRecorded: false };
  const { last } = expected;
  const changes = readChanges(entry);
  const balances = {
    beads: expected.beads + changes.beads,
    stitches: expected.stitches + changes.stitches,
  };
  let refusal: string | undefined;
  if (!last.isRecorded) {
    if (expected.isClosed) refusal = "wallet_closed";
    else if (Math.min(balances.beads, balances.stitches) < 0) refusal = "insufficient_balance";
    else {
      Object.assign(expected, balances);
      last.isRecorded = true;
    }
  }
  expectCode(await readCode(post(entry)), refusal);
}

async function refill(platform: TestWallet, expected: Expected): Promise<void> {
  const day = platform.clock().toISOString().slice(0, 10);
  const { status } = await platform.request("POST", "/v1/wallet/refill", {
    player: expected.id,
    key: randomUUID(),
  });
  const isPossible = !expected.isClosed && expected.beads < 10 && expected.refilledOn !== day;
  if ((status === 200) !== isPossible) throw new Error(`The refill answered ${status}`);
  if (isPossible) Object.assign(expected, { beads: 100, refilledOn: day });
}

async function grantBonus(platform: TestWallet, expected: Expected): Promise<void> {
  const code = await readCode(
    platform.run((tx) => platform.wallet.grantEmailBonus(tx, expected.id)),
  );
  const isRefused = expected.isClosed && !expected.hasBonus;
  expectCode(code, isRefused ? "wallet_closed" : undefined);
  if (isRefused || expected.hasBonus) return;
  expected.beads += 500;
  expected.hasBonus = true;
}

async function adjust(platform: TestWallet, expected: Expected, change: number): Promise<void> {
  const { status } = await platform.run((tx) =>
    platform.wallet.adjustBalance(tx, {
      accountId: expected.id,
      currency: "beads",
      amount: change,
      reason: "Generated by a test",
      key: `admin:${randomUUID()}`,
      actor: { administratorId: expected.id },
    }),
  );
  const isPossible = !expected.isClosed && expected.beads + change >= 0;
  if ((status === "done") !== isPossible) throw new Error(`The adjustment was ${status}`);
  if (isPossible) expected.beads += change;
}

async function closeAccount(platform: TestWallet, expected: Expected): Promise<void> {
  await platform.run(async (tx) => {
    await platform.wallet.walletParticipant.closeAccount(tx, expected.id);
    // What the module of accounts does with its own row.
    await tx
      .updateTable("platform.account")
      .set({
        closed_at: platform.clock(),
        email: null,
        email_key: null,
        nickname: null,
        nickname_key: null,
        password_hash: null,
        registered_at: null,
      })
      .where("id", "=", expected.id)
      .where("closed_at", "is", null)
      .execute();
  });
  Object.assign(expected, { beads: 0, stitches: 0, isClosed: true });
}

function readChanges({ postings }: LedgerEntry): Record<"beads" | "stitches", number> {
  const changes = { beads: 0, stitches: 0 };
  for (const { side, currency, amount: change } of postings) {
    if (side === "player") changes[currency] += change;
  }
  return changes;
}

async function readCode(result: Promise<unknown>): Promise<string | undefined> {
  try {
    await result;
    return undefined;
  } catch (error) {
    const { code } = Object(error);
    if (typeof code !== "string") throw error;
    return code;
  }
}

function expectCode(code: string | undefined, expected: string | undefined): void {
  if (code === expected) return;
  throw new Error(`The result was ${code ?? "accepted"} instead of ${expected ?? "accepted"}`);
}
