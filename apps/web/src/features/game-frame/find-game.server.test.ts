import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { GameAnswer } from "@knit-arcade/contracts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { PublicAnswer } from "../../public-copy.server.ts";
import { findGame } from "./find-game.server.ts";

const yarn = {
  id: "yarn",
  title: "Yarn",
  entryUrl: "https://games.example/yarn/",
  protocolVersions: [1],
  capabilities: [],
};

let directory: string;
let config: Parameters<typeof findGame>[1];
let answer: PublicAnswer<GameAnswer>;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "knit-manifests-"));
  answer = { status: "missing" };
  config = {
    gameManifestsFile: path.join(directory, "games.json"),
    trustedGameOrigins: ["https://games.example"],
    gameServerUrl: "wss://play.example",
    askCatalog: () => Promise.resolve(answer),
  };
});

afterEach(async () => {
  await rm(directory, { recursive: true });
});

async function register(...manifests: unknown[]): Promise<void> {
  await writeFile(config.gameManifestsFile, JSON.stringify(manifests));
}

// [test:game-catalog/fr-019#1]
it("opens a game that is only in the file, also if it was registered after the last call", async () => {
  await register();
  expect(await findGame("yarn", config)).toEqual({ status: "unknown" });
  await register(yarn);
  expect(await findGame("yarn", config)).toEqual({
    status: "found",
    source: "file",
    manifest: yarn,
    trustedOrigins: ["https://games.example"],
    gameServerUrl: "wss://play.example",
  });
});

it("refuses an invalid manifest without affecting the others", async () => {
  await register("nonsense", { ...yarn, id: "knot", entryUrl: "http://games.example/" }, yarn);
  expect(await findGame("knot", config)).toEqual({ status: "invalid" });
  expect(await findGame("yarn", config)).toMatchObject({ status: "found" });
});

it.each([
  ["is missing", undefined],
  ["is no JSON", "["],
  ["is no list", "{}"],
])("reports to the log, and not to the visitor, that the list %s", async (_, content) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  if (content !== undefined) await writeFile(config.gameManifestsFile, content);
  expect(await findGame("yarn", config)).toEqual({ status: "unavailable" });
  expect(log).toHaveBeenCalledOnce();
  log.mockRestore();
});

const surroundings = {
  trustedOrigins: ["https://games.example"],
  gameServerUrl: "wss://play.example",
};

it("opens what the catalog offers, whatever the file says", async () => {
  await register(yarn);
  const manifest = { ...yarn, title: "Yarn of the catalog" } as const;
  for (const status of ["current", "outdated"] as const) {
    answer = { status, value: { status: "offered", game: offered(manifest) } };
    // oxlint-disable-next-line eslint/no-await-in-loop -- one answer after the other
    expect(await findGame("yarn", config)).toEqual({
      status: "found",
      source: "catalog",
      manifest,
      ...surroundings,
    });
  }
});

// [test:game-catalog/fr-019-hidden#1]
it("does not open a withdrawn game that is still in the file", async () => {
  await register(yarn);
  answer = {
    status: "current",
    value: { status: "withdrawn", game: { id: "yarn", title: "Yarn" } },
  };
  expect(await findGame("yarn", config)).toEqual({
    status: "withdrawn",
    title: "Yarn",
    ...surroundings,
  });
});

it("does not guess from the file while nobody knows what the catalog says", async () => {
  await register(yarn);
  answer = { status: "unavailable" };
  expect(await findGame("yarn", config)).toEqual({ status: "unavailable" });
});

function offered(
  manifest: Extract<GameAnswer, { status: "offered" }>["game"]["manifest"],
): Extract<GameAnswer, { status: "offered" }>["game"] {
  const picture = { url: "https://media.example/yarn.webp", width: 1200, height: 675, alt: "" };
  return {
    id: "yarn",
    version: 1,
    title: manifest.title,
    shortDescription: "Short",
    description: "Long",
    controls: "Keys",
    category: { id: "arcade", name: "Arcade" },
    cover: { landscape: picture, square: picture },
    screenshots: [],
    inputs: ["keyboard"],
    manifest,
    updatedAt: "2026-12-27T12:00:00.000Z",
  };
}
