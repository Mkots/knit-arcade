import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import type { Page } from "@playwright/test";

import {
  COUNTER,
  DATABASE_FILE,
  DUNGEON_RUN,
  MEMORY_GRID,
  METEOR_RUSH,
  SANDBOX,
  WEB,
} from "./addresses.ts";

const directory = new URL("../.registry/", import.meta.url);
const command = fileURLToPath(
  new URL("../../../apps/api/src/apply-definitions.ts", import.meta.url),
);

/** What decides about games, for the API and for the command that applies definitions. */
export const CATALOG_SETTINGS = {
  WEB_ORIGIN: WEB,
  TRUSTED_GAME_ORIGINS: [SANDBOX, COUNTER, MEMORY_GRID, METEOR_RUSH, DUNGEON_RUN].join(","),
  // Without pictures, unless a test answers with `showPictures`.
  MEDIA_PUBLIC_URL: `${SANDBOX}/media`,
};

/** The command runs in the process of the tests, which does not start the database. */
export async function rememberDatabase(url: string): Promise<void> {
  await mkdir(directory, { recursive: true });
  await writeFile(DATABASE_FILE, url);
}

/** The address has a password, so it does not stay in the directory of the repository. */
export async function forgetDatabase(): Promise<void> {
  await rm(DATABASE_FILE, { force: true });
}

interface Definition {
  readonly kind:
    | "game"
    | "game-category"
    | "item"
    | "banner"
    | "promotion"
    | "page"
    | "achievement";
  readonly id: string;
  readonly version: number;
  /** Null withdraws. */
  readonly document: object | null;
}

/** Publishes definitions with the command for development. It fails if one of them is refused. */
export async function publish(...definitions: Definition[]): Promise<void> {
  const file = new URL(`definitions-${randomUUID()}.json`, directory);
  await writeFile(file, JSON.stringify(definitions));
  const DATABASE_URL = await readFile(DATABASE_FILE, "utf8");
  await promisify(execFile)(process.execPath, [command, fileURLToPath(file)], {
    env: { DATABASE_URL, ...CATALOG_SETTINGS },
  });
  await rm(file);
}

const picture = {
  path: "public/cms/landscape.webp",
  width: 1200,
  height: 675,
  type: "image/webp",
  bytes: 1000,
  alt: { en: "A ball of yarn runs away" },
};

/** A game with one document of its own, whose version rises with each change. */
export function createGame(gameId: string, title: string, first: object = {}) {
  const id = randomUUID();
  let version = 0;
  return (change: object = {}): Definition => ({
    kind: "game",
    id,
    version: ++version,
    document: {
      gameId,
      title: { en: title },
      shortDescription: { en: `The short description of ${title}.` },
      description: { en: "A ball of yarn runs away.\n\nCatch it before the cat does." },
      controls: { en: "Move with the arrow keys." },
      categoryId: "arcade",
      position: 100,
      cover: {
        landscape: picture,
        square: { ...picture, path: "public/cms/square.webp", width: 600, height: 600, alt: null },
      },
      screenshots: [],
      entryUrl: `${SANDBOX}/`,
      protocolVersions: [1],
      capabilities: ["diagnostics"],
      module: { id: gameId, major: 1 },
      maxScore: 1000,
      minDurationSeconds: 0,
      inputs: ["keyboard", "touch"],
      state: "published",
      ...first,
      ...change,
    },
  });
}

const createCategory = (categoryId: string, name: string, position: number): Definition => ({
  kind: "game-category",
  id: randomUUID(),
  version: 1,
  document: { categoryId, name: { en: name }, position },
});

/** What every test finds in the catalog: two games in two categories, and one that was withdrawn. */
export async function publishSharedGames(): Promise<void> {
  const oldScarf = createGame("old-scarf", "Old Scarf");
  await publish(
    createCategory("arcade", "Arcade", 10),
    createCategory("puzzles", "Puzzles", 20),
    createCategory("empty", "Nothing yet", 5),
    createGame("yarn-chase", "Yarn Chase")({ position: 10, screenshots: [picture] }),
    createGame("button-pairs", "Button Pairs")({ position: 20, categoryId: "puzzles" }),
    oldScarf(),
    oldScarf({ state: "hidden" }),
  );
}

/** Answers with a drawing for every picture of the catalog. */
export async function showPictures(page: Page): Promise<void> {
  await page.route("**/media/public/cms/*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#a8324a"/></svg>',
    }),
  );
}
