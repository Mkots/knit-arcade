import { type GameDocument, gameDocumentSchema } from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import type { GameManifest } from "@knit-arcade/game-protocol";

import { type GameOrigins, isOffered, isTrusted } from "./offered.ts";

/** The rules of a game on the Game Server, and what its results can be at most. */
type GameRules = Pick<GameDocument, "module" | "maxScore" | "minDurationSeconds">;

export type PlayableGame =
  | ({ readonly status: "playable"; readonly gameId: string; readonly version: number } & GameRules)
  | { readonly status: "not_playable" };

/** An accepted version, as a session that started with it needs it. */
export type GameVersion = GameRules & { readonly manifest: GameManifest };

/**
 * Tells whether a paid session may start, and keeps the answer true until the transaction ends. A definition that withdraws
 * the game waits meanwhile. The other way round, this waits for the definition and then sees its state.
 */
// [impl:game-catalog/fr-007#1]
export async function requirePlayableGame(
  tx: Transaction,
  gameId: string,
  origins: GameOrigins,
): Promise<PlayableGame> {
  const row = await tx
    .selectFrom("platform.game")
    .select(["version", "state", "definition"])
    .where("id", "=", gameId)
    .where("state", "=", "published")
    .forShare()
    .executeTakeFirst();
  if (row === undefined) return { status: "not_playable" };
  const document = gameDocumentSchema.parse(row.definition);
  if (!isOffered(row.state, document.entryUrl, origins)) return { status: "not_playable" };
  return { status: "playable", gameId, version: row.version, ...readRules(document) };
}

/** What a session started with, whatever happened to the game since. Nothing if its origin is not trusted any more. */
export async function readGameVersion(
  database: Database,
  { gameId, version }: { readonly gameId: string; readonly version: number },
  origins: GameOrigins,
): Promise<GameVersion | undefined> {
  const row = await database
    .selectFrom("platform.game_version")
    .select("definition")
    .where("game_id", "=", gameId)
    .where("version", "=", version)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const document = gameDocumentSchema.parse(row.definition);
  if (!isTrusted(document.entryUrl, origins)) return undefined;
  return { manifest: toManifest(document), ...readRules(document) };
}

/** What a page needs to open the frame of the game. */
export function toManifest(
  document: GameDocument,
  locale: keyof GameDocument["title"] = "en",
): GameManifest {
  const { gameId, title, entryUrl, protocolVersions, capabilities } = document;
  return { id: gameId, title: title[locale], entryUrl, protocolVersions, capabilities };
}

function readRules({ module, maxScore, minDurationSeconds }: GameDocument): GameRules {
  return { module, maxScore, minDurationSeconds };
}
