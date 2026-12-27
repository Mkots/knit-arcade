# Contract: Definition of a Calendar

The document of a definition of kind `calendar`. Way, proof, order of versions and repetition are in the contract
[publications](../../023-content-management/contracts/publications.md) of 023 content management.

| | |
|---|---|
| **Sender** | CMS |
| **Receiver** | Platform API, `applyDefinition` of 014 daily rewards |
| **Version** | 1 |
| **Rights** | An administrator who may publish calendars |
| **Time limit, retries** | As in the contract of 023 |

## Fields

Localized texts and pictures have the [shared form](../../023-content-management/contracts/publications.md#shared-fields-of-documents).

| Field | Rule |
|---|---|
| `month` | `YYYY-MM`, a month that exists. No other definition has it |
| `title` | Localized text, 1 to 60 characters |
| `description` | Localized text, 1 to 300 characters |
| `picture` | Picture with `alt` of `null` |
| `days` | Optional list, at most one entry for each day |
| `days[].day` | Integer from 1 to the last day of the month |
| `days[].text` | Optional localized text, 1 to 120 characters |
| `days[].picture` | Optional picture with `alt` of `null` |

Any other field is refused, also inside of `days`. There is therefore no place for an amount, a booster or a price. The pictures are decoration: everything a player has to know
is in the texts and in the rewards.

A new version may change every field, also for the current month. Claims, prices and rewards do not depend on it. If a version names another month, the earlier
month shows the default again. A calendar cannot be withdrawn, only replaced: 023 answers a withdrawal with `withdrawal_not_possible` before
this module is called.

## Refusals

All reasons are returned together, in the form of 023. The place of a reason has names and positions from 0, separated by dots.

| Code | When |
|---|---|
| `required`, `invalid`, `too_short`, `too_long` | A field is missing, has the wrong form or breaks a limit |
| `unknown_field` | A field is not in the table above |
| `out_of_range` | A day that the month does not have |
| `not_unique` | Another definition has the month (`month`), or a day occurs twice (`days.<n>.day`) |

## Examples

Accepted:

```json
{ "month": "2027-01", "title": { "en": "Winter Wool" }, "description": { "en": "A warm start into the year." },
  "picture": { "path": "public/cms/winter.webp", "width": 1600, "height": 600, "type": "image/webp", "bytes": 184320, "alt": null },
  "days": [{ "day": 1, "text": { "en": "A new thread" } }] }
```

Refused, because day 1 names an amount:

```json
{ "month": "2027-01", "title": { "en": "Winter Wool" }, "description": { "en": "A warm start into the year." },
  "picture": { "path": "public/cms/winter.webp", "width": 1600, "height": 600, "type": "image/webp", "bytes": 184320, "alt": null },
  "days": [{ "day": 1, "stitches": 500 }] }
```

```json
{ "status": "refused", "reasons": [{ "field": "days.0.stitches", "code": "unknown_field", "message": "This field does not exist" }] }
```
