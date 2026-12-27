# Contract: Publications and Definitions

How the CMS brings content into force. The Platform API decides, and the CMS shows the answer. The requirements are in the
[specification](../spec.md). The schemas will be in `packages/contracts/src/publications.ts`.

> **State**: designed, not built.

| | |
|---|---|
| Sender → receiver | CMS → Platform API |
| Version | 1, in the path |
| Address | The internal listener of the Platform API. These paths do not exist on its public listener, where they answer 404 `not_found` |
| Rights | A [proof](#proof) with the permission of the [kind](#kinds) |
| Size | At most 256 KB for each request |
| Time limit, repetition | 5 seconds, then as in the [shared rules](../../../docs/design/contracts.md#shared-rules). Every request here can be repeated without harm |

## Kinds

| Kind | Path below `/internal/v1` | Permission to publish | Permission to edit | Can be withdrawn | Document defined by |
|---|---|---|---|---|---|
| `game`, `game-category` | `/definitions` | `catalog.publish` | `catalog.edit` | no, a game has states of its own | 005 |
| `level-track` | `/definitions` | `rewards.publish` | `rewards.edit` | no | 011 |
| `achievement` | `/definitions` | `rewards.publish` | `rewards.edit` | yes, for good | 012 |
| `quest-template` | `/definitions` | `rewards.publish` | `rewards.edit` | no, a kind of quest is switched off in its document | 013 |
| `calendar` | `/definitions` | `rewards.publish` | `rewards.edit` | no | 014 |
| `item` | `/definitions` | `rewards.publish` | `rewards.edit` | yes, except the starter set | 015 |
| `season` | `/definitions` | `rewards.publish` | `rewards.edit` | no | 026 |
| `tournament` | `/definitions` | `tournaments.publish` | `tournaments.edit` | no, it is [cancelled](admin-api.md#cancel-a-tournament) | 021 |
| `settings` | `/definitions` | `content.publish` | `content.edit` | no | [here](#document-of-the-kind-settings) |
| `banner`, `promotion`, `page` | `/content` | `content.publish` | `content.edit` | yes | 024 |

The feature that defines a document owns all rules about it. This contract owns the way it travels.

## Requests

### Publish or withdraw a version

`PUT /internal/v1/definitions/{kind}/{id}/versions/{version}` and `PUT /internal/v1/content/{kind}/{id}/versions/{version}`

| Field | Rule |
|---|---|
| `kind` | One of the table above, on its path |
| `id` | UUID of the document in the CMS. Never changes |
| `version` | Integer from 1 to 2 147 483 647. Rises with every saved version, so numbers can be left out |
| `document` | The complete document, never a part. `null` withdraws. A withdrawal is a version of its own with a higher number |

The Platform API works in this order and stops at the first answer:

1. Proof missing or invalid: 401 `invalid_proof`. Permission missing: 403 `forbidden`.
2. Kind, path or form of the request wrong: 400 `invalid_request`.
3. `version` lower than the accepted one: 409 `version_outdated`. Equal with other content: 409 `idempotency_conflict`. Both have `details.currentVersion`.
   Equal with the same content: the first answer with `Idempotent-Replay: true`.
4. The module of the kind checks the document: 422 `definition_refused` with all reasons.
5. The document is in force: 200.

Steps 3 to 5 and the audit entry are one transaction. A missing permission and a refusal in step 3 or 4 have an entry with their code, a repetition has none. Two requests for the same document wait for each other. A refused version leaves
nothing behind but an audit entry, and may be sent again: it is checked again, because something it refers to may have been accepted meanwhile.

"Same content" means the same JSON value. The order of fields has no influence.

### Read what is in force

`GET /internal/v1/definitions/{kind}?after={id}` and `GET /internal/v1/content/{kind}?after={id}`, with the permission to edit or to publish the kind. With `?id={id}`
instead of `after`, only this document is answered, or an empty list.

Answers `{ "entries": [{ "id", "version", "document", "acceptedAt" }], "next": id | null }`, ordered by `id`, up to 50 at a time. `document` is `null`
for a withdrawn one. The CMS uses it to take over definitions that the platform ships with, and those it lost, and to find out whether
a version without an answer was accepted.

### Preview a draft

`POST /internal/v1/content/{kind}/{id}/previews` with `{ "version", "document" }` and the permission `content.edit`.

The request calls `createPreview` of the [kind](#interface-inside-of-the-platform-api). 024 owns the check, the storage, the duration and the page of a preview. The answer is 201 with `{ "url", "expiresAt" }`, or 422 `definition_refused`. A preview
never changes what is in force, and its version is not compared with the accepted one.

## Shared fields of documents

| Type | Form |
|---|---|
| Localized text | Object with a text for each locale, such as `{ "en": "Autumn" }`. `en` is required, other keys have to be locales of the platform. The feature owns the limits, which count characters after leading and trailing spaces were removed |
| Picture | `{ "path", "width", "height", "type", "bytes", "alt" }`, and optionally `small` with `{ "path", "width", "height", "type", "bytes" }` for the version of 640 pixels. `path` starts with `public/cms/` and never contains a host. The only exception: a shipped `item` may keep exactly the `path` below `items/` that it came with. Taking over keeps this object unchanged until another picture is chosen, and 015 checks that the path belongs to the item. `width` and `height` are integers from 1 to 4096. `bytes` is the size of the stored file, an integer from 1 to 5 000 000. The CMS fills all of these from the stored file, except for a picture that was taken over, and a feature may set lower limits. `type` is `image/jpeg`, `image/png`, `image/webp` or `image/avif`. `alt` is a localized text, or `null` for decoration |
| Instant, day, season | As in the [foundations](../../../docs/design/foundations.md#identifiers) |
| Reference | The `id` of another document, or the slug for a game or a category |

An unknown field is refused at every level. An optional field is left out or `null`, which means the same.

## Reasons of a refusal

```json
{ "field": "tiers.gold.threshold", "code": "out_of_range", "message": "The threshold of gold must be above the one of silver" }
```

`field` is the path in the document: names and positions from 0, separated by dots, such as `items.1.itemId`. It is empty for the document as a whole. `message` is English and made for administrators.

| Code | Meaning |
|---|---|
| `required`, `unknown_field`, `invalid` | A field is missing, not known, or has the wrong form |
| `too_short`, `too_long`, `out_of_range`, `not_in_list` | A limit of the field |
| `not_unique` | Another document has this value |
| `unknown_reference` | The document it refers to is not in force |
| `not_changeable` | The value was fixed by an earlier version or by a state |
| `limit_reached` | Too many documents of this kind |
| `withdrawal_not_possible` | This kind or this document cannot be withdrawn |

A feature may add codes in snake_case and lists them in its own specification or design.

## Document of the kind `settings`

There is exactly one, with the fixed `id` `00000000-0000-7000-8000-000000000001`. Another `id` is refused with `not_unique`.

| Field | Rule |
|---|---|
| `contactEmail` | Email address of at most 254 characters, or `null` |
| `sharePicture` | Picture of exactly 1200 × 630 pixels, not AVIF, because programs that show links do not all read it, with an `alt` of at most 125 characters for each language, or `null` |
| `notice` | Localized text of 1 to 200 characters, or `null` |

Before the first publication all three are `null`. Without a picture the web application uses its own. 024 gives the values to browsers.

## Proof

Each request to `/internal/v1/definitions`, `/internal/v1/content` and `/internal/v1/admin` has the header `Authorization: Bearer <proof>`. The proof is a
JSON Web Token with the algorithm `EdDSA` (Ed25519). The CMS has the private key, the Platform API only the public ones, each with an identifier.

| Claim | Rule |
|---|---|
| Header `alg`, `kid` | Exactly `EdDSA`. Identifier of a configured public key. Two keys can be valid during a rotation. The only other field may be `typ` with the value `JWT` |
| `iss`, `aud` | `cms`, `platform-api` |
| `sub`, `name` | UUID and name of the administrator, for the audit |
| `permissions` | All permissions of the administrator at this moment, or only the one to edit the kind when the CMS asks for the result of an earlier publication, from the [closed list](../spec.md#permissions-and-start-roles). An unknown one makes the proof invalid |
| `request` | SHA-256 as base64url over method, path with query, idempotency key or an empty text, and body, each followed by a line feed |
| `iat`, `exp` | `exp − iat` is at most 60 seconds. `exp` is in the future, and `iat` at most 5 seconds ahead of the clock of the Platform API |

The proof fits one request only. Copied within its 60 seconds, it can repeat exactly this request, which has no second effect. Every repetition by the CMS gets a
new proof. A proof is never logged, and never reaches a browser. A wrong one is answered with 401 `invalid_proof` without the reason, which is in the log.

## Interface inside of the Platform API

Each module passes one entry for each of its kinds to the composition root:

```ts
interface DefinitionKind {
  kind: string
  schema: ZodType               // from packages/contracts, refuses unknown fields
  withdrawable: boolean
  applyDefinition(tx, { kind, id, version, document, actor }): Promise<
    { status: 'accepted' } | { status: 'refused', reasons: Reason[] }>
  createPreview?(tx, { kind, id, version, document, actor }): Promise<
    { status: 'created', url: string, expiresAt: Date } | { status: 'refused', reasons: Reason[] }>
  shipped?: { id: string, document: unknown }[]
}
```

- `document` is parsed, or `null` for a withdrawal. `actor` is `{ administratorId, name }`, or `null` for a shipped definition.
- A withdrawal of a kind with `withdrawable: false` is refused with `withdrawal_not_possible` before the module is called. A module only decides about single documents,
  such as the starter set.
- Only `banner`, `promotion` and `page` have `createPreview`. A preview of another kind is answered with 404.
- `applyDefinition` runs in the open transaction, does not commit, does not wait for the network, and stores what the module needs in tables of the module.
- The order of versions, the repetition, the audit and the permission are already checked. A module needs none of that.
- `shipped` has the definitions that exist from the first start. When the Platform API starts, each one that is missing is applied as version 1, in the
  order of the kinds `item`, `level-track`, `game-category`, `game`, and then all others. An existing one is never touched.
  Each is a transaction of its own. A refused one is logged as an error with its reasons, does not stop the start or the others, and is tried again at the next start.

## Examples

Accepted:

```http
PUT /internal/v1/definitions/season/0197f3a0-5c1e-7d42-9a53-0f2f6a1b7c10/versions/4
Authorization: Bearer eyJ…

{ "document": { "seasonId": "2027-02", "name": { "en": "Frost and Felt" }, "description": { "en": "A quiet month." }, "theme": "winter",
  "levelTrackId": "0197f3a0-5c1e-7d42-9a53-0f2f6a1b7c99" } }

200
{ "status": "accepted", "kind": "season", "id": "0197f3a0-5c1e-7d42-9a53-0f2f6a1b7c10", "version": 4, "acceptedAt": "2027-01-20T09:30:00.000Z" }
```

The fields of this document belong to 026 and only illustrate the way.

Refused:

```http
422
{ "error": { "code": "definition_refused", "message": "The document breaks 2 rules", "requestId": "0197f3a1-…",
  "details": { "reasons": [
    { "field": "theme", "code": "not_in_list", "message": "The theme desert does not exist" },
    { "field": "multiplier", "code": "unknown_field", "message": "This field does not exist" } ] } } }
```

An older version:

```http
409
{ "error": { "code": "version_outdated", "message": "A newer version is in force", "requestId": "0197f3a2-…", "details": { "currentVersion": 6 } } }
```

## Failures

| Situation | CMS |
|---|---|
| No answer, 429, 500 or 503 | State "sending". Sends the same version again. Newer versions of the document wait |
| No answer for 24 hours, scheduled ones only | State "failed". Asks for the version in force until the platform answers. If it is this version, the state becomes "accepted" |
| 401 | State "sending", and an error in the log for the operator, because keys or clocks are wrong |
| 403 | State "refused": the right is missing |
| 409 `version_outdated` | State "outdated" with the current version. |
| 409 `idempotency_conflict`, 400 | State "refused", and an error in the log, because only a defect or a restored backup leads there. The next saved version gets a number above `currentVersion` |
| 422 | State "refused" with all reasons at their fields |
