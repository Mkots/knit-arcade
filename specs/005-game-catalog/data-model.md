# Data Model: Game Catalog

All tables are in the schema `platform` and belong to the module `game-catalog`. No data of players is here, so the module is no `AccountParticipant`, and a
deleted account changes nothing. Valkey is not used.

## `game`

One row for each identifier that was ever accepted or imported. Rows are never deleted.

| Column | Type | Rule |
|---|---|---|
| `id` | text | Primary key. `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, 2 to 40 characters |
| `document_id` | uuid, null | Document in the CMS. Unique. Null only for an imported game |
| `version` | integer | Version in force, from 1. 0 for an imported game |
| `state` | text | `published`, `hidden` or `retired` |
| `category_id` | text, null | References `game_category`. Null only with version 0 |
| `position` | integer | 0 to 9999 |
| `definition` | jsonb, null | The accepted document. Null only with version 0 |
| `imported_manifest` | jsonb, null | The manifest of an import. Cleared by the first definition |
| `first_published_at` | timestamptz, null | Set once, at the first acceptance as `published` |
| `accepted_at` | timestamptz | Acceptance of the version in force, or the import |
| `accepted_by` | uuid, null | Administrator from the proof of the CMS. Null for an import and for a definition applied by the command for development |

**Checks**: `version = 0` exactly if `document_id`, `category_id` and `definition` are null and `imported_manifest` is not. `version = 0` only with
`state = 'hidden'`. `state = 'published'` only with `first_published_at`.

**Index**: `(position, id)` where `state = 'published'`.

`offered` is not stored. It is `state = 'published'` and an origin of the address that is in `TRUSTED_GAME_ORIGINS` now.

## `game_version`

Every accepted version. A game session keeps the number of the version it started with, and gets address and rules from here.

| Column | Type | Rule |
|---|---|---|
| `game_id`, `version` | text, integer | Primary key. References `game` |
| `definition` | jsonb | The accepted document |
| `accepted_at` | timestamptz | |
| `accepted_by` | uuid, null | |

Rows are only added, never changed or removed. 100 games with 200 versions of 10 KB each are 200 MB at the very most.

## `game_category`

| Column | Type | Rule |
|---|---|---|
| `id` | text | Primary key. `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, 2 to 40 characters |
| `document_id` | uuid | Unique |
| `version` | integer | From 1 |
| `definition` | jsonb | The accepted document |
| `position` | integer | 0 to 9999 |
| `accepted_at`, `accepted_by` | timestamptz, uuid or null | |

Rows are never deleted.

## Definition documents

The content of `definition` is the document of the kinds `game` and `game-category`. Fields, limits and reasons are in the
[contract of definitions](contracts/definitions.md).

## States of a game

```mermaid
stateDiagram-v2
  [*] --> published
  [*] --> hidden: definition or import
  published --> hidden
  hidden --> published
  published --> retired
  hidden --> retired
  retired --> [*]
```

A first definition may also be `retired`, which only reserves the identifier. A new version may keep the state, also `retired`.
