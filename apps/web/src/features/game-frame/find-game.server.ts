import { readFile } from "node:fs/promises";

import { type GameManifest, gameManifestSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import type { WebConfig } from "../../config.server.ts";

type FoundGame =
  | {
      readonly status: "found";
      /** Where the game is registered. Without a choice of the visitor, a game of the file opens as a demo. */
      readonly source: "catalog" | "file";
      readonly manifest: GameManifest;
      readonly trustedOrigins: readonly string[];
      readonly gameServerUrl: string;
    }
  | { readonly status: "invalid" }
  | { readonly status: "unknown" }
  | { readonly status: "unavailable" };

const identifiedSchema = z.looseObject({ id: z.string() });

/** Reads the manifests again for each call, so a new game needs no restart. */
// [impl:engineering-foundation/fr-019#1]
export async function findGame(
  id: string,
  config: Pick<WebConfig, "gameManifestsFile" | "trustedGameOrigins" | "gameServerUrl">,
): Promise<FoundGame> {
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
