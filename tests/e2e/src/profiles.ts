import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { settledSessions } from "@knit-arcade/api/game-sessions";
import { rebuildStatistics } from "@knit-arcade/api/player-profile";
import { DATABASE_FILE, SANDBOX } from "@knit-arcade/browser/addresses";
import { expect } from "@knit-arcade/browser/player";
import type { PublicProfile } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import type { Page } from "@playwright/test";
import { pino } from "pino";

const describeItem = (place: string, width: number, height: number) => ({
  name: `Best ${place}`,
  picture: {
    url: `${SANDBOX}/media/public/cms/${place}.webp`,
    width,
    height,
    alt: `The picture of the ${place}`,
  },
});

/** The answer of a stand-in for the Platform API about a player who has everything that a profile can show. */
export const answerProfile = (nickname: string, change: Partial<PublicProfile> = {}) => ({
  [`/v1/players/${nickname}`]: {
    nickname,
    appearance: {
      avatar: describeItem("avatar", 512, 512),
      frame: describeItem("frame", 512, 512),
      background: describeItem("background", 1536, 512),
    },
    registeredIn: "2027-01",
    level: {
      status: "available",
      data: { season: { id: "2027-03", name: "Spring Wool" }, level: 12 },
    },
    games: {
      status: "available",
      data: [
        {
          gameId: "yarn-chase",
          title: "Yarn Chase",
          offered: true,
          sessions: 1204,
          bestScore: 98_000,
          bestPerformance: 870,
        },
        {
          title: "Old Scarf",
          offered: false,
          sessions: 3,
          bestScore: 0,
          bestPerformance: 0,
        },
      ],
    },
    tournaments: {
      status: "available",
      data: {
        page: 1,
        pages: 3,
        entries: [
          {
            name: "Winter Weekend",
            games: ["Yarn Chase", "Button Pairs"],
            place: 1,
            participants: 4,
            endedOn: "2027-02-28",
          },
        ],
      },
    },
    achievements: {
      status: "available",
      data: [{ title: "First Stitch", tier: "gold" }],
    },
    ...change,
  } satisfies PublicProfile,
});

/** The nickname of the player whose own profile is open. */
export async function readNickname(page: Page): Promise<string> {
  const link = page.locator('main a[href^="/players/"]');
  await expect(link).toBeVisible();
  return (await link.innerText()).trim();
}

/** Gives a player a settled session as the game leaves it behind, and returns the account. */
export async function addSettledSession(
  email: string,
  result: { readonly stake: number; readonly spend: number; readonly payout: number },
): Promise<string> {
  await using database = createDatabase({
    url: await readFile(DATABASE_FILE, "utf8"),
    onError: () => {},
  });
  const { id } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email)
    .executeTakeFirstOrThrow();
  const at = new Date();
  await database
    .insertInto("platform.game_session")
    .values({
      id: randomUUID(),
      account_id: id,
      start_key: randomUUID(),
      requested: JSON.stringify({ gameId: "yarn-chase", stake: result.stake, tournamentId: null }),
      game_id: "yarn-chase",
      definition_version: 1,
      module_id: "yarn-chase",
      module_major: 1,
      module_version: "1.0.0",
      max_score: 1000,
      min_duration_seconds: 0,
      state: "settled",
      charged_at: at,
      started_at: at,
      ended_at: at,
      lease_until: at,
      instance_id: randomUUID(),
      result_id: randomUUID(),
      result_digest: randomBytes(32),
      outcome: "completed",
      score: 640,
      performance: 640,
      continues_applied: 0,
      duration_ms: 60_000,
      metrics: "{}",
      effects: "{}",
      ...result,
    })
    .execute();
  await rebuildStatistics({ database, logger: pino({ level: "silent" }), settledSessions }, id);
  return id;
}
