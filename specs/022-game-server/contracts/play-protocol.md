# Contract: Play Protocol

| | |
|---|---|
| **Sender, receiver** | Page of the platform ↔ Game Server. The game client never speaks it |
| **Transport** | WebSocket at `wss://play.knit-arcade.win/v1/play`, text messages with one JSON object each. No compression |
| **Version** | 1, in the path. Unknown fields are ignored, and an unknown `type` is an `invalid_message` |
| **Owner** | game-server (022) |
| **Rights** | The header `Origin` must be a configured origin of the platform. A paid session needs a [ticket](../../007-game-sessions/contracts/tickets.md), a demo needs nothing else |
| **State** | Built in `packages/play-protocol` and `apps/game-server`. Not released |

The schemas are in `packages/play-protocol`, together with the constants of this page. The page and the Game Server both use them. 1 KB is 1024 bytes of UTF-8.

## Limits

| Constant | Value |
|---|---|
| `MAX_COMMAND_BYTES`, a command `body` as JSON | 4096 bytes |
| `MAX_CLIENT_MESSAGE_BYTES` | 8192 bytes |
| `MAX_VIEW_BYTES`, a `view` as JSON | 32 768 bytes |
| `MAX_COMMANDS_PER_SECOND` in any window of one second | 30 |
| `HELLO_TIMEOUT_MS` from the open connection to `hello` | 5000 |
| `PING_INTERVAL_MS` | 5000 |
| `SILENCE_TIMEOUT_MS`, for both ends | 20 000 |
| `START_TIMEOUT_MS`, waiting for the Platform API to confirm a start or an offer | 10 000 |

A page knows `MAX_COMMAND_BYTES` without asking and refuses a larger command of the game itself.

## Messages of the page

| `type` | Fields | Meaning |
|---|---|---|
| `hello` | `gameId`: slug, which is also the identifier of the module. In a ticket, `gid` and `mod` must both equal it. `clientVersion`: version of the game client, `major.minor.patch`. `mode`: `demo` or `paid`. `ticket`: string, exactly with `paid` | First message, exactly once. The purpose `start` or `resume` is in the ticket |
| `command` | `seq`: integer from 1. `body`: JSON value that only the game understands | An intent of the player |
| `continue` | `ticket`: string with the purpose `continue` | Applies a paid continue |
| `exit` | none | The player leaves the session for good |
| `ping` | none | Sent when nothing else was sent for 5 seconds |

`seq` belongs to the session and not to the connection. After `welcome` the next command has the number `ack + 1`.

## Messages of the server

| `type` | Fields | Meaning |
|---|---|---|
| `welcome` | `mode`. `resumed`: boolean. `phase`: `running` or `awaiting_continue`. `ack`: last handled command, 0 at first. `serverSeq`, `view` as in `state`. `sessionLeftMs`: time until the limit of the session. `interruptionLeftMs`: what is left for lost connections, 0 in a demo. `offer`: as in `continue_offered`, only while one is open | The session runs. Everything the page needs after a start or a reload |
| `state` | `serverSeq`: integer that grows with each state. `ack`. `view`: what the player may see | Complete and never a difference. A page can drop all but the newest one |
| `ack` | `seq` | The command was applied, or was a repetition. Then `seq` is the last handled number |
| `rejected` | `seq`. `reason`: `invalid_command`, `not_running`, `rate_limited`, or a code of the module in snake_case | The command had no effect. Its number counts as handled |
| `resync` | `ack`, `serverSeq`, `view` | There was a gap. Nothing after `ack` was applied. The page goes on with `ack + 1` |
| `continue_offered` | `number`: 1 or 2. `continuesLeft`: with this one. `expiresInMs`: how long the player can buy | The Platform API confirmed the offer. Game time stands still. The server waits a little longer for the ticket, as long as game sessions says |
| `continued` | `number` | The continue was applied. A `state` follows. A repetition gets the same answer without an effect |
| `ended` | `outcome`: `completed`, `defeated`, `abandoned`. `score`, `performance`: integers | The result is decided. Its value comes from the Platform API |
| `error` | `code`: see below | A message had no effect, and the connection stays |
| `pong` | none | Answer to `ping` |
| `bye` | `reason`: see below | Last message. The server closes the connection |

There is no message about a pause, because a session is only paused while it has no connection. The page notices the loss, tells the game, and knows from
`interruptionLeftMs` until when a return is possible. After the return, `welcome` has the present state.

## Order

- The page sends commands with rising `seq`. The server applies each one at most once, in this order.
- A number that was handled gets `ack` with the last handled number. A number above `ack + 1` gets `resync`.
- An applied command gets `ack` and, if the view changed, a `state`. States also come without a command, when the game has steps of time, at most 20 in a second.
- A slow receiver gets the newest state only. All other messages are kept, and a connection with more than 256 KB waiting is closed as lost.
- After `ended` only `bye` follows. If the time of an offer has ended the session, `bye` comes 2 seconds later, and a ticket that was still on its way gets
  `error` with `continue_expired` in between.

## Phases of a session

| Phase | Commands | Game time | Connection |
|---|---|---|---|
| `running` | applied | passes, if the module has steps | yes |
| paused | none can arrive | stands still | lost |
| `awaiting_continue` | `rejected` with `not_running` | stands still | yes or lost. The time of the offer goes on |
| ended | refused | over | closes after `bye` |

Between a defeat and the confirmed offer, the phase is already `awaiting_continue`, and the player sees the last view. Without an offer, `ended` follows.

The limit of the session never stands still. Its value, the time for lost connections, the number of continues and the time of an offer come from the
[session reports](../../007-game-sessions/contracts/session-reports.md) and belong to game sessions (007).

A demo has no offer: a defeat is followed by `ended`. When its connection is lost, it is over at once and cannot be resumed. No message can say so any more, so the page
tells the game that the session ended with `failed`, without a score. A new demo is a new connection with `hello`. A demo ends after 900 seconds as `abandoned`.

## Errors that keep the connection

| `code` | When | What the page does |
|---|---|---|
| `continue_expired` | The offer ended, or there is none | Shows the result. The settlement returns the price |
| `continue_invalid` | The ticket is wrong, expired, used, or for another session or number | Gets a new ticket and sends it while the offer is open |

## Reasons for the end of a connection

| `reason` | Close code | Repeat? |
|---|---|---|
| `ended` | 1000 | No. The game is over |
| `replaced` | 1000 | No. **Takeover**: another page resumed this session. This page closes its frame and says so |
| `hello_timeout`, `invalid_message` | 4400 | No. A defect of the page |
| `message_too_large` | 1009 | A paid session can be resumed |
| `unknown_game`, `version_mismatch` | 4404 | After loading the page again. The major versions of client and module must be equal |
| `ticket_invalid`, `ticket_expired`, `ticket_used` | 4401 | With a new ticket |
| `unknown_session` | 4404 | No. The server does not have this session any more. The Platform API says how it ends, normally with a refund |
| `server_full`, `demo_limit` | 4429 | After 10 seconds or later. `demo_limit` means 30 demos in total or 5 from one network address |
| `game_unavailable` | 4503 | After 5 seconds. The module is starting again |
| `unavailable` | 4503 | With a new ticket. The start was not confirmed in 10 seconds. No game began, and none begins later without a new ticket |
| `failed` | 4500 | No. Technical failure. A paid session is refunded |
| `session_closed` | 4409 | No. The Platform API has already ended the session |
| `shutdown` | 1001 | Demo: yes, after 10 seconds. Paid: no, it is refunded |

A foreign or missing `Origin` gets the HTTP status 403 instead of a connection. Another path gets 404.

## Start of a paid session

1. The page gets a ticket from the Platform API and sends `hello`.
2. The server checks form, game, version, ticket and capacity, in this order.
3. It reports the start. Only after the confirmation does it create the game and send `welcome`.
4. If the answer of the Platform API is lost, the server repeats the report. After 10 seconds it says `unavailable` and stops to repeat.
5. A confirmation that arrives after `unavailable`, or after the page has gone, creates no game, and the lease is not renewed. For 60 seconds after its latest attempt the page can try again with a new
   ticket. The Platform API gives it the purpose `start`, or `resume` if it has already accepted the start. The server treats both alike: it repeats the report, the same instance gets the same confirmation, and
   then the game is created and `welcome` has `resumed: false`.
6. Without a new try, the server forgets the session. It is refunded, because its lease expires or because it never started. A later ticket to resume gets `unknown_session`.

A `start` ticket for a session whose game already runs on this server has the effect of `resume`. This happens when the page did not get `welcome`. A second connection for a session that is still being started takes the place of the first one, which gets `replaced`.

## Returning after a loss

The page treats a closed connection, or 20 seconds without any message, as a loss. It gets a `resume` ticket and connects at once, and then after 1, 2, 4 and every 5
seconds until `interruptionLeftMs` is used up. The server closes a connection that is still open with `replaced`. For a session that ended less than 5 minutes ago, `ended` and `bye` with `ended`
follow without `welcome`.

## Successful example

```text
→ {"type":"hello","gameId":"dungeon-run","clientVersion":"1.2.0","mode":"paid","ticket":"eyJ…"}
← {"type":"welcome","mode":"paid","resumed":false,"phase":"running","ack":0,"serverSeq":1,"view":{"floor":1,"health":10},"sessionLeftMs":868000,"interruptionLeftMs":60000}
→ {"type":"command","seq":1,"body":{"kind":"move","direction":"up"}}
← {"type":"ack","seq":1}
← {"type":"state","serverSeq":2,"ack":1,"view":{"floor":1,"health":9}}
→ {"type":"exit"}
← {"type":"ended","outcome":"abandoned","score":0,"performance":0}
← {"type":"bye","reason":"ended"}
```

## Failing example

```text
→ {"type":"hello","gameId":"dungeon-run","clientVersion":"1.2.0","mode":"paid","ticket":"eyJ…"}
← {"type":"bye","reason":"ticket_expired"}
   closed with 4401
```

## Secrets

`ticket` is never logged, stored or shown to the game. No message has the random seed, the complete state, or an identifier of the account or the session.
