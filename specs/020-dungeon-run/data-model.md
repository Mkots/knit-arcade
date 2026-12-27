# Data Model: Dungeon Run

This feature has no table. A run is in the memory of the Game Server, and the journal is a document of game-storage (017). Positions are `{ x, y }` with integers from 0 to 6, `x` to the right and `y` down.

## Run

The state of the module. Plain data, about 2 KB.

| Field | Type | Rule |
|---|---|---|
| `seed` | text of 32 hexadecimal digits | From the Game Server. Never in a view |
| `floor` | integer 1 to 5 | |
| `hero` | position | |
| `health` | integer 0 to 10 | 10 at the start |
| `turn` | integer 0 to 300 | Turns of the run |
| `turnOnFloor` | integer from 0 | Set to 0 on each new floor. Beetles act when it is even |
| `playedMs` | integer 0 to 600 000 | From the last step of time |
| `cleared` | integer 0 to 5 | |
| `chests` | integer 0 to 5 | |
| `layout` | Floor | |
| `chestOpen` | boolean | False on each new floor |
| `monsters` | list of Monster | In the order of `number` |
| `lastTurn` | list of Event | What the last turn did. Empty at the start |
| `status` | `running`, `completed`, `defeated` | |
| `continueAllowed` | boolean | Only meaningful with `defeated` |

## Floor

`walls` (8 positions), `entrance`, `stairs`, `chest`, and the first positions of the monsters. Its random numbers come from `seedRandom` of `packages/game-module` with the seed of the run. The state of the random numbers is part of
the run and is only used when a floor is made, so what the player does never changes a floor.

## Monster

| Field | Type | Rule |
|---|---|---|
| `number` | integer from 1 | Order of acting. Moths first, then beetles |
| `kind` | `moth`, `beetle` | |
| `at` | position | |
| `health` | integer | Moth 1, beetle 1 or 2 |

## Command

Exported by `./messages`. Strict: other fields and values are refused.

| Command | Fields |
|---|---|
| Move | `kind: "move"`, `direction`: `up`, `right`, `down` or `left` |
| Wait | `kind: "wait"` |

`rejected` has the code `blocked` for a wall or the border.

## View

Exported by `./messages`. At most about 2 KB as JSON.

| Field | Content |
|---|---|
| `floor`, `health`, `score`, `chests` | As in the run |
| `turnsLeft`, `secondsLeft` | `300 − turn`, `600 − playedMs / 1000` |
| `walls`, `entrance`, `stairs`, `chest`, `chestOpen`, `hero` | The current floor |
| `monsters` | `number`, `kind`, `at`, `health`, `actsNext` |
| `lastTurn` | List of Event |
| `turn` | Tells the client that a turn is new |
| `outcome` | null, `completed` or `defeated` |

There is no field for the seed, the random numbers or later floors.

## Event

What happened in a turn, in order: `stepped`, `waited`, `attacked` (with `number` and whether the monster is gone), `chest_opened`, `floor_cleared`, `monster_moved` (with `number`, `from`, `to`), `hurt` (with `number` and `damage`), `defeated`, `completed`, `continued`.

## Result

`score` and `performance` as in FR-008. `metrics`: `floorsCleared`, `chestsOpened`, `turns`, `healthLeft`, `deepestFloor`.

## States of a run

```mermaid
stateDiagram-v2
  [*] --> running
  running --> completed: stairs of floor 5
  running --> defeated: no health, turn 300, 600 seconds
  defeated --> running: continue, only if allowed
```

`abandoned` and `failed` belong to the Game Server. If the player ends the run while a continue is offered, the outcome stays `defeated`. The module gives its score in every state.

## Journal

The document that the game saves. Format version 1. Below 200 bytes.

| Field | Type | Default |
|---|---|---|
| `runs` | integer 0 to 1 000 000 | 0 |
| `deepestFloor` | integer 0 to 5 | 0 |
| `tutorialClosed` | boolean | false |
| `heroColour` | `berry`, `moss`, `honey`, `sky` | `berry` |

A field that is missing or invalid gets its default, and the others stay. Unknown fields are left out at the next save, so every change of the form needs a higher format version.

**Unsaved changes** in the memory of the client: `runsAdded`, `deepestFloor`, `tutorialClosed`, and `heroColour` or null. Joining them with a stored journal: add `runsAdded`, take the deeper floor, `tutorialClosed` if one of them has it, and the unsaved
colour if there is one.

**Retention, export and deletion** belong to game-storage. The journal has no personal data except for being the player's own.
