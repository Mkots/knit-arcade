# Production: Architecture

What runs where. The rules are in the [specification](../../specs/002-production-infrastructure/spec.md), the reasons in ADR
[0016](../../.specify/memory/adr/0016-run-production-on-one-server-with-docker-compose.md) to
[0025](../../.specify/memory/adr/0025-deploy-the-applications-from-tags-through-pier.md), and the exact settings in
[`infrastructure/stacks/`](../../infrastructure/stacks).

## Overview

```mermaid
flowchart LR
  visitor[Visitor] -->|HTTPS| traefik
  owner[Owner] -->|publishes a release| github[GitHub Actions]
  github -->|images| ghcr[(GHCR)]
  github -->|deployment tag| repository[(Repository)]
  github -->|asks for a deployment| pier
  repository -->|definitions| pier
  subgraph server[Server]
    pier[Pier] --> traefik[Traefik<br/>certificates, routes]
    traefik -->|apex| web[web]
    traefik -->|api| api[api]
    traefik -->|play| games[game-server]
    games -->|internal port| api
    traefik -->|cms| cms[cms]
    cms -->|internal port| api
    cms --> pg & rustfs
    traefik -->|www, sandbox, memory, meteor, dungeon, ui| caddy[Caddy]
    traefik -->|s3| rustfs[(RustFS)]
    traefik -->|errors| rustrak[(Rustrak)]
    api --> pg[(PostgreSQL)]
    api --> vk[(Valkey)]
    migrations[migrations<br/>once per release] --> pg
    jobs[jobs<br/>daily backup] --> pg & rustfs & rustrak
    publishers[publishers of sandbox, memory-grid, meteor-rush, dungeon-run and ui<br/>once per release] --> caddy
  end
  ghcr -->|pulls| server
  rustfs -.->|optional copy| elsewhere[(Storage at another place)]
```

[The contract](../../specs/002-production-infrastructure/contracts/domains.md) lists every public name. The names of the planned games
answer with 404 until a game exists.

## Stacks

Each stack changes alone. A release never restarts the first four. The others are connected to the repository, and Pier deploys them from
the tag `deploy/<version>` of a release. The CLI of the CMS, `knit-cms`, is no stack: a release only has it as [files to download](deployment.md#release).

| Stack in Pier | Services that always run | Changed by |
|---|---|---|
| `knit-arcade-data` | `postgres`, `valkey` | `infra:bootstrap` |
| `knit-arcade-storage` | `rustfs` | `infra:bootstrap` |
| `knit-arcade-errors` | `rustrak` | `infra:bootstrap` |
| `knit-arcade-static` | `caddy` | `infra:bootstrap` |
| `knit-arcade-migrations` | none, runs once | a release |
| `knit-arcade-api`, `knit-arcade-game-server`, `knit-arcade-web` | `api`, `game-server`, `web` | a release |
| `knit-arcade-cms-migrations` | none, runs once | a release with the CMS |
| `knit-arcade-cms` | `cms` | a release with the CMS |
| `knit-arcade-sandbox`, `knit-arcade-memory-grid`, `knit-arcade-meteor-rush`, `knit-arcade-dungeon-run`, `knit-arcade-ui` | none, copies its files once | a release |
| `knit-arcade-jobs` | `schedule` | a release |

Most stacks end with the service `ready`. It only waits for the others, so that Pier answers when the stack works or failed.

**Who owns what**: this repository owns the definitions. Pier owns the containers, the routes, the certificates and the credentials. Do not
edit a stack in the panel: no operation notices it, and the next change of the definition overwrites it.

## Networks

| Network | Members | Internet |
|---|---|---|
| `pier-net` | Traefik, and every service that has a network, because Pier connects them | yes |
| `knit-arcade-data` | PostgreSQL, Valkey, API, CMS, migrations of both, jobs | no |
| `knit-arcade-internal` | API, Game Server, CMS | no |
| `knit-arcade-storage` | RustFS, its setup, CMS, jobs | no |
| `knit-arcade-errors` | Rustrak, its setup | no |
| `knit-arcade-static` | Caddy | yes |

PostgreSQL and Valkey listen only on their address in `knit-arcade-data`, and the port 4001 of the API only on its address in `knit-arcade-internal`. The ports that Pier needs for its routes are bound to `127.0.0.1`.
From outside, only 22, 80 and 443 are open.

## Persistent data

| Volume | Owner | Content | After its loss |
|---|---|---|---|
| `knit-arcade-postgres` | PostgreSQL | Data of the platform | Restore a backup |
| `knit-arcade-objects` | RustFS | Assets, and the backups themselves | Restore from the copy at another place, if there is one |
| `knit-arcade-errors` | Rustrak | Errors and source maps, 90 days | Restore a backup |
| `knit-arcade-static` | Caddy | Releases of static applications | Deploy the release again |
| `knit-arcade-work` | Jobs | Files of a backup or restoration that runs now | Nothing |

Valkey keeps nothing on disk.

## Known limits

- One server: while it is down, everything is down.
- A release of the Game Server ends every open session. Paid ones are refunded, so release it when few people play.
- An update of the API or the web application interrupts it for a few seconds. Static applications change without a failed request.
- Backups are on the same disk until a [copy at another place](recovery.md#copy-at-another-place) is configured.
- The token of Pier has all rights of the panel. Pier knows no smaller ones.
- Nobody gets a message when something fails. GitHub reports a failed workflow, and `pnpm infra:status` shows the rest on demand.

## Defined and not released yet

The [Game Server](../../specs/022-game-server/spec.md) and the [CMS](../../specs/023-content-management/spec.md) are defined and were not released yet. Their limits of
512 and 640 MB, and 128 MB more for the API, raise the sum of all limits of running services from about 3.5 to 4.8 GB of the 5.4 GB of the server, before Pier and the system.
This is too close to rely on: the [load test](../../specs/028-platform-quality/spec.md) has to show the real use, and the owner decides about a larger server before the release.

A release leaves the CMS out if its Payload is a beta that the owner did not accept. `4.0.0-beta.15` is accepted, see [its first release](deployment.md#the-first-release-of-the-cms).
