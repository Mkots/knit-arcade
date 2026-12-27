# Edge cases: Platform quality

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The nightly simulation stopped without a report | FR-001 | accepted | The command shows the layer as failed with the reason that no result exists, and ends with an error | spec.md#edge-cases | | | 1-329c894f |
| The Game Server changed after the last full load test | FR-001 | accepted | The command shows the load layer as outdated, names a changed file, and ends with an error | spec.md#edge-cases | | | 1-329c894f |
| A rule pays twice when a result is repeated | FR-004 | accepted | The property fails and prints the seed and a sequence that only has the steps that are needed for the defect | spec.md#edge-cases | | | 1-9afdf8ba |
| A player of the load test has 5 beads left and starts a session | FR-008 | accepted | The refusal is counted as expected and not as an error, and the player takes the refill and goes on | spec.md#edge-cases | | | 1-82beae58 |
| The Game Server is killed 2 seconds after 10 stakes were charged | FR-010 | accepted | All 10 sessions are refunded within 150 seconds, and the 10 balances are as before the charge | spec.md#edge-cases | | | 1-8973deae |
| The load test gets https://knit-arcade.win as its target | FR-011 | accepted | The program ends with an error that names the address, and no request was sent | spec.md#edge-cases | | | 1-3b7b4d73 |
| The load generator sends 97 percent of its commands in time | FR-011 | accepted | The verdict is invalid, also if every other limit is met | spec.md#edge-cases | | | 1-3b7b4d73 |
| One of five runs of the lobby takes 6 seconds | FR-012 | accepted | The median of the five runs decides, and the lobby passes if it is within the budget | spec.md#edge-cases | | | 1-7168302a |
| A new page has no type | FR-012 | accepted | The check fails and names the page | spec.md#edge-cases | | | 1-7168302a |
| A visitor leaves before any interaction | FR-014 | accepted | The page sends the other measures once, without a value for interaction to next paint | contracts/http-api.md#rules | | | 1-4d3ebc4d |
| A sender sends 61 messages in a minute | FR-014 | accepted | The first 60 are counted, and the last one is refused and not counted | contracts/http-api.md#rules | | | 1-4d3ebc4d |
| The collection answers with an error | FR-014 | accepted | The page works as before, shows nothing, and does not send the values again | contracts/http-api.md#rules | | | 1-4d3ebc4d |
| A type of page has 199 values in 28 days | FR-016 | accepted | The report says that there is not enough data for it and gives no verdict | spec.md#edge-cases | | | 1-a94f1327 |
| A player with 9 beads and a used refill wants to play | FR-017 | accepted | A casual player stops for the day. A regular player first exchanges stitches and goes on if they are enough | spec.md#edge-cases | | | 1-0a19a5dc |
| A 31st demo asks for a place while 120 paid sessions run | FR-021 | accepted | It is refused with the reason within 1 second, and no running session ends | spec.md#edge-cases | | | 1-c43a00b3 |
| The database is down during a release of the backend | FR-022 | accepted | The release fails, and the release before returns | spec.md#edge-cases | | | 1-93c1091c |
| Nine of ten seeds meet a limit | FR-019 | accepted | The run has failed, and the report names the seed, the season and the measure | spec.md#edge-cases | | | 1-6c1273b3 |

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
