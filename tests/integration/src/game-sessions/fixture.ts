import { randomUUID } from "node:crypto";
import { once } from "node:events";

import { serve } from "@hono/node-server";
import { requirePartOpen } from "@knit-arcade/api/administration";
import {
  createGameSessions,
  type GameSessionsOptions,
  type SettlementParticipant,
} from "@knit-arcade/api/game-sessions";
import { createInternalApp } from "@knit-arcade/api/internal-server";
import {
  type ArcadePart,
  gameSessionSchema,
  startedGameSessionSchema,
  type StartGameSession,
} from "@knit-arcade/contracts";
import { createTicketKeys, ticketPrivateKeySchema } from "@knit-arcade/game-tickets";
import { type RawBuilder, sql } from "kysely";
import { z } from "zod";

import { readCode } from "../identity/start-identity.ts";
import { noOperations } from "../platform-stand-ins.ts";
import { type Neighbours, startWallet, type WalletSettings } from "../wallet/fixture.ts";
import { createCatalog, GAME_ID } from "./catalog.ts";
import {
  createParticipants,
  createStandInTables,
  createTournament,
  guard,
  readGrants,
} from "./stand-ins.ts";

export const SECOND = 1000;
const CREDENTIAL = "credential-of-the-game-server-in-tests";

type ReportKind = "start" | "lease" | "result" | "failure";

interface Answer {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;
}

type Catalog = ReturnType<typeof createCatalog>["catalog"];

/** A real module that takes part in starts and settlements, in place of the stand-ins. */
interface JoinedModule extends Pick<GameSessionsOptions, "guard" | "participants"> {
  readonly routes: ReturnType<NonNullable<WalletSettings["addRoutes"]>>;
}

interface SessionSettings extends Pick<WalletSettings, "addRoutes"> {
  /** A real participant that takes the place of the stand-in with its name. */
  readonly createParticipant?: (neighbours: Neighbours) => SettlementParticipant;
  readonly join?: (parts: Neighbours, catalog: Catalog) => JoinedModule;
}

/**
 * The platform with paid sessions: real accounts, wallet, catalog and events, and stand-ins for the features that take part in a
 * start or a settlement.
 */
export async function startSessions({ createParticipant, addRoutes, join }: SessionSettings = {}) {
  await using stack = new AsyncDisposableStack();
  const granting = createParticipants(() => platform.wallet);
  const { privateKey, publicKey } = createTicketKeys();
  let games: ReturnType<typeof createCatalog> | undefined;
  let options: GameSessionsOptions | undefined;
  let sessions: ReturnType<typeof createGameSessions> | undefined;

  const platform = await startWallet({
    addRoutes: (parts) => {
      games = createCatalog(parts.database, parts.clock);
      const participant = createParticipant?.(parts);
      const joined = join?.(parts, games.catalog);
      options = {
        ...parts,
        catalog: games.catalog,
        guard: joined?.guard ?? guard,
        participants:
          joined?.participants ??
          granting.participants.map((standIn) =>
            standIn.name === participant?.name ? participant : standIn,
          ),
        requirePartOpen,
        publish: parts.outbox.publish,
        wake: parts.outbox.wake,
        ticketKey: { privateKey: ticketPrivateKeySchema.parse(privateKey), keyId: "first" },
        gameServerCredential: CREDENTIAL,
      };
      sessions = createGameSessions(options);
      if (joined !== undefined) sessions.routes.route("/", joined.routes);
      if (addRoutes !== undefined) sessions.routes.route("/", addRoutes(parts));
      return sessions.routes;
    },
  });
  stack.use(platform);
  if (sessions === undefined || options === undefined || games === undefined)
    throw new Error("There are no sessions");
  const { sweep, reportRoutes, sessionsForAdmin } = sessions;
  const { database, clock, logger, reportError, request, createPlayerWith } = platform;
  await createStandInTables(database);
  const { publishGame, prepare } = games;
  await prepare();

  const internal = createInternalApp({
    database,
    logger,
    clock,
    reportError,
    reportRoutes,
    kinds: [],
    operations: noOperations,
    proofKeys: new Map(),
  });

  const report = async (
    id: string,
    kind: ReportKind,
    body: object | string,
    credential = CREDENTIAL,
  ): Promise<Answer> => {
    const response = await internal.request(`/internal/v1/game-sessions/${id}/${kind}`, {
      method: "POST",
      headers: { authorization: `Bearer ${credential}` },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return {
      status: response.status,
      headers: response.headers,
      body: await response.json(),
    };
  };

  /** Asks for a start and returns the answer, whatever it is. */
  const ask = (
    player: string,
    change: Partial<Extract<StartGameSession, { stake: number }>> | object = {},
    key: string = randomUUID(),
  ): Promise<Answer> => {
    const body =
      "extraAttemptOf" in change
        ? change
        : { gameId: GAME_ID, stake: 50, tournamentId: null, ...change };
    return request("POST", "/v1/game-sessions", { player, key, body });
  };

  /** Starts a session that has to be accepted. */
  const start = async (player: string, change: object = {}) => {
    const answer = await ask(player, change);
    if (answer.status !== 201) throw new Error(`The start was refused: ${readCode(answer)}`);
    return startedGameSessionSchema.parse(answer.body);
  };

  const readSession = async (player: string, id: string) => {
    const { body } = await request("GET", `/v1/game-sessions/${id}`, { player });
    return gameSessionSchema.parse(body);
  };

  const hold = async (lock: RawBuilder<unknown>) => {
    const isHeld = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const holding = platform.run(async (tx) => {
      await lock.execute(tx);
      isHeld.resolve();
      await release.promise;
    }, platform.connect());
    await Promise.race([isHeld.promise, holding]);
    return async () => {
      release.resolve();
      await holding;
    };
  };

  const switchTo = async (state: "open" | "closed", part: ArcadePart): Promise<void> => {
    const values = {
      open: state === "open",
      changed_at: clock(),
      administrator_id: randomUUID(),
      reason: "Switched by a test",
    };
    await database
      .insertInto("platform.part_switch")
      .values({ part, ...values })
      .onConflict((conflict) => conflict.column("part").doUpdateSet(values))
      .execute();
  };

  const owned = stack.move();
  return {
    ...platform,
    options,
    sweep,
    credential: CREDENTIAL,
    /** Answers the Game Server on an address of its own, as the internal listener does. */
    listen: async () => {
      const listener = serve({ fetch: internal.fetch, hostname: "127.0.0.1", port: 0 });
      await once(listener, "listening");
      const { port } = z.object({ port: z.number() }).parse(listener.address());
      return {
        url: `http://127.0.0.1:${port}`,
        [Symbol.asyncDispose]: () =>
          new Promise<void>((resolve) => {
            listener.close(() => resolve());
          }),
      };
    },
    ticketKeys: JSON.stringify({ first: publicKey }),
    calls: granting.calls,
    failAt: granting.failAt,
    /** As the switch of an administrator does. */
    switchTo,
    switchPaidSessions: (state: "open" | "closed") => switchTo(state, "paid_sessions"),
    sessionsForAdmin,
    publishGame,
    hideGame: () => publishGame(GAME_ID, { state: "hidden" }),
    showGame: () => publishGame(GAME_ID),
    createTournament: (settings: { endsAt: Date; entries: string[]; gameIds?: string[] }) =>
      createTournament(database, { gameIds: [GAME_ID], ...settings }),
    readGrants: (id: string) => readGrants(database, id),
    report,
    ask,
    start,
    readSession,
    /** A player with 1000 beads whose session was charged and not started yet. */
    startCharged: async (change: object = {}, beads = 1000) => {
      const player = await createPlayerWith(beads);
      const { session } = await start(player, change);
      return { player, id: session.id };
    },
    /** A player whose game is running on an instance of the Game Server. */
    startPlaying: async (change: object = {}, beads = 1000) => {
      const player = await createPlayerWith(beads);
      const { session } = await start(player, change);
      const server = createServerOf(report, session.id);
      const answer = await server.start();
      if (answer.status !== 200) throw new Error("The start was not confirmed");
      return { player, id: session.id, server };
    },
    /** The reports that an instance of the Game Server sends about one session. */
    createServer: (id: string) => createServerOf(report, id),
    /** The kinds of all refused reports that were recorded. */
    readRefused: async (id: string) => {
      const rows = await database
        .selectFrom("platform.game_session_report")
        .select(["kind", "code"])
        .where("session_id", "=", id)
        .orderBy("received_at")
        .orderBy("id")
        .execute();
      return rows.map(({ kind, code }) => `${kind}: ${code}`);
    },
    /** The names of the events about a session, in their order. */
    readEvents: async (id: string) => {
      const { rows } = await sql<{ name: string; occurredAt: Date; payload: unknown }>`
        select name, occurred_at as "occurredAt", payload from platform.outbox_event
        where payload ->> 'gameSessionId' = ${id} order by position`.execute(database);
      return rows;
    },
    cancel: (player: string, id: string, key: string = randomUUID()) =>
      request("POST", `/v1/game-sessions/${id}/cancel`, { player, key }),
    buyContinue: (player: string, id: string, number: number, key: string = randomUUID()) =>
      request("POST", `/v1/game-sessions/${id}/continues`, { player, key, body: { number } }),
    hold,
    /** Each holds a lock in a transaction of somebody else, until the test calls what it returns. */
    holdSession: (id: string) =>
      hold(sql`select from platform.game_session where id = ${id} for update`),
    holdAccount: (id: string) =>
      hold(sql`select from platform.account where id = ${id} for update`),
    holdStarts: () =>
      hold(sql`select pg_advisory_xact_lock(hashtextextended('game-sessions:start', 0))`),
    /** Lets the clock run while the platform works, as the interval of the sweeper does. */
    passTime: async (milliseconds: number) => {
      const end = clock().getTime() + milliseconds;
      while (clock().getTime() < end) {
        clock.moveBy(Math.min(10 * SECOND, end - clock().getTime()));
        await sweep();
      }
    },
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export type TestSessions = Awaited<ReturnType<typeof startSessions>>;

const RESULT = {
  outcome: "defeated",
  score: 1728,
  performance: 720,
  continuesApplied: 0,
  durationMs: 84_200,
  metrics: { stars: 14 },
};

/** What one instance of the Game Server sends about a session. */
function createServerOf(
  report: (id: string, kind: ReportKind, body: object) => Promise<Answer>,
  id: string,
) {
  const instanceId = randomUUID();
  let sequence = 0;
  const lease = (change: object = {}) => {
    sequence += 1;
    const body = { instanceId, sequence, phase: "running", continuesApplied: 0, ...change };
    return report(id, "lease", body);
  };
  return {
    instanceId,
    start: () => report(id, "start", { instanceId, moduleVersion: "1.4.2" }),
    lease,
    askForOffer: (number: 1 | 2, change: object = {}) =>
      lease({
        phase: "awaiting_continue",
        continuesApplied: number - 1,
        offer: { number },
        ...change,
      }),
    result: (change: object = {}, resultId: string = randomUUID()) =>
      report(id, "result", { instanceId, resultId, ...RESULT, ...change }),
    failure: (reason = "module_crash") => report(id, "failure", { instanceId, reason }),
  };
}
