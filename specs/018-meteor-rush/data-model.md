# Data Model: Meteor Rush

**Feature**: [spec.md](./spec.md) | **Date**: 2026-12-27

Nothing here is stored. A run is plain data in the memory of the Game Server and is lost with it, which leads to a refund by game-sessions. There are no tables, no
migration, no retention and nothing to delete with an account. The result is kept by game-sessions.

The operations and the limits for size and time are in the [contract for modules](../022-game-server/contracts/game-module.md). Lengths are units of the field, and a step has 50 ms.

## Constants

| Name | Value | From |
|---|---|---|
| Steps of a run | 2400 | FR-007, FR-011 |
| Ship: radius, height, start, limits, speed in a step | 14, 592, 180, 16 to 344, 15 | FR-001 |
| Middle of lane `n` from 0 to 7 | `22.5 + 45 × n` | FR-002 |
| Meteor: radius, start height | 18, −18 | FR-002 |
| Star: radius, start height | 12, −18 | FR-004 |
| Interval of a wave in steps | 40, 32, 24, 20 | FR-002 |
| Fall in a step | 10, 12, 14, 16 | FR-002 |
| Protection after a hit, after a continue, in steps | 20, 40 | FR-005, FR-009 |
| Last step in which a defeat allows a continue | 2200 | FR-009 |

## Run (state of the module)

| Field | Type | Rule |
|---|---|---|
| `step` | integer | 0 to 2400. The time of play is `step × 50 ms` |
| `shipX` | number | 16 to 344 |
| `target` | number or null | null after a stop and at the start |
| `lives` | integer | 0 to 3 |
| `protectedUntil` | integer | Last step in which meteors have no effect, 0 at the start |
| `stars`, `hits` | integer | Collected stars from 0 to 24, lost lives |
| `meteors` | list of FallingObject | At most 20 |
| `fallingStars` | list of FallingObject | At most 1 |
| `passage`, `nextPassage` | integer 0 to 5, `passage` is null before the first wave | First free lane of the latest wave and of the next one. The next one is drawn one wave ahead, because stars need it |
| `lastId` | integer | Grows with each object |
| `random` | state of the random numbers | From `packages/game-module` |

**FallingObject**: `id`, `x`, `y`, `fall` (units in a step). `x` never changes. An object is removed when it is completely below the field.

### State transitions

| From | Event | To |
|---|---|---|
| running | Step 2400 is done | completed |
| running | 0 lives before step 2400 | defeated, `continueAllowed` is `step ≤ 2200` |
| defeated and allowed | Continue | running, 1 life, protected for 40 steps, no meteors, `target` null |

`completed` and a defeat that is not continued are final.

## Command

| `kind` | Field | Rule |
|---|---|---|
| `target` | `x` | Finite number. Every value is accepted and limited to 16 to 344 when it is applied |
| `stop` | none | Sets `target` to null |

Unknown fields are ignored. Everything else fails `commandSchema`, and the Game Server answers `invalid_command`.

## View (what the client gets)

| Field | Type | Meaning |
|---|---|---|
| `step`, `steps` | integer | Present step, and 2400 |
| `lives`, `score` | integer | |
| `reachable` | integer | Highest score that is still possible, as in the plan |
| `isProtected` | boolean | |
| `ship` | `{ x }` | |
| `meteors`, `stars` | list of `{ id, x, y }` | Everything on the field |
| `hits` | integer | Grows with each lost life, so that the client notices one also if it missed a state |
| `collected` | integer | Collected stars |

The view has neither the random numbers nor `passage`, `nextPassage`, `target` or a time of the next object. It has at most 1.5 KB.

## Result

| Field | Rule |
|---|---|
| `score` | `10 × floor(step / 20) + 50 × stars`, FR-006 |
| `performance` | `min(1000, floor(score × 1000 / 2400))`, FR-008 |
| `metrics.playedMs`, `metrics.stars`, `metrics.hits` | Integers |

The Game Server adds the outcome.

## Reference player

`createReferencePlayer({ skill, seed })` returns an object with `next(view)`, which gives a list of commands for this step. `skill` is `weak`, `average` or `strong`.

| Skill | Sees the field late by | Decides every | Misses a decision | Aims beside by up to | Looks ahead |
|---|---|---|---|---|---|
| weak | 8 steps | 12 steps | 38 % | 23 units | 220 units |
| average | 6 steps | 8 steps | 33 % | 18 units | 260 units |
| strong | 5 steps | 7 steps | 20 % | 14 units | 290 units |

These values were adjusted until FR-021 held. With them, the medians are 341, 533 and 900.

## State of the client

One value, derived from events. It is `connecting`, `loading`, `playing`, `paused`, `offer`, `ended`, `failed` or `no-page`, with the latest two views, the mode, the time of
the pause or of the offer, the open question about leaving, and the answer to the last purchase. It is not stored.
