# Instructions for Agents

For every coding agent in this repository. People read [CONTRIBUTING.md](CONTRIBUTING.md).

## Before you change something

- The [constitution](.specify/memory/constitution.md) wins over everything else in the repository.
- Behaviour is specified first. Find the requirement in `specs/`, or get a brief with
  `pnpm exec specknit context --feature <feature> --brief --markdown`.
- Read [the architecture](docs/architecture/overview.md) and [the conventions](docs/conventions.md) once.
- A change of a rule of value needs its operation and its invariant, see [the layers of quality](docs/quality.md#rules-of-value).

## Commands

| Purpose | Command |
|---|---|
| Fast feedback | `pnpm check` |
| Everything, with Docker and a browser | `pnpm verify` |
| One suite | `pnpm test:unit`, `test:contract`, `test:tooling`, `test:quality`, `test:integration`, `test:infrastructure`, `test:e2e` |
| Properties with 5000 cases, for hours | `pnpm quality:properties` |
| Format | `pnpm format` |
| Index the code for Gortex, once per checkout | `pnpm graph:index` |
| Local services and schema | `pnpm infra:up`, `pnpm db:migrate`, `pnpm db:codegen` |

The end-to-end tests use Google Chrome. Outside of CI, `CHROMIUM_PATH` can name another installed browser.

Content of the CMS is changed with [`knit-cms`](docs/cms-cli.md) and a token from `KNIT_CMS_TOKEN`, never through the database.
Publishing changes what players see, so ask first.

## Rules that are easy to miss

- A tag `[impl:…]` or `[test:…]` exists exactly once, directly above code or a test that really does what the requirement says.
- The first code of a designed feature changes the head of its `spec.md`, see
  [CONTRIBUTING.md](CONTRIBUTING.md#take-a-designed-feature-into-implementation). Check with `pnpm spec:trace` and `pnpm spec:gate`, because `specknit trace`
  and `specknit gate` also list what is only designed. Never mark something as not implemented to get rid of a failure.
- Reports count as evidence only after a full run. A filter such as `-t` or `--grep` makes them unusable for the gate, so run the suite again
  without it.
- Never edit `.specknit/results/`, never write `reviews.json`, and never set `Reviewed` in `scenarios.md`. A review is the statement of a
  person.
- Never weaken a check to make it pass: no skipped tests, no wider filters for secrets, no new exceptions in `fallow.toml`.
- Do not edit [generated files](CONTRIBUTING.md#generated-files).
- Real money, business rules in the browser, and code of games in the platform are out of the question.
- Production only changes through `pnpm infra:<operation>` or a release, never over SSH. See [the runbook](docs/infrastructure/deployment.md).
- Open a pull request as a draft, and mark it as ready only when it is finished: each push to a ready one costs the complete verification.
- Never start or repeat the workflow Nightly, by no means and for no reason, unless the owner asks for exactly this. A missing or outdated result of it is no reason, and
  no merge or release needs it. The same holds for its campaigns `pnpm quality:…`, except on your own machine for a test that you change.
- Ask before you push, publish or deploy.
- Say what you did not verify.
