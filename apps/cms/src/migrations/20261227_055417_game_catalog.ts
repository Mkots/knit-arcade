import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_games_inputs" AS ENUM('keyboard', 'mouse', 'touch');
  CREATE TYPE "cms"."enum_games_state" AS ENUM('published', 'hidden', 'retired');
  CREATE TYPE "cms"."enum__games_v_version_inputs" AS ENUM('keyboard', 'mouse', 'touch');
  CREATE TYPE "cms"."enum__games_v_version_state" AS ENUM('published', 'hidden', 'retired');
  CREATE TABLE "cms"."games_inputs" (
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"value" "cms"."enum_games_inputs",
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL
  );
  
  CREATE TABLE "cms"."games_screenshots" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"entry_id" uuid,
  	"entry_kept" jsonb,
  	"_uuid" varchar
  );
  
  CREATE TABLE "cms"."games" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"game_id" varchar,
  	"state" "cms"."enum_games_state",
  	"category_id" varchar,
  	"position" numeric,
  	"cover_landscape_id" uuid,
  	"cover_landscape_kept" jsonb,
  	"cover_square_id" uuid,
  	"cover_square_kept" jsonb,
  	"entry_url" varchar,
  	"module_identifier" varchar,
  	"module_major" numeric,
  	"max_score" numeric,
  	"min_duration_seconds" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."games_locales" (
  	"title" varchar,
  	"short_description" varchar,
  	"description" varchar,
  	"controls" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."games_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "cms"."games_numbers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" numeric,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL
  );
  
  CREATE TABLE "cms"."games_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_games_v_version_inputs" (
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"value" "cms"."enum__games_v_version_inputs",
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL
  );
  
  CREATE TABLE "cms"."_games_v_version_screenshots" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"entry_id" uuid,
  	"entry_kept" jsonb,
  	"_uuid" varchar
  );
  
  CREATE TABLE "cms"."_games_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_game_id" varchar,
  	"version_state" "cms"."enum__games_v_version_state",
  	"version_category_id" varchar,
  	"version_position" numeric,
  	"version_cover_landscape_id" uuid,
  	"version_cover_landscape_kept" jsonb,
  	"version_cover_square_id" uuid,
  	"version_cover_square_kept" jsonb,
  	"version_entry_url" varchar,
  	"version_module_identifier" varchar,
  	"version_module_major" numeric,
  	"version_max_score" numeric,
  	"version_min_duration_seconds" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_games_v_locales" (
  	"version_title" varchar,
  	"version_short_description" varchar,
  	"version_description" varchar,
  	"version_controls" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_games_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "cms"."_games_v_numbers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" numeric,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL
  );
  
  CREATE TABLE "cms"."_games_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."game_categories" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"category_id" varchar,
  	"position" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."game_categories_locales" (
  	"name" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."game_categories_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_game_categories_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_category_id" varchar,
  	"version_position" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_game_categories_v_locales" (
  	"version_name" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_game_categories_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."games_inputs" ADD CONSTRAINT "games_inputs_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games_screenshots" ADD CONSTRAINT "games_screenshots_entry_id_pictures_id_fk" FOREIGN KEY ("entry_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."games_screenshots" ADD CONSTRAINT "games_screenshots_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games" ADD CONSTRAINT "games_cover_landscape_id_pictures_id_fk" FOREIGN KEY ("cover_landscape_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."games" ADD CONSTRAINT "games_cover_square_id_pictures_id_fk" FOREIGN KEY ("cover_square_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."games" ADD CONSTRAINT "games_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."games_locales" ADD CONSTRAINT "games_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games_texts" ADD CONSTRAINT "games_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games_numbers" ADD CONSTRAINT "games_numbers_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games_rels" ADD CONSTRAINT "games_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."games"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."games_rels" ADD CONSTRAINT "games_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_version_inputs" ADD CONSTRAINT "_games_v_version_inputs_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_version_screenshots" ADD CONSTRAINT "_games_v_version_screenshots_entry_id_pictures_id_fk" FOREIGN KEY ("entry_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_version_screenshots" ADD CONSTRAINT "_games_v_version_screenshots_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v" ADD CONSTRAINT "_games_v_parent_id_games_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."games"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_games_v" ADD CONSTRAINT "_games_v_version_cover_landscape_id_pictures_id_fk" FOREIGN KEY ("version_cover_landscape_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_games_v" ADD CONSTRAINT "_games_v_version_cover_square_id_pictures_id_fk" FOREIGN KEY ("version_cover_square_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_games_v" ADD CONSTRAINT "_games_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_locales" ADD CONSTRAINT "_games_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_texts" ADD CONSTRAINT "_games_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_numbers" ADD CONSTRAINT "_games_v_numbers_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_rels" ADD CONSTRAINT "_games_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_games_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_games_v_rels" ADD CONSTRAINT "_games_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."game_categories" ADD CONSTRAINT "game_categories_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."game_categories_locales" ADD CONSTRAINT "game_categories_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."game_categories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."game_categories_rels" ADD CONSTRAINT "game_categories_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."game_categories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."game_categories_rels" ADD CONSTRAINT "game_categories_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_game_categories_v" ADD CONSTRAINT "_game_categories_v_parent_id_game_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."game_categories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_game_categories_v" ADD CONSTRAINT "_game_categories_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_game_categories_v_locales" ADD CONSTRAINT "_game_categories_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_game_categories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_game_categories_v_rels" ADD CONSTRAINT "_game_categories_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_game_categories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_game_categories_v_rels" ADD CONSTRAINT "_game_categories_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "games_inputs_order_idx" ON "cms"."games_inputs" USING btree ("order");
  CREATE INDEX "games_inputs_parent_idx" ON "cms"."games_inputs" USING btree ("parent_id");
  CREATE INDEX "games_screenshots_order_idx" ON "cms"."games_screenshots" USING btree ("_order");
  CREATE INDEX "games_screenshots_parent_id_idx" ON "cms"."games_screenshots" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "games_screenshots_parent_uuid_idx" ON "cms"."games_screenshots" USING btree ("_parent_id","_uuid");
  CREATE INDEX "games_screenshots_entry_idx" ON "cms"."games_screenshots" USING btree ("entry_id");
  CREATE INDEX "games_cover_cover_landscape_idx" ON "cms"."games" USING btree ("cover_landscape_id");
  CREATE INDEX "games_cover_cover_square_idx" ON "cms"."games" USING btree ("cover_square_id");
  CREATE INDEX "games_saved_by_idx" ON "cms"."games" USING btree ("saved_by_id");
  CREATE INDEX "games_updated_at_idx" ON "cms"."games" USING btree ("updated_at");
  CREATE INDEX "games_created_at_idx" ON "cms"."games" USING btree ("created_at");
  CREATE UNIQUE INDEX "games_locales_parent_id_locale_unique" ON "cms"."games_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "games_texts_order_parent" ON "cms"."games_texts" USING btree ("order","parent_id");
  CREATE INDEX "games_numbers_order_parent_idx" ON "cms"."games_numbers" USING btree ("order","parent_id");
  CREATE INDEX "games_rels_order_idx" ON "cms"."games_rels" USING btree ("order");
  CREATE INDEX "games_rels_parent_idx" ON "cms"."games_rels" USING btree ("parent_id");
  CREATE INDEX "games_rels_path_idx" ON "cms"."games_rels" USING btree ("path");
  CREATE INDEX "games_rels_administrators_id_idx" ON "cms"."games_rels" USING btree ("administrators_id");
  CREATE INDEX "_games_v_version_inputs_order_idx" ON "cms"."_games_v_version_inputs" USING btree ("order");
  CREATE INDEX "_games_v_version_inputs_parent_idx" ON "cms"."_games_v_version_inputs" USING btree ("parent_id");
  CREATE INDEX "_games_v_version_screenshots_order_idx" ON "cms"."_games_v_version_screenshots" USING btree ("_order");
  CREATE INDEX "_games_v_version_screenshots_parent_id_idx" ON "cms"."_games_v_version_screenshots" USING btree ("_parent_id");
  CREATE INDEX "_games_v_version_screenshots_entry_idx" ON "cms"."_games_v_version_screenshots" USING btree ("entry_id");
  CREATE INDEX "_games_v_parent_idx" ON "cms"."_games_v" USING btree ("parent_id");
  CREATE INDEX "_games_v_version_cover_version_cover_landscape_idx" ON "cms"."_games_v" USING btree ("version_cover_landscape_id");
  CREATE INDEX "_games_v_version_cover_version_cover_square_idx" ON "cms"."_games_v" USING btree ("version_cover_square_id");
  CREATE INDEX "_games_v_version_version_saved_by_idx" ON "cms"."_games_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_games_v_version_version_updated_at_idx" ON "cms"."_games_v" USING btree ("version_updated_at");
  CREATE INDEX "_games_v_version_version_created_at_idx" ON "cms"."_games_v" USING btree ("version_created_at");
  CREATE INDEX "_games_v_created_at_idx" ON "cms"."_games_v" USING btree ("created_at");
  CREATE INDEX "_games_v_updated_at_idx" ON "cms"."_games_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_games_v_locales_parent_id_locale_unique" ON "cms"."_games_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_games_v_texts_order_parent" ON "cms"."_games_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_games_v_numbers_order_parent_idx" ON "cms"."_games_v_numbers" USING btree ("order","parent_id");
  CREATE INDEX "_games_v_rels_order_idx" ON "cms"."_games_v_rels" USING btree ("order");
  CREATE INDEX "_games_v_rels_parent_idx" ON "cms"."_games_v_rels" USING btree ("parent_id");
  CREATE INDEX "_games_v_rels_path_idx" ON "cms"."_games_v_rels" USING btree ("path");
  CREATE INDEX "_games_v_rels_administrators_id_idx" ON "cms"."_games_v_rels" USING btree ("administrators_id");
  CREATE INDEX "game_categories_saved_by_idx" ON "cms"."game_categories" USING btree ("saved_by_id");
  CREATE INDEX "game_categories_updated_at_idx" ON "cms"."game_categories" USING btree ("updated_at");
  CREATE INDEX "game_categories_created_at_idx" ON "cms"."game_categories" USING btree ("created_at");
  CREATE UNIQUE INDEX "game_categories_locales_parent_id_locale_unique" ON "cms"."game_categories_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "game_categories_rels_order_idx" ON "cms"."game_categories_rels" USING btree ("order");
  CREATE INDEX "game_categories_rels_parent_idx" ON "cms"."game_categories_rels" USING btree ("parent_id");
  CREATE INDEX "game_categories_rels_path_idx" ON "cms"."game_categories_rels" USING btree ("path");
  CREATE INDEX "game_categories_rels_administrators_id_idx" ON "cms"."game_categories_rels" USING btree ("administrators_id");
  CREATE INDEX "_game_categories_v_parent_idx" ON "cms"."_game_categories_v" USING btree ("parent_id");
  CREATE INDEX "_game_categories_v_version_version_saved_by_idx" ON "cms"."_game_categories_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_game_categories_v_version_version_updated_at_idx" ON "cms"."_game_categories_v" USING btree ("version_updated_at");
  CREATE INDEX "_game_categories_v_version_version_created_at_idx" ON "cms"."_game_categories_v" USING btree ("version_created_at");
  CREATE INDEX "_game_categories_v_created_at_idx" ON "cms"."_game_categories_v" USING btree ("created_at");
  CREATE INDEX "_game_categories_v_updated_at_idx" ON "cms"."_game_categories_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_game_categories_v_locales_parent_id_locale_unique" ON "cms"."_game_categories_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_game_categories_v_rels_order_idx" ON "cms"."_game_categories_v_rels" USING btree ("order");
  CREATE INDEX "_game_categories_v_rels_parent_idx" ON "cms"."_game_categories_v_rels" USING btree ("parent_id");
  CREATE INDEX "_game_categories_v_rels_path_idx" ON "cms"."_game_categories_v_rels" USING btree ("path");
  CREATE INDEX "_game_categories_v_rels_administrators_id_idx" ON "cms"."_game_categories_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."games_inputs" CASCADE;
  DROP TABLE "cms"."games_screenshots" CASCADE;
  DROP TABLE "cms"."games" CASCADE;
  DROP TABLE "cms"."games_locales" CASCADE;
  DROP TABLE "cms"."games_texts" CASCADE;
  DROP TABLE "cms"."games_numbers" CASCADE;
  DROP TABLE "cms"."games_rels" CASCADE;
  DROP TABLE "cms"."_games_v_version_inputs" CASCADE;
  DROP TABLE "cms"."_games_v_version_screenshots" CASCADE;
  DROP TABLE "cms"."_games_v" CASCADE;
  DROP TABLE "cms"."_games_v_locales" CASCADE;
  DROP TABLE "cms"."_games_v_texts" CASCADE;
  DROP TABLE "cms"."_games_v_numbers" CASCADE;
  DROP TABLE "cms"."_games_v_rels" CASCADE;
  DROP TABLE "cms"."game_categories" CASCADE;
  DROP TABLE "cms"."game_categories_locales" CASCADE;
  DROP TABLE "cms"."game_categories_rels" CASCADE;
  DROP TABLE "cms"."_game_categories_v" CASCADE;
  DROP TABLE "cms"."_game_categories_v_locales" CASCADE;
  DROP TABLE "cms"."_game_categories_v_rels" CASCADE;
  DROP TYPE "cms"."enum_games_inputs";
  DROP TYPE "cms"."enum_games_state";
  DROP TYPE "cms"."enum__games_v_version_inputs";
  DROP TYPE "cms"."enum__games_v_version_state";`);
}
