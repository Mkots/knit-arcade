import {
  cancelledGameSessionSchema,
  type GameSession,
  gameSessionTicketsSchema,
  startedGameSessionSchema,
} from "@knit-arcade/contracts";
import type { PaidSession } from "@knit-arcade/game-host";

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

  return { begin, renew, cancel };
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
