import type { Database, Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";
import { z } from "zod";

import type { Email, Mailer } from "../../mailer.ts";
import {
  giveUpEmails,
  isWaiting,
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

  const taken = await takeEmails(database, clock());
  const rest = taken.values();
  const sendRest = async (): Promise<void> => {
    for (const queued of rest) {
      /* oxlint-disable eslint/no-await-in-loop -- each of the lines sends one after the other */
      const email = await database.transaction().execute((tx) => prepare(tx, queued, options));
      if (email !== undefined) await send(options, mailer, { queued, email });
      /* oxlint-enable eslint/no-await-in-loop */
    }
  };
  await Promise.all(Array.from({ length: MAX_PARALLEL }, sendRest));
  return taken.length;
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

/**
 * Writes the message with a fresh link. If there is no reason to send it any more, it removes the message and returns nothing.
 * The account is locked before anything is read, so a deletion or a new password that commits meanwhile is never passed by.
 */
async function prepare(
  tx: Transaction,
  queued: QueuedEmail,
  { clock, random, webOrigin }: SendingOptions,
): Promise<Email | undefined> {
  const { kind } = queued;
  const target = await findTarget(tx, queued);
  if (target === undefined || !(await isWaiting(tx, queued.id))) {
    await removeEmail(tx, queued.id);
    return undefined;
  }
  if (kind === "change_notice") return writeEmail(kind, target.email, undefined);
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
  { kind, accountId, recipient, changeId }: QueuedEmail,
): Promise<Target | undefined> {
  const recipientKey = recipient.toLowerCase();
  const account = await tx
    .selectFrom("platform.account")
    .select(["id", "email", "email_key", "email_confirmed_at"])
    .where((query) =>
      accountId === null ? query("email_key", "=", recipientKey) : query("id", "=", accountId),
    )
    .where("closed_at", "is", null)
    // Other messages of the account can be written at the same time, but nothing about it can change.
    .forKeyShare()
    .executeTakeFirst();
  if (account === undefined || account.email === null) return undefined;
  const target = {
    accountId: account.id,
    email: recipient,
    emailKey: recipientKey,
    changeId: null,
  };
  switch (kind) {
    case "change_notice":
      return target;
    case "reset":
      return { ...target, email: account.email };
    case "confirm":
      return account.email_key === recipientKey && account.email_confirmed_at === null
        ? target
        : undefined;
    case "change":
      return (await isPending(tx, account.id, changeId)) ? { ...target, changeId } : undefined;
  }
}

async function isPending(
  tx: Transaction,
  accountId: string,
  changeId: string | null,
): Promise<boolean> {
  const change = await tx
    .selectFrom("platform.email_change")
    .select("id")
    .where("account_id", "=", accountId)
    .where("id", "=", changeId)
    .executeTakeFirst();
  return change !== undefined;
}
