# Contract: Definition of a Level Track

**Version** 1. **Sender** CMS. **Receiver** Platform API, module `progression`. **Kind** `level-track`.

Path, assertion, versions, time limits, repetition and the form of the answer belong to the [publications](../../023-content-management/contracts/publications.md). This page has only the
document and the reasons for a refusal. **Rights**: the permission for level tracks in the matrix of 023.

## Document

| Field | Type | Rule |
|---|---|---|
| `title` | text | 1 to 80 characters. Players never see it |
| `items` | list | Exactly 12 entries, one for each of the levels 5, 10, 15 and so on up to 60 |
| `items[].level` | integer | Each level once |
| `items[].itemId` | UUID | Accepted item with the origin `shop` or `level`, each once. It may be withdrawn from sale |

Every other field is refused, in particular amounts of beads or XP. A track cannot be withdrawn.

## Reasons for a refusal

| Code | Field | Meaning |
|---|---|---|
| `required`, `unknown_field`, `invalid` | The path | Shared codes for the form of the document |
| `too_short`, `too_long` | `title` | Not 1 to 80 characters |
| `not_in_list` | `items.N.level` | Not one of the 12 levels |
| `level_missing` | `items` | No item for this level |
| `level_repeated` | `items.N.level` | Second item for the same level |
| `item_repeated` | `items.N.itemId` | The item is there twice |
| `unknown_reference` | `items.N.itemId` | The Platform API did not accept such an item |
| `item_starter` | `items.N.itemId` | Everybody owns the item |
| `track_in_use` | Empty, for the whole document | A season that uses the track has started, or starts in less than 60 seconds |

Codes, paths and messages have the [shared form](../../023-content-management/contracts/publications.md#reasons-of-a-refusal). `N` is the position in the list, from 0. The codes
`level_missing`, `level_repeated`, `item_repeated`, `item_starter` and `track_in_use` belong to this kind, all others are shared. The form is checked before the module is asked.
All reasons of the module are given together, but a document with a wrong form is not checked further. A missing level gives one reason for each level.

## Examples

Accepted, with nine entries left out:

```json
{
  "title": "Winter 2027",
  "items": [
    { "level": 5, "itemId": "0194a1f0-0000-7000-8000-000000000005" },
    { "level": 10, "itemId": "0194a1f0-0000-7000-8000-000000000010" },
    { "level": 60, "itemId": "0194a1f0-0000-7000-8000-000000000060" }
  ]
}
```

Refused, because the item for level 60 is missing and the one for level 10 is that of level 5. The reasons are:

```json
[
  { "field": "items", "code": "level_missing", "message": "The item for level 60 is missing" },
  { "field": "items.1.itemId", "code": "item_repeated", "message": "The item is already used for level 5" }
]
```
