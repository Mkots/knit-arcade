import { randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { findAccountId, registerPlayer, startIdentity, startStores } from "./start-identity.ts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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

it("removes rows at the end of their time, and leaves those that are younger by a millisecond", async () => {
  const { database } = platform;
  const { email } = await registerPlayer(platform);
  const accountId = await findAccountId(database, email);
  const now = platform.now().getTime();
  // The cleaner of another process, which starts with this clock, looks at them.
  for (const extra of [0, 1]) {
    const after = (milliseconds: number) => new Date(now - milliseconds + extra);
    const session = { account_id: accountId };
    await database
      .insertInto("platform.sign_in_session")
      .values([
        {
          ...session,
          token_hash: randomBytes(32),
          started_at: after(40 * DAY_MS),
          last_used_at: after(30 * DAY_MS),
        },
        {
          ...session,
          token_hash: randomBytes(32),
          started_at: after(90 * DAY_MS),
          last_used_at: after(0),
        },
      ])
      .execute();
    await database
      .insertInto("platform.registration_key")
      .values({ key: randomUUID(), created_at: after(DAY_MS) })
      .execute();
    await database
      .insertInto("platform.email_link")
      .values({
        ...session,
        token_hash: randomBytes(32),
        purpose: "confirm",
        email_key: email,
        created_at: after(30 * DAY_MS),
        expires_at: after(29 * DAY_MS),
      })
      .execute();
    await database
      .insertInto("platform.email_message")
      .values({
        ...session,
        id: randomUUID(),
        kind: "confirm",
        recipient: null,
        created_at: after(31 * DAY_MS),
        give_up_at: after(30 * DAY_MS),
        next_attempt_at: after(30 * DAY_MS),
        attempts: 40,
        state: "given_up",
      })
      .execute();
    const other = await registerPlayer(platform);
    await database
      .insertInto("platform.email_change")
      .values({
        account_id: await findAccountId(database, other.email),
        id: randomUUID(),
        email,
        email_key: email,
        requested_at: after(2 * DAY_MS),
      })
      .execute();
  }

  const count = async () => {
    const tables = [
      "platform.sign_in_session",
      "platform.registration_key",
      "platform.email_link",
      "platform.email_message",
      "platform.email_change",
    ] as const;
    const counts = await Promise.all(
      tables.map((table) =>
        database
          .selectFrom(table)
          .select((query) => query.fn.countAll<string>().as("count"))
          .executeTakeFirstOrThrow(),
      ),
    );
    return counts.map((row) => Number(row.count));
  };
  // Three registrations have a session, a key and a waiting email each.
  expect(await count()).toEqual([7, 5, 2, 5, 2]);
  await using other = await startIdentity({ stores });
  expect(other.now()).toEqual(platform.now());
  await vi.waitFor(async () => expect(await count()).toEqual([5, 4, 1, 4, 1]));
  await vi.waitFor(() => expect(other.logs()).toContain("accounts cleaned up"));
  const line = other
    .logs()
    .split("\n")
    .find((text) => text.includes("accounts cleaned up"));
  expect(JSON.parse(line ?? "{}")).toMatchObject({
    removed: 6,
    waitingEmails: 3,
    oldestEmailMs: 0,
  });
});
