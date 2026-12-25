# Research: Engineering Foundation

Facts were checked against package metadata and by running the tools on 2026-12-25. Decisions of the whole project are in the
[records](../../.specify/memory/adr/). The following choices were made during the design and concern details.

## Node.js 26

**Decision**: Node.js 26. **Rationale**: The release index of nodejs.org marks it as LTS since version 26.13.0, and version 24 is in
maintenance. **Alternatives**: Node.js 24 would also satisfy every tool.

## Serving the web application

**Decision**: `srvx` serves the output of `vite build`. **Rationale**: The build has a standard `fetch` handler and a directory with
assets, and srvx is a small server for exactly that. The hosting guide of TanStack Start names it. **Alternatives**: Nitro is a version 3
prerelease and adds a second build layer that matters only for hosting platforms. Hono could serve it, too, with more code.

## Valkey client

**Decision**: `iovalkey`, which the Valkey project maintains. **Rationale**: It is plain JavaScript and has everything the platform
plans to use. **Alternatives**: `@valkey/valkey-glide` needs a native library for each platform. It is worth another look when a
cluster is used.

## Bundling the API

**Decision**: `tsdown` bundles the API with the internal packages, and leaves packages of the registry external. **Rationale**: Internal
packages are TypeScript sources, which Node.js refuses to run from an installed `node_modules`. **Alternatives**: Running the sources in
production depends on the layout of the workspace.

## Database types

**Decision**: kysely-codegen writes the types of the schemas `public` and `platform`, and its option `--verify` finds drift.
**Rationale**: No comparison of our own is needed. The first migration only creates the schema `platform`, so the generated types
are empty. kysely-codegen leaves out the tables of the migrator.

## Local settings

**Decision**: Scripts load `.env` with Node's `--env-file-if-exists`. **Rationale**: No further dependency, and variables of the
environment win. Schemas validate the result at startup.

## Architecture checks

**Decision**: Zones in Fallow for imports between parts, a Fallow rule pack for imports of packages, and `tests/tooling` to prove that both
work. **Rationale**: Zones only know files of the project, so forbidding React in the protocol takes a rule for the package name.

## Approved but not installed

Zustand, Phaser and PixiJS are approved, and nothing needs them yet. They are installed with their first use, because the constitution
forbids dependencies without a purpose.
