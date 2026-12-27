import { randomBytes, randomUUID, randomUUIDv7 } from "node:crypto";
import { Writable } from "node:stream";

import { createApp } from "@knit-arcade/api/app";
import { hasOpenSessions } from "@knit-arcade/api/game-sessions";
import { createIdentity, type Identity } from "@knit-arcade/api/identity";
import { createLogger } from "@knit-arcade/api/logger";
import { createOutbox, type Outbox } from "@knit-arcade/api/outbox";
import {
  createWallet,
  createWalletRoutes,
  type LedgerEntry,
  type SubjectNames,
} from "@knit-arcade/api/wallet";
import { type Currency, domainEventPayloads } from "@knit-arcade/contracts";
import { createDatabase, type Database, type Transaction } from "@knit-arcade/database";
import { createClock } from "@knit-arcade/properties";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { sql } from "kysely";
import { expect } from "vitest";

import { describeCharge } from "../game-sessions/charge.ts";

const START = new Date("2027-01-04T18:00:00.000Z");
/** The tests queue more transactions than a pool has connections, and on a busy machine the last of them wait long. */
const PATIENCE_MS = 30_000;
const GATEWAY_KEY = "test-gateway-key-".padEnd(32, "x");

/** The header that stands for the sign-in session of a player. */
const PLAYER_HEADER = "x-test-player";

type Work<Result> = (tx: Transaction) => Promise<Result>;

interface RequestSettings {
  readonly player?: string;
  readonly key?: string;
  readonly body?: object;
}

/** What a module that uses the wallet gets, as from the composition root. */
export interface Neighbours {
  readonly database: Database;
  readonly clock: ReturnType<typeof createClock>;
  readonly logger: ReturnType<typeof createLogger>;
  readonly wallet: ReturnType<typeof createWallet>;
  readonly accounts: Identity["accounts"];
  readonly outbox: Outbox;
  readonly reportError: (error: unknown, id: string) => void;
}

type Routes = ReturnType<typeof createWalletRoutes>;

export interface WalletSettings {
  readonly names?: SubjectNames;
  /** The routes of another module that uses the wallet. */
  readonly addRoutes?: (neighbours: Neighbours) => Routes;
}

/** A platform with its own PostgreSQL and a clock that only the test moves. */
export async function startWallet({ names = {}, addRoutes }: WalletSettings = {}) {
  await using stack = new AsyncDisposableStack();
  const postgres = await startPostgres("wallet");
  stack.defer(async () => {
    await postgres.stop();
  });
  const url = postgres.getConnectionUri();
  await migrate(url);
  const pools: Database[] = [];
  stack.defer(async () => {
    await Promise.all(pools.map((pool) => pool.destroy()));
  });
  const connect = (address = url): Database => {
    const pool = createDatabase({
      url: address,
      onError: () => {},
      connectionTimeoutMs: PATIENCE_MS,
    });
    pools.push(pool);
    return pool;
  };
  const database = connect();
  /** Sees the others wait, also when they have taken every connection of their pool. */
  const observer = connect();
  const clock = createClock(START);
  const lines: string[] = [];
  const reports: { readonly error: unknown; readonly id: string }[] = [];
  const reportError = (error: unknown, id: string) => void reports.push({ error, id });
  const logger = createLogger(
    "debug",
    new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        lines.push(chunk.toString());
        done();
      },
    }),
  );
  const wallet = createWallet({ clock, names });

  const outbox = createOutbox({ database, logger, now: clock, payloads: domainEventPayloads });
  stack.defer(outbox.stop);

  // Only the limits of a sign-in would use it, and nobody signs in here.
  const valkey = new Valkey({ lazyConnect: true });
  const identity = createIdentity({
    database,
    valkey,
    clock,
    random: randomBytes,
    logger,
    reportError,
    webOrigin: "https://knit-arcade.example",
    mailer: undefined,
    participants: [wallet.walletParticipant],
    requirePartOpen: () => Promise.resolve(),
    grantEmailBonus: wallet.grantEmailBonus,
    publish: outbox.publish,
  });
  stack.defer(identity.stop);
  const { accounts } = identity;
  const neighbours = { database, clock, wallet, accounts, outbox, logger, reportError };

  const app = createApp({
    logger,
    webOrigin: "https://knit-arcade.example",
    probes: { database: () => Promise.resolve() },
    reportError,
    platform: {
      gatewayKeys: [GATEWAY_KEY],
      authenticate: async (context, next) => {
        const accountId = context.req.header(PLAYER_HEADER);
        const player =
          accountId === undefined ? undefined : { accountId, tokenHash: Buffer.alloc(32) };
        context.set("player", player);
        await next();
      },
      routes: [
        createWalletRoutes({
          database,
          clock,
          logger,
          names,
          requireActiveAccount: (tx, accountId) =>
            identity.accounts.requireActiveAccount(tx, accountId),
          hasOpenSessions,
        }),
        ...(addRoutes === undefined ? [] : [addRoutes(neighbours)]),
      ],
    },
  });

  const run = <Result>(work: Work<Result>, pool = database): Promise<Result> =>
    pool.transaction().execute(work);
  const post = (entry: LedgerEntry, pool = database) => run((tx) => wallet.post(tx, entry), pool);

  const createPlayer = async (): Promise<string> => {
    const accountId = randomUUIDv7();
    await run(async (tx) => {
      await insertAccount(tx, accountId, clock());
      await wallet.walletParticipant.accountCreated?.(tx, { accountId, registeredAt: clock() });
    });
    return accountId;
  };

  const owned = stack.move();
  return {
    url,
    /** Another pool, by default to the same database. */
    connect,
    migrate,
    ...neighbours,
    logs: () => lines.join(""),
    reports,
    /** Stores a paid session that was just charged, as its module does. */
    openSession: async (tx: Transaction, accountId: string): Promise<void> => {
      const session = describeCharge(accountId, clock());
      await tx.insertInto("platform.game_session").values(session).execute();
    },
    /** Ends the open session of a player with a refund, which the test does not post. */
    endSession: async (accountId: string): Promise<void> => {
      await database
        .updateTable("platform.game_session")
        .set({
          state: "refunded",
          ended_at: clock(),
          refund_reason: "not_started",
          refund_amount: 50,
        })
        .where("account_id", "=", accountId)
        .execute();
    },
    run,
    post,
    createPlayer,
    /** A player whose balance of beads was moved to this amount by one session. */
    createPlayerWith: async (beads: number): Promise<string> => {
      const accountId = await createPlayer();
      if (beads < 1000) await post(describeStake(accountId, 1000 - beads));
      if (beads > 1000) await post(describePayout(accountId, beads - 1000));
      return accountId;
    },
    balances: (accountId: string) => run((tx) => wallet.balances(tx, accountId)),
    /** What the ledger has for a player, the oldest first. */
    readLedger: (accountId: string) => readLedger(database, accountId),
    block: async (accountId: string): Promise<void> => {
      await database
        .insertInto("platform.account_block")
        .values({
          id: randomUUID(),
          account_id: accountId,
          reason: "Insulting others",
          blocked_by: "admin",
          starts_at: clock(),
        })
        .execute();
    },
    /** Removes from the row of an account what its deletion removes. */
    eraseAccount: async (tx: Transaction, accountId: string): Promise<void> => {
      const erased = { email: null, email_key: null, nickname: null, nickname_key: null };
      await tx
        .updateTable("platform.account")
        .set({ ...erased, password_hash: null, registered_at: null, closed_at: clock() })
        .where("id", "=", accountId)
        .execute();
    },
    /** Holds the wallet of a player in a transaction of somebody else, until the test lets it go. */
    holdWallet: async (accountId: string) => {
      const isHeld = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      const holding = run(async (tx) => {
        await wallet.lockWallets(tx, [accountId]);
        isHeld.resolve();
        await release.promise;
      }, connect());
      await Promise.race([isHeld.promise, holding]);
      return async () => {
        release.resolve();
        await holding;
      };
    },
    /** PostgreSQL knows how many operations wait for a lock. */
    untilWaiting: (count: number) =>
      expect
        .poll(async () => {
          const { rows } = await sql`
            select from pg_stat_activity where wait_event_type = 'Lock'`.execute(observer);
          return rows.length;
        })
        .toBeGreaterThanOrEqual(count),
    /** Every way into the modules, such as `POST /v1/wallet/refill`. */
    paths: app.routes
      .filter(({ method, path }) => method !== "ALL" && path.startsWith("/v1/"))
      .map(({ method, path }) => `${method} ${path}`),
    request: async (method: string, path: string, settings: RequestSettings = {}) => {
      const { player, key, body: content } = settings;
      const headers = new Headers({ "x-gateway-key": GATEWAY_KEY });
      if (player !== undefined) headers.set(PLAYER_HEADER, player);
      if (key !== undefined) headers.set("idempotency-key", key);
      if (content !== undefined) headers.set("content-type", "application/json");
      const response = await app.request(path, {
        method,
        headers,
        ...(content !== undefined && { body: JSON.stringify(content) }),
      });
      const body: unknown = await response.json();
      return { status: response.status, headers: response.headers, body };
    },
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export type TestWallet = Awaited<ReturnType<typeof startWallet>>;

async function insertAccount(tx: Transaction, id: string, registeredAt: Date): Promise<void> {
  const nickname = `purl-${id.slice(-12)}`;
  await tx
    .insertInto("platform.account")
    .values({
      id,
      email: `${nickname}@example.com`,
      email_key: `${nickname}@example.com`,
      nickname,
      nickname_key: nickname,
      password_hash: "none",
      registered_at: registeredAt,
    })
    .execute();
}

async function readLedger(database: Database, accountId: string) {
  const rows = await database
    .selectFrom("platform.ledger_transaction as recorded")
    .innerJoin("platform.ledger_posting as posting", "posting.transaction_id", "recorded.id")
    .select(["recorded.kind", "recorded.key", "posting.amount", "posting.balance_after"])
    .where("recorded.account_id", "=", accountId)
    .where("posting.side", "=", "player")
    .orderBy("recorded.sequence")
    .orderBy("posting.currency")
    .execute();
  return rows.map(({ kind, key, amount, balance_after: balance }) => ({
    kind,
    key,
    amount: Number(amount),
    balance: Number(balance),
  }));
}

const describeGame = () =>
  ({ type: "game_session", id: randomUUIDv7(), gameId: "meteor-rush" }) as const;

export function describeStake(accountId: string, amount: number, key?: string): LedgerEntry {
  const reference = describeGame();
  return {
    key: key ?? `session:${reference.id}:stake`,
    kind: "session_stake",
    reference,
    postings: [
      { side: "player", accountId, currency: "beads", amount: -amount },
      { side: "games", currency: "beads", amount },
    ],
  };
}

export function describePayout(accountId: string, amount: number, key?: string): LedgerEntry {
  const reference = describeGame();
  return {
    key: key ?? `session:${reference.id}:payout`,
    kind: "session_payout",
    reference,
    postings: [
      { side: "games", currency: "beads", amount: -amount },
      { side: "player", accountId, currency: "beads", amount },
    ],
  };
}

export function describeStitches(accountId: string, amount: number): LedgerEntry {
  const id = randomUUIDv7();
  return {
    key: `bundle:${id}`,
    kind: "reward_bundle",
    reference: { type: "grant", id },
    postings: [
      { side: "issuance", currency: "stitches", amount: -amount },
      { side: "player", accountId, currency: "stitches", amount },
    ],
  };
}

export function describeExchange(
  accountId: string,
  { stitches, beads }: Readonly<Record<Currency, number>>,
): LedgerEntry {
  const id = randomUUIDv7();
  return {
    key: `exchange:${id}`,
    kind: "exchange",
    reference: { type: "exchange", id },
    postings: [
      { side: "player", accountId, currency: "stitches", amount: -stitches },
      { side: "sink", currency: "stitches", amount: stitches },
      { side: "issuance", currency: "beads", amount: -beads },
      { side: "player", accountId, currency: "beads", amount: beads },
    ],
  };
}

export function describeEntry(accountId: string, tournamentId: string, amount: number) {
  return {
    key: `tournament:${tournamentId}:entry:${randomUUID()}`,
    kind: "tournament_entry",
    reference: { type: "tournament", id: tournamentId },
    postings: [
      { side: "player", accountId, currency: "beads", amount: -amount },
      { side: "escrow", tournamentId, currency: "beads", amount },
    ],
  } satisfies LedgerEntry;
}

export function describePrize(accountId: string, tournamentId: string, amount: number, place = 1) {
  return {
    key: `tournament:${tournamentId}:prize:${place}`,
    kind: "tournament_prize",
    reference: { type: "tournament", id: tournamentId },
    postings: [
      { side: "escrow", tournamentId, currency: "beads", amount: -amount },
      { side: "player", accountId, currency: "beads", amount },
    ],
  } satisfies LedgerEntry;
}
