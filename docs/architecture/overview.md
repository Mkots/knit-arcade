# Architecture

The reasons are in the [decision records](../../.specify/memory/adr/). This page shows how the parts fit together.

## At run time

```mermaid
flowchart LR
  subgraph browser[Browser]
    page[Page of the platform<br/>game-host]
    subgraph frame[Sandboxed iframe, other origin]
      game[Game<br/>game-sdk]
    end
    page <-->|game protocol<br/>postMessage| game
  end
  web[apps/web<br/>TanStack Start]
  api[apps/api<br/>Hono]
  pg[(PostgreSQL<br/>authoritative)]
  vk[(Valkey<br/>ephemeral)]
  static[Static files of a game]

  page -->|pages| web
  page -->|HTTP| api
  game -->|loads| static
  api --> pg
  api --> vk
```

Games have no connection to the API. Whatever a game needs from the platform goes through the protocol, where the platform checks
the sender, the shape and the capability of each message.

| Part | Responsibility | Not its responsibility |
|---|---|---|
| `apps/web` | Rendering, navigation, state of the interface, hosting frames, its own runtime configuration | Business rules, access to the stores |
| `apps/api` | Business rules, authority over data, health | Rendering |
| `apps/game-sandbox` | Stand-in for a game in development and tests | Being a game |
| `packages/contracts` | Schemas of the HTTP API that web and API share | Logic |
| `packages/database` | Connection, migrations, generated types | Business queries, which belong to their module in the API |
| `packages/error-reports` | What a report of an error may contain | Sending it, which the SDK of each application does |
| `packages/game-protocol` | Messages, versions, capabilities, manifests | Windows, frames, frameworks |
| `packages/game-sdk` | The end of the game | Anything about the host |
| `packages/game-host` | The end of the platform, frames and their lifecycle | Anything about the SDK, React |
| `packages/ui` | Theme and shared components | Knowledge of features |

## At build time

```mermaid
flowchart TD
  web[apps/web] --> contracts & host[game-host] & protocol[game-protocol] & ui & reports[error-reports]
  api[apps/api] --> contracts & database & reports
  sandbox[apps/game-sandbox] --> sdk[game-sdk] & reports
  games[games/*] --> sdk
  sdk --> protocol
  host --> protocol
```

An import that is not in this picture fails `pnpm analyze`. The zones are in [`fallow.toml`](../../fallow.toml), forbidden packages in
[`tools/fallow-rules.jsonc`](../../tools/fallow-rules.jsonc), and [tests](../../tests/tooling/src/boundaries.test.ts) prove that both
work.

Internal packages export their TypeScript sources. There is no build step between them, and the applications bundle what they use.

## A module of the backend

The API is one process. A business capability gets a directory:

```text
apps/api/src/modules/<capability>/
├── routes.ts        # HTTP: parse, call, answer
├── <operation>.ts   # The rules. No import from Hono
└── <operation>.test.ts
```

[`main.ts`](../../apps/api/src/main.ts) creates connections and passes them to the modules. A module calls another one through the
functions it exports, not through its tables. `health` is the only module today.

## Games

[The life of a frame](../../specs/001-engineering-foundation/contracts/game-protocol.md) is: create, handshake, connected, closed. The
platform refuses a game before it loads anything if its origin is not trusted or is the origin of the platform. Closing sends
`session.ended`, stops listening at once, and removes the frame after a quarter of a second, so that the game can still receive that
message.

[games/README.md](../../games/README.md) says how to add one.

## Related

- [Data, transactions and recovery](data.md)
- [Production](../infrastructure/architecture.md)
- [Conventions](../conventions.md)
- [Technology stack](../../.specify/memory/stack.md)
