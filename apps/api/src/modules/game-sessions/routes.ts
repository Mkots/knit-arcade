import {
  type BoughtContinue,
  buyContinueSchema,
  type CancelledGameSession,
  type EndedGameSessions,
  gameSessionQuerySchema,
  type GameSessionTickets,
  type OpenGameSessions,
  type StartedGameSession,
  startGameSessionSchema,
} from "@knit-arcade/contracts";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { readCursor, writeCursor } from "../../instant-cursor.ts";
import { Refusal } from "../../refusal.ts";
import { readIdempotencyKey, requirePlayer } from "../../requests.ts";
import { cancelSession } from "./cancel.ts";
import { buyContinue } from "./continue.ts";
import type { Dependencies } from "./dependencies.ts";
import {
  describeSessions,
  findOpenSession,
  findOwnSession,
  type PlayedSession,
  readEndedSessions,
} from "./read.ts";
import { refuseClosed, refuseUnknown } from "./sessions.ts";
import { startSession } from "./start.ts";
import { createTickets } from "./tickets.ts";

type ApiContext = Context<ApiEnvironment>;

/** What a browser may do with the paid sessions of its player. See specs/007-game-sessions/contracts/http-api.md. */
export function createSessionRoutes(dependencies: Dependencies): Hono<ApiEnvironment> {
  const { database, accounts } = dependencies;
  const routes = new Hono<ApiEnvironment>();

  const read = async (accountId: string, id: string): Promise<PlayedSession> => {
    const session = await findOwnSession(database, { accountId, id });
    if (session === undefined) throw refuseUnknown();
    return session;
  };
  const describe = async (context: ApiContext, session: PlayedSession) => {
    const [described] = await describeSessions(dependencies, [session], readLocale(context));
    if (described === undefined) throw new Error("A session has no description");
    return described;
  };

  routes.post("/game-sessions", async (context) => {
    const { accountId } = requirePlayer(context);
    const key = readIdempotencyKey(context);
    const requested = await readBody(context, startGameSessionSchema);
    const { id, replayed } = await startSession(dependencies, { accountId, key, requested });
    // Read after the commit, so a repetition gets the session as it is now.
    const session = await read(accountId, id);
    const answer: StartedGameSession = {
      session: await describe(context, session),
      ticket: createTickets(dependencies, session)?.ticket ?? null,
    };
    return context.json(answer, markReplay(context, replayed, 201));
  });

  routes.get("/game-sessions", async (context) => {
    const { accountId } = requirePlayer(context);
    const query = gameSessionQuerySchema.safeParse(context.req.query());
    if (!query.success) throw refuseRequest("The state or the cursor is not valid");
    const locale = readLocale(context);
    if (query.data.state === "open") {
      const open = await findOpenSession(database, accountId);
      const sessions = await describeSessions(dependencies, open ? [open] : [], locale);
      return context.json({ sessions } satisfies OpenGameSessions);
    }
    const { cursor } = query.data;
    const after = cursor === undefined ? undefined : readCursor(cursor);
    if (cursor !== undefined && after === undefined) throw refuseRequest("The cursor is not valid");
    const { sessions, next } = await readEndedSessions(database, accountId, after);
    return context.json({
      sessions: await describeSessions(dependencies, sessions, locale),
      nextCursor: next === undefined ? null : writeCursor(next),
    } satisfies EndedGameSessions);
  });

  routes.get("/game-sessions/:id", async (context) => {
    const { accountId } = requirePlayer(context);
    const session = await read(accountId, readId(context));
    return context.json(await describe(context, session));
  });

  routes.post("/game-sessions/:id/ticket", async (context) => {
    const { accountId } = requirePlayer(context);
    const id = readId(context);
    await database.transaction().execute((tx) => accounts.requireActiveAccount(tx, accountId));
    const tickets = createTickets(dependencies, await read(accountId, id));
    if (tickets === undefined) throw refuseClosed();
    return context.json(tickets satisfies GameSessionTickets);
  });

  routes.post("/game-sessions/:id/continues", async (context) => {
    const { accountId } = requirePlayer(context);
    const id = readId(context);
    const key = readIdempotencyKey(context);
    const { number } = await readBody(context, buyContinueSchema);
    const { replayed } = await buyContinue(dependencies, { accountId, id, key, number });
    const session = await read(accountId, id);
    const answer: BoughtContinue = {
      session: await describe(context, session),
      continueTicket: createTickets(dependencies, session)?.continueTicket ?? null,
    };
    return context.json(answer, markReplay(context, replayed, 201));
  });

  routes.post("/game-sessions/:id/cancel", async (context) => {
    const { accountId } = requirePlayer(context);
    const id = readId(context);
    const key = readIdempotencyKey(context);
    const { replayed } = await cancelSession(dependencies, { accountId, id, key });
    const session = await describe(context, await read(accountId, id));
    markReplay(context, replayed, 200);
    return context.json({ session } satisfies CancelledGameSession);
  });

  return routes;
}

/** A repetition says so, and has created nothing. */
function markReplay<Status extends 200 | 201>(
  context: ApiContext,
  replayed: boolean,
  first: Status,
): Status | 200 {
  if (!replayed) return first;
  context.header("idempotent-replay", "true");
  return 200;
}

function readId(context: ApiContext): string {
  const id = z.uuid().safeParse(context.req.param("id"));
  if (!id.success) throw refuseUnknown();
  return id.data.toLowerCase();
}

function readLocale(context: ApiContext): string {
  return context.req.query("locale") ?? "en";
}

async function readBody<Schema extends z.ZodType>(
  context: ApiContext,
  schema: Schema,
): Promise<z.output<Schema>> {
  const body: unknown = await context.req.json().catch(() => undefined);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw refuseRequest("The body does not have the form of the contract");
  return parsed.data;
}

function refuseRequest(message: string): Refusal {
  return new Refusal(400, "invalid_request", message);
}
