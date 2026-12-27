import type { Database } from "@knit-arcade/database";
import { findBreaches } from "@knit-arcade/integration-tests/invariants";
import { sql } from "kysely";
import { z } from "zod";

const rowsSchema = z.array(
  z.object({
    id: z.string(),
    state: z.string(),
    stakes: z.coerce.number(),
    recorded: z.coerce.number(),
    expected: z.coerce.number(),
  }),
);

/** Every difference between the sessions, the ledger and the balances. Nothing if they agree. */
export async function reconcile(database: Database): Promise<string[]> {
  const accounts = await database.selectFrom("platform.account").select("id").execute();
  const breaches = await findBreaches(
    database,
    accounts.map(({ id }) => id),
  );
  // A refund returns everything, and a settlement leaves what the result says. Until then, only the price is recorded.
  const { rows } = await sql`
    select session.id, session.state, recorded.stakes, recorded.amount as recorded,
      case session.state
        when 'settled' then session.payout - session.spend
        when 'refunded' then 0
        else -session.stake end as expected
    from platform.game_session as session
    left join lateral (
      select count(*) filter (where kind = 'session_stake') as stakes,
        coalesce(sum(posting.amount), 0) as amount
      from platform.ledger_transaction as entry
      join platform.ledger_posting as posting on posting.transaction_id = entry.id
      where entry.reference_id = session.id::text and posting.side = 'player'
        and entry.kind in (
          'session_stake', 'session_continue', 'session_payout', 'session_refund', 'continue_refund'
        )
    ) as recorded on true`.execute(database);
  const sessions = rowsSchema.parse(rows);
  if (sessions.length === 0) breaches.push("There is no session to compare");
  for (const { id, state, stakes, recorded, expected } of sessions) {
    if (stakes === 1 && recorded === expected) continue;
    breaches.push(
      `The session ${id} is ${state} with ${stakes} stakes, and has ${recorded} beads in the ledger instead of ${expected}`,
    );
  }
  return breaches;
}

/** Sessions in the database that are not among those that the players started. */
export async function findUnknownSessions(
  database: Database,
  known: readonly string[],
): Promise<string[]> {
  const ids = new Set(known);
  const sessions = await database.selectFrom("platform.game_session").select("id").execute();
  return sessions.map(({ id }) => id).filter((id) => !ids.has(id));
}
