# Research: Game Sessions

Checked on 2026-12-27. What was not checked is marked as assumed.

## Form and signature of tickets

- **Decision**: a JSON Web Signature in compact form with Ed25519, made and checked with `node:crypto` in the package `packages/game-tickets`.
- **Rationale**: the documentation of Node.js names `sign(null, data, key)` and `verify(null, data, key, signature)` for Ed25519. Tried with Node.js 26.15.1, the version of the workspace: a signature has 64 bytes, and
  a changed text is refused. The Game Server only holds a public key, so a break-in there cannot create tickets. Both sides share about 80 lines.
- **Alternatives**: `jose` adds a dependency for one fixed algorithm. HMAC needs the same secret on both sides. A random ticket in Valkey would need a request of the Game Server for each connection, and be lost with Valkey.

## Who keeps the state of a session

- **Decision**: PostgreSQL has the state and the lease. Renewals are plain updates of one row.
- **Rationale**: 120 sessions every 10 seconds are 12 small updates a second. A lease in Valkey could be lost, and would then refund running games.
- **Alternatives**: a lease in Valkey, or one renewal for all sessions of an instance. The second one is a possible later improvement and not needed for this number.

## Limits that several players share

- **Decision**: a start takes one advisory transaction lock, reads the clock, and counts the open sessions.
- **Rationale**: counting without a lock lets two starts pass at 119. The same lock gives an order of the charges, which the closing of a season needs: whoever waited for the lock at midnight sees every charge from
  before. The locked part is a count over an index with at most 120 rows and two inserts.
- **Alternatives**: a counter row has to be corrected after every defect. The isolation level `SERIALIZABLE` makes starts fail and repeat under load.

## Refund because of time

- **Decision**: a loop in the Platform API looks for expired sessions every 10 seconds. After a pause of more than 45 seconds, or after its start, it waits 90 seconds.
- **Rationale**: the loop knows best whether the platform was able to work: if its own last pass is old, reports could not arrive either. The Game Server repeats at the latest every 36 seconds with a time limit of 5, so 90 seconds contain two attempts.
- **Alternatives**: a timer for each session is lost with the process. `pg_cron` is another extension to run, and does not know whether the API was reachable.

## Delivery of events

- **Decision**: tables for events and deliveries, and a loop in the same process, which is woken after a commit and otherwise looks every second.
- **Rationale**: there is one process, so nothing has to be sent to another one. One row for each delivery makes order, repetition and the question of the season closing simple queries.
- **Alternatives**: a queue library, a stream of Valkey, or a message broker would be a second store that can disagree with PostgreSQL. `LISTEN` and `NOTIFY` bring nothing within one process.

## Generated sequences

- **Decision**: `fast-check` with `fc.commands`, and `scheduledModelRun` or a real parallel start of the commands against PostgreSQL. It is proposed in ADR-0036 and not yet approved.
- **Rationale**: its documentation has model-based runs with a printed `seed`, `path` and `replayPath`. The registry shows version 5.0.1.
- **Assumed**: 1000 sequences with up to 20 commands take less than 3 minutes with one container of PostgreSQL. If not, they run in several schemas at the same time. The number is not reduced.

## Assumed about other features

- `post`, `lockAccount`, `requireActiveAccount`, `requirePlayableGame` and `requirePartOpen` behave as in the foundations.
- The stack of the Game Server (022) gives it a private network to the Platform API, and the proxy does not route `/internal`.
