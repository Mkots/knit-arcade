# Contract: Game Protocol, Version 1

The language between a game (`game-sdk`) and the platform (`game-host`). The schemas are in
[`packages/game-protocol`](../../../packages/game-protocol/src/index.ts). This document has the rules that a schema cannot express.

## Envelope

Every message is a plain object sent with `window.postMessage`:

| Field | Type | Meaning |
|---|---|---|
| `protocol` | `"knit-arcade"` | Tells protocol messages from others |
| `version` | positive integer | The version that both sides agreed on. The handshake always uses `1` |
| `kind` | `"request"`, `"response"`, `"event"` | Discriminates the union |
| `id` | string, 1 to 64 characters | Unique for each message of a sender |

| Kind | Further fields | Direction |
|---|---|---|
| `request` | `method`, `payload` | game to platform |
| `response` | `correlationId`, `ok: true`, `result` | platform to game |
| `response` | `correlationId`, `ok: false`, `error: { code, message, supportedVersions?, retryAfterMs? }` | platform to game |
| `event` | `name`, `payload` | platform to game |

`correlationId` is the `id` of the request that is answered.

## Methods and events

| Name | Needs | Payload | Result |
|---|---|---|---|
| `handshake` | nothing | `supportedVersions`, `requestedCapabilities` | `version`, `sessionId`, `capabilities` |
| `diagnostics.ping` | capability `diagnostics` | empty object | empty object |
| `session.ended` (event) | | `reason`: `"closed"` or `"failed"` | |

The functions for games, with their methods, events, capabilities, codes and limits, are in the
[methods for games](../../006-game-integration/contracts/game-protocol-methods.md): `play.ready`, `play.command`, `play.exit`, `purchase.request`, `storage.load`,
`storage.save`, `progress.list`, and the events `play.*`, `progress.updated` and `preferences.changed`. They are additions to this version.

## Handshake

1. The platform creates the frame with the address from the manifest and adds the parameter `knit-host`, its own origin.
2. The game compares that origin with the hosts that it trusts. If it does not trust it, it sends nothing.
3. The game sends `handshake` to exactly that origin.
4. The platform picks the highest version that the game, the manifest and the platform itself support.
5. The platform answers with the version, the session identifier and the granted capabilities.

A repeated handshake in the same frame, for example after a reload of the game, gets the same session identifier. Version and
capabilities are negotiated again.

## Errors

| Code | Meaning |
|---|---|
| `invalid_message` | The message has a usable `id`, but does not fit the schema |
| `unsupported_version` | No common version, or a message in another version than the agreed one. Lists `supportedVersions` |
| `handshake_required` | A request arrived before the handshake |
| `unknown_method` | The envelope is valid and nobody knows the method |
| `capability_denied` | The method needs a capability that was not granted |

A message is dropped without an answer if it comes from another window or origin, if it is no request, or if it has no usable `id`.

## Compatibility

- Adding an optional field, a method, an event, a capability or an error code does not need a new version. Receivers ignore unknown
  fields and unknown events, and a game treats an unknown error code as a failure.
- Removing or renaming something, a new required field, and a changed meaning need a new version.
- The envelope and the payload of the handshake in version 1 stay readable forever, because each negotiation starts with them.
- The platform supports a version until no registered manifest relies on it.

## Time limits

| Limit | Default | Set by |
|---|---|---|
| Handshake, seen by the platform | 10 seconds after the frame was created | platform |
| Handshake, seen by the game | 5 seconds | game |
| Request | 5 seconds | game |

When the platform ends a session, it sends `session.ended`, stops listening at once and removes the frame 250 milliseconds later. A removed
frame receives no messages, so this is the time in which the game can react. The platform also waits that long when the visitor follows a link. If the browser
closes or reloads the page, the message may not arrive, so a game must not rely on it for saving.
