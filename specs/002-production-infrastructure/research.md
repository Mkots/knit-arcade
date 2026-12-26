# Research: Production Infrastructure

Facts were checked on 2026-12-25 in the sources and registries of each project, and by running the images. Choices beyond this feature
are in the [decision records](../../.specify/memory/adr/) from 0016 to 0024.

| Question | Result |
|---|---|
| State of the server | Ubuntu 26.04, Docker 29.10.2, Compose 5.8.1, 4 CPUs, 5.4 GB memory, 59 GB disk. No containers. Pier was missing and was installed again in version 1.9.0 with the consent of the owner. There were no other workloads to preserve |
| Can Pier own the Compose stacks? | Yes, see [ADR-0017](../../.specify/memory/adr/0017-operate-production-through-the-api-of-pier.md). Tested in a local installation: an update waits for one-off services and for health, and answers with status 500 if one fails |
| What happens when a migration fails? | Tested: the update fails, and the earlier API and database keep running |
| What happens when a release never becomes healthy? | Tested: the update fails and the new container stays, unhealthy. Sending the earlier definition brings the earlier release back within seconds, and the database is not restarted |
| Does Pier isolate networks? | No. It connects every service with a network to `pier-net`. The data services therefore listen on a fixed private address |
| How does Pier find the port of a domain? | From the ports of the stack. Without one, it publishes the ports that the image names, on `127.0.0.1`. The definitions therefore name the port, bound to `127.0.0.1` |
| Which definitions does Pier understand? | Those in the block style of YAML. It rewrites them line by line, and `networks: [a]` became invalid |
| Does Pier clean up foreign images? | Every day `docker image prune -f`, which only removes images without a tag and without a container. An earlier image may be missing after that and is then pulled again |
| Configuration of RustFS | Credentials from `RUSTFS_ACCESS_KEY_FILE` and `RUSTFS_SECRET_KEY_FILE`, console off with `RUSTFS_CONSOLE_ENABLE=false`, user 10001, `/health/ready` |
| Administration of RustFS | `rc` 0.1.40 of the same project creates users, policies and buckets |
| Which Rustrack? | Rustrak. There is no tracker for the protocol of Sentry with the other spelling |
| Configuration of Rustrak | `rustrak.toml` declares owner, projects with fixed keys, and tokens. The retention is only available through its API |
| Error SDK of the backend | `@sentry/node`. Sentry advises against `@sentry/hono` |
| Can Pier 1.10 deploy a tag with images of GHCR? | Yes, tested on 2026-12-26. A stack that exists is connected without losing its name, environment or domains. The same tag again restarts nothing. A missing image or a missing tag leaves the running version alone. An unhealthy version stays, so the program has to return |
| Can the tag of the release name its images? | No, they are built after it exists, and Pier tells Compose nothing about the tag. A second tag `deploy/<version>` has the definitions with digests |
| How can the operations be tested? | A container with its own Docker daemon stands for the server, so tests can provision, break and restart everything |
