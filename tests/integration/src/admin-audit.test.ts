import { createDatabase, type Database } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { administrator, newId } from "./platform-stand-ins.ts";

let postgres: Awaited<ReturnType<typeof startPostgres>>;
let database: Database;
let id: string;

beforeAll(async () => {
  postgres = await startPostgres();
  await migrate(postgres.getConnectionUri());
  database = createDatabase({ url: postgres.getConnectionUri(), onError: () => {} });
});
afterAll(async () => {
  await database.destroy();
  await postgres.stop();
});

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
    id = await addEntry(0);
  });

  it.each([
    "reason = 'Another reason'",
    "reason = null",
    "result = 'refused'",
    "reason = null, reason_erased_at = now(), administrator_name = 'Nobody', details = details - 'nickname'",
    "reason = null, reason_erased_at = now(), details = '{}'",
    "reason = null, reason_erased_at = now()",
  ])("refuses to change an entry of the audit with %s", async (change) => {
    const update = sql`update platform.admin_audit_entry set ${sql.raw(change)} where id = ${id}`;
    await expect(update.execute(database)).rejects.toThrow("cannot be changed");
  });

  it("only lets the reason and the name of the person be erased, and only once", async () => {
    const erase = sql`
      update platform.admin_audit_entry
      set reason = null, reason_erased_at = now(), details = details - 'nickname' - 'email'
      where id = ${id}`;
    await erase.execute(database);
    const { rows } = await sql`
      select reason, details from platform.admin_audit_entry where id = ${id}`.execute(database);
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
