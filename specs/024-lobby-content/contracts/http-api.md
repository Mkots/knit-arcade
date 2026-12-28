# Contract: HTTP API for the Lobby and Pages

> **State**: built. The schemas are in `packages/contracts/src/content.ts`.

| | |
|---|---|
| **Sender** | Web application on the server, and the browser through the [gateway](../../003-player-identity/contracts/gateway.md) |
| **Receiver** | Platform API, module `content` |
| **Version** | 1, in the path |
| **Rights** | None. `/v1/lobby` also reads a sign-in session if there is one |

| Request | Answer |
|---|---|
| `GET /v1/lobby?locale=en` | Banners and promo tiles for this visitor at this instant |
| `GET /v1/pages/{slug}?locale=en` | One published page |
| `GET /v1/site?locale=en` | What every page may show |
| `GET /v1/preview?locale=en` with the header `X-Preview-Token` | One version of a draft |

Like every path below `/v1`, they are only answered with the key of the gateway. All four only read and may be repeated at any time. The caller gives up after 2 seconds. Every answer has `Cache-Control: private, no-store`: only the web application decides what is kept, by [the rules of the plan](../plan.md#caching).
`locale` is optional and `en` by default. An unknown one is answered like `en`. Texts come in the asked language, and each missing one in English.

## `GET /v1/lobby`

| Field | Meaning |
|---|---|
| `viewer` | `guest` or `player`. A missing, expired or ended sign-in session gives `guest`, and no error |
| `banners` | 0 to 5, in the order in which they are shown. Empty means that the built-in banner is shown |
| `promotions` | 0 to 4, in order |

Each entry has `id`, `title`, `text`, for a banner also `button` and `pictures`, for a tile `picture`, and `target`. A target is `{ "kind", "path" }` with a path of the web application. Every picture is
`{ url, width, height, alt }`, with `small` if it has a version for small screens, as the [shared rules](../../../docs/design/contracts.md#shared-rules) say. Neither priority, audience, levels nor times are in the answer. Tournaments, games, quests, calendar and refill come from the contracts of their owners.

```json
{
  "viewer": "guest",
  "banners": [
    {
      "id": "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a11",
      "title": "Welcome to the arcade", "text": "Pick a game and start knitting.", "button": "See the games",
      "pictures": {
        "phone": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/77aa-phone.webp", "width": 800, "height": 600, "alt": null },
        "desktop": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/77aa-desktop.webp", "width": 1920, "height": 640, "alt": null }
      },
      "target": { "kind": "place", "path": "/games" }
    }
  ],
  "promotions": []
}
```

## `GET /v1/pages/{slug}`

`{ "slug", "title", "description", "blocks", "updatedAt" }`. Blocks have the form of the [documents](definitions.md#kind-page), with `path` in place of `target`. A link to a game, tournament or page that
is no longer public stays and leads to the answer of its page.

A page that does not exist, was withdrawn or is only a draft:

```json
{ "error": { "code": "not_found", "message": "The requested resource does not exist", "requestId": "0b9f…" } }
```

## `GET /v1/site`

| Field | Meaning |
|---|---|
| `notice` | Text or null |
| `contactAddress` | Email address or null |
| `shareImage` | Picture or null. Without it, the web application uses its own |
| `season` | `{ "id", "name", "theme", "endsAt" }` of the running season. `name` is null without a definition, and the page then uses month and year |
| `pages` | All published pages as `{ "slug", "title", "updatedAt" }`, by slug, at most 500 |

```json
{
  "notice": null,
  "contactAddress": "hello@example.com",
  "shareImage": null,
  "season": { "id": "2027-03", "name": "Spring wool", "theme": "spring", "endsAt": "2027-04-01T00:00:00.000Z" },
  "pages": [{ "slug": "privacy", "title": "Privacy", "updatedAt": "2027-03-01T09:12:44.120Z" }]
}
```

## `GET /v1/preview`

`{ "kind", "expiresAt", "content" }`. `content` is an entry of `banners` or `promotions`, or a page. The token is in a header, because the path of a request is logged. A token that is missing, changed or expired
gets 404 `not_found`.

## Errors

| Status | Code | When | What the caller does |
|---|---|---|---|
| 400 | `invalid_request` | A slug that cannot exist | Shows the page for a missing address |
| 404 | `not_found` | No such published page, no valid preview | Shows the page for a missing address |
| 503 | `unavailable` | The database does not answer | Uses its last public copy, or shows the section as not available |
