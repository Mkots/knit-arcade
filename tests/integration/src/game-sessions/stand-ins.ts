import { randomUUIDv7 } from "node:crypto";

import type {
  SessionStartGuard,
  SettledSession,
  SettlementParticipant,
} from "@knit-arcade/api/game-sessions";
import type { WalletFunctions } from "@knit-arcade/api/wallet";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

/** Tables for features that take part in sessions and do not exist yet: tournaments, loyalty and progression. */
export async function createStandInTables(database: Database): Promise<void> {
  await sql`
    create table public.test_tournament (
      id uuid primary key, ends_at timestamptz not null, game_ids text[] not null, entries uuid[] not null
    )`.execute(database);
  await sql`
    create table public.test_grant (
      session_id uuid not null, name text not null, amount integer not null, primary key (session_id, name)
    )`.execute(database);
}

interface TournamentSettings {
  readonly endsAt: Date;
  readonly entries: readonly string[];
  readonly gameIds: readonly string[];
}

export async function createTournament(
  database: Database,
  { endsAt, entries, gameIds }: TournamentSettings,
): Promise<string> {
  const id = randomUUIDv7();
  await sql`
    insert into public.test_tournament
    values (${id}, ${endsAt}, ${gameIds}::text[], ${entries}::uuid[])`.execute(database);
  return id;
}

const heldSchema = z.object({ endsAt: z.date() });

/** Behaves as the tournaments will: an entry, a list of games, an end, and a lock that waits for the closing. */
export const guard: SessionStartGuard = {
  hold: async (tx, { accountId, tournamentId, gameId }) => {
    const { rows } = await sql<{ endsAt: Date; gameIds: string[]; entries: string[] }>`
      select ends_at as "endsAt", game_ids as "gameIds", entries from public.test_tournament
      where id = ${tournamentId} for share`.execute(tx);
    const [row] = rows;
    if (row === undefined) return { status: "refused", reason: "not_running" };
    if (!row.entries.includes(accountId)) return { status: "refused", reason: "not_entered" };
    if (!row.gameIds.includes(gameId)) return { status: "refused", reason: "game_not_included" };
    return { status: "held", held: { endsAt: row.endsAt } };
  },
  check: (held, chargedAt) => chargedAt < heldSchema.parse(held).endsAt,
};

type Name = SettlementParticipant["name"];

interface Participants {
  readonly participants: readonly SettlementParticipant[];
  /** What the participants got, in their order. */
  readonly calls: readonly { readonly name: Name; readonly session: SettledSession }[];
  /** Lets this participant fail after it has written something, until it is called with nothing. */
  readonly failAt: (name?: Name) => void;
}

/** Grants what the real ones will grant, each in the transaction of the settlement. */
export function createParticipants(wallet: () => Pick<WalletFunctions, "post">): Participants {
  const calls: { name: Name; session: SettledSession }[] = [];
  let failing: Name | undefined;

  const grant = async (tx: Transaction, name: Name, session: SettledSession, amount: number) => {
    calls.push({ name, session });
    await sql`
      insert into public.test_grant values (${session.gameSessionId}, ${name}, ${amount})`.execute(
      tx,
    );
    if (failing === name) throw new Error(`The ${name} fails`);
  };
  return {
    calls,
    failAt: (name) => {
      failing = name;
    },
    participants: [
      {
        name: "loyalty",
        settle: async (tx, session) => {
          const { accountId, gameSessionId, spend } = session;
          await grant(tx, "loyalty", session, spend);
          await wallet().post(tx, {
            key: `loyalty:session:${gameSessionId}`,
            kind: "loyalty_session",
            reference: { type: "grant", id: gameSessionId },
            postings: [
              { side: "issuance", currency: "stitches", amount: -spend },
              { side: "player", accountId, currency: "stitches", amount: spend },
            ],
          });
          return { stitches: spend, provisional: true };
        },
      },
      {
        name: "progression",
        settle: async (tx, session) => {
          await grant(tx, "progression", session, session.performance);
          // Each session costs something, so a real one never gives 0 XP.
          return {
            xp: Math.max(1, session.performance),
            boosted: false,
            activeDayXp: 0,
            levels: [],
          };
        },
      },
      {
        name: "tournament",
        settle: async (tx, session) => {
          if (session.tournamentId === null) return null;
          await grant(tx, "tournament", session, session.performance);
          return { performance: session.performance };
        },
      },
    ],
  };
}

/** What is stored as granted for a session. */
export async function readGrants(
  database: Database,
  sessionId: string,
): Promise<Record<string, number>> {
  const { rows } = await sql<{ name: string; amount: number }>`
    select name, amount from public.test_grant where session_id = ${sessionId}
    order by name`.execute(database);
  return Object.fromEntries(rows.map(({ name, amount }) => [name, amount]));
}
