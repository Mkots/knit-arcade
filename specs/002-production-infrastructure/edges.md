# Edge cases: Production Infrastructure

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-25

What was decided about edge cases, and what is still open. `/specknit-edges` proposes the cases, and `specknit edges` shows
where each one stands. The tests of an accepted case are in `scenarios.md`, on a line with the same name and requirement.

| Case | Requirement | Decision | Expected | Source | Reason | Decided by | Checked against |
|------|-------------|----------|----------|--------|--------|------------|-----------------|
| A deployment stops after one of two applications | FR-029 | accepted | Each application serves one complete release, and the same deployment again completes the other one | spec.md#edge-cases | | | 1-ed5fb7c6 |
| Two deployments start at the same time | FR-026 | accepted | The second one waits or stops, and changes nothing meanwhile | spec.md#edge-cases | | | 2-d547eb5d |
| An operator deploys the tag of an earlier release in the panel | FR-041 | accepted | Exactly the images of that release run, and the other applications are untouched | contracts/operations.md#deployment-tag | | | 1-4db8faae |
| A deployment tag is pushed and nobody asked for a deployment | FR-041 | accepted | Pier starts no deployment | contracts/operations.md#deployment-tag | | | 1-4db8faae |
| The tag of a deployment cannot be read | FR-041 | accepted | The deployment fails, and the running release was never stopped | spec.md#edge-cases | | | 1-4db8faae |
| A migration fails halfway | FR-012 | accepted | Its changes are undone, the API of the release before keeps serving, and the deployment fails | spec.md#edge-cases | | | 1-3d2ec3e0 |
| A migration succeeds and the new API never becomes ready | FR-027 | accepted | The API of the release before returns, works with the newer schema, and the deployment fails | spec.md#edge-cases | | | 1-324a5051 |
| The database is unavailable when the API starts | FR-008 | accepted | The API runs, is not ready, and becomes ready after the database returned, without help | spec.md#edge-cases | | | 1-aceaa94e |
| The ephemeral store is unavailable when the API starts | FR-013 | accepted | The API runs, is not ready, and becomes ready after the store returned, without help | spec.md#edge-cases | | | 1-29c23fe1 |
| The ephemeral store loses all data | FR-013 | accepted | The API becomes ready again without help, and the data in the database is unchanged | spec.md#edge-cases | | | 1-29c23fe1 |
| The object storage is unavailable during a backup | FR-033 | accepted | The platform serves, the backup fails, and the status shows it | spec.md#edge-cases | | | 1-bd238030 |
| The error tracking is unavailable when an error happens | FR-018 | accepted | The visitor gets the same answer as with it, and the report is lost | spec.md#edge-cases | | | 1-19258888 |
| 9 percent of the disk are free | FR-039 | accepted | A deployment and a backup stop before they write, and name the free space | spec.md#edge-cases | | | 1-183feab4 |
| The registry does not answer during a deployment | FR-027 | accepted | The deployment fails, and the running release was never stopped | spec.md#edge-cases | | | 1-324a5051 |
| Pier does not answer | FR-005 | accepted | The deployment stops without a change, and names Pier as the reason | spec.md#edge-cases | | | 1-8003f47d |
| A release is published for a commit outside of main | FR-025 | accepted | No image is built and nothing is deployed | spec.md#edge-cases | | | 2-50fbb7af |
| A required secret is empty | FR-005 | accepted | The deployment stops before a change and names the secret without its value | spec.md#edge-cases | | | 1-8003f47d |
| The token of Pier is no longer valid | FR-005 | accepted | The deployment stops before a change, and the running release is untouched | spec.md#edge-cases | | | 1-8003f47d |
| The certificate of one name is not valid | FR-037 | accepted | The check of production fails for this name and still checks the others | spec.md#edge-cases | | | 1-3896f0b3 |
| A static application is released while a page of the earlier release is open | FR-021 | accepted | The open page can still load a hashed file that it has not loaded before | spec.md#edge-cases | | | 1-b559d976 |
| The publication of static files stops before the switch | FR-020 | accepted | The release before is served completely, and the next publication succeeds | spec.md#edge-cases | | | 1-2ec4b6a8 |
| A rollback targets a release from before a contracting migration | FR-028 | accepted | It is refused, names the migration, and the running release is untouched | spec.md#edge-cases | | | 1-52ad79f3 |
| One byte of a backup is changed after it was stored | FR-034 | accepted | The restoration is refused before anything changes, and the backup before it can be restored | spec.md#edge-cases | | | 1-3ef4d152 |
| The removal of one old backup fails | FR-032 | accepted | All backups to keep are still there, and the operation reports the failure | spec.md#edge-cases | | | 1-5aa938ea |
| Provisioning runs a second time | FR-003 | accepted | Data, credentials and the start times of all services are unchanged | spec.md#edge-cases | | | 1-e159fd96 |
| The server restarts | FR-008 | accepted | All services become healthy without help, and the data is there | spec.md#edge-cases | | | 1-aceaa94e |
| One of the services has stopped | FR-036 | accepted | The status names it as failed and the others as healthy | spec.md#edge-cases | | | 1-4f24c38f |
| The server is lost and a copy of the backups is at another place | FR-035 | accepted | A new environment is provisioned and restored from the copy, with equal content | spec.md#edge-cases | | | 1-1f30023b |
| A game uses a protocol version that the platform does not support | FR-037 | not applicable | | | The connection of games belongs to the engineering foundation, whose FR-011 decides and tests this | | 1-3896f0b3 |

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
