import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, expect, it } from "vitest";

import type { WebConfig } from "../../config.server.ts";
import { findGame } from "./find-game.server.ts";

const yarn = {
  id: "yarn",
  title: "Yarn",
  entryUrl: "https://games.example/yarn/",
  protocolVersions: [1],
  capabilities: [],
};

let directory: string;
let config: WebConfig;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "knit-manifests-"));
  config = {
    apiUrl: "https://api.example",
    gameManifestsFile: path.join(directory, "games.json"),
    trustedGameOrigins: ["https://games.example"],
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
    manifest: yarn,
    trustedOrigins: ["https://games.example"],
  });
});

it("refuses an invalid manifest without affecting the others", async () => {
  await register("nonsense", { ...yarn, id: "knot", entryUrl: "http://games.example/" }, yarn);
  expect(await findGame("knot", config)).toEqual({ status: "invalid" });
  expect(await findGame("yarn", config)).toMatchObject({ status: "found" });
});
