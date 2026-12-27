import { gameSessionSchema } from "@knit-arcade/contracts";

import type { OwnedSession } from "./population.ts";
import type { Ask } from "./requests.ts";

const POLL_MS = 1000;

export interface Closing {
  readonly id: string;
  /** Nothing if the session was still open at the end of the time. */
  readonly closedAfterMs: number | undefined;
  readonly state: string;
}

/** Watches sessions as their players do, until each one is settled or refunded, or the time is over. */
export async function watchClosing(
  sessions: readonly OwnedSession[],
  { ask, limitMs }: { readonly ask: Ask; readonly limitMs: number },
): Promise<Closing[]> {
  const startedAt = performance.now();
  const watch = async (owned: OwnedSession): Promise<Closing> => {
    const { cookie } = owned.player;
    const { id } = owned.session;
    const path = `/game-sessions/${id}`;
    const answer = await ask({ path, schema: gameSessionSchema, cookie });
    const passed = performance.now() - startedAt;
    // The platform has to answer all the time, so whoever cannot read a session does not know it as open.
    const state = answer.outcome === "answered" ? answer.value.state : answer.code;
    if (state === "settled" || state === "refunded") return { id, closedAfterMs: passed, state };
    if (passed >= limitMs) return { id, closedAfterMs: undefined, state };
    await new Promise((resolve) => {
      setTimeout(resolve, POLL_MS);
    });
    return watch(owned);
  };
  return Promise.all(sessions.map(watch));
}
