import type { PlayedSession } from "./rules.ts";

let count = 0;

/** A settled session for tests. */
export function playAt(instant: string | Date, gameId: string, performance: number): PlayedSession {
  count += 1;
  return {
    gameSessionId: `session-${count}`,
    gameId,
    performance,
    chargedAt: new Date(instant),
  };
}
