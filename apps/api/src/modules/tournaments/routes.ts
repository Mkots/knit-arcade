import {
  type Tournament,
  type TournamentEntry,
  tournamentEntryRequestSchema,
  type TournamentList,
  tournamentQuerySchema,
} from "@knit-arcade/contracts";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { readCursor, writeCursor } from "../../instant-cursor.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, readLocale, requirePlayer } from "../../requests.ts";
import type { TournamentsOptions } from "./dependencies.ts";
import { enterTournament, notFound } from "./enter.ts";
import { type Reader, readTournaments } from "./read-list.ts";
import { readTournamentPage } from "./read-page.ts";
import type { ReadStandings } from "./standings.ts";

const idSchema = z.uuid().toLowerCase();

/** What everybody may ask about tournaments, and the entry of a player. */
export function createTournamentRoutes(
  options: TournamentsOptions,
  readStandings: ReadStandings,
): Hono<ApiEnvironment> {
  const { database } = options;
  const routes = new Hono<ApiEnvironment>();

  routes.get("/tournaments", async (context) => {
    const parsed = tournamentQuerySchema.safeParse(context.req.query());
    if (!parsed.success) throw refuseRequest("The state, the game or the limit is not valid");
    const { cursor, ...query } = parsed.data;
    const after = cursor === undefined ? undefined : readCursor(cursor);
    if (cursor !== undefined && after === undefined) throw refuseRequest("The cursor is not valid");
    const reader = describeReader(context);
    const { tournaments, next } = await database
      .transaction()
      .execute((tx) => readTournaments(tx, options, { query, after, reader }));
    const nextCursor = next === undefined ? null : writeCursor(next);
    return context.json({ tournaments: [...tournaments], nextCursor } satisfies TournamentList);
  });

  routes.get("/tournaments/:id", async (context) => {
    const page = await readTournamentPage(options, readStandings, {
      tournamentId: readId(context),
      reader: describeReader(context),
    });
    if (page === undefined) throw notFound();
    return context.json(page satisfies Tournament);
  });

  routes.post("/tournaments/:id/entry", async (context) => {
    const { accountId } = requirePlayer(context);
    const operationKey = readIdempotencyKey(context);
    const json: unknown = await context.req.json().catch(() => undefined);
    const body = tournamentEntryRequestSchema.safeParse(json);
    if (!body.success) throw refuseRequest("The confirmed price is needed");
    const order = {
      accountId,
      tournamentId: readId(context),
      operationKey,
      confirmedBeads: body.data.confirmedEntryBeads,
    };
    const { replayed, ...entry } = await database
      .transaction()
      .execute((tx) => enterTournament(tx, options, order));
    if (replayed) context.header("idempotent-replay", "true");
    return context.json(entry satisfies TournamentEntry, replayed ? 200 : 201);
  });

  return routes;
}

const refuseRequest = (message: string): Refusal => new Refusal(400, "invalid_request", message);

/** Whatever is no identifier leads to no tournament. */
function readId(context: Context<ApiEnvironment>): string {
  const id = idSchema.safeParse(context.req.param("id"));
  if (!id.success) throw notFound();
  return id.data;
}

const describeReader = (context: Context<ApiEnvironment>): Reader => ({
  accountId: context.get("player")?.accountId,
  locale: readLocale(context),
});
