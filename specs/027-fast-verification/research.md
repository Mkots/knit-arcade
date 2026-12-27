# Research: Fast Verification

Measured on 2026-12-27 on the runners of GitHub (`ubuntu-latest`), unless noted. All durations are in seconds. "Total" goes from the start of the
first job to the verdict. "Runners" adds up all jobs. The runs are linked, and the summary of each new one has the same table.

## Before and after

| | Total | Runners | Longest job | Infrastructure tests |
|---|---:|---:|---:|---|
| Before, [run 17](https://github.com/Mkots/knit-arcade/actions/runs/51975489628) | 617 | 825 | 592 | 1 runner |
| Warm, median of the five below | 172 | 1082 | 152 | 6 runners |
| Without the image of the server, [first](https://github.com/Mkots/knit-arcade/actions/runs/52048453944/attempts/1) and [second](https://github.com/Mkots/knit-arcade/actions/runs/52048454884/attempts/1) run | 241, 233 | 1442, 1398 | 225, 214 | 6 runners |

The faster run uses about 30 % more time of runners, because each of them installs the dependencies and starts servers. They are free for a public
repository. The dependencies came from the cache in all of these runs. A run after a change of `pnpm-lock.yaml` was not measured.

**Five warm runs** of [the same commit](https://github.com/Mkots/knit-arcade/actions/runs/52049069311), all green, one after the other:

| | 1 | 2 | 3 | 4 | 5 | Median | Range |
|---|---:|---:|---:|---:|---:|---:|---|
| Total | 190 | 172 | 168 | 187 | 167 | 172 | 167 to 190 |
| Unit, contract and static checks have ended | 49 | 39 | 37 | 38 | 39 | 39 | 37 to 49 |

Another pull request ran at the same time as the first four. An earlier series with the same tests took 175, 176, 169, 176 and 226, and its static checks
failed because of a link to this file, which was missing. The slowest warm run of the day took 243. In it, one runner
needed twice the time for everything, also for tests that only use the processor, so it was a slow machine.

**Three pull requests at once**, warm: 190, 168 and 175. No job waited longer than 22 for a runner, although 36 jobs met a limit of 20 runners, because
the short ones end soon. The same without the image of the server: 241, 233 and 178, where the third one had it.

The goal of 2 minutes is out of reach with these tests. The files with one server each take 85 to 130, of which 60 to 70 belong to a deployment that has
to fail by its real limit.

**After the first features of the product**, on the same day, `main` had 262 end-to-end tests, which took 258 on one runner and made the total 273. They now run on
three. The [first run](https://github.com/Mkots/knit-arcade/actions/runs/52085602489) with this division took 204, with the longest part at 166 and 38 for the start and the work of the last job. The series
above was not repeated, so whether the median still is below 180 is not known.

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

Each one was tried on a temporary branch, with a commit that broke one thing. The verdict was red in all of them.

| Change | What failed |
|---|---|
| [One test of the contract fails](https://github.com/Mkots/knit-arcade/actions/runs/52050248228) | Its job, and `Specification and gate` |
| [One part of the infrastructure tests loses its report](https://github.com/Mkots/knit-arcade/actions/runs/52049443040) | Only `Specification and gate`: requirements without a result |
| [A source changes between tests and gate](https://github.com/Mkots/knit-arcade/actions/runs/52049792372) | Only `Specification and gate`: the results are outdated |

A push during a run [cancelled that run](https://github.com/Mkots/knit-arcade/actions/runs/52045836719) and none of another pull request.

## Cache of builds

A new runner took all 5 builds from the cache in 0.04 instead of 4. Another version of a dependency in `pnpm-lock.yaml`, and another value of
`VITE_TRUSTED_HOST_ORIGINS`, each led to a new build. The tests were executed in every run, also when nothing had changed.

## Found on the way

Some runs, also [one on main](https://github.com/Mkots/knit-arcade/actions/runs/52036469900), failed because a stack could not be started right after
its server. In the runs of this feature, the log of Pier gave the reason: Pier refuses a stack until the network `pier-net` exists, and creates it some
time after it answers. A test server now has this network from the start. The run on main has no such log, so the same cause is likely there
and not proven.
