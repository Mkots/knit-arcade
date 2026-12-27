import type { GameCategoryDocument } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { Applied, Definition } from "../administration/index.ts";
import { compareVersions, lockIdentifier } from "./versions.ts";

/** Accepts a new version of a category. None can be removed, so a game never loses its category. */
// [impl:game-catalog/fr-008#1]
export async function applyCategory(
  tx: Transaction,
  { id: documentId, version, document, actor }: Definition<GameCategoryDocument>,
  { clock }: { readonly clock: () => Date },
): Promise<Applied> {
  const { categoryId: id, position } = document;
  await lockIdentifier(tx, "game-category", id);
  const rows = await tx
    .selectFrom("platform.game_category")
    .select(["id", "document_id", "version", "definition"])
    .where((where) => where.or([where("document_id", "=", documentId), where("id", "=", id)]))
    .orderBy("id")
    .forUpdate()
    .execute();
  const submitted = { field: "categoryId", identifier: id, documentId, version, document };
  const comparison = compareVersions(rows, submitted);
  if (comparison.status !== "newer") return comparison;
  const { reasons } = comparison;
  if (reasons.length > 0) return { status: "refused", reasons };

  const row = {
    document_id: documentId,
    version,
    definition: JSON.stringify(document),
    position,
    accepted_at: clock(),
    accepted_by: actor?.administratorId ?? null,
  };
  await tx
    .insertInto("platform.game_category")
    .values({ id, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  return { status: "accepted" };
}
