# Research: Dungeon Run

Checked on 2026-12-27. "Checked" means that a source was read or a program was run. Everything else is an assumption.

## Drawing the game

**Decision**: PixiJS 8, imported as `pixi.js`, without React. The scene is drawn only when something changed: `autoStart: false`, `app.render()` after a new state, and the ticker only during an animation. `pixi.js/unsafe-eval` is
imported before the renderer starts.

**Rationale**: PixiJS is approved in the [stack](../../.specify/memory/stack.md#games). A turn-based game stands still most of the time, so a loop would only use the battery. PixiJS builds functions from text when a
renderer starts, which a strict content security policy forbids. The extra import replaces them. Today the policy of a static application only has `frame-ancestors`, so this is a precaution.

**Checked**: version 8.24.0 is the latest on npm, licence MIT. The current documentation names `init` with `autoStart` and `preference`, the default order webgl, webgpu, canvas, and the module `unsafe-eval`.
**Assumed**: the size in the build. The target is below 400 KB compressed for everything that the first view loads.

**Alternatives**: `@pixi/react` adds React for one scene. The DOM alone would be enough for 49 cells, but the owner chose PixiJS for this game.

## Text and controls outside of the picture

**Decision**: The picture is hidden from assistive technology. State, description, buttons, questions and results are native elements around it.

**Rationale**: One text for everybody is simpler than a second description inside of the canvas, and gives a complete way to play when the picture fails.

**Alternatives**: the accessibility module of PixiJS puts elements over the picture. It names objects, but not what happened in a turn.

## Monsters: how many, how strong

**Decision**: the table of FR-001 and that of FR-005.

**Trial**: a throwaway sketch in Python played the rules with three programs: a beginner who walks to the goal and makes a random move in a quarter of the turns, an average player who attacks what is near and often waits
for the first strike, and a careful one who tries all possibilities of the next two turns. It is no part of the repository, no evidence and no simulation in the sense of platform-quality.

| Monsters on floor `n` | Runs for each program | Median: beginner | average | careful | all together |
|---|---|---|---|---|---|
| 2 moths, `n − 1` beetles | 300 | 520 | 820 | 940 | 820 |
| 2 moths with 2 health, `n − 1` beetles | 100 | 320 | 480 | 480 | 360 |
| `n + 1` moths, `n − 1` beetles | 100 | 480 | 640 | 880 | 640 |
| `2 + floor(n / 2)` moths, `n` beetles, **chosen** | 334 | 320 | 480 | 880 | 520 |

With the chosen numbers a run of the average program took 75 turns in the median, and no program needed more than 300 except for some careful runs that waited too long. In the first line the careful program looked three turns ahead. People play differently, so
the target of about 500 stays a hypothesis.

## Trying until a floor is valid

**Decision**: draw all positions at once, check FR-002, and draw again, up to 200 times. Then a fixed layout.

**Rationale**: a floor has 49 cells, so a try is one search through them. In the sketch, 3000 floors of each kind needed 6 to 17 tries in the mean and 140 at most. With a limit of 50 tries, about 2 percent of the floors would
have been a fixed layout, and with 200 none was.

**Alternatives**: carving corridors guarantees the connection, but not the distances, and is more code.

## Looking ahead of the monsters

**Decision**: The view says whether a beetle acts in the next turn.

**Rationale**: the rule depends on counting turns. A player who has to count loses to forgetting and not to thinking. It reveals nothing that the player did not see.

## An impossible move

**Decision**: the module answers `rejected` with `blocked`. The game hears of it by `play.command_handled`.

**Rationale**: the state does not change, so there is no new view, and the [contract](../022-game-server/contracts/game-module.md) has this answer.

## Joining two journals

**Decision**: The game keeps its unsaved changes apart from the last loaded journal, and applies them to whatever is stored now.

**Rationale**: adding is right for the number of runs, the maximum for the deepest floor. Without a history of changes this is all that is needed.

**Known limit**: when the answer to a save is lost and the same save was not answered a second time either, the next save is a conflict with the own document. The run is then counted twice. The number has no value, so this is accepted.

**Alternatives**: a list of run identifiers would be exact and grow forever.
