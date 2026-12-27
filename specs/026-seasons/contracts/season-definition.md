# Contract: Definition of the kind `season`

**Sender**: CMS. **Receiver**: Platform API, `applyDefinition` of the module `seasons`. **Version**: 1.

The envelope with kind, document, version and administrator, the rights, time limits and repetitions are in [publications](../../023-content-management/contracts/publications.md). This page has the document and the reasons for a refusal.

| Field | Type | Rule |
|---|---|---|
| `seasonId` | `YYYY-MM` | A month that is not finalized. Never changes for a document |
| `name` | object | Text for each language, 3 to 60 characters each. `en` is required |
| `description` | object or absent | Text for each language, 1 to 500 characters each. `en` is required if it is there |
| `theme` | string | `classic`, `spring`, `summer`, `autumn` or `winter` |
| `levelTrackId` | UUID or absent | A level track that the platform accepted. Absent means the default one |

Every other field is refused.

The form is checked with the schema, before the module is called, and gives the [shared reasons](../../023-content-management/contracts/publications.md#reasons-of-a-refusal). The module checks the rest. Its reasons are:

| Reason | Field | When |
|---|---|---|
| `not_unique` | `seasonId` | Another document defines this season |
| `not_changeable` | `seasonId` | An earlier version of the document had another season |
| `season_finalized` | `seasonId` | The results of the season are final, or it lies before the first season of the platform |
| `unknown_reference` | `levelTrackId` | The platform has no such track |
| `level_track_fixed` | `levelTrackId` | The value differs from the one in force, and the season starts in less than 60 seconds or has started |

`season_finalized` and `level_track_fixed` are codes of this kind, because an administrator has to know which of the two moments has passed. An unknown theme is `not_in_list`, a name of 2 characters `too_short`, and a field such as
`multiplier` `unknown_field`. All reasons of the form are returned together, and so are all of the module. A refusal changes nothing. This kind has `withdrawable: false`, so a withdrawal is refused with `withdrawal_not_possible` before the module is called.

**Accepted**:

```json
{
  "seasonId": "2027-02",
  "name": { "en": "Frost and Fibre" },
  "description": { "en": "The coldest month of the workshop." },
  "theme": "winter",
  "levelTrackId": "0b1f6c1e-6c0c-4a37-9a50-6f0d9a4c2f10"
}
```

**Refused** on 10 February 2027 with `level_track_fixed` for `levelTrackId`, if the season started with the track above:

```json
{
  "seasonId": "2027-02",
  "name": { "en": "Frost and Fibre" },
  "theme": "winter"
}
```

The answer contains:

```json
{ "field": "levelTrackId", "code": "level_track_fixed", "message": "The level track of 2027-02 is fixed since 2027-01-31T23:59:00.000Z" }
```
