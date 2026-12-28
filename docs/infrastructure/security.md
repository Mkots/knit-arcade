# Production: Security and Credentials

## Who can do what

| Holder | Can |
|---|---|
| Whoever may write to `main` or publish a release | Change production through the workflows |
| The token of Pier, and the administrator of the panel | Everything on the server, and read all credentials |
| `root` over SSH | The same. Only for preparation and emergencies, never for a deployment |
| A token of the CMS | Edit and publish documents and pictures, as far as it and its owner may. Never players, balances or administrators |
| Pull requests | Nothing. They get no secret and no access to the environment `production` |

Each container has only what it needs: no root rights in our own images, a read-only file system for web and API, no capabilities where the
service allows it, and limits for memory and logs.

## Credentials

Provisioning creates each one at random and never replaces it. The values are in the environment of the owning stack in Pier, encrypted, and
in a file on the server that only root can read. They are in no log, image, artifact or document. Whoever needs one reads it in the
panel.

| Name | Stack | Purpose | Copies | Replace |
|---|---|---|---|---|
| `POSTGRES_ADMIN_PASSWORD` | data | Administration, creates the roles | | by hand |
| `POSTGRES_MIGRATIONS_PASSWORD` | data | Changes the schema, restores | migrations, jobs | command |
| `POSTGRES_API_PASSWORD` | data | Reads and writes rows | api | command |
| `POSTGRES_BACKUP_PASSWORD` | data | Reads everything | jobs | command |
| `POSTGRES_CMS_PASSWORD` | data | Owns the schema `cms`, and has no right in another one | cms | command |
| `VALKEY_PASSWORD` | data | Ephemeral store | api | command |
| `TICKET_PRIVATE_KEY` | data | Signs the tickets for the Game Server, which only gets the public key that belongs to it | api | not yet |
| `GAME_SERVER_CREDENTIAL` | data | Proves the Game Server to the API | api, game-server | command |
| `GATEWAY_KEY` | data | Lets the web application pass requests on to the API | api, web | command |
| `ADMIN_PROOF_PRIVATE_KEY` | data | Signs what administrators do. The API only gets the public key that belongs to it | cms | by hand |
| `CMS_SECRET` | data | Signs the sign-in of administrators. A new one signs everybody out | cms | command |
| `STORAGE_ADMIN_USER`, `STORAGE_ADMIN_PASSWORD` | storage | Creates buckets and users | nobody | by hand |
| `STORAGE_BACKUP_USER` | storage | Name of the user for backups | jobs | not needed |
| `STORAGE_BACKUP_PASSWORD` | storage | Writes backups, reads assets | jobs | command |
| `STORAGE_RESTORE_USER` | storage | Name of the user for restorations | jobs, only for a restoration | not needed |
| `STORAGE_RESTORE_PASSWORD` | storage | Writes assets | jobs, only for a restoration | command |
| `STORAGE_CMS_USER` | storage | Name of the user for pictures | cms | not needed |
| `STORAGE_CMS_PASSWORD` | storage | Reads, writes and deletes below `public/cms/`, which everybody can read | cms | command |
| `ERRORS_SESSION_SECRET` | errors | Signs sessions of the error tracking | | command |
| `ERRORS_OWNER_PASSWORD` | errors | First login as `owner@knit-arcade.win` | | by hand |
| `ERRORS_API_TOKEN` | errors | Retention, upload of source maps | | command |
| `ERRORS_WEB_KEY`, `ERRORS_API_KEY`, `ERRORS_SANDBOX_KEY`, `ERRORS_GAME_SERVER_KEY`, `ERRORS_CMS_KEY` | errors | Sending errors. Not secret: those of web and sandbox are in every browser | web, api, sandbox, game-server, cms, jobs | not possible |
| `BACKUP_COPY_*` | jobs | Copy of the backups at another place. Created by the owner | | by hand |
| `SMTP_URL` | api | Sends emails to players. Created by the owner | | by hand |
| `PIER_TOKEN` | environment `production` of GitHub | All operations. Created by the owner | | by hand |

## Replace a credential

```bash
pnpm infra:rotate POSTGRES_API_PASSWORD
```

The command replaces it in its stack and in every copy, and restarts what uses it. This interrupts the service for some seconds. If it
stops halfway, run it again.

By hand:

- **`PIER_TOKEN`**: create a new token in Pier, update the secret on GitHub, run `pnpm infra:status`, then delete the old token.
- **`ERRORS_OWNER_PASSWORD`**: change it in the error tracking. The value in Pier only matters for a new, empty one. Update it there too.
- **`ADMIN_PROOF_PRIVATE_KEY`**: write 64 new hexadecimal digits, for example from `openssl rand -hex 32`, into the environment of `knit-arcade-data` in the panel, and run
  `pnpm infra:deploy <version> api cms` with the version that runs. The API gets the new public key first. Until the CMS follows, a few minutes later, the API refuses what the
  CMS sends. Publications are sent again by themselves, and commands to players have to be repeated.
- **`BACKUP_COPY_*`**: as in [recovery](recovery.md#copy-at-another-place).
- **`SMTP_URL`**: as in [emails to players](#emails-to-players).
- **`POSTGRES_ADMIN_PASSWORD`** and **`STORAGE_ADMIN_*`**: no procedure has been tested. Nobody can use them from outside, because the
  database is private and the console of the storage is off, but the S3 interface accepts the administrator. If one of them leaks, make a
  backup, copy it to another place, and provision the stack again with an empty volume.

Access tokens of the CMS begin with `knitcms_`. Administrators create and revoke them in the panel, they expire after at most 90 days, and the database only has their SHA-256. What
to do after a leak is in [the guide](../cms-cli.md#a-token-has-leaked).

A leaked credential is replaced first and investigated afterwards.

## Emails to players

Until the owner has chosen a provider, the API starts with a warning, emails wait, and each is given up when its link would be useless. A player
cannot recover a password then, so nobody should be invited before. Nothing is ordered or configured without the owner.

1. Get a credential for SMTP from the provider, and add its records SPF, DKIM and DMARC to the domain.
2. In the panel of Pier, add both to the environment of the stack `knit-arcade-api`:
   - `SMTP_URL`, such as `smtps://<user>:<password>@<server>:465`. Percent-encode special characters of the user and the password. `smtp://` works
     too, and is refused if the server offers no encryption.
   - `MAIL_FROM`, such as `Knit Arcade <arcade@knit-arcade.win>`.
3. Deploy the running version again with `pnpm infra:deploy <version> api`, and register with an address of your own.

The log has a line for each email that was sent, not accepted or given up, and each one that is given up is an error in the error tracking. They name
the kind of the email and never the recipient.

## Data of players

Passwords are stored as hashes of Argon2id, and proofs of sessions and links as SHA-256 of 256 random bits. A dump of the database therefore signs
nobody in. It still has the addresses, so treat it and every backup like a credential. A deleted account is gone from the database at once, and
from the backups when they expire. After a restoration, a later deletion has to be repeated.

Reports of errors contain the message without what looks like a credential or an address, the stack, the release and the ID of the request.
Cookies, headers, bodies, queries and addresses never leave the application. Source maps go only to the error tracking.
The [code](../../packages/error-reports/src/options.ts) builds each report again from a list of what is allowed.
