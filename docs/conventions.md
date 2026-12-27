# Conventions

What tools check is configured and not repeated: [Oxlint](../.oxlintrc.json), [Oxfmt](../.oxfmtrc.json),
[TypeScript](../packages/typescript-config/base.json), [Fallow](../fallow.toml).

## Code

- **Names**: files in kebab-case, types in PascalCase, values in camelCase, constants that never vary in UPPER_CASE. A server-only file of
  the web application ends with `.server.ts`.
- **Imports**: relative within a package, with the extension, and by the package name across packages. A package only offers what its
  `index.ts` exports. No other barrel files.
- **Types**: infer them from Zod schemas at the borders of the process. Inside, plain types. No `any`, no `!`, no unsafe `as`.
- **Dependencies are arguments.** Functions get their connections, clocks and loggers, so that tests can pass others.
- **Comments** give reasons that the code cannot show.
- **Abstractions** come with their second use, not before.

## Input and errors

- Parse everything that comes from outside: requests, messages, settings, files, responses of other services.
- Expected outcomes are values, such as a union with a `status`. Exceptions are for the unexpected.
- The API answers each failure with [one envelope](../specs/001-engineering-foundation/contracts/http-api.md#contract-http-api). Codes are
  stable and in snake_case. Messages are for developers and reveal nothing internal.
- The interface tells the visitor what happened and what they can do, in the words of the arcade.

## Logs

The API writes JSON to the standard output, one line for each request, with `requestId`. Pass data as fields and keep the message
constant. Never log secrets, tokens or the content of messages. Levels: `error` needs a person, `warn` heals itself, `info` is a normal
event.

## Settings

Environment variables only, documented in [`.env.example`](../.env.example) and validated once at the start by the application that uses
them. An invalid setting stops the start and is named without its value. A game puts its settings in the build, so nothing there is a
secret.

A new variable goes into the schema of the application, `.env.example`, and `globalPassThroughEnv` in `turbo.json`.

## Tests

- A unit test lives next to its code. Suites across packages live in `tests/`.
- A tag such as `// [test:<group>/fr-001#1]` stands above the test that proves a requirement. Each tag exists once.
- Wait for a condition, never for a time. Use the clock of the test when time is the subject.
- Check a rule for all inputs with `checkProperty` from `packages/properties`. A failure prints how to repeat it.
- A new suite takes its stores from `ownServices`, and calls `refuseProduction` before it connects to anything else.
- Test behaviour from outside. A test that repeats the implementation proves nothing.

## Interfaces

- Native elements first: a button is a `<button>`, a status is an `<output>`.
- Colors come from the theme in `packages/ui`, whose pairs have a contrast of at least 4.5:1.
- A component moves to `packages/ui` when a second feature needs it. It gets a story there.
- TanStack Query owns server state. Local React state comes next. Zustand is for client state that distant components share.
