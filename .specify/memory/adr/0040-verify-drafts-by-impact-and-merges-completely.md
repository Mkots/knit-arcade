# ADR-0040 — Verify drafts by impact and merges completely

**Status** Accepted

**Date** 2026-12-28

**Scope** Whole project

**Supersedes** None

## Context

With whole games, the complete verification takes 116 minutes of runners. It ran after each push, before the merge and again after it, for a merged change about four times. A run for five Markdown files took 117 minutes, and
seven nights took 2160. Specknit 0.7 can plan which suites a change needs, as a list that a workflow can start. The owner decided the direction in [issue 64](https://github.com/Mkots/knit-arcade/issues/64).

## Decision

This changes three points of [ADR-0038](0038-verify-each-pull-request-completely-on-parallel-runners.md): that every run executes every suite, that all jobs start at once, and that the affected scope is only advice.

- **A draft** runs the suites that Specknit plans for its change, each as a whole, and gets a verdict on what the change affects. Its name says that it is partial. If the change needs more than half of the suites, all of them run, which costs little more and spares the next run.
- **A ready pull request** runs everything that is automatic, after each push and when a draft becomes ready. Only its verdict has the name `Specification and gate`.
- **A ready pull request and main** repeat only the global checks if a run of the same pull request has completely verified exactly the same content on the same kind of runner within 24 hours. Any doubt leads to the complete verification. No report is taken over.
- **Nightly** has everything else: thousands of generated cases, real leases, more devices, the full simulation and laboratory. Only the owner starts it. No merge and no release needs it.
- A plan that is not certain stops the run. The gate finds out by itself what a change affects, so a plan that lost something cannot pass.
- The tests in a browser are divided by their domain: the platform, the CMS and each game.

## Alternatives

| Option | Why not |
|---|---|
| A label or a comment starts the complete verification | It stays valid after another push unless a program removes it, and that program needs the right to write. A draft is a state that GitHub itself refuses to merge |
| A merge queue | It verifies the exact result of a merge, and it needs an organization that owns the repository. This one belongs to a person |
| Only affected suites before a merge | The constitution demands the complete verification, and links between requirements can be missing |
| Main always verifies again | The same content was verified 20 minutes earlier, for 120 minutes of runners |
| Main takes over the reports of the pull request | They belong to another commit. A verdict that names its run is honest, and copied evidence is not |
| An environment of GitHub that the owner approves, for Nightly | Everybody with write access can start the run, and it waits for days. A condition refuses at once |

## Consequences

- Work begins as a draft. A pull request that is opened as ready costs a complete run for each push.
- The tests start about 45 seconds later than before, because the plan comes first.
- Many requirements refer to others, so a change of the API or of a shared package still selects most suites. A change of the client of one game selects 3 of 39, and a change of documents none.
- Two pull requests that are correct alone can be wrong together. The owner can require an up-to-date branch. Otherwise main finds it, because its content is new and gets the complete verification.
- Defects that only thousands of cases find appear when the owner starts Nightly, and no longer by themselves in the next night.
- GitHub cannot tell an agent with the account of the owner from the owner. A rule in [AGENTS.md](../../../AGENTS.md) forbids agents to start Nightly.

## Related requirements

The [specification](../../../specs/027-fast-verification/spec.md) asks for this in `req:fast-verification/fr-008` to `req:fast-verification/fr-014`, and the
[layers of quality](../../../specs/028-platform-quality/spec.md) in `req:platform-quality/fr-001`.

## References

- [Issue 64](https://github.com/Mkots/knit-arcade/issues/64)
- [ADR-0038](0038-verify-each-pull-request-completely-on-parallel-runners.md)
- [What moved to Nightly](../../../specs/027-fast-verification/moved-checks.md)
