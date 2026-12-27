import { randomUUIDv7 } from "node:crypto";

import type { FieldError } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { z } from "zod";

import type { Player } from "../../environment.ts";
import { Refusal, unavailable } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";
import { checkEmail } from "./email-address.ts";
import { queueEmail } from "./email-queue.ts";
import { refuseFields } from "./fields.ts";
import { describeNetwork } from "./limits.ts";
import { generateNickname } from "./nickname.ts";
import { countSignIn, openSession, requireAccount, type SignedIn } from "./open-session.ts";
import { findBrokenRule } from "./password-rules.ts";
import { startSession } from "./sign-in-sessions.ts";

interface Registration {
  /** Chosen by the browser for one intent, and kept for its repetitions. */
  readonly key: string;
  readonly email: string;
  readonly password: string;
  readonly clientAddress: string;
  readonly replaced: Player | undefined;
}

interface Registered extends SignedIn {
  readonly isRepeated: boolean;
}

const KEY_LIFETIME_MS = 24 * 60 * 60 * 1000;
const NICKNAME_ATTEMPTS = 10;
const CONFLICT = "idempotency_conflict";

/** Creates an account with everything that belongs to it, or answers a repetition with the account of the first time. */
// [impl:player-identity/fr-002#1]
export async function register(
  dependencies: Dependencies,
  request: Registration,
): Promise<Registered> {
  if (await isKnown(dependencies, request.key)) return repeat(dependencies, request);

  const network = describeNetwork(request.clientAddress);
  const attempt = await dependencies.limits.attempt(["registrationNetwork", network]);
  try {
    const { email, emailKey } = checkInputs(request);
    const passwordHash = await dependencies.passwords.hash(request.password);
    const created = await create(dependencies, { ...request, email, emailKey, passwordHash });
    if (created !== undefined) return { ...created, isRepeated: false };
  } catch (error) {
    // The visitor did nothing wrong if the platform failed.
    const isRefused = error instanceof Refusal && error.code !== "unavailable";
    if (!isRefused) await attempt.giveBack();
    throw error;
  }
  // Another request with this key was faster.
  await attempt.giveBack();
  return repeat(dependencies, request);
}

function checkInputs({ email, password }: Registration): { email: string; emailKey: string } {
  const checked = checkEmail(email);
  const rule = findBrokenRule(password, checked.emailKey);
  const fields: FieldError[] = [
    ...(checked.status === "refused" ? [{ field: "email", rule: checked.rule }] : []),
    ...(rule === undefined ? [] : [{ field: "password", rule }]),
  ];
  if (checked.status === "refused" || fields.length > 0) throw refuseFields(fields);
  return checked;
}

async function isKnown({ database, clock }: Dependencies, key: string): Promise<boolean> {
  const row = await database
    .selectFrom("platform.registration_key")
    .select("key")
    .where("key", "=", key)
    .where("created_at", ">", new Date(clock().getTime() - KEY_LIFETIME_MS))
    .executeTakeFirst();
  return row !== undefined;
}

interface Creation extends Registration {
  readonly emailKey: string;
  readonly passwordHash: string;
}

/** Returns nothing if the key was used meanwhile. Then the transaction has changed nothing. */
async function create(
  dependencies: Dependencies,
  { key, email, emailKey, passwordHash, replaced }: Creation,
): Promise<SignedIn | undefined> {
  const { database, clock, random, participants, requirePartOpen, emails, logger } = dependencies;
  const result = await database.transaction().execute(async (tx) => {
    const now = clock();
    if (!(await claimKey(tx, key, now))) return undefined;
    await requirePartOpen(tx, "registration");

    const accountId = await insertAccount(tx, { email, emailKey, passwordHash, now, random });
    await tx
      .updateTable("platform.registration_key")
      .set({ account_id: accountId })
      .where("key", "=", key)
      .execute();
    for (const participant of participants) {
      // Their order is the order of the locks.
      // oxlint-disable-next-line eslint/no-await-in-loop
      await participant.accountCreated?.(tx, { accountId, registeredAt: now });
    }
    await queueEmail(tx, { kind: "confirm", accountId, recipient: email, now });
    const token = await startSession(tx, { accountId, now, random, replaced });
    return { account: await requireAccount(tx, accountId), token };
  });
  if (result === undefined) return undefined;
  logger.info("account registered");
  emails.wake();
  return result;
}

/** Waits for another transaction with the same key. A key that is too old counts as new. */
async function claimKey(tx: Transaction, key: string, now: Date): Promise<boolean> {
  const claimed = await tx
    .insertInto("platform.registration_key")
    .values({ key, created_at: now })
    .onConflict((conflict) =>
      conflict
        .column("key")
        .doUpdateSet({ created_at: now, account_id: null })
        .where(
          "platform.registration_key.created_at",
          "<=",
          new Date(now.getTime() - KEY_LIFETIME_MS),
        ),
    )
    .returning("key")
    .executeTakeFirst();
  return claimed !== undefined;
}

interface NewAccount {
  readonly email: string;
  readonly emailKey: string;
  readonly passwordHash: string;
  readonly now: Date;
  readonly random: (size: number) => Buffer;
}

const violationSchema = z.object({ code: z.literal("23505"), constraint: z.string() });

async function insertAccount(tx: Transaction, account: NewAccount): Promise<string> {
  const { email, emailKey, passwordHash, now, random } = account;
  const id = randomUUIDv7();
  try {
    for (let attempt = 0; attempt < NICKNAME_ATTEMPTS; attempt += 1) {
      const nickname = generateNickname(random);
      // Each attempt depends on the failure of the one before.
      // oxlint-disable-next-line eslint/no-await-in-loop
      const inserted = await tx
        .insertInto("platform.account")
        .values({
          id,
          email,
          email_key: emailKey,
          nickname,
          nickname_key: nickname.toLowerCase(),
          password_hash: passwordHash,
          registered_at: now,
        })
        .onConflict((conflict) => conflict.column("nickname_key").doNothing())
        .returning("id")
        .executeTakeFirst();
      if (inserted !== undefined) return id;
    }
  } catch (error) {
    const violation = violationSchema.safeParse(error);
    if (violation.data?.constraint !== "account_email_key") throw error;
    throw new Refusal(409, "email_taken", "The address belongs to an account");
  }
  throw unavailable();
}

/**
 * The request may be the retry of a browser that lost the answer. It has to prove the same inputs, with the limits of a sign-in,
 * so that a known key helps nobody to guess.
 */
async function repeat(dependencies: Dependencies, request: Registration): Promise<Registered> {
  const { emailKey } = checkEmail(request.email);
  const attempt = await countSignIn(dependencies, emailKey, request.clientAddress);
  try {
    const signedIn = await proveInputs(dependencies, request, emailKey);
    if (signedIn === undefined) {
      throw new Refusal(409, CONFLICT, "The key was used with other inputs");
    }
    await attempt.giveBack();
    return { ...signedIn, isRepeated: true };
  } catch (error) {
    if (!(error instanceof Refusal && error.code === CONFLICT)) await attempt.giveBack();
    throw error;
  }
}

async function proveInputs(
  dependencies: Dependencies,
  { key, password, replaced }: Registration,
  emailKey: string,
): Promise<SignedIn | undefined> {
  const account = await dependencies.database
    .selectFrom("platform.registration_key as registration")
    .innerJoin("platform.account as account", "account.id", "registration.account_id")
    .select(["account.id", "account.email_key", "account.password_hash"])
    .where("registration.key", "=", key)
    .executeTakeFirst();
  const stored = account?.password_hash ?? undefined;
  const isRight = await dependencies.passwords.verify(password, stored);
  if (!isRight || account === undefined || stored === undefined) return undefined;
  if (account.email_key !== emailKey) return undefined;
  return openSession(dependencies, { accountId: account.id, checkedHash: stored, replaced });
}
