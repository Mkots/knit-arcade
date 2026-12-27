import type { ClientMessage } from "@knit-arcade/play-protocol";

import { type Command, decide } from "./commands.ts";
import { endSession, failSession, hasEnded, leave } from "./ends.ts";
import { isCommandTooLarge } from "./message-limits.ts";
import { applyContinue, handleDefeat } from "./offers.ts";
import { greet } from "./resume.ts";
import type { PlayContext, RunningSession } from "./running-session.ts";
import type { WorkerFailure } from "./supervisor.ts";
import type { SessionNews } from "./worker-messages.ts";

/** From this many commands on that wait for the worker, the page is not read any further until they are handled. */
const MAX_WAITING_COMMANDS = 32;

type SessionMessage = Exclude<ClientMessage, { type: "hello" | "ping" }>;

/** A message of the page, whose size is known. */
export function handleClientMessage(
  session: RunningSession,
  context: PlayContext,
  message: SessionMessage,
  bytes: number,
): void {
  if (message.type === "continue") return applyContinue(session, context, message.ticket);
  if (hasEnded(session)) return;
  if (message.type === "exit") {
    // No game has begun, so there is none to end. The platform refunds a session that never started.
    if (session.state === "starting") return session.connection?.close("unavailable");
    return leave(session, context);
  }
  const { seq, body } = message;
  session.inbox.push({
    seq,
    body,
    isTooLarge: isCommandTooLarge(body, bytes),
    arrivedAt: context.clock.now(),
  });
  if (session.inbox.length >= MAX_WAITING_COMMANDS) session.connection?.pause();
  handleCommands(session, context);
}

/** Handles the commands that wait, until one has to be answered by the worker. */
function handleCommands(session: RunningSession, context: PlayContext): void {
  while (session.pending === undefined && session.greeting === undefined) {
    const command = session.inbox.shift();
    if (command === undefined) return session.connection?.resume();
    handleCommand(session, context, command);
  }
}

function handleCommand(session: RunningSession, context: PlayContext, command: Command): void {
  const { connection, lastHandled, rate, view } = session;
  const { seq, body, arrivedAt } = command;
  const isRunning = session.state === "running" && !session.isFinishing;
  const decision = decide(command, { lastHandled, isRunning, rate });
  switch (decision.kind) {
    case "repeated":
      return connection?.send({ type: "ack", seq: lastHandled });
    case "gap":
      return view === undefined
        ? undefined
        : connection?.sendView(
            { type: "resync", ack: lastHandled, serverSeq: session.serverSeq },
            view,
          );
    case "refused":
      session.lastHandled = seq;
      return connection?.send({ type: "rejected", seq, reason: decision.reason });
    case "apply":
      session.pending = seq;
      session.pendingSince = arrivedAt;
      context.workers
        .get(session.gameId)
        ?.send({ type: "command", session: session.key, seq, body });
  }
}

/** A message of the worker about this session. */
export function handleNews(session: RunningSession, context: PlayContext, news: SessionNews): void {
  // It crossed with the end.
  if (hasEnded(session)) return;
  switch (news.type) {
    case "created":
    case "view":
      showView(session, news.view);
      greet(session, context);
      return handleCommands(session, context);
    case "applied":
    case "rejected":
      return handleAnswer(session, context, news);
    case "completed":
      return endSession(session, context, "completed", news.result);
    case "finished":
      return endSession(session, context, "abandoned", news.result);
    case "defeated":
      return handleDefeat(session, context, news);
    case "session_failed":
      context.logger.error({ gameId: session.gameId, problem: news.problem }, "module failed");
      return failSession(session, context, "failed", "module_crash");
  }
}

function handleAnswer(
  session: RunningSession,
  context: PlayContext,
  answer: Extract<SessionNews, { type: "applied" | "rejected" }>,
): void {
  const { seq } = answer;
  session.pending = undefined;
  session.lastHandled = seq;
  // Whoever waits for the complete state learns from it which command was the last one.
  if (session.greeting === undefined) {
    session.connection?.send(
      answer.type === "applied"
        ? { type: "ack", seq }
        : { type: "rejected", seq, reason: answer.reason },
    );
  }
  if (answer.type === "applied" && answer.view !== undefined) {
    showView(session, answer.view);
    const delayMs = context.clock.now() - session.pendingSince;
    context.numbers.of(session.gameId)?.countStateDelay(delayMs);
  }
  greet(session, context);
  handleCommands(session, context);
}

function showView(session: RunningSession, view: string): void {
  session.view = view;
  session.serverSeq += 1;
  if (session.greeting !== undefined) return;
  const { serverSeq, lastHandled } = session;
  session.connection?.sendState({ type: "state", serverSeq, ack: lastHandled }, view);
}

/** The worker of a game is gone, and with it every game that it had. */
export function handleWorkerFailure(
  gameId: string,
  context: PlayContext,
  reason: WorkerFailure,
): void {
  for (const session of context.sessions.values()) {
    // Before the start is confirmed there is no game that could be lost.
    if (session.gameId !== gameId || session.state === "starting") continue;
    failSession(session, context, "failed", reason);
  }
}
