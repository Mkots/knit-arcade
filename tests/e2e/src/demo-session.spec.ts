import { startCounterServers } from "@knit-arcade/browser/counter/servers";
import { openDatabase } from "@knit-arcade/browser/past-sessions";
import { expect, registerPlayer, test } from "@knit-arcade/browser/player";
import type { Page } from "@playwright/test";
import { sql } from "kysely";

let servers: Awaited<ReturnType<typeof startCounterServers>>;
test.beforeEach(async () => {
  servers = await startCounterServers("demo");
});
test.afterEach(() => servers[Symbol.asyncDispose]());

/** Counts how fast pages were, for every visit of any page. It has no column for a player, a game or a session. */
const COUNTS_OF_VISITS = "web_vital_count";

/** The number of rows of every other table of the platform, and a digest of what they say. */
async function readRecords(): Promise<ReadonlyMap<string, string>> {
  await using database = await openDatabase();
  const tables = await database.introspection.getTables();
  const names = tables
    .filter(({ schema, name }) => schema === "platform" && name !== COUNTS_OF_VISITS)
    .map(({ name }) => name);
  const records = await Promise.all(
    names.map(async (name) => {
      const { rows } = await sql<{ digest: string }>`
        select count(*) || ' rows, ' || coalesce(md5(string_agg(entry::text, ',' order by entry::text)), 'none') as digest
        from ${sql.table(`platform.${name}`)} as entry`.execute(database);
      return [name, rows[0]?.digest ?? ""] as const;
    }),
  );
  return new Map(records);
}

async function playDemo(page: Page): Promise<void> {
  await page.goto("/play/counter");
  const game = page.frameLocator('iframe[title="Counter"]');
  await expect(game.locator("#state")).toHaveText("Count: 0");
  await game.getByRole("button", { name: "Add 10" }).click();
  await expect(game.locator("#state")).toHaveText("Count: 10");
  await game.getByRole("button", { name: "Lose" }).click();
  await expect(page.getByText("This was a demo, so nothing of it is kept.")).toBeVisible();
}

// [test:game-sessions/fr-006#1]
test.describe("A demo session is played to its end and no record exists", () => {
  test("for a guest", async ({ page }) => {
    const before = await readRecords();
    expect(before.size).toBeGreaterThan(10);
    await playDemo(page);
    expect(await readRecords()).toEqual(before);
  });

  test("for a player", async ({ page }) => {
    await registerPlayer(page);
    const before = await readRecords();
    await playDemo(page);
    expect(await readRecords()).toEqual(before);
  });
});
