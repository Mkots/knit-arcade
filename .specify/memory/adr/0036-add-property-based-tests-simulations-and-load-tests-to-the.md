# ADR-0036 — Add property-based tests, simulations and load tests to the layers

**Status** Accepted

**Date** 2026-12-27

**Scope** tests/*, apps/api, apps/game-server

**Supersedes** None

## Context

[ADR-0010](0010-test-in-four-layers-with-real-dependencies.md) stays in force. The economy adds rules that must hold for every sequence of operations, numbers that are only right if thousands of players behave as expected, and the goal of 100 people playing at the same time.

## Decision

- **Properties**: `fast-check` in the existing unit and integration suites. A failure prints its seed, and the seeds of found defects become normal tests.
- **Simulation**: a suite `tests/simulation` that calls the same functions as production for payout, stitches, XP and rewards, with fixed seeds and described kinds of players.
- **Load**: a program in `tests/load` that plays real sessions through web, Platform API and Game Server with the play protocol.
- **Pages**: `lighthouse` with the Chromium of Playwright, against a production build with fixed data.
- **Real visits**: `web-vitals` in the web application, with daily counts in the Platform API.
- Properties run with every pull request, and so do small runs that only prove that the other tools work. Full simulations and page measurements run when the owner starts them (at night until [ADR-0040](0040-verify-drafts-by-impact-and-merges-completely.md)), the full load test on demand before a release, and none of them on the production server.

## Alternatives

- **k6**: a good tool for HTTP, but its scripts cannot use our protocol package and the bots of the games, and it is a binary outside of pnpm.
- **Autocannon**: only repeats requests and plays no game.
- **A spreadsheet for the economy**: cannot follow the sequence of single players, and is a copy of the rules.

## Consequences

- Load numbers from a runner of GitHub say little about the production server. The report names the machine, and the final measurement needs one like it.
- Heavy runs are evidence of their own and no source of the gate for each pull request.

## Related requirements

This record supports `req:platform-quality/fr-001`, `req:platform-quality/fr-004`, `req:platform-quality/fr-005`,
`req:platform-quality/fr-006`, `req:platform-quality/fr-017` and `req:platform-quality/fr-018`. They are in the
specification [platform-quality](../../../specs/028-platform-quality/spec.md).

## References

- [Stack: testing](../stack.md#testing)
