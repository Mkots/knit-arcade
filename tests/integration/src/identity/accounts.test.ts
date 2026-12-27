import { randomUUID } from "node:crypto";

import { accountSchema } from "@knit-arcade/contracts";
import { sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";

import { registerPlayer, startIdentity, startStores } from "./start-identity.ts";

let stores: Awaited<ReturnType<typeof startStores>>;
let platform: Awaited<ReturnType<typeof startIdentity>>;

beforeAll(async () => {
  stores = await startStores();
  platform = await startIdentity({ stores });
});

afterAll(async () => {
  await platform[Symbol.asyncDispose]();
  await stores[Symbol.asyncDispose]();
});

async function createAccount() {
  const { email, token } = await registerPlayer(platform);
  const { id } = await platform.database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email)
    .executeTakeFirstOrThrow();
  const { body } = await platform.send("GET", "/v1/account", { token });
  return { id, ...accountSchema.parse(Object(body).account) };
}

async function block(accountId: string, endsAt: Date | null): Promise<void> {
  await platform.database
    .insertInto("platform.account_block")
    .values({
      id: randomUUID(),
      account_id: accountId,
      reason: "Insulting others",
      blocked_by: "admin",
      starts_at: platform.now(),
      ends_at: endsAt,
    })
    .execute();
}

async function close(accountId: string): Promise<void> {
  await sql`delete from platform.sign_in_session where account_id = ${accountId}`.execute(
    platform.database,
  );
  await sql`
    update platform.account set email = null, email_key = null, nickname = null, nickname_key = null,
      password_hash = null, registered_at = null, closed_at = ${platform.now()}
    where id = ${accountId}`.execute(platform.database);
}

/** Asks the functions for other modules in a transaction, as these modules do. */
function ask<Result>(
  work: (
    accounts: typeof platform.identity.accounts,
    tx: Parameters<typeof platform.identity.accounts.lockAccount>[0],
  ) => Promise<Result>,
): Promise<Result> {
  return platform.database.transaction().execute((tx) => work(platform.identity.accounts, tx));
}

const requireActive = (id: string) => ask((accounts, tx) => accounts.requireActiveAccount(tx, id));
const lock = (id: string) => ask((accounts, tx) => accounts.lockAccount(tx, id));
const read = (search: Parameters<typeof platform.identity.accounts.publicAccounts>[1]) =>
  ask((accounts, tx) => accounts.publicAccounts(tx, search));

it("tells other modules whether an account may act", async () => {
  const [active, blocked, closed] = [
    await createAccount(),
    await createAccount(),
    await createAccount(),
  ];
  const endsAt = new Date(platform.now().getTime() + 1000);
  await block(blocked.id, endsAt);
  await close(closed.id);

  expect(await requireActive(active.id)).toEqual({ registeredAt: new Date(active.registeredAt) });
  await expect(requireActive(blocked.id)).rejects.toMatchObject({
    code: "account_blocked",
    details: { blockedUntil: endsAt.toISOString() },
  });
  await expect(requireActive(closed.id)).rejects.toMatchObject({ code: "sign_in_required" });
  await expect(requireActive(randomUUID())).rejects.toMatchObject({ code: "sign_in_required" });
  expect([await lock(active.id), await lock(blocked.id), await lock(closed.id)]).toEqual([
    "active",
    "blocked",
    "closed",
  ]);

  platform.advance(999);
  expect(await lock(blocked.id)).toBe("blocked");
  platform.advance(1);
  expect(await lock(blocked.id)).toBe("active");
});

it("holds the account until the transaction ends", async () => {
  const { id } = await createAccount();
  const release = Promise.withResolvers<void>();
  const isLocked = Promise.withResolvers<void>();
  const order: string[] = [];
  const first = ask(async (accounts, tx) => {
    await accounts.requireActiveAccount(tx, id);
    isLocked.resolve();
    await release.promise;
    order.push("first");
  });
  await isLocked.promise;
  const second = ask(async (accounts, tx) => {
    await accounts.lockAccount(tx, id);
    order.push("second");
  });
  // PostgreSQL knows that the second one waits.
  await expect
    .poll(async () => {
      const { rows } = await sql`select from pg_locks where not granted`.execute(platform.database);
      return rows.length;
    })
    .toBeGreaterThan(0);
  release.resolve();
  await Promise.all([first, second]);
  expect(order).toEqual(["first", "second"]);
});

it("shows only accounts that may be seen now", async () => {
  const [shown, blocked, closed] = [
    await createAccount(),
    await createAccount(),
    await createAccount(),
  ];
  await block(blocked.id, null);
  await close(closed.id);
  const expected = [
    { accountId: shown.id, nickname: shown.nickname, registrationMonth: "2027-01" },
  ];
  expect(await read({ accountIds: [shown.id, blocked.id, closed.id, randomUUID()] })).toEqual(
    expected,
  );
  expect(await read({ nickname: shown.nickname.toUpperCase() })).toEqual(expected);
  expect(await read({ nickname: blocked.nickname })).toEqual([]);
  expect(await read({ accountIds: [] })).toEqual([]);
  const tooMany = Array.from({ length: 101 }, () => randomUUID());
  await expect(read({ accountIds: tooMany })).rejects.toThrow("At most 100");
});
