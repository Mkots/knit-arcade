# Research: Platform Quality

Checked on 2026-12-27 with `npm view` and the documentation of the projects. Nothing was installed, built or run.

## Properties: fast-check 5.0.1

- **Decision**: `fast-check` directly, behind the small package `packages/properties`, which sets the number of cases, prints seed, path and instant, and passes the clock.
- **Rationale**: it shrinks a failing case and repeats it from `seed` and `path`. Its commands for models generate sequences of operations, and need `replayPath` as well. It needs Node.js 22.12 or newer, and the project has 26.
- **Alternatives**: `@fast-check/vitest` 0.6.2 supports Vitest 5, but only saves a line for each test and is one more dependency. Own random loops do not shrink.

## Load: an own program

- **Decision**: a program for Node.js in `tests/load` with `ws` as the client, as in ADR-0036.
- **Rationale**: the players use the schemas of the play protocol and the programs that play the games. `ws` can set the header `Origin`, which the Game Server demands, and 022 brings it anyway.
- **Alternatives**: k6 and Autocannon, see ADR-0036. Real browsers for 100 players need more processors than the server that is tested.
- **Checked**: one process without worker threads is enough. In a rehearsal with all players on a Mac with 12 processors, 99.7 percent of the commands left within 50 ms. If a computer is too slow, the run is invalid and says so.
- **Checked**: Kiri as the Docker of a Mac accepts `cpuset` and ignores it. So the program reads the processors and the memory from the kernel inside of each service, and a virtual machine for Docker needs exactly four processors.
- **Lengths of sessions**: the games as built are shorter than FR-006 assumes: 62, 58 and 79 seconds instead of 75, 100 and 240. The players of the load test wait more often than people, so that the mean lengths are those of the requirement.

## Pages: lighthouse 13.9.1

- **Decision**: the Node.js interface of `lighthouse` with the browser of the end-to-end tests, five runs, and the median of each measure.
- **Checked**: it needs Node.js 22.19 or newer. Its simulated network of a phone is 1638.4 Kbit/s with 150 ms and a processor slowed down four times, and that of a desktop 10 240 Kbit/s with 40 ms. These are the conditions of FR-012. The audits
  `total-byte-weight` and `total-blocking-time` exist.
- **Rationale**: the owner named Lighthouse. Simulated throttling varies less than an applied one. Its documentation gives a confidence interval of about 8 points for five runs, measured with applied throttling, so budgets need some distance from the typical value.
- **Alternatives**: Lighthouse CI adds a server and its own format of budgets. Playwright alone measures no score.

## Script size: from the build

- **Decision**: read the list of scripts for each route that the build of TanStack Start leaves for the server, compress each file with gzip, and add the sizes. The list has the entry, the route and all their static imports, and the server puts exactly these into a page.
- **Rationale**: exact, without a browser, in seconds. `srvx` compresses static files itself, with Brotli if the browser accepts it, so gzip is an upper estimate.
- **HTML**: `srvx` does not compress what is rendered on the server, so the web application does it itself.

## Field: web-vitals 6.2.3

- **Decision**: the package `web-vitals`, loaded after the page became interactive, and `navigator.sendBeacon`.
- **Checked**: it calls back for each measure at the latest when the page is hidden, and can call more than once. The page therefore keeps which measures it has sent. A measure without support never calls back.
- **Alternatives**: own observers repeat known mistakes, above all for interaction to next paint. An external service would get data about visitors.

## Counting in ranges

- **Decision**: counts for fixed ranges, with the targets as limits.
- **Rationale**: a percentile over days can be calculated from sums, no single visit is stored, and the table stays small. The verdict is exact, and only the percentile itself is known as a range.
- **Alternatives**: single values need more space and are closer to a person. A sketch such as t-digest needs a library and is not exact at the target.

## Simulation: in memory with the functions of the platform

- **Decision**: a program in `tests/simulation` that calls the pure functions of the modules and keeps accounts in memory. One worker thread for each run, and no database.
- **Rationale**: the shares and habits of the profiles give about 83 000 sessions a day, so 4 seasons are about 10 million sessions for each seed. A database would need days.
- **Risk**: the program could connect the functions in another way than the platform. FR-018 therefore plays one scripted player through both and compares.
- **Assumption**: at most 5 microseconds for a session, so 35 runs (10 seeds, 22 changed numbers, 3 exploitations) take about 30 minutes on 4 threads or less. The first full run has to confirm it.
- **Changed numbers**: the result of a function is scaled where it is used, for example the payout by 0.8. The functions of the platform need no parameter for it.

## Expected results, calculated by hand

No simulation ran. These estimates only helped to choose limits that are neither met by everything nor by nothing.

| Measure | Estimate | Limit |
|---|---|---|
| Growth of beads per active player and season | About 550. Optimizers gain about 25 000 each and are 2 % of the players | 1000 |
| Level of a regular player | About 21 with achievements, 18 without | 14 to 25 |
| Level of a casual player | About 10 | 5 to 12 |
| Balance of a regular player | Falls by about 450 a season, then stays near 200 because of the exchange | 100 to 3000 |
| Loss through tournaments of a regular player who entered | About 165 before prizes | 300 |

## Concentration of prizes

With about 170 participants, three of them get the whole pool, so the best 10 % always have all prizes. A limit for this share would only test the rule of the owner. The report shows the share, and the limit is on the loss of regular players.

## Full load runs

Both ran on 2026-12-28 at commit `caf6a68`, in a virtual machine with 4 processors (Intel Core i7-9750H) on a Mac of the owner, with the memory limits of production for each service.

| Run | Seed | Verdict | Steady load, 95th percentile of a command, of a start, of a page | Processors | Commands sent in time |
|---|---|---|---|---|---|
| 1 | 170639565 | failed | 239 ms, 1403 ms, 1180 ms | 33 % | 99.1 % |
| 2 | 432515287 | **passed**, all 84 measures | 3 ms, 67 ms, 59 ms | 26 % | 100 % |

- **The first run** missed the limits of time until the overload, with 33 starts without an answer and 3 charged sessions that no player knew. From then on, it met them as clearly as the second
  run did. Sessions, ledger and balances agreed. Chrome was in use on the Mac and played videos in the slow part.
- **The second run** had the Mac for itself, with a log of its programs. Nothing slowed down, so other programs on the Mac are the likely cause of the first result. That is a conclusion and not
  measured, because the first run had no such log.
- **After the kill** of the Game Server with 93 open sessions, the last one was closed after 124 seconds, and all 100 players played again.
- **Not shown**: another processor makes the result an estimate for production, and the proxy with its encryption was not part of it. Run it with nothing else on the computer.
