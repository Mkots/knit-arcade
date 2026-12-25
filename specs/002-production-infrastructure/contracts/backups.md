# Contract: Backups

A backup is a prefix in the bucket `knit-arcade-backups`, named by its time in UTC: `backups/2027-01-31T02-15-00Z/`.

| Object | Content |
|---|---|
| `platform.dump` | `pg_dump` in the custom format |
| `errors.tar.gz` | Consistent copy of the SQLite file, and the other files of the error tracking |
| `assets.tar.gz` | Objects of `knit-arcade-assets` |
| `manifest.json` | `version`, `createdAt`, and `sha256` and `bytes` of each object. It is written last, so a prefix without it is no backup |

**Retention**: the newest backup of each of the latest 7 days, 4 ISO weeks and 3 months that have one. The newest verified backup always
stays.

Definitions, settings and releases are in Git and GitHub. Credentials are not backed up, because a recovery creates new ones.

**Isolated restoration** uses a temporary PostgreSQL without a network connection to production.
