import { SILENCE_TIMEOUT_MS } from "@knit-arcade/play-protocol";

import type { Clock } from "./clock.ts";
import { leave } from "./ends.ts";
import type { PlayConnection } from "./outbox.ts";
import {
  forgetSession,
  type PlayContext,
  type RunningSession,
  setTimer,
  stopTimer,
  tellWorker,
} from "./running-session.ts";

/** The connection is gone. A paid game waits for its player, and a demo is over. */
// [impl:game-server/fr-011#1]
export function handleLoss(
  session: RunningSession,
  context: PlayContext,
  connection: PlayConnection,
): void {
  // It may have been replaced before.
  if (session.connection !== connection) return;
  session.connection = undefined;
  // What the worker did not get yet is lost with the connection. The page repeats it after its return.
  session.inbox = [];
  if (session.mode === "demo") {
    tellWorker(session, context, "drop");
    return forgetSession(session, context);
  }
  // Without a game, there is nothing to interrupt.
  if (session.state === "starting") return;
  session.lostAt = context.clock.now();
  if (session.state !== "running") return;
  session.state = "paused";
  tellWorker(session, context, "pause");
  setTimer(session, context, "interruption", session.interruptionLeftMs, () =>
    leave(session, context),
  );
}

/** The player is back, and the game goes on. All interruptions together count. */
export function handleReturn(session: RunningSession, context: PlayContext): void {
  if (session.lostAt === undefined) return;
  const lostForMs = context.clock.now() - session.lostAt;
  session.lostAt = undefined;
  session.interruptionLeftMs = Math.max(0, Math.round(session.interruptionLeftMs - lostForMs));
  stopTimer(session, "interruption");
  if (session.state !== "paused") return;
  session.state = "running";
  tellWorker(session, context, "run");
}

/** Calls `onSilence` when nothing arrived for 20 seconds, although the connection still looks open. */
export function watchSilence(
  clock: Clock,
  onSilence: () => void,
): { readonly heard: () => void; readonly stop: () => void } {
  let cancel = clock.schedule(onSilence, SILENCE_TIMEOUT_MS);
  return {
    heard: () => {
      cancel();
      cancel = clock.schedule(onSilence, SILENCE_TIMEOUT_MS);
    },
    stop: () => cancel(),
  };
}
