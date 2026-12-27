# Edge cases: Meteor Rush

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The ship has 1 life and touches a star and a meteor in the same step | FR-004 | accepted | The star is collected, then the run is defeated. The score contains the 50 points | spec.md#edge-cases | | | 1-195187f4 |
| Two meteors touch the ship with 3 lives in the same step | FR-005 | accepted | 2 lives are left | spec.md#edge-cases | | | 1-a341b749 |
| A meteor still touches the ship when its protection ends | FR-005 | accepted | The first step without protection takes 1 life | spec.md#edge-cases | | | 1-a341b749 |
| The last life is lost in step 2400 | FR-007 | accepted | The run is completed, and no continue is offered | spec.md#edge-cases | | | 1-db38fd60 |
| A continue is bought while 1 star is on the field | FR-009 | accepted | The star stays and can be collected, all meteors are gone | spec.md#edge-cases | | | 1-12b77646 |
| The last life is lost with 9.95 seconds of play left | FR-009 | accepted | The run is defeated without an offer. With exactly 10 seconds left, a continue is allowed | spec.md#edge-cases | | | 1-12b77646 |
| A command has the target 1e999, the target left or an unknown kind | FR-010 | accepted | Each one is refused, and the run is the same as without it | spec.md#edge-cases | | | 1-eb50626c |
| The left key is pressed and released while the right key is held | FR-012 | accepted | The ship moves left, and after the release right again | spec.md#edge-cases | | | 1-c4bac90b |
| The window loses the focus while the left key is held | FR-012 | accepted | A stop is sent, and the run goes on | spec.md#edge-cases | | | 1-c4bac90b |
| A continue is declined because the balance is too low | FR-014 | accepted | The offer stays with the time that is left and a message, and no life is added | spec.md#edge-cases | | | 1-7ed5c8d2 |
| The browser refuses sound before the first input | FR-015 | accepted | The run starts silent without an error, and the next sound after the first input is heard | spec.md#edge-cases | | | 1-9d37d34b |
| The tab is hidden for 5 seconds during a run | FR-018 | accepted | The run went on meanwhile, and the present state is shown at once | spec.md#edge-cases | | | 1-f1f0ef85 |
| The session ends because of a technical failure | FR-018 | accepted | A message without a score and without a statement about the stake | spec.md#edge-cases | | | 1-f1f0ef85 |
| The game is opened without a page around it | FR-019 | accepted | A message says that the game has to be opened in the arcade | spec.md#edge-cases | | | 1-928d24f5 |
| The run ends while the game asks whether to leave | FR-020 | accepted | The question disappears, and the result of the run is shown | spec.md#edge-cases | | | 1-716528dd |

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
