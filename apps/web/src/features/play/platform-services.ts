import {
  boughtContinueSchema,
  cancelledGameSessionSchema,
  type GameSession,
  gameSessionSchema,
  gameSessionTicketsSchema,
  startedGameSessionSchema,
  walletSchema,
} from "@knit-arcade/contracts";
import type { DeclineReason, PaidSession } from "@knit-arcade/game-host";

import { isFinal } from "../game-sessions/session-queries.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import type { Launch } from "./launch-choice.ts";

/** The pauses before the start is sent again with the same key. */
const PAUSES_MS = [1000, 2000, 4000];

interface PaidSessionOptions {
  readonly launch: Extract<Launch, { kind: "paid" | "resume" }>;
  readonly gameId: string;
  /** The newest state that the platform has told. */
  readonly onSession: (session: GameSession) => void;
}

/** What the frame needs from the platform for one paid session. */
export function createPaidSession({ launch, gameId, onSession }: PaidSessionOptions): PaidSession {
  const cancellationKey = crypto.randomUUID();
  let id = launch.kind === "resume" ? launch.session.id : undefined;

  const note = (session: GameSession): void => {
    ({ id } = session);
    onSession(session);
  };

  const renew: PaidSession["renew"] = async () => {
    try {
      const tickets = await askPlatform(`/game-sessions/${id}/ticket`, {
        method: "POST",
        schema: gameSessionTicketsSchema,
      });
      return { status: "open", ...tickets };
    } catch (error) {
      const code = readCode(error);
      return { status: code === "session_closed" ? "ended" : "unavailable" };
    }
  };

  const begin: PaidSession["begin"] = async () => {
    if (launch.kind === "resume") {
      const answer = await renew();
      return answer.status === "unavailable"
        ? { status: "refused", reason: "unavailable" }
        : answer;
    }
    const { stake, tournamentId = null, operationKey } = launch.choice;
    try {
      const { session, ticket } = await repeatWithoutAnswer(() =>
        askPlatform("/game-sessions", {
          method: "POST",
          body: { gameId, stake, tournamentId },
          idempotencyKey: operationKey,
          schema: startedGameSessionSchema,
        }),
      );
      note(session);
      return ticket === null
        ? { status: "ended" }
        : { status: "open", ticket, continueTicket: null };
    } catch (error) {
      return { status: "refused", reason: readCode(error) };
    }
  };

  const cancel: PaidSession["cancel"] = async () => {
    try {
      const { session } = await askPlatform(`/game-sessions/${id}/cancel`, {
        method: "POST",
        idempotencyKey: cancellationKey,
        schema: cancelledGameSessionSchema,
      });
      note(session);
      return "cancelled";
    } catch (error) {
      return readCode(error) === "not_cancellable" ? "not_cancellable" : "unavailable";
    }
  };

  const quote: PaidSession["quote"] = async (kind) => {
    const endedId = id;
    try {
      const [session, { beads }] = await Promise.all([
        askPlatform(`/game-sessions/${endedId}`, { schema: gameSessionSchema }),
        askPlatform("/wallet", { schema: walletSchema }),
      ]);
      note(session);
      if (kind === "extra_attempt") {
        if (!isFinal(session)) return { status: "pending" };
        const body = { extraAttemptOf: session.id };
        return {
          status: "offered",
          price: session.stake,
          balance: beads,
          buy: (key, signal) => buyWith(() => attempt(body, key, signal)),
        };
      }
      const { offer } = session;
      if (isFinal(session)) return { status: "declined", reason: "not_available" };
      if (offer === null) return { status: "pending" };
      return {
        status: "offered",
        price: offer.price,
        balance: beads,
        buy: (key, signal) => buyWith(() => goOn(session.id, offer.number, { key, signal })),
      };
    } catch (error) {
      return { status: "declined", reason: declineReason(readCode(error)) };
    }
  };

  const attempt = async (
    body: object,
    key: string,
    signal: AbortSignal,
  ): Promise<string | null> => {
    const { session, ticket } = await askPlatform("/game-sessions", {
      method: "POST",
      body,
      idempotencyKey: key,
      schema: startedGameSessionSchema,
      signal,
    });
    note(session);
    return ticket;
  };

  const goOn = async (
    sessionId: string,
    number: number,
    { key, signal }: { readonly key: string; readonly signal: AbortSignal },
  ): Promise<string | null> => {
    const { session, continueTicket } = await askPlatform(`/game-sessions/${sessionId}/continues`, {
      method: "POST",
      body: { number },
      idempotencyKey: key,
      schema: boughtContinueSchema,
      signal,
    });
    note(session);
    return continueTicket;
  };

  return { begin, renew, cancel, quote };
}

type Bought = Awaited<
  ReturnType<Extract<Awaited<ReturnType<PaidSession["quote"]>>, { status: "offered" }>["buy"]>
>;

async function buyWith(pay: () => Promise<string | null>): Promise<Bought> {
  try {
    return { status: "bought", ticket: await pay() };
  } catch (error) {
    const reason = declineReason(readCode(error));
    // The platform may have charged it, so the same purchase is sent again.
    return reason === "unavailable" ? { status: "unanswered" } : { status: "declined", reason };
  }
}

const NOT_AVAILABLE = new Set([
  "account_blocked",
  "arena_full",
  "attempt_not_available",
  "game_not_available",
  "no_offer",
  "not_found",
  "part_closed",
  "rate_limited",
  "session_closed",
  "session_open",
  "tournament_not_available",
]);

/** What the game learns about a refusal of the platform. */
export function declineReason(code: string): DeclineReason {
  if (code === "insufficient_balance" || code === "sign_in_required") return code;
  return NOT_AVAILABLE.has(code) ? "not_available" : "unavailable";
}

async function repeatWithoutAnswer<T>(
  ask: () => Promise<T>,
  [pause, ...pauses]: readonly number[] = PAUSES_MS,
): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (pause === undefined || readCode(error) !== "unavailable") throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, pause));
  return repeatWithoutAnswer(ask, pauses);
}

/** An answer that does not fit the contract is a mistake of ours, so it is reported as well. */
function readCode(error: unknown): string {
  if (error instanceof PlatformError) return error.code;
  reportError(error);
  return "unavailable";
}
