# Scenarios: Fast Verification

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a contributor or a maintainer can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|---|---|---|---|---|---|---|---|
| Every test file of a divided suite runs exactly once | success | yes | FR-001 | | test:fast-verification/fr-001 | | no |
| A run without one of the parts is incomplete | failure | yes | FR-001 | | test:fast-verification/fr-001-parts | | no |
| A job that fails, is cancelled or is skipped makes the verdict fail | failure | yes | FR-002 | | test:fast-verification/fr-002 | | no |
| All suites start at once | success | yes | FR-003 | | test:fast-verification/fr-003 | | no |
| CI refuses another browser than Google Chrome | validation | yes | FR-004 | | test:fast-verification/fr-004 | | no |
| No result of a test comes from a cache | validation | yes | FR-005 | | test:fast-verification/fr-005 | | no |
| The slowest phases are shown | success | yes | FR-006 | | test:fast-verification/fr-006 | | no |
| Missing durations change nothing | failure | yes | FR-006 | | test:fast-verification/fr-006-optional | | no |
| A newer push replaces only the run of its pull request | success | yes | FR-007 | | test:fast-verification/fr-007 | | no |
| The affected scope is shown, and everything is judged | success | yes | FR-008 | | test:fast-verification/fr-008 | | no |

- **Reviewed** is for people. Record a review with `specknit scenarios approve`.
