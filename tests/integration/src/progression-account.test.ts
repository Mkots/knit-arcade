import { progressionParticipant } from "@knit-arcade/api/progression";
import { afterAll, beforeAll, expect, it } from "vitest";

import { startProgression, type TestProgression } from "./progression-setup.ts";

let platform: TestProgression;
beforeAll(async () => {
  platform = await startProgression();
});
afterAll(() => platform[Symbol.asyncDispose]());

const exportData = (player: string) =>
  platform.run((tx) => progressionParticipant.exportAccount?.(tx, player) ?? Promise.resolve());

/** What the module of accounts does with all participants and its own row. */
async function close(player: string): Promise<void> {
  await platform.run(async (tx) => {
    await platform.accounts.lockAccount(tx, player);
    await progressionParticipant.closeAccount(tx, player);
    const erased = { email: null, email_key: null, nickname: null, nickname_key: null };
    await tx
      .updateTable("platform.account")
      .set({ ...erased, password_hash: null, registered_at: null, closed_at: platform.clock() })
      .where("id", "=", player)
      .execute();
  });
}

const countRows = async (player: string): Promise<number[]> => {
  const tables = [
    "platform.season_progress",
    "platform.xp_award",
    "platform.level_reward",
  ] as const;
  return Promise.all(
    tables.map(async (table) => {
      const rows = await platform.database
        .selectFrom(table)
        .select("account_id")
        .where("account_id", "=", player)
        .execute();
      return rows.length;
    }),
  );
};

// [test:progression/fr-018#1]
it("An export contains XP and awards, and a deletion removes them", async () => {
  const [player, other] = [await platform.createPlayer(), await platform.createPlayer()];
  const now = platform.clock().toISOString();
  await platform.award(player, "tournament_place", { sourceId: "cup" });
  await platform.award(player, "session", { sourceId: "game", baseXp: 150 });
  await platform.award(other, "session", { baseXp: 250 });
  const cause = { season: "2027-01", boosterPermille: 1000, occurredAt: now };
  expect(await exportData(player)).toEqual({
    seasons: [{ season: "2027-01", level: 5, xp: 1150, reachedAt: now }],
    awards: [
      { ...cause, source: "session", sourceId: "game", xpWithoutBooster: 150, xp: 150 },
      { ...cause, source: "tournament_place", sourceId: "cup", xpWithoutBooster: 1000, xp: 1000 },
    ],
    levelRewards: [2, 3, 4, 5].map((level) => ({
      season: "2027-01",
      level,
      item: level === 5 ? { en: "Bobbin Hedgehog" } : null,
      itemCompensated: false,
      grantedAt: now,
    })),
  });
  expect(await countRows(player)).toEqual([1, 2, 4]);
  await close(player);
  expect(await countRows(player)).toEqual([0, 0, 0]);
  expect(await countRows(other)).toEqual([1, 1, 1]);
});

// [test:progression/fr-018-late#1]
it("The XP of an achievement arrives after the account was deleted", async () => {
  const player = await platform.createPlayer();
  await close(player);
  const cause = { sourceId: "night-owl:2027-01:gold", baseXp: 500, occurredAt: platform.clock() };
  const result = await platform.run((tx) =>
    platform.progression.awardXp(tx, { accountId: player, source: "achievement_tier", ...cause }),
  );
  expect(result).toEqual({ status: "account_closed" });
  expect(await countRows(player)).toEqual([0, 0, 0]);
  expect(await platform.readEvents(player)).toEqual([]);
});

it("A blocked player still gets XP for what happened before", async () => {
  const player = await platform.createPlayer();
  await platform.block(player);
  expect(await platform.award(player, "session", { baseXp: 200 })).toMatchObject({ level: 2 });
});
