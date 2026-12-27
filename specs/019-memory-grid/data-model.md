# Data Model: Memory Grid

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

Nothing here is stored. An attempt exists in the memory of the Game Server from its start until its result is delivered, and is lost with the process. Results are kept by game-sessions. There is no personal data, so
the deletion of an account does not concern this feature.

## Attempt

The complete state of the module. It never leaves the Game Server.

| Field | Type | Rule |
|---|---|---|
| `deck` | 16 integers | Each of 0 to 7 exactly twice. Set once by the seed |
| `found` | set of cards | Always both cards of a motif |
| `open` | 0 to 2 cards | Never a found card. Two cards have different motifs |
| `mismatches` | integer from 0 | Never falls. At most the allowance |
| `continues` | integer from 0 | Raised by each applied continue |
| `elapsedSeconds` | integer 0 to 180 | Raised by each step |
| `turn` | integer from 0 | Raised by each selection that had an effect |
| `lastTurn` | see view | Kind and cards of the last selection that had an effect |
| `phase` | `playing`, `completed`, `defeated` | See below |
| `defeatedBy` | `mismatches`, `time` or nothing | Only while `defeated` |

Derived: `pairs = found / 2`, `allowance = 10 + 3 × continues`, and the score of FR-008.

### Transitions

| From | Event | To |
|---|---|---|
| `playing` | Eighth pair | `completed`, final |
| `playing` | `mismatches` reaches the allowance | `defeated` by `mismatches`, a continue is possible |
| `playing` | Second 180 | `defeated` by `time`, final |
| `defeated` by `mismatches` | Continue | `playing` with a larger allowance |

`abandoned` is no state of the module. Game-server ends the session and takes the present score.

## Command

What the client sends as the content of `play.command`. A field that is not listed is ignored, everything else that does not fit is refused by the schema. A card that is open or found is refused with
`card_already_open` or `card_already_found`.

| Field | Type | Rule |
|---|---|---|
| `kind` | `"open"` | Required |
| `card` | integer | 1 to 16, row by row from the top left. Row `ceil(card / 4)`, column `(card − 1) mod 4 + 1` |

## View

What the client gets as the content of `play.state`. It replaces the view before it completely.

| Field | Type | Rule |
|---|---|---|
| `cards` | 16 entries | Index 0 is card 1 |
| `cards[].state` | `"closed"`, `"open"`, `"found"` | |
| `cards[].motif` | integer 0 to 7 | Only for `open` and `found`. Absent for `closed` |
| `pairs` | integer 0 to 8 | |
| `mismatches`, `allowance` | integers | The number that is left is `allowance − mismatches` |
| `remainingSeconds` | integer 0 to 180 | |
| `score` | integer 0 to 1000 | |
| `lastTurn` | `{ number, kind, cards }` or null | `kind` is `opened`, `pair` or `mismatch`. `cards` has one or two numbers. No motif |

Example after a mismatch, with 13 of the entries left out:

```json
{
  "cards": [{ "state": "open", "motif": 3 }, { "state": "closed" }, { "state": "open", "motif": 6 }],
  "pairs": 0,
  "mismatches": 1,
  "allowance": 10,
  "remainingSeconds": 171,
  "score": 0,
  "lastTurn": { "number": 2, "kind": "mismatch", "cards": [1, 3] }
}
```

## Motifs

| Number | Name | Number | Name |
|---|---|---|---|
| 0 | Ball of yarn | 4 | Scissors |
| 1 | Button | 5 | Mitten |
| 2 | Needle | 6 | Hat |
| 3 | Thimble | 7 | Sheep |

## Result

| Field | Value |
|---|---|
| Score, performance | The score of FR-008, both the same |
| Outcome | `completed` or `defeated` from the module, `abandoned` from game-server |
| `continueAllowed` | True for a defeat by mismatches, false for one by time |
| Numbers for the history | `pairs`, `mismatches`, `playSeconds` |

## Versions

The module has a version with three parts, at first 1.0.0. A field that is added to the view raises the middle part. A changed rule of the score, the limits or the size of the board, and a field that is removed or changes its meaning, raises the
first part. The client carries the first part that it was built for.
