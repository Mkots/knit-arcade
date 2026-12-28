# Contributing

Start with the [README](README.md) to get a running environment. The [constitution](.specify/memory/constitution.md) has the rules that every
change follows, and the [conventions](docs/conventions.md) the smaller ones.

## Add a feature

Behaviour is specified before it is built. The skills of Specknit lead through the steps in Claude Code, and every file can
also be written by hand:

| Step | Skill | Result in `specs/<feature>/` |
|---|---|---|
| 1. Describe what is needed and why | `/specknit-specify` | `spec.md` with requirements |
| 2. Resolve open questions | `/specknit-clarify` | |
| 3. Decide how | `/specknit-plan` | `plan.md`, `research.md`, `contracts/`, and decision records |
| 4. Cut it into tasks | `/specknit-tasks` | `tasks.md` |
| 5. Build it | `/specknit-implement` | Code and tests with the identifiers of the requirements |
| 6. Prove it | `pnpm verify` | Reports in `.specknit/results/` |

A decision that concerns more than one feature becomes a record in `.specify/memory/adr/`. If the required behaviour changes, raise the
revision of the requirement (`#1` to `#2`). Every tag with the old revision then counts as outdated until somebody looked at it.

A review of a test is a statement by a person. Only people fill in the column `Reviewed` in `scenarios.md` or run
`specknit scenarios approve`.

## Take a designed feature into implementation

A design can be in `main` before its code. The head of its `spec.md`, above the first `##`, says what is not implemented, and `pnpm spec:trace` and
`pnpm spec:gate` demand no code and no tests of that:

| State | Head of `spec.md` | Code and tests are demanded of |
|---|---|---|
| Designed | `**Status**: Draft. Designed, not implemented` | Nothing |
| Partly built | `**Status**: In implementation`<br>`**Not implemented yet**: FR-003, FR-004, SC-001` | Every requirement that is not in the list |
| Built | `**Status**: Implemented`, without a list | Every requirement |

1. In the pull request with the first code of the feature, change the status and list everything that this pull request does not finish, on one line.
2. Take a requirement out of the list in the pull request that adds its code and all tests under its `Needs:`. A requirement in the list must not have
   any tag, so a half-finished one cannot be merged.
3. Remove the line with the last requirement.

`Draft` alone excuses nothing. See [ADR-0039](.specify/memory/adr/0039-demand-evidence-only-for-requirements-that-are-implemented.md).

## Add a game

See [games/README.md](games/README.md).

## Change the database

1. Add a file to `packages/database/src/migrations`, and list it in `migrate.ts`.
2. Run `pnpm db:migrate` and `pnpm db:codegen`.
3. Commit the migration with the generated types.

[The principles for data](docs/architecture/data.md) say what a migration may do.

## Add a dependency

Add the exact version to the catalog in `pnpm-workspace.yaml`, and refer to it with `catalog:`. pnpm refuses versions that are younger than
a day, and does not run install scripts. A package that is only a command becomes a [pnpm tool](https://pnpm.io/tools): set
`"tool": true` for it in `dependenciesMeta`. The stack is decided, so a new technology needs a decision record first. Dependabot raises
versions every week.

Gortex comes from a GitHub release and not from npm, so its version is in `package.json`, and nobody raises it automatically:
`pnpm add --save-tool gortex@gh-release:zzet/gortex@<version>`.

## Work with coding agents

[AGENTS.md](AGENTS.md) has the instructions for agents. They look up code in the graph of [Gortex](https://github.com/zzet/gortex), which
`pnpm install` installs and `.mcp.json` starts. Index your checkout once:

```sh
pnpm graph:index
```

`pnpm exec gortex doctor` shows what is missing. `pnpm exec gortex init --hooks-only` also installs the hooks that lead Claude Code to the
graph. They stay on your machine, in `.claude/settings.local.json`.

## Find out what a change affects

These answer sooner than a full run, and replace none:

```sh
pnpm exec turbo run typecheck test:unit --affected    # Packages that changed, and those that depend on them
pnpm exec specknit tests --base origin/main           # Tests that belong to the changed requirements
pnpm exec specknit gate --base origin/main            # The verdict on what changed. Needs their reports
```

If the base is not in your clone, fetch it first. Turborepo then takes every package as affected, and Specknit stops. A change of a file that
belongs to no package, such as `pnpm-lock.yaml` or `turbo.json`, needs the full suite, and Specknit says so.

## Draft, ready, merged

| State | What CI runs | Verdict |
|---|---|---|
| Draft | Global checks, and the suites that Specknit plans for the change, or all if these are more than half | `Affected tests only (draft)`, which never allows a merge |
| Ready for review | Everything that is automatic, after each push. Not again if all suites had passed in the draft, and nothing changed since | `Specification and gate` |
| Merged | Global checks. The tests only if the content differs from what the pull request verified | `Specification and gate`, which a release needs |

Open a pull request as a draft, and mark it as ready when it is finished. The summary of the job `Plan` says which suites run and why. A plan that is not certain fails, and nothing is left out quietly.

A new suite needs an entry in [`specknit.toml`](specknit.toml) with its `task`, and nothing in the workflow. A slow case that only repeats another one belongs to
[the checks that only the owner starts](specs/027-fast-verification/moved-checks.md): a file in `campaigns/`, or the tag `@manual`, `@desktop` or `@phone` of a test in a browser. List it there with what protects its requirement.

## What runs besides CI

[Quality](docs/quality.md) explains the layers of checks, the long runs that only the owner starts, the evidence before a release, and how to repeat a failed property.

## When CI is slow

The summary of `Specification and gate` has the duration of each job, and the summary of each infrastructure job its slowest phases. If one of these
jobs takes much longer than the others, update the durations in `tests/infrastructure/src/schedule.ts`.

The verdict is `Specification and gate`. It fails if any other job did not succeed, so a rule for the branch needs only this one, together with an up-to-date branch.

## Generated files

| Files | Source | Regenerate | In Git |
|---|---|---|---|
| `packages/database/src/generated/types.ts` | The migrated database | `pnpm db:codegen` | yes |
| `apps/web/src/routeTree.gen.ts` | The files in `apps/web/src/routes` | `pnpm --filter @knit-arcade/web build`, or `pnpm dev` | yes |
| `apps/cms/src/routeTree.gen.ts` | The files in `apps/cms/src/routes` | `pnpm --filter @knit-arcade/cms build` | yes |
| `apps/cms/src/routes/_payload/importMap.js` | The components that the collections of the CMS name | `pnpm --filter @knit-arcade/cms payload generate:importmap` | yes |
| `apps/cms/src/migrations/*_initial.*`, and later ones for the collections | The collections of the CMS | `pnpm --filter @knit-arcade/cms payload migrate:create <name>`, then complete the imports with `type` and delete the new `index.ts` | yes |
| `pnpm-lock.yaml` | The manifests and the catalog | `pnpm install` | yes |
| The marked overview at the top of `CLAUDE.md` | Gortex | `pnpm graph:overview` | yes |
| `.claude/skills/spec*`, `.specify/templates`, the marked block in `CLAUDE.md` | Specknit | `specknit init --claude-md` | yes |
| `.specknit/results/`, `reports/` | Test runs and Specknit | `pnpm verify` | no |
| `dist/`, `.turbo/` | Builds | `pnpm build` | no |

Never edit them by hand. A report of a test run is evidence, so it is never copied, changed or cached.

## Commits and pull requests

- [Conventional Commits](https://www.conventionalcommits.org), small enough to review.
- Hooks check the format, the lint rules and secrets of staged files, and types and specification before a push. They are installed by
  `pnpm install`. CI repeats all of it.
- Run `pnpm check` before you push, and `pnpm verify` before you ask for a merge. Work in a draft until then.
- A pull request says which requirements it changes and what you did not verify.
