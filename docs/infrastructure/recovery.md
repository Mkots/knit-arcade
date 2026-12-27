# Production: Backups and Recovery

[The contract](../../specs/002-production-infrastructure/contracts/backups.md) says what a backup contains, when it is made and how long it
is kept.

> **Backups are on the same server as the data.** They help against a deleted table or a broken database. They do **not** help if the
> server or its disk is lost, until a copy at another place is configured.

## Copy at another place

Any storage with the interface of S3 works. Nothing is ordered or configured without the owner.

1. Create a private bucket and a credential that can list, read, write and delete only there.
2. In the panel of Pier, add `BACKUP_COPY_URL`, `BACKUP_COPY_BUCKET`, `BACKUP_COPY_USER` and `BACKUP_COPY_PASSWORD` to the environment of the
   stack `knit-arcade-jobs`.
3. Run `pnpm infra:backup`. It applies the settings and makes the first copy.
4. `pnpm infra:status` has to say `copied to another place`.

Keep this credential outside of the server as well. Without it, the copy cannot be read after a loss.

## Test a backup

```bash
pnpm infra:restore 2027-01-31T02-15-00Z --target isolated
```

This restores into a temporary database inside of the job and removes it again. Production is not touched. Do it once a month,
and after each change of the backups. `pnpm infra:status` names the latest backup.

## A backup failed

`pnpm infra:status` shows the reason, and the check of production fails. The job tries again after an hour, and older backups stay. The usual
causes are a full disk or an object storage that is down. Then run `pnpm infra:backup`.

## A failed deployment

The earlier release is back already, or was never replaced. The workflow names the application and the reason. Applications
before it have the new release, those after it the old one. Fix the cause and start the workflow again, or go back with `infra:rollback`.

## A balance differs from its history

Every day after 03:00 UTC the API compares all balances with the ledger. A difference is one report in the error tracking, "balances differ from their history", and a line
in the log of the API for each balance, with side or account, currency, `expected` (what the history says), `found` and `amount`. The table `platform.ledger_check` keeps the report of
each day. The check never changes anything, and a person decides:

1. Find the cause before you correct anything. The rules of the database exclude a difference, so look for a change past the API: a restored table, a manual statement, a disabled trigger.
2. If differences go on, stop their cause first, for example with a rollback of the API.
3. The ledger is right, unless its own sums differ, which the side `all` reports. A correction by an administrator moves balance and history by the same amount and so does not remove the
   difference. Restore a backup from before the damage, or change the balance with a migration that names the incident.

"The daily check of the books is missing" means that the check could not run until 04:00 UTC. It tries again every minute. Its cause is in the log line, mostly a database that does not answer.

## A tournament does not end

A tournament waits for the paid sessions that were charged before its end, for at most 17 minutes. If it is not over after 30 minutes, the API writes "tournament close overdue" as an error with
`tournamentId` and `waitedMs`, and repeats it every 30 minutes. Players see "Counting the results" until then, and no entry is lost.

1. Look for "tournament close failed" with the same `tournamentId` in the log of the API. `failure` has the cause, and the error tracking has the report. The API tries again every 5 seconds, so nothing has to be started after the cause is gone.
2. Without such a line, a paid session of the tournament is still open. Look at the reports of the Game Server about it.
3. If the tournament cannot be saved, an administrator cancels it in the CMS. Every entry is returned.

## Deleted or damaged data

1. If the damage goes on, stop its cause first, for example with a rollback of the API.
2. Find a backup from before the damage. Everything that was written after it will be lost.
3. Restore it into isolation as above. If that fails, take an earlier one.
4. Restore it into production:

   ```bash
   pnpm infra:restore 2027-01-31T02-15-00Z --target production
   ```

   This makes a backup of the present state first, stops the API and the error tracking, replaces the database in one transaction and
   starts both again. Meanwhile visitors see that the platform is closed.
5. `pnpm infra:smoke`.

If the restoration fails, the database keeps its state from before, and everything starts again.

If the workflow itself was stopped or lost its connection, the API and the error tracking can stay stopped. Wait until the container
`pier-knit-arcade-jobs-task-1` has ended, look at its log in the panel, and then start both:

```bash
pnpm infra:bootstrap
```

```bash
pnpm infra:deploy <version that was running>
```

## Loss of the server

Needs the copy at another place, its credential, and access to DNS, GitHub and GHCR. The goal is two hours.

1. [Prepare a server](deployment.md#prepare-a-server) with the same names, and replace `PIER_TOKEN`.
2. `pnpm infra:bootstrap` creates new credentials. No old one is needed.
3. `pnpm infra:deploy <latest version>`. No image is built.
4. Configure the [copy](#copy-at-another-place) with the same bucket. The first backup of the new, empty server cannot displace good ones,
   because all backups of two days stay.
5. Choose the latest backup from before the loss in the bucket, below `backups/`. Restore it first into isolation, then into production.
6. `pnpm infra:smoke`, and `pnpm infra:status`.
7. Set up again what a backup leaves out: other accounts and alerts of the error tracking.

Without a copy, steps 1 to 3 give a working platform **without any data**.

The [tests](../../tests/infrastructure/src/recovery.test.ts) do this with an empty second server in a container. The time on a real one was
not measured yet.
