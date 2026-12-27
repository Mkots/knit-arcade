# Contract: Definitions of Games and Categories

**Version** 1. **Sender** CMS. **Receiver** Platform API, module `game-catalog`. **Kinds** `game` and `game-category`.

Path, proof, versions, time limits, repetition, the form of the answer and the shared fields belong to the
[publications](../../023-content-management/contracts/publications.md). This page has only the documents and the reasons for a refusal. **Rights**: `catalog.publish`. The schemas are in
`packages/contracts/src/game-catalog.ts`. The kinds cannot be withdrawn: a game has the states hidden and retired, a category stays. The receiver of
publications refuses a withdrawal before the module is asked.

## `game`

| Field | Rule |
|---|---|
| `gameId` | `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, 2 to 40 characters |
| `title` | Localized text, 1 to 40 characters |
| `shortDescription`, `description`, `controls` | Localized plain text, 1 to 160, 1 to 4000, 1 to 1000 characters. An empty line separates paragraphs. Markup has no meaning |
| `categoryId` | Identifier of an accepted category |
| `position` | Integer, 0 to 9999 |
| `cover` | `{ "landscape", "square" }`, two pictures |
| `screenshots` | 0 to 5 pictures |
| `entryUrl` | Rule of the [game manifest](../../001-engineering-foundation/contracts/game-manifest.md). If `state` is `published`, its origin is trusted and not that of the platform |
| `protocolVersions` | Distinct positive integers. The platform supports at least one |
| `capabilities` | Distinct names that `packages/game-protocol` knows |
| `module` | `{ "id", "major" }`. Identifier of the rules on the Game Server, equal to `gameId` as the [play protocol](../../022-game-server/contracts/play-protocol.md) demands, and an integer from 1 |
| `maxScore` | Integer, 1 to 1 000 000 |
| `minDurationSeconds` | Integer, 0 to 900. Shortest time from the start of a session to a result `completed`. Results with another outcome have no shortest time. A game with a fixed length leaves a few seconds for corrections of clocks |
| `inputs` | 1 to 3 distinct values of `keyboard`, `mouse`, `touch` |
| `state` | `published`, `hidden` or `retired` |

A picture has the shared form of the [publications](../../023-content-management/contracts/publications.md#shared-fields-of-documents): `{ path, width, height, type, bytes, alt, small }`. Its text alternative has 1 to 200 characters, or is `null` for decoration.

```json
{
  "gameId": "meteor-rush",
  "title": { "en": "Meteor Rush" },
  "shortDescription": { "en": "Dodge the meteors and collect stars for two minutes." },
  "description": { "en": "Your ship is made of wool, the meteors are not." },
  "controls": { "en": "Move with the arrow keys, the mouse or a finger." },
  "categoryId": "arcade",
  "position": 10,
  "cover": {
    "landscape": { "path": "public/cms/a1.webp", "width": 1200, "height": 675, "type": "image/webp", "bytes": 48213, "alt": null },
    "square": { "path": "public/cms/a2.webp", "width": 600, "height": 600, "type": "image/webp", "bytes": 48213, "alt": null }
  },
  "screenshots": [],
  "entryUrl": "https://meteor-rush.knit-arcade.win/",
  "protocolVersions": [1],
  "capabilities": ["play", "purchases", "preferences"],
  "module": { "id": "meteor-rush", "major": 1 },
  "maxScore": 2400,
  "minDurationSeconds": 115,
  "inputs": ["keyboard", "mouse", "touch"],
  "state": "published"
}
```

The numbers and texts only illustrate the form. The features of the games decide about them.

## `game-category`

| Field | Rule |
|---|---|
| `categoryId` | `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, 2 to 40 characters |
| `name` | Localized text, 1 to 40 characters |
| `position` | Integer, 0 to 9999 |

```json
{ "categoryId": "arcade", "name": { "en": "Arcade" }, "position": 10 }
```

## Reasons for a refusal

`field` has names and positions from 0, separated by dots, such as `cover.square.alt.en` or `capabilities.1`.

A document with a wrong form is refused with all reasons about its form, which have the shared codes. If the form is right, the module answers with all of these that apply:

| Code | Field | Meaning |
|---|---|---|
| `unknown_reference` | `categoryId` | No such category was accepted |
| `origin_not_trusted` | `entryUrl` | The operator does not trust the origin of a published game |
| `origin_of_platform` | `entryUrl` | The game would be on the origin of the platform |
| `unsupported_protocol` | `protocolVersions` | No version in common |
| `not_in_list` | `capabilities.0`, the position in the list | Unknown capability |
| `other_game` | `module.id` | The rules on the Game Server are those of another game. Each paid session would be charged and refunded |
| `not_unique` | `gameId`, `categoryId` | Another document has this identifier |
| `not_changeable` | `gameId`, `categoryId` | This document was accepted with another identifier |
| `not_changeable` | `state` | The game is retired |
| `version_outdated` | empty | Lower than the version in force, or equal with other content. The receiver of publications answers this before the module is asked, so it only appears without it |

Failing example, the answer of the module:

```json
{
  "status": "refused",
  "reasons": [
    { "field": "categoryId", "code": "unknown_reference", "message": "The category puzzles was not accepted" },
    { "field": "entryUrl", "code": "origin_not_trusted", "message": "The origin https://example.com is not trusted" }
  ]
}
```
