import type { Cosmetic } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { describeCosmetic } from "./appearance.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";

export interface PublicPlayer {
  readonly nickname: string;
  readonly avatar: Cosmetic | null;
  readonly frame: Cosmetic | null;
}

/**
 * How at most 100 players look now, with three queries for all of them. Blocked and deleted ones are missing. The identifiers
 * stay inside of the Platform API.
 */
// [impl:player-profile/fr-017#1]
export async function readPublicPlayers(
  tx: Transaction,
  { accounts, items }: Pick<PlayerProfileOptions, "accounts" | "items">,
  { accountIds, locale }: { readonly accountIds: readonly string[]; readonly locale: string },
): Promise<ReadonlyMap<string, PublicPlayer>> {
  const shown = await accounts.publicAccounts(tx, { accountIds });
  if (shown.length === 0) return new Map();
  const profiles = await tx
    .selectFrom("platform.player_profile")
    .select(["account_id", "avatar_item_id as avatar", "frame_item_id as frame"])
    .where(
      "account_id",
      "in",
      shown.map(({ accountId }) => accountId),
    )
    .execute();
  const worn = new Map(profiles.map(({ account_id: id, ...look }) => [id, look]));
  const known = await items.byId(tx, [
    ...new Set(profiles.flatMap(({ avatar, frame }) => [avatar, frame])),
  ]);
  const describe = (itemId: string | undefined) =>
    describeCosmetic(itemId === undefined ? undefined : known.get(itemId), items, locale);
  return new Map(
    shown.map(({ accountId, nickname }) => {
      const look = worn.get(accountId);
      return [
        accountId,
        { nickname, avatar: describe(look?.avatar), frame: describe(look?.frame) },
      ];
    }),
  );
}
