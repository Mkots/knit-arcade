# Scenarios: Production Infrastructure

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-25

What a visitor can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.
Add a line for each outcome that matters and change those that are there. Keep the line of a kind that does not apply,
with `no`, so that a reader knows that it was considered.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|----------|------|---------|-------------|----------|-------|----------|----------|
| A visitor reaches the start page under the name without www, encrypted | success | yes | FR-010 | contracts/domains.md | test:production-infrastructure/fr-010 | | no |
| An error in the browser appears in the error tracking with its release | success | yes | FR-016 |  | test:production-infrastructure/fr-016-browser | | no |
| A deployment stops after one of two applications | failure | yes | FR-029 | contracts/operations.md | test:production-infrastructure/fr-029-interrupted | | no |
| Two deployments start at the same time | concurrency | yes | FR-026 | contracts/operations.md | test:production-infrastructure/fr-026 | | no |
| An operator deploys the tag of an earlier release in the panel | success | yes | FR-041 | contracts/operations.md | test:production-infrastructure/fr-041 | | no |
| A deployment tag is pushed and nobody asked for a deployment | validation | yes | FR-041 | contracts/operations.md | test:production-infrastructure/fr-041-push | | no |
| The tag of a deployment cannot be read | failure | yes | FR-041 | contracts/operations.md | test:production-infrastructure/fr-041-missing | | no |
| A migration fails halfway | failure | yes | FR-012 |  | test:production-infrastructure/fr-012-failure | | no |
| A migration succeeds and the new API never becomes ready | failure | yes | FR-027 |  | test:production-infrastructure/fr-027-schema | | no |
| The database is unavailable when the API starts | failure | yes | FR-008 |  | test:production-infrastructure/fr-008-dependencies | | no |
| The ephemeral store is unavailable when the API starts | failure | yes | FR-013 |  | test:production-infrastructure/fr-013-start | | no |
| The ephemeral store loses all data | recovery | yes | FR-013 |  | test:production-infrastructure/fr-013 | | no |
| The object storage is unavailable during a backup | failure | yes | FR-033 | contracts/backups.md | test:production-infrastructure/fr-033-storage | | no |
| The error tracking is unavailable when an error happens | failure | yes | FR-018 |  | test:production-infrastructure/fr-018 | | no |
| 9 percent of the disk are free | boundary | yes | FR-039 |  | test:production-infrastructure/fr-039 | | no |
| The registry does not answer during a deployment | failure | yes | FR-027 |  | test:production-infrastructure/fr-027-registry | | no |
| Pier does not answer | failure | yes | FR-005 | contracts/operations.md | test:production-infrastructure/fr-005-pier | | no |
| A release is published for a commit outside of main | validation | yes | FR-025 | contracts/operations.md | test:production-infrastructure/fr-025-refused | | no |
| A required secret is empty | validation | yes | FR-005 |  | test:production-infrastructure/fr-005 | | no |
| The token of Pier is no longer valid | authorization | yes | FR-005 | contracts/operations.md | test:production-infrastructure/fr-005-token | | no |
| The certificate of one name is not valid | failure | yes | FR-037 | contracts/domains.md | test:production-infrastructure/fr-037-certificate | | no |
| A static application is released while a page of the earlier release is open | concurrency | yes | FR-021 |  | test:production-infrastructure/fr-021 | | no |
| The publication of static files stops before the switch | failure | yes | FR-020 |  | test:production-infrastructure/fr-020-interrupted | | no |
| A rollback targets a release from before a contracting migration | validation | yes | FR-028 |  | test:production-infrastructure/fr-028-schema | | no |
| One byte of a backup is changed after it was stored | failure | yes | FR-034 | contracts/backups.md | test:production-infrastructure/fr-034-refused | | no |
| The removal of one old backup fails | failure | yes | FR-032 | contracts/backups.md | test:production-infrastructure/fr-032-failure | | no |
| Provisioning runs a second time | retry | yes | FR-003 | contracts/operations.md | test:production-infrastructure/fr-003 | | no |
| The server restarts | recovery | yes | FR-008 |  | test:production-infrastructure/fr-008 | | no |
| One of the services has stopped | failure | yes | FR-036 |  | test:production-infrastructure/fr-036-failure | | no |
| The server is lost and a copy of the backups is at another place | recovery | yes | FR-035 | contracts/backups.md | test:production-infrastructure/fr-035-recovery | | no |
| There is no data yet | empty | no | | | | | no |

- **Applies**: `yes`, `no`, or `?` until it is decided.
- **Requirement**: one number such as `FR-001`.
- **Contract**: a file in this directory, such as `contracts/api.md`. Leave it empty if there is none.
- **Tests**: IDs without a revision, separated by commas. The requirement has to list each of them under `Needs:`. Give
  an outcome a test of its own, for example `test:<group>/fr-001-declined`.
- **Projects**: the Playwright projects that have to pass, such as `phone`. Results in others do not count. If it is
  empty, the tests have to pass in every project where they run.
- **ID**: an optional column for names that repeat or change, with a value such as `S001` for each line.
- **Reviewed**: `yes` when a person has read the tests and found that they check this outcome, with a name and a date if
  you like. Set it back to `no` when the requirement or a test changes. `specknit scenarios approve` records the review
  together with what was read, so that `specknit scenarios` can tell when it is out of date.
