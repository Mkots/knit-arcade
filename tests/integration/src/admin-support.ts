import { randomUUID, randomUUIDv7 } from "node:crypto";

import {
  type AdminOperations,
  createAuditParticipant,
  requirePartOpen,
} from "@knit-arcade/api/administration";
import type { AccountParticipant } from "@knit-arcade/api/identity";
import { unavailable } from "@knit-arcade/api/refusal";
import { createWallet, type LedgerEntry } from "@knit-arcade/api/wallet";
import { auditPageSchema, type Permission } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";

import {
  createEmail,
  findAccountId,
  PASSWORD,
  registerPlayer,
  startIdentity,
  startStores,
} from "./identity/start-identity.ts";
import {
  administrator,
  createCaller,
  createProofs,
  createThingKind,
  createThings,
  noOperations,
  readError,
  startPlatform,
} from "./platform-stand-ins.ts";

export const REASON = "Lost prize after the failure of 4 January";
const ADMIN = "/internal/v1/admin";

interface AdministrationOptions {
  /** Modules that take part in a deletion after the audit. */
  readonly laterParticipants?: readonly AccountParticipant[];
  /** Replaces functions of other modules, those that do not exist yet or those that a test lets fail. */
  readonly operations?: Partial<AdminOperations>;
}

/** Accounts, wallet, audit and switches as the API connects them, behind the internal listener. */
export async function startAdministration(options: AdministrationOptions = {}) {
  const { laterParticipants = [], operations = {} } = options;
  await using stack = new AsyncDisposableStack();
  const stores = stack.use(await startStores());
  const now = () => identity.now();
  const wallet = createWallet({ clock: now, names: {} });
  const identity = stack.use(
    await startIdentity({
      stores,
      participants: [wallet.walletParticipant, createAuditParticipant(now), ...laterParticipants],
      requirePartOpen,
      grantEmailBonus: wallet.grantEmailBonus,
    }),
  );
  await createThings(identity.database);
  const { accounts } = identity.identity;
  const proofs = createProofs(now);
  const platformOptions = {
    databaseUrl: stores.databaseUrl,
    kinds: [createThingKind(), createThingKind({ kind: "tournament" })],
    proofs,
    clock: now,
    operations: {
      ...noOperations,
      ...accounts,
      balances: wallet.balances,
      adjustBalance: wallet.adjustBalance,
      transactionsForAdmin: wallet.transactionsForAdmin,
      ...operations,
    },
  };
  const platform = stack.use(await startPlatform(platformOptions));
  const { database, send, advance } = identity;

  const callAs = (permissions?: readonly Permission[], person = administrator) => {
    const caller = createCaller(platform.url, proofs, permissions, person);
    return {
      get: async (path: string) => caller.send("GET", ADMIN + path),
      search: async (by: string, value: string) =>
        caller.send("POST", `${ADMIN}/players/search`, { by, value }),
      command: async (path: string, body: object, key: string = randomUUID()) =>
        caller.send("POST", ADMIN + path, { reason: REASON, ...body }, key),
      send: caller.send,
    };
  };
  const run = <Result>(work: (tx: Transaction) => Promise<Result>) =>
    database.transaction().execute(work);

  const owned = stack.move();
  return {
    database,
    wallet,
    identity,
    platformOptions,
    now,
    advance,
    callAs,
    run,
    post: (entry: LedgerEntry) => run((tx) => wallet.post(tx, entry)),
    balances: (accountId: string) => run((tx) => wallet.balances(tx, accountId)),
    createPlayer: async (email = createEmail()) => {
      const { token } = await registerPlayer(identity, email);
      return { id: await findAccountId(database, email), email, token };
    },
    deleteAccount: async (token: string) =>
      send("POST", "/v1/account/delete", { token, body: { currentPassword: PASSWORD } }),
    [Symbol.asyncDispose]: () => owned.disposeAsync(),
  };
}

export type Administration = Awaited<ReturnType<typeof startAdministration>>;

/** The status and the code of a refusal, or only the status. */
export function describeAnswer({ status, body }: { status: number; body: unknown }): string {
  return status < 300 ? String(status) : `${status} ${readError(body).code}`;
}

/** The entries of the audit that match a query, the newest first. */
export async function readAuditPage(administration: Administration, query = "") {
  const { status, body } = await administration.callAs(["audit.read"]).get(`/audit${query}`);
  if (status !== 200) throw new Error(`The audit answered ${status}`);
  return auditPageSchema.parse(body);
}

/** Stands for the module of tournaments. Each cancelling returns 10 entries. */
export function createTournaments() {
  let isAvailable = true;
  const cancelTournament: AdminOperations["cancelTournament"] = async (tx, { tournamentId }) => {
    const { rows } = await sql`
      insert into public.thing values (${tournamentId}, 'cancelled')
      on conflict (id) do nothing returning id`.execute(tx);
    if (!isAvailable) throw unavailable();
    return rows.length === 1
      ? { status: "done", returnedEntries: 10 }
      : { status: "refused", code: "tournament_is_over" };
  };
  return {
    cancelTournament,
    setAvailable: (value: boolean) => {
      isAvailable = value;
    },
    newTournament: () => randomUUIDv7(),
  };
}
