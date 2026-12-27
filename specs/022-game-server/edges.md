# Edge cases: Game Server

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The same ticket arrives twice at the same time | FR-005 | accepted | One connection gets the game, the other one `ticket_used`, and the start is reported once | spec.md#edge-cases | | | 1-74bf3fd9 |
| The Platform API does not confirm a start for 10 seconds | FR-005 | accepted | The page gets `unavailable`, and the module was never asked to create a game | contracts/play-protocol.md#start-of-a-paid-session | | | 1-74bf3fd9 |
| The Platform API confirms a start after 11 seconds | FR-005 | accepted | No game is created and no lease is renewed. A new ticket at second 20 begins the game with its first state, and without one the server forgets the session after 60 seconds | contracts/play-protocol.md#start-of-a-paid-session | | | 1-74bf3fd9 |
| Command 3 arrives after command 1 | FR-007 | accepted | Nothing is applied. The client gets the full state with 1 as the last handled number, and command 2 is applied next | contracts/play-protocol.md#order | | | 1-72034e3a |
| A client reads nothing while 200 states are made | FR-008 | accepted | When it reads again, it gets the newest state and skips older ones | spec.md#edge-cases | | | 1-faccaed3 |
| The worker is 8 steps late | FR-010 | accepted | 5 steps are made up at once, 3 are left out, and the next step comes after one step length | contracts/game-module.md#time | | | 1-f38e0adc |
| A session is resumed after the server restarted | FR-012 | accepted | The page gets `unknown_session`, which differs from the reasons for a wrong ticket, and no game is created | spec.md#edge-cases | | | 1-24638bc3 |
| A ticket for a continue arrives after the offer ended | FR-013 | accepted | The page gets `continue_expired`, and the result has no applied continue | contracts/play-protocol.md#errors-that-keep-the-connection | | | 1-f935871a |
| The connection is lost while a continue is offered | FR-013 | accepted | The time of the offer goes on. A return within it sees the offer with the rest of the time, and without a return the outcome is `defeated` | spec.md#edge-cases | | | 1-f935871a |
| The Platform API is down for 2 minutes when a game ends | FR-015 | accepted | The player sees the result at once. After the return, the platform gets one result with the identifier of the first try | spec.md#edge-cases | | | 1-d0608fdf |
| The Platform API refuses a result as implausible | FR-015 | accepted | The session is reported as failed once, and the result is not sent again | spec.md#edge-cases | | | 1-d0608fdf |
| The Platform API closes a session that is still running | FR-016 | accepted | The page gets `session_closed`, the game ends, and no result is reported | spec.md#edge-cases | | | 1-2df6ff5e |
| A module runs in an endless loop | FR-017 | accepted | After 2 seconds its worker is ended, its paid sessions are reported with `module_unresponsive`, and the game is available again | contracts/game-module.md#errors | | | 1-e60b24d3 |
| A module allocates memory without an end | FR-017 | accepted | Its worker is ended, its paid sessions are reported with `module_crash`, and sessions of another game go on | contracts/game-module.md#errors | | | 1-e60b24d3 |
| A module returns a performance of 1001 | FR-017 | accepted | This session is reported with `module_crash` and without a result. Another session of the same game goes on | contracts/game-module.md#errors | | | 1-e60b24d3 |
| The Platform API does not answer during a shutdown | FR-018 | accepted | The server ends within 10 seconds, and the players were told `shutdown` | spec.md#edge-cases | | | 1-39958849 |
| A player pays for a continue that is never applied | FR-013 | not applicable | | | Returning its price belongs to game-sessions, whose FR-011 decides it | | 1-f935871a |
| A demo session is resumed after a lost connection | FR-012 | not applicable | | | A demo ends with its connection, as FR-006 says, so there is no ticket and nothing to resume | | 1-24638bc3 |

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
