import type { Database, Transaction } from "@knit-arcade/database";
import type { Hono, MiddlewareHandler } from "hono";
import type { Valkey } from "iovalkey";
import type { Logger } from "pino";

import type { ApiEnvironment } from "../../environment.ts";
import type { Mailer } from "../../mailer.ts";
import { type Accounts, createAccounts } from "./accounts.ts";
import { authenticate } from "./authenticate.ts";
import { createLimits } from "./limits.ts";
import type { AccountParticipant } from "./participants.ts";
import { createPasswords } from "./password-hash.ts";
import { createIdentityRoutes } from "./routes.ts";
import { startSending } from "./send-emails.ts";

export type { AccountParticipant };

export interface IdentityOptions {
  readonly database: Database;
  readonly valkey: Valkey;
  readonly clock: () => Date;
  /** Random bytes that nobody can predict. */
  readonly random: (size: number) => Buffer;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  /** The address of the platform in links. */
  readonly webOrigin: string;
  readonly mailer: Mailer | undefined;
  /** In the order of their locks: wallet, profile, then the others by the number of their feature. */
  readonly participants: readonly AccountParticipant[];
  readonly requirePartOpen: (tx: Transaction, part: "registration") => Promise<void>;
}

export interface Identity {
  /** Gives each request its player. */
  readonly authenticate: MiddlewareHandler<ApiEnvironment>;
  /** Everything below `/v1` that belongs to accounts. */
  readonly routes: Hono<ApiEnvironment>;
  /** The functions for other modules. */
  readonly accounts: Accounts;
  /** Ends the work in the background. */
  readonly stop: () => Promise<void>;
}

/** The only entry of the module: accounts, credentials, sign-in sessions and their emails. */
export function createIdentity(options: IdentityOptions): Identity {
  const { database, clock, random } = options;
  const emails = startSending(options);
  return {
    authenticate: authenticate(database, clock),
    routes: createIdentityRoutes({
      ...options,
      limits: createLimits(options),
      passwords: createPasswords({ random }),
      emails,
    }),
    accounts: createAccounts(clock),
    stop: emails.stop,
  };
}
