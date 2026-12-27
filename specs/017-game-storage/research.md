# Research: Game storage

Checked on 2026-12-27: the existing schema, migrations and conventions of the repository. No library is added. Nothing was measured.

## Protection against lost changes

- **Decision**: a revision that each save must name, checked under the lock of the account.
- **Rationale**: the game learns about a conflict and can join both documents. The lock of the account also orders a save and the deletion of the account.
- **Alternatives**: the last save wins, which loses data silently. Merging in the platform needs knowledge about the content.

## Repeated saves

- **Decision**: recognise a repetition by the revision and the equal content.
- **Rationale**: no key has to be stored, and a repetition has no value to protect.
- **Alternatives**: the header `Idempotency-Key` as for operations with value, with a table of keys and their removal.

## Deleted documents

- **Decision**: keep the row with its revision and remove the content.
- **Rationale**: if the revision started again at 0, an open game could overwrite a newer document by accident, because the numbers would repeat.
- **Alternatives**: a random token instead of a number is longer to explain and hides the order.

## Type of the content

- **Decision**: `text` with compact JSON.
- **Rationale**: see the [data model](./data-model.md). `jsonb` changes the order of keys and refuses `\u0000`.
- **Alternatives**: `jsonb`, or files in the object storage, which cannot take part in the transaction of a deletion.

## Rate limit

- **Decision**: a bucket in the memory of the Platform API. An entry is removed when it is full again, after at most 10 seconds.
- **Rationale**: there is one process, and losing the counters only allows some more saves. It works without Valkey.
- **Alternatives**: Valkey adds a request and a failure to each save. Columns in the table add a write to each refused one.

## Rules for a document

- **Decision**: one pure function in `packages/game-protocol`, used by the Platform API and by the demo mode of the page.
- **Rationale**: a game meets the same rules in both. The depth is checked in a loop, not by recursion, so that a deep document cannot exhaust the stack.
- **Alternatives**: two copies that drift apart.
