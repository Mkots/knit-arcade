import type { FoundPlayer, Permission, PlayerSearch } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import type { AdminOperations, FoundAccount } from "./operations.ts";

type Reading = Pick<AdminOperations, "findAccount" | "balances" | "levelOf">;

/** Finds one player by a whole value, and leaves out what the administrator may not see. */
// [impl:content-management/fr-016#1]
export async function findPlayer(
  tx: Transaction,
  operations: Reading,
  { by, value }: PlayerSearch,
  permissions: readonly Permission[],
): Promise<FoundPlayer | undefined> {
  const account = await operations.findAccount(tx, toSearch(by, value));
  if (account === undefined) return undefined;
  const { accountId, nickname, registeredAt } = account;
  const isDeleted = account.state === "closed";
  const level = isDeleted ? undefined : await operations.levelOf(tx, accountId);
  return {
    accountId,
    nickname,
    registeredAt: registeredAt?.toISOString() ?? null,
    state: isDeleted ? "deleted" : account.state,
    block: describeBlock(account),
    ...(permissions.includes("players.email") && { email: describeEmail(account) }),
    ...(permissions.includes("wallets.read") && {
      balances: await operations.balances(tx, accountId),
    }),
    ...(level !== undefined && { level }),
  };
}

function toSearch(by: PlayerSearch["by"], value: string) {
  if (by === "nickname") return { nickname: value };
  return by === "email" ? { email: value } : { accountId: value.toLowerCase() };
}

function describeBlock({ block }: FoundAccount): FoundPlayer["block"] {
  if (block === null) return null;
  const { startsAt, endsAt, reason } = block;
  return { since: startsAt.toISOString(), endsAt: endsAt?.toISOString() ?? null, reason };
}

function describeEmail({ email, isEmailConfirmed }: FoundAccount): FoundPlayer["email"] {
  return email === null ? null : { address: email, confirmed: isEmailConfirmed };
}
