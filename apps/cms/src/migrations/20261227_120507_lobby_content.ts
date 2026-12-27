import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_banners_target_kind" AS ENUM('place', 'game', 'tournament', 'page');
  CREATE TYPE "cms"."enum_banners_target_place" AS ENUM('games', 'tournaments', 'rewards', 'shop', 'rankings', 'profile', 'register');
  CREATE TYPE "cms"."enum_banners_audience" AS ENUM('guests', 'players', 'everybody');
  CREATE TYPE "cms"."enum__banners_v_version_target_kind" AS ENUM('place', 'game', 'tournament', 'page');
  CREATE TYPE "cms"."enum__banners_v_version_target_place" AS ENUM('games', 'tournaments', 'rewards', 'shop', 'rankings', 'profile', 'register');
  CREATE TYPE "cms"."enum__banners_v_version_audience" AS ENUM('guests', 'players', 'everybody');
  CREATE TYPE "cms"."enum_promotions_target_kind" AS ENUM('place', 'game', 'tournament', 'page');
  CREATE TYPE "cms"."enum_promotions_target_place" AS ENUM('games', 'tournaments', 'rewards', 'shop', 'rankings', 'profile', 'register');
  CREATE TYPE "cms"."enum_promotions_audience" AS ENUM('guests', 'players', 'everybody');
  CREATE TYPE "cms"."enum__promotions_v_version_target_kind" AS ENUM('place', 'game', 'tournament', 'page');
  CREATE TYPE "cms"."enum__promotions_v_version_target_place" AS ENUM('games', 'tournaments', 'rewards', 'shop', 'rankings', 'profile', 'register');
  CREATE TYPE "cms"."enum__promotions_v_version_audience" AS ENUM('guests', 'players', 'everybody');
  CREATE TABLE "cms"."banners" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"pictures_phone_id" uuid,
  	"pictures_phone_kept" jsonb,
  	"pictures_desktop_id" uuid,
  	"pictures_desktop_kept" jsonb,
  	"target_kind" "cms"."enum_banners_target_kind",
  	"target_place" "cms"."enum_banners_target_place",
  	"target_identifier" varchar,
  	"audience" "cms"."enum_banners_audience",
  	"levels_from" numeric,
  	"levels_to" numeric,
  	"starts_at" timestamp(3) with time zone,
  	"ends_at" timestamp(3) with time zone,
  	"priority" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."banners_locales" (
  	"title" varchar,
  	"text" varchar,
  	"button" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."banners_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_banners_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_pictures_phone_id" uuid,
  	"version_pictures_phone_kept" jsonb,
  	"version_pictures_desktop_id" uuid,
  	"version_pictures_desktop_kept" jsonb,
  	"version_target_kind" "cms"."enum__banners_v_version_target_kind",
  	"version_target_place" "cms"."enum__banners_v_version_target_place",
  	"version_target_identifier" varchar,
  	"version_audience" "cms"."enum__banners_v_version_audience",
  	"version_levels_from" numeric,
  	"version_levels_to" numeric,
  	"version_starts_at" timestamp(3) with time zone,
  	"version_ends_at" timestamp(3) with time zone,
  	"version_priority" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_banners_v_locales" (
  	"version_title" varchar,
  	"version_text" varchar,
  	"version_button" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_banners_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."promotions" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"picture_id" uuid,
  	"picture_kept" jsonb,
  	"target_kind" "cms"."enum_promotions_target_kind",
  	"target_place" "cms"."enum_promotions_target_place",
  	"target_identifier" varchar,
  	"audience" "cms"."enum_promotions_audience",
  	"levels_from" numeric,
  	"levels_to" numeric,
  	"starts_at" timestamp(3) with time zone,
  	"ends_at" timestamp(3) with time zone,
  	"priority" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."promotions_locales" (
  	"title" varchar,
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."promotions_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_promotions_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_picture_id" uuid,
  	"version_picture_kept" jsonb,
  	"version_target_kind" "cms"."enum__promotions_v_version_target_kind",
  	"version_target_place" "cms"."enum__promotions_v_version_target_place",
  	"version_target_identifier" varchar,
  	"version_audience" "cms"."enum__promotions_v_version_audience",
  	"version_levels_from" numeric,
  	"version_levels_to" numeric,
  	"version_starts_at" timestamp(3) with time zone,
  	"version_ends_at" timestamp(3) with time zone,
  	"version_priority" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_promotions_v_locales" (
  	"version_title" varchar,
  	"version_text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_promotions_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."pages" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"slug" varchar,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."pages_locales" (
  	"title" varchar,
  	"description" varchar,
  	"blocks" jsonb,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."pages_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_pages_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_slug" varchar,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_pages_v_locales" (
  	"version_title" varchar,
  	"version_description" varchar,
  	"version_blocks" jsonb,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_pages_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."banners" ADD CONSTRAINT "banners_pictures_phone_id_pictures_id_fk" FOREIGN KEY ("pictures_phone_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."banners" ADD CONSTRAINT "banners_pictures_desktop_id_pictures_id_fk" FOREIGN KEY ("pictures_desktop_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."banners" ADD CONSTRAINT "banners_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."banners_locales" ADD CONSTRAINT "banners_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."banners"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."banners_rels" ADD CONSTRAINT "banners_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."banners"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."banners_rels" ADD CONSTRAINT "banners_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v" ADD CONSTRAINT "_banners_v_parent_id_banners_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."banners"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v" ADD CONSTRAINT "_banners_v_version_pictures_phone_id_pictures_id_fk" FOREIGN KEY ("version_pictures_phone_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v" ADD CONSTRAINT "_banners_v_version_pictures_desktop_id_pictures_id_fk" FOREIGN KEY ("version_pictures_desktop_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v" ADD CONSTRAINT "_banners_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v_locales" ADD CONSTRAINT "_banners_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_banners_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v_rels" ADD CONSTRAINT "_banners_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_banners_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_banners_v_rels" ADD CONSTRAINT "_banners_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."promotions" ADD CONSTRAINT "promotions_picture_id_pictures_id_fk" FOREIGN KEY ("picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."promotions" ADD CONSTRAINT "promotions_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."promotions_locales" ADD CONSTRAINT "promotions_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."promotions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."promotions_rels" ADD CONSTRAINT "promotions_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."promotions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."promotions_rels" ADD CONSTRAINT "promotions_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v" ADD CONSTRAINT "_promotions_v_parent_id_promotions_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."promotions"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v" ADD CONSTRAINT "_promotions_v_version_picture_id_pictures_id_fk" FOREIGN KEY ("version_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v" ADD CONSTRAINT "_promotions_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v_locales" ADD CONSTRAINT "_promotions_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_promotions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v_rels" ADD CONSTRAINT "_promotions_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_promotions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_promotions_v_rels" ADD CONSTRAINT "_promotions_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pages" ADD CONSTRAINT "pages_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."pages_locales" ADD CONSTRAINT "pages_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pages_rels" ADD CONSTRAINT "pages_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pages_rels" ADD CONSTRAINT "pages_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_pages_v" ADD CONSTRAINT "_pages_v_parent_id_pages_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."pages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_pages_v" ADD CONSTRAINT "_pages_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "banners_pictures_pictures_phone_idx" ON "cms"."banners" USING btree ("pictures_phone_id");
  CREATE INDEX "banners_pictures_pictures_desktop_idx" ON "cms"."banners" USING btree ("pictures_desktop_id");
  CREATE INDEX "banners_saved_by_idx" ON "cms"."banners" USING btree ("saved_by_id");
  CREATE INDEX "banners_updated_at_idx" ON "cms"."banners" USING btree ("updated_at");
  CREATE INDEX "banners_created_at_idx" ON "cms"."banners" USING btree ("created_at");
  CREATE UNIQUE INDEX "banners_locales_parent_id_locale_unique" ON "cms"."banners_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "banners_rels_order_idx" ON "cms"."banners_rels" USING btree ("order");
  CREATE INDEX "banners_rels_parent_idx" ON "cms"."banners_rels" USING btree ("parent_id");
  CREATE INDEX "banners_rels_path_idx" ON "cms"."banners_rels" USING btree ("path");
  CREATE INDEX "banners_rels_administrators_id_idx" ON "cms"."banners_rels" USING btree ("administrators_id");
  CREATE INDEX "_banners_v_parent_idx" ON "cms"."_banners_v" USING btree ("parent_id");
  CREATE INDEX "_banners_v_version_pictures_version_pictures_phone_idx" ON "cms"."_banners_v" USING btree ("version_pictures_phone_id");
  CREATE INDEX "_banners_v_version_pictures_version_pictures_desktop_idx" ON "cms"."_banners_v" USING btree ("version_pictures_desktop_id");
  CREATE INDEX "_banners_v_version_version_saved_by_idx" ON "cms"."_banners_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_banners_v_version_version_updated_at_idx" ON "cms"."_banners_v" USING btree ("version_updated_at");
  CREATE INDEX "_banners_v_version_version_created_at_idx" ON "cms"."_banners_v" USING btree ("version_created_at");
  CREATE INDEX "_banners_v_created_at_idx" ON "cms"."_banners_v" USING btree ("created_at");
  CREATE INDEX "_banners_v_updated_at_idx" ON "cms"."_banners_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_banners_v_locales_parent_id_locale_unique" ON "cms"."_banners_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_banners_v_rels_order_idx" ON "cms"."_banners_v_rels" USING btree ("order");
  CREATE INDEX "_banners_v_rels_parent_idx" ON "cms"."_banners_v_rels" USING btree ("parent_id");
  CREATE INDEX "_banners_v_rels_path_idx" ON "cms"."_banners_v_rels" USING btree ("path");
  CREATE INDEX "_banners_v_rels_administrators_id_idx" ON "cms"."_banners_v_rels" USING btree ("administrators_id");
  CREATE INDEX "promotions_picture_idx" ON "cms"."promotions" USING btree ("picture_id");
  CREATE INDEX "promotions_saved_by_idx" ON "cms"."promotions" USING btree ("saved_by_id");
  CREATE INDEX "promotions_updated_at_idx" ON "cms"."promotions" USING btree ("updated_at");
  CREATE INDEX "promotions_created_at_idx" ON "cms"."promotions" USING btree ("created_at");
  CREATE UNIQUE INDEX "promotions_locales_parent_id_locale_unique" ON "cms"."promotions_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "promotions_rels_order_idx" ON "cms"."promotions_rels" USING btree ("order");
  CREATE INDEX "promotions_rels_parent_idx" ON "cms"."promotions_rels" USING btree ("parent_id");
  CREATE INDEX "promotions_rels_path_idx" ON "cms"."promotions_rels" USING btree ("path");
  CREATE INDEX "promotions_rels_administrators_id_idx" ON "cms"."promotions_rels" USING btree ("administrators_id");
  CREATE INDEX "_promotions_v_parent_idx" ON "cms"."_promotions_v" USING btree ("parent_id");
  CREATE INDEX "_promotions_v_version_version_picture_idx" ON "cms"."_promotions_v" USING btree ("version_picture_id");
  CREATE INDEX "_promotions_v_version_version_saved_by_idx" ON "cms"."_promotions_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_promotions_v_version_version_updated_at_idx" ON "cms"."_promotions_v" USING btree ("version_updated_at");
  CREATE INDEX "_promotions_v_version_version_created_at_idx" ON "cms"."_promotions_v" USING btree ("version_created_at");
  CREATE INDEX "_promotions_v_created_at_idx" ON "cms"."_promotions_v" USING btree ("created_at");
  CREATE INDEX "_promotions_v_updated_at_idx" ON "cms"."_promotions_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_promotions_v_locales_parent_id_locale_unique" ON "cms"."_promotions_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_promotions_v_rels_order_idx" ON "cms"."_promotions_v_rels" USING btree ("order");
  CREATE INDEX "_promotions_v_rels_parent_idx" ON "cms"."_promotions_v_rels" USING btree ("parent_id");
  CREATE INDEX "_promotions_v_rels_path_idx" ON "cms"."_promotions_v_rels" USING btree ("path");
  CREATE INDEX "_promotions_v_rels_administrators_id_idx" ON "cms"."_promotions_v_rels" USING btree ("administrators_id");
  CREATE INDEX "pages_saved_by_idx" ON "cms"."pages" USING btree ("saved_by_id");
  CREATE INDEX "pages_updated_at_idx" ON "cms"."pages" USING btree ("updated_at");
  CREATE INDEX "pages_created_at_idx" ON "cms"."pages" USING btree ("created_at");
  CREATE UNIQUE INDEX "pages_locales_parent_id_locale_unique" ON "cms"."pages_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "pages_rels_order_idx" ON "cms"."pages_rels" USING btree ("order");
  CREATE INDEX "pages_rels_parent_idx" ON "cms"."pages_rels" USING btree ("parent_id");
  CREATE INDEX "pages_rels_path_idx" ON "cms"."pages_rels" USING btree ("path");
  CREATE INDEX "pages_rels_administrators_id_idx" ON "cms"."pages_rels" USING btree ("administrators_id");
  CREATE INDEX "_pages_v_parent_idx" ON "cms"."_pages_v" USING btree ("parent_id");
  CREATE INDEX "_pages_v_version_version_saved_by_idx" ON "cms"."_pages_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_pages_v_version_version_updated_at_idx" ON "cms"."_pages_v" USING btree ("version_updated_at");
  CREATE INDEX "_pages_v_version_version_created_at_idx" ON "cms"."_pages_v" USING btree ("version_created_at");
  CREATE INDEX "_pages_v_created_at_idx" ON "cms"."_pages_v" USING btree ("created_at");
  CREATE INDEX "_pages_v_updated_at_idx" ON "cms"."_pages_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_pages_v_locales_parent_id_locale_unique" ON "cms"."_pages_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_pages_v_rels_order_idx" ON "cms"."_pages_v_rels" USING btree ("order");
  CREATE INDEX "_pages_v_rels_parent_idx" ON "cms"."_pages_v_rels" USING btree ("parent_id");
  CREATE INDEX "_pages_v_rels_path_idx" ON "cms"."_pages_v_rels" USING btree ("path");
  CREATE INDEX "_pages_v_rels_administrators_id_idx" ON "cms"."_pages_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."banners" CASCADE;
  DROP TABLE "cms"."banners_locales" CASCADE;
  DROP TABLE "cms"."banners_rels" CASCADE;
  DROP TABLE "cms"."_banners_v" CASCADE;
  DROP TABLE "cms"."_banners_v_locales" CASCADE;
  DROP TABLE "cms"."_banners_v_rels" CASCADE;
  DROP TABLE "cms"."promotions" CASCADE;
  DROP TABLE "cms"."promotions_locales" CASCADE;
  DROP TABLE "cms"."promotions_rels" CASCADE;
  DROP TABLE "cms"."_promotions_v" CASCADE;
  DROP TABLE "cms"."_promotions_v_locales" CASCADE;
  DROP TABLE "cms"."_promotions_v_rels" CASCADE;
  DROP TABLE "cms"."pages" CASCADE;
  DROP TABLE "cms"."pages_locales" CASCADE;
  DROP TABLE "cms"."pages_rels" CASCADE;
  DROP TABLE "cms"."_pages_v" CASCADE;
  DROP TABLE "cms"."_pages_v_locales" CASCADE;
  DROP TABLE "cms"."_pages_v_rels" CASCADE;
  DROP TYPE "cms"."enum_banners_target_kind";
  DROP TYPE "cms"."enum_banners_target_place";
  DROP TYPE "cms"."enum_banners_audience";
  DROP TYPE "cms"."enum__banners_v_version_target_kind";
  DROP TYPE "cms"."enum__banners_v_version_target_place";
  DROP TYPE "cms"."enum__banners_v_version_audience";
  DROP TYPE "cms"."enum_promotions_target_kind";
  DROP TYPE "cms"."enum_promotions_target_place";
  DROP TYPE "cms"."enum_promotions_audience";
  DROP TYPE "cms"."enum__promotions_v_version_target_kind";
  DROP TYPE "cms"."enum__promotions_v_version_target_place";
  DROP TYPE "cms"."enum__promotions_v_version_audience";`);
}
