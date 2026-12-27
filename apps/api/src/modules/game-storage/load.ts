import type { Transaction } from "@knit-arcade/database";
import type { SavedDocument } from "@knit-arcade/game-protocol";
import { z } from "zod";

interface StoredDocument {
  /** 0 if there never was a document. */
  readonly revision: number;
  readonly formatVersion: number | null;
  readonly content: string | null;
  readonly savedAt: Date | null;
}

const NOTHING: StoredDocument = {
  revision: 0,
  formatVersion: null,
  content: null,
  savedAt: null,
};

const documentSchema = z.record(z.string(), z.unknown());

/** The only way to a document, which always names the account and the game that it belongs to. */
// [impl:game-storage/fr-001#1]
export async function readStored(
  tx: Transaction,
  accountId: string,
  gameId: string,
): Promise<StoredDocument> {
  const row = await tx
    .selectFrom("platform.saved_game")
    .select(["revision", "format_version", "content", "saved_at"])
    .where("account_id", "=", accountId)
    .where("game_id", "=", gameId)
    .executeTakeFirst();
  if (row === undefined) return NOTHING;
  return {
    revision: row.revision,
    formatVersion: row.format_version,
    content: row.content,
    savedAt: row.saved_at,
  };
}

/** A document as a game loads it. After a deletion, and before the first save, only the revision is left. */
// [impl:game-storage/fr-002#1]
export function describeDocument(stored: StoredDocument): SavedDocument {
  const { revision, formatVersion, content, savedAt } = stored;
  if (formatVersion === null || content === null || savedAt === null) {
    return { revision, formatVersion: null, document: null, savedAt: null };
  }
  const document = documentSchema.parse(JSON.parse(content));
  return { revision, formatVersion, document, savedAt: savedAt.toISOString() };
}
