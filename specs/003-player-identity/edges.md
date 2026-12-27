# Edge cases: Player Identity

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The answer of a registration is lost and the browser repeats it with the same key and inputs | FR-002 | accepted | The same account answers, with a new sign-in session and one starting balance | spec.md#edge-cases | | | 1-087bf467 |
| The starting balance cannot be written during a registration | FR-002 | accepted | The registration fails, no account, nickname or key remains, and the same address can register afterwards | spec.md#edge-cases | | | 1-087bf467 |
| An address with 254 characters, then one with 255 | FR-003 | accepted | The first one registers, the second one is refused as invalid | spec.md#edge-cases | | | 1-8c2bd3a8 |
| All 10 generated nicknames are taken | FR-005 | accepted | The answer is `unavailable`, and no account exists | spec.md#edge-cases | | | 1-b3e2fbd4 |
| A session is used on days 29, 58 and 87, and again on day 90 | FR-006 | accepted | The first three requests are those of the player, the last one is that of a guest | spec.md#edge-cases | | | 1-36c4271f |
| The page to return to after a sign-in is //evil.example/play | FR-006 | accepted | The player arrives in the lobby of the platform | spec.md#edge-cases | | | 1-36c4271f |
| A sign-out carries the origin http://knit-arcade.win instead of https | FR-008 | accepted | The answer is `forbidden`, and the player stays signed in | contracts/gateway.md#from-the-browser-to-the-web-application | | | 1-3747db6a |
| One reset link is used by two requests at the same instant | FR-010 | accepted | One password is set, and the other request gets `link_invalid` | spec.md#edge-cases | | | 1-2c057db0 |
| A mail scanner opens a confirmation link and never presses the button | FR-012 | accepted | The address stays unconfirmed, no bonus is granted, and the link still works | spec.md#clarifications | | | 1-52d1f4e4 |
| An address is confirmed, changed to a second one, and that one is confirmed too | FR-013 | accepted | The ledger has one bonus for this account | spec.md#edge-cases | | | 1-85ac93be |
| Two accounts request new@example.com and both confirm it | FR-014 | accepted | The first one has the address. The second one gets `email_taken` and keeps its old address | spec.md#edge-cases | | | 1-25c24586 |
| The mail server is down for 61 minutes after a reset was requested | FR-015 | accepted | The email is given up and reported to the operator without its address, and does not arrive later | spec.md#edge-cases | | | 1-084764f9 |
| A paid session starts while the account is being deleted | FR-017 | accepted | Either the deletion is refused with `open_game_session`, or the start is refused. Never both succeed | spec.md#edge-cases | | | 1-b622105e |
| A block until 12:00 and sign-ins one millisecond before and exactly at 12:00 | FR-019 | accepted | The first sign-in is refused with `account_blocked`, the second one succeeds | spec.md#edge-cases | | | 1-557d6329 |
| The store of the counters stops between two wrong passwords | FR-020 | accepted | Sign-ins go on, and the sixth wrong one after the stop is refused with `rate_limited` | spec.md#edge-cases | | | 1-0c9a3784 |
| The answer to a request with the old session arrives after a new sign-in | FR-007 | accepted | The browser keeps the new session, and the next request is that of the new sign-in | contracts/gateway.md#from-the-platform-api-back-to-the-browser | | | 1-30dfa63f |
| A block whose end is the present instant | FR-019 | accepted | The answer is `invalid_request`, the account is not blocked, and its sessions go on | spec.md#edge-cases | | | 1-557d6329 |
| The tenth registration of a network address is repeated because its answer was lost | FR-020 | accepted | The same account answers with a new session, and an eleventh registration with another key is refused with `rate_limited` | spec.md#edge-cases | | | 1-0c9a3784 |
| A player signs out in one tab while another tab shows the wallet | FR-021 | accepted | The other tab shows no data of the player any more and loads again as that of a guest | spec.md#edge-cases | | | 1-ab99699b |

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
