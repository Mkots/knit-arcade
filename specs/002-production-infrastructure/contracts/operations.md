# Contract: Operations

`pnpm infra:<operation>` is the entry for people, and the workflows `release.yml` and `operations.yml` for GitHub. Exit codes: 0 done,
1 failed, 2 wrong usage, 3 refused because of a precondition.

| Command | Effect | Runs |
|---|---|---|
| `infra:validate` | Checks the definitions of stacks, routes, images and workflows | here |
| `infra:status` | Shows services, releases, disk, storage and the latest backup. Changes nothing | in GitHub Actions |
| `infra:smoke` | Checks the public names, the state of services and backups, and the platform in a browser. Changes no data of players | in GitHub Actions |
| `infra:bootstrap` | Checks the prerequisites, then creates what is missing: credentials, stacks, database roles, buckets, domains | in GitHub Actions |
| `infra:deploy <version> [<application>...]` | Deploys the tag of the release, for all or the named applications | in GitHub Actions |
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

`release.json` is attached to the release on GitHub, after its deployment tag exists:

```json
{
  "version": "v1.2.0",
  "commit": "<40 hexadecimal digits>",
  "applications": {
    "api": { "commit": "<40 hexadecimal digits>", "image": "ghcr.io/mkots/knit-arcade-api@sha256:<64 hexadecimal digits>" }
  }
}
```

The applications are `api`, `game-server`, `cms` as soon as its version of Payload may run in production, `web`, `memory-grid`, `sandbox`, `ui` and `jobs`. An unaffected one keeps the entry of the release before. Its image carries
the commit in the label `org.opencontainers.image.revision`.

## Deployment tag

The workflow of a release creates the tag `deploy/<version>`, for example `deploy/v1.2.0`. Its commit has no parent, names the commit
of the release in its message, and has only these files:

```text
<name of the stack>/docker-compose.yml   # for example knit-arcade-web/docker-compose.yml
```

Each file is the definition of the stack at that release, with the image of the manifest in the place of `{{image}}`. A tag whose release has
a manifest never changes. The stacks of an application are connected to the repository like this, and the program restores these settings with
each deployment:

| Setting in Pier | Value |
|---|---|
| Repository | `https://github.com/Mkots/knit-arcade.git` |
| Build strategy | `docker-compose` |
| Root directory | the name of the stack |
| Compose file | `docker-compose.yml` |
| Deploy on | push of a tag, pattern `deploy/v*` |
| Automatic deployment | off, so a pushed tag changes nothing |

A deployment in the panel does not wait for one that a workflow started, checks no order between stacks and does not return after a failure.

## Record of a deployment

The program prints one line for each application: time, name, version, commit, image and result. The result is `deployed`, `returned` (the
release before runs again), `failed` (it does not) or `unknown` (the connection was lost, or another deployment took its place).

## Use of the API of Pier

| Purpose | Call |
|---|---|
| Find and read a stack | `GET /api/v1/stacks`, `GET /api/v1/stacks/{id}` |
| Create a stack | `POST /api/v1/resources` with `catalog_id` `docker-compose` |
| Change a stack of the infrastructure, or add a task to the jobs | `PUT /api/v1/stacks/{id}` with `redeploy` |
| Connect an application to the repository | `GET` and `PUT /api/v1/resources/{id}/git`, `PUT /api/v1/resources/{id}/settings` |
| Deploy a tag, and follow it | `POST /api/v1/services/{id}/deploy` with `tag`, `GET /api/v1/resources/{id}/deployments/{deployment}` |
| Credentials and settings | `GET` and `PUT /api/v1/resources/{id}/env` |
| Domains | `GET` and `POST /api/v1/domains`, `POST /api/v1/domains/{id}/activate` |
| State | `GET /api/v1/containers`, `GET /api/v1/containers/{id}/logs`, `GET /api/v1/system/metrics` |

Not used, because they stop a stack or replace its definition: `redeploy`, `restart`, `down` and `rollback`, and `/stacks/{id}/deploy`.
