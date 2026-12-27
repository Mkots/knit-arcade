import type { DomainEvent } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

/** Work that is not part of the transaction, such as a copy in Valkey. It is lost if it fails, and never repeated. */
export type AfterCommit = () => Promise<unknown>;

/** Takes part in what other modules caused. See specs/007-game-sessions/contracts/domain-events.md. */
export interface EventConsumer {
  /** Permanent, such as `leaderboards.game`. Another name gets no event from before. */
  readonly name: string;
  /** The names of the events. */
  readonly events: readonly string[];
  /** For an event without an account: the accounts that get a delivery of their own. Never throws for a valid event. */
  readonly accountsOf?: (event: DomainEvent) => readonly string[];
  /**
   * Has its effect in the transaction, and never opens its own. An error undoes it, and the delivery is repeated. Deliveries of
   * one account follow each other, but not what they return for after the commit.
   */
  readonly handle: (
    transaction: Transaction,
    event: DomainEvent,
    accountId: string | null,
  ) => Promise<AfterCommit | void>;
}
