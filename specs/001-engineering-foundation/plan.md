# Implementation Plan: Engineering Foundation

**Branch**: `initialization` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

Build a pnpm workspace with a server-rendered web application, an API with real stores, and a versioned protocol that connects
applications in cross-origin frames. A sandbox application stands in for the games, which do not exist yet. Every rule of the
constitution that a tool can check gets a check, and all tests report to Specknit.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26, ES modules

**Primary Dependencies**: React, TanStack Start, Router and Query, Tailwind CSS, Hono, Kysely, Zod

**Storage**: PostgreSQL, and Valkey for ephemeral data

**Testing**: Vitest, Testcontainers, Playwright, with the Specknit reporters

**Target Platform**: Linux servers, and current versions of Chromium, Firefox and Safari

**Project Type**: Web applications and shared packages in one workspace

**Performance Goals**: A connection within 5 seconds, a readiness answer within 3 seconds

**Constraints**: No business features. No game code. No production deployment

**Stack and decisions**: [repository](../../.specify/memory/stack.md#repository), [platform](../../.specify/memory/stack.md#platform),
[web](../../.specify/memory/stack.md#web), [backend](../../.specify/memory/stack.md#backend),
[data](../../.specify/memory/stack.md#data), [games](../../.specify/memory/stack.md#games),
[testing](../../.specify/memory/stack.md#testing), [quality](../../.specify/memory/stack.md#quality). All
[decision records](../../.specify/memory/adr/) from 0001 to 0015 apply.

**Scale/Scope**: 3 applications, 6 packages with code, 4 suites across packages

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass. The specification and this plan precede the code |
| II. Verification Is Evidence | Pass. Test tasks are not cached, and each suite is an expected source |
| III. Modular by Capability | Pass. The API has one module, `health`. No package without a consumer |
| IV. Server Authority | Pass. No value is moved. Valkey is only pinged |
| V. Games Are Independent and Untrusted | Pass. The sandbox only depends on the SDK, and the web application only on the host and the protocol |
| VI. Strict and Explicit TypeScript | Pass. The shared configuration and Oxlint enforce it |
| VII. Accessible, Server-Rendered Interfaces | Pass. Checked with axe and with a stopped backend |

## Design

### Connection of a game

`game-host` has two layers. `connectGame` knows a window, an origin and the protocol, and no document. `openGame` adds the frame and
the lifecycle. So the protocol is tested without a browser, and the browser tests only cover what needs one. `game-sdk` takes the window
as an option for the same reason.

The host treats a message in this order: source window, origin, envelope, version, handshake, method, capability, payload. The first
check that fails decides about the answer.

### Readiness

The readiness module gets a list of named probes. Each one races against a limit of 2 seconds, and all run at the same time, so the
answer takes less than 3 seconds however many hang.

### Shutdown

The first signal stops the listener, waits for the open requests, and closes the stores. A timer ends the process with an error after 10
seconds.

### Registration of games

A server function of the web tier reads the manifest file and the trusted origins on each request. This is runtime configuration and no
business rule. The game catalog replaces the file later and keeps the manifest.

### Evidence

Each Vitest and Playwright configuration has its own `sourceId`. The end-to-end suite starts its own stores with Testcontainers and the
production builds of the applications, on ports of its own.

## Project Structure

### Documentation (this feature)

```text
specs/001-engineering-foundation/
├── spec.md
├── scenarios.md
├── plan.md
├── research.md
├── quickstart.md
├── tasks.md
├── checklists/requirements.md
└── contracts/
    ├── game-manifest.md
    ├── game-protocol.md
    └── http-api.md
```

### Source Code (repository root)

```text
apps/
├── api/                 # Hono: src/modules/health, composition root in src/main.ts
├── web/                 # TanStack Start: src/routes, src/features
└── game-sandbox/        # Static application that stands in for a game
games/                   # Documented location of the future games
packages/
├── contracts/           # HTTP schemas shared by api and web
├── database/            # Connection, migrations, generated types
├── game-protocol/       # Schemas and compatibility rules
├── game-sdk/            # The end of the game
├── game-host/           # The end of the platform
├── typescript-config/
└── ui/                  # Theme, button, component catalog
tests/
├── contract/            # SDK and host against the protocol
├── e2e/                 # Browser
├── integration/         # PostgreSQL and Valkey
├── services/            # Starts both stores for the two suites that need them
└── tooling/             # Rules of the repository
infrastructure/
├── docker/valkey.conf
└── games/local.json     # Manifests for development
```

**Structure Decision**: The structure of the brief, with three additions. `tests/tooling` checks the rules of the repository, which fits none
of the other suites. `tests/services` starts the containers for the integration and the end-to-end tests. `infrastructure/games` has the manifests for development.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | | |
