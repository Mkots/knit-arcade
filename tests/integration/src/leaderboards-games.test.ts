import { settledSessions } from "@knit-arcade/api/game-sessions";
import { leaderboardsParticipant } from "@knit-arcade/api/leaderboards";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  expectedPlaces,
  GAME,
  placesOf,
  startRankings,
  type TestRankings,
} from "./leaderboards-setup.ts";

/** Lets the takeover of earlier sessions fail when it asks for this page. */
let failingPage = 0;
let platform: TestRankings;
beforeAll(async () => {
  platform = await startRankings({
    settledSessions: (tx, search) => {
      failingPage -= 1;
      if (failingPage === 0) return Promise.reject(new Error("Interrupted"));
      return settledSessions(tx, search);
    },
  });
  await platform.addGame(GAME);
});
afterAll(() => platform[Symbol.asyncDispose]());
beforeEach(async () => {
  failingPage = 0;
  await platform.moveTo("2027-01-04T18:00:00.000Z");
  await platform.database.deleteFrom("platform.game_best_score").execute();
  await platform.database.deleteFrom("platform.game_ranking_fill").execute();
  await platform.database.deleteFrom("platform.game_session").execute();
});

const settle = async (player: string, score: number, gameId = GAME) => {
  const session = await platform.settle(player, { gameId, score });
  platform.clock.moveBy(1000);
  return session;
};
const scoresOf = async (player?: string) => {
  const { entries } = await platform.readGame({ ...(player !== undefined && { player }) });
  return entries.map(({ score }) => score);
};

// [test:leaderboards/fr-005#1]
it("The best of three scores of a player is listed once among the first 50 of a game", async () => {
  const players = await platform.addPlayers(60);
  const [first = ""] = players;
  for (const score of [300, 900, 700]) await settle(first, score);
  await settle(first, 5000, "another-game");
  for (const [index, player] of players.slice(1).entries()) await settle(player, 500 - index);
  await platform.untilDelivered();

  const { entries, own, season, gameId } = await platform.readGame({ player: players[54] ?? "" });
  expect([gameId, season]).toEqual([GAME, { id: "2027-01", endsAt: "2027-02-01T00:00:00.000Z" }]);
  expect(placesOf(entries)).toEqual(expectedPlaces(players.slice(0, 50)));
  expect(entries[0]).toMatchObject({
    score: 900,
    player: { avatar: { name: "Button Fox" }, frame: { name: "Plain Hem" } },
  });
  expect(own).toEqual({ place: 55, score: 447 });
  expect((await platform.readGame({ query: "?limit=10" })).entries).toHaveLength(10);
  const leader = await platform.readGame({ player: first });
  expect(leader.entries.filter(({ isOwn }) => isOwn).map(({ place }) => place)).toEqual([1]);
  const other = await platform.createPlayer();
  expect((await platform.readGame({ player: other })).own).toEqual({ place: null, score: null });
  for (const limit of ["0", "51", "many"]) {
    expect((await platform.ask(`games/${GAME}`, { query: `?limit=${limit}` })).status).toBe(400);
  }
});

// [test:leaderboards/fr-005-tie#1]
it("A best score of 900 is reached a second time", async () => {
  const [a = "", b = ""] = await platform.addPlayers(2);
  await settle(a, 900);
  await settle(b, 900);
  await settle(a, 900);
  await platform.untilDelivered();
  const { entries } = await platform.readGame();
  expect(placesOf(entries)).toEqual(expectedPlaces([a, b]));
});

it("Equal scores of the same instant are ordered by the account", async () => {
  const players = await platform.addPlayers(5);
  for (const player of players) await platform.settle(player, { gameId: GAME, score: 70 });
  await platform.untilDelivered();
  const { entries } = await platform.readGame();
  expect(placesOf(entries)).toEqual(expectedPlaces(players.toSorted()));
});

// [test:leaderboards/fr-005-hidden#1]
it("The ranking of a hidden game is opened", async () => {
  const game = await platform.addGame("old-scarf");
  expect((await platform.ask("games/old-scarf")).status).toBe(200);
  await game.change({ state: "hidden" });
  for (const gameId of ["old-scarf", "never-heard-of-it"]) {
    const { status, body } = await platform.ask(`games/${gameId}`);
    expect([status, body]).toMatchObject([404, { error: { code: "not_found" } }]);
  }
});

// [test:leaderboards/fr-006#1]
describe("The sessions that count", () => {
  it("A session is abandoned with a score of 40", async () => {
    const [abandoning = "", refunded = "", without = ""] = await platform.addPlayers(3);
    const session = platform.describeResult({ gameId: GAME, score: 40 });
    await platform.reportAgain(abandoning, { ...session, outcome: "abandoned" });
    // Whatever a refund says, it has no score. The game reached 900 before it failed.
    const { gameSessionId, gameId, tournamentId, chargedAt, stake } = session;
    await platform.run((tx) =>
      platform.outbox.publish(tx, {
        name: "game_session.refunded",
        version: 1,
        occurredAt: new Date(chargedAt),
        accountId: refunded,
        payload: {
          gameSessionId,
          gameId,
          tournamentId,
          chargedAt,
          stake,
          refundedAt: chargedAt,
          amount: 50,
          reason: "lease_expired",
        },
      }),
    );
    await settle(without, 0);
    await platform.untilDelivered();
    const { entries } = await platform.readGame();
    expect(placesOf(entries)).toEqual(expectedPlaces([abandoning]));
    expect(entries[0]?.score).toBe(40);
  });

  it("A session charged on 31 January is settled on 1 February", async () => {
    const [player = ""] = await platform.addPlayers(1);
    await platform.moveTo("2027-02-01T00:03:00.000Z");
    const session = platform.describeResult({ gameId: GAME, score: 700 });
    await platform.reportAgain(player, { ...session, chargedAt: "2027-01-31T23:58:00.000Z" });
    await platform.untilDelivered();
    expect(await scoresOf()).toEqual([]);
    await platform.moveTo("2027-01-31T23:59:00.000Z");
    expect(await scoresOf()).toEqual([700]);
  });
});

/** Sessions from before the rankings, which nobody reports any more. */
const storeEarlier = (player: string, scores: readonly number[]) =>
  platform.storeSessions(
    scores.map((score) => ({
      ...platform.describeResult({ gameId: GAME, score }),
      accountId: player,
    })),
  );

// [test:leaderboards/fr-006-fill#1]
it("The first fill stops after half of the sessions", async () => {
  const players = await platform.addPlayers(3);
  const [a = "", b = "", c = ""] = players;
  // The last player is on the second page, because a page has 500 sessions.
  await storeEarlier(
    a,
    Array.from({ length: 500 }, (_, index) => index + 1),
  );
  platform.clock.moveBy(1000);
  await storeEarlier(b, [800]);
  // An event writes a score before the takeover, and stays the better one.
  await settle(c, 650);
  await platform.untilDelivered();
  failingPage = 2;
  await expect(platform.leaderboards.fillScores()).rejects.toThrow("Interrupted");
  expect(await scoresOf()).toEqual([650, 500]);
  await platform.leaderboards.fillScores();
  expect(await scoresOf()).toEqual([800, 650, 500]);

  // It is done now, and never again for this season.
  failingPage = 1;
  await platform.leaderboards.fillScores();
  expect(failingPage).toBe(1);
});

// [test:leaderboards/fr-017#1]
it("An export contains the best scores, a deletion removes them, and a late report does not bring them back", async () => {
  const [player = "", other = ""] = await platform.addPlayers(2);
  const session = await settle(player, 900);
  await settle(other, 100);
  await platform.untilDelivered();
  const readExport = () =>
    platform.run((tx) => leaderboardsParticipant.exportAccount?.(tx, player) ?? Promise.reject());
  expect(await readExport()).toEqual({
    bestScores: [{ season: "2027-01", gameId: GAME, score: 900, reachedAt: session.settledAt }],
  });
  await platform.closeAccount(player);
  expect(await readExport()).toEqual({ bestScores: [] });
  expect(await scoresOf()).toEqual([100]);
  await platform.reportAgain(player, session);
  await platform.untilDelivered();
  expect(await readExport()).toEqual({ bestScores: [] });
});

// [test:leaderboards/fr-017-fill#1]
it("An account is deleted before its old scores are taken over", async () => {
  const [player = "", other = ""] = await platform.addPlayers(2);
  await storeEarlier(player, [900]);
  await storeEarlier(other, [100]);
  await platform.closeAccount(player);
  await platform.leaderboards.fillScores();
  const rows = await platform.database
    .selectFrom("platform.game_best_score")
    .select("account_id")
    .execute();
  expect(rows).toEqual([{ account_id: other }]);
});
