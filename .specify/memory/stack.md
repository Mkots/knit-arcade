# Technology Stack

What the project uses today. Versions are in the linked files and are not repeated here.

## Repository

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Packages and workspace | pnpm | [`pnpm`](../../package.json), [`catalog`](../../pnpm-workspace.yaml) | [ADR-0001](adr/0001-use-one-pnpm-and-turborepo-monorepo-with-narrow-source.md) |
| Tasks | Turborepo | [`turbo`](../../pnpm-workspace.yaml), [`tasks`](../../turbo.json) | [ADR-0001](adr/0001-use-one-pnpm-and-turborepo-monorepo-with-narrow-source.md) |
| Command line tools | pnpm tools | [`tool`](../../package.json) | [ADR-0002](adr/0002-run-typescript-7-natively-on-the-active-node-js-lts.md) |

## Platform

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Runtime | Node.js, active LTS | [`runtime`](../../package.json) | [ADR-0002](adr/0002-run-typescript-7-natively-on-the-active-node-js-lts.md) |
| Language | TypeScript, strict, ES modules | [`typescript`](../../pnpm-workspace.yaml), [`strict`](../../packages/typescript-config/base.json) | [ADR-0002](adr/0002-run-typescript-7-natively-on-the-active-node-js-lts.md) |
| Validation at run time | Zod | [`zod`](../../pnpm-workspace.yaml) | [ADR-0008](adr/0008-connect-games-through-a-versioned-postmessage-protocol.md) |

## Web

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| User interface | React | [`react`](../../apps/web/package.json) | [ADR-0003](adr/0003-render-the-web-application-with-tanstack-start.md) |
| Server rendering and routing | TanStack Start and Router | [`react-start`](../../apps/web/package.json), [`react-router`](../../apps/web/package.json) | [ADR-0003](adr/0003-render-the-web-application-with-tanstack-start.md) |
| Server state | TanStack Query | [`react-query`](../../apps/web/package.json) | [ADR-0003](adr/0003-render-the-web-application-with-tanstack-start.md) |
| Styles | Tailwind CSS | [`vite`](../../apps/web/package.json), [`theme`](../../packages/ui/src/theme.css) | [ADR-0003](adr/0003-render-the-web-application-with-tanstack-start.md) |
| Component catalog | Ladle | [`ladle`](../../packages/ui/package.json) | - |
| HTTP server of the build | srvx | [`srvx`](../../apps/web/package.json) | - |
| Shared client state, approved and not installed | Zustand | [`Zustand`](adr/0003-render-the-web-application-with-tanstack-start.md) | [ADR-0003](adr/0003-render-the-web-application-with-tanstack-start.md) |

## Backend

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| HTTP | Hono | [`hono`](../../apps/api/package.json) | [ADR-0004](adr/0004-build-the-backend-as-a-hono-modular-monolith.md) |
| Logs | pino | [`pino`](../../apps/api/package.json) | - |
| Bundle | tsdown | [`tsdown`](../../apps/api/package.json) | - |
| Email over SMTP | Nodemailer | [`nodemailer`](../../apps/api/package.json) | [ADR-0035](adr/0035-send-email-through-smtp-from-a-durable-queue.md) |
| Connection to the Game Server | WebSocket, with ws | [`ws`](../../apps/game-server/package.json) | [ADR-0026](adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md) |
| Smaller versions of pictures | Sharp, with the transformer of Payload | [`transformer-sharp`](../../apps/cms/package.json) | - |
| Content management | Payload CMS, with TanStack Start, PostgreSQL and S3 | [`payload`](../../apps/cms/package.json) | [ADR-0029](adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md) |
| Command-line tool of the CMS | Commander, in a single executable of Node.js | [`commander`](../../apps/cms-cli/package.json), [`exe`](../../apps/cms-cli/tsdown.config.ts) | [ADR-0041](adr/0041-give-programs-access-to-the-cms-with-personal-tokens-and-a.md) |

## Data

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Authoritative store | PostgreSQL | [`postgres`](../../compose.yaml) | [ADR-0005](adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md) |
| Queries and migrations | Kysely | [`kysely`](../../packages/database/package.json) | [ADR-0005](adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md) |
| Types of the schema | kysely-codegen | [`codegen`](../../packages/database/package.json) | [ADR-0005](adr/0005-keep-authoritative-data-in-postgresql-behind-kysely.md) |
| Ephemeral store | Valkey, with iovalkey | [`valkey`](../../compose.yaml), [`iovalkey`](../../apps/api/package.json) | [ADR-0006](adr/0006-use-valkey-only-for-ephemeral-data-that-can-be-rebuilt.md) |

## Games

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Build | Vite | [`vite`](../../apps/game-sandbox/package.json) | [ADR-0014](adr/0014-build-and-deploy-each-game-independently.md) |
| Connection to the platform | postMessage and a protocol of our own | [`PROTOCOL`](../../packages/game-protocol/src/messages.ts) | [ADR-0008](adr/0008-connect-games-through-a-versioned-postmessage-protocol.md) |
| Relay between a game and the Game Server, in the page | WebSocket of the browser and `play-protocol` | [`play-protocol`](../../packages/game-host/package.json) | [ADR-0027](adr/0027-relay-the-traffic-of-games-through-the-page-of-the-platform.md) |
| Meteor Rush | Phaser | [`phaser`](../../games/meteor-rush/package.json) | [ADR-0014](adr/0014-build-and-deploy-each-game-independently.md) |
| Dungeon Run | PixiJS | [`pixi.js`](../../games/dungeon-run/package.json) | [ADR-0014](adr/0014-build-and-deploy-each-game-independently.md) |

## Testing

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Unit, contract, integration | Vitest | [`vitest`](../../pnpm-workspace.yaml) | [ADR-0010](adr/0010-test-in-four-layers-with-real-dependencies.md) |
| Real services in tests | Testcontainers | [`testcontainers`](../../tests/services/package.json) | [ADR-0010](adr/0010-test-in-four-layers-with-real-dependencies.md) |
| Mail server of development and tests | Mailpit | [`mailpit`](../../compose.yaml) | [ADR-0035](adr/0035-send-email-through-smtp-from-a-durable-queue.md) |
| Browser | Playwright with Google Chrome, and axe | [`playwright`](../../tests/e2e/package.json) | [ADR-0010](adr/0010-test-in-four-layers-with-real-dependencies.md) |
| Properties | fast-check | [`fast-check`](../../packages/properties/package.json) | [ADR-0036](adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) |
| Laboratory checks of pages | Lighthouse | [`lighthouse`](../../tests/pages/package.json) | [ADR-0036](adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) |
| Field measurement of pages | web-vitals | [`web-vitals`](../../apps/web/package.json) | [ADR-0036](adr/0036-add-property-based-tests-simulations-and-load-tests-to-the.md) |
| Requirements and evidence | Specknit | [`specknit`](../../package.json), [`gate`](../../specknit.toml) | [ADR-0012](adr/0012-develop-from-specifications-with-specknit.md) |

## Production

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Containers | Docker, Compose | [`services`](../../infrastructure/stacks/api.yaml), [`FROM`](../../infrastructure/docker/application.Dockerfile) | [ADR-0016](adr/0016-run-production-on-one-server-with-docker-compose.md) |
| Deployment platform, proxy and certificates | Pier, with Traefik | [`Pier`](../../infrastructure/operations/src/pier.ts) | [ADR-0025](adr/0025-deploy-the-applications-from-tags-through-pier.md) |
| Releases and operations | GitHub Actions, GHCR | [`release`](../../.github/workflows/release.yml) | [ADR-0025](adr/0025-deploy-the-applications-from-tags-through-pier.md) |
| Static files | Caddy | [`caddy`](../../infrastructure/stacks/static.yaml) | [ADR-0019](adr/0019-serve-static-applications-and-games-from-one-caddy-with.md) |
| Objects | RustFS, with rc | [`rustfs`](../../infrastructure/stacks/storage.yaml) | [ADR-0021](adr/0021-store-objects-in-a-dedicated-rustfs.md) |
| Error tracking | Rustrak | [`rustrak`](../../infrastructure/stacks/errors.yaml) | [ADR-0022](adr/0022-track-errors-with-rustrak.md) |
| Reports of errors | SDKs of Sentry, and its command for source maps | [`sentry`](../../pnpm-workspace.yaml) | [ADR-0022](adr/0022-track-errors-with-rustrak.md) |

## Quality

| Area | Technology | Evidence | Decision |
|---|---|---|---|
| Lint | Oxlint | [`oxlint`](../../package.json), [`categories`](../../.oxlintrc.json) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
| Format | Oxfmt | [`oxfmt`](../../package.json) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
| Architecture and dead code | Fallow | [`boundaries`](../../fallow.toml) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
| Secrets | Betterleaks | [`filter`](../../.betterleaks.toml) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
| Git hooks | Lefthook | [`commit`](../../lefthook.yml) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
| Code graph for agents | Gortex | [`gortex`](../../package.json), [`exclude`](../../.gortex.yaml) | [ADR-0015](adr/0015-give-coding-agents-a-code-graph-with-gortex.md) |
| CI | GitHub Actions, with the plan of Specknit | [`jobs`](../../.github/workflows/ci.yml), [`task`](../../specknit.toml) | [ADR-0012](adr/0012-develop-from-specifications-with-specknit.md), [ADR-0040](adr/0040-verify-drafts-by-impact-and-merges-completely.md) |
| Dependency updates | Dependabot | [`updates`](../../.github/dependabot.yml) | [ADR-0011](adr/0011-enforce-architecture-with-fallow-and-quality-with-the-oxc.md) |
