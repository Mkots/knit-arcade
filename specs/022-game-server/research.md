# Research: Game Server

All checks were made on 2026-12-27. The trials ran on a computer of a developer. They helped to decide and are no test evidence for a requirement.

## A child process for each game

**Decision**: Each module runs in a child process that is started with `fork`, inside of the same container.

**Rationale**: FR-017 demands that a module can be ended whatever its code does. A design trial on Node.js 26.15.0 and macOS compared both ways:

| Module does | Worker thread, limit of 64 MB, `terminate()` | Child process, `--max-old-space-size=64`, `SIGKILL` |
|---|---|---|
| Endless loop | Ended in 2 ms | Ended in 3 ms |
| Pushes objects into an array | Ended by the limit | Ended by the limit, at most 117 MB resident |
| Pushes arrays with numbers | **Ignored the limit and `terminate()`**, 1.3 GB after 6 seconds | Ended by the limit, at most 119 MB resident |
| Allocates buffers | Not counted by the limit, ended by `terminate()` | Not counted by the limit, ended 12 ms after `SIGKILL` |

An idle child process needed 39 MB. A child process also keeps the credential away from the code of games.

**Alternatives**: worker threads, see above. A container for each game: stronger, but three more stacks and releases. No isolation: an endless loop stops all games.

**Checked**: options of `fork`, `kill` and serialization in the documentation of Node.js 26. **Assumed**: the same behaviour on Linux. The infrastructure suite tests it in the container (T055).

## WebSocket with `ws`

**Decision**: `ws` 8 with `noServer`, `maxPayload` of twice the largest message and compression off. The server itself refuses more than 8192 bytes, because `ws` closes without a `bye`. The HTTP server is `node:http`.

**Rationale**: It has no dependencies, closes with 1009 above `maxPayload`, and has `bufferedAmount` for slow receivers. Node.js has a WebSocket client, but no server. Version 8.23.4 is the latest in the registry. The types come from `@types/ws`.

**Alternatives**: Hono with its WebSocket helper: another layer around the same library, and the server has only three HTTP paths. Server-sent events with POST: two channels, and the order between them would be our problem. Socket.IO: a protocol
of its own.

**Checked**: `maxPayload` and `bufferedAmount` in the documentation and the source of `ws`. **Assumed**: Traefik behind Pier passes WebSockets on and does not close them within 20 seconds, because the page sends something every 5 seconds. T055 and the check of production find out.

## Tickets

**Decision**: `verifyTicket` of `packages/game-tickets`, which belongs to game-sessions (007). This feature only remembers which `jti` was used.

**Rationale**: Signing and checking stay in one place. The memory of used tickets is enough, because after a restart the Platform API refuses a second start of the same session.

**Alternatives**: checking the signature here as well: the same rules twice.

## JSON for all messages

**Decision**: JSON as text, also between server and worker. A view becomes text once, in the worker.

**Rationale**: At most 40 sessions with 20 states in a second and a few KB each are a few MB in a second. JSON can be read in the tools of the browser.

**Alternatives**: a binary form or differences: smaller, but harder to test. To be looked at again if the load test misses its limits.

## Complete views instead of differences

**Decision**: Each state is complete, at most 32 KB.

**Rationale**: A page can drop all but the newest, and resuming, gaps and slow receivers need no extra rules.

## Random numbers

**Decision**: `sfc32` with a seed of 128 bits from `crypto.randomBytes`, as plain state inside of the state of the module. `nextInt` rejects values that would favour small numbers.

**Rationale**: Fast, small and repeatable. A player sees only few results of a game, and the seed is never sent. No value depends on more than one session.

**Alternatives**: a cryptographic generator in the module: slower and not plain data. `Math.random`: not repeatable.

## Seed and options of a module

**Decision**: `create` gets an object with the seed only.

**Rationale**: No game needs options today, and a module that knew the mode could treat demos differently. The object can get fields later.

## What a restart costs

**Decision**: A stop ends all sessions. There is no waiting for games to end.

**Rationale**: The longest session takes 870 seconds, and a release would wait that long while it accepts nobody. Refunds are automatic.

**Alternatives**: saving states: needs a store, which the constitution forbids for this server, and a format that survives a change of the rules.
