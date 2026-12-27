import { type GameSession, gameSessionSchema } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import type { Position } from "../../instant-cursor.ts";
import type { Dependencies } from "./dependencies.ts";
import { continuePrice } from "./rules.ts";
import { hasEnded, OPEN_STATES, type SessionRow } from "./sessions.ts";

const effectsSchema = z.record(z.string(), z.unknown());

const PAGE_SIZE = 20;
const FALLBACK_LOCALE = "en";

/** What a player may see of a session, before the names and the manifest are added. */
export interface PlayedSession extends SessionRow {
  readonly continues: readonly {
    readonly number: number;
    readonly price: number;
    readonly state: string;
  }[];
}

interface OwnedSession {
  readonly accountId: string;
  readonly id: string;
}

/** Finds a session of this player only. */
export async function findOwnSession(
  database: Database,
  { accountId, id }: OwnedSession,
): Promise<PlayedSession | undefined> {
  const [session] = await addContinues(
    database,
    await selectOf(database, accountId).where("id", "=", id).execute(),
  );
  return session;
}

export async function findOpenSession(
  database: Database,
  accountId: string,
): Promise<PlayedSession | undefined> {
  const [session] = await addContinues(
    database,
    await selectOf(database, accountId).where("state", "in", OPEN_STATES).execute(),
  );
  return session;
}

interface EndedPage {
  readonly sessions: readonly PlayedSession[];
  /** The last session of this page, if there are more after it. */
  readonly next: Position | undefined;
}

/** One page of the past sessions, the newest first. The place in the order never changes, so no page repeats or misses one. */
// [impl:game-sessions/fr-020#1]
export async function readEndedSessions(
  database: Database,
  accountId: string,
  after: Position | undefined,
): Promise<EndedPage> {
  // One more than a page has, to know whether there is another page.
  let query = selectOf(database, accountId)
    .where("state", "in", ["settled", "refunded"])
    .limit(PAGE_SIZE + 1);
  if (after !== undefined) {
    query = query.where(sql<boolean>`(charged_at, id) < (${after.instant}, ${after.id}::uuid)`);
  }
  const rows = await query.execute();
  const sessions = await addContinues(database, rows.slice(0, PAGE_SIZE));
  const last = rows.length > PAGE_SIZE ? sessions.at(-1) : undefined;
  return { sessions, next: last && { instant: last.charged_at, id: last.id } };
}

/** All sessions of a player, the newest first, for the export of the account. */
export async function readAllSessions(
  database: Database,
  accountId: string,
): Promise<readonly PlayedSession[]> {
  return addContinues(database, await selectOf(database, accountId).execute());
}

function selectOf(database: Database, accountId: string) {
  return database
    .selectFrom("platform.game_session")
    .selectAll()
    .where("account_id", "=", accountId)
    .orderBy("charged_at", "desc")
    .orderBy("id", "desc");
}

async function addContinues(
  database: Database,
  rows: readonly SessionRow[],
): Promise<PlayedSession[]> {
  if (rows.length === 0) return [];
  const continues = await database
    .selectFrom("platform.game_session_continue")
    .select(["session_id", "number", "price", "state"])
    .where(
      "session_id",
      "in",
      rows.map(({ id }) => id),
    )
    .orderBy("number")
    .execute();
  const bySession = Map.groupBy(continues, ({ session_id: id }) => id);
  return rows.map((row) => ({
    ...row,
    continues: (bySession.get(row.id) ?? []).map(({ number, price, state }) => ({
      number,
      price,
      state,
    })),
  }));
}

/** Describes sessions for their player. The game has its title of today, and an open session the manifest that it started with. */
export async function describeSessions(
  { database, catalog }: Pick<Dependencies, "database" | "catalog">,
  sessions: readonly PlayedSession[],
  locale: string,
): Promise<GameSession[]> {
  const titles = await catalog.gameTitles(database, [
    ...new Set(sessions.map(({ game_id: gameId }) => gameId)),
  ]);
  return Promise.all(
    sessions.map(async (session) => {
      const { game_id: gameId, definition_version: version } = session;
      const names = titles.get(gameId)?.title ?? {};
      // The language comes from a request, and may be anything.
      const title = names[Object.hasOwn(names, locale) ? locale : FALLBACK_LOCALE] ?? gameId;
      const accepted = hasEnded(session)
        ? undefined
        : await catalog.gameVersion(database, gameId, version);
      return gameSessionSchema.parse({
        ...describeSession(session),
        game: { id: gameId, title },
        manifest: accepted?.manifest ?? null,
      });
    }),
  );
}

/** Everything about a session that this module knows by itself. */
export function describeSession(session: PlayedSession) {
  const { continues, offer_number: number, offer_until: until, state } = session;
  const price = continuePrice(session.stake);
  const isOffered = state === "awaiting_continue" && until !== null;
  return {
    id: session.id,
    gameId: session.game_id,
    extraAttemptOf: session.extra_attempt_of,
    state,
    stake: session.stake,
    tournamentId: session.tournament_id,
    chargedAt: session.charged_at.toISOString(),
    startedAt: session.started_at?.toISOString() ?? null,
    endedAt: session.ended_at?.toISOString() ?? null,
    continues,
    offer: isOffered ? { number, price, expiresAt: until.toISOString() } : null,
    result: describeResult(session),
    effects: state === "settled" ? describeEffects(session.effects) : null,
    refund:
      state === "refunded"
        ? { reason: session.refund_reason, amount: session.refund_amount }
        : null,
  };
}

function describeResult(session: PlayedSession) {
  if (session.state !== "settled") return null;
  const { outcome, score, performance, duration_ms: durationMs, spend, payout } = session;
  const returned = session.continues
    .filter(({ state }) => state === "returned")
    .reduce((sum, { price }) => sum + price, 0);
  return { outcome, score, performance, durationMs, spend, payout, returned };
}

/** A feature that did not take part in the settlement has left nothing. */
function describeEffects(effects: SessionRow["effects"]) {
  const missing = { loyalty: null, progression: null, tournament: null };
  return { ...missing, ...effectsSchema.parse(effects) };
}
