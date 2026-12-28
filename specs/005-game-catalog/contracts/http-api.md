# Contract: Catalog

**Sender**: Platform API. **Receivers**: web application on the server, browsers through the
[gateway](../../003-player-identity/contracts/gateway.md). **Version**: 1, in the path. The [shared rules](../../../docs/design/contracts.md#shared-rules) apply.

Both requests are readable by everybody, change nothing and are the same for every caller. They carry `cache-control: private, no-store`: only the web
application keeps copies, for the times in the [plan](../plan.md#copy-in-the-web-application).

`?locale=en` is optional, and `en` without it. An unknown one is answered like `en`. Texts come in this language, and each missing one in English. The schemas are in
`packages/contracts/src/game-catalog.ts`.

## `GET /v1/games`

Exactly the offered games, in the order in which they are shown, and the categories that have at least one of them.

```json
{
  "categories": [{ "id": "arcade", "name": "Arcade" }],
  "games": [
    {
      "id": "meteor-rush",
      "title": "Meteor Rush",
      "shortDescription": "Dodge the meteors and collect stars for two minutes.",
      "categoryId": "arcade",
      "cover": {
        "landscape": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/a1.webp", "width": 1200, "height": 675, "alt": null },
        "square": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/a2.webp", "width": 600, "height": 600, "alt": null }
      },
      "updatedAt": "2027-01-10T09:00:00.000Z"
    }
  ]
}
```

| Field | Rule |
|---|---|
| Picture | `{ url, width, height, alt }` everywhere. `url` is the complete public address: `MEDIA_PUBLIC_URL` and the `path` of the [definition](definitions.md). `small` with `{ url, width, height }` is there if the picture has a version for small screens |
| `categories` | Ordered by position, then name in the language of the answer, then identifier. Empty without a game |
| `games` | Ordered by position, then title in the language of the answer, then identifier. All in one answer |
| `alt` | Text, or `null` for a decorative picture |
| `updatedAt` | Acceptance of the version in force. For the site map |

## `GET /v1/games/{gameId}`

An offered game, status 200:

```json
{
  "status": "offered",
  "game": {
    "id": "meteor-rush",
    "version": 4,
    "title": "Meteor Rush",
    "shortDescription": "Dodge the meteors and collect stars for two minutes.",
    "description": "Your ship is made of wool, the meteors are not.",
    "controls": "Move with the arrow keys, the mouse or a finger.",
    "category": { "id": "arcade", "name": "Arcade" },
    "cover": {
      "landscape": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/a1.webp", "width": 1200, "height": 675, "alt": null },
      "square": { "url": "https://s3.knit-arcade.win/knit-arcade-assets/public/cms/a2.webp", "width": 600, "height": 600, "alt": null }
    },
    "screenshots": [],
    "inputs": ["keyboard", "mouse", "touch"],
    "updatedAt": "2027-01-10T09:00:00.000Z",
    "manifest": {
      "id": "meteor-rush",
      "title": "Meteor Rush",
      "entryUrl": "https://meteor-rush.knit-arcade.win/",
      "protocolVersions": [1],
      "capabilities": ["play", "purchases", "preferences"]
    }
  }
}
```

`manifest` has the form of the [game manifest](../../001-engineering-foundation/contracts/game-manifest.md), so the frame is opened as before. Limits of results and the module of the
rules are not part of the answer.

A game that was published before and is not offered now, status 200:

```json
{ "status": "withdrawn", "game": { "id": "meteor-rush", "title": "Meteor Rush" } }
```

It does not say whether the game is hidden, retired, or no longer trusted.

## Errors

| Status, code | When | Receiver |
|---|---|---|
| 404 `not_found` | The identifier is unknown, or the game was never published. Both answers are equal except for `requestId` | Shows the page for a missing address |
| 503 `unavailable` | The database does not answer | Uses its copy, or says that the page is temporarily unavailable |

Failing example, `GET /v1/games/chess`:

```json
{ "error": { "code": "not_found", "message": "The requested resource does not exist", "requestId": "0b9c1d52-6e0f-4a35-9a53-0d6f0a9f2f11" } }
```

**Time limit**: the web application waits 5 seconds. **Repetition**: it does not repeat within one request of a visitor. It uses its copy, and the next visitor causes the next attempt.
