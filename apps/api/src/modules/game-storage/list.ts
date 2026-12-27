import type { LOCALES, SavedGameList } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import type { GameTitles } from "./games.ts";

interface ListQuestion {
  readonly accountId: string;
  readonly locale: (typeof LOCALES)[number];
}

/** For which games a player has a document, newest first. The content stays where it is. */
// [impl:game-storage/fr-009#1]
export async function listDocuments(
  tx: Transaction,
  gameTitles: GameTitles,
  { accountId, locale }: ListQuestion,
): Promise<SavedGameList> {
  const rows = await tx
    .selectFrom("platform.saved_game")
    .select(["game_id", "saved_at", sql<number>`octet_length(content)`.as("size")])
    .where("account_id", "=", accountId)
    .where("saved_at", "is not", null)
    .orderBy("saved_at", "desc")
    .orderBy("game_id")
    .$narrowType<{ saved_at: Date }>()
    .execute();
  const titles = await gameTitles(
    tx,
    rows.map((row) => row.game_id),
  );
  return {
    savedGames: rows.map(({ game_id: gameId, saved_at: savedAt, size }) => ({
      gameId,
      title: titles.get(gameId)?.title[locale] ?? gameId,
      sizeBytes: size,
      savedAt: savedAt.toISOString(),
    })),
  };
}
