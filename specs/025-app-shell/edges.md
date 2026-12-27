# Edge cases: App Shell

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A cache answers a guest with the dark theme with a page kept from a guest with the light theme | FR-003 | accepted | The first painted frame is dark, and the page is byte for byte the same for both | spec.md#edge-cases |  |  | 1-083ecc58 |
| The window goes from 1100 to 900 pixels while a field contains text | FR-005 | accepted | The sidebar gives way to the bar at the bottom, and the field keeps its text and the focus | spec.md#edge-cases |  |  | 1-07f35ed0 |
| A player opens a page while the wallet does not answer | FR-006 | accepted | The header says that the balance is unavailable and shows no 0. The page works | spec.md#edge-cases |  |  | 1-b962a2fa |
| A player with 1234567 beads opens a page on a phone | FR-006 | accepted | The header shows 1.2M, and the accessible name has 1,234,567 | spec.md#edge-cases |  |  | 1-b962a2fa |
| The clock of the device is 1 hour ahead and a booster ends in 2 hours | FR-006 | accepted | The header shows a remaining time of 2 hours | spec.md#edge-cases |  |  | 1-b962a2fa |
| A booster ends while the page stays open | FR-006 | accepted | The booster disappears from the header within 1 minute | spec.md#edge-cases |  |  | 1-b962a2fa |
| The element that opened a dialog is gone when the dialog closes | FR-010 | accepted | The focus is at the main content | spec.md#edge-cases |  |  | 1-74c58cec |
| Five notices arrive at once | FR-011 | accepted | Three are visible. After one is closed, the fourth appears | spec.md#edge-cases |  |  | 1-c9691b15 |
| A section gets no answer for 10 seconds | FR-012 | accepted | The placeholder gives way to an error with a button to try again | spec.md#edge-cases |  |  | 1-6678c710 |
| The backend answers with the unknown code yarn_tangled | FR-013 | accepted | A general text with the number of the request and the contact address. The code is not visible | spec.md#edge-cases |  |  | 1-05be1008 |
| The connection is lost after an action was sent and returns 5 seconds later | FR-014 | accepted | The action was sent exactly once. Failed sections load again | spec.md#edge-cases |  |  | 1-51e377d1 |
| The picture of the mascot cannot be loaded | FR-015 | accepted | The text is complete, the layout is unchanged, and no broken picture is visible | spec.md#edge-cases |  |  | 1-252926ca |
| The address starts with the language xx that is not offered | FR-019 | accepted | The page is answered as not found, without a redirect | spec.md#edge-cases |  |  | 1-a849c7e0 |
| The stored preferences have the theme purple and sound off | FR-020 | accepted | The theme follows the device, and sound stays off | spec.md#edge-cases |  |  | 1-e4e3fde5 |
| The browser refuses to store preferences | FR-020 | accepted | The dark theme applies to the open page, and the page after a reload has the defaults and works | spec.md#edge-cases |  |  | 1-e4e3fde5 |
| The device forces its own colors | FR-022 | accepted | The decorations are gone. All texts, the borders of controls and the focus stay visible | spec.md#edge-cases |  |  | 1-5f29e497 |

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
