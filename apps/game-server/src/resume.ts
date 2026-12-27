import { hasEnded } from "./ends.ts";
import { handleReturn } from "./interruptions.ts";
import { describeOffer } from "./offers.ts";
import type { PlayConnection } from "./outbox.ts";
import type { PlayContext, RunningSession } from "./running-session.ts";

/** Connects a page to a session that this server knows. A page that is still connected is replaced. */
// [impl:game-server/fr-012#1]
export function resumeSession(
  session: RunningSession,
  context: PlayContext,
  connection: PlayConnection,
): void {
  if (hasEnded(session)) {
    if (session.state === "ended" && session.result !== undefined) connection.send(session.result);
    return connection.close(session.state === "ended" ? "ended" : "failed");
  }
  replaceConnection(session, connection);
  handleReturn(session, context);
  session.greeting = "resumed";
  greet(session, context);
}

/** A session has at most one connection. */
export function replaceConnection(session: RunningSession, connection: PlayConnection): void {
  session.connection?.close("replaced");
  session.connection = connection;
  session.inbox = [];
}

/**
 * Sends the complete state to a page that waits for it, once there is one. The last handled command belongs to it, so this
 * also waits for the answer of the worker.
 */
export function greet(session: RunningSession, context: PlayContext): void {
  const { greeting, connection, view, state } = session;
  if (greeting === undefined || connection === undefined) return;
  if (view === undefined || session.pending !== undefined) return;
  session.greeting = undefined;
  const offer = describeOffer(session, context);
  connection.sendView(
    {
      type: "welcome",
      mode: session.mode,
      resumed: greeting === "resumed",
      phase: state === "asking" || state === "offered" ? "awaiting_continue" : "running",
      ack: session.lastHandled,
      serverSeq: session.serverSeq,
      sessionLeftMs: Math.max(0, Math.round(session.endsAt - context.clock.now())),
      interruptionLeftMs: session.interruptionLeftMs,
      ...(offer !== undefined && { offer }),
    },
    view,
  );
}
