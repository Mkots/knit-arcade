import { createAccountParticipants } from "@knit-arcade/api/account-participants";
import type { AccountParticipant } from "@knit-arcade/api/identity";
import { seasonOrder } from "@knit-arcade/api/leaderboards";
import { createLogger } from "@knit-arcade/api/logger";
import { createOutbox } from "@knit-arcade/api/outbox";
import { seasonStandings } from "@knit-arcade/api/progression";
import {
  createSeasonClosing,
  ensureSeasons,
  type SeasonClosingOptions,
} from "@knit-arcade/api/seasons";
import { createWallet } from "@knit-arcade/api/wallet";
import { domainEventPayloads } from "@knit-arcade/contracts";
import { createDatabase, type Database } from "@knit-arcade/database";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  findAccountId,
  PASSWORD,
  registerPlayer,
  startIdentity,
  startStores,
} from "./identity/start-identity.ts";
import { expectWaiting, readAnnouncements, readResults } from "./season-fixture.ts";

const DECEMBER = "2026-12";

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;
/** The second connection of every race. */
let other: Database;
/** What a deletion does right before its commit. */
let beforeCommit: () => Promise<void> = () => Promise.resolve();

const clock = () => platform.now();
const wallet = createWallet({ clock, names: {} });
const last: AccountParticipant = { name: "last", closeAccount: () => beforeCommit() };

beforeAll(async () => {
  stores = await startStores();
  platform = await startIdentity({
    stores,
    participants: [...createAccountParticipants({ wallet: wallet.walletParticipant, clock }), last],
  });
  other = createDatabase({ url: stores.databaseUrl, onError: () => {} });
});
afterAll(async () => {
  await other.destroy();
  await platform[Symbol.asyncDispose]();
  await stores[Symbol.asyncDispose]();
});
beforeEach(async () => {
  const { database } = platform;
  beforeCommit = () => Promise.resolve();
  await database.deleteFrom("platform.season_result").execute();
  await database.deleteFrom("platform.season_progress").execute();
  await database.deleteFrom("platform.season").execute();
  await database.deleteFrom("platform.outbox_event").execute();
  await ensureSeasons(database, new Date("2026-12-20T00:00:00.000Z"));
});

const met = () => Promise.resolve(false);

function createClosing(change: Partial<SeasonClosingOptions> = {}) {
  const logger = createLogger("silent");
  return createSeasonClosing({
    database: other,
    clock,
    logger,
    reportError: () => {},
    conditions: { sessions: met, tournaments: met, events: met },
    standings: seasonStandings,
    order: seasonOrder,
    blockedAccounts: (tx, instant) => platform.identity.accounts.blockedAccounts(tx, instant),
    publish: createOutbox({ database: other, logger, now: clock, payloads: domainEventPayloads })
      .publish,
    wake: () => {},
    ...change,
  });
}

/** Players who reached these XP in December, in this order. */
async function createPlayers(...xp: readonly number[]) {
  const players = [];
  for (const reached of xp) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    const { email, token } = await registerPlayer(platform);
    // oxlint-disable-next-line eslint/no-await-in-loop -- one after the other
    const accountId = await findAccountId(platform.database, email);
    players.push({ accountId, token, xp: reached });
  }
  await platform.database
    .insertInto("platform.season_progress")
    .values(
      players.map(({ accountId, xp: reached }) => ({
        account_id: accountId,
        season_id: DECEMBER,
        xp: reached,
        xp_reached_at: new Date("2026-12-24T00:00:00.000Z"),
      })),
    )
    .execute();
  const [first, second, third] = players;
  if (first === undefined || second === undefined || third === undefined) {
    throw new Error("The tests need three players");
  }
  return { first, second, third };
}

const deleteAccount = async (token: string): Promise<number> => {
  const { status } = await platform.send("POST", "/v1/account/delete", {
    token,
    body: { currentPassword: PASSWORD },
  });
  return status;
};
const readPlaces = async () =>
  (await readResults(platform.database, DECEMBER)).map(({ accountId, place }) => ({
    accountId,
    place,
  }));

// [test:seasons/fr-020#1]
it("The export has all results, and the deletion removes them", async () => {
  const { first, second } = await createPlayers(13_600, 450, 1);
  const readExport = async (): Promise<unknown> => {
    const { body } = await platform.send("POST", "/v1/account/export", { token: first.token });
    return Object(body).modules.seasons;
  };
  expect(await readExport()).toEqual([]);
  await createClosing().close();
  await platform.database
    .insertInto("platform.season")
    .values({
      id: "2026-11",
      starts_at: new Date("2026-11-01T00:00:00.000Z"),
      ends_at: new Date("2026-12-01T00:00:00.000Z"),
    })
    .execute();
  await platform.database
    .insertInto("platform.season_result")
    .values({ season_id: "2026-11", account_id: first.accountId, level: 60, xp: 99_999 })
    .execute();
  const december = { season: DECEMBER, level: 21, xp: 13_600, place: 1, nextMultiplier: 1200 };
  // Nobody gets to see a result that is not final.
  expect(await readExport()).toEqual([december]);
  await createClosing().close();
  // November has ended as well, and nobody has XP there except by the row above.
  expect(await readExport()).toEqual([
    { season: "2026-11", level: 60, xp: 99_999, place: null, nextMultiplier: 1500 },
    december,
  ]);

  expect(await deleteAccount(first.token)).toBe(204);
  const rows = await platform.database
    .selectFrom("platform.season_result")
    .select("season_id")
    .where("account_id", "=", first.accountId)
    .execute();
  expect(rows).toEqual([]);
  expect((await readPlaces())[0]).toEqual({ accountId: second.accountId, place: 2 });
});

// [test:seasons/fr-010-deletion#1]
it("Place 2 of 3 is deleted after the finalization, and the others keep theirs", async () => {
  const { first, second, third } = await createPlayers(300, 200, 100);
  await createClosing().close();
  expect(await deleteAccount(second.token)).toBe(204);
  expect(await readPlaces()).toEqual([
    { accountId: first.accountId, place: 1 },
    { accountId: third.accountId, place: 3 },
  ]);
});

// [test:seasons/fr-020-race#1]
describe("An account that is deleted while the season is being closed has no result", () => {
  it("and the others have places without a gap, if the deletion was first", async () => {
    const { first, second, third } = await createPlayers(300, 200, 100);
    const removed = Promise.withResolvers<void>();
    const commit = Promise.withResolvers<void>();
    beforeCommit = async () => {
      removed.resolve();
      await commit.promise;
    };
    const deletion = deleteAccount(first.token);
    await removed.promise;
    const closing = createClosing().close();
    await expectWaiting(platform.database, 1);
    commit.resolve();
    expect(await deletion).toBe(204);
    await closing;
    expect(await readPlaces()).toEqual([
      { accountId: second.accountId, place: 1 },
      { accountId: third.accountId, place: 2 },
    ]);
    expect(await readAnnouncements(platform.database)).toMatchObject([
      { payload: { participants: 2 } },
    ]);
  });

  it("and the others keep their places, if the closing was first", async () => {
    const { first, second, third } = await createPlayers(300, 200, 100);
    const read = Promise.withResolvers<void>();
    const proceed = Promise.withResolvers<void>();
    const closing = createClosing({
      standings: {
        page: async (...search) => {
          const players = await seasonStandings.page(...search);
          read.resolve();
          await proceed.promise;
          return players;
        },
      },
    }).close();
    await read.promise;
    const deletion = deleteAccount(first.token);
    await expectWaiting(platform.database, 1);
    proceed.resolve();
    await closing;
    expect(await deletion).toBe(204);
    expect(await readPlaces()).toEqual([
      { accountId: second.accountId, place: 2 },
      { accountId: third.accountId, place: 3 },
    ]);
  });
});
