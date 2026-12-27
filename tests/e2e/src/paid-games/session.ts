import { expect, type FrameLocator, type Page } from "@playwright/test";

import { startPaidServer } from "../demo-command.ts";
import { createGame, publish } from "../games.ts";
import { registerPlayer, test } from "../player.ts";
import { open } from "../shell.ts";
import { type PAID_GAMES, paidIdOf } from "./games.ts";

const STAKE = 10;
const CONTINUE = 5;
/** What a new player has. */
const BEADS = 1000;

/** Publishes the game for this device, and runs the platform's own Game Server with it, for each test of the file. */
export function sellGame(
  game: (typeof PAID_GAMES)[number],
  title: string,
  definition: object,
): () => string {
  let gameId = "";
  let hide: () => Promise<void>;
  let stop: () => Promise<void>;
  test.beforeAll(async () => {
    gameId = paidIdOf(game, test.info().project.name);
    const change = createGame(gameId, title, { ...definition, module: { id: gameId, major: 1 } });
    stop = await startPaidServer(gameId);
    await publish(change());
    hide = () => publish(change({ state: "hidden" }));
  });
  test.afterAll(async () => {
    await stop();
    await hide();
  });
  return () => gameId;
}

/** A new player pays the stake and gets the frame of the game. */
export async function payStake(page: Page, gameId: string, title: string): Promise<FrameLocator> {
  await registerPlayer(page);
  return payAgain(page, gameId, title);
}

/** The signed-in player pays a stake on the page of the game. */
export async function payAgain(page: Page, gameId: string, title: string): Promise<FrameLocator> {
  await open(page, `/games/${gameId}`);
  await page.getByRole("radio", { name: `${STAKE} beads`, exact: true }).check();
  await page.getByRole("button", { name: "Play with this stake" }).click();
  return page.frameLocator(`iframe[title="${title}"]`);
}

/** Confirms on the platform what the game asked for. */
export async function confirm(page: Page, question: "try" | "attempt"): Promise<void> {
  const dialog = page.getByRole("dialog", {
    name: question === "try" ? "Buy another try?" : "Buy another attempt?",
  });
  const price = question === "try" ? CONTINUE : STAKE;
  const buy = dialog.getByRole("button", { name: `Buy for ${price}` });
  await expect(buy).not.toHaveAttribute("aria-disabled", "true");
  await buy.click();
  await expect(dialog).toHaveCount(0);
}

const main = (page: Page) => page.getByRole("main");

/** The platform has settled the session. Returns the payout. */
export async function readPayout(page: Page): Promise<number> {
  const won = /Won(\d+) beads?/;
  await expect(main(page)).toContainText(won);
  return Number(won.exec((await main(page).textContent()) ?? "")?.[1]);
}

/** Two stakes, one continue, and what the first session paid. */
export async function expectBalance(page: Page, payout: number): Promise<void> {
  await open(page, "/wallet");
  const beads = new Intl.NumberFormat("en").format(BEADS - 2 * STAKE - CONTINUE + payout);
  await expect(page.getByRole("region", { name: "Your balance" })).toContainText(beads);
}
