import { START_ROLES } from "@knit-arcade/contracts";
import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

/** What Payload does not derive from its collections: the roles of the start, and the protection of the audit. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const [name, permissions] of Object.entries(START_ROLES)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one connection runs one statement after the other
    await db.execute(sql`
      with created as (
        insert into cms.roles (name, protected) values (${name}, ${name === "Owner"}) returning id
      )
      insert into cms.roles_permissions ("order", parent_id, value)
      select position, created.id, permission::cms.enum_roles_permissions
      from created, unnest(string_to_array(${permissions.join(",")}, ','))
        with ordinality as given (permission, position)`);
  }

  await db.execute(sql`
    create function cms.protect_audit_entry() returns trigger language plpgsql as $$
    begin
      if tg_op = 'DELETE' and old.at <= now() - interval '730 days' then
        return old;
      end if;
      raise exception 'An entry of the audit cannot be changed, and is kept for 730 days';
    end $$`);
  await db.execute(sql`
    create trigger protect before update or delete on cms.audit_entries
    for each row execute function cms.protect_audit_entry()`);
  await db.execute(sql`
    create trigger protect_all before truncate on cms.audit_entries
    for each statement execute function cms.protect_audit_entry()`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`drop function cms.protect_audit_entry() cascade`);
  await db.execute(sql`delete from cms.roles`);
}
