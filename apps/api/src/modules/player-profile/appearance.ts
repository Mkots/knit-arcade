import {
  type Appearance,
  type Cosmetic,
  type ItemType,
  itemTypeSchema,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import { Refusal } from "../../refusal.ts";
import type { PlayerProfileOptions } from "./dependencies.ts";

/** What a player wears, by the place. */
type Worn = Readonly<Record<ItemType, string>>;

/** Stores all three places together, or nothing of them. Of two requests, the one that gets the account later wins. */
// [impl:player-profile/fr-002#1]
export async function storeAppearance(
  tx: Transaction,
  { accounts, items, clock }: Pick<PlayerProfileOptions, "accounts" | "items" | "clock">,
  { accountId, appearance }: { readonly accountId: string; readonly appearance: Appearance },
): Promise<void> {
  await accounts.requireActiveAccount(tx, accountId);
  await requireOwned(tx, items, accountId, {
    avatar: appearance.avatarId,
    frame: appearance.frameId,
    background: appearance.backgroundId,
  });
  await tx
    .updateTable("platform.player_profile")
    .set({
      avatar_item_id: appearance.avatarId,
      frame_item_id: appearance.frameId,
      background_item_id: appearance.backgroundId,
      updated_at: clock(),
    })
    .where("account_id", "=", accountId)
    .returning("account_id")
    .executeTakeFirstOrThrow();
}

/** Refuses with the first place that is wrong. An item that does not exist looks like one of somebody else. */
// [impl:player-profile/fr-003#1]
async function requireOwned(
  tx: Transaction,
  items: PlayerProfileOptions["items"],
  accountId: string,
  worn: Worn,
): Promise<void> {
  const known = await items.byId(tx, Object.values(worn));
  for (const place of itemTypeSchema.options) {
    const item = known.get(worn[place]);
    const details = { place };
    // They share the connection of the transaction.
    // oxlint-disable-next-line eslint/no-await-in-loop
    if (item === undefined || !(await items.owns(tx, accountId, item.id))) {
      throw new Refusal(409, "item_not_owned", "The player does not own this item", { details });
    }
    if (item.type !== place) {
      throw new Refusal(409, "item_type_mismatch", "The item does not fit this place", { details });
    }
  }
}

export async function readAppearance(tx: Database, accountId: string): Promise<Appearance> {
  return tx
    .selectFrom("platform.player_profile")
    .select([
      "avatar_item_id as avatarId",
      "frame_item_id as frameId",
      "background_item_id as backgroundId",
    ])
    .where("account_id", "=", accountId)
    .executeTakeFirstOrThrow();
}

/** An item as everybody may see it on a player. */
export function describeCosmetic(
  item: Parameters<PlayerProfileOptions["items"]["present"]>[0] | undefined,
  { present }: Pick<PlayerProfileOptions["items"], "present">,
  locale: string,
): Cosmetic | null {
  if (item === undefined) return null;
  const { name, picture } = present(item, locale);
  return { name, picture: { ...picture, alt: picture.alt ?? name } };
}
