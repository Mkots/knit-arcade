import type { Player } from "../../environment.ts";
import { Refusal } from "../../refusal.ts";
import type { Dependencies } from "./dependencies.ts";
import { countSignIn, openSession, type SignedIn } from "./open-session.ts";
import { isOutdated } from "./password-hash.ts";

interface SignIn {
  readonly emailKey: string;
  readonly password: string;
  readonly clientAddress: string;
  readonly replaced: Player | undefined;
}

const INVALID = "invalid_credentials";

/** An unknown address and a wrong password get the same answer after the same work. */
// [impl:player-identity/fr-006#1]
export async function signIn(dependencies: Dependencies, request: SignIn): Promise<SignedIn> {
  const { emailKey, clientAddress } = request;
  const attempt = await countSignIn(dependencies, emailKey, clientAddress);
  try {
    const result = await check(dependencies, request);
    if (result === undefined) throw new Refusal(401, INVALID, "Address or password are wrong");
    await attempt.giveBack();
    return result;
  } catch (error) {
    // Only a wrong password or address counts, and not a block or a failure of the platform.
    if (!(error instanceof Refusal && error.code === INVALID)) await attempt.giveBack();
    throw error;
  }
}

async function check(
  dependencies: Dependencies,
  { emailKey, password, replaced }: SignIn,
): Promise<SignedIn | undefined> {
  const { database, passwords } = dependencies;
  const account = await database
    .selectFrom("platform.account")
    .select(["id", "password_hash"])
    .where("email_key", "=", emailKey)
    .executeTakeFirst();
  const stored = account?.password_hash ?? undefined;
  const isRight = await passwords.verify(password, stored);
  if (!isRight || account === undefined || stored === undefined) return undefined;

  const newHash = isOutdated(stored) ? await passwords.hash(password) : undefined;
  return openSession(dependencies, {
    accountId: account.id,
    checkedHash: stored,
    newHash,
    replaced,
  });
}
