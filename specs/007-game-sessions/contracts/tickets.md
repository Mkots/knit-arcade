# Contract: Tickets

**Version**: 1 | **From → to**: Platform API → browser → Game Server | **Owner**: 007 game sessions

A ticket is the right to play one paid session for a short time. The browser gets it from the [HTTP API](http-api.md) and hands it to the
Game Server in the play protocol of 022. It never reaches the client of a game. Demo sessions have no ticket.

## Form

A JSON Web Signature in compact form (RFC 7515), signed with Ed25519. It has at most 1024 characters.

Header: `{ "alg": "EdDSA", "typ": "knit-ticket", "kid": "<identifier of the key>" }`

| Claim | Type | Rule |
|---|---|---|
| `v` | integer | `1` |
| `aud` | string | `game-server` |
| `sid` | UUID | The paid session |
| `gid` | string | Identifier of the game |
| `mod` | string | Identifier of the rules on the Game Server, from the catalog |
| `major` | integer | Main version of the rules that the catalog accepted at the charge |
| `mode` | string | `paid` |
| `purpose` | string | `start`, `resume` or `continue` |
| `continue` | integer | `1` or `2`. Present for `continue` only |
| `iat`, `exp` | integer | Seconds since 1970 in UTC. `exp = iat + 60` |
| `jti` | UUID | Different for each ticket |

A ticket contains neither account, nickname, balance, stake nor email address.

| Purpose | Issued while the session is | Allows |
|---|---|---|
| `start` | `charged` | Reporting the start and opening the first connection |
| `resume` | `active` or `awaiting_continue` | Connecting to the running game. The connection before is replaced. If the start was accepted and no game began, the Game Server repeats the report of the start and then begins the game |
| `continue` | `active`, with a bought continue that was not applied | Applying exactly this continue. It opens no connection |

## Rules for the Game Server

It checks in this order, and refuses at the first failure:

1. The form, and that `alg` is `EdDSA`. The algorithm of the header never selects another method.
2. `kid` is one of the configured public keys, and the signature is right.
3. `v`, `aud` and `mode` have the expected values.
4. `iat` is at most 5 seconds in the future, and the ticket is not expired: the present time is before `exp`.
5. `jti` was not used before. The server remembers it until `exp`.
6. Purpose, game, rules and main version fit to the message that carried the ticket.
7. For `continue`: the number is the one of the present offer. Otherwise nothing is applied, and the settlement returns the price.

The codes that the browser then sees belong to the [play protocol](../../022-game-server/contracts/play-protocol.md). A valid ticket is no proof that
the session is open. Only the answer to the [report of the start](session-reports.md#start) is.

## Keys

- The Platform API has one private key, the Game Server only public ones.
- To change the key, add the new public key to the Game Server, then change the private key, and remove the old public one after 2 minutes.
- Without a valid private key, the Platform API does not start.

## Errors and repetition

There is no answer to a ticket itself. An expired or used one is replaced by asking the Platform API for another, which charges nothing.

## Examples

Accepted at 12:00:30, because it was issued at 12:00:00:

```json
{
  "v": 1, "aud": "game-server", "sid": "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10", "gid": "meteor-rush", "mod": "meteor-rush", "major": 1,
  "mode": "paid", "purpose": "start", "iat": 1798372800, "exp": 1798372860, "jti": "0199d2b0-7c2f-7b11-9c02-5d1e8f7a6b20"
}
```

Refused at 12:01:00 as expired: the same ticket. The browser asks for a new one and gets `start` again, or `resume` if the game started
meanwhile.
