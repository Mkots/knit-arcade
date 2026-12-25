# Contract: Operations

`pnpm infra:<operation>` is the entry for people, and the workflows `release.yml` and `operations.yml` for GitHub. Exit codes: 0 done,
1 failed, 2 wrong usage, 3 refused because of a precondition.

| Command | Effect | Runs |
|---|---|---|
| `infra:validate` | Checks the definitions of stacks, routes, images and workflows | here |
| `infra:status` | Shows services, releases, disk, storage and the latest backup. Changes nothing | in GitHub Actions |
| `infra:smoke` | Checks the public names, the state of services and backups, and the platform in a browser. Changes no data of players | in GitHub Actions |
| `infra:bootstrap` | Checks the prerequisites, then creates what is missing: credentials, stacks, database roles, buckets, domains | in GitHub Actions |
| `infra:deploy <version> [<application>...]` | Makes production equal to the manifest of the release, for all or the named applications | in GitHub Actions |
| `infra:rollback <application> <version>` | Returns one application to an earlier release | in GitHub Actions |
| `infra:backup` | Creates and verifies a backup now | in GitHub Actions |
| `infra:restore <backup> --target isolated` | Restores into a temporary database, checks it and removes it | in GitHub Actions |
| `infra:restore <backup> --target production` | Saves the present state, stops the backend, restores and starts it | in GitHub Actions |
| `infra:rotate <credential>` | Replaces one credential | in GitHub Actions |

What runs in GitHub Actions is started with `gh workflow run` and shares the environment `production`. Everything that changes production
also shares the concurrency group `production`. `status` and `smoke` only read, so they do not wait. The workflow of a release refuses to
replace a newer release, and only `deploy` and `rollback` go back.
The token of Pier is only there.

## Manifest of a release

`release.json` is attached to the release on GitHub:

```json
{
  "version": "v1.2.0",
  "commit": "<40 hexadecimal digits>",
  "applications": {
    "api": { "commit": "<40 hexadecimal digits>", "image": "ghcr.io/mkots/knit-arcade-api@sha256:<64 hexadecimal digits>" }
  }
}
```

The applications are `api`, `web`, `sandbox`, `ui` and `jobs`. An unaffected one keeps the entry of the release before. Its image carries
the commit in the label `org.opencontainers.image.revision`, and the running container shows the image, which is how a deployment finds out
what differs.

## Use of the API of Pier

| Purpose | Call |
|---|---|
| Find and read a stack | `GET /api/v1/stacks`, `GET /api/v1/stacks/{id}` |
| Create a stack | `POST /api/v1/resources` with `catalog_id` `docker-compose` |
| Change a stack | `PUT /api/v1/stacks/{id}` with `redeploy` |
| Credentials and settings | `GET` and `PUT /api/v1/resources/{id}/env` |
| Domains | `GET` and `POST /api/v1/domains`, `POST /api/v1/domains/{id}/activate` |
| State | `GET /api/v1/containers`, `GET /api/v1/containers/{id}/logs`, `GET /api/v1/system/metrics` |

Not used, because they stop a stack or replace its definition: `redeploy`, `restart`, `down`, `rollback` and `deploy` of a stack.
