import type { StartedGameSession } from "@knit-arcade/contracts";

import { spawnGameServer } from "../game-server/game-server-process.ts";
import { connectPage, type PlayClient } from "../game-server/play-client.ts";
import { SECOND, startSessions, type TestSessions } from "./fixture.ts";

const GAME = "counter";

interface PlayedGame {
  readonly player: string;
  readonly id: string;
  readonly page: PlayClient;
}

interface RealPlatform extends AsyncDisposable {
  readonly platform: TestSessions;
  /** Ends the Game Server without a warning. */
  readonly kill: () => Promise<void>;
  /** Starts it again after its end. */
  readonly restart: () => Promise<void>;
  /** A player pays for the counter game, and no page connects. */
  readonly charge: (player: string) => Promise<StartedGameSession>;
  /** A player pays for the counter game, and a page plays it. Without a name, the player is new. */
  readonly play: (player?: string) => Promise<PlayedGame>;
}

/** The platform together with a Game Server that runs as a process of its own and reports to it. */
export async function startWithGameServer(): Promise<RealPlatform> {
  await using stack = new AsyncDisposableStack();
  const platform = stack.use(await startSessions());
  await platform.publishGame(GAME, { module: { id: GAME, major: 1 }, minDurationSeconds: 0 });
  const listener = stack.use(await platform.listen());
  const spawn = () =>
    spawnGameServer({
      platformUrl: listener.url,
      credential: platform.credential,
      publicKeys: platform.ticketKeys,
    });
  let server = await spawn();
  const kill = async (): Promise<void> => {
    server.child.kill("SIGKILL");
    await server.exited;
  };
  stack.defer(kill);

  // The platform has worked for a while, so it does not wait after an interruption.
  platform.clock.moveTo(new Date(Date.now() - 100 * SECOND));
  await platform.passTime(100 * SECOND);

  const charge = async (player: string): Promise<StartedGameSession> => {
    // The Game Server has the clock of the machine, and tickets are only valid for a minute.
    platform.clock.moveTo(new Date());
    await platform.sweep();
    return platform.start(player, { gameId: GAME });
  };
  const owned = stack.move();
  return {
    platform,
    kill,
    restart: async () => {
      server = await spawn();
    },
    charge,
    play: async (known) => {
      const player = known ?? (await platform.createPlayer());
      const { session, ticket } = await charge(player);
      const page = await connectPage(server.port);
      page.hello({ gameId: GAME, mode: "paid", ticket });
      await page.waitFor("welcome");
      return { player, id: session.id, page };
    },
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}
