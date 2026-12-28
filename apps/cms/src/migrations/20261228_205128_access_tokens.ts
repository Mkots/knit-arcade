import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_access_tokens_permissions" AS ENUM('content.edit', 'content.publish', 'catalog.edit', 'catalog.publish', 'rewards.edit', 'rewards.publish', 'tournaments.edit', 'tournaments.publish');
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'publication.request' BEFORE 'publication.refuse';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'token.create';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'token.revoke';
  CREATE TABLE "cms"."access_tokens_permissions" (
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"value" "cms"."enum_access_tokens_permissions",
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL
  );
  
  CREATE TABLE "cms"."access_tokens" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"name" varchar NOT NULL,
  	"administrator_id" uuid NOT NULL,
  	"hash" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"last_used_at" timestamp(3) with time zone,
  	"revoked_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."access_tokens_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."pictures" ADD COLUMN "upload_key" varchar;
  ALTER TABLE "cms"."publications" ADD COLUMN "access_token_id" uuid;
  ALTER TABLE "cms"."access_tokens_permissions" ADD CONSTRAINT "access_tokens_permissions_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."access_tokens"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."access_tokens" ADD CONSTRAINT "access_tokens_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."access_tokens_rels" ADD CONSTRAINT "access_tokens_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."access_tokens"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."access_tokens_rels" ADD CONSTRAINT "access_tokens_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "access_tokens_permissions_order_idx" ON "cms"."access_tokens_permissions" USING btree ("order");
  CREATE INDEX "access_tokens_permissions_parent_idx" ON "cms"."access_tokens_permissions" USING btree ("parent_id");
  CREATE INDEX "access_tokens_administrator_idx" ON "cms"."access_tokens" USING btree ("administrator_id");
  CREATE UNIQUE INDEX "access_tokens_hash_idx" ON "cms"."access_tokens" USING btree ("hash");
  CREATE INDEX "access_tokens_updated_at_idx" ON "cms"."access_tokens" USING btree ("updated_at");
  CREATE INDEX "access_tokens_created_at_idx" ON "cms"."access_tokens" USING btree ("created_at");
  CREATE INDEX "access_tokens_rels_order_idx" ON "cms"."access_tokens_rels" USING btree ("order");
  CREATE INDEX "access_tokens_rels_parent_idx" ON "cms"."access_tokens_rels" USING btree ("parent_id");
  CREATE INDEX "access_tokens_rels_path_idx" ON "cms"."access_tokens_rels" USING btree ("path");
  CREATE INDEX "access_tokens_rels_administrators_id_idx" ON "cms"."access_tokens_rels" USING btree ("administrators_id");
  ALTER TABLE "cms"."publications" ADD CONSTRAINT "publications_access_token_id_access_tokens_id_fk" FOREIGN KEY ("access_token_id") REFERENCES "cms"."access_tokens"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "pictures_upload_key_idx" ON "cms"."pictures" USING btree ("upload_key");
  CREATE INDEX "publications_access_token_idx" ON "cms"."publications" USING btree ("access_token_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cms"."access_tokens_permissions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "cms"."access_tokens" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "cms"."access_tokens_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "cms"."access_tokens_permissions" CASCADE;
  DROP TABLE "cms"."access_tokens" CASCADE;
  DROP TABLE "cms"."access_tokens_rels" CASCADE;
  ALTER TABLE "cms"."publications" DROP CONSTRAINT IF EXISTS "publications_access_token_id_access_tokens_id_fk";
  
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "action" SET DATA TYPE text;
  DROP TYPE "cms"."enum_audit_entries_action";
  CREATE TYPE "cms"."enum_audit_entries_action" AS ENUM('document.save', 'picture.upload', 'picture.delete', 'publication.refuse', 'schedule.create', 'schedule.cancel', 'schedule.refuse', 'command.refused', 'sign-in', 'sign-out', 'administrator.create', 'administrator.link', 'administrator.password', 'administrator.change', 'administrator.deactivate', 'administrator.reactivate', 'administrator.delete', 'role.create', 'role.change', 'role.delete');
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "action" SET DATA TYPE "cms"."enum_audit_entries_action" USING "action"::"cms"."enum_audit_entries_action";
  DROP INDEX "cms"."pictures_upload_key_idx";
  DROP INDEX "cms"."publications_access_token_idx";
  ALTER TABLE "cms"."pictures" DROP COLUMN "upload_key";
  ALTER TABLE "cms"."publications" DROP COLUMN "access_token_id";
  DROP TYPE "cms"."enum_access_tokens_permissions";`);
}
