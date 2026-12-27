# Research: Currency Exchange

What was checked on 2026-12-27, and what is assumed. This feature chooses no new library. Those for locks and properties are in the [research of the wallet](../008-wallet/research.md).

## A table of its own for the limit

- **Decision**: a row for each exchange with its day, and a sum under the lock of the wallet.
- **Rationale**: the row also answers repeated keys. The sum has few rows, because a day has at most 100 exchanges.
- **Alternatives**: a sum over the ledger, which would read tables of another module. A counter for each day, which is a second copy of the same fact. A counter in Valkey, which would forget the limit.

## The confirmation names the beads

- **Decision**: the request has both amounts, and the platform compares them with the rate.
- **Rationale**: a release can change the rate while a page is open. The player gets what they confirmed, or a new preview.
- **Alternatives**: a stored offer with an identifier and an end, which needs a table and a cleanup. An identifier for the version of the rate, which says less to a reader and protects no better.

## Refuse instead of reduce

- **Decision**: an amount above the limit or the balance is refused as a whole.
- **Rationale**: an exchange is final, so it must be exactly what was confirmed.
- **Alternatives**: exchange as much as possible, which surprises.

## Only the repetition while a result is unknown

- **Decision**: the page keeps the key until the platform answered it, and offers nothing else meanwhile.
- **Rationale**: nothing else protects an exchange. A purchase has the owned item and a refill has its day, but a second exchange with a new key is valid and final.
- **Alternatives**: a pause between two exchanges on the platform, which also stops intended ones. The key in the storage of the browser, which helps only after loading the page again, when the balances are current anyway.

## The preview comes from the platform

- **Decision**: a request for each preview, 300 ms after the last change.
- **Rationale**: the constitution keeps rules out of the browser. A copy of the rate there could differ.
- **Alternatives**: calculate in the browser with the rate of the state, which is faster and a second implementation.
- **Assumed**: 300 ms feel immediate. The check by hand in the quickstart shows whether they do.

## Is the rate right?

It is a hypothesis of the [economy model](../../docs/design/economy.md#closed-loops), checked there by hand. No simulation ran yet. Platform quality varies the coefficients.
