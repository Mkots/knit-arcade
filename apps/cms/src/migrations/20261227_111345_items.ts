import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_items_type" AS ENUM('avatar', 'frame', 'background');
  CREATE TYPE "cms"."enum_items_rarity" AS ENUM('common', 'rare', 'epic');
  CREATE TYPE "cms"."enum_items_origin" AS ENUM('shop', 'level', 'starter');
  CREATE TYPE "cms"."enum__items_v_version_type" AS ENUM('avatar', 'frame', 'background');
  CREATE TYPE "cms"."enum__items_v_version_rarity" AS ENUM('common', 'rare', 'epic');
  CREATE TYPE "cms"."enum__items_v_version_origin" AS ENUM('shop', 'level', 'starter');
  CREATE TABLE "cms"."items" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"type" "cms"."enum_items_type",
  	"rarity" "cms"."enum_items_rarity",
  	"origin" "cms"."enum_items_origin",
  	"picture_id" uuid,
  	"picture_kept" jsonb,
  	"sale_starts_at" timestamp(3) with time zone,
  	"sale_ends_at" timestamp(3) with time zone,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."items_locales" (
  	"name" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."items_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_items_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_type" "cms"."enum__items_v_version_type",
  	"version_rarity" "cms"."enum__items_v_version_rarity",
  	"version_origin" "cms"."enum__items_v_version_origin",
  	"version_picture_id" uuid,
  	"version_picture_kept" jsonb,
  	"version_sale_starts_at" timestamp(3) with time zone,
  	"version_sale_ends_at" timestamp(3) with time zone,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_items_v_locales" (
  	"version_name" varchar,
  	"version_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_items_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."items" ADD CONSTRAINT "items_picture_id_pictures_id_fk" FOREIGN KEY ("picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."items" ADD CONSTRAINT "items_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."items_locales" ADD CONSTRAINT "items_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."items_rels" ADD CONSTRAINT "items_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."items_rels" ADD CONSTRAINT "items_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_items_v" ADD CONSTRAINT "_items_v_parent_id_items_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."items"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_items_v" ADD CONSTRAINT "_items_v_version_picture_id_pictures_id_fk" FOREIGN KEY ("version_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_items_v" ADD CONSTRAINT "_items_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_items_v_locales" ADD CONSTRAINT "_items_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_items_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_items_v_rels" ADD CONSTRAINT "_items_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_items_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_items_v_rels" ADD CONSTRAINT "_items_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "items_picture_idx" ON "cms"."items" USING btree ("picture_id");
  CREATE INDEX "items_saved_by_idx" ON "cms"."items" USING btree ("saved_by_id");
  CREATE INDEX "items_updated_at_idx" ON "cms"."items" USING btree ("updated_at");
  CREATE INDEX "items_created_at_idx" ON "cms"."items" USING btree ("created_at");
  CREATE UNIQUE INDEX "items_locales_parent_id_locale_unique" ON "cms"."items_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "items_rels_order_idx" ON "cms"."items_rels" USING btree ("order");
  CREATE INDEX "items_rels_parent_idx" ON "cms"."items_rels" USING btree ("parent_id");
  CREATE INDEX "items_rels_path_idx" ON "cms"."items_rels" USING btree ("path");
  CREATE INDEX "items_rels_administrators_id_idx" ON "cms"."items_rels" USING btree ("administrators_id");
  CREATE INDEX "_items_v_parent_idx" ON "cms"."_items_v" USING btree ("parent_id");
  CREATE INDEX "_items_v_version_version_picture_idx" ON "cms"."_items_v" USING btree ("version_picture_id");
  CREATE INDEX "_items_v_version_version_saved_by_idx" ON "cms"."_items_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_items_v_version_version_updated_at_idx" ON "cms"."_items_v" USING btree ("version_updated_at");
  CREATE INDEX "_items_v_version_version_created_at_idx" ON "cms"."_items_v" USING btree ("version_created_at");
  CREATE INDEX "_items_v_created_at_idx" ON "cms"."_items_v" USING btree ("created_at");
  CREATE INDEX "_items_v_updated_at_idx" ON "cms"."_items_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_items_v_locales_parent_id_locale_unique" ON "cms"."_items_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_items_v_rels_order_idx" ON "cms"."_items_v_rels" USING btree ("order");
  CREATE INDEX "_items_v_rels_parent_idx" ON "cms"."_items_v_rels" USING btree ("parent_id");
  CREATE INDEX "_items_v_rels_path_idx" ON "cms"."_items_v_rels" USING btree ("path");
  CREATE INDEX "_items_v_rels_administrators_id_idx" ON "cms"."_items_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."items" CASCADE;
  DROP TABLE "cms"."items_locales" CASCADE;
  DROP TABLE "cms"."items_rels" CASCADE;
  DROP TABLE "cms"."_items_v" CASCADE;
  DROP TABLE "cms"."_items_v_locales" CASCADE;
  DROP TABLE "cms"."_items_v_rels" CASCADE;
  DROP TYPE "cms"."enum_items_type";
  DROP TYPE "cms"."enum_items_rarity";
  DROP TYPE "cms"."enum_items_origin";
  DROP TYPE "cms"."enum__items_v_version_type";
  DROP TYPE "cms"."enum__items_v_version_rarity";
  DROP TYPE "cms"."enum__items_v_version_origin";`);
}
