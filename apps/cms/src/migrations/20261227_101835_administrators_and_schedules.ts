import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "cms"."enum_publications_state" ADD VALUE 'scheduled' BEFORE 'waiting';
  ALTER TYPE "cms"."enum_publications_state" ADD VALUE 'failed';
  ALTER TYPE "cms"."enum_publications_state" ADD VALUE 'cancelled';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'schedule.create';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'schedule.cancel';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'schedule.refuse';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'command.refused';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'sign-in';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'sign-out';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.create';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.link';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.password';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.change';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.deactivate';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.reactivate';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'administrator.delete';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'role.create';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'role.change';
  ALTER TYPE "cms"."enum_audit_entries_action" ADD VALUE 'role.delete';
  ALTER TABLE "cms"."payload_locked_documents" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "cms"."payload_locked_documents_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "cms"."payload_locked_documents" CASCADE;
  DROP TABLE "cms"."payload_locked_documents_rels" CASCADE;
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "name" DROP NOT NULL;
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "target_id" DROP NOT NULL;
  ALTER TABLE "cms"."publications" ADD COLUMN "is_scheduled" boolean DEFAULT false NOT NULL;
  ALTER TABLE "cms"."publications" ADD COLUMN "verify_at" timestamp(3) with time zone;
  ALTER TABLE "cms"."audit_entries" ADD COLUMN "reason" varchar;`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "cms"."payload_locked_documents" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"pictures_id" uuid,
  	"publications_id" uuid,
  	"administrators_id" uuid,
  	"roles_id" uuid,
  	"audit_entries_id" uuid
  );
  
  ALTER TABLE "cms"."publications" ALTER COLUMN "state" SET DATA TYPE text;
  DROP TYPE "cms"."enum_publications_state";
  CREATE TYPE "cms"."enum_publications_state" AS ENUM('waiting', 'sending', 'accepted', 'refused', 'outdated');
  ALTER TABLE "cms"."publications" ALTER COLUMN "state" SET DATA TYPE "cms"."enum_publications_state" USING "state"::"cms"."enum_publications_state";
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "action" SET DATA TYPE text;
  DROP TYPE "cms"."enum_audit_entries_action";
  CREATE TYPE "cms"."enum_audit_entries_action" AS ENUM('document.save', 'picture.upload', 'picture.delete', 'publication.refuse');
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "action" SET DATA TYPE "cms"."enum_audit_entries_action" USING "action"::"cms"."enum_audit_entries_action";
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "name" SET NOT NULL;
  ALTER TABLE "cms"."audit_entries" ALTER COLUMN "target_id" SET NOT NULL;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pictures_fk" FOREIGN KEY ("pictures_id") REFERENCES "cms"."pictures"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "cms"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_roles_fk" FOREIGN KEY ("roles_id") REFERENCES "cms"."roles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_audit_entries_fk" FOREIGN KEY ("audit_entries_id") REFERENCES "cms"."audit_entries"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "cms"."payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "cms"."payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "cms"."payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "cms"."payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "cms"."payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "cms"."payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_pictures_id_idx" ON "cms"."payload_locked_documents_rels" USING btree ("pictures_id");
  CREATE INDEX "payload_locked_documents_rels_publications_id_idx" ON "cms"."payload_locked_documents_rels" USING btree ("publications_id");
  CREATE INDEX "payload_locked_documents_rels_administrators_id_idx" ON "cms"."payload_locked_documents_rels" USING btree ("administrators_id");
  CREATE INDEX "payload_locked_documents_rels_roles_id_idx" ON "cms"."payload_locked_documents_rels" USING btree ("roles_id");
  CREATE INDEX "payload_locked_documents_rels_audit_entries_id_idx" ON "cms"."payload_locked_documents_rels" USING btree ("audit_entries_id");
  ALTER TABLE "cms"."publications" DROP COLUMN "is_scheduled";
  ALTER TABLE "cms"."publications" DROP COLUMN "verify_at";
  ALTER TABLE "cms"."audit_entries" DROP COLUMN "reason";`);
}
