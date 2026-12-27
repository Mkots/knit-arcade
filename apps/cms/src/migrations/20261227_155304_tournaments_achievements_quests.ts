import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."enum_achievements_metric" AS ENUM('settled_sessions', 'best_performance', 'distinct_games', 'active_days', 'tournaments_entered', 'tournaments_won', 'level_reached');
  CREATE TYPE "cms"."enum_achievements_period_kind" AS ENUM('permanent', 'season', 'window');
  CREATE TYPE "cms"."enum__achievements_v_version_metric" AS ENUM('settled_sessions', 'best_performance', 'distinct_games', 'active_days', 'tournaments_entered', 'tournaments_won', 'level_reached');
  CREATE TYPE "cms"."enum__achievements_v_version_period_kind" AS ENUM('permanent', 'season', 'window');
  CREATE TYPE "cms"."enum_tournaments_kind" AS ENUM('daily', 'weekly', 'free');
  CREATE TYPE "cms"."enum__tournaments_v_version_kind" AS ENUM('daily', 'weekly', 'free');
  CREATE TYPE "cms"."enum_quest_templates_kind" AS ENUM('play_sessions', 'total_performance', 'reach_performance', 'favourite_game', 'rare_game', 'different_games');
  CREATE TYPE "cms"."enum__quest_templates_v_version_kind" AS ENUM('play_sessions', 'total_performance', 'reach_performance', 'favourite_game', 'rare_game', 'different_games');
  CREATE TABLE "cms"."achievements" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"picture_id" uuid,
  	"picture_kept" jsonb,
  	"sort_order" numeric,
  	"metric" "cms"."enum_achievements_metric",
  	"game_id" varchar,
  	"minimum_performance" numeric,
  	"period_kind" "cms"."enum_achievements_period_kind",
  	"period_starts_on" varchar,
  	"period_ends_on" varchar,
  	"thresholds_bronze" numeric,
  	"thresholds_silver" numeric,
  	"thresholds_gold" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."achievements_locales" (
  	"title" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."achievements_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_achievements_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_picture_id" uuid,
  	"version_picture_kept" jsonb,
  	"version_sort_order" numeric,
  	"version_metric" "cms"."enum__achievements_v_version_metric",
  	"version_game_id" varchar,
  	"version_minimum_performance" numeric,
  	"version_period_kind" "cms"."enum__achievements_v_version_period_kind",
  	"version_period_starts_on" varchar,
  	"version_period_ends_on" varchar,
  	"version_thresholds_bronze" numeric,
  	"version_thresholds_silver" numeric,
  	"version_thresholds_gold" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_achievements_v_locales" (
  	"version_title" varchar,
  	"version_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_achievements_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."tournaments" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"picture_id" uuid,
  	"picture_kept" jsonb,
  	"kind" "cms"."enum_tournaments_kind",
  	"starts_at" timestamp(3) with time zone,
  	"ends_at" timestamp(3) with time zone,
  	"entry_beads" numeric,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."tournaments_locales" (
  	"name" varchar,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."tournaments_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "cms"."tournaments_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_tournaments_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_picture_id" uuid,
  	"version_picture_kept" jsonb,
  	"version_kind" "cms"."enum__tournaments_v_version_kind",
  	"version_starts_at" timestamp(3) with time zone,
  	"version_ends_at" timestamp(3) with time zone,
  	"version_entry_beads" numeric,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_tournaments_v_locales" (
  	"version_name" varchar,
  	"version_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_tournaments_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "cms"."_tournaments_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."quest_templates" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"kind" "cms"."enum_quest_templates_kind",
  	"enabled" boolean DEFAULT true,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."quest_templates_locales" (
  	"text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."quest_templates_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_quest_templates_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_kind" "cms"."enum__quest_templates_v_version_kind",
  	"version_enabled" boolean DEFAULT true,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_quest_templates_v_locales" (
  	"version_text" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_quest_templates_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."achievements" ADD CONSTRAINT "achievements_picture_id_pictures_id_fk" FOREIGN KEY ("picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."achievements" ADD CONSTRAINT "achievements_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."achievements_locales" ADD CONSTRAINT "achievements_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."achievements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."achievements_rels" ADD CONSTRAINT "achievements_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."achievements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."achievements_rels" ADD CONSTRAINT "achievements_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v" ADD CONSTRAINT "_achievements_v_parent_id_achievements_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."achievements"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v" ADD CONSTRAINT "_achievements_v_version_picture_id_pictures_id_fk" FOREIGN KEY ("version_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v" ADD CONSTRAINT "_achievements_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v_locales" ADD CONSTRAINT "_achievements_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_achievements_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v_rels" ADD CONSTRAINT "_achievements_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_achievements_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_achievements_v_rels" ADD CONSTRAINT "_achievements_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."tournaments" ADD CONSTRAINT "tournaments_picture_id_pictures_id_fk" FOREIGN KEY ("picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."tournaments" ADD CONSTRAINT "tournaments_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."tournaments_locales" ADD CONSTRAINT "tournaments_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."tournaments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."tournaments_texts" ADD CONSTRAINT "tournaments_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."tournaments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."tournaments_rels" ADD CONSTRAINT "tournaments_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."tournaments"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."tournaments_rels" ADD CONSTRAINT "tournaments_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v" ADD CONSTRAINT "_tournaments_v_parent_id_tournaments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."tournaments"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v" ADD CONSTRAINT "_tournaments_v_version_picture_id_pictures_id_fk" FOREIGN KEY ("version_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v" ADD CONSTRAINT "_tournaments_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v_locales" ADD CONSTRAINT "_tournaments_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_tournaments_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v_texts" ADD CONSTRAINT "_tournaments_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_tournaments_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v_rels" ADD CONSTRAINT "_tournaments_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_tournaments_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_tournaments_v_rels" ADD CONSTRAINT "_tournaments_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."quest_templates" ADD CONSTRAINT "quest_templates_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."quest_templates_locales" ADD CONSTRAINT "quest_templates_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."quest_templates"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."quest_templates_rels" ADD CONSTRAINT "quest_templates_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."quest_templates"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."quest_templates_rels" ADD CONSTRAINT "quest_templates_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_quest_templates_v" ADD CONSTRAINT "_quest_templates_v_parent_id_quest_templates_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."quest_templates"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_quest_templates_v" ADD CONSTRAINT "_quest_templates_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_quest_templates_v_locales" ADD CONSTRAINT "_quest_templates_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_quest_templates_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_quest_templates_v_rels" ADD CONSTRAINT "_quest_templates_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_quest_templates_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_quest_templates_v_rels" ADD CONSTRAINT "_quest_templates_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "achievements_picture_idx" ON "cms"."achievements" USING btree ("picture_id");
  CREATE INDEX "achievements_saved_by_idx" ON "cms"."achievements" USING btree ("saved_by_id");
  CREATE INDEX "achievements_updated_at_idx" ON "cms"."achievements" USING btree ("updated_at");
  CREATE INDEX "achievements_created_at_idx" ON "cms"."achievements" USING btree ("created_at");
  CREATE UNIQUE INDEX "achievements_locales_parent_id_locale_unique" ON "cms"."achievements_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "achievements_rels_order_idx" ON "cms"."achievements_rels" USING btree ("order");
  CREATE INDEX "achievements_rels_parent_idx" ON "cms"."achievements_rels" USING btree ("parent_id");
  CREATE INDEX "achievements_rels_path_idx" ON "cms"."achievements_rels" USING btree ("path");
  CREATE INDEX "achievements_rels_administrators_id_idx" ON "cms"."achievements_rels" USING btree ("administrators_id");
  CREATE INDEX "_achievements_v_parent_idx" ON "cms"."_achievements_v" USING btree ("parent_id");
  CREATE INDEX "_achievements_v_version_version_picture_idx" ON "cms"."_achievements_v" USING btree ("version_picture_id");
  CREATE INDEX "_achievements_v_version_version_saved_by_idx" ON "cms"."_achievements_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_achievements_v_version_version_updated_at_idx" ON "cms"."_achievements_v" USING btree ("version_updated_at");
  CREATE INDEX "_achievements_v_version_version_created_at_idx" ON "cms"."_achievements_v" USING btree ("version_created_at");
  CREATE INDEX "_achievements_v_created_at_idx" ON "cms"."_achievements_v" USING btree ("created_at");
  CREATE INDEX "_achievements_v_updated_at_idx" ON "cms"."_achievements_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_achievements_v_locales_parent_id_locale_unique" ON "cms"."_achievements_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_achievements_v_rels_order_idx" ON "cms"."_achievements_v_rels" USING btree ("order");
  CREATE INDEX "_achievements_v_rels_parent_idx" ON "cms"."_achievements_v_rels" USING btree ("parent_id");
  CREATE INDEX "_achievements_v_rels_path_idx" ON "cms"."_achievements_v_rels" USING btree ("path");
  CREATE INDEX "_achievements_v_rels_administrators_id_idx" ON "cms"."_achievements_v_rels" USING btree ("administrators_id");
  CREATE INDEX "tournaments_picture_idx" ON "cms"."tournaments" USING btree ("picture_id");
  CREATE INDEX "tournaments_saved_by_idx" ON "cms"."tournaments" USING btree ("saved_by_id");
  CREATE INDEX "tournaments_updated_at_idx" ON "cms"."tournaments" USING btree ("updated_at");
  CREATE INDEX "tournaments_created_at_idx" ON "cms"."tournaments" USING btree ("created_at");
  CREATE UNIQUE INDEX "tournaments_locales_parent_id_locale_unique" ON "cms"."tournaments_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "tournaments_texts_order_parent" ON "cms"."tournaments_texts" USING btree ("order","parent_id");
  CREATE INDEX "tournaments_rels_order_idx" ON "cms"."tournaments_rels" USING btree ("order");
  CREATE INDEX "tournaments_rels_parent_idx" ON "cms"."tournaments_rels" USING btree ("parent_id");
  CREATE INDEX "tournaments_rels_path_idx" ON "cms"."tournaments_rels" USING btree ("path");
  CREATE INDEX "tournaments_rels_administrators_id_idx" ON "cms"."tournaments_rels" USING btree ("administrators_id");
  CREATE INDEX "_tournaments_v_parent_idx" ON "cms"."_tournaments_v" USING btree ("parent_id");
  CREATE INDEX "_tournaments_v_version_version_picture_idx" ON "cms"."_tournaments_v" USING btree ("version_picture_id");
  CREATE INDEX "_tournaments_v_version_version_saved_by_idx" ON "cms"."_tournaments_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_tournaments_v_version_version_updated_at_idx" ON "cms"."_tournaments_v" USING btree ("version_updated_at");
  CREATE INDEX "_tournaments_v_version_version_created_at_idx" ON "cms"."_tournaments_v" USING btree ("version_created_at");
  CREATE INDEX "_tournaments_v_created_at_idx" ON "cms"."_tournaments_v" USING btree ("created_at");
  CREATE INDEX "_tournaments_v_updated_at_idx" ON "cms"."_tournaments_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_tournaments_v_locales_parent_id_locale_unique" ON "cms"."_tournaments_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_tournaments_v_texts_order_parent" ON "cms"."_tournaments_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_tournaments_v_rels_order_idx" ON "cms"."_tournaments_v_rels" USING btree ("order");
  CREATE INDEX "_tournaments_v_rels_parent_idx" ON "cms"."_tournaments_v_rels" USING btree ("parent_id");
  CREATE INDEX "_tournaments_v_rels_path_idx" ON "cms"."_tournaments_v_rels" USING btree ("path");
  CREATE INDEX "_tournaments_v_rels_administrators_id_idx" ON "cms"."_tournaments_v_rels" USING btree ("administrators_id");
  CREATE INDEX "quest_templates_saved_by_idx" ON "cms"."quest_templates" USING btree ("saved_by_id");
  CREATE INDEX "quest_templates_updated_at_idx" ON "cms"."quest_templates" USING btree ("updated_at");
  CREATE INDEX "quest_templates_created_at_idx" ON "cms"."quest_templates" USING btree ("created_at");
  CREATE UNIQUE INDEX "quest_templates_locales_parent_id_locale_unique" ON "cms"."quest_templates_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "quest_templates_rels_order_idx" ON "cms"."quest_templates_rels" USING btree ("order");
  CREATE INDEX "quest_templates_rels_parent_idx" ON "cms"."quest_templates_rels" USING btree ("parent_id");
  CREATE INDEX "quest_templates_rels_path_idx" ON "cms"."quest_templates_rels" USING btree ("path");
  CREATE INDEX "quest_templates_rels_administrators_id_idx" ON "cms"."quest_templates_rels" USING btree ("administrators_id");
  CREATE INDEX "_quest_templates_v_parent_idx" ON "cms"."_quest_templates_v" USING btree ("parent_id");
  CREATE INDEX "_quest_templates_v_version_version_saved_by_idx" ON "cms"."_quest_templates_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_quest_templates_v_version_version_updated_at_idx" ON "cms"."_quest_templates_v" USING btree ("version_updated_at");
  CREATE INDEX "_quest_templates_v_version_version_created_at_idx" ON "cms"."_quest_templates_v" USING btree ("version_created_at");
  CREATE INDEX "_quest_templates_v_created_at_idx" ON "cms"."_quest_templates_v" USING btree ("created_at");
  CREATE INDEX "_quest_templates_v_updated_at_idx" ON "cms"."_quest_templates_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_quest_templates_v_locales_parent_id_locale_unique" ON "cms"."_quest_templates_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_quest_templates_v_rels_order_idx" ON "cms"."_quest_templates_v_rels" USING btree ("order");
  CREATE INDEX "_quest_templates_v_rels_parent_idx" ON "cms"."_quest_templates_v_rels" USING btree ("parent_id");
  CREATE INDEX "_quest_templates_v_rels_path_idx" ON "cms"."_quest_templates_v_rels" USING btree ("path");
  CREATE INDEX "_quest_templates_v_rels_administrators_id_idx" ON "cms"."_quest_templates_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."achievements" CASCADE;
  DROP TABLE "cms"."achievements_locales" CASCADE;
  DROP TABLE "cms"."achievements_rels" CASCADE;
  DROP TABLE "cms"."_achievements_v" CASCADE;
  DROP TABLE "cms"."_achievements_v_locales" CASCADE;
  DROP TABLE "cms"."_achievements_v_rels" CASCADE;
  DROP TABLE "cms"."tournaments" CASCADE;
  DROP TABLE "cms"."tournaments_locales" CASCADE;
  DROP TABLE "cms"."tournaments_texts" CASCADE;
  DROP TABLE "cms"."tournaments_rels" CASCADE;
  DROP TABLE "cms"."_tournaments_v" CASCADE;
  DROP TABLE "cms"."_tournaments_v_locales" CASCADE;
  DROP TABLE "cms"."_tournaments_v_texts" CASCADE;
  DROP TABLE "cms"."_tournaments_v_rels" CASCADE;
  DROP TABLE "cms"."quest_templates" CASCADE;
  DROP TABLE "cms"."quest_templates_locales" CASCADE;
  DROP TABLE "cms"."quest_templates_rels" CASCADE;
  DROP TABLE "cms"."_quest_templates_v" CASCADE;
  DROP TABLE "cms"."_quest_templates_v_locales" CASCADE;
  DROP TABLE "cms"."_quest_templates_v_rels" CASCADE;
  DROP TYPE "cms"."enum_achievements_metric";
  DROP TYPE "cms"."enum_achievements_period_kind";
  DROP TYPE "cms"."enum__achievements_v_version_metric";
  DROP TYPE "cms"."enum__achievements_v_version_period_kind";
  DROP TYPE "cms"."enum_tournaments_kind";
  DROP TYPE "cms"."enum__tournaments_v_version_kind";
  DROP TYPE "cms"."enum_quest_templates_kind";
  DROP TYPE "cms"."enum__quest_templates_v_version_kind";`);
}
