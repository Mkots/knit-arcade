# Research: Meteor Rush

**Feature**: [spec.md](./spec.md) | **Date**: 2026-12-27

## Phaser 4 draws, and nothing else

- **Decision**: Phaser 4 (`latest` is 4.3.0 on 2026-12-27) shows field, ship, meteors and stars. Its physics are not used.
- **Rationale**: ADR-0014 names Phaser for this game. The rules run on the server, so a second calculation in the client could only disagree. The mode `FIT` of its scale manager
  keeps the proportions of the field.
- **Alternatives**: a canvas without an engine would be enough and much smaller. It needs a replacement of an accepted decision.
- **Price**: the engine is most of the download. The budgets of platform-quality exclude the files of a game. Its size is measured during the implementation.

## Texts and buttons are elements of the page

- **Decision**: lives, time, score, questions, offers and results are DOM elements above and beside the canvas.
- **Rationale**: they get focus, scaling, contrast and assistive technology without extra work. Text in a canvas has none of this.
- **Alternatives**: texts in Phaser with a hidden copy for screen readers. Two versions of each text drift apart.

## The client shows the server a little late, and predicts nothing

- **Decision**: the client draws between the two latest states, about 50 ms behind the latest one, also for the ship.
- **Rationale**: ship and meteors are always from the same moment, so a hit on the screen is a hit in the rules. A predicted ship would be ahead of the meteors and hits would look wrong.
- **Alternatives**: prediction of the own ship reduces the felt delay. Look at it again if people on normal connections find the ship slow. No measurement exists.

## Continuous target instead of single moves

- **Decision**: a command is a target or a stop. A held key sends the edge as target, its release a stop.
- **Rationale**: one shape for keyboard, mouse and finger. A lost or late command does not move the ship to a wrong place for long, because the next one replaces it.
- **Alternatives**: "left" and "right" with a duration need the same corrections and do not fit a finger.

## Passages instead of free random positions

- **Decision**: meteors fall in 8 lanes, and each wave leaves 3 lanes beside each other free, near the passage before.
- **Rationale**: freely placed meteors produce runs that nobody can survive. With passages, it follows from the numbers that a way exists: one lane is shared by two successive waves, and the ship crosses 2 lanes in
  0.3 seconds, while the height of the ship is free for at least 0.6 seconds between two waves.
- **Alternatives**: checking each generated run for a way costs more and is harder to explain.

## Balance

- **Decision**: the numbers of the specification.
- **Rationale**: a sketch of the rules with simple programs, 1000 seeds each, gave these results:

| Player | Median performance | 10 % to 90 % | Median time of play |
|---|---|---|---|
| Never moves | 104 | 50 to 195 | 19 s |
| weak | 283 | 175 to 400 | 42 s |
| average | 487 | 300 to 733 | 62 s |
| strong | 900 | 625 to 1000 | 111 s |
| Sees everything at once and never errs | 1000 | 1000 to 1000 | 120 s |

- **Limits of this sketch**: the skills are invented, no person played, and the sketch is not in the repository. It shows that the values of FR-021 can be reached, and nothing about people.
- **Known**: strong players are above the 667 at which a stake is returned. This is the known weakness of the economy that skill and programs win.

## Checked and not checked

| Statement | State |
|---|---|
| Version of Phaser, its license MIT, and types in the package | Checked in the registry and its repository |
| `Phaser.Scale.FIT`, `generateTexture`, and that a hidden page only pauses drawing in Phaser | Checked in its documentation. Not tried |
| `games/*/server` is no package of the workspace yet, and the game may only import the SDK | Checked in `pnpm-workspace.yaml` and `fallow.toml` |
| Names, payloads and limits of the methods, the play protocol and the module | Checked in the contracts of 006 and 022, which are designed and not built |
| Size and speed of Phaser on a cheap phone | Not checked |
| `fast-check` with Vitest 5 | Assumed. Platform-quality introduces it |
