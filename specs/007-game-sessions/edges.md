# Edge cases: Game Sessions

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| Start with a stake of 30 | FR-001 | accepted | Refused as invalid. The balance is unchanged and no session exists | spec.md#edge-cases | | | 1-9e8135f0 |
| Start with a stake of 50 and a balance of 40 | FR-001 | accepted | Refused with the reason that the balance is too small. The balance stays 40 and no session exists | spec.md#edge-cases | | | 1-9e8135f0 |
| The same key with a stake of 10 and then of 20 | FR-002 | accepted | The second start is refused as a conflict. One session with a stake of 10 exists, and 10 beads are charged | spec.md#edge-cases | | | 1-2b2dff25 |
| Two tabs start at the same instant with different keys | FR-003 | accepted | One session and one charge. The other tab is refused and gets the identifier of the open session | spec.md#edge-cases | | | 1-0a696674 |
| The tournament ends between the choice of the stake and the start | FR-004 | accepted | The start is refused before the charge, with the reason that the tournament is not running | spec.md#edge-cases | | | 1-d78df324 |
| A player starts for a tournament that is being finalized while others start | FR-004 | accepted | The other players start without waiting for the tournament. The start for this tournament waits and is then refused, without a charge | spec.md#edge-cases | | | 1-d78df324 |
| Two players start while 119 sessions are open | FR-005 | accepted | One session starts, the other start is refused because the arena is full, and its player is not charged | spec.md#edge-cases | | | 1-ea6e9e2d |
| A ticket is used 60 seconds after it was issued | FR-007 | accepted | It is refused as expired. Another ticket is issued without a charge | spec.md#edge-cases | | | 1-77752869 |
| The player cancels at the instant when the game starts | FR-009 | accepted | Either the session is refunded and the start is refused, or it runs and the cancellation is refused | spec.md#edge-cases | | | 1-2906764c |
| A continue costs 10 beads and the balance is 9 | FR-010 | accepted | The purchase is refused, the balance stays 9, and the offer stays open until its time ends | spec.md#edge-cases | | | 1-37c82933 |
| A defeat with an offer is reported 781 seconds after the charge | FR-010 | accepted | No continue is offered, and a purchase is refused without a charge | spec.md#functional-requirements | | | 1-37c82933 |
| A renewal arrives between the purchase of a continue and its ticket | FR-010 | accepted | The answer has the remaining times of the offer, the ticket is accepted, and the same game goes on | contracts/session-reports.md#lease | | | 1-37c82933 |
| A continue is bought and the offer has ended on the Game Server | FR-011 | accepted | The session is settled as defeated, the price of the continue is returned, and the spend is the stake | spec.md#edge-cases | | | 1-6adabb0a |
| A game without a shortest duration is completed after 1 second | FR-013 | accepted | The result is accepted and settled | contracts/session-reports.md#result | | | 1-859fb507 |
| The account is blocked while its session is active | FR-015 | accepted | The session is settled with payout, stitches and XP like any other | spec.md#edge-cases | | | 1-38f29e4c |
| Granting the XP fails during the settlement | FR-015 | accepted | Nothing of the settlement is stored, the session stays open, and the repeated report settles it | spec.md#edge-cases | | | 1-38f29e4c |
| The player leaves while a continue is offered | FR-016 | accepted | The session is settled as defeated with the score so far, and not refunded | spec.md#edge-cases | | | 1-d119a18a |
| The platform is down for 5 minutes while a game ends | FR-017 | accepted | The session is settled with its result after the return, and not refunded | spec.md#edge-cases | | | 1-ab9f17bf |
| The start is accepted and no page waits for it | FR-017 | accepted | The session can be begun with a new ticket for 60 seconds. Without one it is refunded with the full stake | contracts/session-reports.md#lease | | | 1-ab9f17bf |
| The result arrives after the refund | FR-018 | accepted | The report is refused and recorded, and no value changes | spec.md#user-story-2---get-the-beads-back-after-a-failure-priority-p1 | | | 1-b6105529 |
| Result and refund arrive at the same instant | FR-018 | accepted | The session has the end that was stored first, and exactly its value | spec.md#edge-cases | | | 1-b6105529 |
| A session is charged at 23:59:59.999 on 31 January and settled on 1 February | FR-019 | accepted | Its event has the instant in January as its cause and the one in February as its settlement | spec.md#edge-cases | | | 1-3c6a3f19 |
| One of two consumers fails ten times | FR-019 | accepted | The other consumer has processed the event once. An alarm is raised, and the failing one gets the event again | contracts/domain-events.md#consuming | | | 1-3c6a3f19 |
| An event ends the process each time a consumer handles it | FR-019 | accepted | Each attempt is counted, with pauses between them. After 10 an alarm is raised, and events of other accounts are processed | contracts/domain-events.md#consuming | | | 1-3c6a3f19 |
| A session is settled before the last season was closed | FR-020 | accepted | Its page shows the stitches of the settlement, says that a difference can follow, and leads to the loyalty page | contracts/http-api.md#the-session | | | 1-eedb4dd8 |
| The player deletes the account while a session is open | FR-021 | accepted | The deletion is refused with the code open_game_session, and nothing is deleted | spec.md#edge-cases | | | 1-030d89e5 |
| The Game Server reports the result of a demo session | FR-006 | not applicable | | contracts/session-reports.md#rules-for-all-reports | The Game Server has no identifier for a demo session that the platform knows, and never reports one. Such a report would be answered like one about an unknown session | | 1-17fd5f80 |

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
