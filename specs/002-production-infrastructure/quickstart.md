# Quickstart: Production Infrastructure

## Check the infrastructure without a server

1. `pnpm infra:validate` checks the definitions.
2. `pnpm test:infrastructure` starts Pier in a container, provisions it, and breaks, releases and restores it. It needs Docker with
   privileged containers.

## Provision and release

1. Prepare a server with Docker and Pier, and create the administrator of Pier.
2. Store a token of Pier as the secret `PIER_TOKEN` in the environment `production` of GitHub.
3. `pnpm infra:bootstrap` provides all services. Run it again: nothing changes.
4. Publish a release with a tag such as `v0.1.0` on GitHub. The workflow builds, deploys and checks it.
5. `pnpm infra:smoke` checks the public addresses, and `pnpm infra:status` shows the releases and the latest backup.

## Go back and recover

1. `pnpm infra:rollback api v0.1.3` returns one application to an earlier release. The panel of Pier can deploy its tag
   `deploy/v0.1.3` as well.
2. `pnpm infra:backup`, then `pnpm infra:restore <backup> --target isolated` proves that the backup can be used.
