import { randomInt, randomUUID } from "node:crypto";

import { openDatabase, storePastSession } from "@knit-arcade/browser/past-sessions";
import type { Tournament } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

const MINUTE = 60_000;
/** The list shows ended ones for 30 days. */
const FORGOTTEN_MS = 40 * 24 * 60 * MINUTE;

interface TournamentSettings {
  readonly name: string;
  /** Minutes from now, by default a tournament in the middle of its two hours. */
  readonly startsIn?: number;
  readonly endsIn?: number;
  /** For one that is over. Without it, the platform decides by the clock. */
  readonly state?: "finalized" | "cancelled";
}

const minutesFromNow = (minutes: number): Date => new Date(Date.now() + minutes * MINUTE);

/**
 * Stores a tournament as its publication leaves it, with a window that may have begun already. The platform would refuse such a
 * window, and no test can wait for one.
 */
export async function storeTournament({
  name,
  startsIn = -60,
  endsIn = 60,
  state,
}: TournamentSettings): Promise<string> {
  await using database = await openDatabase();
  const id = randomUUID();
  const [startsAt, endsAt] = [minutesFromNow(startsIn), minutesFromNow(endsIn)];
  const gameIds = ["yarn-chase", "button-pairs"];
  await database
    .insertInto("platform.tournament")
    .values({
      id,
      definition: JSON.stringify({
        name: { en: name },
        description: { en: "Two games and one long scarf." },
        picture: null,
        kind: "free",
        gameIds,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        entryBeads: 100,
      }),
      kind: "free",
      entry_beads: 100,
      starts_at: startsAt,
      ends_at: endsAt,
      state: state ?? "open",
      cancel_reason: state === "cancelled" ? "administrator" : null,
      closed_at: state === undefined ? null : endsAt,
      accepted_at: startsAt,
    })
    .execute();
  await database
    .insertInto("platform.tournament_game")
    .values(gameIds.map((game_id, index) => ({ tournament_id: id, game_id, position: index + 1 })))
    .execute();
  return id;
}

async function createAccount(database: Database): Promise<{ id: string; nickname: string }> {
  const id = randomUUID();
  const nickname = `MossyOtter${randomInt(1000, 10_000)}${randomInt(1000, 10_000)}`;
  const email = `rival-${id}@example.com`;
  await database
    .insertInto("platform.account")
    .values({
      id,
      email,
      email_key: email,
      nickname,
      nickname_key: nickname.toLowerCase(),
      password_hash: "nobody signs in",
      registered_at: new Date(),
    })
    .execute();
  return { id, nickname };
}

interface Rival {
  /** What the valid attempts reached. */
  readonly performances: readonly number[];
  /** The final place, for a finalized tournament. */
  readonly result?: { readonly place: number; readonly prize: number };
}

/** Lets somebody else take part, and returns the nickname and the account. */
export async function addRival(tournamentId: string, { performances, result }: Rival) {
  await using database = await openDatabase();
  const account = await createAccount(database);
  const entry = { tournament_id: tournamentId, account_id: account.id };
  await database
    .insertInto("platform.tournament_entry")
    .values({
      ...entry,
      id: randomUUID(),
      paid_beads: 100,
      entered_at: minutesFromNow(-50),
      operation_key: randomUUID(),
    })
    .execute();
  if (performances.length > 0) {
    await database
      .insertInto("platform.tournament_attempt")
      .values(
        performances.map((performance) => ({
          ...entry,
          game_session_id: randomUUID(),
          game_id: "yarn-chase",
          charged_at: minutesFromNow(-40),
          performance,
        })),
      )
      .execute();
  }
  if (result !== undefined) {
    await database
      .insertInto("platform.tournament_result")
      .values({
        ...entry,
        place: result.place,
        score: performances.reduce((sum, one) => sum + one, 0),
        attempts: performances.length,
        prize_beads: result.prize,
      })
      .execute();
  }
  return account;
}

/** Leaves an attempt open, for which the end of the tournament waits. */
export async function openAttempt(tournamentId: string, accountId: string): Promise<void> {
  await using database = await openDatabase();
  const chargedAt = minutesFromNow(-2);
  await database
    .insertInto("platform.game_session")
    .values({
      id: randomUUID(),
      account_id: accountId,
      start_key: randomUUID(),
      requested: JSON.stringify({ gameId: "yarn-chase", stake: 10, tournamentId }),
      tournament_id: tournamentId,
      game_id: "yarn-chase",
      definition_version: 1,
      module_id: "yarn-chase",
      module_major: 1,
      max_score: 1000,
      min_duration_seconds: 0,
      stake: 10,
      state: "active",
      charged_at: chargedAt,
      started_at: chargedAt,
      instance_id: randomUUID(),
      module_version: "1.0.0",
      lease_until: minutesFromNow(10),
    })
    .execute();
}

/** Nobody may enter before five paid sessions. */
export async function storeSessionsForEntry(email: string): Promise<void> {
  for (const minute of [1, 2, 3, 4, 5]) {
    // oxlint-disable-next-line no-await-in-loop -- each one opens the database for itself
    await storePastSession(email, { chargedAt: minutesFromNow(-10 * minute) });
  }
}

/** Another price, as a new version of the document would bring it. */
export async function changePrice(
  tournamentId: string,
  entryBeads: Tournament["entryBeads"],
): Promise<void> {
  await using database = await openDatabase();
  await database
    .updateTable("platform.tournament")
    .set({ entry_beads: entryBeads })
    .where("id", "=", tournamentId)
    .execute();
}

/** Nothing of a tournament can be deleted, so each one moves out of every list. */
export async function forgetTournaments(): Promise<void> {
  await using database = await openDatabase();
  await database
    .updateTable("platform.game_session")
    .set({
      state: "refunded",
      ended_at: new Date(),
      refund_reason: "lease_expired",
      refund_amount: 10,
    })
    .where("tournament_id", "is not", null)
    .where("state", "=", "active")
    .execute();
  const end = new Date(Date.now() - FORGOTTEN_MS);
  await database
    .updateTable("platform.tournament")
    .set({
      state: "cancelled",
      cancel_reason: "administrator",
      closed_at: end,
      starts_at: new Date(end.getTime() - MINUTE),
      ends_at: end,
    })
    .execute();
}

/** What the deletion of an account leaves behind. */
export async function closeAccount(accountId: string): Promise<void> {
  await using database = await openDatabase();
  await database
    .updateTable("platform.account")
    .set({
      email: null,
      email_key: null,
      nickname: null,
      nickname_key: null,
      password_hash: null,
      registered_at: null,
      closed_at: new Date(),
    })
    .where("id", "=", accountId)
    .execute();
}
