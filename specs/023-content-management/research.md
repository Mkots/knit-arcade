# Research: Content Management and Administration

Checked on 2026-12-27 in the npm registry, in the documentation of Payload and in its source at the tag `v4.0.0-beta.15`. Nothing was installed or run.

## What was checked

| Fact | Source |
|---|---|
| `latest` of `payload` is 3.97.0, `beta` is 4.0.0-beta.15 | npm |
| `@payloadcms/tanstack-start` exists for version 4 only. It asks for Vite 8, `@tanstack/react-start` `^1.169.1`, `@tanstack/react-router` `^1.170.44`, `@vitejs/plugin-react` 6, `@vitejs/plugin-rsc` `^0.5.38`, React 19.3.1 and `graphql` 16. The versions in the catalog of this repository fit; the last two are missing in it | npm, `pnpm-workspace.yaml` |
| Node.js `^24.22.3 \|\| >=26.13.1`, TypeScript 6.0.3 or later, Zod 4.6 | npm, migration guide |
| The PostgreSQL adapter takes a schema name and text or UUID identifiers, and runs given migrations at the start in production | documentation, source |
| The account of a collection has `maxLoginAttempts`, `lockTime`, `tokenExpiration` and sign-in sessions that can be revoked | documentation |
| A locked account gets an error of its own, `LockedAuth`, and a refresh extends the sign-in session | source of `login.ts` and `sessions.ts` |
| The Local API respects access control unless told otherwise. Before version 4 it was the other way round | migration guide |

## What is assumed until the trial

- It type-checks and builds with TypeScript 7. The guide only names a minimum.
- 640 MB are enough for the panel.
- The S3 adapter works with RustFS, including the headers for public pictures.
- The panel works with a content security policy that allows no foreign scripts.

## Decisions

### Payload 4 with the adapter for TanStack Start

- **Decision**: pin `4.0.0-beta.15` or a later version exactly, for development only. See [ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md).
- **Rationale**: the owner chose version 4, and the repository keeps one web framework.
- **Alternatives**: the adapter for Next.js is the fallback if the trial fails because of the adapter. Payload 3 contradicts the choice of the owner.

### Own table of publications instead of the scheduled publishing of Payload

- **Decision**: the collection `publications` is the queue. A loop in the CMS sends what is due.
- **Rationale**: Payload would publish the latest draft and know no answer of another system. The state has to be shown at the document anyway, so a second queue would only be
  another place for the same fact.
- **Alternatives**: jobs of Payload. They have leases for several workers, which one process does not need.

### Version as a number of our own

- **Decision**: each document has an integer `version`, raised under a lock of its row. The earlier versions of Payload keep this number.
- **Rationale**: the versions of Payload have random identifiers without an order.
- **Alternatives**: the time of the change. Two saves in one millisecond would be equal.

### Ed25519 with the functions of Node.js for the proof

- **Decision**: sign and verify with `node:crypto`. The form is a JSON Web Token with exactly one allowed algorithm.
- **Rationale**: the Platform API holds no secret that could create a proof, and needs no new dependency.
- **Alternatives**: a shared secret: whoever reads the settings of the API could act as an administrator. `jose`: fits, but does more than this one case needs. Network rules
  alone: every process in the network would have all rights.

### One internal listener

- **Decision**: `/internal/v1` is served on a second port, bound to the address of the network `knit-arcade-internal`. Its members are the API, the CMS and the Game Server.
- **Rationale**: a mistake in a route of the proxy cannot publish it.
- **Alternatives**: a rule in the proxy that refuses the path. One wrong rule opens everything.

### Two audits, one view

- **Decision**: the Platform API records what it does, and the CMS what happens only there. The page has one tab for each.
- **Rationale**: an entry can be saved together with its effect only where the effect is. A copy could differ.
- **Alternatives**: everything in the CMS. An effect without an entry would be possible.

### Links instead of email for administrators

- **Decision**: the link for a password is created with the reset token of Payload, 24 hours long, and shown once to the inviting administrator.
- **Rationale**: no second sender of email, and the team is small.
- **Alternatives**: the queue of 003. The CMS would then be able to send email in the name of the platform.
