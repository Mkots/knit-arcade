import { createWallet } from "@knit-arcade/api/wallet";
import { walletHistorySchema } from "@knit-arcade/contracts";
import { createClock } from "@knit-arcade/properties";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  findAccountId,
  PASSWORD,
  registerPlayer,
  startIdentity,
  startStores,
} from "../identity/start-identity.ts";
import {
  describeExchange,
  describePayout,
  describeStake,
  describeStitches,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

const REASON = "Lost beads after a call with Purl Woolly";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet({
    names: {
      game: (_, ids) => Promise.resolve(new Map(ids.map((id) => [id, { en: "Meteor Rush" }]))),
    },
  });
});
afterAll(() => platform[Symbol.asyncDispose]());

const close = (accountId: string) =>
  platform.run((tx) => platform.wallet.walletParticipant.closeAccount(tx, accountId));

async function readReasons(accountId: string): Promise<unknown[]> {
  const { rows } = await sql`
    select reason, administrator_id is not null as "hasAdministrator"
    from platform.wallet_correction
    join platform.ledger_transaction on id = transaction_id
    where account_id = ${accountId}`.execute(platform.database);
  return rows;
}

async function correct(accountId: string): Promise<void> {
  await platform.run((tx) =>
    platform.wallet.adjustBalance(tx, {
      accountId,
      currency: "beads",
      amount: -300,
      reason: REASON,
      key: `admin:${accountId}`,
      actor: { administratorId: accountId },
    }),
  );
}

// [test:wallet/fr-017#1]
describe("A deleted account", () => {
  it("has two balances of 0, one closing transaction and no reasons", async () => {
    const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
    await platform.post(describeStitches(player, 300));
    await correct(player);
    await correct(other);
    const before = await platform.readLedger(player);
    await close(player);
    expect(await platform.balances(player)).toEqual({ beads: 0, stitches: 0 });
    const key = `account:${player}:closure`;
    expect(await platform.readLedger(player)).toEqual([
      ...before,
      { kind: "account_closure", key, amount: -700, balance: 0 },
      { kind: "account_closure", key, amount: -300, balance: 0 },
    ]);
    expect(await readReasons(player)).toEqual([{ reason: null, hasAdministrator: true }]);
    expect(await readReasons(other)).toEqual([{ reason: REASON, hasAdministrator: true }]);
  });

  it("has no closing transaction if it had nothing", async () => {
    const player = await platform.createPlayerWith(0);
    const before = await platform.readLedger(player);
    await close(player);
    expect(await platform.readLedger(player)).toEqual(before);
    // It is closed all the same.
    await expect(platform.post(describePayout(player, 1))).rejects.toMatchObject({
      code: "wallet_closed",
    });
  });

  it("loses its value together with the deletion that its player asked for, or not at all", async () => {
    await using stores = await startStores();
    const wallet = createWallet({
      clock: createClock(new Date("2027-01-04T18:00:00.000Z")),
      names: {},
    });
    let isBroken = true;
    await using identity = await startIdentity({
      stores,
      grantEmailBonus: wallet.grantEmailBonus,
      participants: [
        wallet.walletParticipant,
        {
          name: "last",
          closeAccount: () =>
            isBroken ? Promise.reject(new Error("The profile fails")) : Promise.resolve(),
        },
      ],
    });
    const { email, token } = await registerPlayer(identity);
    const accountId = await findAccountId(identity.database, email);
    const remove = () =>
      identity.send("POST", "/v1/account/delete", { token, body: { currentPassword: PASSWORD } });
    const read = () =>
      identity.database.transaction().execute((tx) => wallet.balances(tx, accountId));

    const { body } = await identity.send("POST", "/v1/account/export", { token });
    expect(body).toMatchObject({
      modules: { wallet: { beads: 1000, stitches: 0, transactions: [{ kind: "starting_grant" }] } },
    });
    expect((await remove()).status).toBe(500);
    expect(await read()).toEqual({ beads: 1000, stitches: 0 });
    isBroken = false;
    expect((await remove()).status).toBe(204);
    expect(await read()).toEqual({ beads: 0, stitches: 0 });
  });
});

// [test:wallet/fr-017-closed#1]
it("refuses a payout for a deleted account, and still knows what happened before", async () => {
  const player = await platform.createPlayer();
  const stake = describeStake(player, 50);
  const first = await platform.post(stake);
  await close(player);
  const before = await platform.readLedger(player);
  await expect(platform.post(describePayout(player, 90))).rejects.toMatchObject({
    code: "wallet_closed",
  });
  expect(await platform.post(stake)).toEqual({ ...first, replayed: true });
  expect(await platform.readLedger(player)).toEqual(before);
  // The database refuses value for a closed wallet as well.
  await expect(
    sql`update platform.wallet set beads = 90 where account_id = ${player}`.execute(
      platform.database,
    ),
  ).rejects.toThrow("wallet_closed_empty");
});

// [test:wallet/fr-019#1]
it("exports both balances and all transactions with what the player sees in the history", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  await platform.post(describeStitches(other, 77));
  await platform.post(describeStitches(player, 500));
  await platform.post(describeExchange(player, { stitches: 100, beads: 10 }));
  await correct(player);
  for (let amount = 1; amount <= 41; amount += 1) {
    await platform.post(describePayout(player, amount));
  }
  const exported: unknown = await platform.run((tx) =>
    Promise.resolve(platform.wallet.walletParticipant.exportAccount?.(tx, player)),
  );

  const seen = [];
  for (let cursor: string | null = ""; cursor !== null;) {
    const query = cursor === "" ? "" : `?cursor=${cursor}`;
    const { body } = await platform.request("GET", `/v1/wallet/transactions${query}`, { player });
    const page = walletHistorySchema.parse(body);
    seen.push(...page.items);
    cursor = page.nextCursor;
  }
  expect(seen).toHaveLength(45);
  expect(exported).toEqual({ beads: 1571, stitches: 400, transactions: seen });
  expect(seen[0]?.subject).toEqual({ type: "game", id: "meteor-rush", name: "Meteor Rush" });
  expect(JSON.stringify(exported)).not.toContain(REASON);
});
