import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";

import type { Limits } from "./limits.ts";
import type { AccountParticipant } from "./participants.ts";
import type { Passwords } from "./password-hash.ts";
import type { EmailSending } from "./send-emails.ts";

/** What the operations of this module work with. */
export interface Dependencies {
  readonly database: Database;
  readonly clock: () => Date;
  readonly random: (size: number) => Buffer;
  readonly logger: Logger;
  readonly participants: readonly AccountParticipant[];
  /** Refuses with `part_closed` while an administrator has switched the part off. */
  readonly requirePartOpen: (tx: Transaction, part: "registration") => Promise<void>;
  readonly limits: Limits;
  readonly passwords: Passwords;
  readonly emails: EmailSending;
}
