# Feature Specification: Fast Verification

**Feature Branch**: `claude/project-thread-g7qb6s`

**Created**: 2026-12-27

**Status**: Implemented and verified by tests. Review by a person is open

**Input**: [Issue 7](https://github.com/Mkots/knit-arcade/issues/7): shorten the full verification of a pull request from about 10 minutes to
less than 3 minutes, without a weaker check.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Merge small changes quickly (Priority: P1)

A contributor pushes a small change and learns within minutes whether everything still holds, also while other pull requests are open.

**Why this priority**: Waiting for 10 minutes makes small pull requests expensive.

**Independent Test**: Push a commit to a pull request, and read the durations in the summary of the run.

**Acceptance Scenarios**:

1. **Given** an open pull request, **When** the contributor pushes, **Then** all suites start at once and one verdict judges all of them.
2. **Given** a run in progress, **When** the contributor pushes again, **Then** only the run of this pull request is replaced.
3. **Given** a slow run, **When** a maintainer opens its summary, **Then** they see which jobs and which phases took the time.

---

### User Story 2 - Trust a fast verdict (Priority: P1)

A maintainer merges on the verdict alone, because a run that lost a part of the evidence never passes.

**Why this priority**: A fast check that misses something is worse than a slow one.

**Independent Test**: Let a test fail, leave out a part of the suite, or bring a report of another commit, and look at the verdict.

**Acceptance Scenarios**:

1. **Given** a divided suite, **When** the report of one part is missing, **Then** the verdict fails.
2. **Given** a check without a requirement fails, **When** the reports are judged, **Then** the verdict fails as well.
3. **Given** a restored cache, **When** the tests run, **Then** none of their results comes from it.

### Edge Cases

- A test file is new and nobody knows its duration: it runs nevertheless (FR-001).
- The number of runners changes: every file still has exactly one of them (FR-001).
- A job was cancelled or skipped: the verdict fails (FR-002).
- The browser is not installed, or a variable names another one: the run stops with the reason (FR-004).
- The interface of GitHub gives no durations: the verdict stays the same (FR-006).
- The history does not contain the base: everything counts as affected (FR-008).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Divided suite

`req:fast-verification/fr-001#1`

The infrastructure tests MUST be divided so that each file belongs to exactly one runner. A run MUST contain every suite and all
parts of a divided one.

Needs: impl, test, test:fast-verification/fr-001-parts

#### FR-002: One verdict

`req:fast-verification/fr-002#1`

One last job MUST judge the evidence of the whole run, also after failed tests, and MUST fail if any other job did not succeed.

Needs: impl, test

#### FR-003: Immediate start

`req:fast-verification/fr-003#1`

No job except the verdict may wait for another job.

Needs: test

#### FR-004: One browser

`req:fast-verification/fr-004#1`

The end-to-end tests MUST use the installed stable version of Google Chrome, as a desktop and as a phone. CI MUST refuse another browser.

Needs: impl, test

#### FR-005: Restored content

`req:fast-verification/fr-005#1`

A run may only restore dependencies, builds, type checks and the image of the test server from a cache, and never a result of a test.

Needs: test

#### FR-006: Visible durations

`req:fast-verification/fr-006#1`

A run MUST show the duration of each job and the slowest phases of the infrastructure tests, without the output of a command. The
durations MUST NOT influence the verdict.

Needs: impl, test, test:fast-verification/fr-006-optional

#### FR-007: Replaced runs

`req:fast-verification/fr-007#1`

A newer push MUST cancel the run of the same pull request, and no other run.

Needs: impl, test

#### FR-008: Affected scope

`req:fast-verification/fr-008#1`

A pull request MUST show which packages and requirements it affects. This MUST NOT reduce what the verdict judges.

Needs: impl, test

## Success Criteria *(mandatory)*

### Outcomes Checked by Hand

These depend on the runners of GitHub, so they are measured and never decide about a run. [The research](./research.md) has the numbers.

- **Warm run**: the median from the start of the first job to the verdict is at most 3 minutes.
- **Cold run**: the same takes at most 5 minutes without any cache.
- **First feedback**: static checks, unit, contract and tooling tests end within 45 seconds on a warm run.

## Assumptions

- The runners of GitHub for public repositories stay the platform of CI. Larger runners cost money and are out of scope.
- The constitution demands the full verification before a merge, so the affected scope is advice.
- A remote cache of Vercel needs an account of the owner. Until there is one, the cache of GitHub has its role.
