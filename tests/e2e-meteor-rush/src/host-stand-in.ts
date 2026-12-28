import { METEOR_RUSH } from "@knit-arcade/browser/addresses";
import * as standIn from "@knit-arcade/browser/host-stand-in";
import type { EventPayloads } from "@knit-arcade/game-protocol";
import {
  type MeteorCommand,
  meteorCommandSchema,
  type MeteorView,
} from "@knit-arcade/meteor-rush-server/messages";
import type { Locator, FrameLocator, Page } from "@playwright/test";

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

export const DARK: EventPayloads["preferences.changed"] = {
  ...standIn.PREFERENCES,
  theme: "dark",
};

interface Options extends standIn.StandInOptions<MeteorView> {
  readonly isFocused?: boolean;
}

/** Meteor Rush in a page that this test controls. Its rules do not run, so every view is a written one. */
export async function openInStandIn(page: Page, { isFocused = true, ...options }: Options = {}) {
  const host = await standIn.openGame<MeteorView>(page, GAME, {
    preferences: DARK,
    ...options,
  });
  // As a click or the key Tab does it. Without the focus, no key reaches a frame.
  if (isFocused) await fieldOf(host.game).focus();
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

/** A state in the middle of a run, with a meteor, a star and one lost life. */
export const MIDDLE: Partial<MeteorView> = {
  step: 420,
  lives: 2,
  score: 310,
  reachable: 2250,
  hits: 1,
  collected: 2,
  meteors: [
    { id: 1, x: 67.5, y: 120 },
    { id: 2, x: 247.5, y: 420 },
  ],
  stars: [{ id: 3, x: 157.5, y: 300 }],
};

/** The state in which the last life was lost. */
export const LOST: Partial<MeteorView> = { ...MIDDLE, step: 900, lives: 0, hits: 3, score: 600 };

/** Stops the clock of the page, which has to be installed. From now on, only the test moves the time. */
export async function stopClock({ clock }: Page): Promise<void> {
  await clock.pauseAt(Date.now() + 3_600_000);
}
