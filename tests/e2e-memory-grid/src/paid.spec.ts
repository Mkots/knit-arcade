import { MEMORY_GRID } from "@knit-arcade/browser/addresses";
import {
  confirm,
  expectBalance,
  payStake,
  readPayout,
  sellGame,
} from "@knit-arcade/browser/paid-games/session";
import { test } from "@knit-arcade/browser/player";
import { expect } from "@playwright/test";

import { cardOf } from "./host-stand-in.ts";
import { findAllPairs, useUpMismatches } from "./player.ts";

const TITLE = "Paid Memory Grid";

const gameId = sellGame("memory-grid", TITLE, {
  entryUrl: `${MEMORY_GRID}/`,
  capabilities: ["play", "purchases", "progress", "preferences"],
  maxScore: 1000,
});

test("A paid attempt goes on after a continue, is settled, and another attempt starts in the same frame", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const game = await payStake(page, gameId(), TITLE);
  const known = await useUpMismatches(game);
  await game.getByRole("button", { name: "Continue" }).click();
  await confirm(page, "try");
  const mismatches = game.getByRole("definition").nth(1);
  await expect(mismatches).toHaveText("3");

  await findAllPairs(game, (card) => cardOf(game, card).click(), known);
  await expect(game.getByRole("heading", { name: "All pairs found" })).toBeVisible();
  // All pairs, and nothing for spared mismatches.
  await expect(game.locator("section")).toContainText("Score 400");
  const payout = await readPayout(page);

  await game.getByRole("button", { name: "Play an extra attempt" }).click();
  await confirm(page, "attempt");
  await expect(mismatches).toHaveText("10");
  await expect(page.locator("iframe")).toHaveCount(1);
  await expectBalance(page, payout);
});
