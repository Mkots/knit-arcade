import { randomUUID } from "node:crypto";

import type { Page, Route } from "@playwright/test";

type Respond = (route: Route) => Promise<void>;

const json =
  (body: unknown): Respond =>
  (route) =>
    route.fulfill({ json: body });

/** A test answers in the place of the features behind these paths, by their contracts. Some of them do not exist yet. */
async function answer(page: Page, path: string, respond: Respond): Promise<void> {
  const pattern = `**/api/v1${path}?**`;
  await page.unroute(pattern);
  await page.route(pattern, respond);
}

export const answerRanking = (page: Page, gameId: string, respond: Respond) =>
  answer(page, `/leaderboards/games/${gameId}`, respond);

export const ranking = (count: number): Respond =>
  json({
    gameId: "yarn-chase",
    season: { id: "2027-01", endsAt: "2027-02-01T00:00:00.000Z" },
    entries: Array.from({ length: count }, (_, index) => ({
      place: index + 1,
      player: index === 2 ? null : { nickname: `MossyOtter${1000 + index}` },
      score: 5000 - index * 100,
      isOwn: index === 1,
    })),
    own: null,
  });

const TIERS = [
  { tier: "bronze", threshold: 10, unlockedAt: "2027-01-06T18:22:10.000Z" },
  { tier: "silver", threshold: 100, unlockedAt: null },
  { tier: "gold", threshold: 500, unlockedAt: null },
].map((tier) => Object.assign(tier, { reward: { stitches: 100, loyaltyBoosters: 0, xp: 100 } }));

/** `value` is null for a guest. */
export const answerAchievements = (page: Page, titles: readonly string[], value: number | null) =>
  answer(
    page,
    "/achievements",
    json({
      achievements: titles.map((title) => ({
        id: randomUUID(),
        state: "open",
        title,
        description: `The description of ${title}.`,
        picture: null,
        metric: "settled_sessions",
        gameId: "yarn-chase",
        minimumPerformance: null,
        period: { kind: "permanent" },
        countsFrom: "2027-01-01T00:00:00.000Z",
        value,
        tiers: value === null ? TIERS.map((tier) => ({ ...tier, unlockedAt: null })) : TIERS,
      })),
    }),
  );

interface Tournament {
  readonly name: string;
  readonly endsInMinutes: number;
}

/** Records what the page asks for. */
export async function answerTournaments(
  page: Page,
  tournaments: readonly Tournament[],
): Promise<URLSearchParams[]> {
  const questions: URLSearchParams[] = [];
  await answer(page, "/tournaments", async (route) => {
    questions.push(new URL(route.request().url()).searchParams);
    await json({
      tournaments: tournaments.map(({ name, endsInMinutes }) => ({
        id: name,
        name,
        endsAt: new Date(Date.now() + endsInMinutes * 60_000).toISOString(),
      })),
      nextCursor: null,
    })(route);
  });
  return questions;
}

/** Everything that is empty for a game nobody has played yet. */
export async function answerEmptySections(page: Page, gameId: string): Promise<void> {
  await answerRanking(page, gameId, ranking(0));
  await answerAchievements(page, [], null);
  await answerTournaments(page, []);
}

interface PlayerState {
  /** Without it, the wallet does not answer. */
  readonly beads?: number;
  /** The game of the open paid session. */
  readonly openGame?: { readonly id: string; readonly title: string };
}

export async function answerPlayer(page: Page, { beads, openGame }: PlayerState): Promise<void> {
  await page.unroute("**/api/v1/wallet");
  await page.route("**/api/v1/wallet", (route) =>
    beads === undefined
      ? route.fulfill({ status: 502 })
      : json({
          beads,
          stitches: 0,
          refill: { state: "available", belowBeads: 10, fillsUpTo: 100, nextAt: null },
        })(route),
  );
  const session = openGame && {
    id: "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10",
    game: openGame,
    state: "active",
    manifest: { id: openGame.id },
    stake: 10,
    tournamentId: null,
    chargedAt: "2026-12-27T12:00:00.000Z",
    startedAt: "2026-12-27T12:00:03.000Z",
    endedAt: null,
    continues: [],
    offer: null,
    result: null,
    effects: null,
    refund: null,
  };
  await answer(page, "/game-sessions", json({ sessions: session === undefined ? [] : [session] }));
}
