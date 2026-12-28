import { randomUUID } from "node:crypto";

import type { AdminOperations } from "@knit-arcade/api/administration";

import { PLAYER } from "./player.ts";

type Page<Name extends "transactionsForAdmin" | "sessionsForAdmin"> = Extract<
  Awaited<ReturnType<AdminOperations[Name]>>,
  { status: "found" }
>;

type Account = NonNullable<Awaited<ReturnType<AdminOperations["findAccount"]>>>;

const PAGE_SIZE = 50;
const START = Date.UTC(2027, 0, 20, 8);

/** One player with a history. The modules behind these functions have tests of their own. */
export function createOperations(): AdminOperations {
  let block: Account["block"] = null;
  let beads = 412;
  const sessions = Array.from({ length: 2 }, (_, index) => describeSession(index));
  const transactions = Array.from({ length: 60 }, (_, index) => ({
    id: randomUUID(),
    kind: "session_stake",
    key: `session:${index}`,
    at: new Date(START - index * 60_000).toISOString(),
    currency: "beads" as const,
    amount: -50,
    balanceAfter: 412 + index * 50,
    reference: { type: "game_session", id: sessions[index]?.id ?? randomUUID() },
    administratorId: null,
    reason: null,
  }));
  const stateOf = () => (block === null ? "active" : "blocked");

  return {
    lockAccount: () => Promise.resolve(stateOf()),
    findAccount: (_tx, search) => {
      const isPlayer = Object.values(search).some(
        (value) => value === PLAYER.id || value === PLAYER.nickname,
      );
      const account: Account = {
        accountId: PLAYER.id,
        state: stateOf(),
        nickname: PLAYER.nickname,
        email: "otter@knit-arcade.test",
        isEmailConfirmed: true,
        registeredAt: new Date(START),
        block,
      };
      return Promise.resolve(isPlayer ? account : undefined);
    },
    blockAccount: (_tx, { reason, endsAt }) => {
      block = { startsAt: new Date(), endsAt, reason };
      return Promise.resolve({ status: "done", state: "blocked", endsAt });
    },
    unblockAccount: () => {
      block = null;
      return Promise.resolve({ status: "done", state: "active" });
    },
    balances: () => Promise.resolve({ beads, stitches: 9300 }),
    levelOf: () => Promise.resolve(12),
    adjustBalance: (_tx, { currency, amount }) => {
      if (beads + amount < 0)
        return Promise.resolve({ status: "refused", code: "insufficient_balance" });
      beads += amount;
      const transactionId = randomUUID();
      return Promise.resolve({ status: "done", transactionId, currency, balanceAfter: beads });
    },
    transactionsForAdmin: (_tx, { after = 0, referenceId, kind }) => {
      const found = transactions.filter(
        (each) =>
          (kind === undefined || each.kind === kind) &&
          (referenceId === undefined || each.reference.id === referenceId),
      );
      const end = after + PAGE_SIZE;
      const page: Page<"transactionsForAdmin"> = {
        status: "found",
        entries: found.slice(after, end),
        next: end < found.length ? end : null,
      };
      return Promise.resolve(page);
    },
    sessionsForAdmin: () => Promise.resolve({ status: "found", entries: sessions, next: null }),
    cancelTournament: () => Promise.resolve({ status: "done", returnedEntries: 10 }),
  };
}

function describeSession(index: number): Page<"sessionsForAdmin">["entries"][number] {
  const at = new Date(START - index * 60_000).toISOString();
  return {
    id: randomUUID(),
    gameId: "meteor-rush",
    tournamentId: null,
    state: "settled",
    stake: 50,
    continuesPaid: 1,
    continuesApplied: 1,
    chargedAt: at,
    startedAt: at,
    endedAt: at,
    outcome: "completed",
    score: 1728,
    performance: 720,
    payout: 54,
    refund: null,
    failure: null,
  };
}
