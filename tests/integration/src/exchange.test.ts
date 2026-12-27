import { randomUUID } from "node:crypto";

import { KINDS, type PostableKind, type Posting } from "@knit-arcade/api/wallet";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { startExchange, type TestExchange } from "./exchange-support.ts";
import { describeStitches } from "./wallet/fixture.ts";

const NOW = new Date("2027-01-04T18:00:00.000Z");
const TOMORROW = new Date("2027-01-05T18:00:00.000Z");

let platform: TestExchange;
beforeAll(async () => {
  platform = await startExchange();
});
beforeEach(async () => {
  platform.clock.moveTo(NOW);
  await platform.switchTo("open", "exchange");
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Whatever was refused must have left nothing. */
async function expectNothingExchanged(player: string, stitches: number): Promise<void> {
  expect(await platform.balances(player)).toEqual({ beads: 1000, stitches });
  expect(await platform.readExchanges(player)).toEqual([]);
  const kinds = (await platform.readLedger(player)).map(({ kind }) => kind);
  expect(kinds).not.toContain("exchange");
}

// [test:currency-exchange/fr-002#1]
it("refuses every amount that is no positive multiple of 100, and says why", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  for (const amount of [0, -100, 50, 150, 100.5]) {
    const refusal = { code: "invalid_request", details: { reasons: ["step"] } };
    expect(await platform.exchange(player, amount)).toMatchObject({ status: 400, ...refusal });
    expect(await platform.quote(player, amount)).toEqual(refusal);
  }
  await expectNothingExchanged(player, 1000);
});

it("refuses a request without a key or with something else than numbers", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  const key = randomUUID();
  const attempts = [
    { player, body: { stitches: 100, beads: 5 } },
    { player, key: "again", body: { stitches: 100, beads: 5 } },
    { player, key },
    { player, key, body: { stitches: 100 } },
    { player, key, body: { stitches: "100", beads: 5 } },
    { player, key, body: { stitches: 100, beads: 5.5 } },
  ];
  for (const attempt of attempts) {
    expect(await platform.request("POST", "/v1/exchange", attempt)).toMatchObject({
      status: 400,
      body: { error: { code: "invalid_request" } },
    });
  }
  await expectNothingExchanged(player, 1000);
});

// [test:currency-exchange/fr-003#1]
describe("Both balances change together", () => {
  it("in one transaction of the ledger", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const key = randomUUID();
    const { status, isRepetition, exchange } = await platform.exchange(player, 300, { key });
    expect({ status, isRepetition }).toEqual({ status: 200, isRepetition: false });
    expect(exchange).toMatchObject({
      stitches: 300,
      beads: 15,
      balancesAfter: { stitches: 700, beads: 1015 },
    });
    expect(await platform.balances(player)).toEqual({ stitches: 700, beads: 1015 });
    const entry = { kind: "exchange", key: `exchange:${player}:${key}` };
    expect((await platform.readLedger(player)).slice(-2)).toEqual([
      { ...entry, amount: 15, balance: 1015 },
      { ...entry, amount: -300, balance: 700 },
    ]);
    expect(await platform.readExchanges(player)).toEqual([
      { transactionId: exchange?.transactionId, stitches: 300, beads: 15 },
    ]);
  });

  it("or not at all if the stitches do not suffice", async () => {
    const player = await platform.createPlayerWithStitches(250);
    expect(await platform.exchange(player, 300)).toMatchObject({
      status: 409,
      code: "insufficient_balance",
    });
    await expectNothingExchanged(player, 250);
  });

  it("or not at all if the last step fails, and the repetition does it once", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const key = randomUUID();
    await sql`
      create function pg_temp_refuse() returns trigger language plpgsql as
      $$ begin raise exception 'The disk is gone'; end $$`.execute(platform.database);
    await sql`
      create trigger refuse before insert on platform.currency_exchange
      execute function pg_temp_refuse()`.execute(platform.database);
    try {
      expect(await platform.exchange(player, 300, { key })).toMatchObject({ status: 500 });
      await expectNothingExchanged(player, 1000);
    } finally {
      await sql`drop function pg_temp_refuse cascade`.execute(platform.database);
    }
    expect(await platform.exchange(player, 300, { key })).toMatchObject({ isRepetition: false });
    expect(await platform.balances(player)).toEqual({ stitches: 700, beads: 1015 });
  });
});

// [test:currency-exchange/fr-003-exact#1]
it("exchanges the last 100 stitches of a player", async () => {
  const player = await platform.createPlayerWithStitches(100);
  expect(await platform.exchange(player, 100)).toMatchObject({
    exchange: { beads: 5, balancesAfter: { stitches: 0, beads: 1005 } },
  });
  expect(await platform.balances(player)).toEqual({ stitches: 0, beads: 1005 });
});

// [test:currency-exchange/fr-003-outdated#1]
it("refuses an exchange whose stitches a purchase took after the preview", async () => {
  const player = await platform.createPlayerWithStitches(1600);
  expect(await platform.quote(player, 500)).toEqual({
    stitches: 500,
    beads: 25,
    balancesAfter: { stitches: 1100, beads: 1025 },
  });
  expect((await platform.buy(player, await platform.addItem())).status).toBe(201);
  expect(await platform.exchange(player, 500)).toMatchObject({
    status: 409,
    code: "insufficient_balance",
  });
  expect(await platform.readOwned(player)).toHaveLength(1);
  await expectNothingExchanged(player, 100);
});

const isPostable = (kind: string): kind is PostableKind =>
  Object.entries(KINDS).some(([name, { isInternal }]) => name === kind && !isInternal);

// [test:currency-exchange/fr-005#1]
describe("There is no way from beads to stitches", () => {
  it("among the paths of the platform", () => {
    expect(platform.paths.filter((path) => path.includes("exchange")).toSorted()).toEqual([
      "GET /v1/exchange",
      "GET /v1/exchange/quote",
      "POST /v1/exchange",
    ]);
  });

  it("in the ledger, whatever kind a module would post", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const postings: Posting[] = [
      { side: "player", accountId: player, currency: "beads", amount: -5 },
      { side: "sink", currency: "beads", amount: 5 },
      { side: "issuance", currency: "stitches", amount: -100 },
      { side: "player", accountId: player, currency: "stitches", amount: 100 },
    ];
    const kinds = Object.keys(KINDS).filter(isPostable);
    expect(kinds).toContain("exchange");
    for (const kind of kinds) {
      const reference = { type: "exchange", id: player } as const;
      const posting = platform.post({ key: `back:${kind}`, kind, reference, postings });
      await expect(posting).rejects.toMatchObject({ code: "invalid_transaction" });
    }
    await expectNothingExchanged(player, 1000);
  });
});

// [test:currency-exchange/fr-006#1]
describe("A repeated key", () => {
  it("returns the first result, with the balances of the first time", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const key = randomUUID();
    const { exchange } = await platform.exchange(player, 300, { key });
    await platform.post(describeStitches(player, 50));
    for (let count = 0; count < 2; count += 1) {
      expect(await platform.exchange(player, 300, { key })).toEqual({
        status: 200,
        isRepetition: true,
        exchange,
      });
    }
    expect(await platform.balances(player)).toEqual({ stitches: 750, beads: 1015 });
  });

  it("exchanges once if it arrives several times at the same time", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const key = randomUUID();
    const letGo = await platform.holdWallet(player);
    const exchanging = [1, 2, 3].map(() => platform.exchange(player, 300, { key }));
    await platform.untilWaiting(3);
    await letGo();
    const answers = await Promise.all(exchanging);
    expect(answers.filter(({ isRepetition }) => isRepetition)).toHaveLength(2);
    const results = new Set(answers.map(({ exchange }) => JSON.stringify(exchange)));
    expect(results.size).toBe(1);
    expect(await platform.balances(player)).toEqual({ stitches: 700, beads: 1015 });
  });
});

// [test:currency-exchange/fr-006-next-day#1]
it("returns the result of yesterday, and leaves the limit of today alone", async () => {
  const player = await platform.createPlayerWithStitches(20_000);
  const key = randomUUID();
  const { exchange } = await platform.exchange(player, 6000, { key });
  platform.clock.moveTo(TOMORROW);
  expect(await platform.exchange(player, 6000, { key })).toEqual({
    status: 200,
    isRepetition: true,
    exchange,
  });
  expect((await platform.readState(player)).limit.remaining).toBe(10_000);
  expect(await platform.balances(player)).toEqual({ stitches: 14_000, beads: 1300 });
});

// [test:currency-exchange/fr-006-conflict#1]
it("refuses a key that was used with another amount", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  const key = randomUUID();
  await platform.exchange(player, 100, { key });
  const conflict = { status: 409, code: "idempotency_conflict" };
  expect(await platform.exchange(player, 200, { key })).toMatchObject(conflict);
  expect(await platform.exchange(player, 100, { key, beads: 6 })).toMatchObject(conflict);
  expect(await platform.balances(player)).toEqual({ stitches: 900, beads: 1005 });
  // The key belongs to this player alone.
  const stranger = await platform.createPlayerWithStitches(1000);
  expect(await platform.exchange(stranger, 200, { key })).toMatchObject({ isRepetition: false });
});

// [test:currency-exchange/fr-007#1]
it("refuses beads that the rate does not give, and names the right ones", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  for (const beads of [6, 4, 0, -5]) {
    expect(await platform.exchange(player, 100, { beads })).toEqual({
      status: 409,
      isRepetition: false,
      code: "quote_outdated",
      details: { beads: 5 },
    });
  }
  await expectNothingExchanged(player, 1000);
});

// [test:currency-exchange/fr-010#1]
describe("An exchange belongs to its player", () => {
  it("and a guest has none", async () => {
    expect(await platform.exchange(undefined, 100)).toMatchObject({
      status: 401,
      code: "sign_in_required",
    });
    for (const path of ["/v1/exchange", "/v1/exchange/quote?stitches=100"]) {
      expect((await platform.request("GET", path)).status).toBe(401);
    }
    // Before the form is looked at.
    expect((await platform.request("POST", "/v1/exchange")).status).toBe(401);
  });

  it("whatever account the request names", async () => {
    const [player, other] = [
      await platform.createPlayerWithStitches(1000),
      await platform.createPlayerWithStitches(1000),
    ];
    const answer = await platform.request("POST", "/v1/exchange", {
      player,
      key: randomUUID(),
      body: { stitches: 100, beads: 5, accountId: other, player: other },
    });
    expect(answer.status).toBe(200);
    expect(await platform.balances(player)).toEqual({ stitches: 900, beads: 1005 });
    await expectNothingExchanged(other, 1000);
  });
});

// [test:currency-exchange/fr-010-blocked#1]
it("refuses a blocked player, also for the repetition of an exchange", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  const key = randomUUID();
  await platform.exchange(player, 100, { key });
  await platform.block(player);
  const blocked = { status: 403, code: "account_blocked" };
  expect(await platform.exchange(player, 100)).toMatchObject(blocked);
  expect(await platform.exchange(player, 100, { key })).toMatchObject(blocked);
  expect(await platform.balances(player)).toEqual({ stitches: 900, beads: 1005 });
});

/** A text for the content of every table, so that a feature of the future is compared too. */
async function readTables(): Promise<Map<string, string>> {
  const { rows: tables } = await sql<{ name: string }>`
    select table_name as name from information_schema.tables
    where table_schema = 'platform' and table_type = 'BASE TABLE'`.execute(platform.database);
  const contents = await Promise.all(
    tables.map(async ({ name }) => {
      const table = sql.table(`platform.${name}`);
      const { rows } = await sql<{ content: string | null }>`
        select string_agg(line, chr(10) order by line) as content
        from (select row_to_json(entry)::text as line from ${table} as entry) as lines`.execute(
        platform.database,
      );
      return [name, rows[0]?.content ?? ""] as const;
    }),
  );
  return new Map(contents);
}

// [test:currency-exchange/fr-012#1]
it("changes nothing but the balances, so no other reward can follow", async () => {
  const player = await platform.createPlayerWithStitches(1000);
  const before = await readTables();
  await platform.exchange(player, 300);
  const after = await readTables();
  const changed = [...after].filter(([name, content]) => before.get(name) !== content);
  expect(changed.map(([name]) => name).toSorted()).toEqual([
    "currency_exchange",
    "ledger_posting",
    "ledger_transaction",
    "wallet",
  ]);
  // No event was written, and the only transaction is that of the exchange.
  expect(after.get("outbox_event")).toBe(before.get("outbox_event"));
  expect((await platform.readLedger(player)).map(({ kind }) => kind)).toEqual([
    "starting_grant",
    "reward_bundle",
    "exchange",
    "exchange",
  ]);
});

describe("While the exchange is switched off", () => {
  // [test:currency-exchange/fr-014#1]
  it("a new exchange is refused, and the state says so", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    await platform.switchTo("closed", "exchange");
    expect(await platform.exchange(player, 100)).toMatchObject({
      status: 503,
      code: "part_closed",
    });
    expect(await platform.quote(player, 100)).toMatchObject({ code: "part_closed" });
    expect(await platform.readState(player)).toMatchObject({
      state: "switched_off",
      largestAmount: 0,
      balances: { stitches: 1000 },
    });
    await expectNothingExchanged(player, 1000);
  });

  // [test:currency-exchange/fr-014-repeated#1]
  it("an earlier exchange still returns its result", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const key = randomUUID();
    const { exchange } = await platform.exchange(player, 100, { key });
    await platform.switchTo("closed", "exchange");
    expect(await platform.exchange(player, 100, { key })).toEqual({
      status: 200,
      isRepetition: true,
      exchange,
    });
  });
});

describe("The state and the preview", () => {
  it("show what is possible now, and what the shop charges", async () => {
    const player = await platform.createPlayerWithStitches(2050);
    expect(await platform.readState(player)).toEqual({
      state: "available",
      rate: { stitches: 100, beads: 5 },
      balances: { stitches: 2050, beads: 1000 },
      limit: { perDay: 10_000, remaining: 10_000, resetsAt: "2027-01-05T00:00:00.000Z" },
      largestAmount: 2000,
      comparison: [
        { rarity: "common", stitches: 1500, beads: 75 },
        { rarity: "rare", stitches: 5000, beads: 250 },
        { rarity: "epic", stitches: 15_000, beads: 750 },
      ],
    });
  });

  it("name a player with 99 stitches as the reason", async () => {
    const player = await platform.createPlayerWithStitches(99);
    expect(await platform.readState(player)).toMatchObject({
      state: "too_few_stitches",
      largestAmount: 0,
    });
    expect(await platform.quote(player, 100)).toEqual({ code: "insufficient_balance" });
  });

  it("change nothing", async () => {
    const player = await platform.createPlayerWithStitches(1000);
    const before = await readTables();
    await platform.readState(player);
    await platform.quote(player, 500);
    expect(await readTables()).toEqual(before);
  });
});

it("checks the rules in the order of the contract", async () => {
  const player = await platform.createPlayerWithStitches(500);
  expect(await platform.exchange(player, 10_100, { beads: 1 })).toMatchObject({
    code: "quote_outdated",
  });
  expect(await platform.exchange(player, 10_100)).toMatchObject({
    code: "exchange_limit_reached",
  });
  expect(await platform.exchange(player, 10_000)).toMatchObject({ code: "insufficient_balance" });
  await platform.switchTo("closed", "exchange");
  expect(await platform.exchange(player, 10_100, { beads: 1 })).toMatchObject({
    code: "part_closed",
  });
});

it("logs a refusal with its code and without a balance", async () => {
  const player = await platform.createPlayerWithStitches(123);
  await platform.exchange(player, 200);
  const line = platform
    .logs()
    .split("\n")
    .findLast((entry) => entry.includes("operation refused"));
  // The whole entry is compared, since a random request ID can contain the digits of the balance.
  expect(JSON.parse(line ?? "{}")).toStrictEqual({
    level: 30,
    time: expect.any(Number),
    pid: expect.any(Number),
    hostname: expect.any(String),
    requestId: expect.any(String),
    code: "insufficient_balance",
    kind: "exchange",
    msg: "operation refused",
  });
});
