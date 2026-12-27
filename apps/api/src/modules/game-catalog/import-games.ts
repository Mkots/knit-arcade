import { gameDocumentSchema } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { type GameManifest, gameManifestSchema } from "@knit-arcade/game-protocol";
import { z } from "zod";

/** The catalog is stricter about identifiers than the file, and no definition could ever take the place of another one. */
const importedSchema = gameManifestSchema.extend({ id: gameDocumentSchema.shape.gameId });
const identifiedSchema = z.looseObject({ id: z.string() });

type Imported =
  | { readonly status: "imported" }
  /** The catalog has the game already, from an import or from a definition. */
  | { readonly status: "unchanged" }
  /** The file does not have the game. */
  | { readonly status: "unknown" }
  | { readonly status: "invalid"; readonly problem: string };

interface ImportOptions {
  readonly database: Database;
  readonly clock: () => Date;
}

/** Takes one game of the file into the catalog, where it stays hidden until a definition takes its place. */
// [impl:game-catalog/fr-020#1]
export async function importGame(
  { database, clock }: ImportOptions,
  entries: readonly unknown[],
  gameId: string,
): Promise<Imported> {
  // The first one, like the page that opens a game from the file.
  const entry = entries.find(
    (candidate) => identifiedSchema.safeParse(candidate).data?.id === gameId,
  );
  if (entry === undefined) return { status: "unknown" };
  const manifest = importedSchema.safeParse(entry);
  if (!manifest.success) return { status: "invalid", problem: z.prettifyError(manifest.error) };
  const isNew = await insertGame(database, manifest.data, clock());
  return { status: isNew ? "imported" : "unchanged" };
}

async function insertGame(database: Database, manifest: GameManifest, at: Date): Promise<boolean> {
  const row = await database
    .insertInto("platform.game")
    .values({
      id: manifest.id,
      version: 0,
      state: "hidden",
      position: 0,
      imported_manifest: JSON.stringify(manifest),
      accepted_at: at,
    })
    .onConflict((conflict) => conflict.column("id").doNothing())
    .returning("id")
    .executeTakeFirst();
  return row !== undefined;
}
