import { randomBytes } from "node:crypto";

import { GAMES } from "./games.ts";
import type { Player } from "./player.ts";
import { type Population, startPopulation } from "./population.ts";
import { registerPlayers } from "./prepare.ts";
import { type Ask, createAsk } from "./requests.ts";
import type { Sample } from "./samples.ts";
import { SMALL, startSmallEnvironment } from "./small-environment.ts";
import { startVisitors } from "./visitors.ts";

const PLAYERS = 5;
const VISITORS = 10;
export const VISIT_EVERY_MS = 5000;
export const PAUSE_MS = { min: 1000, max: 2000 } as const;
/** Long enough for some commands of each game, and short enough for several sessions. */
const LONGEST_MS = 8000;

type Environment = Awaited<ReturnType<typeof startSmallEnvironment>>;

export interface SmallRun extends AsyncDisposable {
  readonly databaseUrl: string;
  readonly gameServer: Environment["gameServer"];
  readonly ask: Ask;
  readonly players: readonly Player[];
  readonly population: Population;
  readonly samples: readonly Sample[];
}

/** Five players of all three games and some visitors, on this computer. It says nothing about capacity. */
export async function startSmallRun(): Promise<SmallRun> {
  await using stack = new AsyncDisposableStack();
  const { databaseUrl, gameServer } = stack.use(await startSmallEnvironment());
  const cookies = await registerPlayers(SMALL.web, PLAYERS);
  const players = cookies.flatMap((cookie, index) => {
    const game = GAMES[index % GAMES.length];
    return game === undefined ? [] : [{ cookie, game, longestMs: LONGEST_MS }];
  });
  const ask = createAsk(SMALL.web);
  const samples: Sample[] = [];
  const record = (sample: Sample): void => {
    samples.push(sample);
  };
  stack.use(
    startVisitors({ web: SMALL.web, ask, count: VISITORS, everyMs: VISIT_EVERY_MS, record }),
  );
  const population = startPopulation({
    players,
    rampMs: 1000,
    choosePauseMs: () => PAUSE_MS.min + (PAUSE_MS.max - PAUSE_MS.min) * Math.random(),
    dependencies: {
      web: SMALL.web,
      gameServer: SMALL.gameServer,
      ask,
      createSeed: () => randomBytes(16).toString("hex"),
      recorder: { record, delay: () => {} },
    },
  });
  stack.defer(() => population.stop());
  const running = stack.move();
  return {
    databaseUrl,
    gameServer,
    ask,
    players,
    population,
    samples,
    [Symbol.asyncDispose]: () => running.disposeAsync(),
  };
}
