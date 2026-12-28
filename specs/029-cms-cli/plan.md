# Implementation Plan: Command Line for the CMS

**Branch**: `claude/project-thread-8s80mv` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

The CMS gets access tokens with few rights, and an interface that speaks the documents of the contracts. `apps/cms-cli` is a thin client of it: it knows no rule about content, and
becomes one executable file that belongs to each release.

## Technical Context

**Language/Version**: TypeScript 7 on Node.js 26

**Primary Dependencies**: Commander for commands and help. Payload, Zod and tsdown as before

**Storage**: Schema `cms`: table `access_tokens`, a column `access_token_id` in `publications`, a column `upload_key` in `pictures`. One migration

**Testing**: Unit tests of the tool with a stand-in for `fetch`, integration tests of the tool against the real CMS, one end-to-end test of the panel, a test of the executable

**Target Platform**: macOS on Apple silicon, Linux with glibc on x64 and arm64

**Project Type**: Command-line tool, and an extension of the CMS

**Constraints**: No second set of rules. No token in an output

**Stack and decisions**: [backend](../../.specify/memory/stack.md#backend). Accepted:
[ADR-0029](../../.specify/memory/adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md),
[ADR-0030](../../.specify/memory/adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md).
Decided with this feature: [ADR-0041](../../.specify/memory/adr/0041-give-programs-access-to-the-cms-with-personal-tokens-and-a.md)

## Constitution Check

| Principle | Result |
|---|---|
| I. Specification First | Pass |
| II. Verification Is Evidence | Pass |
| III. Modular by Capability | Pass. The tool is a client and no process of the platform. It only imports `packages/contracts` |
| IV. Server Authority | Pass. The tool decides nothing. The platform still checks each publication |
| VI. Strict and Explicit TypeScript | Pass. Every answer is parsed |
| V, VII | Not touched, except the page for tokens, which works with a keyboard |

## Design

### Access tokens

`apps/cms/src/access-tokens`:

- **Collection** `access-tokens`: `name`, `administrator`, `permissions`, `hash` (hidden, unique), `expiresAt`, `lastUsedAt`, `revokedAt`. Nobody creates, changes or deletes one through the collection. Reading is
  limited to the own ones, or all with `administrators.manage`.
- **Endpoints** `issue`, `:id/revoke` and `current`, see the [contract](contracts/cms-api.md#tokens).
- **Strategy** in `administrators.auth.strategies`: reads `Authorization: Bearer knitcms_…`, refuses every path that is not on its list, finds the hash, checks expiry, revocation and the state of the owner, and returns the
  account with its roles and with `accessToken: { id, name, permissions }`. It notes the last use at most every 5 minutes.
- `readActor` intersects the permissions of the roles with those of `accessToken`. Every check of a permission goes through it already, so there is one place for the rule.
- The list in `reach.ts` names each request with its method and path, not only the collections, so an endpoint that Payload or a feature adds to a collection stays out of reach.

`writeAuditEntry` adds the token of the request to `details`. New actions: `token.create`, `token.revoke`, and `publication.request`, which is only written for a request with a token, because the platform records every
publication but does not know tokens. `publications.accessToken` names the token for the count at a revocation. The right at the time of a scheduled publication is that of the administrator.

The page `/admin/access-tokens` has a form, the value once with a button to copy it, and the list with revocation.

### Documents

`apps/cms/src/documents/draft-endpoints.ts` adds the endpoints of the [contract](contracts/cms-api.md#documents) to each collection. They use `toDocument` and `fromDocument` of the kind:

- Read at depth 0, a chosen picture is an identifier. `readPicture` then gives `{ id }`, and `keepPicture` turns `{ id }` into a choice.
- A save merges the top level of the file into the draft, converts it, and calls the same `create` and `update` of Payload as the panel, with the account of the request. So hooks, versions, conflicts and audit are the same.
- `fromDocument` ignores what it does not know. So the result is converted back, and a place of the input that is missing there is refused as `unknown_field`.

`apps/cms/src/documents/describe-kinds.ts` makes the JSON Schema from the Zod schema of the kind in `packages/contracts`, with `{ id }` for a picture.

### Tool

`apps/cms-cli`:

| File | Task |
|---|---|
| `main.ts` | The process: arguments, streams, exit code |
| `run.ts` | `run(argv, environment)`: builds the program and turns failures into output and exit code. Everything outside comes in as an argument, so tests need no process |
| `client.ts` | Requests, time limits, no redirects, failures as `CliError` |
| `sign-in.ts` | Token and address from the environment or the settings |
| `output.ts` | JSON or text, without tokens and control characters |
| `pictures/` | One upload and the search for a lost one, and the list of several |
| `commands/auth.ts`, `commands/documents.ts`, `commands/publications.ts`, `commands/pictures.ts` | One file for each group |

### Release

`pnpm --filter @knit-arcade/cms-cli build:executable` builds `apps/cms-cli/dist/knit-cms` with the Node.js that runs it. It is no `build` of Turborepo, because nothing depends on it and each run would keep 154 MB in the cache. `KNIT_CMS_VERSION` gives the version. `scripts/check-executable.ts` starts the file with an empty environment. The job `Build the CLI` of `release.yml` runs on three
runners, and the job after it attaches archives and checksums. The deployment does not wait for them.

## Project Structure

```text
apps/cms/src/access-tokens/         tokens, strategy, page
apps/cms/src/documents/             draft endpoints, description of the kinds
apps/cms-cli/                       the tool
packages/contracts/src/cms-api.ts   schemas of the answers
docs/cms-cli.md                     how to use it
```

## Complexity Tracking

None.
