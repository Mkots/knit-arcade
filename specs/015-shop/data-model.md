# Data Model: Shop

All tables are in the schema `platform`. The module `shop` alone reads and writes them. Identifiers of accounts and of ledger transactions have no foreign key, because their tables belong to other modules.

## item

What is in force for each item. A row is never deleted. Versions and the accepted documents are kept by content-management.

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` | Primary key. Identifier of the document, or a fixed one for items of the platform |
| `type` | `text` | `avatar`, `frame`, `background` (check) |
| `rarity` | `text` | `common`, `rare`, `epic` (check) |
| `origin` | `text` | `shop`, `level`, `starter` (check) |
| `is_default` | `boolean` | Only true for the origin `starter` (check). Unique for each type where true |
| `state` | `text` | `published`, `withdrawn` (check). `starter` is always `published` (check) |
| `name`, `description` | `jsonb` | Text for each language, `en` always. The order by name uses `en` |
| `picture` | `jsonb` | `path`, `width`, `height`, `type`, `bytes`, `alt` as accepted, in the shared form of definitions |
| `sale_starts_at` | `timestamptz` | Not null exactly for the origin `shop` (check) |
| `sale_ends_at` | `timestamptz` | Null, or after `sale_starts_at` (check) |
| `accepted_at` | `timestamptz` | Not null |

Index `(sale_starts_at desc)` where the origin is `shop` and the state is `published`.

**Transitions**: `published` ↔ `withdrawn`, each by an accepted version. A withdrawn row keeps its last texts and picture, because owners still see them.

**For sale at the instant t**: origin `shop`, state `published`, `sale_starts_at <= t`, and `sale_ends_at` null or `> t`.

## owned_item

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | |
| `item_id` | `uuid` | References `item` |
| `acquired_at` | `timestamptz` | Not null |
| `source` | `text` | `purchase` or `level` (check). Another source needs a migration |
| `operation_id` | `uuid` | The `Idempotency-Key`. Not null exactly for `purchase` |
| `price_stitches` | `integer` | `> 0`. Not null exactly for `purchase` |
| `balance_after` | `integer` | `>= 0`. Not null exactly for `purchase`. Part of the answer to a repetition |
| `ledger_transaction_id` | `uuid` | Not null exactly for `purchase` |

Primary key `(account_id, item_id)`: this is what makes an item unique for a player. Unique `(account_id, operation_id)`: each purchase once. Starter items have no rows.

## item_grant

The outcome of each grant, so that a repetition finds it.

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | |
| `source` | `text` | `level` (check) |
| `source_key` | `text` | From daily-rewards, such as `level:2026-12:5:0`. 1 to 140 characters |
| `item_id` | `uuid` | References `item` |
| `outcome` | `text` | `granted` or `compensated` (check) |
| `ledger_transaction_id` | `uuid` | Not null exactly for `compensated` |
| `granted_at` | `timestamptz` | Not null |

Primary key `(account_id, source, source_key)`.

## Operation keys in the ledger

| Effect | Kind | Key | Postings in stitches |
|---|---|---|---|
| Purchase | `shop_purchase` | `shop:<accountId>:<operationId>` | Player −price, sink +price |
| Compensation | `item_compensation` | `item:<accountId>:<source>:<sourceKey>` | Issuance −500, player +500 |

The reference of both is the item, so that the history of the wallet can name it.

## Items that come with the platform

The module passes them as `shipped` definitions of the kind `item`. Each one that is missing becomes version 1 when the Platform API starts, and content-management takes them over from there. Their identifiers are `00000000-0000-7000-8015-` and the number with 12 digits. Origin `starter` and the mark for the default can only come this way. The picture of each has the path `items/<name>.webp`, and its size in pixels and `bytes` are those of the file in the web application.

| Number | Name | Type | Rarity | Origin |
|---|---|---|---|---|
| 1 | Button Fox | avatar | common | starter, default |
| 2 | Woolly Owl | avatar | common | starter |
| 3 | Thimble Mouse | avatar | common | starter |
| 4 | Plain Hem | frame | common | starter, default |
| 5 | Linen Room | background | common | starter, default |
| 6 | Bobbin Hedgehog | avatar | common | level |
| 7 | Running Stitch | frame | common | level |
| 8 | Yarn Basket | background | common | level |
| 9 | Patchwork Cat | avatar | common | level |
| 10 | Cable Knit | frame | rare | level |
| 11 | Button Shelf | background | rare | level |
| 12 | Felt Badger | avatar | rare | level |
| 13 | Moss Stitch | frame | rare | level |
| 14 | Lantern Loom | background | rare | level |
| 15 | Crochet Dragon | avatar | epic | level |
| 16 | Golden Thread | frame | epic | level |
| 17 | Night Quilt | background | epic | level |

Numbers 6 to 17 fit the levels 5, 10, 15 up to 60 in this order. Progression decides that.

## Retention, export and deletion

`item` stays forever. `owned_item` and `item_grant` stay as long as the account. The export has each owned item with name, day, source and price paid, and each compensation with item and day. The deletion of an account removes both
kinds of rows in its transaction. The ledger keeps its entries, as the wallet defines.
