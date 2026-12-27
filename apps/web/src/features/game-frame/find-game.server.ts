import { readFile } from "node:fs/promises";

import type { GameAnswer } from "@knit-arcade/contracts";
import { type GameManifest, gameManifestSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import type { WebConfig } from "../../config.server.ts";
import type { PublicAnswer } from "../../public-copy.server.ts";

/** What a frame needs beside its game. */
interface Surroundings {
  readonly trustedOrigins: readonly string[];
  readonly gameServerUrl: string;
}

type FoundGame =
  | ({
      readonly status: "found";
      /** Where the game is registered. Without a choice of the visitor, a game of the file opens as a demo. */
      readonly source: "catalog" | "file";
      readonly manifest: GameManifest;
    } & Surroundings)
  /** Nobody can start it any more, but an open session of it goes on. */
  | ({ readonly status: "withdrawn"; readonly title: string } & Surroundings)
  | { readonly status: "invalid" }
  | { readonly status: "unknown" }
  | { readonly status: "unavailable" };

const identifiedSchema = z.looseObject({ id: z.string() });

interface GameSources extends Pick<
  WebConfig,
  "gameManifestsFile" | "trustedGameOrigins" | "gameServerUrl"
> {
  readonly askCatalog: (id: string) => Promise<PublicAnswer<GameAnswer>>;
}

/** Asks the catalog first. The file has no effect on a game that was ever published there. */
// [impl:game-catalog/fr-019#1]
export async function findGame(id: string, sources: GameSources): Promise<FoundGame> {
  const answer = await sources.askCatalog(id);
  if (answer.status === "unavailable") return { status: "unavailable" };
  if (answer.status === "missing") return findInFile(id, sources);

  const surroundings = {
    trustedOrigins: sources.trustedGameOrigins,
    gameServerUrl: sources.gameServerUrl,
  };
  const { value } = answer;
  if (value.status === "withdrawn") {
    return { status: "withdrawn", title: value.game.title, ...surroundings };
  }
  return { status: "found", source: "catalog", manifest: value.game.manifest, ...surroundings };
}

/** Reads the manifests again for each call, so a new game needs no restart. */
// [impl:engineering-foundation/fr-019#1]
async function findInFile(id: string, config: Omit<GameSources, "askCatalog">): Promise<FoundGame> {
  const entries = await readEntries(config.gameManifestsFile);
  if (entries === undefined) return { status: "unavailable" };
  const entry = entries.find((candidate) => identifiedSchema.safeParse(candidate).data?.id === id);
  if (entry === undefined) return { status: "unknown" };

  // One invalid entry does not affect the other games.
  const manifest = gameManifestSchema.safeParse(entry);
  if (!manifest.success) return { status: "invalid" };
  return {
    status: "found",
    source: "file",
    manifest: manifest.data,
    trustedOrigins: config.trustedGameOrigins,
    gameServerUrl: config.gameServerUrl,
  };
}

async function readEntries(file: string): Promise<unknown[] | undefined> {
  try {
    return z.array(z.unknown()).parse(JSON.parse(await readFile(file, "utf8")));
  } catch (error) {
    // The reason names a path of the server, so visitors do not get it.
    console.error("The list of games cannot be read", error);
    return undefined;
  }
}
