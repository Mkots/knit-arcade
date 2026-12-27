# Data Model: App Shell

The feature has no table, and nothing of it is part of an export or a deletion of an account.

## Preferences

Cookie `knit_preferences` of the host of the platform. Attributes: `Path=/`, `SameSite=Lax`, `Secure` over HTTPS, `Max-Age` 31 536 000 seconds, no `Domain`. Scripts can read it. The value
is compact JSON, encoded for a cookie, of at most 256 bytes.

| Field | Values | Default |
|---|---|---|
| `v` | `1` | A cookie with another version counts as empty |
| `theme` | `system`, `light`, `dark` | `system` |
| `sound` | `true`, `false` | `true` |
| `motion` | `system`, `reduced` | `system` |
| `language` | A language of the offered list | none: no link is offered |
| `sidebar` | `open`, `collapsed` | `open` |

- Each field is checked alone. An unknown field is ignored and removed with the next change.
- A cookie that cannot be parsed counts as empty.
- The server does not read it. It never contains anything about an account.
- Two open pages: the last change wins. The other page takes it over when it is loaded again.

## Effective preferences

Calculated in the browser, never stored.

| Field | Rule |
|---|---|
| `theme` | `light` or `dark`. For `system` that of the device |
| `reducedMotion` | `true` if the device or `motion` asks for it |
| `sound` | As stored |
| `locale` | Language of the page, from its address |

## Remaining time of a booster

`max(0, endsAt - backendNow - elapsed)`, where `elapsed` comes from the steady clock of the page since the answer arrived. Rounded up to full minutes.

## State of a section

`waiting → loading → ready | empty | unavailable | closed | failed`. The button to try again and the return of the connection lead from the last three back to `waiting`.
