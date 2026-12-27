import { randomUUID } from "node:crypto";

import { sql } from "kysely";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import {
  type Administration,
  describeAnswer,
  readAuditPage,
  REASON,
  startAdministration,
} from "./admin-support.ts";
import { PASSWORD } from "./identity/start-identity.ts";

let platform: Administration;
let isBroken = false;

beforeAll(async () => {
  platform = await startAdministration({
    laterParticipants: [
      {
        name: "later",
        closeAccount: () =>
          isBroken ? Promise.reject(new Error("The last step fails")) : Promise.resolve(),
      },
    ],
  });
});
afterAll(async () => platform[Symbol.asyncDispose]());

const readEntries = async (id: string) =>
  (await readAuditPage(platform, `?targetId=${id}`)).entries;
const adjust = async (id: string) =>
  platform.callAs().command(`/players/${id}/adjustments`, { currency: "beads", amount: 500 });

/** A player with a finished block and an adjustment. */
async function createHistory() {
  const player = await platform.createPlayer();
  const { id } = player;
  await platform.callAs().command(`/players/${id}/block`, { endsAt: null });
  await platform.callAs().command(`/players/${id}/unblock`, {});
  await adjust(id);
  // The block ended the session of the player.
  const { token } = await platform.identity.send("POST", "/v1/auth/sign-in", {
    body: { email: player.email, password: PASSWORD },
  });
  return { ...player, token: token ?? "" };
}

// [test:content-management/fr-021#1]
it("The deletion of an account erases the reasons about it, and nothing else", async () => {
  const [player, other] = [await createHistory(), await createHistory()];
  const before = await readEntries(player.id);
  const untouched = await readEntries(other.id);
  expect(before.map(({ reason }) => reason)).toEqual([REASON, REASON, REASON]);

  expect((await platform.deleteAccount(player.token)).status).toBeLessThan(300);
  expect(await readEntries(player.id)).toEqual(
    before.map((entry) => Object.assign(entry, { reason: null, reasonErased: true })),
  );
  expect(await readEntries(other.id)).toEqual(untouched);
});

// [test:content-management/fr-021-failed#1]
it("The deletion of an account that fails after the reasons were erased leaves them as they were", async () => {
  const player = await createHistory();
  const before = await readEntries(player.id);
  isBroken = true;
  try {
    expect((await platform.deleteAccount(player.token)).status).toBe(500);
  } finally {
    isBroken = false;
  }
  expect(await readEntries(player.id)).toEqual(before);
  const found = await platform.callAs().search("accountId", player.id);
  expect(found.body).toMatchObject({ state: "active" });
});

it("An adjustment at the same time as the deletion leaves no reason behind", async () => {
  const player = await platform.createPlayer();
  const both = await platform.run(async (tx) => {
    await platform.identity.identity.accounts.lockAccount(tx, player.id);
    const started = Promise.all([platform.deleteAccount(player.token), adjust(player.id)]);
    await vi.waitFor(async () => {
      const { rows } = await sql`
        select from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`.execute(platform.database);
      expect(rows).toHaveLength(2);
    });
    return { started };
  });
  const [deleted] = await both.started;
  expect(deleted?.status).toBeLessThan(300);
  expect(await readEntries(player.id)).toMatchObject([
    { action: "wallet.adjust", reason: null, reasonErased: true },
  ]);
});

it("A command for a deleted account is refused, and its entry never had a reason", async () => {
  const player = await platform.createPlayer();
  await platform.deleteAccount(player.token);
  expect(describeAnswer(await adjust(player.id))).toBe("409 wallet_closed");
  const block = await platform
    .callAs()
    .command(`/players/${player.id}/block`, { endsAt: null }, randomUUID());
  expect(describeAnswer(block)).toBe("404 not_found");
  const entries = await readEntries(player.id);
  expect(entries).toMatchObject([
    { result: "not_found", reason: null, reasonErased: true },
    { result: "wallet_closed", reason: null, reasonErased: true },
  ]);
  const { rows } = await sql<{ response: string }>`
    select response::text from platform.admin_command`.execute(platform.database);
  expect(rows.map(({ response }) => response).join("")).not.toContain(REASON);
});
