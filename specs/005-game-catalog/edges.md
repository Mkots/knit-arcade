# Edge cases: Game Catalog

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A definition has an unknown category and an origin that is not trusted | FR-002 | accepted | Refused with `unknown_reference` and `origin_not_trusted`, each with its field. The version before stays in force | spec.md#edge-cases | | | 1-256557cc |
| The origin of a published game is removed from the trusted origins | FR-003 | accepted | The game is neither in the catalog nor playable, and its address is not given out for an open session either | spec.md#edge-cases | | | 1-af05481a |
| A second document uses the identifier of an existing game | FR-004 | accepted | Refused with `not_unique`. The game keeps its document and its version | spec.md#edge-cases | | | 1-6b10909c |
| Version 7 arrives after version 8 was accepted | FR-005 | accepted | Refused with `version_outdated` and the number 8. Version 8 stays in force | spec.md#edge-cases | | | 1-5f079fb6 |
| A game is hidden while a paid session is being charged | FR-007 | accepted | If the start commits first, the session exists and can end. Otherwise the start is refused and nothing is charged | spec.md#edge-cases | | | 1-3ee7f0a0 |
| A player reconnects to an open paid session after the game was hidden | FR-007 | accepted | The session gets the address, the rules and the limits of the version it started with | spec.md#edge-cases | | | 1-3ee7f0a0 |
| Two published games have the position 10 | FR-009 | accepted | The title decides about the order, and with equal titles the identifier | spec.md#edge-cases | | | 1-cdfc9933 |
| A visitor with reduced motion points at a card | FR-009 | accepted | Its cover stands still. Without reduced motion it moves by at most 12 pixels and nothing else on the page moves | spec.md#edge-cases | | | 1-cdfc9933 |
| The address names a category that does not exist | FR-010 | accepted | The whole catalog is shown, and no category is marked as chosen | spec.md#edge-cases | | | 1-91051975 |
| A game that was only ever accepted as hidden is opened | FR-012 | accepted | Answer and page are the same as for an identifier that does not exist | spec.md#edge-cases | | | 1-009c7a0b |
| A player with 60 beads opens the launch panel | FR-014 | accepted | The stakes 10, 20 and 50 can be chosen, 100 cannot | spec.md#user-story-2---understand-and-start-a-game-priority-p1 | | | 1-e0665cd4 |
| A player with 9 beads opens the launch panel | FR-014 | accepted | No stake can be chosen, the daily refill is linked, and the demo can be started | spec.md#edge-cases | | | 1-e0665cd4 |
| A player has an open paid session in another game | FR-014 | accepted | The panel names the other game and leads to its session. It offers no stake, but the demo | spec.md#edge-cases | | | 1-e0665cd4 |
| A tournament has ended and its result is not determined yet | FR-015 | accepted | It is not on the page of its game, and the next running one takes its place | spec.md#edge-cases | | | 1-2a6f9e84 |
| The ranking does not answer for 10 seconds | FR-016 | accepted | Only the ranking says that it failed and offers to try again. The game could be started all the time | spec.md#edge-cases | | | 1-cab3e956 |
| The backend is down and the last copy is 61 minutes old | FR-018 | accepted | The page is temporarily unavailable with a way to try again. With a copy of 60 minutes it is shown | spec.md#edge-cases | | | 1-0b3524fd |
| A game is in the file and was hidden in the catalog | FR-019 | accepted | It is not opened. The file has no effect | spec.md#edge-cases | | | 1-3f182db6 |

- **Case**: the input or the sequence of events, such as `Withdraw $9.99 with sufficient funds`. Do not rename it, because
  `scenarios.md` and `tasks.md` refer to it by this name.
- **Requirement**: one number such as `FR-001`.
- **Decision**: `accepted` if the expected result is defined, `open` until somebody decides, `dismissed` if the case is
  left out on purpose, `not applicable` if it cannot happen.
- **Expected**: the result that can be observed, or the question while the case is open.
- **Source**: the document that defines the result, such as `spec.md#clarifications` or `contracts/api.md`. An accepted
  case needs it.
- **Reason**: why a case is dismissed or not applicable. Both need it.
- **Decided by**: the person, with a date if you like. A dismissed case needs it.
- **Checked against**: the fingerprint of the requirement that `specknit edges` shows. If the requirement changes
  afterwards, the case needs another look.
