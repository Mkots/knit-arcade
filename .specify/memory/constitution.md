# Knit Arcade Constitution

## Core Principles

### I. Specification First

- A specification MUST exist before the code that implements it.
- Requirements MUST have stable identifiers. A revision MUST rise when, and only when, the required behaviour changes.
- Acceptance criteria MUST be measurable, and edge cases MUST be decided in the specification, not in the code.
- Every requirement that needs code or a test MUST be linked to it by a flashtrace ID. `specknit lint` and
  `specknit trace` MUST pass before a feature is done.
- A tag MUST stand for behaviour that exists. Tagging a stub, a skipped test or unrelated code is a defect.

### II. Verification Is Evidence

- `specknit gate` MUST evaluate reports of test runs that really happened, on the sources being judged.
- Test results MUST NOT be cached, edited or invented. A missing report is a failure.
- Passing tests do not prove compliance on their own. Someone who did not write a test SHOULD review what it asserts.

### III. Modular by Capability

- The Platform API MUST stay one deployable modular monolith, organized by business capability. It alone decides about
  accounts and value.
- Beside it, two parts MAY run as processes of their own: one Game Server for the rules of all games, and the content
  management. Another process needs an amendment.
- The Game Server MUST NOT know accounts, balances or prices, and MUST NOT access a store. The content management MUST
  NOT access data of the platform except through the Platform API.
- Domain logic MUST NOT depend on transport, and dependencies MUST be passed explicitly. Dependency injection
  frameworks and generic repositories are not used.
- A shared package MUST have one narrow purpose and an explicit public entry point. Catch-all utility packages and
  circular dependencies are forbidden.
- An abstraction or a dependency MUST serve something that exists today.

### IV. Server Authority

- Business rules MUST run on the backend. The web application and the clients of games present state and send intents.
- The rules and the result of a game MUST be computed on the Game Server, and the value of a result only by the
  Platform API.
- PostgreSQL MUST be the only source of truth for balances, transactions, rewards, progression, items and achievements.
- Emptying Valkey MUST NOT lose player assets or pay a reward twice.
- An operation that moves value MUST be atomic, idempotent and recorded.

### V. Games Are Independent and Untrusted

- The client of each game MUST be buildable and deployable on its own, and each game MUST be playable in a demo mode
  without the platform.
- The platform MUST NOT import code of a game. The only exception is the Game Server, which imports the server modules
  that its registry lists.
- A failure of one server module MUST NOT end sessions of another game.
- Games MUST run in cross-origin iframes and talk to the platform only through the versioned game protocol.
- Every message MUST be checked for origin, source window and shape. Wildcard target origins are forbidden.
- A game MUST NOT receive platform credentials, and MUST only get the capabilities granted to it.

### VI. Strict and Explicit TypeScript

- Strict checks MUST stay on, including unchecked index access and exact optional properties.
- Explicit `any`, non-null assertions and unsafe type assertions are not allowed.
- Input from outside the process MUST be validated at run time.

### VII. Accessible, Server-Rendered Interfaces

- The web application MUST render on the server and stay useful while a service behind it is down.
- Interfaces MUST work with a keyboard, on a small screen and with assistive technology.
- Server state MUST have one owner in the client. It is never copied into another store.

## Scope Constraints

- Knit Arcade uses virtual currency only. Real money, deposits, withdrawals, cash equivalents and payment integrations
  are out of scope permanently.
- All games and their assets MUST be original.
- The application MUST NOT contain Specknit demonstrations, traceability dashboards or marketing for Specknit.
- Repository content is written in English.
- The technologies in [stack.md](stack.md) are approved. Replacing one needs an accepted decision record.

## Development Workflow

- A feature goes through specification, plan, tasks, implementation and verification in `specs/`.
- A decision that concerns more than one feature is recorded in `.specify/memory/adr/`.
- `pnpm check` MUST pass before a commit is pushed, and `pnpm verify` before a pull request is merged.
- Commits follow Conventional Commits and are small enough to review.

## Governance

This constitution takes precedence over other practices of the repository. A pull request amends it with a rationale and
an updated version: MAJOR for removing or redefining a principle, MINOR for adding or materially extending one, PATCH for
wording. Reviewers check each change against it, and a plan that deviates MUST justify that under complexity tracking.

### Proposed amendment 2.0.0

This text contains a proposal. Version 1.0.0 stays in force until the owner merges the pull request with this change, and
features 022, 023 and those that need them MUST NOT be implemented before.

- **Changed**: III allows a Game Server and a content management as processes of their own. IV separates the result of a game
  from its value. V describes clients and server modules of games separately.
- **Reason**: the owner decided on a separate server for the rules of games and on Payload CMS. Version 1.0.0 demands one
  deployable backend and forbids the platform to import any code of a game.
- **Why MAJOR**: a rule of principle III and one of principle V are redefined. The Platform API itself stays a modular monolith, and all
  other rules are unchanged.
- **Records**: [ADR-0026](adr/0026-run-game-rules-in-one-separate-game-server-with-a-worker-for.md),
  [ADR-0028](adr/0028-authorize-game-sessions-with-signed-tickets-and-settle-them.md),
  [ADR-0029](adr/0029-manage-content-and-operations-with-payload-cms-4-in-its-own.md) and
  [ADR-0030](adr/0030-publish-from-the-cms-as-versioned-commands-of-the-platform.md).

**Version**: 2.0.0, proposed on 2026-12-27 (in force: 1.0.0) | **Ratified**: 2026-12-25 | **Last Amended**: 2026-12-25
