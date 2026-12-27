import type { SessionStartAnswer, SessionReportErrorCode } from "@knit-arcade/contracts";
import { START_TIMEOUT_MS } from "@knit-arcade/play-protocol";

import { failSession, leave } from "./ends.ts";
import { startLease } from "./lease.ts";
import type { PlayConnection } from "./outbox.ts";
import { pauseBefore } from "./reports.ts";
import { replaceConnection } from "./resume.ts";
import {
  forgetSession,
  type PlayContext,
  type RunningSession,
  setTimer,
  stopTimer,
} from "./running-session.ts";

/** So long after the latest attempt, a new ticket can still begin the game. */
const KEEP_START_MS = 60_000;

/**
 * Asks the platform to confirm the start for this page, and again when a page tries it once more. No game exists before a
 * confirmation arrives while a page waits for it.
 */
// [impl:game-server/fr-005#1]
export function attemptStart(
  session: RunningSession,
  context: PlayContext,
  connection: PlayConnection,
): void {
  replaceConnection(session, connection);
  setTimer(session, context, "forget", KEEP_START_MS, () => forgetSession(session, context));
  setTimer(session, context, "confirmation", START_TIMEOUT_MS, () => refuse(session, context));
  void askForConfirmation(session, context, connection);
}

async function askForConfirmation(
  session: RunningSession,
  context: PlayContext,
  connection: PlayConnection,
  repetition = 0,
): Promise<void> {
  const { workers, reports, clock, random } = context;
  const version = workers.get(session.gameId)?.version() ?? "";
  const answer = await reports.start(session.key, version);
  if (session.state !== "starting") return;
  if (answer.status === "accepted") return begin(session, context, answer.content);
  // Another page has its own attempt, and without one nobody waits.
  if (session.connection !== connection) return;
  if (answer.status === "refused") return handleRefusal(session, context, answer.code);
  clock.schedule(
    () => {
      if (session.state !== "starting" || session.connection !== connection) return;
      void askForConfirmation(session, context, connection, repetition + 1);
    },
    pauseBefore(repetition, random),
  );
}

/** Creates the game, unless nobody waits for it any more. Then the lease of the platform runs out. */
function begin(session: RunningSession, context: PlayContext, answer: SessionStartAnswer): void {
  if (session.connection === undefined) return;
  stopTimer(session, "forget");
  stopTimer(session, "confirmation");
  const worker = context.workers.get(session.gameId);
  if (worker?.isReady() !== true) return failSession(session, context, "failed", "module_crash");

  session.state = "running";
  session.interruptionLeftMs = answer.disconnectSeconds * 1000;
  session.maxContinues = answer.maxContinues;
  session.renewEveryMs = answer.renewEverySeconds * 1000;
  createGame(session, context, answer.remainingSeconds * 1000);
  startLease(session, context);
}

/** Lets the worker create the game, and ends it when its time is over. */
export function createGame(session: RunningSession, context: PlayContext, limitMs: number): void {
  const { clock, workers, newSeed } = context;
  session.endsAt = clock.now() + limitMs;
  setTimer(session, context, "limit", limitMs, () => leave(session, context));
  workers.get(session.gameId)?.send({ type: "create", session: session.key, seed: newSeed() });
}

/** The page may try again, and the session is kept for that. */
function refuse(session: RunningSession, context: PlayContext): void {
  stopTimer(session, "confirmation");
  context.numbers.of(session.gameId)?.countRefusal("unavailable");
  session.connection?.close("unavailable");
  session.connection = undefined;
}

function handleRefusal(
  session: RunningSession,
  context: PlayContext,
  code: SessionReportErrorCode,
): void {
  switch (code) {
    case "invalid_credential":
      return refuse(session, context);
    case "session_closed":
      return failSession(session, context, "session_closed");
    case "not_found":
    case "not_started":
    case "wrong_instance":
      return failSession(session, context, "unknown_session");
    case "invalid_request":
    case "invalid_result":
    case "idempotency_conflict":
      return failSession(session, context, "failed", "module_crash");
  }
}
