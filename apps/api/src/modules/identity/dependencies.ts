import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Limits } from "./limits.ts";
import type { AccountParticipant } from "./participants.ts";
import type { Passwords } from "./password-hash.ts";
import type { EmailSending } from "./send-emails.ts";

/** An event for other modules, in the envelope of the outbox. */
interface AccountEvent {
  readonly name: "account.closed";
  readonly version: 1;
  readonly occurredAt: Date;
  readonly accountId: string;
  readonly payload: Record<string, never>;
}

/** What this module needs from others. The composition root passes it, so that no module imports another. */
export interface Neighbours {
  /** In the order of their locks: wallet, profile, then the others by the number of their feature. */
  readonly participants: readonly AccountParticipant[];
  /** Refuses with `part_closed` while an administrator has switched the part off. */
  readonly requirePartOpen: (tx: Transaction, part: "registration") => Promise<void>;
  /** The bonus of the wallet for a confirmed address. The wallet grants it once for each account, however often it is asked. */
  readonly grantEmailBonus: (tx: Transaction, accountId: string) => Promise<unknown>;
  /** Stores an event in the transaction of its cause. */
  readonly publish: (tx: Transaction, event: AccountEvent) => Promise<void>;
}

/** What the operations of this module work with. */
export interface Dependencies extends Neighbours {
  readonly database: Database;
  readonly clock: () => Date;
  readonly random: (size: number) => Buffer;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  readonly limits: Limits;
  readonly passwords: Passwords;
  readonly emails: EmailSending;
}
