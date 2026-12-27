import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

const nameSchema = z.record(z.string(), z.string());

/** Which of these tournaments are scheduled or running, for links that lead to them. */
export async function openTournaments(
  tx: Database,
  tournamentIds: readonly string[],
  now: Date,
): Promise<ReadonlySet<string>> {
  if (tournamentIds.length === 0) return new Set();
  const rows = await tx
    .selectFrom("platform.tournament")
    .select("id")
    .where("id", "in", tournamentIds)
    .where("state", "=", "open")
    .where("ends_at", ">", now)
    .execute();
  return new Set(rows.map(({ id }) => id));
}

/** The names in every language, also of ended tournaments. An unknown one is missing. */
export async function tournamentNames(
  tx: Database,
  tournamentIds: readonly string[],
): Promise<ReadonlyMap<string, Readonly<Record<string, string>>>> {
  if (tournamentIds.length === 0) return new Map();
  const rows = await tx
    .selectFrom("platform.tournament")
    .select(["id", sql`definition -> 'name'`.as("name")])
    .where("id", "in", tournamentIds)
    .execute();
  return new Map(rows.map(({ id, name }) => [id, nameSchema.parse(name)]));
}

/** Whether a tournament that ended until this instant is neither finalized nor cancelled. The closing of a season waits for it. */
export async function hasOpenTournaments(
  tx: Database,
  { endedUntil }: { readonly endedUntil: Date },
): Promise<boolean> {
  const row = await tx
    .selectFrom("platform.tournament")
    .select("id")
    .where("state", "in", ["open", "closing"])
    .where("ends_at", "<=", endedUntil)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}
