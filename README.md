# Knit Arcade

Knit Arcade is a browser gaming platform with a hand-knitted look: small original games, one profile, and one wallet of virtual currency.
There is never any real money in it.

It is also the reference implementation of [Specknit](https://github.com/Mkots/specknit). The repository shows how a real product grows
from specifications: each requirement leads to its decisions, its code, and the tests that ran for it.

> **Status: foundation.** You can open a start page, ask the backend for its health, and connect a sandbox from another origin. There are
> no games, accounts or currency yet. All of them are [designed](docs/design/README.md) down to their tasks, and the [roadmap](docs/roadmap.md)
> has an overview.

## Start

Needs Docker and [pnpm](https://pnpm.io/installation) 12. pnpm installs everything else, also Node.js, in the pinned versions.

```sh
pnpm install
cp .env.example .env
pnpm tickets:keys  # prints a new pair of keys. Put them into .env, and 32 random characters as GAME_SERVER_CREDENTIAL
pnpm infra:up      # PostgreSQL and Valkey
pnpm db:migrate
pnpm dev
```

| Address | What it is |
|---|---|
| <http://localhost:3000> | The start page |
| <http://localhost:3000/play/sandbox> | The sandbox in a frame from another origin |
| <http://localhost:3001/health/ready> | The state of the backend and its stores |

`pnpm ladle` opens the component catalog on port 61000. `pnpm infra:down` stops the services and keeps the data of PostgreSQL.

## Architecture

```mermaid
flowchart LR
  subgraph browser[Browser]
    page[Platform] <-->|versioned protocol| game[Game in an iframe<br/>from another origin]
  end
  page --> web[Web<br/>TanStack Start]
  page --> api[API<br/>Hono]
  api --> pg[(PostgreSQL)]
  api --> vk[(Valkey)]
```

- The **server** decides about everything that has a value. PostgreSQL is the only source of truth, and Valkey can be emptied at any time.
- **Games** are guests. Each one is built and deployed alone, and talks to the platform only through a versioned protocol.
- **Boundaries** between the parts are enforced by checks, and the checks are tested.

[More about the architecture](docs/architecture/overview.md), and about [data and transactions](docs/architecture/data.md).
[Production](docs/infrastructure/architecture.md) runs on one server, and [a release on GitHub](docs/infrastructure/deployment.md#release)
deploys it.

## Stack

TypeScript, Node.js, pnpm and Turborepo. React, TanStack Start, Router and Query, and Tailwind CSS. Hono, Kysely, PostgreSQL and Valkey.
Vitest, Playwright and Testcontainers. Oxlint, Oxfmt, Fallow, Betterleaks and Lefthook. [The full list with evidence and
decisions](.specify/memory/stack.md).

## Repository

| Path | Content |
|---|---|
| `apps/web`, `apps/api` | The platform |
| `apps/cms`, `apps/cms-cli` | The content management, and [its command-line tool](docs/cms-cli.md) for agents and scripts |
| `apps/game-sandbox` | A stand-in for a game, for development and tests |
| `games/` | [The future games](games/README.md) |
| `packages/contracts`, `packages/database`, `packages/ui` | HTTP schemas, database access, design system |
| `packages/game-protocol`, `packages/game-sdk`, `packages/game-host` | The language between platform and games, and its two ends |
| `tests/` | Contract, integration, end-to-end and tooling tests |
| `infrastructure/` | Images, [production](docs/infrastructure/architecture.md) and its operations, and the list of games |
| `specs/` | Specifications, plans and tasks. Built are the [foundation](specs/001-engineering-foundation/spec.md), [production](specs/002-production-infrastructure/spec.md) and the [verification](specs/027-fast-verification/spec.md) |
| `.specify/memory/` | [Constitution](.specify/memory/constitution.md), [stack](.specify/memory/stack.md) and [decision records](.specify/memory/adr/) |
| `docs/` | [Product](docs/product-brief.md), [roadmap](docs/roadmap.md), [design](docs/design/README.md) of what is not built yet, architecture and [conventions](docs/conventions.md) |

## Check

| Command | What it does |
|---|---|
| `pnpm check` | Types, lint, format, architecture, secrets, specification, and all tests that need no services |
| `pnpm verify` | All of `check`, the builds, integration, infrastructure and end-to-end tests, and the Specknit gate |
| `pnpm test:unit`, `test:contract`, `test:tooling`, `test:quality`, `test:integration`, `test:infrastructure`, `test:e2e` | One layer of tests |
| `pnpm format` | Formats everything |

Integration, infrastructure and end-to-end tests start their own services in Docker. The infrastructure tests need privileged containers. The end-to-end tests need a browser once:
`pnpm --filter @knit-arcade/browser browsers`.

## From requirement to evidence

Each requirement has an identifier such as `engineering-foundation/fr-010`. A comment with this identifier marks the code that implements
it and the test that proves it. The test runners write a report, and Specknit compares all three:

```sh
pnpm spec:trace              # Does every implemented requirement have its code and its tests?
pnpm spec:gate               # Did those tests pass, on exactly these sources?
pnpm exec specknit query --help
```

A specification can be [designed before it is built](CONTRIBUTING.md#take-a-designed-feature-into-implementation). Both commands leave out what it marks
as not implemented, and the HTML reports of Specknit still list it.

CI does the same for each pull request, for a draft only with what it affects, and keeps the HTML reports as the artifact `specknit-reports`. A missing or outdated report fails
the gate. A passing gate says that the linked tests passed. It does not say that they are good tests, which is why people review them.

## Contribute

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to add a feature, a game or a migration, and which files are generated.
[SECURITY.md](SECURITY.md) says how to report a vulnerability. The code is in the public domain, see [LICENSE](LICENSE).
