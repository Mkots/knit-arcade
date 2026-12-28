# Edge cases: Command Line for the CMS

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-28

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A token is created for 91 days | FR-001 | accepted | It is refused, and no token exists | spec.md#edge-cases | | | 1-88a56c1c |
| The role of the owner loses a permission | FR-002 | accepted | The next request with the token is refused | spec.md#edge-cases | | | 1-29907820 |
| The owner of a token is deactivated and reactivated | FR-003 | accepted | The token is refused in between and works again after it, unless it has expired | spec.md#edge-cases | | | 1-49a60fc8 |
| A document in a file has a field that does not exist | FR-006 | accepted | It is refused with its name, and nothing is saved | spec.md#edge-cases | | | 1-18053530 |
| One of three pictures is too large | FR-012 | accepted | Two are uploaded, and the result says which one was refused | spec.md#edge-cases | | | 1-9c187123 |
| The connection breaks after the upload arrived | FR-013 | accepted | The tool finds the picture and reports success | spec.md#edge-cases | | | 1-361adfee |
| The connection breaks and the picture is not found | FR-013 | accepted | The tool says that the result is unknown, and does not upload again | spec.md#edge-cases | | | 1-361adfee |
| The CMS leads to another address | FR-008 | accepted | The tool does not follow it, and the token is not sent there | spec.md#edge-cases | | | 1-6e37afa0 |
| The platform is silent after a publication | FR-010 | accepted | The tool stops waiting and says that the result is not known yet | spec.md#edge-cases | | | 1-225fe223 |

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
