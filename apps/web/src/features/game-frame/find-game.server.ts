import { readFile } from "node:fs/promises";

import { type GameManifest, gameManifestSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

import type { WebConfig } from "../../config.server.ts";

type FoundGame =
  | {
      readonly status: "found";
      readonly manifest: GameManifest;
      readonly trustedOrigins: readonly string[];
    }
  | { readonly status: "invalid" }
  | { readonly status: "unknown" };

const identifiedSchema = z.looseObject({ id: z.string() });

/** Reads the manifests again for each call, so a new game needs no restart. */
// [impl:engineering-foundation/fr-019#1]
export async function findGame(id: string, config: WebConfig): Promise<FoundGame> {
  const content: unknown = JSON.parse(await readFile(config.gameManifestsFile, "utf8"));
  const entry = z
    .array(z.unknown())
    .parse(content)
    .find((candidate) => identifiedSchema.safeParse(candidate).data?.id === id);
  if (entry === undefined) return { status: "unknown" };

  // One invalid entry does not affect the other games.
  const manifest = gameManifestSchema.safeParse(entry);
  if (!manifest.success) return { status: "invalid" };
  return { status: "found", manifest: manifest.data, trustedOrigins: config.trustedGameOrigins };
}
