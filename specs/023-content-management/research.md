# Research: Content Management and Administration

Checked on 2026-12-27 in the npm registry, in the documentation of Payload and in its source at the tag `v4.0.0-beta.15`. The [trial](#result-of-the-trial) ran on the same day.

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

## Result of the trial

**Passed, all 6 criteria.** Pinned: `4.0.0-beta.15` for every package of Payload, with `@vitejs/plugin-rsc` 0.5.41 and `graphql` 16.15.0. It ran on 2026-12-27 outside of the repository with the
adapter for TanStack Start, Node.js 26.15.1, the versions of the catalog and `strictPeerDependencies`. The stores were `postgres:18.7-alpine` and `rustfs/rustfs:1.1.0`. The owner accepted this
beta for production on 2026-12-27. Another one needs a new decision.

| Criterion | Result |
|---|---|
| 1. Build and types | Built with Vite 8.4.6. TypeScript 7.1.2 finds no error with our base settings and `skipLibCheck`, without `any` in our code. Four lines of the template had to change because of `exactOptionalPropertyTypes` |
| 2. Schema `cms` | The migrations ran as `knit_cms` and created 21 tables, all in `cms`. The same role gets "permission denied for schema platform" |
| 3. Pictures | A credential that may only write and delete below `public/cms/` stored a picture, which is readable without a credential (200). An object outside of `public/` and the list of the bucket are not (403) |
| 4. Due publication | Due while the process was killed: sent once after its return. Killed between sending and answer: sent again and accepted, as the contract expects. In the test of the memory, 1283 publications were sent once each |
| 5. Memory | 5 people for 10 minutes in a container with 640 MB and without swap: 3849 pages of the panel, 5132 saves, 1283 uploads of up to 4.9 MB, 1283 publications, no failure. Peak of the container 257 MiB, no kill, no restart |
| 6. Sign-in | Limits, cookie, 8 hours, refused refresh, one text for five different refusals, single-use link, deactivation, no GraphQL. An unknown address and a locked account take as long as a wrong password (all about 105 ms) |

The people of criterion 5 were scripts that sent the requests of a browser. A real Chromium only signed in and saved a draft, with a content security policy that allows no foreign origin, and reported no violation.

What the trial showed for the implementation:

- **`POST /api/<collection>/first-register` ignores the access control** and registers anybody while no account exists. An endpoint of our own with the same path comes first and refuses, and a hook before `create`
  refuses everybody without a sign-in, except for the command of the operator.
- `forgotPassword`, `refresh` and `login` reach the hook before the operation. A locked account and an unknown address never reach the check of the password, so this hook spends its time.
- Setting a password with a link signs in at once, which our hook before the sign-in refuses for somebody `invited`. A hook before the validation therefore makes the account `active` first.
- A generated migration imports types without `type`, and the index of the migrations has no file extensions. Node.js then refuses both, so they are corrected by hand after each generation.
- The template loads fonts from Google. We leave these lines out.

## Decisions

### Payload 4 with the adapter for TanStack Start

- **Decision**: pin `4.0.0-beta.15` exactly. See [ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md).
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

### A smaller version of each picture

**Added on 2026-12-27, after the specification was agreed.** It is new behaviour, so a person should confirm it. Without it, the lobby misses its budget on phones.

- **Decision**: the CMS stores a version with a width of 640 pixels at the upload (FR-022), and small windows load it (FR-023).
- **Reason**: the lobby MUST show its largest content on a phone within 2500 ms (`platform-quality/fr-012`). With the largest pictures that the platform allows, it took 2524 to 2560 ms, because the covers of the games compete with the
  banner for the slow line. With covers of 640 pixels it took 2409 and 2411 ms.
- **Memory**: four pictures of 4096 x 4096 pixels at the same time took 0.3 seconds and a peak of 183 MB in the image of production, which has 640 MB.
- **Not chosen**: stricter limits for covers, because editors would have to prepare two files, and covers would be blurred on wide screens. A service that resizes on request, because it is another process with a cache to run.
- **To undo it**: remove the transformer in `apps/cms/src/config.ts`. Documents without a smaller version stay valid. The columns in the schema `cms` may stay.

### Links instead of email for administrators

- **Decision**: the link for a password is created with the reset token of Payload, 24 hours long, and shown once to the inviting administrator.
- **Rationale**: no second sender of email, and the team is small.
- **Alternatives**: the queue of 003. The CMS would then be able to send email in the name of the platform.
