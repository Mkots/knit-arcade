# Data Model: Content Management and Administration

Two schemas in one database. The CMS has the role `knit_cms`, which can only use the schema `cms`. The Platform API cannot read `cms`.

## Schema `cms`

Payload creates these tables from its collections. Its own tables, for example for earlier versions and locks, are not listed. Identifiers are UUIDs.

### administrators

| Field | Type | Rule |
|---|---|---|
| `name` | text | 1 to 80 characters |
| `email` | text | Unique, compared without case |
| `roles` | references to `roles` | Several |
| `state` | `invited`, `active`, `deactivated` | |
| Fields of Payload | | Hash and salt of the password, wrong attempts, lock, sign-in sessions, token of the link |

States: `invited` → `active` when the password is set. `active` ↔ `deactivated`. A deactivation removes all sign-in sessions and the token. Nobody is deleted, except somebody
`invited` without an entry in the audit. Somebody who is reactivated and never set a password is `invited` again.

A link for a password gives everything that its person may do. So nobody can issue one for somebody with a permission that they lack themselves, and only an owner can change anything of an owner.
Payload would let everybody who is signed in change its records about open forms, so these are off for all collections. FR-008 protects against two saves instead.

### roles

| Field | Type | Rule |
|---|---|---|
| `name` | text | 1 to 40 characters, unique |
| `permissions` | list | From the [closed list](spec.md#permissions-and-start-roles) |
| `protected` | boolean | Only true for Owner, whose permissions are computed as all |

### Documents

One collection for each [kind](contracts/publications.md#kinds): `banners`, `promotions`, `pages`, `games`, `game-categories`, `level-tracks`, `achievements`, `quest-templates`, `calendars`, `items`,
`seasons`, `tournaments`, `settings`. The fields follow the schema of the owner. All have:

| Field | Type | Rule |
|---|---|---|
| `version` | integer | From 1. Raised by each save under the lock of the row |
| `savedBy` | reference to `administrators` | |

Payload keeps the latest 100 versions of each document. The one in force is always in `publications` as well.

### publications

| Field | Type | Rule |
|---|---|---|
| `kind`, `documentId`, `version` | text, UUID, integer | |
| `operation` | `publish`, `withdraw` | |
| `document` | JSON or null | What is sent. Fixed when the publication is created |
| `state` | see below | |
| `dueAt` | instant | Now, or the scheduled time |
| `administrator` | reference | Whose rights count |
| `attempts`, `nextAttemptAt` | integer, instant | `attempts` is 0 until it was sent for the first time |
| `verifyAt` | instant or null | When to ask next whether a failed one is in force. Null once this is known |
| `reasons` | JSON | Reasons of a refusal or a failure |
| `answeredAt` | instant | |
| `currentVersion` | integer or null | The version in force that the platform named with `outdated` or a conflict |

```text
scheduled ─┐
           ├→ sending → accepted
waiting ───┘      ├───→ refused
                  ├───→ outdated    (the platform said so)
                  └───→ failed      (scheduled ones only, 24 hours after dueAt) → accepted, if it is in force

scheduled → cancelled
scheduled → outdated                (never sent, and a newer version was accepted)
waiting → outdated                  (never sent, and a newer version was published)
scheduled, waiting → refused        (never sent, administrator inactive or without the permission)
```

A `failed` publication is compared with what is in force at `verifyAt`, again and again, because its answer may have been lost. A scheduled withdrawal takes the next version when it is scheduled.

An accepted publication with `operation` `withdraw` is shown as withdrawn. Taking over stores what is in force as an accepted publication, so that its version and its pictures are known here. At most one publication of a document is `sending`: unique index on (`kind`, `documentId`) where the state is
`sending`. Index on (`state`, `nextAttemptAt`).

### pictures

`path` (unique, `public/cms/<random UUID>/<random UUID>.<ending>`), `type`, `bytes`, `width`, `height`, `alt` (localized) or `decorative`, `uploadedBy`. The file never changes; another picture is another row.
The columns below `variants_small` describe the smaller version, and are empty without one.

A document refers to a row here. A picture that was taken over with a shipped item has no row: the document keeps its object with `path`, `width`, `height`, `type`, `bytes` and `alt` until another
picture is chosen. The latest accepted publication of a document that is not a withdrawal is never removed.

### audit_entries

`at`, `administrator` or null for a sign-in with an unknown address, `name`, `action`, `targetType`, `targetId`, `reason`, `result`, `details`. Actions: `sign-in`, `sign-out`, `administrator.*`, `role.*`,
`document.save`, `picture.upload`, `picture.delete`, `schedule.create`, `schedule.cancel`, `schedule.refuse`, `publication.refuse` for one that the CMS did not send because of a missing permission, and `command.refused` for a command that the CMS did not send because of a missing permission. An entry about a player has the account identifier as `targetId`, and
neither a reason nor a nickname or address. A refused sign-in has the result `unknown_address`, `not_active`, `locked` or `wrong_password`, and never the address.

## Schema `platform`

### definition

What is in force, for the order of versions. The modules store what they need in tables of their own.

| Column | Type | Rule |
|---|---|---|
| `kind`, `id` | text, uuid | Primary key |
| `version` | integer | `> 0` |
| `document` | jsonb null | Null after a withdrawal |
| `content_hash` | bytea | SHA-256 over the JSON with sorted keys |
| `accepted_at` | timestamptz | |
| `administrator_id`, `administrator_name` | uuid null, text null | Null for a shipped definition |

### part_switch

| Column | Type | Rule |
|---|---|---|
| `part` | text | Primary key, one of the five parts |
| `open` | boolean | A missing row means open |
| `changed_at`, `administrator_id`, `reason` | timestamptz, uuid, text | |

### admin_command

| Column | Type | Rule |
|---|---|---|
| `key` | uuid | Primary key, the `Idempotency-Key` |
| `administrator_id` | uuid | |
| `request_hash` | bytea | Method, path and body |
| `status`, `response` | integer, jsonb | The first answer |
| `created_at` | timestamptz | Index. Removed after 30 days |

### admin_audit_entry

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | Primary key, version 7 |
| `at` | timestamptz | |
| `administrator_id`, `administrator_name` | uuid, text | |
| `action`, `target_type`, `target_id` | text, text, text null | Actions of the [contract](contracts/admin-api.md#audit) |
| `reason` | text null | |
| `reason_erased_at` | timestamptz null | Set by the deletion of the account. `reason` is then null |
| `result` | text | `done` or a code |
| `details` | jsonb | Never an email address or a proof |

Indexes on (`at`, `id`), (`administrator_id`, `at`) and (`target_id`, `at`).

## Rules in the database

- A trigger on both audit tables refuses every change, and every deletion of an entry that is younger than 730 days. The only change it allows is in `admin_audit_entry`: `reason` becomes null,
  `reason_erased_at` is set, the keys `nickname` and `email` leave `details`, and everything else stays equal.
- `admin_audit_entry` has no reference to an account, because it outlives the account.

## Retention and deletion of an account

The module is an `AccountParticipant` of 003. In the transaction of the deletion it erases the reason in all rows of `admin_audit_entry` with `target_type` `player` and this `target_id`. It never refuses a deletion, does
nothing at the creation, and adds nothing to the export. The entries stay for 730 days with the account identifier, which leads to no person then. The forms say that a reason should not contain personal data.
`admin_command` keeps only a hash of the request and an answer without reason, nickname or address. Documents, publications and commands contain no data of players.
