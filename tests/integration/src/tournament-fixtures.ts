import { randomUUID } from "node:crypto";

import { publishDefinition, requirePartOpen } from "@knit-arcade/api/administration";
import { hasOpenSessions, settledSessionCount } from "@knit-arcade/api/game-sessions";
import { createPlayerProfile } from "@knit-arcade/api/player-profile";
import { DEFAULT_ITEMS, itemsById, ownedItems, ownsItem, presentItem } from "@knit-arcade/api/shop";
import {
  attempts,
  createTournamentKind,
  createTournaments,
  type TournamentsOptions,
  tournamentsParticipant,
} from "@knit-arcade/api/tournaments";
import {
  errorEnvelopeSchema,
  type TournamentDocument,
  type TournamentEntry,
  tournamentEntrySchema,
  tournamentFinalizedSchema,
  tournamentListSchema,
  tournamentSchema,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import { eraseAccount } from "./accounts.ts";
import { describeSettledRow } from "./game-sessions/charge.ts";
import { SECOND, startSessions } from "./game-sessions/fixture.ts";
import { describeSettlement } from "./game-sessions/test-database.ts";

export const HOUR = 3600 * SECOND;
/** The two games of the example in the economy. */
export const METEOR = "meteor-rush";
export const MEMORY = "memory-grid";
const ORIGINS = {
  mediaUrl: "https://assets.example/media",
  webOrigin: "https://knit-arcade.example",
};
const ADMINISTRATOR = { administratorId: randomUUID(), name: "Mara" };

/** A tournament of one hour that begins a minute later. */
export function describeTournament(
  now: Date,
  change: Partial<TournamentDocument> = {},
): TournamentDocument {
  const start = now.getTime() + 60 * SECOND;
  return {
    name: { en: "Winter Weekend" },
    description: null,
    picture: null,
    kind: "free",
    gameIds: [METEOR, MEMORY],
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + HOUR).toISOString(),
    entryBeads: 100,
    ...change,
  };
}

/** What came out of an entry: its answer, or the code of the refusal with its details. */
interface EntryAnswer {
  readonly status: number;
  readonly isRepetition: boolean;
  readonly entry?: TournamentEntry;
  readonly code?: string;
  readonly details?: unknown;
}

interface AttemptSettings {
  readonly gameId?: string;
  readonly stake?: number;
  readonly outcome?: string;
}

/** Without a copy, every reader gets the present standings. */
const noCopies = {
  get: () => Promise.resolve(null),
  set: () => Promise.resolve("OK" as const),
};

/** Tournaments with real sessions, accounts, wallet, catalog and events, and a clock that only the test moves. */
export async function startTournaments({
  valkey = noCopies,
  change = {},
}: {
  readonly valkey?: TournamentsOptions["valkey"];
  readonly change?: Partial<TournamentsOptions>;
} = {}) {
  let options: TournamentsOptions | undefined;
  let kind: ReturnType<typeof createTournamentKind> | undefined;
  const platform = await startSessions({
    join: (parts, catalog) => {
      const { publicPlayers } = createPlayerProfile({
        ...parts,
        items: {
          defaults: DEFAULT_ITEMS,
          byId: itemsById,
          owned: ownedItems,
          owns: ownsItem,
          present: (item, locale) => presentItem(item, ORIGINS, locale),
        },
        gameTitles: catalog.gameTitles,
        runningSeason: () => Promise.resolve({ id: "2027-01", name: null }),
        levelOf: () => Promise.resolve(1),
        highestTiers: () => Promise.resolve([]),
      });
      options = {
        ...parts,
        valkey,
        mediaUrl: ORIGINS.mediaUrl,
        gameTitles: catalog.gameTitles,
        publicPlayers,
        sessions: { settledSessionCount, hasOpenSessions },
        requirePartOpen,
        publish: parts.outbox.publish,
        wake: parts.outbox.wake,
        ...change,
      };
      kind = createTournamentKind({
        clock: parts.clock,
        publishedGames: (tx) => catalog.publishedGames(tx),
      });
      return {
        guard: attempts.guard,
        participants: [attempts.participant],
        routes: createTournaments(options).routes,
      };
    },
  });
  if (options === undefined || kind === undefined) throw new Error("There are no tournaments");
  const tournamentKind = kind;
  const module = createTournaments(options);
  const { database, clock, request, run, createPlayerWith } = platform;
  await platform.publishGame(MEMORY);

  const publish = (id: string, version: number, document: object | null, pool = database) =>
    publishDefinition(
      { database: pool, clock },
      {
        kind: tournamentKind,
        id,
        version,
        document: document === null ? null : JSON.parse(JSON.stringify(document)),
        actor: null,
      },
    );

  const schedule = async (settings: Partial<TournamentDocument> = {}): Promise<string> => {
    const id = randomUUID();
    const result = await publish(id, 1, describeTournament(clock(), settings));
    if (result.status !== "accepted") throw new Error(JSON.stringify(result));
    return id;
  };

  const enter = async (
    player: string | undefined,
    id: string,
    { key = randomUUID(), price = 100 }: { readonly key?: string; readonly price?: number } = {},
  ): Promise<EntryAnswer> => {
    const { status, headers, body } = await request("POST", `/v1/tournaments/${id}/entry`, {
      key,
      body: { confirmedEntryBeads: price },
      ...(player !== undefined && { player }),
    });
    const isRepetition = headers.get("idempotent-replay") === "true";
    if (status < 300) {
      return { status, isRepetition, entry: tournamentEntrySchema.strict().parse(body) };
    }
    const { code, details } = errorEnvelopeSchema.parse(body).error;
    return { status, isRepetition, code, ...(details !== undefined && { details }) };
  };

  /** A player with this balance who has settled so many paid sessions, by default enough for an entry. */
  const createEligible = async (beads = 1000, sessions = 5): Promise<string> => {
    const player = await createPlayerWith(beads);
    if (sessions > 0) await insertSessions(database, player, { count: sessions, now: clock() });
    return player;
  };

  /** Starts an attempt and lets the Game Server confirm it. */
  const begin = async (
    player: string,
    tournamentId: string,
    { gameId = METEOR, stake = 10 }: AttemptSettings = {},
  ) => {
    const { session } = await platform.start(player, { gameId, stake, tournamentId });
    const server = platform.createServer(session.id);
    await server.start();
    return { id: session.id, server };
  };

  const play = async (
    player: string,
    tournamentId: string,
    performance: number,
    { outcome = "defeated", ...settings }: AttemptSettings = {},
  ): Promise<string> => {
    const { id, server } = await begin(player, tournamentId, settings);
    const { status, body } = await server.result({ performance, outcome });
    if (status !== 200) throw new Error(JSON.stringify(body));
    return id;
  };

  const readPage = async (id: string, player?: string, query = "") => {
    const { body } = await request("GET", `/v1/tournaments/${id}${query}`, {
      ...(player !== undefined && { player }),
    });
    return tournamentSchema.strict().parse(body);
  };

  return {
    ...platform,
    module,
    tournamentOptions: options,
    kind: tournamentKind,
    publish,
    /** Publishes a tournament that begins later, and returns its identifier. */
    schedule,
    /** The same, and lets the time pass until it runs. */
    open: async (settings: Partial<TournamentDocument> = {}): Promise<string> => {
      const id = await schedule(settings);
      clock.moveBy(60 * SECOND);
      return id;
    },
    enter,
    createEligible,
    /** Players who have paid the entry. */
    createEntrants: async (id: string, count: number, price = 100): Promise<string[]> => {
      const players: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const player = await createEligible();
        const { status, code } = await enter(player, id, { price });
        if (status !== 201) throw new Error(`The entry was refused: ${code}`);
        players.push(player);
        clock.moveBy(1);
      }
      return players;
    },
    begin,
    play,
    /** The end of the window, as everybody sees it. */
    moveToEnd: async (id: string, laterMs = 0): Promise<void> => {
      const { endsAt } = await readPage(id);
      clock.moveTo(new Date(Date.parse(endsAt) + laterMs));
    },
    readPage,
    /** The places as players and scores, in their order. */
    readPlaces: async (id: string, player?: string) => {
      const { standings } = await readPage(id, player);
      return standings?.places.map(({ player: shown, score }) => [shown?.nickname ?? null, score]);
    },
    readList: async (query: string, player?: string) => {
      const { body } = await request("GET", `/v1/tournaments?${query}`, {
        ...(player !== undefined && { player }),
      });
      return tournamentListSchema.strict().parse(body);
    },
    cancelTournament: (tournamentId: string, pool?: Database) =>
      run(
        (tx) =>
          module.cancelTournament(tx, {
            tournamentId,
            reason: "The wrong game",
            actor: ADMINISTRATOR,
          }),
        pool,
      ),
    /** The beads that a tournament holds. */
    readPool: async (id: string): Promise<number> => {
      const row = await database
        .selectFrom("platform.ledger_escrow")
        .select("beads")
        .where("tournament_id", "=", id)
        .executeTakeFirst();
      return Number(row?.beads ?? 0);
    },
    /** Every movement of the pool after the entries. */
    readPayouts: async (id: string) => {
      const { rows } = await sql<{ kind: string; accountId: string | null; amount: number }>`
        select recorded.kind, posting.account_id as "accountId", posting.amount::int as amount
        from platform.ledger_transaction as recorded
        join platform.ledger_posting as posting on posting.transaction_id = recorded.id
        where recorded.reference_id = ${id} and recorded.kind <> 'tournament_entry'
          and posting.side <> 'escrow'
        order by posting.amount desc, posting.account_id`.execute(database);
      return rows;
    },
    readResults: (id: string) =>
      database
        .selectFrom("platform.tournament_result")
        .select(["account_id as accountId", "place", "score", "attempts", "prize_beads as prize"])
        .where("tournament_id", "=", id)
        .orderBy("place")
        .execute(),
    /** What the platform reported about the end of a tournament. */
    readReports: async (id: string) => {
      const rows = await database
        .selectFrom("platform.outbox_event")
        .select(["occurred_at as occurredAt", "account_id as accountId", "payload"])
        .where("name", "=", "tournament.finalized")
        .where(sql<boolean>`payload ->> 'tournamentId' = ${id}`)
        .execute();
      return rows.map(({ payload, ...envelope }) =>
        Object.assign(envelope, { payload: tournamentFinalizedSchema.parse(payload) }),
      );
    },
    nicknameOf: (accountId: string): string => `purl-${accountId.slice(-12)}`,
    unblock: async (accountId: string): Promise<void> => {
      await database
        .updateTable("platform.account_block")
        .set({ ends_at: clock() })
        .where("account_id", "=", accountId)
        .execute();
    },
    deleteAccount: (accountId: string): Promise<void> =>
      run(async (tx: Transaction) => {
        await platform.accounts.lockAccount(tx, accountId);
        await platform.wallet.walletParticipant.closeAccount(tx, accountId);
        await tournamentsParticipant.closeAccount(tx, accountId);
        await eraseAccount(tx, accountId, clock());
      }),
    /** Holds the lock of a tournament in a transaction of somebody else, until the test lets it go. */
    holdTournament: (id: string, lock: "share" | "update" = "update") =>
      platform.hold(sql`select from platform.tournament where id = ${id} for ${sql.raw(lock)}`),
  };
}

export type TestTournaments = Awaited<ReturnType<typeof startTournaments>>;

async function insertSessions(
  database: Database,
  player: string,
  { count, now }: { readonly count: number; readonly now: Date },
): Promise<void> {
  const rows = Array.from({ length: count }, () =>
    describeSettledRow(player, describeSettlement(now, now)),
  );
  await database.insertInto("platform.game_session").values(rows).execute();
}
