import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_seasons_theme" AS ENUM('classic', 'spring', 'summer', 'autumn', 'winter');
  CREATE TYPE "cms"."enum__seasons_v_version_theme" AS ENUM('classic', 'spring', 'summer', 'autumn', 'winter');
  CREATE TABLE "cms"."seasons" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"season_id" varchar,
  	"theme" "cms"."enum_seasons_theme",
  	"level_track_id" varchar,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."seasons_locales" (
  	"name" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."seasons_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_seasons_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_season_id" varchar,
  	"version_theme" "cms"."enum__seasons_v_version_theme",
  	"version_level_track_id" varchar,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_seasons_v_locales" (
  	"version_name" varchar,
  	"version_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_seasons_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."seasons" ADD CONSTRAINT "seasons_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."seasons_locales" ADD CONSTRAINT "seasons_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."seasons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."seasons_rels" ADD CONSTRAINT "seasons_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."seasons"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."seasons_rels" ADD CONSTRAINT "seasons_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_seasons_v" ADD CONSTRAINT "_seasons_v_parent_id_seasons_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."seasons"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_seasons_v" ADD CONSTRAINT "_seasons_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_seasons_v_locales" ADD CONSTRAINT "_seasons_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_seasons_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_seasons_v_rels" ADD CONSTRAINT "_seasons_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_seasons_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_seasons_v_rels" ADD CONSTRAINT "_seasons_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "seasons_saved_by_idx" ON "cms"."seasons" USING btree ("saved_by_id");
  CREATE INDEX "seasons_updated_at_idx" ON "cms"."seasons" USING btree ("updated_at");
  CREATE INDEX "seasons_created_at_idx" ON "cms"."seasons" USING btree ("created_at");
  CREATE UNIQUE INDEX "seasons_locales_parent_id_locale_unique" ON "cms"."seasons_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "seasons_rels_order_idx" ON "cms"."seasons_rels" USING btree ("order");
  CREATE INDEX "seasons_rels_parent_idx" ON "cms"."seasons_rels" USING btree ("parent_id");
  CREATE INDEX "seasons_rels_path_idx" ON "cms"."seasons_rels" USING btree ("path");
  CREATE INDEX "seasons_rels_administrators_id_idx" ON "cms"."seasons_rels" USING btree ("administrators_id");
  CREATE INDEX "_seasons_v_parent_idx" ON "cms"."_seasons_v" USING btree ("parent_id");
  CREATE INDEX "_seasons_v_version_version_saved_by_idx" ON "cms"."_seasons_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_seasons_v_version_version_updated_at_idx" ON "cms"."_seasons_v" USING btree ("version_updated_at");
  CREATE INDEX "_seasons_v_version_version_created_at_idx" ON "cms"."_seasons_v" USING btree ("version_created_at");
  CREATE INDEX "_seasons_v_created_at_idx" ON "cms"."_seasons_v" USING btree ("created_at");
  CREATE INDEX "_seasons_v_updated_at_idx" ON "cms"."_seasons_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_seasons_v_locales_parent_id_locale_unique" ON "cms"."_seasons_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_seasons_v_rels_order_idx" ON "cms"."_seasons_v_rels" USING btree ("order");
  CREATE INDEX "_seasons_v_rels_parent_idx" ON "cms"."_seasons_v_rels" USING btree ("parent_id");
  CREATE INDEX "_seasons_v_rels_path_idx" ON "cms"."_seasons_v_rels" USING btree ("path");
  CREATE INDEX "_seasons_v_rels_administrators_id_idx" ON "cms"."_seasons_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."seasons" CASCADE;
  DROP TABLE "cms"."seasons_locales" CASCADE;
  DROP TABLE "cms"."seasons_rels" CASCADE;
  DROP TABLE "cms"."_seasons_v" CASCADE;
  DROP TABLE "cms"."_seasons_v_locales" CASCADE;
  DROP TABLE "cms"."_seasons_v_rels" CASCADE;
  DROP TYPE "cms"."enum_seasons_theme";
  DROP TYPE "cms"."enum__seasons_v_version_theme";`);
}
