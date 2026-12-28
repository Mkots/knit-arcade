import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { startResult } from "@knit-arcade/evidence";
import { run } from "@knit-arcade/operations/run";

import { CONTINUE_GAIN, DEFEAT_BELOW } from "./profiles.ts";
import { playReferenceGames } from "./reference-games.ts";
import {
  decide,
  describeLine,
  judge,
  judgeChanges,
  judgeExploitations,
  judgeGames,
} from "./report.ts";
import { runJobs } from "./run-jobs.ts";
import { ALL_CHANGES, EXPLOITATIONS, type Job } from "./variants.ts";

const REFERENCE_SESSIONS = 1000;
const FULL = { players: 10_000, seasons: 4, judgedFrom: 1, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
/** Shows in a few minutes whether everything works. It judges nothing about the economy. */
const SMALL = { players: 500, seasons: 1, judgedFrom: 0, seeds: [1] };

/** Rough pictures of what the platform or its players do. Whoever reads the numbers has to know them. */
const ASSUMPTIONS = [
  `a performance below ${DEFEAT_BELOW} is a defeat, and a continue adds 0 to ${CONTINUE_GAIN} to it`,
  "every player confirms the address at once",
  "the shop always has something that a player does not own yet",
];

const { values } = parseArgs({
  options: {
    small: { type: "boolean", default: false },
    /** More threads are faster and need more memory. */
    threads: { type: "string", default: String(Math.ceil(availableParallelism() / 2)) },
  },
});
await simulateEconomy();

async function simulateEconomy(): Promise<void> {
  const { seeds, ...size } = values.small ? SMALL : FULL;
  const finish = await startResult(
    { layer: "simulation", size: values.small ? "small" : "full", seeds },
    {
      directory: fileURLToPath(new URL("../../../reports/quality", import.meta.url)),
      run,
      now: () => new Date(),
    },
  );
  const [seed = 1] = seeds;
  const only = "optimizer";
  const jobs: Job[] = [
    ...seeds.map((each) => ({ ...size, seed: each })),
    ...ALL_CHANGES.map((change) => ({ ...size, seed, change })),
    ...EXPLOITATIONS.flatMap(({ without, tricks }) => [
      { ...size, seed, only, tricks: without } as const,
      { ...size, seed, only, tricks } as const,
    ]),
  ];
  const outcomes = await runJobs(jobs, Number(values.threads), (done) => {
    console.log(`${new Date().toISOString()} ${done} of ${jobs.length} simulations`);
  });
  const own = outcomes.slice(0, seeds.length);
  const changed = outcomes.slice(seeds.length, seeds.length + ALL_CHANGES.length);
  const tried = outcomes.slice(seeds.length + ALL_CHANGES.length);

  const lines = {
    seeds: own.flatMap(({ measured }, index) => judge(measured, seeds[index] ?? seed)),
    games: judgeGames(playReferenceGames(REFERENCE_SESSIONS)),
    changes: judgeChanges(
      own[0]?.measured ?? [],
      ALL_CHANGES.map((change, index) => ({ change, measured: changed[index]?.measured ?? [] })),
      seed,
    ),
    exploitations: judgeExploitations(
      EXPLOITATIONS.map(({ name }, index) => ({
        name,
        without: tried[2 * index]?.gain ?? 0,
        gain: tried[2 * index + 1]?.gain ?? 0,
      })),
      seed,
    ),
  };
  const all = [...lines.seeds, ...lines.games, ...lines.changes, ...lines.exploitations];
  const verdict = values.small ? "invalid" : decide(lines);
  await finish(verdict, all);
  for (const line of all) console.log(describeLine(line));
  console.log("All beads by their cause, with the first seed:", own[0]?.beads);
  for (const each of ASSUMPTIONS) console.log(`Assumed: ${each}`);
  console.log(values.small ? "A small run judges nothing" : `The simulation ${verdict}`);
  if (verdict === "failed") process.exitCode = 1;
}
