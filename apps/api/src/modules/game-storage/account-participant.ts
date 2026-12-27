import type { AccountParticipant } from "../identity/index.ts";
import { describeDocument } from "./load.ts";

/** Saved games are exported and deleted together with their account. */
// [impl:game-storage/fr-011#1]
export const savedGamesParticipant: AccountParticipant = {
  name: "savedGames",
  closeAccount: async (tx, accountId) => {
    // Every save locks the account first, and finds it closed afterwards.
    await tx.deleteFrom("platform.saved_game").where("account_id", "=", accountId).execute();
  },
  exportAccount: async (tx, accountId) => {
    const rows = await tx
      .selectFrom("platform.saved_game")
      .select(["game_id", "revision", "format_version", "content", "saved_at"])
      .where("account_id", "=", accountId)
      .where("content", "is not", null)
      .orderBy("game_id")
      .execute();
    return rows.map((row) => {
      const { revision, format_version: formatVersion, content, saved_at: savedAt } = row;
      const saved = describeDocument({ revision, formatVersion, content, savedAt });
      return Object.assign(saved, { gameId: row.game_id });
    });
  },
};
