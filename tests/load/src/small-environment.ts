import {
  type Addresses,
  describeCatalogSettings,
  startApplications,
} from "@knit-arcade/test-services/applications";
import { define, publishDefinitions } from "@knit-arcade/test-services/definitions";
import { registerPlayer } from "@knit-arcade/test-services/players";

import { GAMES } from "./games.ts";

/** Everything runs on this computer. No other suite uses these ports. */
export const SMALL: Addresses = {
  web: "http://localhost:4620",
  api: "http://localhost:4621",
  internalApi: "http://localhost:4622",
  media: "http://localhost:4623",
  gameServer: "ws://localhost:4624",
};

/** So many players can register from one network address in an hour. */
const REGISTRATIONS_PER_ADDRESS = 10;

/** Processes instead of containers, so it says something about the program and nothing about capacity. */
export async function startSmallEnvironment() {
  await using stack = new AsyncDisposableStack();
  const { databaseUrl, gameServer } = stack.use(
    await startApplications({ suite: "load", addresses: SMALL, hasGameServer: true }),
  );
  if (gameServer === undefined) throw new Error("The Game Server is missing");
  await publishGames(databaseUrl, SMALL);
  const running = stack.move();
  return { databaseUrl, gameServer, [Symbol.asyncDispose]: () => running.disposeAsync() };
}

const describePicture = (width: number, height: number) => ({
  path: "public/cms/load.webp",
  type: "image/webp",
  width,
  height,
  bytes: 1000,
  alt: null,
});

/** Publishes the three games in the catalog. Nobody loads their pictures here. */
export async function publishGames(databaseUrl: string, addresses: Addresses): Promise<void> {
  const text = { en: "A game for the load test." };
  await publishDefinitions(databaseUrl, describeCatalogSettings(addresses), [
    ...define("game-category", [{ categoryId: "load", name: { en: "Load" }, position: 10 }]),
    ...define(
      "game",
      GAMES.map(({ gameId }, index) => ({
        gameId,
        title: { en: gameId },
        shortDescription: text,
        description: text,
        controls: text,
        categoryId: "load",
        position: 10 * (index + 1),
        cover: { landscape: describePicture(1200, 675), square: describePicture(600, 600) },
        screenshots: Array.from({ length: 3 }, () => describePicture(1200, 675)),
        entryUrl: `${addresses.media}/game/`,
        protocolVersions: [1],
        capabilities: ["play", "purchases"],
        module: { id: gameId, major: 1 },
        maxScore: gameId === "meteor-rush" ? 2400 : 1000,
        minDurationSeconds: 0,
        inputs: ["keyboard", "mouse", "touch"],
        state: "published",
      })),
    ),
  ]);
}

/** Gives the cookies of new players, who come from as many network addresses as they need. */
export async function registerPlayers(web: string, count: number): Promise<string[]> {
  const cookies: string[] = [];
  while (cookies.length < count) {
    const address = `198.51.100.${cookies.length / REGISTRATIONS_PER_ADDRESS + 1}`;
    const size = Math.min(REGISTRATIONS_PER_ADDRESS, count - cookies.length);
    // One group after the other, because hashing many passwords at once is refused.
    // oxlint-disable-next-line no-await-in-loop
    const group = await Promise.all(
      Array.from({ length: size }, () => registerPlayer(web, address)),
    );
    cookies.push(...group.map(({ cookie }) => cookie));
  }
  return cookies;
}
