import { createHash, randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { createDatabase } from "@knit-arcade/database";
import { run } from "@knit-arcade/operations/run";

import { startReport } from "./conclude.ts";
import { REFERENCE_PROCESSORS } from "./conditions.ts";
import { checkTarget, type Environment, startEnvironment } from "./environment.ts";
import { GAMES } from "./games.ts";
import { FULL, REHEARSAL, runPhases } from "./phases.ts";
import type { Player } from "./player.ts";
import { publishGames, registerPlayers } from "./prepare.ts";
import { findUnknownSessions, reconcile } from "./reconcile.ts";
import { describeJudgement, type Measured } from "./report.ts";
import { createAsk } from "./requests.ts";
import type { Reading } from "./resources.ts";
import { countCodes, type Sample } from "./samples.ts";
import { startVisitors } from "./visitors.ts";
import { watchServices } from "./watch-services.ts";

const EXTRAS = 30;
const VISITORS = 100;
const VISIT_EVERY_MS = 5000;
/** For an address that the test refuses. */
const REFUSED = 2;
/** In a rehearsal, everybody leaves after this time, so that nobody waits long for a player. */
const REHEARSED_SESSION_MS = 15_000;

const { values } = parseArgs({
  options: {
    /** The web application, on the computer where Docker runs. */
    target: { type: "string", default: "http://localhost:4630" },
    seed: { type: "string" },
    /** Shows in a few minutes whether everything works. It is never evidence. */
    rehearsal: { type: "boolean", default: false },
    /** Other processors than those of production, only for a rehearsal. */
    processors: { type: "string", default: REFERENCE_PROCESSORS },
  },
});
const refusal = await checkTarget(values.target).then(
  () => undefined,
  (error: unknown) => error,
);
if (refusal === undefined) await testLoad();
else {
  console.error(refusal instanceof Error ? refusal.message : refusal);
  process.exitCode = REFUSED;
}

async function testLoad(): Promise<void> {
  const seed = Number(values.seed ?? randomInt(2 ** 31));
  const commit = await run("git", ["rev-parse", "HEAD"]);
  const { target, processors, rehearsal } = values;
  await using environment = await startEnvironment({ target, commit, processors });
  const conclude = await startReport(
    {
      seed,
      isComplete: !rehearsal,
      limits: environment.limits,
      conditions: environment.conditions,
    },
    {
      directory: fileURLToPath(new URL("../../../reports/quality", import.meta.url)),
      run,
      now: () => new Date(),
    },
  );
  const measured = await measure(environment, seed);
  const { verdict, judgements } = await conclude(measured);
  for (const judgement of judgements) console.log(describeJudgement(judgement));
  console.log("Refused:", countCodes(measured.samples, "refused"));
  console.log("Failed:", countCodes(measured.samples, "failed"));
  console.log(`Seed ${seed}. The run ${verdict === "invalid" ? "is invalid" : verdict}`);
  if (verdict !== "passed") process.exitCode = 1;
}

async function measure(environment: Environment, seed: number): Promise<Measured> {
  const { web, databaseUrl } = environment;
  const { players, extras } = await prepare(environment);
  const samples: Sample[] = [];
  const delays: number[] = [];
  const readings: Reading[] = [];
  const record = (sample: Sample): void => void samples.push(sample);
  const ask = createAsk(web);
  const draw = drawNumbers(seed);
  using watches = new DisposableStack();
  watches.use(watchServices((reading) => void readings.push(reading)));
  watches.use(startVisitors({ web, ask, count: VISITORS, everyMs: VISIT_EVERY_MS, record }));
  const runRecord = await runPhases({
    environment,
    ask,
    players,
    extras,
    timing: values.rehearsal ? REHEARSAL : FULL,
    random: () => draw().readUInt32BE() / 2 ** 32,
    createSeed: () => draw().toString("hex", 0, 16),
    record,
    delay: (ms) => void delays.push(ms),
    announce: (text) => console.log(`${new Date().toISOString()} ${text}`),
  });
  await using database = createDatabase({ url: databaseUrl, onError: () => {} });
  const breaches = await reconcile(database);
  for (const breach of breaches) console.error(breach);
  const known = runRecord.sessions.map(({ session }) => session.id);
  const unknownSessions = await findUnknownSessions(database, known);
  return {
    record: runRecord,
    samples,
    delays,
    readings,
    breaches: breaches.length,
    unknownSessions: unknownSessions.length,
  };
}

async function prepare({ databaseUrl, web, gameServer, media }: Environment) {
  await publishGames(databaseUrl, { web, media, gameServer });
  // The games take turns in the list, so that every part of it has players of all games.
  const games = GAMES.flatMap((game) =>
    Array.from({ length: game.players }, (_, index) => ({
      game,
      place: (index + 0.5) / game.players,
    })),
  )
    .toSorted((a, b) => a.place - b.place)
    .map(({ game }) => game);
  const cookies = await registerPlayers(web, games.length + EXTRAS);
  const all = cookies.flatMap((cookie, index): Player[] => {
    const game = games[index % games.length];
    if (game === undefined) return [];
    return [{ cookie, game, ...(values.rehearsal && { longestMs: REHEARSED_SESSION_MS }) }];
  });
  return { players: all.slice(0, games.length), extras: all.slice(games.length) };
}

/** The same seed gives the same bytes in the same order. */
function drawNumbers(seed: number): () => Buffer {
  let count = 0;
  return () => {
    count += 1;
    return createHash("sha256").update(`${seed}:${count}`).digest();
  };
}
