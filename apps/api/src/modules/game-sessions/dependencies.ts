import type { KeyObject } from "node:crypto";

import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Publish } from "../outbox/index.ts";
import type { WalletFunctions } from "../wallet/index.ts";
import type { SessionStartGuard, SettlementParticipant } from "./participants.ts";

type PlayableGame =
  | {
      readonly status: "playable";
      readonly version: number;
      readonly module: { readonly id: string; readonly major: number };
      readonly maxScore: number;
      readonly minDurationSeconds: number;
    }
  | { readonly status: "not_playable" };

/** What this module needs from others. The composition root passes it, so that no module imports another. */
interface Neighbours {
  /** Locks an account. The first function refuses one that is blocked. */
  readonly accounts: {
    requireActiveAccount(tx: Transaction, accountId: string): Promise<unknown>;
    lockAccount(tx: Transaction, accountId: string): Promise<unknown>;
    /** Nothing if there never was such an account. */
    findAccount(tx: Transaction, search: { readonly accountId: string }): Promise<unknown>;
  };
  readonly wallet: Pick<WalletFunctions, "post" | "lockWallets">;
  readonly catalog: {
    /** Holds the state of the game until the transaction ends. */
    requirePlayableGame(tx: Transaction, gameId: string): Promise<PlayableGame>;
    /** Nothing if the origin of the version is not trusted any more. */
    gameVersion(
      database: Database,
      gameId: string,
      version: number,
    ): Promise<{ readonly manifest: { readonly id: string } } | undefined>;
    gameTitles(
      database: Database,
      gameIds: readonly string[],
    ): Promise<ReadonlyMap<string, { readonly title: Readonly<Record<string, string>> }>>;
  };
  /** Refuses with `part_closed` while an administrator has switched the part off. */
  readonly requirePartOpen: (tx: Transaction, part: "paid_sessions") => Promise<void>;
  readonly guard: SessionStartGuard;
  /** In the order of the foundations: loyalty, progression, tournament. */
  readonly participants: readonly SettlementParticipant[];
  readonly publish: Publish;
  /** Delivers what was published at once, instead of within a second. */
  readonly wake: () => void;
}

export interface Dependencies extends Neighbours {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  /** Signs the tickets for the Game Server. */
  readonly ticketKey: { readonly privateKey: KeyObject; readonly keyId: string };
  /** What the Game Server proves itself with. */
  readonly gameServerCredential: string;
}
