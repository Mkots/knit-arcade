import { randomUUIDv7 } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import type { StartGameSession } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import { Refusal, unavailable } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";
import { logStart } from "./observe.ts";
import { after, MAX_OPEN_SESSIONS, MAX_STARTS, STARTS_WINDOW_MS } from "./rules.ts";
import { describePosting, hasEnded, OPEN_STATES, type SessionRow } from "./sessions.ts";
import { takeStartLock } from "./start-lock.ts";

interface StartRequest {
  readonly accountId: string;
  readonly key: string;
  readonly requested: StartGameSession;
}

/** What is played, for how much, and where it counts. */
interface Attempt {
  readonly gameId: string;
  readonly stake: number;
  readonly tournamentId: string | null;
  readonly extraAttemptOf: string | null;
}

interface Started {
  readonly id: string;
  readonly replayed: boolean;
}

/** PostgreSQL gave up waiting for a lock. */
const lockTimeoutSchema = z.object({ code: z.literal("55P03") });

/** Charges the stake and creates the session, or finds the one that the key has created before. */
export async function startSession(
  dependencies: Dependencies,
  request: StartRequest,
): Promise<Started> {
  let started;
  try {
    started = await dependencies.database
      .transaction()
      .execute((tx) => start(tx, dependencies, request));
  } catch (error) {
    // Nothing was charged, and the same key can be sent again.
    if (lockTimeoutSchema.safeParse(error).success) throw unavailable();
    throw error;
  }
  if (started.replayed) return { id: started.id, replayed: true };
  logStart(dependencies.logger, started.session);
  return { id: started.session.id, replayed: false };
}

/**
 * The order of the steps is that of the locks. Whatever can wait for long comes before the start lock, so that one start never holds
 * up those of other players.
 */
// [impl:game-sessions/fr-001#1]
// [impl:game-sessions/fr-004#1]
async function start(
  tx: Transaction,
  dependencies: Dependencies,
  { accountId, key, requested }: StartRequest,
) {
  const { accounts, wallet, catalog, guard, clock } = dependencies;
  await sql`set local lock_timeout = '5s'`.execute(tx);
  await accounts.requireActiveAccount(tx, accountId);
  const earlier = await findByKey(tx, accountId, key);
  if (earlier !== undefined) return replay(earlier, requested);

  const attempt = await readAttempt(tx, accountId, requested);
  const { gameId, stake, tournamentId } = attempt;
  await refuseSecondSession(tx, accountId);
  await refuseTooManyStarts(tx, accountId, clock());
  await dependencies.requirePartOpen(tx, "paid_sessions");
  const game = await catalog.requirePlayableGame(tx, gameId);
  if (game.status === "not_playable") {
    throw new Refusal(409, "game_not_available", "The game cannot be started");
  }
  const tournament =
    tournamentId === null ? undefined : await guard.hold(tx, { accountId, tournamentId, gameId });
  if (tournament?.status === "refused") throw refuseTournament(tournament.reason);

  await takeStartLock(tx);
  // Only now, so that the instants of all charges have the order of this lock.
  const chargedAt = clock();
  await refuseFullArena(tx);
  if (tournament !== undefined && !guard.check(tournament.held, chargedAt)) {
    throw refuseTournament("not_running");
  }

  const session = await tx
    .insertInto("platform.game_session")
    .values({
      id: randomUUIDv7(),
      account_id: accountId,
      start_key: key,
      requested: JSON.stringify(requested),
      game_id: gameId,
      definition_version: game.version,
      module_id: game.module.id,
      module_major: game.module.major,
      max_score: game.maxScore,
      min_duration_seconds: game.minDurationSeconds,
      tournament_id: tournamentId,
      extra_attempt_of: attempt.extraAttemptOf,
      stake,
      state: "charged",
      charged_at: chargedAt,
    })
    .returningAll()
    .executeTakeFirstOrThrow();
  await wallet.post(tx, describePosting(session, "stake", -stake));
  return { session, replayed: false } as const;
}

function findByKey(tx: Transaction, accountId: string, key: string) {
  return tx
    .selectFrom("platform.game_session")
    .select(["id", "requested"])
    .where("account_id", "=", accountId)
    .where("start_key", "=", key)
    .executeTakeFirst();
}

// [impl:game-sessions/fr-002#1]
function replay(
  { id, requested }: Pick<SessionRow, "id" | "requested">,
  asked: StartGameSession,
): { readonly id: string; readonly replayed: true } {
  if (!isDeepStrictEqual(requested, asked)) {
    throw new Refusal(409, "idempotency_conflict", "The key was used with other content");
  }
  return { id, replayed: true };
}

/** An extra attempt repeats the choice of an earlier session, whose end the player has seen. */
// [impl:game-sessions/fr-012#1]
async function readAttempt(
  tx: Transaction,
  accountId: string,
  requested: StartGameSession,
): Promise<Attempt> {
  if (requested.extraAttemptOf === undefined) return { ...requested, extraAttemptOf: null };
  const earlier = await tx
    .selectFrom("platform.game_session")
    .select(["id", "game_id", "stake", "tournament_id", "state"])
    .where("id", "=", requested.extraAttemptOf)
    .where("account_id", "=", accountId)
    .executeTakeFirst();
  if (earlier === undefined || !hasEnded(earlier)) {
    throw new Refusal(409, "attempt_not_available", "There is no ended session to repeat");
  }
  return {
    gameId: earlier.game_id,
    stake: earlier.stake,
    tournamentId: earlier.tournament_id,
    extraAttemptOf: earlier.id,
  };
}

/** The account is locked, so no other start of this player runs. The database has a unique index for the same rule. */
// [impl:game-sessions/fr-003#1]
async function refuseSecondSession(tx: Transaction, accountId: string): Promise<void> {
  const open = await tx
    .selectFrom("platform.game_session")
    .select(["id", "game_id"])
    .where("account_id", "=", accountId)
    .where("state", "in", OPEN_STATES)
    .executeTakeFirst();
  if (open === undefined) return;
  throw new Refusal(409, "session_open", "Another paid session is open", {
    details: { sessionId: open.id, gameId: open.game_id },
  });
}

// [impl:game-sessions/fr-005#1]
async function refuseTooManyStarts(tx: Transaction, accountId: string, now: Date): Promise<void> {
  const [first] = await tx
    .selectFrom("platform.game_session")
    .select("charged_at")
    .where("account_id", "=", accountId)
    .where("charged_at", ">", after(now, -STARTS_WINDOW_MS))
    .orderBy("charged_at", "desc")
    .orderBy("id", "desc")
    .offset(MAX_STARTS - 1)
    .limit(1)
    .execute();
  if (first === undefined) return;
  const freeAt = after(first.charged_at, STARTS_WINDOW_MS);
  throw new Refusal(429, "rate_limited", "Too many paid sessions were started", {
    retryAfterSeconds: Math.max(1, Math.ceil((freeAt.getTime() - now.getTime()) / 1000)),
  });
}

/** Only true while the start lock is held. */
async function refuseFullArena(tx: Transaction): Promise<void> {
  const { open } = await tx
    .selectFrom("platform.game_session")
    .select((select) => select.fn.countAll<string>().as("open"))
    .where("state", "in", OPEN_STATES)
    .executeTakeFirstOrThrow();
  if (Number(open) < MAX_OPEN_SESSIONS) return;
  throw new Refusal(409, "arena_full", "Too many paid sessions are open");
}

function refuseTournament(reason: "not_entered" | "not_running" | "game_not_included"): Refusal {
  return new Refusal(409, "tournament_not_available", "The tournament does not allow this start", {
    details: { reason },
  });
}
