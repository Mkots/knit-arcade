import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";
import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

import { MEMORY_GRID } from "../addresses.ts";
import * as standIn from "../host-stand-in.ts";
import { START } from "./views.ts";

export { PREFERENCES } from "../host-stand-in.ts";
export type HostStandIn = standIn.GameHost<MemoryGridView>;

const GAME = {
  address: MEMORY_GRID,
  title: "Memory Grid",
  capabilities: ["play", "purchases", "progress", "preferences"],
  firstView: START,
} as const;

/** Memory Grid in a page that this test controls. */
export function openInStandIn(
  page: Page,
  options?: standIn.StandInOptions<MemoryGridView>,
): Promise<HostStandIn> {
  return standIn.openGame<MemoryGridView>(page, GAME, options);
}

/** The card with this number from 1 to 16. */
export function cardOf(game: FrameLocator, number: number): Locator {
  return game
    .getByRole("gridcell")
    .nth(number - 1)
    .getByRole("button");
}

export async function expectBoard(game: FrameLocator): Promise<void> {
  await expect(game.getByRole("grid", { name: "Cards" })).toBeVisible();
}

export const announcement = (game: FrameLocator): Locator => game.locator("output");
