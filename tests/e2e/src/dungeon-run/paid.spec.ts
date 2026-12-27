import { expect, type FrameLocator } from "@playwright/test";

import { DUNGEON_RUN } from "../addresses.ts";
import { confirm, expectBalance, payStake, readPayout, sellGame } from "../paid-games/session.ts";
import { test } from "../player.ts";

const TITLE = "Paid Dungeon Run";

const gameId = sellGame("dungeon-run", TITLE, {
  entryUrl: `${DUNGEON_RUN}/`,
  capabilities: ["play", "purchases", "storage", "progress", "preferences"],
});

const field = (game: FrameLocator, name: string) => game.locator(`[data-field=${name}] dd`);

/** The hero only waits, until the monsters have taken all health. */
async function waitForDefeat(game: FrameLocator): Promise<void> {
  const wait = game.getByRole("button", { name: "Wait", exact: true });
  const offer = game.getByRole("heading", { name: "Your hero has no health left" });
  /* oxlint-disable eslint/no-await-in-loop -- one turn after the other */
  while (!(await offer.isVisible())) {
    const before = await field(game, "turns").innerText();
    await wait.click();
    const next = async (): Promise<string | null> =>
      (await offer.isVisible()) ? "over" : field(game, "turns").textContent();
    await expect.poll(next, { intervals: [50] }).not.toBe(before);
  }
  /* oxlint-enable eslint/no-await-in-loop */
}

test("A paid run goes on after a continue, is settled, and another attempt starts in the same frame", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const game = await payStake(page, gameId(), TITLE);
  await game.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
  await game.getByRole("button", { name: "Start the run" }).click();
  await expect(field(game, "health")).toHaveText("10 of 10");
  await waitForDefeat(game);

  await game.getByRole("button", { name: "Go on" }).click();
  await confirm(page, "try");
  await expect(field(game, "health")).toHaveText("5 of 10");
  await expect(field(game, "floor")).toHaveText("1 of 5");

  // The monsters next to the hero are gone, so perhaps nobody is left to end the run.
  await game.getByRole("button", { name: "Leave the run" }).click();
  await game.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(game.getByRole("heading", { name: "You left the run" })).toBeVisible();
  const payout = await readPayout(page);

  await game.getByRole("button", { name: "Another attempt" }).click();
  await confirm(page, "attempt");
  await expect(field(game, "health")).toHaveText("10 of 10");
  await expect(field(game, "turns")).toHaveText("300");
  await expect(page.locator("iframe")).toHaveCount(1);
  await expectBalance(page, payout);
});
