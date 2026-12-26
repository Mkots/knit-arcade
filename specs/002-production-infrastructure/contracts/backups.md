# Contract: Backups

A backup is a prefix in the bucket `knit-arcade-backups`, named by its time in UTC: `backups/2027-01-31T02-15-00Z/`.

| Object | Content |
|---|---|
| `platform.dump` | `pg_dump` in the custom format |
| `errors.tar.gz` | Consistent copy of the SQLite file without credentials, and the source maps |
| `assets.tar.gz` | Objects of `knit-arcade-assets` |
| `manifest.json` | `version`, `createdAt`, and `sha256` and `bytes` of each object. It is written after the others were downloaded and compared, so a prefix without it is no backup |

**Time**: every day at 02:15 UTC, immediately if the latest one is older than that, and again after an hour if one failed.

**Retention**: the newest backup of each of the latest 7 days, 4 ISO weeks and 3 months that have one. All backups of the last two days
stay as well, so that the first backup of a new, empty server cannot replace the last good one of the same day.

**Credentials**: the database of the error tracking has hashes of tokens and passwords, and the keys of its projects. Its accounts, sessions, tokens, invitations and the credentials of its
integrations are removed from the copy, and the keys are replaced. A restoration into production inserts the present keys,
and the error tracking creates its owner and its token again from its definition. Other accounts and alert targets have to be set up again.

Definitions, settings and releases are in Git and GitHub. Credentials are not backed up, because a recovery creates new ones.

**Isolated restoration** starts a temporary PostgreSQL inside of the container of the job, which only a local socket reaches. It restores
the platform there, checks the copy of the error tracking and reads the assets, and removes everything.

**Restoration into production** first compares all checksums, then makes a backup of the present state, and only then changes something. The
API and the error tracking are stopped meanwhile. The database is replaced in one transaction. Assets that are not in the backup stay.

**Copy**: with `BACKUP_COPY_URL`, `BACKUP_COPY_BUCKET`, `BACKUP_COPY_USER` and `BACKUP_COPY_PASSWORD` in the environment of the stack
`knit-arcade-jobs`, each backup is copied to a second object storage, with the same retention. A restoration reads from there what the
first one does not have.
