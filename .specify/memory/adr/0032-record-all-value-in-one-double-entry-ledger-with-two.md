# ADR-0032 — Record all value in one double-entry ledger with two currencies

**Status** Proposed

**Date** 2026-12-27

**Scope** apps/api, packages/database

**Supersedes** None

## Context

[ADR-0009](0009-settle-the-virtual-economy-on-the-server.md) asks for an append-only ledger. The exchange changes two currencies at once, a tournament holds the entries of many players until it pays prizes, and every invariant should be one query.

## Decision

- One ledger for beads and stitches. A transaction has a unique operation key, a kind, a reference and at least two postings, and its postings add up to zero for each currency.
- Besides the players there are accounts of the system: `issuance` creates value, `sink` takes it, `games` stands between stakes and payouts, and each tournament has an `escrow`.
- The balance of a player is a row that changes in the same transaction. A check in the database keeps it from falling below zero.
- The role of the API may insert and read rows of the ledger, and neither change nor delete them.
- A correction is another transaction with a reason and a person.

## Alternatives

- **A single row for each movement**: simpler, but a prize without its source looks like any other, and lost value is hard to find.
- **Two ledgers**: the exchange would need a rule that connects both.
- **Computing the balance from the ledger each time**: slower with every session, and no place for a check against overdrafts.

## Consequences

- The amount of value in the platform is the negative balance of `issuance`, which the metrics of inflation use.
- Issuance, sink and games have no balance row, because every session would lock it. Their balance is computed. Each escrow has one, so that a
  check keeps it from falling below zero.
- About four rows for each settled session. Look at the size of the table when it reaches 50 million rows.

## Related requirements

This record supports `req:wallet/fr-002`, `req:wallet/fr-003`, `req:wallet/fr-004`, `req:wallet/fr-005`,
`req:wallet/fr-007`, `req:wallet/fr-018`, `req:tournaments/fr-014` and `req:tournaments/fr-017`. They are in the
specifications [wallet](../../../specs/008-wallet/spec.md), [tournaments](../../../specs/021-tournaments/spec.md).

## References

- [Stack: data](../stack.md#data)
