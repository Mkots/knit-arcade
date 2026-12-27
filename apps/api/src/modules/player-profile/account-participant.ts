import type { AccountParticipant } from "../identity/index.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";
import { exportStatistics } from "./statistics.ts";
import { exportHistory } from "./tournament-history.ts";

/** Every player has a complete appearance from the first moment, and loses everything of the profile with the account. */
export function createProfileParticipant({
  items,
}: {
  readonly items: Pick<PlayerProfileOptions["items"], "defaults" | "byId">;
}): AccountParticipant {
  return {
    name: "profile",
    // [impl:player-profile/fr-001#1]
    async accountCreated(tx, { accountId, registeredAt }) {
      const { avatar, frame, background } = items.defaults;
      await tx
        .insertInto("platform.player_profile")
        .values({
          account_id: accountId,
          avatar_item_id: avatar,
          frame_item_id: frame,
          background_item_id: background,
          updated_at: registeredAt,
        })
        .execute();
    },
    // [impl:player-profile/fr-016#1]
    async closeAccount(tx, accountId) {
      // Statistics and places go with it. Without this row, nothing about the player is stored any more.
      await tx.deleteFrom("platform.player_profile").where("account_id", "=", accountId).execute();
    },
    async exportAccount(tx, accountId) {
      const { updated_at: changedAt, ...worn } = await tx
        .selectFrom("platform.player_profile")
        .select([
          "avatar_item_id as avatar",
          "frame_item_id as frame",
          "background_item_id as background",
          "updated_at",
        ])
        .where("account_id", "=", accountId)
        .executeTakeFirstOrThrow();
      const known = await items.byId(tx, Object.values(worn));
      const nameOf = (itemId: string) => known.get(itemId)?.name ?? null;
      return {
        appearance: {
          avatar: nameOf(worn.avatar),
          frame: nameOf(worn.frame),
          background: nameOf(worn.background),
          changedAt: changedAt.toISOString(),
        },
        games: await exportStatistics(tx, accountId),
        tournaments: await exportHistory(tx, accountId),
      };
    },
  };
}
