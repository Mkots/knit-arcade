import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "cms"."level_tracks" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"title" varchar,
  	"items_level5" varchar,
  	"items_level10" varchar,
  	"items_level15" varchar,
  	"items_level20" varchar,
  	"items_level25" varchar,
  	"items_level30" varchar,
  	"items_level35" varchar,
  	"items_level40" varchar,
  	"items_level45" varchar,
  	"items_level50" varchar,
  	"items_level55" varchar,
  	"items_level60" varchar,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."level_tracks_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_level_tracks_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_title" varchar,
  	"version_items_level5" varchar,
  	"version_items_level10" varchar,
  	"version_items_level15" varchar,
  	"version_items_level20" varchar,
  	"version_items_level25" varchar,
  	"version_items_level30" varchar,
  	"version_items_level35" varchar,
  	"version_items_level40" varchar,
  	"version_items_level45" varchar,
  	"version_items_level50" varchar,
  	"version_items_level55" varchar,
  	"version_items_level60" varchar,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_level_tracks_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  ALTER TABLE "cms"."level_tracks" ADD CONSTRAINT "level_tracks_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."level_tracks_rels" ADD CONSTRAINT "level_tracks_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."level_tracks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."level_tracks_rels" ADD CONSTRAINT "level_tracks_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_level_tracks_v" ADD CONSTRAINT "_level_tracks_v_parent_id_level_tracks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."level_tracks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_level_tracks_v" ADD CONSTRAINT "_level_tracks_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_level_tracks_v_rels" ADD CONSTRAINT "_level_tracks_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_level_tracks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_level_tracks_v_rels" ADD CONSTRAINT "_level_tracks_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "level_tracks_saved_by_idx" ON "cms"."level_tracks" USING btree ("saved_by_id");
  CREATE INDEX "level_tracks_updated_at_idx" ON "cms"."level_tracks" USING btree ("updated_at");
  CREATE INDEX "level_tracks_created_at_idx" ON "cms"."level_tracks" USING btree ("created_at");
  CREATE INDEX "level_tracks_rels_order_idx" ON "cms"."level_tracks_rels" USING btree ("order");
  CREATE INDEX "level_tracks_rels_parent_idx" ON "cms"."level_tracks_rels" USING btree ("parent_id");
  CREATE INDEX "level_tracks_rels_path_idx" ON "cms"."level_tracks_rels" USING btree ("path");
  CREATE INDEX "level_tracks_rels_administrators_id_idx" ON "cms"."level_tracks_rels" USING btree ("administrators_id");
  CREATE INDEX "_level_tracks_v_parent_idx" ON "cms"."_level_tracks_v" USING btree ("parent_id");
  CREATE INDEX "_level_tracks_v_version_version_saved_by_idx" ON "cms"."_level_tracks_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_level_tracks_v_version_version_updated_at_idx" ON "cms"."_level_tracks_v" USING btree ("version_updated_at");
  CREATE INDEX "_level_tracks_v_version_version_created_at_idx" ON "cms"."_level_tracks_v" USING btree ("version_created_at");
  CREATE INDEX "_level_tracks_v_created_at_idx" ON "cms"."_level_tracks_v" USING btree ("created_at");
  CREATE INDEX "_level_tracks_v_updated_at_idx" ON "cms"."_level_tracks_v" USING btree ("updated_at");
  CREATE INDEX "_level_tracks_v_rels_order_idx" ON "cms"."_level_tracks_v_rels" USING btree ("order");
  CREATE INDEX "_level_tracks_v_rels_parent_idx" ON "cms"."_level_tracks_v_rels" USING btree ("parent_id");
  CREATE INDEX "_level_tracks_v_rels_path_idx" ON "cms"."_level_tracks_v_rels" USING btree ("path");
  CREATE INDEX "_level_tracks_v_rels_administrators_id_idx" ON "cms"."_level_tracks_v_rels" USING btree ("administrators_id");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."level_tracks" CASCADE;
  DROP TABLE "cms"."level_tracks_rels" CASCADE;
  DROP TABLE "cms"."_level_tracks_v" CASCADE;
  DROP TABLE "cms"."_level_tracks_v_rels" CASCADE;`);
}
