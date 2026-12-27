# Contract: Methods for Games, Protocol Version 1

What a game can ask of the page, and what the page tells a game. Envelope, handshake, trusted senders and the existing codes are in the
[game protocol](../../001-engineering-foundation/contracts/game-protocol.md) and stay as they are. Everything here is an addition to version 1.

**Sender and receiver**: the game (`game-sdk`) sends requests, the page (`game-host`) sends responses and events.
**Rights**: each group needs the capability of its name. The catalog allows it, the game asks for it in the handshake.

## Overview

| Capability | Methods | Events |
|---|---|---|
| `play` | `play.ready`, `play.command`, `play.exit` | `play.started`, `play.state`, `play.command_handled`, `play.paused`, `play.resumed`, `play.continue_offered`, `play.ended` |
| `purchases` | `purchase.request` | none |
| `storage` | `storage.load`, `storage.save` | none |
| `progress` | `progress.list` | `progress.updated` |
| `preferences` | none | `preferences.changed` |

An event of a group that was not granted is never sent.

## Lifecycle: `play`

| Method | Payload | Result | Errors |
|---|---|---|---|
| `play.ready` | `clientVersion`: version of the game client as `major.minor.patch`, which the Game Server compares with its rules | `{}`. What follows is told by events | `invalid_message` |
| `play.command` | `seq`: integer from 1, rising within a loaded game. `command`: any JSON value of at most 4096 bytes | `{}` when the page accepted it. This says nothing about its effect | `not_playing`, `rate_limited`, `message_too_large`, `invalid_message` |
| `play.exit` | `{}` | `{}`, followed by `play.ended`. Works in an active and a paused session, and declines an offered continue, which ends it as `defeated` | `not_playing`, only without a session |

| Event | Payload |
|---|---|
| `play.started` | `mode`: `paid` or `demo`. `resumed`: true if the session was already running, for example after a reload of the game. `remainingMs`: until the longest duration |
| `play.state` | `lastSeq`: the highest `seq` of this loaded game that was handled, 0 if none. `view`: what the module of the game releases |
| `play.command_handled` | `lastSeq`, as in `play.state`. `refused`: null, or why the command `lastSeq` had no effect: `invalid_command`, `not_running`, `rate_limited` or a code of the module. Only sent when no `play.state` says the same |
| `play.paused` | `reason`: `connection`. `remainingMs`: time until the session ends |
| `play.resumed` | `{}`, followed by `play.state` |
| `play.continue_offered` | `remainingMs`: time to decide. `continuesLeft`: 1 or 2, including the offered one |
| `play.ended` | `outcome`: `completed`, `defeated`, `abandoned` or `failed`. `score` and `performance`: integers, or null with `failed` |

- After `play.ready`, the order is always `play.started`, `play.state`, and then the others. If the start is refused, no event follows, and the page explains the reason to the visitor.
- `failed` means a technical failure. A demo whose connection is lost also ends with `failed`. The game says nothing about money, because the page does.
- A game may send `play.ready` again. While a session is open, it gets the present state with `resumed: true`. In demo mode, after the end, it starts another demo. In a
  paid frame, after the end, nothing starts, because this needs a purchase.
- A command whose `seq` is not higher than an accepted one is answered with `{}` and not passed on. A refused command keeps its `seq` free, so the game may use the number again.
- The page gives the commands that it passes on their own numbers for the [play protocol](../../022-game-server/contracts/play-protocol.md). A refused command therefore leaves no gap there.
- After a pause, commands without an effect are gone. The game goes on from the next `play.state`.

## Purchases: `purchases`

| Method | Payload | Result |
|---|---|---|
| `purchase.request` | `kind`: `continue` or `extra_attempt` | `{ "status": "completed" }` or `{ "status": "declined", "reason": … }` |

| Reason | When |
|---|---|
| `cancelled` | The player refused, now or before for the same occasion |
| `expired` | The time of the offer or of the confirmation ended |
| `insufficient_balance` | The balance is too low. The page has shown it |
| `not_available` | No continue is on offer, the session is not over, or game, stake, tournament or paid sessions are not available |
| `purchase_in_progress` | Another confirmation is open |
| `sign_in_required` | Demo mode, or the sign-in session ended |
| `unavailable` | The platform did not answer, or its answer stayed unknown |

- After a completed `continue` follows `play.state`. After a completed `extra_attempt` follow `play.started` and `play.state`.
- A price is never part of a message. The game may say "Continue", and the page says for how much.
- An unknown reason counts as declined.

## Saved game: `storage`

| Method | Payload | Result | Errors |
|---|---|---|---|
| `storage.load` | `{}` | `revision`, `formatVersion` or null, `document` or null, `savedAt` or null | `sign_in_required`, `not_found`, `unavailable` |
| `storage.save` | `document`: JSON object. `formatVersion`: integer. `expectedRevision`: integer from 0 | `{ "saved": true, "revision", "savedAt" }`, or `{ "saved": false, "code": "storage_conflict", "current": … }` with the shape of a load | `invalid_message`, `storage_too_large`, `storage_format_outdated`, `rate_limited`, `sign_in_required`, `not_found`, `unavailable` |

The rules for the content are in the [contract of saved games](../../017-game-storage/contracts/http-api.md). A payload that names a game is not refused, but the name is ignored. In demo mode the same rules
apply to a document in the memory of the page.

## Quests and achievements: `progress`

`progress.list` with `{}` returns, and `progress.updated` contains, the complete lists for this game:

| Field | Content |
|---|---|
| `quests` | List of `text`, a complete sentence with numbers and the title of the game, `progress`, `target`, `completed` |
| `achievements` | List of `title`, `description`, `tier`: `none`, `bronze`, `silver` or `gold`, `progress`, `target`: threshold of the next tier or null after gold, `completed` |

Errors of `progress.list`: `sign_in_required`, `unavailable`. Both lists are empty in demo mode. Rewards are not named.

## Preferences: `preferences`

`preferences.changed` has all fields each time: `locale` as a BCP 47 tag, `theme`: `light` or `dark`, `sound`: boolean, `reducedMotion`: boolean. It is sent once right after each handshake. The SDK keeps the
last one, so that a listener that is added later gets it too.

## Added error codes

| Code | Meaning |
|---|---|
| `message_too_large` | The message has more than 65 536 bytes without the saved document, or the command more than `MAX_COMMAND_BYTES` of the play protocol, 4096 bytes |
| `rate_limited` | Too many commands or saves. May have `retryAfterMs` |
| `not_playing` | For `play.command`: there is no session, it is paused, or it waits for a continue. For `play.exit`: there is no session |
| `sign_in_required` | The sign-in session ended |
| `not_found` | The game may not save |
| `unavailable` | The platform or the Game Server did not answer |
| `storage_too_large`, `storage_format_outdated` | See saved games |

`retryAfterMs` is a new optional field of an error. Sizes are the bytes of the message as JSON in UTF-8.

## Limits

| Limit | Value | Checked by |
|---|---|---|
| Message without a saved document | 65 536 bytes | page |
| Command | 4096 bytes, `MAX_COMMAND_BYTES` of the play protocol | page |
| Commands | 30 within any second | page, and the Game Server again |
| Time from the handshake to `play.ready` | 60 seconds | page |
| Answer to a request | 5 seconds | game, as before |
| Answer to `purchase.request` | 90 seconds | game. The page decides within 85 seconds |

**Repetition**: a game may repeat `play.ready`, `storage.load`, `storage.save` with the same content, and `progress.list`. It must not repeat a `purchase.request` that timed out without asking
the visitor.

## Examples

Success, a purchase:

```json
{ "protocol": "knit-arcade", "version": 1, "kind": "request", "id": "a1", "method": "purchase.request", "payload": { "kind": "continue" } }
```

```json
{ "protocol": "knit-arcade", "version": 1, "kind": "response", "id": "p7", "correlationId": "a1", "ok": true, "result": { "status": "completed" } }
```

Failure, a command during a pause:

```json
{ "protocol": "knit-arcade", "version": 1, "kind": "request", "id": "a2", "method": "play.command", "payload": { "seq": 12, "command": { "move": "left" } } }
```

```json
{
  "protocol": "knit-arcade", "version": 1, "kind": "response", "id": "p8", "correlationId": "a2", "ok": false,
  "error": { "code": "not_playing", "message": "The game session is paused" }
}
```
