import type { EventPayloads } from "@knit-arcade/game-protocol";
import {
  type MeteorCommand,
  meteorCommandSchema,
  type MeteorView,
} from "@knit-arcade/meteor-rush-server/messages";
import type { Locator, FrameLocator, Page } from "@playwright/test";

import { METEOR_RUSH } from "../addresses.ts";
import * as standIn from "../host-stand-in.ts";

/** The first state of a run. */
export const START: MeteorView = {
  step: 0,
  steps: 2400,
  lives: 3,
  score: 0,
  reachable: 2400,
  isProtected: false,
  ship: { x: 180 },
  meteors: [],
  stars: [],
  hits: 0,
  collected: 0,
};

const GAME = {
  address: METEOR_RUSH,
  title: "Meteor Rush",
  capabilities: ["play", "purchases", "preferences"],
  firstView: START,
} as const;

export const PREFERENCES: EventPayloads["preferences.changed"] = {
  ...standIn.PREFERENCES,
  theme: "dark",
};

/** Meteor Rush in a page that this test controls. Its rules do not run, so every view is a written one. */
export async function openInStandIn(page: Page, options: standIn.StandInOptions<MeteorView> = {}) {
  const host = await standIn.openGame<MeteorView>(page, GAME, {
    preferences: PREFERENCES,
    ...options,
  });
  return {
    ...host,
    /** Shows a state that differs from the first one in these fields. */
    show: (fields: Partial<MeteorView>): Promise<void> => host.show({ ...START, ...fields }),
    commands: (): MeteorCommand[] =>
      host.commands().map((command) => meteorCommandSchema.parse(command)),
    count: (method: string): number =>
      host.requests.filter((request) => request.method === method).length,
  };
}

export type StandIn = Awaited<ReturnType<typeof openInStandIn>>;

export const fieldOf = (game: FrameLocator): Locator => game.locator(".field");
export const announcement = (game: FrameLocator): Locator => game.locator("output");
