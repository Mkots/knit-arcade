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

## Fewer minutes for a merged change

Measured and planned on 2026-12-28 for [issue 64](https://github.com/Mkots/knit-arcade/issues/64). Minutes are those of runners, with each job rounded up, as GitHub counts them.

| Complete verification | Jobs | Minutes | Longest job, in seconds |
|---|---:|---:|---:|
| Before, [pull request](https://github.com/Mkots/knit-arcade/actions/runs/52337047801) and [main](https://github.com/Mkots/knit-arcade/actions/runs/52339867969) with the same content | 22 each | 121 and 120 | 611 |
| [First run](https://github.com/Mkots/knit-arcade/actions/runs/52368082513) of the new workflow, all 39 suites | 19 | 87 | 679 |
| The same content again, or a change of a text | 3 | 4 | 88 |

**The last 22 merged pull requests**, planned again as drafts: a line was added to each file that they had changed, on a copy with the new workflow. "Before" takes the real number of runs of each, at 116 minutes, plus
120 on main. "After" takes the same number of pushes to a draft, one run when it becomes ready, and 4 minutes on main. A cancelled run counts as a half. These are calculations with the durations of one run, and no measurements of 22 merges.

| Pull request | Affected suites of 39 | Runs, and cancelled ones | Draft, one run | Before | After | Saved |
|---|---:|---:|---:|---:|---:|---:|
| 63 | 39 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 62 | 39 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 61 | 39 | 2 + 1 | 87 | 410 | 226 | 45 % |
| 60 | 39 | 1 + 1 | 87 | 294 | 138 | 53 % |
| 59 | 0 | 1 + 0 | 4 | 236 | 95 | 60 % |
| 58 | 31 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 57 | 4 | 1 + 1 | 22 | 294 | 124 | 58 % |
| 56 | 39 | 2 + 0 | 87 | 352 | 182 | 48 % |
| 50 | 39 | 4 + 1 | 87 | 642 | 400 | 38 % |
| 54 | 31 | 2 + 0 | 87 | 352 | 182 | 48 % |
| 55 | 0 | 1 + 0 | 4 | 236 | 95 | 60 % |
| 53 | 39 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 52 | 39 | 3 + 0 | 87 | 468 | 269 | 43 % |
| 51 | 39 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 48 | 31 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 49 | 25 | 1 + 0 | 87 | 236 | 95 | 60 % |
| 46 | 39 | 2 + 0 | 87 | 352 | 182 | 48 % |
| 47 | 3 | 1 + 0 | 17 | 236 | 108 | 54 % |
| 45 | 30 | 2 + 0 | 87 | 352 | 182 | 48 % |
| 40 | 39 | 2 + 2 | 87 | 468 | 269 | 43 % |
| 44 | 32 | 2 + 2 | 87 | 468 | 269 | 43 % |
| 41 | 32 | 3 + 3 | 87 | 642 | 400 | 38 % |
| **All** | | | | **7454** | **3785** | **49 %** |

- **The goal of 60 percent is met for a change that is pushed once, and missed over all.** Each further push to a pull request that affects most suites costs 87 minutes. With 172 instead of 339 minutes for a merge, 36 are missing.
- 11 of them changed `pnpm-lock.yaml`, `package.json`, a workflow or another file that belongs to no package, so Specknit falls back to everything. That is right, and these were unusual days: most of them built the CI and the infrastructure.
- 7 others affect 25 to 32 suites, because requirements refer to each other across features, and Specknit follows these references. They get all suites.
- 4 affect none or up to 4 suites. A change of the client of Meteor Rush needs 3.
- What remains of a complete run: 29 minutes for the platform in a browser, 18 for the games and the CMS, 15 for the infrastructure, 15 for integration, 6 for the other tests, and 4 for the plan, the global checks and the verdict.
- A complete run takes 751 seconds until the verdict, and 635 before, because fewer runners share the tests and the plan comes first. A draft for one game takes about 7 minutes, and one for a text less than 2.

Nightly is not in the table. Its seven runs used 2160 minutes from 25 to 28 December. One was started by its schedule and six by hand. Now it uses none by itself.

What could close the gap: fewer pushes, fewer references between requirements that do not need them, and a smaller part of the platform tests on a second device.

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
| Selection of affected tests, on 2026-12-27 | 12 to 15 for its preparation, against 4 for the unit tests. Worth it since the tests take more than an hour |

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
