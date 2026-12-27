import type {
  adminSessionsSchema,
  adminTransactionsSchema,
  Currency,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import type { z } from "zod";

import type { Actor } from "./audit.ts";

interface Refused {
  readonly status: "refused";
  readonly code: string;
}

/**
 * The answer of an owner to a command. A refusal is final for the key, and has changed nothing. For everything that may succeed
 * later the owner throws, and the command leaves no trace.
 */
export type Outcome<Result> = ({ readonly status: "done" } & Result) | Refused;

/** The next page, the newest entries first. */
type Page<Entry, Position> =
  | {
      readonly status: "found";
      readonly entries: readonly Entry[];
      /** Where the next page goes on, or `null` at the end. */
      readonly next: Position | null;
    }
  | Refused;

type AdminTransaction = z.infer<typeof adminTransactionsSchema>["entries"][number];
type AdminSession = z.infer<typeof adminSessionsSchema>["entries"][number];

/** Days in UTC such as `2027-01-31`, both included. */
export interface Days {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

type AccountSearch =
  | { readonly nickname: string }
  | { readonly email: string }
  | { readonly accountId: string };

export interface FoundAccount {
  readonly accountId: string;
  readonly state: "active" | "blocked" | "closed";
  readonly nickname: string | null;
  readonly email: string | null;
  readonly isEmailConfirmed: boolean;
  readonly registeredAt: Date | null;
  readonly block: {
    readonly startsAt: Date;
    readonly endsAt: Date | null;
    readonly reason: string;
  } | null;
}

type BlockState = Outcome<{
  readonly state: "active" | "blocked";
  readonly endsAt?: Date | null;
}>;

/**
 * What administrators can do with the data of other modules. The composition root fills it with functions of their owners, which
 * run in the transaction of the command or query. The rights are already checked.
 */
export interface AdminOperations {
  /** Locks the account, and says whether it still exists. */
  lockAccount(tx: Transaction, accountId: string): Promise<"active" | "blocked" | "closed">;
  findAccount(tx: Transaction, search: AccountSearch): Promise<FoundAccount | undefined>;
  blockAccount(
    tx: Transaction,
    command: {
      readonly accountId: string;
      readonly reason: string;
      readonly endsAt: Date | null;
      readonly administratorId: string;
    },
  ): Promise<BlockState>;
  unblockAccount(
    tx: Transaction,
    command: {
      readonly accountId: string;
      readonly reason: string;
      readonly administratorId: string;
    },
  ): Promise<BlockState>;
  balances(
    tx: Transaction,
    accountId: string,
  ): Promise<{ readonly beads: number; readonly stitches: number }>;
  /** The level in the current season. */
  levelOf(tx: Transaction, accountId: string): Promise<number | undefined>;
  adjustBalance(
    tx: Transaction,
    command: {
      readonly accountId: string;
      readonly currency: Currency;
      readonly amount: number;
      readonly reason: string;
      readonly key: string;
      readonly actor: Actor;
    },
  ): Promise<
    Outcome<{
      readonly transactionId: string;
      readonly currency: Currency;
      readonly balanceAfter: number;
    }>
  >;
  transactionsForAdmin(
    tx: Transaction,
    search: Days & {
      readonly accountId: string;
      readonly kind?: string | undefined;
      readonly referenceId?: string | undefined;
      readonly after?: number | undefined;
    },
  ): Promise<Page<AdminTransaction, number>>;
  sessionsForAdmin(
    tx: Transaction,
    search: Days & {
      readonly accountId: string;
      readonly gameId?: string | undefined;
      /** What the page before had as `next`. */
      readonly after?: string | undefined;
    },
  ): Promise<Page<AdminSession, string>>;
  cancelTournament(
    tx: Transaction,
    command: { readonly tournamentId: string; readonly reason: string; readonly actor: Actor },
  ): Promise<Outcome<{ readonly returnedEntries: number }>>;
}
