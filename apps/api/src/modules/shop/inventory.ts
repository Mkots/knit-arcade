import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

import { type AcceptedItem, ITEM_COLUMNS, readItem } from "./items.ts";

interface OwnedItem {
  readonly item: AcceptedItem;
  /** Null for the starter set, which every player has from the beginning. */
  readonly acquiredAt: Date | null;
  readonly source: "purchase" | "level" | "starter";
}

/**
 * Everything that a player owns, by type, the newest first and the starter set last. Whether an item is still for sale is not
 * asked, so an owned item stays.
 */
// [impl:shop/fr-013#1]
export async function ownedItems(tx: Database, accountId: string): Promise<OwnedItem[]> {
  const rows = await tx
    .selectFrom("platform.item as item")
    .leftJoin("platform.owned_item as owned", (join) =>
      join.onRef("owned.item_id", "=", "item.id").on("owned.account_id", "=", accountId),
    )
    .select([...ITEM_COLUMNS, "owned.acquired_at", "owned.source"])
    .where((query) =>
      query.or([query("owned.item_id", "is not", null), query("item.origin", "=", "starter")]),
    )
    .orderBy(sql`array_position(array['avatar', 'frame', 'background'], item.type)`)
    .orderBy("owned.acquired_at", (order) => order.desc().nullsLast())
    .orderBy("item.id")
    .execute();
  return rows.map((row) => ({
    item: readItem(row),
    acquiredAt: row.acquired_at,
    source: row.source === null ? "starter" : row.source === "purchase" ? "purchase" : "level",
  }));
}

/** Whether a player may use an item, be it their own or one of the starter set. */
export async function ownsItem(tx: Database, accountId: string, itemId: string): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.item as item")
    .select("item.id")
    .where("item.id", "=", itemId)
    .where((query) =>
      query.or([
        query("item.origin", "=", "starter"),
        query.exists(
          query
            .selectFrom("platform.owned_item as owned")
            .select("owned.item_id")
            .whereRef("owned.item_id", "=", "item.id")
            .where("owned.account_id", "=", accountId),
        ),
      ]),
    )
    .executeTakeFirst();
  return row !== undefined;
}
