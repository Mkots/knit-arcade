# ADR-0015 — Give coding agents a code graph with Gortex

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

Coding agents write much of this repository. An agent that only searches text reads many files to find what depends on a
change, and still misses callers. The owner of the project requires [Gortex](https://github.com/zzet/gortex), which indexes the
code into a graph and answers such questions through the Model Context Protocol.

## Decision

- Gortex is a pinned [pnpm tool](https://pnpm.io/tools), installed from its GitHub release. The lockfile has the checksum for
  each platform.
- [`.mcp.json`](../../../.mcp.json) starts it with `pnpm exec`, so agents use the version of the repository, and
  [`.gortex.yaml`](../../../.gortex.yaml) leaves generated files out of the graph.
- `CLAUDE.md` tells agents to prefer the graph. Only tools that read are allowed without a question.
- The index, the hooks and the daemon belong to the machine of each person and are not in Git. No check and no build needs
  Gortex.

## Alternatives

- **A version that everybody installs on their own.** Versions drift, and nothing checks what was downloaded.
- **Generated skills for each area of the code.** They repeat the graph at one moment, and are outdated after the next change.

## Consequences

Agents find callers and dependents without reading whole files. Dependabot does not raise tools from GitHub releases, so a
person does. Resolving a new version needs access to the GitHub API; installing from the lockfile only downloads the release.

## Related requirements

This record supports `req:engineering-foundation/fr-001` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: quality](../stack.md#quality)
