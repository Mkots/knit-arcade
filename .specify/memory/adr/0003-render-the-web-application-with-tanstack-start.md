# ADR-0003 — Render the web application with TanStack Start

**Status** Accepted

**Date** 2026-12-25

**Scope** apps/web

**Supersedes** None

## Context

The arcade needs pages that are useful before JavaScript has loaded, typed routing and an interactive client for hosting
games. The brief prescribes React, TanStack Start, TanStack Router and TanStack Query.

## Decision

`apps/web` is a TanStack Start application, organized by feature.

- Routes in `src/routes/` stay thin and use the file conventions of TanStack Router. Features live in `src/features/`.
- TanStack Query owns server state. Local React state comes first. Zustand is approved for client state that several
  distant components share, and is added when the first such state exists.
- Server functions of TanStack Start only do what belongs to the web tier, such as reading its runtime configuration.
  Business operations go to the Hono API.

## Alternatives

- **Next.js or a client-only application.** Not in the approved stack, and the latter breaks server rendering.
- **Business logic in server functions.** It would split the rules between two backends.

## Consequences

Pages work without waiting for the client bundle. The boundary between web tier and API needs attention in review, because
TanStack Start makes it easy to put a rule on the wrong side.

## Related requirements

This record supports `req:engineering-foundation/fr-007`, `req:engineering-foundation/fr-019` in the
[foundation specification](../../../specs/001-engineering-foundation/spec.md).

## References

- [Stack: web](../stack.md#web)
