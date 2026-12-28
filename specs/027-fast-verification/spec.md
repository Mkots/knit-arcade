# Feature Specification: Fast Verification

**Feature Branch**: `claude/project-thread-g7qb6s`

**Created**: 2026-12-27

**Status**: Implemented and verified by tests. Review by a person is open

**Input**: [Issue 7](https://github.com/Mkots/knit-arcade/issues/7): shorten the full verification of a pull request from about 10 minutes to
less than 3 minutes, without a weaker check. [Issue 64](https://github.com/Mkots/knit-arcade/issues/64): spend at least 60 percent fewer minutes of
runners for each merged change, verify everything once before a merge, and leave expensive runs to the owner.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Merge small changes quickly (Priority: P1)

A contributor pushes a small change and learns within minutes whether everything still holds, also while other pull requests are open.

**Why this priority**: Waiting for 10 minutes makes small pull requests expensive.

**Independent Test**: Push a commit to a pull request, and read the durations in the summary of the run.

**Acceptance Scenarios**:

1. **Given** a draft, **When** the contributor pushes, **Then** the suites that the change affects run side by side, and one verdict judges them.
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

---

### User Story 3 - Verify a merge once (Priority: P1)

A contributor marks a draft as ready. Everything that runs automatically runs for the candidate of the merge, and only its verdict allows the merge.

**Why this priority**: The complete verification costs more than one hour of runners. After each push it is wasted, and without it a merge is a guess.

**Independent Test**: Mark a draft as ready, merge it, and compare what ran in the pull request and on main.

**Acceptance Scenarios**:

1. **Given** a draft with a passed verdict, **When** it is marked as ready, **Then** the complete verification runs, and only its verdict has the name that a merge needs.
2. **Given** a ready pull request, **When** the contributor pushes again, **Then** the complete verification runs again for the new candidate.
3. **Given** a complete verification, **When** its content is merged unchanged, **Then** main repeats only the global checks and refers to that run.
4. **Given** a draft whose change needed every suite, **When** it is marked as ready without another change, **Then** only the global checks run again and refer to that run.

---

### User Story 4 - Decide about expensive runs (Priority: P1)

The owner starts Nightly when its result is worth hours of runners. Nobody and nothing else does.

**Why this priority**: Seven nights used 2160 minutes, and nobody had asked for most of them.

**Independent Test**: Look at the triggers of the workflow, and judge its conditions for different people.

**Acceptance Scenarios**:

1. **Given** the owner, **When** they start Nightly for a branch, **Then** all campaigns run on it.
2. **Given** somebody else with write access, **When** they start it, or repeat a run or a job of the owner, **Then** no expensive job starts.

### Edge Cases

- A test file is new and nobody knows its duration: it runs nevertheless (FR-001).
- The number of runners changes: every file still has exactly one of them (FR-001).
- A job was cancelled or skipped: the verdict fails (FR-002).
- The browser is not installed, or a variable names another one: the run stops with the reason (FR-004).
- The interface of GitHub gives no durations: the verdict stays the same (FR-006).
- The base of a draft is not known: everything that runs automatically runs, and the verdict judges everything (FR-008).
- A draft affects most suites, but not all: everything runs, so that nothing has to run again when it becomes ready (FR-008, FR-012).
- A change affects no test: the global checks run, and the verdict still checks the links of all requirements (FR-008).
- A requirement was removed or got a new revision: its tests are affected (FR-008).
- Specknit cannot say how to run a suite, or its plan has another version: the run fails (FR-009).
- A unit of the plan did not run, or its report is about other sources: the verdict fails (FR-009).
- An argument of a unit contains signs that a shell would read: it arrives unchanged (FR-010).
- A draft became ready without another push: a new run starts, because the last verdict was only about what is affected (FR-011).
- main moved before the merge, or the commits were squashed: the content or its parent is another one, so main verifies everything (FR-012).
- GitHub does not answer when main looks for the run of the pull request: main verifies everything (FR-012).
- Somebody repeats a single job of a run that the owner had started: the job does not start (FR-013).

## Requirements *(mandatory)*

### Functional Requirements

#### FR-001: Divided suite

`req:fast-verification/fr-001#2`

The infrastructure tests MUST be divided so that each file belongs to exactly one runner. A complete run MUST contain every suite that runs
automatically and all parts of a divided one, each of them exactly once.

Needs: impl, test, test:fast-verification/fr-001-parts

#### FR-002: One verdict

`req:fast-verification/fr-002#1`

One last job MUST judge the evidence of the whole run, also after failed tests, and MUST fail if any other job did not succeed.

Needs: impl, test

#### FR-003: Immediate start

`req:fast-verification/fr-003#2`

Only the tests may wait for the plan, and only the verdict for the other jobs. The global checks MUST start at once and run for every change: types,
lint, format, architecture, secrets, definitions, the links of the specification and the budgets of scripts.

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

`req:fast-verification/fr-008#2`

For a draft, exactly the suites MUST run that Specknit plans for the change since its base, each of them as a whole. The verdict MUST judge what the change since the
same base affects. If the base is not known, or if the plan has more than half of all suites, everything that runs automatically MUST run and be judged. The summary MUST say why everything runs.

Needs: impl, test, test:fast-verification/fr-008-base

#### FR-009: Certain plan

`req:fast-verification/fr-009#1`

A run MUST fail if the plan is not resolved, contradicts itself, lacks a part or has an unknown version. A missing report, one of other sources and a unit that failed or was
cancelled MUST make the verdict fail.

Needs: impl, test, test:fast-verification/fr-009-evidence

#### FR-010: Units as planned

`req:fast-verification/fr-010#1`

Each unit MUST start with exactly the program and the arguments of the plan, without a shell and without another filter. A failed unit MUST NOT keep others from running.

Needs: impl, test

#### FR-011: Complete before a merge

`req:fast-verification/fr-011#1`

Every push to a pull request that is no draft, and marking a draft as ready, MUST start the complete automatic verification of the candidate of the merge, except in the case
of `req:fast-verification/fr-012`. Only this verdict and the one on main may have the name `Specification and gate`. The verdict on a draft MUST have another name that says that it is partial.

Needs: impl, test

#### FR-012: No second verification of the same content

`req:fast-verification/fr-012#1`

A ready pull request and a commit on main MUST be verified completely, unless a run of the same pull request did so successfully within the last 24 hours, in this repository, for the same content of all
files and on the same kind of runner. The run of a draft only counts if its plan had every suite and its verdict judged every requirement. Then only the global checks MUST run again, and the verdict MUST name that run. No report of a test may be taken over, and every doubt MUST lead to the complete verification.

Needs: impl, test, test:fast-verification/fr-012-doubt

#### FR-013: Expensive runs of the owner

`req:fast-verification/fr-013#1`

The workflow Nightly MUST only start by hand, and its jobs only if the owner `Mkots` started the run and also started or repeated the present attempt. Everybody else MUST be refused before an expensive job begins, and
MUST NOT displace a run of the owner. Runs of the owner MUST NOT overlap. No schedule, workflow, script or release may start it or one of its campaigns, and no merge or release may need it.

Needs: impl, test, test:fast-verification/fr-013-automatic

#### FR-014: Recorded campaigns

`req:fast-verification/fr-014#1`

Each check that runs only in Nightly MUST be listed with its duration and with what protects its requirement automatically. No requirement may depend on such a check alone.

Needs: test

## Success Criteria *(mandatory)*

### Outcomes Checked by Hand

These depend on the runners of GitHub, so they are measured and never decide about a run. [The research](./research.md) has the numbers.

- **Minutes for a change**: all automatic runs for a merged change, before and after the merge, use at least 60 percent fewer minutes of runners than on 2026-12-28.
- **Feedback on a draft**: a change of one game is judged in less than 10 minutes.
- **First feedback**: static checks, unit, contract and tooling tests end within 45 seconds on a warm run.

## Assumptions

- The runners of GitHub for public repositories stay the platform of CI. Larger runners cost money and are out of scope.
- The constitution demands the full verification before a merge, so what a draft affects is only an answer for its author.
- GitHub does not merge a draft. The owner can add a rule for main that requires `Specification and gate` and an up-to-date branch. Without the second part, main verifies a combination that no
  pull request has seen, after the merge.
- GitHub cannot tell a person from a program that uses their account. That no agent starts Nightly without an explicit request of the owner is therefore a rule in AGENTS.md.
- The owner decided on 2026-12-27 against the remote cache of Vercel. The cache of GitHub has its role.
