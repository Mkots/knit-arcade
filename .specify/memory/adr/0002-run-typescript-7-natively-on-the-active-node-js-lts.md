# ADR-0002 — Run TypeScript 7 natively on the active Node.js LTS

**Status** Accepted

**Date** 2026-12-25

**Scope** Whole project

**Supersedes** None

## Context

The brief prescribes TypeScript 7, ES modules and the active LTS release of Node.js. At the time of the decision,
TypeScript 7.1 was a stable release, so no preview distribution was needed. Node.js 26 was the active LTS line, and it runs
erasable TypeScript without a build step.

## Decision

- The `typescript` package, version 7, checks types. It never emits: Vite and tsdown compile.
- Node.js runs development code and scripts from the TypeScript sources. `erasableSyntaxOnly` keeps them runnable, and
  relative imports name the `.ts` file.
- `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on for everything.
- `verbatimModuleSyntax` is on, except in `apps/web`: TanStack Start advises against it, because it can keep server code in
  the bundle of the browser.
- [`package.json`](../../../package.json) pins pnpm in `packageManager` and Node.js in `engines.runtime`. pnpm installs that
  Node.js, and every command line tool as a [pnpm tool](https://pnpm.io/tools), so the lockfile has the checksum of each.

## Alternatives

- **TypeScript 6 or the preview package.** The stable release of version 7 exists and works with the chosen tools.
- **mise for the tools.** A second installer and a second place for versions, for something that pnpm 12 does itself.
- **tsx or ts-node.** One more loader for something that Node.js does itself.

## Consequences

Enums, parameter properties and namespaces with code are not available. A tool that needs the JavaScript compiler API of
TypeScript 6 cannot be added without a second TypeScript. Revisit this with each new LTS line of Node.js.

## Related requirements

This record supports `req:engineering-foundation/fr-001` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: platform](../stack.md#platform)
