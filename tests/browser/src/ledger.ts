import { randomUUID } from "node:crypto";

import { createWallet, type LedgerEntry } from "@knit-arcade/api/wallet";
import type { BoosterKind } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { openDatabase } from "./past-sessions.ts";

const BOOSTER_MS = 24 * 3_600_000;

type Wallet = ReturnType<typeof createWallet>;

/** Changes the wallet of a player through the module of the wallet, as games and administrators do. */
export async function changeWallet(
  email: string,
  change: (wallet: Wallet, tx: Transaction, accountId: string) => Promise<unknown>,
): Promise<void> {
  await using database = await openDatabase();
  const wallet = createWallet({ clock: () => new Date(), names: {} });
  await database.transaction().execute(async (tx) => {
    const { id } = await tx
      .selectFrom("platform.account")
      .select("id")
      .where("email_key", "=", email)
      .executeTakeFirstOrThrow();
    await change(wallet, tx, id);
  });
}

/** A paid session that takes beads from the player, or gives some with a negative stake. */
export function describeSession(
  accountId: string,
  stake: number,
  gameId = "meteor-rush",
): LedgerEntry {
  const id = randomUUID();
  return {
    key: `session:${id}`,
    kind: stake > 0 ? "session_stake" : "session_payout",
    reference: { type: "game_session", id, gameId },
    postings: [
      { side: "player", accountId, currency: "beads", amount: -stake },
      { side: "games", currency: "beads", amount: stake },
    ],
  };
}

/** The entry of 100 beads for a tournament. */
export function describeEntry(accountId: string, tournamentId: string): LedgerEntry {
  return {
    key: `tournament:${tournamentId}:entry:${accountId}`,
    kind: "tournament_entry",
    reference: { type: "tournament", id: tournamentId },
    postings: [
      { side: "player", accountId, currency: "beads", amount: -100 },
      { side: "escrow", tournamentId, currency: "beads", amount: 100 },
    ],
  };
}

export function describeStitches(accountId: string, amount: number): LedgerEntry {
  const id = randomUUID();
  return {
    key: `bundle:${id}`,
    kind: "reward_bundle",
    reference: { type: "grant", id },
    postings: [
      { side: "issuance", currency: "stitches", amount: -amount },
      { side: "player", accountId, currency: "stitches", amount },
    ],
  };
}

/** Leaves a new player with this balance of beads. */
export async function leaveBeads(email: string, beads: number): Promise<void> {
  await changeWallet(email, (wallet, tx, accountId) =>
    wallet.post(tx, describeSession(accountId, 1000 - beads)),
  );
}

/** Leaves the exchange in this state for every player, as the switch of an administrator does. */
export async function switchExchange(state: "open" | "closed"): Promise<void> {
  await using database = await openDatabase();
  const values = {
    open: state === "open",
    changed_at: new Date(),
    administrator_id: randomUUID(),
    reason: "Switched by a test",
  };
  await database
    .insertInto("platform.part_switch")
    .values({ part: "exchange", ...values })
    .onConflict((conflict) => conflict.column("part").doUpdateSet(values))
    .execute();
}

/** Gives a player a booster that still lasts so long by the clock of the platform. */
export async function giveBooster(
  email: string,
  kind: BoosterKind,
  remainingMs: number,
): Promise<void> {
  const end = Date.now() + remainingMs;
  await changeWallet(email, async (_wallet, tx, accountId) => {
    const grantId = randomUUID();
    const startsAt = new Date(end - BOOSTER_MS);
    await tx
      .insertInto("platform.reward_grant")
      .values({
        id: grantId,
        account_id: accountId,
        source: "quest",
        source_key: grantId,
        beads: 0,
        stitches: 0,
        boosters: [kind],
        items: "[]",
        occurred_at: startsAt,
        granted_at: startsAt,
      })
      .execute();
    await tx
      .insertInto("platform.booster")
      .values({
        id: randomUUID(),
        account_id: accountId,
        kind,
        starts_at: startsAt,
        ends_at: new Date(end),
        grant_id: grantId,
      })
      .execute();
  });
}
