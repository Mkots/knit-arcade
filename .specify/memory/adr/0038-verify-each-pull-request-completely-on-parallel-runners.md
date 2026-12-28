# ADR-0038 — Verify each pull request completely on parallel runners

**Status** Accepted

**Date** 2026-12-27

**Scope** Whole project

**Supersedes** None

> Changed by [ADR-0040](0040-verify-drafts-by-impact-and-merges-completely.md): which suites run, and when. The division between runners, the caches and the single verdict stay.

## Context

The full verification of a pull request took more than 10 minutes, of which the infrastructure tests on one runner took 9.5. The owner wants at
most 3 minutes, without a weaker check. The constitution demands that a gate judges tests that really ran, on the sources of the pull
request. The repository is public, so its runners are free, and at most 20 of them work at the same time.

## Decision

- Every run executes every suite. Time comes from parallel runners and from preparation that is not repeated, and never from tests that do
  not run.
- The infrastructure tests are divided between six runners by their duration, and the end-to-end tests between three by their number. All jobs start at once, and one last job judges.
- The end-to-end tests use the stable Google Chrome that the runner already has, as desktop and phone.
- Dependencies, builds, type checks and the image of the test server come from the cache of GitHub. Results of tests never do.
- What a change affects is shown as advice. It selects nothing in CI.

## Alternatives

| Option | Measured | Why not |
|---|---|---|
| Remote cache of Vercel | All builds take 4 seconds without a cache, all type checks another 4. The cache of GitHub already restores both | Saves at most 3 seconds for each job, and needs an account, a policy for OIDC and `id-token: write`. The owner decided against it on 2026-12-27 |
| Image of Playwright | 17 seconds to pull, and 8 to install Google Chrome, which it does not contain | 25 seconds slower than the runner, which has Chrome |
| Select affected tests | The preparation for a selection takes 12 to 15 seconds, and the unit tests take 4 | The gate needs all reports. A job that selects first would delay all others |
| Servers in memory (`tmpfs`) | 12 instead of 14 seconds for one server, 65 instead of 72 for three | Needs up to 9 GB of memory for a gain within the noise |
| Larger runners | Not measured | Cost money |
| Shorter health intervals | Not measured | They are the definitions of production, and the tests have to run those |

## Consequences

- A run uses more runners, and more minutes of them in total: see the [research](../../../specs/027-fast-verification/research.md). Several
  pull requests at once can wait for a free runner.
- The version of Chrome changes with the runner. The summary of a run names it. A new version can break a test without a change in the
  repository, which shows early what players would notice.
- Firefox and Safari stay untested, as before.
- The estimated durations in `schedule.ts` become outdated. That makes a run slower and never incomplete.
- Only `Specification and gate` should be a required check, because the names of the parts change with their number.

## Related requirements

The [specification](../../../specs/027-fast-verification/spec.md) asks for this in `req:fast-verification/fr-001` to
`req:fast-verification/fr-008`.

## References

- [Technology stack](../stack.md)
- [Issue 7](https://github.com/Mkots/knit-arcade/issues/7)
- [ADR-0010](0010-test-in-four-layers-with-real-dependencies.md)
