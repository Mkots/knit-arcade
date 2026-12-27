# Research: Memory Grid

**Feature**: [spec.md](./spec.md) | **Date**: 2026-12-27

## The client uses the DOM without a framework

- **Decision**: buttons, CSS and small functions. No library for rendering.
- **Rationale**: ADR-0014 names TypeScript without a framework for this game. 16 elements that never move need no virtual tree, and changing them in place keeps the focus.
- **Alternatives**: React, which the platform uses, is more than ten times the size of the game code and may not be shared with the platform anyway. A canvas would need a second, hidden structure for screen readers.

## Different cards stay open until the next selection

- **Decision**: no timer closes a mismatch.
- **Rationale**: a fixed time is too short for some players and too long for others, and would be a second thing that depends on speed. Without it, the rules have no race between a timer and a selection.
- **Alternatives**: closing after about one second is the usual behaviour. It needs a finer step of time and a rule for selections meanwhile.

## One step per second

- **Decision**: the module asks for one step of time per second.
- **Rationale**: the only effect of time is the end after 180 seconds. A step is exact there, because selections are handled between steps. One view per second and attempt is a small load.
- **Alternatives**: more steps change nothing that a player sees. A clock in the module would break the rule that time is passed in.

## The seed reaches every order

- **Decision**: use `seedRandom` and `nextInt` of `packages/game-module`, with the seed of 128 bits of its contract.
- **Rationale**: `16! / 2^8` is 81 729 648 000 orders, more than the 4 294 967 296 values of 32 bits. A remainder of a division would also favour low positions slightly.
- **Alternatives**: a smaller seed deals only a part of all orders. Nobody would notice, but the requirement would be wrong.

## A grid with one tab stop

- **Decision**: role `grid`, rows and cells, with a button in each cell and a moving `tabindex`.
- **Rationale**: this is the pattern of the ARIA Authoring Practices for a set of controls in two dimensions. Screen readers tell row and column, and the names of the cards say them as well, because not all do.
- **Alternatives**: 16 tab stops are slow. `aria-activedescendant` has weaker support on phones.
- **Assumed**: the behaviour with VoiceOver and TalkBack is not measured. The check by hand in the specification covers VoiceOver.

## Balance

- **Decision**: keep the numbers of the brief for score and limits.
- **Rationale**: a sketch with a player who forgets a seen card with a chance of 30, 20 or 10 percent for each turn gave medians of about 250, 520 and 640 in 20 000 attempts each. All three together have a median of 520, inside of the target of 400 to 600.
- **Limits of this sketch**: no limit of time, no real people, one strategy. It is not in the repository and proves nothing. Platform-quality repeats it with the real rules.
- **Known**: perfect memory gives 736 on average, which is above the 667 at which a stake is returned.

## Checked and not checked

| Statement | State |
|---|---|
| Phaser and PixiJS are not needed, and the rules of Fallow forbid them in this game | Checked in `tools/fallow-rules.jsonc` |
| The workspace includes `games/*` and not `games/*/server` | Checked in `pnpm-workspace.yaml` |
| The game may only import the SDK today | Checked in `fallow.toml`. ADR-0026 adds the messages |
| Names and payloads of the methods for games, the module contract and the play protocol | Checked in the contracts of 006 and 022 |
| The page learns the version of the game client that the play protocol asks for | Open in the contract of 006, where `play.ready` has no payload. Assumed: the client gives its version with `play.ready` |
| The lost connection of a demo reaches the game as `play.ended` with `failed` | Assumed. The contracts of 006 and 022 say only that the demo ends |
| `fast-check` works with Vitest 5 | Assumed. Platform-quality introduces it |
