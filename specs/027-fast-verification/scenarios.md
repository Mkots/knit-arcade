# Scenarios: Fast Verification

**Feature**: [spec.md](./spec.md) | **Created**: 2026-12-27

What a contributor or a maintainer can see, and which tests show it. `specknit scenarios` reads the table and puts the results next to it.

| Scenario | Kind | Applies | Requirement | Contract | Tests | Projects | Reviewed |
|---|---|---|---|---|---|---|---|
| Every test file of a divided suite runs exactly once | success | yes | FR-001 | | test:fast-verification/fr-001 | | no |
| A run without one of the parts is incomplete | failure | yes | FR-001 | | test:fast-verification/fr-001-parts | | no |
| A job that fails, is cancelled or is skipped makes the verdict fail | failure | yes | FR-002 | | test:fast-verification/fr-002 | | no |
| Global checks start at once, and only the tests wait for the plan | success | yes | FR-003 | | test:fast-verification/fr-003 | | no |
| CI refuses another browser than Google Chrome | validation | yes | FR-004 | | test:fast-verification/fr-004 | | no |
| No result of a test comes from a cache | validation | yes | FR-005 | | test:fast-verification/fr-005 | | no |
| The slowest phases are shown | success | yes | FR-006 | | test:fast-verification/fr-006 | | no |
| Missing durations change nothing | failure | yes | FR-006 | | test:fast-verification/fr-006-optional | | no |
| A newer push replaces only the run of its pull request | success | yes | FR-007 | | test:fast-verification/fr-007 | | no |
| A change of one game runs its suites and no others | success | yes | FR-008 | | test:fast-verification/fr-008 | | no |
| Everything runs if the base is not known | boundary | yes | FR-008 | | test:fast-verification/fr-008-base | | no |
| A plan that is not certain stops the run | failure | yes | FR-009 | | test:fast-verification/fr-009 | | no |
| A report is missing or belongs to older sources | failure | yes | FR-009 | | test:fast-verification/fr-009-evidence | | no |
| A unit starts as planned, and one that fails stops no other one | success | yes | FR-010 | | test:fast-verification/fr-010 | | no |
| A draft becomes ready and gets the complete verification | success | yes | FR-011 | | test:fast-verification/fr-011 | | no |
| The same content is merged and not verified again | success | yes | FR-012 | | test:fast-verification/fr-012 | | no |
| Something differs from what the pull request verified | boundary | yes | FR-012 | | test:fast-verification/fr-012-doubt | | no |
| Somebody else starts Nightly, or repeats a run of the owner | security | yes | FR-013 | | test:fast-verification/fr-013 | | no |
| No program and no automatic run starts a campaign | validation | yes | FR-013 | | test:fast-verification/fr-013-automatic | | no |
| No requirement depends on a check that only the owner starts | validation | yes | FR-014 | | test:fast-verification/fr-014 | | no |

- **Reviewed** is for people. Record a review with `specknit scenarios approve`.
