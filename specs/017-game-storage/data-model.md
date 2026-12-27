# Data Model: Game storage

One table in the schema `platform`. Only the module `game-storage` reads and writes it.

## `saved_game`

| Column | Type | Rule |
|---|---|---|
| `account_id` | `uuid` | Not null, references `account` |
| `game_id` | `text` | Not null. Identifier of the catalog, without a foreign key, because another module owns that table |
| `revision` | `integer` | Not null, at least 1 |
| `format_version` | `integer` | 1 to 1 000 000, null after a deletion |
| `content` | `text` | The document as compact JSON, at most 65 536 bytes (`octet_length`), null after a deletion |
| `saved_at` | `timestamptz` | Instant of the last save by the clock of the Platform API, null after a deletion |

- **Primary key**: (`account_id`, `game_id`). It is the only index, and it also serves the list of an account.
- **Check**: `format_version`, `content` and `saved_at` are all null or all set.
- The content is `text` and not `jsonb`. The database never looks into it, the comparison for a repeated save is exact, and every valid JSON text can be stored, also with the escape `\u0000`.
- The size in the list is `octet_length(content)`. It is not stored.

## States

| From | Event | To |
|---|---|---|
| No row | Save with expected revision 0 | Document, revision 1 |
| Document, revision n | Save with expected revision n | Document, revision n + 1 |
| Document, revision n | Repeated save with expected revision n − 1 and equal content | Unchanged |
| Document, revision n | Deletion by the player | Deleted, revision n + 1 |
| Deleted, revision n | Save with expected revision n, any format version | Document, revision n + 1 |
| Deleted, revision n | Deletion | Unchanged |
| Any | Deletion of the account | No row |

## Retention

A document stays until the player or the account is deleted, also after its game was retired. The row of a deleted document has no content and stays with the account. Backups contain deleted content until their retention ends.

**Export**: for each document `gameId`, `formatVersion`, `revision`, `savedAt` and `document`. Rows without a document are left out.

## Size

At most 65 536 bytes for each player and game. PostgreSQL stores large values outside of the row and compresses them. 10 000 players with three full documents need less than 2 GB.
