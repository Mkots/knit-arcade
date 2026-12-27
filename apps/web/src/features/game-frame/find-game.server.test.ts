import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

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

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "knit-manifests-"));
  config = {
    gameManifestsFile: path.join(directory, "games.json"),
    trustedGameOrigins: ["https://games.example"],
    gameServerUrl: "wss://play.example",
  };
});

afterEach(async () => {
  await rm(directory, { recursive: true });
});

async function register(...manifests: unknown[]): Promise<void> {
  await writeFile(config.gameManifestsFile, JSON.stringify(manifests));
}

it("finds a game that was registered after the last call", async () => {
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
