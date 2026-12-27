import { type Addresses, startApplications } from "@knit-arcade/test-services/applications";

import { publishGames } from "./prepare.ts";

/** Everything runs on this computer. No other suite uses these ports. */
export const SMALL: Addresses = {
  web: "http://localhost:4620",
  api: "http://localhost:4621",
  internalApi: "http://localhost:4622",
  media: "http://localhost:4623",
  gameServer: "ws://localhost:4624",
};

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
