import { randomUUID } from "node:crypto";

import { createWallet } from "@knit-arcade/api/wallet";
import { MIGRATIONS, migrateToLatest } from "@knit-arcade/database";
import { createClock } from "@knit-arcade/properties";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createEmail,
  PASSWORD,
  registerPlayer,
  startIdentity,
  startStores,
} from "../identity/start-identity.ts";
import { startWallet, type TestWallet } from "./fixture.ts";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

// [test:wallet/fr-008#1]
describe("A new account has 1000 beads and 0 stitches, and a failed registration leaves nothing", () => {
  it("together with one transaction that says why", async () => {
    await using stores = await startStores();
    const clock = createClock(new Date("2027-01-04T18:00:00.000Z"));
    const { walletParticipant, balances } = createWallet({ clock, names: {} });
    let isBroken = false;
    const lastParticipant = {
      name: "last",
      accountCreated: () =>
        isBroken ? Promise.reject(new Error("The profile fails")) : Promise.resolve(),
      closeAccount: () => Promise.resolve(),
    };
    await using identity = await startIdentity({
      stores,
      participants: [walletParticipant, lastParticipant],
    });
    const { email } = await registerPlayer(identity);
    const { id } = await identity.database
      .selectFrom("platform.account")
      .select("id")
      .where("email_key", "=", email)
      .executeTakeFirstOrThrow();
    const read = () => identity.database.transaction().execute((tx) => balances(tx, id));
    expect(await read()).toEqual({ beads: 1000, stitches: 0 });

    isBroken = true;
    const failed = await identity.send("POST", "/v1/auth/register", {
      key: randomUUID(),
      body: { email: createEmail(), password: PASSWORD },
    });
    expect(failed.status).toBe(500);
    const { rows } = await sql`
      select account.id, recorded.kind, recorded.key, wallet.beads
      from platform.account as account
      full join platform.wallet as wallet on wallet.account_id = account.id
      full join platform.ledger_transaction as recorded on recorded.account_id = account.id
    `.execute(identity.database);
    expect(rows).toEqual([
      { id, kind: "starting_grant", key: `account:${id}:starting-grant`, beads: "1000" },
    ]);
  });

  it("also if the account is older than the wallet", async () => {
    const accounts = [randomUUID(), randomUUID()];
    await sql`create database older`.execute(platform.database);
    const url = new URL(platform.url);
    url.pathname = "/older";
    const database = platform.connect(url.href);
    const before = Object.entries(MIGRATIONS).filter(([name]) => name < "0006-create-ledger");
    await migrateToLatest(database, Object.fromEntries(before));
    await sql`
        insert into platform.account (
          id, email, email_key, nickname, nickname_key, password_hash, registered_at
        )
        select id, id, id, left(id::text, 24), left(id::text, 24), 'none', now()
        from unnest(${accounts}::uuid[]) as id`.execute(database);
    await migrateToLatest(database);
    const { rows } = await sql`
      select account_id, beads, balance_after, sequence, last_sequence
      from platform.wallet
      join platform.ledger_transaction using (account_id)
      join platform.ledger_posting using (account_id)
      order by account_id`.execute(database);
    expect(rows).toEqual(
      accounts.toSorted().map((id) => ({
        account_id: id,
        beads: "1000",
        balance_after: "1000",
        sequence: "1",
        last_sequence: "1",
      })),
    );
  });
});

const confirm = (accountId: string) =>
  platform.run((tx) => platform.wallet.grantEmailBonus(tx, accountId));

// [test:wallet/fr-009#1]
it("gives 500 beads for the first confirmed address, and nothing for another one later", async () => {
  const player = await platform.createPlayer();
  expect(await confirm(player)).toEqual({ granted: true });
  expect(await platform.balances(player)).toEqual({ beads: 1500, stitches: 0 });
  platform.clock.moveBy(30 * 24 * 60 * 60 * 1000);
  expect(await confirm(player)).toEqual({ granted: false });
  expect(await platform.readLedger(player)).toEqual([
    expect.objectContaining({ kind: "starting_grant", amount: 1000, balance: 1000 }),
    expect.objectContaining({ kind: "email_bonus", amount: 500, balance: 1500 }),
  ]);
});

// [test:wallet/fr-009-concurrent#1]
it("gives one bonus if the address is confirmed twice at the same time", async () => {
  const player = await platform.createPlayer();
  const release = await platform.holdWallet(player);
  const confirmations = [confirm(player), confirm(player)];
  await platform.untilWaiting(2);
  await release();
  const results = await Promise.all(confirmations);
  expect(results.filter(({ granted }) => granted)).toHaveLength(1);
  expect(await platform.balances(player)).toMatchObject({ beads: 1500 });
  expect(await platform.readLedger(player)).toHaveLength(2);
});
