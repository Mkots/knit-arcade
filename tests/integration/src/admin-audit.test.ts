import { type AdminOperations, removeOldRecords } from "@knit-arcade/api/administration";
import { createDatabase, type Database } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  type Administration,
  createTournaments,
  describeAnswer,
  readAuditPage,
  startAdministration,
} from "./admin-support.ts";
import { administrator, newId } from "./platform-stand-ins.ts";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let database: Database;
let entryId: string;

beforeAll(async () => {
  postgres = await startPostgres();
  await migrate(postgres.getConnectionUri());
  database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
});
afterAll(async () => {
  await database.destroy();
  await postgres.stop();
});

/** Writes an entry that is this many days old. */
async function addEntry(days: number): Promise<string> {
  const entry = newId();
  await sql`
    insert into platform.admin_audit_entry
      (id, at, administrator_id, administrator_name, action, target_type, target_id, reason, result, details)
    values (${entry}, now() - make_interval(days => ${days}), ${administrator.sub}, ${administrator.name},
      'player.block', 'player', ${newId()}, 'Several accounts', 'done', '{"nickname":"Otter","amount":5}')
  `.execute(database);
  return entry;
}

describe("The database", () => {
  beforeEach(async () => {
    entryId = await addEntry(0);
  });

  it.each([
    "reason = 'Another reason'",
    "reason = null",
    "result = 'refused'",
    "reason = null, reason_erased_at = now(), administrator_name = 'Nobody', details = details - 'nickname'",
    "reason = null, reason_erased_at = now(), details = '{}'",
    "reason = null, reason_erased_at = now()",
  ])("refuses to change an entry of the audit with %s", async (change) => {
    const update = sql`update platform.admin_audit_entry set ${sql.raw(change)} where id = ${entryId}`;
    await expect(update.execute(database)).rejects.toThrow("cannot be changed");
  });

  it("only lets the reason and the name of the person be erased, and only once", async () => {
    const erase = sql`
      update platform.admin_audit_entry
      set reason = null, reason_erased_at = now(), details = details - 'nickname' - 'email'
      where id = ${entryId}`;
    await erase.execute(database);
    const { rows } = await sql`
      select reason, details from platform.admin_audit_entry where id = ${entryId}`.execute(
      database,
    );
    expect(rows).toEqual([{ reason: null, details: { amount: 5 } }]);
    await expect(erase.execute(database)).rejects.toThrow("cannot be changed");
  });

  it("keeps an entry for 730 days, and never empties the table", async () => {
    const remove = (entry: string) =>
      sql`delete from platform.admin_audit_entry where id = ${entry}`.execute(database);
    await expect(remove(await addEntry(729))).rejects.toThrow("730 days");
    expect((await remove(await addEntry(731))).numAffectedRows).toBe(1n);
    await expect(sql`truncate platform.admin_audit_entry`.execute(database)).rejects.toThrow(
      "cannot be emptied",
    );
  });
});

describe("The housekeeping", () => {
  it("removes entries after 730 days and keys after 30 days", async () => {
    const [old, young] = [await addEntry(731), await addEntry(729)];
    const addKey = async (days: number) => {
      const key = newId();
      await sql`
        insert into platform.admin_command values
          (${key}, ${administrator.sub}, '', 200, '{}', now() - make_interval(days => ${days}))
      `.execute(database);
      return key;
    };
    const [oldKey, youngKey] = [await addKey(31), await addKey(29)];
    await removeOldRecords({ database, clock: () => new Date() });
    const { rows } = await sql<{ id: string }>`
      select id::text from platform.admin_audit_entry
      union all select key::text from platform.admin_command`.execute(database);
    const kept = rows.map((row) => row.id);
    expect(kept).toEqual(expect.arrayContaining([young, youngKey]));
    expect(kept).not.toContain(old);
    expect(kept).not.toContain(oldKey);
  });
});

describe("The audit of the platform", () => {
  const tournaments = createTournaments();
  let breaksAfterwards = false;
  let platform: Administration;

  beforeAll(async () => {
    const { cancelTournament } = tournaments;
    platform = await startAdministration({
      operations: {
        cancelTournament,
        sessionsForAdmin: () => Promise.resolve({ status: "found", entries: [], next: null }),
      },
    });
    const { operations } = platform.platformOptions;
    const { adjustBalance } = operations;
    const breakable: AdminOperations["adjustBalance"] = async (tx, command) => {
      const done = await adjustBalance(tx, command);
      if (breaksAfterwards) throw new Error("The process fails here");
      return done;
    };
    operations.adjustBalance = breakable;
  });
  afterAll(async () => platform[Symbol.asyncDispose]());

  const publish = async (id: string, version: number, document: object | null) =>
    platform
      .callAs()
      .send("PUT", `/internal/v1/definitions/achievement/${id}/versions/${version}`, { document });

  // [test:content-management/fr-020#1]
  it("has each kind of action, and can be filtered", async () => {
    const jonas = { sub: newId(), name: "Jonas" };
    const { id: player, email } = await platform.createPlayer();
    const [achievement, tournament] = [newId(), tournaments.newTournament()];
    const mara = platform.callAs();
    const start = platform.now().toISOString().slice(0, 10);

    await publish(achievement, 1, { name: "Cap", rarity: "common" });
    await publish(achievement, 2, { name: "Taken", rarity: "common" });
    await publish(achievement, 3, null);
    await mara.search("email", email);
    await mara.command(`/players/${player}/block`, { endsAt: null });
    await mara.command(`/players/${player}/unblock`, {});
    await mara.get(`/players/${player}/transactions`);
    await mara.get(`/players/${player}/sessions`);
    await mara.command(`/tournaments/${tournament}/cancel`, {});
    await mara.command("/switches/shop", { open: true });
    platform.advance(86_400_000);
    const adjustment = { currency: "beads", amount: 500 };
    await platform.callAs(undefined, jonas).command(`/players/${player}/adjustments`, adjustment);
    await platform.callAs([], jonas).command(`/players/${player}/adjustments`, adjustment);

    const read = async (query = "") =>
      (await readAuditPage(platform, query)).entries.map(
        ({ action, result }) => `${action} ${result}`,
      );
    const byJonas = ["wallet.adjust forbidden", "wallet.adjust done"];
    const ofPlayer = [
      "sessions.read done",
      "wallet.read done",
      "player.unblock done",
      "player.block done",
      "player.search done",
    ];
    expect(await read()).toEqual([
      ...byJonas,
      "switch.change done",
      "tournament.cancel done",
      ...ofPlayer,
      "definition.withdraw done",
      "definition.publish definition_refused",
      "definition.publish done",
    ]);
    expect(await read(`?administratorId=${jonas.sub}`)).toEqual(byJonas);
    expect(await read("?action=wallet.adjust")).toEqual(byJonas);
    expect(await read(`?targetId=${player}`)).toEqual([...byJonas, ...ofPlayer]);
    expect(await read(`?targetId=${player}&to=${start}`)).toEqual(ofPlayer);
    expect(
      await read(`?targetId=${player}&from=${platform.now().toISOString().slice(0, 10)}`),
    ).toEqual(byJonas);

    const { entries } = await readAuditPage(platform, "?action=wallet.adjust");
    expect(entries[1]).toEqual({
      id: expect.any(String),
      at: platform.now().toISOString(),
      administrator: { id: jonas.sub, name: "Jonas" },
      action: "wallet.adjust",
      target: { type: "player", id: player },
      reason: "Lost prize after the failure of 4 January",
      result: "done",
      details: adjustment,
    });
    const everything = JSON.stringify((await readAuditPage(platform)).entries);
    expect(everything).not.toMatch(/@|Bearer|eyJ|https?:/);
    expect(describeAnswer(await platform.callAs(["players.read"]).get("/audit"))).toBe(
      "403 forbidden",
    );
  });

  it("is read 50 entries at a time, and none is missing or there twice", async () => {
    const { id } = await platform.createPlayer();
    for (let index = 0; index < 60; index += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- all have the same time
      await platform.callAs().get(`/players/${id}/transactions`);
    }
    const first = await readAuditPage(platform, `?targetId=${id}`);
    const second = await readAuditPage(platform, `?targetId=${id}&cursor=${first.next}`);
    expect([first.entries.length, second.entries.length, second.next]).toEqual([50, 10, null]);
    expect(new Set([...first.entries, ...second.entries].map((entry) => entry.id)).size).toBe(60);
  });

  // [test:content-management/fr-020-together#1]
  it("has no entry of an adjustment that fails after the ledger was written", async () => {
    const { id } = await platform.createPlayer();
    const key = newId();
    const adjust = async () =>
      platform
        .callAs()
        .command(`/players/${id}/adjustments`, { currency: "beads", amount: 5 }, key);
    breaksAfterwards = true;
    try {
      expect(describeAnswer(await adjust())).toBe("500 internal_error");
    } finally {
      breaksAfterwards = false;
    }
    expect(await platform.balances(id)).toMatchObject({ beads: 1000 });
    expect((await readAuditPage(platform, `?targetId=${id}`)).entries).toEqual([]);
    expect((await adjust()).status).toBe(200);
    expect((await adjust()).status).toBe(200);
    expect(await platform.balances(id)).toMatchObject({ beads: 1005 });
    expect((await readAuditPage(platform, `?targetId=${id}`)).entries).toHaveLength(1);
  });

  // [test:content-management/fr-020-outdated#1]
  it("has the refusal of version 3 that arrives after version 4 was accepted", async () => {
    const id = newId();
    await publish(id, 4, { name: "Hat", rarity: "rare" });
    expect(describeAnswer(await publish(id, 3, { name: "Old hat", rarity: "rare" }))).toBe(
      "409 version_outdated",
    );
    expect((await readAuditPage(platform, `?targetId=${id}`)).entries).toMatchObject([
      {
        action: "definition.publish",
        administrator: { name: administrator.name },
        target: { type: "achievement", id },
        result: "version_outdated",
        details: { version: 3, currentVersion: 4 },
      },
      { result: "done", details: { version: 4 } },
    ]);
  });
});
