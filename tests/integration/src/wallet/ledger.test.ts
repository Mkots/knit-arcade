import { randomUUID, randomUUIDv7 } from "node:crypto";

import { type LedgerEntry } from "@knit-arcade/api/wallet";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  describeEntry,
  describeExchange,
  describePayout,
  describePrize,
  describeStake,
  describeStitches,
  startWallet,
  type TestWallet,
} from "./fixture.ts";

let platform: TestWallet;
beforeAll(async () => {
  platform = await startWallet();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Everything that the ledger has, to see that a refusal changed nothing. */
async function countRows(): Promise<unknown> {
  const { rows } = await sql`
    select (select count(*) from platform.ledger_transaction) as transactions,
      (select count(*) from platform.ledger_posting) as postings,
      (select sum(beads) from platform.wallet) as beads,
      (select sum(stitches) from platform.wallet) as stitches,
      (select sum(beads) from platform.ledger_escrow) as escrows`.execute(platform.database);
  return rows[0];
}

/** Tries something that has to be refused, and looks whether it left anything. */
async function attempt(work: () => Promise<unknown>) {
  const before = await countRows();
  const refusal = await work().then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(await countRows()).toEqual(before);
  return refusal;
}

/** Writes rows past the module, as a mistake in the code or an operator could. */
async function insertPastModule(
  accountId: string,
  postings: readonly (readonly [side: string, currency: string, amount: number])[],
  count = postings.length,
): Promise<string> {
  const id = randomUUIDv7();
  await platform.run(async (tx) => {
    await sql`
      insert into platform.ledger_transaction values (
        ${id}, ${`past:${id}`}, 'admin_adjustment', ${accountId}, 900000 + ${postings.length},
        'command', ${id}, null, ${count}, now()
      )`.execute(tx);
    for (const [index, [side, currency, amount]] of postings.entries()) {
      await insertPosting(tx, { id, accountId, position: index + 1, side, currency, amount });
    }
  });
  return id;
}

interface RawPosting {
  readonly id: string;
  readonly accountId: string;
  readonly position: number;
  readonly side: string;
  readonly currency: string;
  readonly amount: number;
}

async function insertPosting(
  tx: Parameters<Parameters<TestWallet["run"]>[0]>[0],
  { id, accountId, position, side, currency, amount }: RawPosting,
): Promise<void> {
  const isPlayer = side === "player";
  await sql`
    insert into platform.ledger_posting values (
      ${id}, ${position}, ${side}, ${isPlayer ? accountId : null}, null, ${currency}, ${amount},
      ${isPlayer ? 1 : null}
    )`.execute(tx);
}

// [test:wallet/fr-001#1]
describe("A wallet has one balance of beads and one of stitches", () => {
  it("changes each of them on its own, in whole numbers", async () => {
    const player = await platform.createPlayer();
    expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 0 });
    const posted = await platform.post(describeStitches(player, 320));
    expect(posted).toEqual({
      transactionId: expect.any(String),
      replayed: false,
      balancesAfter: { stitches: 320 },
    });
    expect(await platform.balances(player)).toEqual({ beads: 1000, stitches: 320 });
    const exchanged = await platform.post(describeExchange(player, { stitches: 300, beads: 30 }));
    expect(exchanged.balancesAfter).toEqual({ beads: 1030, stitches: 20 });
    expect(await platform.balances(player)).toEqual({ beads: 1030, stitches: 20 });
  });

  it("exists once for each account", async () => {
    const player = await platform.createPlayer();
    const add = (id: string) =>
      sql`insert into platform.wallet values (${id}, 0, 0)`.execute(platform.database);
    await expect(add(player)).rejects.toThrow("wallet_pkey");
    await expect(add(randomUUIDv7())).rejects.toThrow("foreign key");
  });

  it("holds the largest whole number that every part of the platform knows", async () => {
    const player = await platform.createPlayer();
    const most = Number.MAX_SAFE_INTEGER - 1000;
    await platform.post(describePayout(player, most));
    expect(await platform.balances(player)).toMatchObject({ beads: Number.MAX_SAFE_INTEGER });
    expect(await attempt(() => platform.post(describePayout(player, 1)))).toMatchObject({
      code: "invalid_transaction",
    });
  });
});

// [test:wallet/fr-002#1]
describe("Changing or removing a recorded transaction is refused", () => {
  it.each([
    "update platform.ledger_posting set amount = amount + 1",
    "update platform.ledger_transaction set kind = 'exchange'",
    "delete from platform.ledger_posting",
    "delete from platform.ledger_transaction",
    "truncate platform.ledger_posting",
    "truncate platform.ledger_transaction cascade",
    "truncate platform.wallet cascade",
  ])("to the owner of the tables as well: %s", async (statement) => {
    const player = await platform.createPlayer();
    expect(await attempt(() => sql.raw(statement).execute(platform.database))).toMatchObject({
      message: expect.stringContaining("The ledger refuses"),
    });
    expect(await platform.readLedger(player)).toHaveLength(1);
  });

  it("also if a balanced pair of movements is added later", async () => {
    const player = await platform.createPlayer();
    const { transactionId: id } = await platform.post(describeStake(player, 20));
    const common = { id, accountId: player, currency: "stitches" };
    expect(
      await attempt(() =>
        platform.run(async (tx) => {
          await insertPosting(tx, { ...common, position: 3, side: "issuance", amount: -5 });
          await insertPosting(tx, { ...common, position: 4, side: "player", amount: 5 });
        }),
      ),
    ).toMatchObject({ message: expect.stringContaining("do not belong to it") });
  });

  it("to the role of the platform by its rights already", async () => {
    // The roles of production, as infrastructure/stacks/data.yaml creates them.
    const { rows } = await sql<{ rights: string }>`
      select string_agg(privilege_type, ' ' order by privilege_type) as rights
      from information_schema.role_table_grants
      where grantee = 'knit_api' and table_name in ('ledger_transaction', 'ledger_posting')
      group by table_name`.execute(await createProduction());
    expect(rows).toEqual([{ rights: "INSERT SELECT" }, { rights: "INSERT SELECT" }]);
  });
});

/** The same schema in a second database, whose migrations find the role of the API with its default rights. */
async function createProduction() {
  await sql`create role knit_api`.execute(platform.database);
  await sql`create database production`.execute(platform.database);
  const url = new URL(platform.url);
  url.pathname = "/production";
  const production = platform.connect(url.href);
  await sql`
    alter default privileges grant select, insert, update, delete on tables to knit_api
  `.execute(production);
  await platform.migrate(url.href);
  return production;
}

// [test:wallet/fr-003#1]
describe("A transaction whose amounts do not add up to 0 is refused", () => {
  it("by the module", async () => {
    const player = await platform.createPlayer();
    const entry: LedgerEntry = {
      ...describeStake(player, 20),
      postings: [
        { side: "player", accountId: player, currency: "beads", amount: -20 },
        { side: "games", currency: "beads", amount: 19 },
      ],
    };
    expect(await attempt(() => platform.post(entry))).toMatchObject({
      code: "invalid_transaction",
    });
  });

  it.each([
    [
      "different amounts",
      [
        ["player", "beads", -20],
        ["sink", "beads", 19],
      ],
      "add up to 0",
    ],
    [
      "two currencies",
      [
        ["player", "beads", -20],
        ["sink", "stitches", 20],
      ],
      "add up to 0",
    ],
    ["one side", [["player", "beads", -20]], "violates check constraint"],
    [
      "no player",
      [
        ["issuance", "beads", -20],
        ["sink", "beads", 20],
      ],
      "do not belong to it",
    ],
  ] as const)("by the database at the commit: %s", async (_, postings, message) => {
    const player = await platform.createPlayer();
    expect(await attempt(() => insertPastModule(player, postings))).toMatchObject({
      message: expect.stringContaining(message),
    });
  });

  it("by the database if a movement is missing", async () => {
    const player = await platform.createPlayer();
    expect(await attempt(() => insertPastModule(player, [], 2))).toMatchObject({
      message: expect.stringContaining("do not belong to it"),
    });
    // The same way past the module works for a transaction that is right.
    await expect(
      insertPastModule(player, [
        ["player", "beads", -20],
        ["sink", "beads", 20],
      ]),
    ).resolves.toBeDefined();
  });
});

// [test:wallet/fr-003-zero#1]
it("records nothing for an operation that is worth 0 beads", async () => {
  const player = await platform.createPlayer();
  expect(await attempt(() => platform.post(describePayout(player, 0)))).toMatchObject({
    code: "invalid_transaction",
  });
  expect(
    await attempt(() =>
      insertPastModule(player, [
        ["player", "beads", 0],
        ["issuance", "beads", 0],
      ]),
    ),
  ).toMatchObject({ message: expect.stringContaining("amount_check") });
});

// [test:wallet/fr-004#1]
describe("A debit of exactly the balance leaves 0", () => {
  it("and one bead more is refused as a whole", async () => {
    const player = await platform.createPlayer();
    expect(await attempt(() => platform.post(describeStake(player, 1001)))).toMatchObject({
      code: "insufficient_balance",
      status: 409,
    });
    const { balancesAfter } = await platform.post(describeStake(player, 1000));
    expect(balancesAfter).toEqual({ beads: 0 });
    expect(await platform.balances(player)).toEqual({ beads: 0, stitches: 0 });
    expect(await attempt(() => platform.post(describeStake(player, 1)))).toMatchObject({
      code: "insufficient_balance",
    });
  });

  it("and an exchange without the stitches gives no beads", async () => {
    const player = await platform.createPlayer();
    await platform.post(describeStitches(player, 99));
    expect(
      await attempt(() => platform.post(describeExchange(player, { stitches: 100, beads: 10 }))),
    ).toMatchObject({ code: "insufficient_balance" });
  });

  it("and the database refuses less than 0 whatever the code does", async () => {
    const player = await platform.createPlayer();
    for (const column of ["beads", "stitches"]) {
      expect(
        await attempt(() =>
          sql`update platform.wallet set ${sql.ref(column)} = -1 where account_id = ${player}`.execute(
            platform.database,
          ),
        ),
      ).toMatchObject({ message: expect.stringContaining(`wallet_${column}_check`) });
    }
  });
});

// [test:wallet/fr-004-escrow#1]
it("refuses to pay 101 beads from an escrow with 100, and pays 100", async () => {
  const [loser, winner] = [await platform.createPlayer(), await platform.createPlayer()];
  const tournament = randomUUIDv7();
  expect(await attempt(() => platform.post(describePrize(winner, tournament, 1)))).toMatchObject({
    name: "LedgerDefect",
    code: "insufficient_balance",
  });
  await platform.post(describeEntry(loser, tournament, 60));
  await platform.post(describeEntry(winner, tournament, 40));
  expect(await attempt(() => platform.post(describePrize(winner, tournament, 101)))).toMatchObject({
    name: "LedgerDefect",
    code: "insufficient_balance",
  });
  await platform.post(describePrize(winner, tournament, 90));
  await platform.post({
    key: `tournament:${tournament}:refund:forfeit`,
    kind: "escrow_forfeit",
    reference: { type: "tournament", id: tournament },
    postings: [
      { side: "escrow", tournamentId: tournament, currency: "beads", amount: -10 },
      { side: "sink", currency: "beads", amount: 10 },
    ],
  });
  expect(await platform.balances(winner)).toMatchObject({ beads: 1050 });
  const { rows } = await sql`
    select beads from platform.ledger_escrow where tournament_id = ${tournament}`.execute(
    platform.database,
  );
  expect(rows).toEqual([{ beads: "0" }]);
  await expect(
    sql`update platform.ledger_escrow set beads = -1`.execute(platform.database),
  ).rejects.toThrow("ledger_escrow_beads_check");
});

// [test:wallet/fr-006#1]
it("undoes the transaction and the balance if the operation of the caller fails", async () => {
  const player = await platform.createPlayer();
  const entry = describeStake(player, 50);
  const failure = new Error("The game has no place left");
  expect(
    await attempt(() =>
      platform.run(async (tx) => {
        const { balancesAfter } = await platform.wallet.post(tx, entry);
        expect(balancesAfter).toEqual({ beads: 950 });
        expect(await platform.wallet.balances(tx, player)).toMatchObject({ beads: 950 });
        throw failure;
      }),
    ),
  ).toMatchObject(failure);
  // The key is free again, because nothing was recorded.
  expect(await platform.post(entry)).toMatchObject({ replayed: false });
});

// [test:wallet/fr-007#1]
describe("A repeated key returns the first result", () => {
  it("however much later, and in whatever order the sides are", async () => {
    const player = await platform.createPlayer();
    const entry = describeStake(player, 50);
    const first = await platform.post(entry);
    await platform.post(describePayout(player, 200));
    platform.clock.moveBy(400 * 24 * 60 * 60 * 1000);
    const before = await countRows();
    const again = { ...entry, postings: entry.postings.toReversed() };
    expect(await platform.post(again)).toEqual({ ...first, replayed: true });
    expect(first.balancesAfter).toEqual({ beads: 950 });
    expect(await countRows()).toEqual(before);
  });

  it("for both currencies, and without a player", async () => {
    const player = await platform.createPlayer();
    await platform.post(describeStitches(player, 100));
    const exchange = describeExchange(player, { stitches: 100, beads: 10 });
    const first = await platform.post(exchange);
    expect(await platform.post(exchange)).toEqual({ ...first, replayed: true });

    const tournament = randomUUIDv7();
    await platform.post(describeEntry(player, tournament, 10));
    const forfeit: LedgerEntry = {
      key: `tournament:${tournament}:refund:1`,
      kind: "escrow_forfeit",
      reference: { type: "tournament", id: tournament },
      postings: [
        { side: "escrow", tournamentId: tournament, currency: "beads", amount: -10 },
        { side: "sink", currency: "beads", amount: 10 },
      ],
    };
    const { transactionId } = await platform.post(forfeit);
    expect(await platform.post(forfeit)).toEqual({
      transactionId,
      replayed: true,
      balancesAfter: {},
    });
  });
});

// [test:wallet/fr-007-conflict#1]
it("refuses a used key with other content, and keeps the first transaction", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  const key = `session:${randomUUID()}:stake`;
  const entry = describeStake(player, 20, key);
  await platform.post(entry);
  const { id } = entry.reference;
  const changed: LedgerEntry[] = [
    { ...describeStake(player, 50, key), reference: entry.reference },
    { ...describeStake(other, 20, key), reference: entry.reference },
    { ...entry, kind: "session_continue" },
    { ...entry, reference: { type: "game_session", id: randomUUID(), gameId: "meteor-rush" } },
    { ...entry, reference: { type: "game_session", id, gameId: "memory-grid" } },
    { ...entry, reference: { type: "grant", id } },
  ];
  for (const each of changed) {
    expect(await attempt(() => platform.post(each))).toMatchObject({
      code: "idempotency_conflict",
      status: 409,
    });
  }
  expect(await platform.readLedger(player)).toMatchObject([{}, { key, amount: -20, balance: 980 }]);
});

describe("The entrance for other modules", () => {
  it.each(["starting_grant", "email_bonus", "daily_refill"])("does not post %s", async (kind) => {
    const player = await platform.createPlayer();
    const entry = {
      key: randomUUID(),
      kind,
      reference: { type: "day", id: "2027-01-04" },
      postings: [
        { side: "issuance", currency: "beads", amount: -5 },
        { side: "player", accountId: player, currency: "beads", amount: 5 },
      ],
    };
    // Code that does not respect the types.
    const post: Function = platform.wallet.post;
    expect(await attempt(() => platform.run(async (tx) => post(tx, entry)))).toMatchObject({
      code: "invalid_transaction",
    });
  });

  it.each([
    ["an empty key", { key: "" }],
    ["a long key", { key: "x".repeat(201) }],
    ["an empty reference", { reference: { type: "grant", id: "" } as const }],
  ])("refuses %s", async (_, change) => {
    const player = await platform.createPlayer();
    expect(
      await attempt(() => platform.post({ ...describeStake(player, 5), ...change })),
    ).toMatchObject({
      code: "invalid_transaction",
    });
  });

  it("knows no player without an account", async () => {
    expect(await attempt(() => platform.post(describeStake(randomUUIDv7(), 5)))).toMatchObject({
      code: "invalid_transaction",
    });
  });
});
