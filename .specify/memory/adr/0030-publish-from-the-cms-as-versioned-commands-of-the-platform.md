# ADR-0030 — Publish from the CMS as versioned commands of the Platform API

**Status** Proposed

**Date** 2026-12-27

**Scope** apps/cms, apps/api, apps/web

**Supersedes** None

## Context

Administrators edit banners, games, tournaments, achievements and more. The rules for them belong to modules of the Platform API, and players must not notice when the CMS is down. A CMS that writes into the tables of the platform would pass by every rule.

## Decision

- The CMS owns drafts, schedules and editorial history. The Platform API owns what is in force.
- Publishing sends the whole document with its kind, identifier and an increasing version to the Platform API. The owning module checks it completely and stores it, or refuses it with reasons that the CMS shows at the document.
- The web application reads published content only from the Platform API.
- Actions on players, such as a block or a correction of a balance, are commands with a reason and an idempotency key. The module that owns the data carries them out in its own transaction and writes the audit entry in the same one.
- Every request carries an assertion that the CMS signs for 60 seconds: administrator, permissions, identifier. The Platform API checks the signature and the permission for each command again.
- Lists of players, transactions and sessions are queries to the Platform API. The CMS stores no copy.

## Alternatives

- **The CMS writes into the schema `platform`**: no second check, and two owners of each table.
- **The Platform API reads from the CMS**: every page of a player would depend on it, or need a cache with rules of its own.
- **Events through a queue**: an administrator would not see at once why something was refused.

## Consequences

- A definition exists twice, as a draft and in force. The version says which is newer, and a comparison finds differences.
- Whoever controls the CMS can do what its roles allow, up to the limits that the Platform API sets for each command. That is why these limits and the audit are there and not in the CMS.

## Related requirements

This record supports `req:content-management/fr-009`, `req:content-management/fr-010`,
`req:content-management/fr-014`, `req:content-management/fr-015`, `req:game-catalog/fr-002` and
`req:game-catalog/fr-005`. They are in the specifications
[content-management](../../../specs/023-content-management/spec.md),
[game-catalog](../../../specs/005-game-catalog/spec.md).

## References

- [Stack: backend](../stack.md#backend)
