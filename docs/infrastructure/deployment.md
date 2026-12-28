# Production: Provision, Release, Operate

[The contract](../../specs/002-production-infrastructure/contracts/operations.md) lists all commands. They only start a workflow, so they
need the `gh` CLI with access to the repository, and no access to the server. `gh run watch` shows the result.

## Prepare a server

By hand, once for each server:

1. Install Ubuntu, Docker with Compose, and [Pier](https://github.com/joveptesg/pier) 1.10. The operations refuse another version of Pier.
2. Point the names of the [contract](../../specs/002-production-infrastructure/contracts/domains.md) to the server.
3. Create the administrator of Pier, and give the panel the name `pier.knit-arcade.win`. Then close port 8443 of
   the first setup, so that only 22, 80 and 443 are open to everybody. The proxy of Pier still needs it: allow it from the networks of
   Docker first with `ufw allow from 172.16.0.0/12 to any port 8443 proto tcp`, or the panel stops answering.
4. Create a token in Pier. Store it as the secret `PIER_TOKEN` in the environment `production` of the repository. This environment only
   admits the branch `main` and tags `v*`.

Then `pnpm infra:bootstrap`. It checks the server first and names everything that is missing. It creates only what does not exist, so repeat
it whenever a definition of the infrastructure changed.

## Release

Once, for the first release: its images are new packages on GHCR, which can start as private. Then the deployment stops at the API. Make the
packages `knit-arcade-*` public, or give Pier a login for `ghcr.io` under its registries, and start the failed jobs again.

Publish a release with a tag such as `v0.2.0` on GitHub, from a commit of `main` whose checks passed. Look at the
[evidence of all layers](../quality.md#evidence-before-a-release) for this commit first. The workflow does not check the long runs.

```mermaid
flowchart TD
  publish[Owner publishes v0.2.0] --> confirm{On main, and<br/>checks passed?}
  confirm -->|no| refused[Refused, nothing is built]
  confirm -->|yes| build[Build and test the affected images] --> manifest[Create the tag deploy/v0.2.0<br/>and attach release.json]
  manifest --> deploy[Pier deploys this tag,<br/>one application after the other]
  deploy --> ready{Ready in time?}
  ready -->|no| back[The earlier release returns,<br/>the workflow fails]
  ready -->|yes| smoke[Check production from outside]
```

Pier does not deploy `v0.2.0` itself, because its images are built after this tag exists. The workflow creates a second one,
`deploy/v0.2.0`, that only has the definitions with the exact images. Never create, move or delete such a tag by hand.

Turborepo decides which images are built. All others are taken from the release before. If a run fails, choose "Re-run failed jobs":
images that exist are not built twice, and applications that are current are not restarted. The workflow of an older release refuses
to replace a newer one.

Beside this, three runners build `knit-cms`, the [command line of the CMS](../../specs/029-cms-cli/spec.md), for Linux on x64 and arm64 and for macOS on Apple silicon. Each one starts its file, and then
the release gets the archives `knit-cms-<platform>.tar.gz` and `knit-cms-checksums.txt`. The deployment does not wait for them. If only this fails, the release is in production nevertheless, and
"Re-run failed jobs" attaches the files later.

A failed check from outside does not return the release, because its cause is often a name, a certificate or another service. Read
the result and decide.

Start no second operation that changes production while one is waiting. GitHub keeps only the last one that waits, and cancels the other.

### The first release of the Game Server

The names of its stack, its credentials and its project of the error tracking are new, so do this once and in this order:

1. Register a game in [`registry.ts`](../../apps/game-server/src/registry.ts). Without one, the server never becomes ready, and the release stops there.
2. Point `play.knit-arcade.win` to the server.
3. `pnpm infra:bootstrap`. It creates `ERRORS_GAME_SERVER_KEY`. Without it, the release is refused before anything changes.
4. Publish the release, and make the new package `knit-arcade-game-server` public.

Releases from before it have no Game Server. They can still be deployed, and leave the one that runs alone. The operations derive its public
key for tickets from the private one of the API at each deployment.

The API signs a ticket for each start of a paid session with this key, and a ticket is valid for 60 seconds. Both stacks name one key with the identifier `1`. The Game Server accepts
several public keys, so a key is changed without refused starts in three releases: first [`game-server.yaml`](../../infrastructure/stacks/game-server.yaml) gets the new public key beside the
old one, then `api.yaml` the new private key with its own `TICKET_KEY_ID`, and at last the old public key goes. If both change at the same time, starts are refused until both have the
new key, and their stakes come back. Open games are not affected, because only a new connection needs a ticket.

A release of the Game Server ends all open games, and paid sessions are refunded. Choose a quiet hour. If only other applications changed, it
keeps running.

### The first release of the CMS

`apps/cms` uses a beta of Payload. The owner accepted `4.0.0-beta.15` for production on 2026-12-27, so releases have the CMS. Another beta is not accepted with it: as long as
[`inventory.ts`](../../infrastructure/operations/src/inventory.ts) does not name it in `ACCEPTED_BETAS`, a release leaves the CMS out, and deploys everything else. A stable version needs no entry.

Once, and in this order:

1. Point `cms.knit-arcade.win` to the server.
2. `pnpm infra:bootstrap`. It creates the credentials of the CMS, its user of the storage and its project of the error tracking.
3. Publish the release, and make the new package `knit-arcade-cms` public.
4. Create the first administrator. This is part of the preparation of the server, so it runs there, as `root`:

   ```bash
   docker exec -it pier-knit-arcade-cms-cms-1 node dist/commands/create-administrator.js
   ```

   It asks for the name and the email address, and prints a link that sets the password once within 24 hours. No log has it. It refuses if an administrator exists.
5. In the CMS, open each kind of document and take over the definitions in force. Then the CMS knows the games, the categories and the items that came with the platform.

The API works without the CMS, and players do not notice when it is down. What was published while the API is down is sent again later. Releases from before the CMS have none, and
leave the one that runs alone.

## Go back

```bash
pnpm infra:rollback web v0.1.0
```

One application returns to the definition and the image of that release. If a migration since then removed something that the earlier
API needs, the rollback is refused before anything changes. Then fix the error in a new release.

A release and a return of the API work while the ephemeral store is down. The check of the container belongs to the definition of each release,
so going back to one from before `/health/serving` existed still needs the store. As long as the store is down, the check from outside
fails after a release, which returns nothing.

A bad static release goes back the same way. Visitors with an open page keep their files, because files with a hash stay available.

### In the panel of Pier

It works without GitHub Actions: open the service, choose the tag such as `deploy/v0.1.3`, and deploy it. The panel also shows which tags were
deployed before. It does less than the command, so prefer the command:

- It does not wait for a release that is being deployed. Look at the workflows first.
- It does not return if the application does not become healthy. Deploy the tag from before again.
- It knows no order. For the API, deploy `knit-arcade-migrations` first, and `knit-arcade-api` only if that succeeded.

Leave the automatic deployment off. A pushed tag would start before anybody checked it.

Releases up to `v0.1.2` have no such tag, so neither way can deploy them.

## Look at the state

| Question | Command |
|---|---|
| What runs, from which image, how full is the disk, how old is the backup? | `pnpm infra:status` |
| Does it work for visitors? | `pnpm infra:smoke` |
| Are the pages fast at real visits of the last 28 days? | `pnpm infra:web-vitals` |
| What went wrong inside? | `https://errors.knit-arcade.win`, or the logs of the container in the panel of Pier |

The check from outside sends one error, "Check of production. Nothing is wrong", to the projects of the web application and the sandbox.
It is removed with all other errors after 90 days.

## Troubleshooting

| What you see | Meaning and next step |
|---|---|
| `Pier refused the token` | It was revoked or replaced. Create a new one and update the secret `PIER_TOKEN` |
| `Only … GB of the disk are free` | Nothing was changed. `infra:status` shows the size of each volume. Images that no release needs can be removed one by one in the panel. Never prune the whole server: it may have other projects |
| `Pier could not deploy deploy/…` | The lines below it come from Pier and the application. What ran before runs again, unless the message says something else |
| `… has no tag deploy/…` | The release is older than these tags, or its workflow did not end. Start the failed jobs again |
| `Another deployment took the place of …` | Somebody deployed in the panel at the same time. Look at what runs, and repeat the operation |
| `The change may still be running` | The connection to Pier was lost, and nothing else was changed. Wait until the containers of the stack are calm in the panel, then repeat the operation |
| `… does not lead to the server` | The name has another address in DNS |
| `… already leads to another service` | Somebody else uses the name in Pier. The operations never take it over |
| The certificate of a new name is not valid | Traefik orders it at the first visit. If it stays, look at the log of `pier-traefik`: the DNS or a limit of Let's Encrypt |
| `This release does not work with the schema after …` | See [Go back](#go-back) |
| The API answers 503 at `/health/ready` | The answer names the store. The API recovers by itself when the store is back |
| The API answers 503 at `/health/serving` | The database does not answer. Only this decides about the container, so a release or a return works while the ephemeral store is down, and fails while the database is |
| `ERRORS_GAME_SERVER_KEY of knit-arcade-errors` is missing | `pnpm infra:bootstrap` was not run since the Game Server was added |
| `… of knit-arcade-…` is missing for `cms` | `pnpm infra:bootstrap` was not run since the CMS was added |
| The CMS answers 503 at `/health/ready` | The database does not answer |
| The Game Server answers 503 at `/health/ready` | No module of a game runs. Its log says why each worker failed |
| `The season … waits for …` in the error tracking | See [A season is not closed](#a-season-is-not-closed) |
| `The latest backup failed` | See [recovery](recovery.md#a-backup-failed) |

### A season is not closed

The API closes a month by itself, normally at most 20 minutes after its end. On the first of a month, its log then has `season finalized`. If a season is still open an hour after its end, the
log has `season close overdue`, the error tracking an alarm, and both again every hour until it is closed. The field `waitingFor` says why it waits. Nobody can force a closing, because XP that a player earned would be lost.
Remove the cause, and the next pass within 30 seconds goes on. Until then players only miss their place in the final ranking and a part of their stitches, which they get afterwards.

| `waitingFor` | Where to look | What helps |
|---|---|---|
| `sessions` | A paid session of the month is open. It should be settled or refunded 15 minutes after its charge. Look for `a refund failed` and `work on the sessions waits` in the log of the API. Its `sessionId` leads to the player in the CMS | Remove the error that the log names, with a release if it is in the code. The refund is repeated every 10 seconds |
| `tournaments` | A tournament that ended in the month is not final. Look for `tournament close failed` and `tournament close overdue`, which have its `tournamentId` | Remove the error that the log names. An administrator can also cancel the tournament in the CMS, and everybody gets the entry back |
| `events` | A consumer cannot process an event. Look for `a delivery failed` and `a delivery failed too often`, which name `consumer`, `event` and `eventId`. `open deliveries` has their number every minute | Release a correction of this consumer. The delivery is repeated every 30 seconds and has its effect once. Never remove the delivery by hand |
| `closing` | The closing itself failed. `season close failed` has the reason. `lock timeout` means that something kept a lock for more than 5 seconds, which should end by itself | If it stays, look for a transaction that hangs, and restart the API. Release a correction for every other error |

After a stop for more than a month the seasons are closed one after the other, the oldest first. A later one that waits for an earlier one has no alarm of its own.

## Add a game

1. Build it as [games/README.md](../../games/README.md) describes. Its specification comes first. Its rules are part of the Game Server and need nothing here.
2. Add a stack such as [`sandbox.yaml`](../../infrastructure/stacks/sandbox.yaml), and its name in the settings of Caddy in
   [`static.yaml`](../../infrastructure/stacks/static.yaml) with `import application <id> https://knit-arcade.win`.
3. Add it to `APPLICATIONS` and the names of `knit-arcade-static` in [`inventory.ts`](../../infrastructure/operations/src/inventory.ts), and its
   recipe in [`build.ts`](../../infrastructure/operations/src/build.ts).
4. Add its project to [`errors.yaml`](../../infrastructure/stacks/errors.yaml), and its key to the credentials of `knit-arcade-errors`. The jobs
   need the key as well, for a restoration.
5. Add it to [`production.json`](../../infrastructure/games/production.json) and its origin to `TRUSTED_GAME_ORIGINS` in
   [`web.yaml`](../../infrastructure/stacks/web.yaml) and [`api.yaml`](../../infrastructure/stacks/api.yaml). Both need the same list: the API refuses to publish a
   game of another origin and hides one that is published already, and the web application opens no frame of it. The file has no effect on a game that was ever published in the
   catalog.
6. Move its name in the [contract](../../specs/002-production-infrastructure/contracts/domains.md) out of the reserved ones, and add it to the
   [check of production](../../infrastructure/operations/src/smoke.ts).
7. After the merge: `pnpm infra:bootstrap`, then a release.

## Add a service

Steps 2, 3 and 6 in the same way, with a route of its own if it has a public name. The [tests of the
definitions](../../tests/infrastructure/src/definitions.test.ts) refuse a service without limits for memory and logs, or with a port that is open
to the internet. A service that always runs needs a health check, and the stack
the service `ready`. Write definitions in the block style of YAML, because Pier rewrites them line by line.
