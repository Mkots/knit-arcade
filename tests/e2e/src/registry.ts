import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { gameManifestSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import { COUNTER, DUNGEON_RUN, MEMORY_GRID, METEOR_RUSH, SANDBOX, WEB } from "./addresses.ts";

const directory = new URL("../.registry/", import.meta.url);
const file = new URL("games.json", directory);

/** The file that the platform reads its games from. */
export const REGISTRY_FILE = fileURLToPath(file);

const sandbox = {
  id: "sandbox",
  title: "Game Sandbox",
  entryUrl: `${SANDBOX}/`,
  protocolVersions: [1],
  capabilities: ["diagnostics"],
};

/** The sandbox with every capability. */
export const PLAYABLE = "playable";

const INITIAL_ENTRIES: readonly unknown[] = [
  sandbox,
  {
    ...sandbox,
    id: PLAYABLE,
    capabilities: ["diagnostics", "play", "purchases", "storage", "progress", "preferences"],
  },
  {
    id: "counter",
    title: "Counter",
    entryUrl: `${COUNTER}/`,
    protocolVersions: [1],
    capabilities: ["play"],
  },
  {
    id: "memory-grid",
    title: "Memory Grid",
    entryUrl: `${MEMORY_GRID}/`,
    protocolVersions: [1],
    capabilities: ["play", "purchases", "progress", "preferences"],
  },
  {
    id: "meteor-rush",
    title: "Meteor Rush",
    entryUrl: `${METEOR_RUSH}/`,
    protocolVersions: [1],
    capabilities: ["play", "purchases", "preferences"],
  },
  {
    id: "dungeon-run",
    title: "Dungeon Run",
    entryUrl: `${DUNGEON_RUN}/`,
    protocolVersions: [1],
    capabilities: ["play", "purchases", "storage", "progress", "preferences"],
  },
  { id: "incomplete", title: "A manifest without an address" },
  { ...sandbox, id: "stranger", entryUrl: "http://localhost:4999/" },
  { ...sandbox, id: "futuristic", protocolVersions: [99] },
  { ...sandbox, id: "insider", entryUrl: `${WEB}/` },
];

export async function resetRegistry(): Promise<void> {
  await mkdir(directory, { recursive: true });
  await writeEntries(INITIAL_ENTRIES);
}

/** Takes the list away, as a mistake of an operator would. */
export async function removeRegistry(): Promise<void> {
  await rm(file);
}

/** Registers the sandbox under another identifier, as an operator would. */
export async function registerGame(id: string): Promise<void> {
  const entries = z.array(z.unknown()).parse(JSON.parse(await readFile(file, "utf8")));
  await writeEntries([...entries, gameManifestSchema.parse({ ...sandbox, id })]);
}

/** Replaces the file at once, so that the platform never reads half of it. */
async function writeEntries(entries: readonly unknown[]): Promise<void> {
  const draft = new URL("games.draft.json", directory);
  await writeFile(draft, JSON.stringify(entries));
  await rename(draft, file);
}
