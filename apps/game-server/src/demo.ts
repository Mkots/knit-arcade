import type { Place } from "./capacity.ts";
import { createCommandRate } from "./message-limits.ts";
import type { PlayConnection } from "./outbox.ts";
import { createSession, type PlayContext, type RunningSession } from "./running-session.ts";
import { createGame } from "./start.ts";

const DEMO_LIMIT_MS = 900_000;

/** Starts a game without a ticket. Nothing about it is reported, so it needs no other part of the platform. */
// [impl:game-server/fr-006#1]
export function startDemo(
  gameId: string,
  place: Place,
  context: PlayContext,
  connection: PlayConnection,
): RunningSession {
  const session = createSession(
    { key: context.newId(), mode: "demo", gameId, place, state: "running" },
    createCommandRate(),
    context,
  );
  session.connection = connection;
  createGame(session, context, DEMO_LIMIT_MS);
  return session;
}
