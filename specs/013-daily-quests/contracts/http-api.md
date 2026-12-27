# Contract: Daily Quests over HTTP

**Version**: 1 | **Sender**: browser and server rendering of the web application, through the [gateway](../../003-player-identity/contracts/gateway.md) |
**Receiver**: Platform API | **Rights**: a signed-in player, for the own quests only

Errors use the [existing envelope](../../001-engineering-foundation/contracts/http-api.md). The shared codes and rules are in the [registry](../../../docs/design/contracts.md#shared-rules). Every answer has `Cache-Control: private, no-store`. The web application waits at most 10 seconds.

Both requests take the optional parameter `locale`, `en` by default. An unknown one is answered like `en`. Texts come in this language, and each missing one in English.

## Quest

| Field | Meaning |
|---|---|
| `id` | Identifier |
| `day` | `YYYY-MM-DD` in UTC |
| `difficulty` | `easy`, `medium` or `hard`, always in this order |
| `kind` | `play_sessions`, `total_performance`, `reach_performance`, `favourite_game`, `rare_game` or `different_games` |
| `text` | Text in the language of the request, with the placeholders `{target}` and `{game}` |
| `game` | `{ "id", "title" }` or null |
| `target`, `progress` | Whole numbers, `progress` at most `target` |
| `state` | `open` or `completed` |
| `reason` | `usual_day`, `usual_result`, `favourite_game`, `rarely_played`, `variety` or `first_steps` |
| `reward` | `{ "stitches", "xp" }` |
| `completedAt` | Instant or null |

## GET /v1/quests

Creates the quests of today if there are none. Safe to repeat.

| Parameter | Rule |
|---|---|
| `gameSessionId` | Optional. The answer then has only quests that this session completed, of any day, and creates nothing. A session of somebody else, or an unknown one, gives an empty list |

Answer 200: `day`, `endsAt`, `serverTime`, `replacementAvailable`, and `quests` with three entries, or none while no game is offered.

```json
{
  "day": "2027-01-14",
  "endsAt": "2027-01-15T00:00:00.000Z",
  "serverTime": "2027-01-14T17:05:12.480Z",
  "replacementAvailable": true,
  "quests": [
    {
      "id": "0194653e-0c00-7a10-9d2e-6f3b1c2a0001",
      "day": "2027-01-14",
      "difficulty": "hard",
      "kind": "reach_performance",
      "text": "Reach a performance of {target} in {game}",
      "game": { "id": "meteor-rush", "title": "Meteor Rush" },
      "target": 660,
      "progress": 520,
      "state": "open",
      "reason": "usual_result",
      "reward": { "stitches": 150, "xp": 50 },
      "completedAt": null
    }
  ]
}
```

The example shows one of the three quests.

After a settlement the page of the game asks with `gameSessionId` by the shared schedule of [game-integration](../../006-game-integration/plan.md): after 1, 2, 4, 6 and 9 seconds. Each answer has all quests that this session completed so far.

## POST /v1/quests/{id}/replace

Replaces an open quest of today. No body. Needs the header `Idempotency-Key`, a UUID that the browser creates once for each confirmation.

Answer 200: `{ "replacedQuestId", "quest" }` with the new quest as it was created, so with a progress of 0. The same key for the same quest gives the same answer and the header `Idempotent-Replay: true`.

```json
{
  "replacedQuestId": "0194653e-0c00-7a10-9d2e-6f3b1c2a0001",
  "quest": {
    "id": "01946573-2f10-7b44-8c11-2a9d5e7f0002",
    "day": "2027-01-14",
    "difficulty": "hard",
    "kind": "different_games",
    "text": "Finish a session in {target} different games",
    "game": null,
    "target": 3,
    "progress": 0,
    "state": "open",
    "reason": "variety",
    "reward": { "stitches": 150, "xp": 50 },
    "completedAt": null
  }
}
```

## Errors

| Status | Code | When |
|---|---|---|
| 400 | `invalid_request` | A parameter or the key has the wrong form, or the key is missing |
| 401 | `sign_in_required` | No valid sign-in session |
| 403 | `account_blocked` | The account is blocked |
| 404 | `not_found` | No such quest of this player, or it was exchanged before |
| 409 | `quest_completed` | The quest is completed, also by a session that was settled a moment ago |
| 409 | `quest_day_over` | The quest belongs to another day. The page reads the quests again |
| 409 | `replacement_used` | The replacement of today is used |
| 409 | `no_other_quest` | No other kind is possible. The replacement stays available |
| 409 | `idempotency_conflict` | The key was used for another quest |
| 503 | `unavailable` | PostgreSQL does not answer. Repeat with the same key |

A refusal changes neither the quest nor the replacement, except that a completion noticed on the way is stored.

```json
{ "error": { "code": "replacement_used", "message": "The replacement of this day is used", "requestId": "b0c5a6a2-1f0b-4a9e-8f53-2d1f6f7c9a10" } }
```

Texts and switches arrive through the [contract for publications](../../023-content-management/contracts/publications.md) with the document of the [data model](../data-model.md#definition-document).
