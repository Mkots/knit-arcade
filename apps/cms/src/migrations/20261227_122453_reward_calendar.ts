import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "cms"."calendars_days" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"entry_day" numeric,
  	"entry_picture_id" uuid,
  	"entry_picture_kept" jsonb,
  	"_uuid" varchar
  );
  
  CREATE TABLE "cms"."calendars_days_locales" (
  	"entry_text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."calendars" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"month" varchar,
  	"picture_id" uuid,
  	"picture_kept" jsonb,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."calendars_locales" (
  	"title" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."calendars_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_calendars_v_version_days" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"entry_day" numeric,
  	"entry_picture_id" uuid,
  	"entry_picture_kept" jsonb,
  	"_uuid" varchar
  );
  
  CREATE TABLE "cms"."_calendars_v_version_days_locales" (
  	"entry_text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_calendars_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_month" varchar,
  	"version_picture_id" uuid,
  	"version_picture_kept" jsonb,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_calendars_v_locales" (
  	"version_title" varchar,
  	"version_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_calendars_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."calendars_days" ADD CONSTRAINT "calendars_days_entry_picture_id_pictures_id_fk" FOREIGN KEY ("entry_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."calendars_days" ADD CONSTRAINT "calendars_days_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."calendars"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."calendars_days_locales" ADD CONSTRAINT "calendars_days_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."calendars_days"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."calendars" ADD CONSTRAINT "calendars_picture_id_pictures_id_fk" FOREIGN KEY ("picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."calendars" ADD CONSTRAINT "calendars_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."calendars_locales" ADD CONSTRAINT "calendars_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."calendars"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."calendars_rels" ADD CONSTRAINT "calendars_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."calendars"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."calendars_rels" ADD CONSTRAINT "calendars_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_version_days" ADD CONSTRAINT "_calendars_v_version_days_entry_picture_id_pictures_id_fk" FOREIGN KEY ("entry_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_version_days" ADD CONSTRAINT "_calendars_v_version_days_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_calendars_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_version_days_locales" ADD CONSTRAINT "_calendars_v_version_days_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_calendars_v_version_days"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v" ADD CONSTRAINT "_calendars_v_parent_id_calendars_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."calendars"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v" ADD CONSTRAINT "_calendars_v_version_picture_id_pictures_id_fk" FOREIGN KEY ("version_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v" ADD CONSTRAINT "_calendars_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_locales" ADD CONSTRAINT "_calendars_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_calendars_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_rels" ADD CONSTRAINT "_calendars_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_calendars_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_calendars_v_rels" ADD CONSTRAINT "_calendars_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "calendars_days_order_idx" ON "cms"."calendars_days" USING btree ("_order");
  CREATE INDEX "calendars_days_parent_id_idx" ON "cms"."calendars_days" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "calendars_days_parent_uuid_idx" ON "cms"."calendars_days" USING btree ("_parent_id","_uuid");
  CREATE INDEX "calendars_days_entry_entry_picture_idx" ON "cms"."calendars_days" USING btree ("entry_picture_id");
  CREATE UNIQUE INDEX "calendars_days_locales_parent_id_locale_unique" ON "cms"."calendars_days_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "calendars_picture_idx" ON "cms"."calendars" USING btree ("picture_id");
  CREATE INDEX "calendars_saved_by_idx" ON "cms"."calendars" USING btree ("saved_by_id");
  CREATE INDEX "calendars_updated_at_idx" ON "cms"."calendars" USING btree ("updated_at");
  CREATE INDEX "calendars_created_at_idx" ON "cms"."calendars" USING btree ("created_at");
  CREATE UNIQUE INDEX "calendars_locales_parent_id_locale_unique" ON "cms"."calendars_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "calendars_rels_order_idx" ON "cms"."calendars_rels" USING btree ("order");
  CREATE INDEX "calendars_rels_parent_idx" ON "cms"."calendars_rels" USING btree ("parent_id");
  CREATE INDEX "calendars_rels_path_idx" ON "cms"."calendars_rels" USING btree ("path");
  CREATE INDEX "calendars_rels_administrators_id_idx" ON "cms"."calendars_rels" USING btree ("administrators_id");
  CREATE INDEX "_calendars_v_version_days_order_idx" ON "cms"."_calendars_v_version_days" USING btree ("_order");
  CREATE INDEX "_calendars_v_version_days_parent_id_idx" ON "cms"."_calendars_v_version_days" USING btree ("_parent_id");
  CREATE INDEX "_calendars_v_version_days_entry_entry_picture_idx" ON "cms"."_calendars_v_version_days" USING btree ("entry_picture_id");
  CREATE UNIQUE INDEX "_calendars_v_version_days_locales_parent_id_locale_unique" ON "cms"."_calendars_v_version_days_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_calendars_v_parent_idx" ON "cms"."_calendars_v" USING btree ("parent_id");
  CREATE INDEX "_calendars_v_version_version_picture_idx" ON "cms"."_calendars_v" USING btree ("version_picture_id");
  CREATE INDEX "_calendars_v_version_version_saved_by_idx" ON "cms"."_calendars_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_calendars_v_version_version_updated_at_idx" ON "cms"."_calendars_v" USING btree ("version_updated_at");
  CREATE INDEX "_calendars_v_version_version_created_at_idx" ON "cms"."_calendars_v" USING btree ("version_created_at");
  CREATE INDEX "_calendars_v_created_at_idx" ON "cms"."_calendars_v" USING btree ("created_at");
  CREATE INDEX "_calendars_v_updated_at_idx" ON "cms"."_calendars_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_calendars_v_locales_parent_id_locale_unique" ON "cms"."_calendars_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_calendars_v_rels_order_idx" ON "cms"."_calendars_v_rels" USING btree ("order");
  CREATE INDEX "_calendars_v_rels_parent_idx" ON "cms"."_calendars_v_rels" USING btree ("parent_id");
  CREATE INDEX "_calendars_v_rels_path_idx" ON "cms"."_calendars_v_rels" USING btree ("path");
  CREATE INDEX "_calendars_v_rels_administrators_id_idx" ON "cms"."_calendars_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."calendars_days" CASCADE;
  DROP TABLE "cms"."calendars_days_locales" CASCADE;
  DROP TABLE "cms"."calendars" CASCADE;
  DROP TABLE "cms"."calendars_locales" CASCADE;
  DROP TABLE "cms"."calendars_rels" CASCADE;
  DROP TABLE "cms"."_calendars_v_version_days" CASCADE;
  DROP TABLE "cms"."_calendars_v_version_days_locales" CASCADE;
  DROP TABLE "cms"."_calendars_v" CASCADE;
  DROP TABLE "cms"."_calendars_v_locales" CASCADE;
  DROP TABLE "cms"."_calendars_v_rels" CASCADE;`);
}
