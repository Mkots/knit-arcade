import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { createWallet, type LedgerEntry } from "@knit-arcade/api/wallet";
import { createDatabase, type Transaction } from "@knit-arcade/database";

import { DATABASE_FILE } from "./addresses.ts";

type Wallet = ReturnType<typeof createWallet>;

/** Changes the wallet of a player through the module of the wallet, as games and administrators do. */
export async function changeWallet(
  email: string,
  change: (wallet: Wallet, tx: Transaction, accountId: string) => Promise<unknown>,
): Promise<void> {
  const url = await readFile(DATABASE_FILE, "utf8");
  await using database = createDatabase({ url, onError: () => {} });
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
export function describeSession(accountId: string, stake: number): LedgerEntry {
  const id = randomUUID();
  return {
    key: `session:${id}`,
    kind: stake > 0 ? "session_stake" : "session_payout",
    reference: { type: "game_session", id, gameId: "meteor-rush" },
    postings: [
      { side: "player", accountId, currency: "beads", amount: -stake },
      { side: "games", currency: "beads", amount: stake },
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
  await using database = createDatabase({
    url: await readFile(DATABASE_FILE, "utf8"),
    onError: () => {},
  });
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
