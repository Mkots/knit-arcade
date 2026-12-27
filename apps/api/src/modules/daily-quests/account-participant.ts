import type { AccountParticipant } from "../identity/index.ts";
import { findQuests } from "./store.ts";

/** Exports and deletes the quests of a player. A new account needs nothing. */
// [impl:daily-quests/fr-020#1]
export const questsParticipant: AccountParticipant = {
  name: "quests",
  async closeAccount(tx, accountId) {
    // The quests go with their days.
    await tx.deleteFrom("platform.quest_day").where("account_id", "=", accountId).execute();
  },
  async exportAccount(tx, accountId) {
    const quests = await findQuests(tx, { accountId });
    return quests.map((quest) => ({
      day: quest.day,
      difficulty: quest.difficulty,
      kind: quest.kind,
      game: quest.gameId,
      reason: quest.reason,
      target: quest.target,
      progress: quest.progress,
      state: quest.state,
      completedAt: quest.completedAt?.toISOString() ?? null,
    }));
  },
};
