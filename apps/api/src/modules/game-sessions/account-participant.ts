import type { AccountParticipant } from "../identity/index.ts";
import { hasOpenSessions } from "./queries.ts";
import { describeSession, readAllSessions } from "./read.ts";

/**
 * Exports the paid sessions of an account, and keeps it from being deleted while one of them is open. After a deletion the ended
 * sessions stay, because the ledger refers to them. They contain no personal data.
 */
// [impl:game-sessions/fr-021#1]
export const sessionsParticipant: AccountParticipant = {
  name: "gameSessions",
  mayClose: async (tx, accountId) =>
    (await hasOpenSessions(tx, { accountId })) ? "open_game_session" : undefined,
  closeAccount: () => Promise.resolve(),
  exportAccount: async (tx, accountId) =>
    (await readAllSessions(tx, accountId)).map((session) => describeSession(session)),
};
