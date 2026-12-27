import type { Database } from "@knit-arcade/database";
import type { Hono, MiddlewareHandler } from "hono";
import type { Valkey } from "iovalkey";
import type { Logger } from "pino";

import type { ApiEnvironment } from "../../environment.ts";
import type { Mailer } from "../../mailer.ts";
import { type Accounts, createAccounts } from "./accounts.ts";
import { authenticate } from "./authenticate.ts";
import { type Blocks, createBlocks } from "./blocks.ts";
import { startCleaning } from "./clean-up.ts";
import type { Neighbours } from "./dependencies.ts";
import { createLimits } from "./limits.ts";
import type { AccountParticipant } from "./participants.ts";
import { createPasswords } from "./password-hash.ts";
import { createIdentityRoutes } from "./routes.ts";
import { startSending } from "./send-emails.ts";

export type { AccountParticipant };

export interface IdentityOptions extends Neighbours {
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
}

export interface Identity {
  /** Gives each request its player. */
  readonly authenticate: MiddlewareHandler<ApiEnvironment>;
  /** Everything below `/v1` that belongs to accounts. */
  readonly routes: Hono<ApiEnvironment>;
  /** The functions for other modules. */
  readonly accounts: Accounts & Blocks;
  /** Ends the work in the background. */
  readonly stop: () => Promise<void>;
}

/** The only entry of the module: accounts, credentials, sign-in sessions and their emails. */
export function createIdentity(options: IdentityOptions): Identity {
  const { database, clock, random } = options;
  const emails = startSending(options);
  const cleaning = startCleaning(options);
  return {
    authenticate: authenticate(database, clock),
    routes: createIdentityRoutes({
      ...options,
      limits: createLimits(options),
      passwords: createPasswords({ random }),
      emails,
    }),
    accounts: { ...createAccounts(clock), ...createBlocks(options) },
    stop: async () => {
      await Promise.all([emails.stop(), cleaning.stop()]);
    },
  };
}
