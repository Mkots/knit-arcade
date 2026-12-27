import type { MemoryGridView } from "@knit-arcade/memory-grid-server/messages";
import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

import { MEMORY_GRID } from "../addresses.ts";
import {
  type Answers,
  type HostStandIn as AnyHostStandIn,
  type Mode,
  openInHost,
  type Preferences,
} from "../host-stand-in.ts";
import { START } from "./views.ts";

export { PREFERENCES } from "../host-stand-in.ts";

interface StandInOptions {
  readonly mode?: Mode;
  readonly preferences?: Preferences;
  readonly answers?: Answers;
  /** What the page does when the game is ready for an attempt. By default, a new one starts. */
  readonly onReady?: (host: HostStandIn) => Promise<void>;
}

/** The page of the platform around Memory Grid, with written answers. */
export interface HostStandIn extends AnyHostStandIn<MemoryGridView> {
  /** The numbers of the cards that the game asked to open. */
  readonly selections: () => readonly unknown[];
  readonly start: (view?: MemoryGridView) => Promise<void>;
}

function toMemoryGrid(host: AnyHostStandIn<MemoryGridView>): HostStandIn {
  return { ...host, selections: host.commands, start: (view = START) => host.start(view) };
}

/** Opens the game inside of a page that this test controls, and waits until it is ready. The rules are not played here, so every view is a written one. */
export async function openInStandIn(
  page: Page,
  { onReady, ...options }: StandInOptions = {},
): Promise<HostStandIn> {
  const prepared = Promise.withResolvers<undefined>();
  const host = await openInHost<MemoryGridView>(page, {
    title: "Memory Grid",
    origin: MEMORY_GRID,
    capabilities: ["play", "purchases", "progress", "preferences"],
    ...options,
    onReady: async (ready) => {
      await (onReady?.(toMemoryGrid(ready)) ?? ready.start(START));
      prepared.resolve(undefined);
    },
  });
  await prepared.promise;
  return toMemoryGrid(host);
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
