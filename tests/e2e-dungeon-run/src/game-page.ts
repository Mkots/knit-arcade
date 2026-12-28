import { DUNGEON_RUN } from "@knit-arcade/browser/addresses";
import * as standIn from "@knit-arcade/browser/host-stand-in";
import type { View } from "@knit-arcade/dungeon-run-server/messages";
import { METHODS, type MethodResults } from "@knit-arcade/game-protocol";
import { expect, type Page } from "@playwright/test";

import { VIEW } from "./views.ts";

export { PREFERENCES } from "@knit-arcade/browser/host-stand-in";

export type Host = standIn.GameHost<View>;
type GamePageOptions = standIn.StandInOptions<View>;

const GAME = {
  address: DUNGEON_RUN,
  title: "Dungeon Run",
  capabilities: ["play", "purchases", "storage", "progress", "preferences"],
  /** A run in the middle of floor 3. */
  firstView: VIEW,
  hasStartScreen: true,
} as const;

const SAVED_AT = "2026-12-27T12:00:00.000Z";

export function saved(
  document: Record<string, unknown>,
  revision = 1,
): MethodResults["storage.load"] {
  return { revision, formatVersion: 1, document, savedAt: SAVED_AT };
}

/** A player who knows the tutorial. */
const JOURNAL = saved({ runs: 2, deepestFloor: 3, tutorialClosed: true, heroColour: "moss" });

/** Opens the game with its start screen. */
export async function openGame(page: Page, options: GamePageOptions = {}): Promise<Host> {
  const { answers, ...others } = options;
  const host = await standIn.openGame<View>(page, GAME, {
    ...others,
    answers: {
      "storage.load": () => JOURNAL,
      "storage.save": (payload) => {
        const { expectedRevision } = METHODS["storage.save"].payload.parse(payload);
        return { saved: true, revision: expectedRevision + 1, savedAt: SAVED_AT };
      },
      ...answers,
    },
  });
  await expect(host.game.getByRole("heading", { name: "Dungeon Run" })).toBeVisible();
  return host;
}

/** Opens the game and starts a run. */
export async function openRun(page: Page, options: GamePageOptions = {}): Promise<Host> {
  const host = await openGame(page, options);
  await startRun(host);
  return host;
}

export async function startRun({ game }: Host): Promise<void> {
  await game.getByRole("button", { name: "Start the run" }).click();
  await expect(game.getByRole("group", { name: "What the hero does" })).toBeVisible();
}

/** Takes everything away that a browser can draw a picture with. */
export const WITHOUT_PICTURES = `
  HTMLCanvasElement.prototype.getContext = () => null;
  delete window.OffscreenCanvas;
  Reflect.deleteProperty(Navigator.prototype, "gpu");
`;
