import type { GameDocument, Reason } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Applied, Definition } from "../administration/index.ts";
import { checkGame } from "./check-game.ts";
import type { GameOrigins } from "./offered.ts";
import { compareVersions, lockIdentifier } from "./versions.ts";

interface Surroundings {
  readonly clock: () => Date;
  readonly origins: GameOrigins;
}

/** Accepts a new version of a game as a whole, or says everything that is wrong with it and changes nothing. */
// [impl:game-catalog/fr-002#1]
export async function applyGame(
  tx: Transaction,
  definition: Definition<GameDocument>,
  { clock, origins }: Surroundings,
): Promise<Applied> {
  const { id: documentId, version, document } = definition;
  const { gameId } = document;
  await lockIdentifier(tx, "game", gameId);
  const rows = await tx
    .selectFrom("platform.game")
    .select(["id", "document_id", "version", "definition", "state", "first_published_at"])
    .where((where) => where.or([where("document_id", "=", documentId), where("id", "=", gameId)]))
    .orderBy("id")
    // Waits for each start of a paid session that has read the game.
    .forUpdate()
    .execute();
  const submitted = { field: "gameId", identifier: gameId, documentId, version, document };
  const comparison = compareVersions(rows, submitted);
  if (comparison.status !== "newer") return comparison;

  const { before } = comparison;
  const reasons = [
    ...comparison.reasons,
    ...checkState(before?.state, document.state),
    ...checkGame(document, { origins, categoryExists: await hasCategory(tx, document) }),
  ];
  if (reasons.length > 0) return { status: "refused", reasons };

  await storeGame(tx, definition, { at: clock(), firstPublishedAt: before?.first_published_at });
  return { status: "accepted" };
}

/** A retired game keeps its state for ever. Published and hidden can follow each other as often as somebody likes. */
// [impl:game-catalog/fr-006#1]
function checkState(before: string | undefined, after: GameDocument["state"]): Reason[] {
  if (before !== "retired" || after === "retired") return [];
  return [{ field: "state", code: "not_changeable", message: "The game is retired" }];
}

async function hasCategory(tx: Transaction, { categoryId }: GameDocument): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.game_category")
    .select("id")
    .where("id", "=", categoryId)
    .executeTakeFirst();
  return row !== undefined;
}

async function storeGame(
  tx: Transaction,
  { id: documentId, version, document, actor }: Definition<GameDocument>,
  {
    at,
    firstPublishedAt,
  }: { readonly at: Date; readonly firstPublishedAt: Date | null | undefined },
): Promise<void> {
  const { gameId, state, categoryId, position } = document;
  const accepted = {
    version,
    definition: JSON.stringify(document),
    accepted_at: at,
    accepted_by: actor?.administratorId ?? null,
  };
  const row = {
    ...accepted,
    document_id: documentId,
    state,
    category_id: categoryId,
    position,
    imported_manifest: null,
    first_published_at: firstPublishedAt ?? (state === "published" ? at : null),
  };
  await tx
    .insertInto("platform.game")
    .values({ id: gameId, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  await tx
    .insertInto("platform.game_version")
    .values({ game_id: gameId, ...accepted })
    .execute();
}
