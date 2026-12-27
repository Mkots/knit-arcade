import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";
import { z } from "zod";

import type { Email, Mailer } from "../../mailer.ts";
import {
  giveUpEmails,
  postponeEmail,
  type QueuedEmail,
  removeEmail,
  takeEmails,
} from "./email-queue.ts";
import { writeEmail } from "./email-texts.ts";
import { createLink } from "./links.ts";

const PAUSE_MS = 5000;
const MAX_PARALLEL = 3;
const STOP_TIMEOUT_MS = 8000;

interface SendingOptions {
  readonly database: Database;
  readonly clock: () => Date;
  readonly random: (size: number) => Buffer;
  readonly logger: Logger;
  readonly reportError: (error: unknown, id: string) => void;
  /** Without one, messages wait until they are given up. */
  readonly mailer: Mailer | undefined;
  readonly webOrigin: string;
}

export interface EmailSending {
  /** Looks at the queue at once instead of at its next turn. */
  readonly wake: () => void;
  /** Takes nothing more, and waits for the messages on their way. */
  readonly stop: () => Promise<void>;
}

interface ReadyEmail {
  readonly queued: QueuedEmail;
  readonly email: Email;
}

/** Sends what is in the queue, until it is stopped. No request ever waits for this. */
// [impl:player-identity/fr-015#1]
export function startSending(options: SendingOptions): EmailSending {
  const { logger } = options;
  const stopping = new AbortController();
  let isAwaken = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | undefined;

  const work = async (): Promise<void> => {
    isAwaken = false;
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one batch after the other
      while (!stopping.signal.aborted && (await sendBatch(options)) > 0);
    } catch (error) {
      logger.warn({ err: error }, "emails wait for the database");
    }
  };
  const start = (): void => {
    if (stopping.signal.aborted) return;
    clearTimeout(timer);
    if (running !== undefined) {
      isAwaken = true;
      return;
    }
    running = work().finally(() => {
      running = undefined;
      if (isAwaken) start();
      else if (!stopping.signal.aborted) timer = setTimeout(start, PAUSE_MS);
    });
  };
  start();

  return {
    wake: start,
    stop: async () => {
      stopping.abort();
      clearTimeout(timer);
      const { promise: timeout, resolve } = Promise.withResolvers<void>();
      const limit = setTimeout(resolve, STOP_TIMEOUT_MS);
      await Promise.race([running, timeout]);
      clearTimeout(limit);
    },
  };
}

/** Returns how many messages were taken. */
async function sendBatch(options: SendingOptions): Promise<number> {
  const { database, clock, logger, reportError, mailer } = options;
  for (const { id, kind } of await giveUpEmails(database, clock())) {
    logger.error({ emailId: id, kind }, "email given up");
    reportError(new Error(`An email of the kind ${kind} was given up`), id);
  }
  if (mailer === undefined) return 0;

  const { taken, ready } = await database.transaction().execute(async (tx) => {
    const emails = await takeEmails(tx, clock());
    const prepared: ReadyEmail[] = [];
    for (const queued of emails) {
      // One connection does one thing at a time.
      // oxlint-disable-next-line eslint/no-await-in-loop
      const email = await prepare(tx, queued, options);
      if (email !== undefined) prepared.push({ queued, email });
      // oxlint-disable-next-line eslint/no-await-in-loop
      else await removeEmail(tx, queued.id);
    }
    return { taken: emails.length, ready: prepared };
  });

  const rest = ready.values();
  const sendRest = async (): Promise<void> => {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each of the lines sends one after the other
    for (const next of rest) await send(options, mailer, next);
  };
  await Promise.all(Array.from({ length: MAX_PARALLEL }, sendRest));
  return taken;
}

const failureSchema = z.object({
  code: z.string().optional(),
  responseCode: z.number().optional(),
});

async function send(
  { database, clock, logger }: SendingOptions,
  mailer: Mailer,
  { queued, email }: ReadyEmail,
): Promise<void> {
  const about = { emailId: queued.id, kind: queued.kind };
  try {
    await mailer.send(email);
  } catch (error) {
    // The message of the error may contain the recipient.
    const { data = {} } = failureSchema.safeParse(error);
    logger.warn({ ...about, ...data }, "email not accepted");
    await postponeEmail(database, queued, clock());
    return;
  }
  await removeEmail(database, queued.id);
  logger.info(about, "email sent");
}

/** Writes the message with a fresh link, or returns nothing if there is no reason to send it any more. */
async function prepare(
  tx: Transaction,
  { kind, accountId, recipient, changeId }: QueuedEmail,
  { clock, random, webOrigin }: SendingOptions,
): Promise<Email | undefined> {
  if (kind === "change_notice") return writeEmail(kind, recipient, undefined);
  const target = await findTarget(tx, { kind, accountId, recipient, changeId });
  if (target === undefined) return undefined;
  const link = await createLink(tx, { ...target, purpose: kind, now: clock(), random, webOrigin });
  return writeEmail(kind, target.email, link);
}

interface Target {
  readonly accountId: string;
  readonly email: string;
  readonly emailKey: string;
  readonly changeId: string | null;
}

async function findTarget(
  tx: Transaction,
  queued: Pick<QueuedEmail, "accountId" | "recipient" | "changeId"> & {
    readonly kind: "confirm" | "reset" | "change";
  },
): Promise<Target | undefined> {
  if (queued.kind === "change") {
    const change = await tx
      .selectFrom("platform.email_change")
      .select(["account_id as accountId", "email", "email_key as emailKey", "id as changeId"])
      .where("id", "=", queued.changeId)
      .executeTakeFirst();
    return change;
  }
  const emailKey = queued.recipient.toLowerCase();
  let query = tx
    .selectFrom("platform.account")
    .select(["id", "email"])
    .where("email_key", "=", emailKey);
  if (queued.kind === "confirm") {
    query = query.where("id", "=", queued.accountId).where("email_confirmed_at", "is", null);
  }
  const account = await query.executeTakeFirst();
  if (account === undefined || account.email === null) return undefined;
  return { accountId: account.id, email: account.email, emailKey, changeId: null };
}
