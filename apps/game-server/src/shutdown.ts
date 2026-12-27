import { hasEnded } from "./ends.ts";
import type { PlayContext, RunningSession } from "./running-session.ts";

/** After this time, the leases of the platform have to do the rest. */
const GIVE_UP_AFTER_MS = 8000;

/** Ends every session and every worker, and reports the paid sessions that have no result, as far as the time allows. */
// [impl:game-server/fr-018#1]
export async function endEverything(context: PlayContext): Promise<void> {
  const { clock, logger, reports, sessions, workers } = context;
  const open = [...sessions.values()];
  logger.info({ sessions: open.filter((session) => !hasEnded(session)).length }, "ending sessions");
  const isTooLate = new Promise<void>((resolve) => {
    clock.schedule(resolve, GIVE_UP_AFTER_MS);
  });
  reports.hurry();
  await Promise.race([
    Promise.all([...open.map((session) => endOpenSession(session, context)), reports.idle()]),
    isTooLate,
  ]);
  for (const session of open) session.connection?.close("shutdown");
  for (const worker of workers.values()) worker.stop();
}

async function endOpenSession(session: RunningSession, { reports }: PlayContext): Promise<void> {
  for (const cancel of session.timers.values()) cancel();
  session.timers.clear();
  if (hasEnded(session)) return;
  // Nothing that arrives from now on has an effect.
  session.state = "failed";
  session.onOffer = undefined;
  if (session.mode === "paid") await reports.failure(session.key, "server_shutdown");
  session.connection?.close("shutdown");
  session.connection = undefined;
}
