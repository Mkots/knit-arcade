# ADR-0009 — Settle the virtual economy on the server

**Status** Accepted

**Date** 2026-12-25

**Scope** Future wallet, loyalty, shop and reward features

**Supersedes** None

## Context

Players will earn and spend virtual currency. Everything in a browser can be changed by its user, and messages can arrive twice.
Knit Arcade never handles real money.

## Decision

The server alone decides about value.

- Games report what happened. The backend decides whether that is plausible and what it is worth.
- Each change of a balance is a row in an append-only ledger, written in the same transaction as its effect.
- Each operation carries an idempotency key with a unique constraint in PostgreSQL. A repeated request returns the first
  result.
- Amounts are integers in the smallest unit.

## Alternatives

- **Rewards computed by the game.** Anyone could grant themselves currency.
- **Only a mutable balance.** It could be neither audited nor repaired.

## Consequences

Balances can be recomputed and explained. Games need the network to pay out rewards. This record binds future features. The
foundation contains no part of the economy.

## Related requirements

None yet. The features for the wallet, loyalty, the shop and rewards will refer to this record.

## References

- [Stack: data](../stack.md#data)
