# Data Model: Lobby, Banners, Targeting, Editorial Pages and Search Engines

Schema `platform`. Only the module `content` reads and writes these tables. Nothing here has a value for a player, and nothing is in Valkey.

## `content_entry`

The version in force of each banner, promo tile and page. Drafts and earlier versions are in the CMS.

| Column | Type | Rule |
|---|---|---|
| `kind` | text | `banner`, `promotion` or `page`. Primary key together with `id` |
| `id` | uuid | Identifier of the document in the CMS |
| `version` | integer | The accepted version. The order of versions is checked and kept by content-management |
| `state` | text | `published` or `withdrawn` |
| `document` | jsonb | As accepted, kept after a withdrawal, see [the documents](contracts/definitions.md) |
| `slug` | text, null | Set exactly for a page. Never changes |
| `starts_at`, `ends_at` | timestamptz, null | Copied from the document. `starts_at < ends_at`. Null for a page |
| `published_by` | uuid, null | Administrator of the last change, null for content that the platform ships with. The name is in the audit of the feature content-management |
| `first_published_at`, `updated_at` | timestamptz | From the clock of the Platform API |

- **Unique**: `(slug)` where `kind = 'page' and state = 'published'`. This decides between two pages that are published at the same time.
- **Index**: `(kind, ends_at)` where `state = 'published'`.

| From | Event | To |
|---|---|---|
| none | accepted publication | `published` |
| `published` | accepted publication | `published`, with the new document |
| `published` | accepted withdrawal, where the document is null | `withdrawn` |
| `withdrawn` | accepted publication, and the slug is free | `published` |

Rows are never deleted, because the fixed slug depends on them. They are few: one for each document.

## `content_preview`

| Column | Type | Rule |
|---|---|---|
| `token_hash` | bytea | Primary key. SHA-256 of a random token of 256 bits. The token itself is not stored |
| `kind`, `document_id`, `version` | text, uuid, integer | What is previewed |
| `document` | jsonb | Checked by the same rules as a publication |
| `created_by` | uuid | Administrator |
| `expires_at` | timestamptz | 10 minutes after the creation |

**Index**: `(expires_at)`. An expired row is ignored at once, and deleted when the next preview is created and once an hour.

## Accounts and retention

Neither table has data of players. The deletion and the export of an account do not touch them, so the module is no `AccountParticipant`. Both tables are part of the daily backup of the platform.
