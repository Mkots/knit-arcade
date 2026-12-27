# Contract: Definition `item`

**Owner**: shop. **Version**: 1. **Sender**: the content management, through
[publications](../../023-content-management/contracts/publications.md). **Receiver**: `applyDefinition` of the module `shop`. That contract owns the path, the proof of the administrator, time limits and
repetitions. This one owns the document.

**Right**: the permission for publications that content-management names. The receiver of the request checks it before the module is called.

## Document

Texts, pictures and instants have the [shared form](../../023-content-management/contracts/publications.md#shared-fields-of-documents). Unknown fields are refused. A withdrawal is a version without a document.

| Field | Rule |
|---|---|
| `type` | `avatar`, `frame` or `background`. Fixed after the first acceptance |
| `rarity` | `common`, `rare` or `epic`. Fixed |
| `origin` | `shop`, `level` or `starter`. Fixed. A new item cannot have `starter` |
| `name` | Localized text, 1 to 40 characters |
| `description` | Localized text, 1 to 200 characters |
| `picture` | A picture. `alt` is required, 1 to 200 characters, never `null`. `bytes` is the size of the file, as in the shared form. For each of the 17 items that come with the platform, `path` may also be exactly its own one under `items/`, so a change of a text alone keeps the picture as it is |
| `picture.width`, `picture.height` | Avatar and frame: equal and at least 256. Background: width exactly 3 × height, and at least 1200 |
| `saleStartsAt` | Instant. Required for the origin `shop`, not allowed for the others |
| `saleEndsAt` | Instant after `saleStartsAt`, or null. Not allowed for other origins than `shop` |

There is no field for a price. It follows from the rarity.

## Answers

Order of versions, repetition and the form of the answer belong to the [publications](../../023-content-management/contracts/publications.md). A refusal names all broken rules at once.

| Code | Field | When |
|---|---|---|
| `required`, `unknown_field`, `invalid`, `too_short`, `too_long`, `not_in_list` | The path | As in the shared list |
| `not_changeable` | `type`, `rarity`, `origin` | Another value than in the accepted item |
| `invalid` | `picture.path` | Neither in the published media nor the own path of an item of the platform |
| `out_of_range` | `picture.width`, `picture.height` | Too small, or the wrong proportion for the type |
| `out_of_range` | `saleEndsAt` | Not after `saleStartsAt` |
| `invalid` | `saleStartsAt`, `saleEndsAt` | Given for an item that is never for sale |
| `not_in_list` | `origin` | A new item with the origin `starter` |
| `withdrawal_not_possible` | empty | The item belongs to the starter set |
| `unknown_reference` | empty | Withdrawal of an item that was never accepted |

A withdrawn item can be published again with a higher version. Its fixed fields stay fixed.

## Examples

Accepted:

```json
{
  "type": "avatar", "rarity": "common", "origin": "shop",
  "name": { "en": "Pocket Otter" }, "description": { "en": "Keeps a spare button." },
  "picture": { "path": "public/cms/pocket-otter.webp", "width": 512, "height": 512, "type": "image/webp", "bytes": 48213, "alt": { "en": "A knitted otter with a pocket" } },
  "saleStartsAt": "2027-01-01T00:00:00.000Z", "saleEndsAt": "2027-02-01T00:00:00.000Z"
}
```

Refused, because the item was accepted as common and a price is no field:

```json
[
  { "field": "rarity", "code": "not_changeable", "message": "The rarity was fixed as common" },
  { "field": "price", "code": "unknown_field", "message": "This field does not exist" }
]
```
