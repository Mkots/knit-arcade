# Edge cases: Game integration

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| The game reports a second time that it is ready | FR-003 | accepted | Still one session and one charge | spec.md#edge-cases | | | 1-90efec51 |
| A link to the play page is opened without a choice | FR-003 | accepted | Nothing is charged, and the visitor gets to the page of the game | spec.md#clarifications | | | 1-90efec51 |
| A game from the file is opened without a choice | FR-003 | accepted | The demo opens, and nothing is charged | spec.md#clarifications | | | 1-90efec51 |
| The game is connected for 60 seconds without being ready | FR-004 | accepted | The game is closed, the visitor learns that nothing was charged, and can try again | spec.md#edge-cases | | | 1-9bd75dbc |
| A command during a pause | FR-005 | accepted | Refused with `not_playing`, and the Game Server never gets it | spec.md#edge-cases | | | 1-c702374b |
| The 31st command within one second | FR-006 | accepted | Refused with `rate_limited`. The 30 before it arrive without a gap | spec.md#edge-cases | | | 1-d0873230 |
| A message of 65 537 bytes | FR-006 | accepted | Refused with `message_too_large`, and the next message works. One of 65 536 bytes is accepted | spec.md#edge-cases | | | 1-d0873230 |
| The game reloads in its frame during a session | FR-008 | accepted | It gets the present state of the same session, and nothing is charged | spec.md#edge-cases | | | 1-2d238dc2 |
| The same session is opened in another tab | FR-008 | accepted | The game goes on there. The earlier page closes its frame and says why | spec.md#edge-cases | | | 1-2d238dc2 |
| Two quick taps at the moment when the confirmation opens | FR-011 | accepted | Neither confirms nor refuses. The confirmation stays open | spec.md#edge-cases | | | 1-ab750772 |
| A second purchase request while a confirmation is open | FR-011 | accepted | Declined with `purchase_in_progress`, and the open confirmation stays | spec.md#edge-cases | | | 1-ab750772 |
| The offer of a continue ends while the confirmation is open | FR-012 | accepted | The confirmation closes, nothing is charged, and the game gets `expired` | spec.md#edge-cases | | | 1-0b38c7f3 |
| The page is loaded again after a continue was paid and before it was applied | FR-012 | accepted | The continue is applied without a question, charged once, and the game goes on | spec.md#edge-cases | | | 1-0b38c7f3 |
| The player leaves while a continue is offered | FR-009 | accepted | The session ends as `defeated`, and no continue is charged | spec.md#edge-cases | | | 1-8def55cb |
| The start of a charged session is not confirmed at first | FR-003 | accepted | The page sends a new ticket, also one with the purpose `resume`. The game begins with `resumed: false`, and there is one charge | spec.md#edge-cases | | | 1-90efec51 |
| The Game Server is lost and the refund arrives after 75 seconds | FR-007 | accepted | The page still waits, and shows the refund | spec.md#edge-cases | | | 1-d27b86f9 |
| The frame disappears while the focus is inside of it | FR-021 | accepted | The focus is on the heading of the message | spec.md#edge-cases | | | 1-b2d341bf |
| The tournament has ended when the extra attempt is confirmed | FR-013 | accepted | Declined with `not_available`. No session starts, also none outside of the tournament | spec.md#edge-cases | | | 1-3d9e4df2 |
| The answer to a confirmed purchase is lost | FR-014 | accepted | The same purchase is repeated, charged once, and the game gets `completed` | spec.md#edge-cases | | | 1-a285bd8d |
| An answer of the platform contains a balance | FR-019 | accepted | The game gets the message without it | spec.md#functional-requirements | | | 1-89790ce8 |
| The sign-in session ends while a game is running | FR-020 | accepted | Saving fails with `sign_in_required`, and the game session goes on | spec.md#edge-cases | | | 1-f04032b2 |
