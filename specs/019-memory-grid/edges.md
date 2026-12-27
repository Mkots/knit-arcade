# Edge cases: Memory Grid

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Cards 1, 2 and 3 are selected before the first answer arrives | FR-002 | accepted | Cards 1 and 2 make the first turn, and card 3 begins the second one, as if there had been a pause between them | spec.md#edge-cases | | | 1-0271ffd1 |
| Card 6 is selected twice as the second card of a turn | FR-003 | accepted | One mismatch is counted, and both cards of the turn stay visible | spec.md#edge-cases | | | 1-973f6e03 |
| Card 17 is requested | FR-003 | accepted | The request is refused. Cards, mismatches and score are as before | spec.md#edge-cases | | | 1-973f6e03 |
| Card 16 for the last pair is selected when 180 seconds are over | FR-006 | accepted | The card stays closed, the attempt is defeated with a score of 350, and no continue is allowed | spec.md#edge-cases | | | 1-f9a3b788 |
| The second continue is used up by mismatch 16 | FR-007 | accepted | The attempt is defeated again. Found pairs and play time are as at the defeat | spec.md#edge-cases | | | 1-4350f223 |
| The last pair is found after 9 mismatches | FR-008 | accepted | The attempt is completed with a score of 460 | spec.md#edge-cases | | | 1-1868c751 |
| The last pair is found after one continue and 12 mismatches | FR-008 | accepted | The attempt is completed with a score of 400, without a bonus | spec.md#edge-cases | | | 1-1868c751 |
| The player leaves with 3 found pairs | FR-009 | accepted | There is one result: abandoned with a performance of 150 | spec.md#edge-cases | | | 1-f8875e0f |
| The player ends the attempt with 5 found pairs while a continue is offered | FR-009 | accepted | There is one result: defeated with a performance of 250 | spec.md#edge-cases | | | 1-f8875e0f |
| No quest and no achievement belongs to the game | FR-014 | accepted | The area says that there is nothing for this game today, and the attempt goes on | spec.md#edge-cases | | | 1-88f7e7b5 |
| The list of progress fails during an attempt | FR-014 | accepted | Only this area shows an error and offers another try. The attempt goes on | spec.md#edge-cases | | | 1-88f7e7b5 |
| The platform sets the language de | FR-015 | accepted | All texts are in English, and nothing is empty | spec.md#edge-cases | | | 1-4ed04d71 |
| The connection of a paid attempt returns after 20 seconds | FR-020 | accepted | The board is closed for input meanwhile. Afterwards it shows the state of the server with the same remaining play time | spec.md#edge-cases | | | 1-ecad6a5f |
| The connection of a demo attempt is lost | FR-020 | accepted | The game says that the attempt is over, and offers a new one | spec.md#edge-cases | | | 1-ecad6a5f |
| The game is opened without a page of the platform | FR-020 | accepted | A message for players explains it, and no card is shown | spec.md#edge-cases | | | 1-ecad6a5f |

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
