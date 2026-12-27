import type { Transaction } from "@knit-arcade/database";
import type { Hono } from "hono";

import type { ApiEnvironment } from "../../environment.ts";
import type { Dependencies } from "./dependencies.ts";
import { type AdminSearch, sessionsForAdmin } from "./queries.ts";
import { createReportRoutes } from "./report-routes.ts";
import { createSessionRoutes } from "./routes.ts";
import { createSweeper, type Sweeper } from "./sweeper.ts";

export { sessionsParticipant } from "./account-participant.ts";
export type { SessionStartGuard, SettledSession, SettlementParticipant } from "./participants.ts";
export {
  hasOpenSessions,
  settledSessionAt,
  settledSessionCount,
  settledSessions,
} from "./queries.ts";

export type GameSessionsOptions = Dependencies;

interface GameSessions extends Sweeper {
  /** For the browser of a player. */
  readonly routes: Hono<ApiEnvironment>;
  /** For the Game Server, on the internal listener only. */
  readonly reportRoutes: Hono<ApiEnvironment>;
  /** Up to 50 sessions of an account for an administrator, also of a blocked or deleted one. */
  readonly sessionsForAdmin: (
    tx: Transaction,
    search: AdminSearch,
  ) => Promise<
    | Awaited<ReturnType<typeof sessionsForAdmin>>
    | { readonly status: "refused"; readonly code: "not_found" }
  >;
}

/** Paid sessions from their charge to their one end. `start` begins the refunds because of time. */
export function createGameSessions(options: GameSessionsOptions): GameSessions {
  return {
    ...createSweeper(options),
    routes: createSessionRoutes(options),
    reportRoutes: createReportRoutes(options),
    sessionsForAdmin: async (tx, search) => {
      const account = await options.accounts.findAccount(tx, { accountId: search.accountId });
      if (account === undefined) return { status: "refused", code: "not_found" };
      return sessionsForAdmin(tx, search);
    },
  };
}
