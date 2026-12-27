import { expect, type FrameLocator, type Page } from "@playwright/test";

import { DUNGEON_RUN } from "../addresses.ts";
import {
  confirm,
  expectBalance,
  payAgain,
  payStake,
  readPayout,
  sellGame,
} from "../paid-games/session.ts";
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
  /* oxlint-disable eslint/no-await-in-loop -- one turn after the other */
  while ((await field(game, "health").innerText()) !== "0 of 10") {
    const before = await field(game, "turns").innerText();
    await wait.click();
    await expect(field(game, "turns")).not.toHaveText(before);
  }
  /* oxlint-enable eslint/no-await-in-loop */
  // The offer comes after the state of the last turn.
  await expect(game.getByRole("heading", { name: "Your hero has no health left" })).toBeVisible();
}

async function leaveRun(game: FrameLocator): Promise<void> {
  await game.getByRole("button", { name: "Leave the run" }).click();
  await game.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(game.getByRole("heading", { name: "You left the run" })).toBeVisible();
}

/** What the platform keeps for the game and this player. */
const readSaved = (page: Page): Promise<unknown> =>
  page.evaluate(
    async (address) => (await fetch(address)).json(),
    `/api/v1/game-storage/${gameId()}`,
  );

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
  await leaveRun(game);
  const payout = await readPayout(page);

  await game.getByRole("button", { name: "Another attempt" }).click();
  await confirm(page, "attempt");
  await expect(field(game, "health")).toHaveText("10 of 10");
  await expect(field(game, "turns")).toHaveText("300");
  await expect(page.locator("iframe")).toHaveCount(1);
  await expectBalance(page, payout);
});

test("The journal is there again when the player comes back for another paid run", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const first = await payStake(page, gameId(), TITLE);
  await first.getByRole("dialog").getByRole("button", { name: "Skip" }).click();
  await expect(first.getByText("No run finished yet.")).toBeVisible();
  await first.getByRole("radio", { name: "Sky" }).check();
  await first.getByRole("button", { name: "Start the run" }).click();
  await expect(field(first, "health")).toHaveText("10 of 10");
  await leaveRun(first);
  await readPayout(page);
  await expect
    .poll(() => readSaved(page))
    .toMatchObject({
      formatVersion: 1,
      document: { runs: 1, deepestFloor: 1, tutorialClosed: true, heroColour: "sky" },
    });

  const second = await payAgain(page, gameId(), TITLE);
  await expect(second.getByText("1 run finished. Deepest floor: 1.")).toBeVisible();
  await expect(second.getByRole("radio", { name: "Sky" })).toBeChecked();
  await expect(second.getByRole("dialog")).toHaveCount(0);
  await second.getByRole("button", { name: "Start the run" }).click();
  await expect(field(second, "health")).toHaveText("10 of 10");
});
