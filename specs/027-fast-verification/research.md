# Research: Fast Verification

Measured on 2026-12-27 on the runners of GitHub (`ubuntu-latest`), unless noted. All durations are in seconds. "Total" goes from the start of the
first job to the verdict. "Runners" adds up all jobs. The runs are linked, and the summary of each new one has the same table.

## Before and after

| | Total | Runners | Longest job | Tests of the infrastructure |
|---|---:|---:|---:|---|
| Before, [run 17](https://github.com/Mkots/knit-arcade/actions/runs/51975489628) | 617 | 825 | 592 | 1 runner |
| Cold, without the image of the server, [run](https://github.com/Mkots/knit-arcade/actions/runs/52044084030/attempts/1) | 257 | 1273 | 237 | 5 runners |
| Warm, [run](https://github.com/Mkots/knit-arcade/actions/runs/52045836719) | WARM | WRUN | WJOB | 6 runners |

WSERIES

The faster run uses more minutes of runners, because each of them installs the dependencies and starts servers. They are free for a public
repository.

## Where the time went

| Phase | Before | Now |
|---|---|---|
| Image of the test server | 50 to 80, in each run | 3 to restore and 5 to load, while the dependencies are installed |
| Images of the services | 12 to 14 for one server, 30 to 40 for three at once | The same, but each runner has only one or two servers |
| Provisioning of all services | 27 to 36 | The same. Health intervals of production set the pace |
| Chrome | 18 to install Chromium | 0 |
| Gate | 18 with its preparation | 7 to 14 without pnpm, with the binary of Specknit from the static checks |
| A deployment that never becomes healthy | 60 to 70 | The same. It is the limit of production |

## What was tried and not kept

| Option | Result |
|---|---|
| Remote cache of Vercel | A build without any cache takes 4, and all type checks another 4. At most 3 per job to gain. Needs an account of the owner |
| Image of Playwright | 17 to pull and 8 to install Google Chrome, against 0 on the runner |
| Servers in memory | 12 against 14 for one server, 65 against 72 for three, with up to 9 GB of memory |
| Selection of affected tests | 12 to 15 for its preparation, against 4 for the unit tests |

## Affected scope

Turborepo looks at packages, and Specknit also at requirements. Tested with one commit each on a copy of the repository.

| Change | Packages of Turborepo | Specknit |
|---|---|---|
| `docs/roadmap.md` | none | No tests |
| `apps/web/src/client.tsx` | web, e2e | Tests of the web application and of what its requirements touch |
| `packages/contracts/src/index.ts` | contracts, api, web, integration, e2e | The same packages, and tests of linked requirements |
| Another version of `hono` in `pnpm-lock.yaml` | api, integration, e2e | The full suite |
| A comment in `pnpm-lock.yaml` | none, because no dependency changed | The full suite |
| `turbo.json` | all | The full suite |
| A file renamed | Its package and those that depend on it | The same |
| A file deleted | Its package and those that depend on it | The same |
| Only a tag `[impl:…]` removed | Its package and those that depend on it | Every package with that requirement |
| The base is not in the history | all | Stops with an error. The summary then says that everything counts as affected |

## Ways to break a run

BROKEN

## Found on the way

Some runs, also [one on main](https://github.com/Mkots/knit-arcade/actions/runs/52036469900), failed because a stack could not be started right after
its server. In the runs of this feature, the log of Pier gave the reason: Pier refuses a stack until the network `pier-net` exists, and creates it some
time after it answers. A test server now has this network from the start. The run on main has no such log, so the same cause is likely there
and not proven.
