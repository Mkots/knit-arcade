import { type MigrateDownArgs, type MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "cms"."pictures" ADD COLUMN "focal_x" numeric;
  ALTER TABLE "cms"."pictures" ADD COLUMN "focal_y" numeric;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_url" varchar;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_width" numeric;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_height" numeric;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_mime_type" varchar;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_filesize" numeric;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_filename" varchar;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small_prefix" varchar;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small__objectkey" varchar;
  ALTER TABLE "cms"."pictures" ADD COLUMN "variants_small__stored" boolean;
  CREATE INDEX "pictures_variants_small_variants_small_filename_idx" ON "cms"."pictures" USING btree ("variants_small_filename");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "cms"."pictures_variants_small_variants_small_filename_idx";
  ALTER TABLE "cms"."pictures" DROP COLUMN "focal_x";
  ALTER TABLE "cms"."pictures" DROP COLUMN "focal_y";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_url";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_width";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_height";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_mime_type";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_filesize";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_filename";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small_prefix";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small__objectkey";
  ALTER TABLE "cms"."pictures" DROP COLUMN "variants_small__stored";`);
}
