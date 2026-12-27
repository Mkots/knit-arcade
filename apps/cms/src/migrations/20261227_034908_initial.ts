import { type MigrateUpArgs, type MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "cms"."_locales" AS ENUM('en');
  CREATE TYPE "cms"."enum_publications_kind" AS ENUM('game', 'game-category', 'level-track', 'achievement', 'quest-template', 'calendar', 'item', 'season', 'tournament', 'settings', 'banner', 'promotion', 'page');
  CREATE TYPE "cms"."enum_publications_operation" AS ENUM('publish', 'withdraw');
  CREATE TYPE "cms"."enum_publications_state" AS ENUM('waiting', 'sending', 'accepted', 'refused', 'outdated');
  CREATE TYPE "cms"."enum_administrators_state" AS ENUM('invited', 'active', 'deactivated');
  CREATE TYPE "cms"."enum_roles_permissions" AS ENUM('content.edit', 'content.publish', 'catalog.edit', 'catalog.publish', 'rewards.edit', 'rewards.publish', 'tournaments.edit', 'tournaments.publish', 'tournaments.cancel', 'switches.change', 'players.read', 'players.email', 'players.block', 'wallets.read', 'wallets.adjust', 'sessions.read', 'audit.read', 'administrators.manage', 'roles.manage');
  CREATE TYPE "cms"."enum_audit_entries_action" AS ENUM('document.save', 'picture.upload', 'picture.delete', 'publication.refuse');
  CREATE TABLE "cms"."settings" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"contact_email" varchar,
  	"share_picture_id" uuid,
  	"share_picture_kept" jsonb,
  	"version" numeric,
  	"saved_by_id" uuid,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."settings_locales" (
  	"notice" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."settings_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."_settings_v" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"parent_id" uuid,
  	"version_contact_email" varchar,
  	"version_share_picture_id" uuid,
  	"version_share_picture_kept" jsonb,
  	"version_version" numeric,
  	"version_saved_by_id" uuid,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."_settings_v_locales" (
  	"version_notice" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."_settings_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."pictures" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"decorative" boolean DEFAULT false,
  	"prefix" varchar DEFAULT 'public/cms',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"_stored" boolean,
  	"_transforms" jsonb,
  	"original_filename" varchar,
  	"original_url" varchar,
  	"original_mime_type" varchar,
  	"original_filesize" numeric,
  	"original_width" numeric,
  	"original_height" numeric,
  	"original_prefix" varchar,
  	"original__objectkey" varchar,
  	"original__stored" boolean
  );
  
  CREATE TABLE "cms"."pictures_locales" (
  	"alt" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "cms"."_locales" NOT NULL,
  	"_parent_id" uuid NOT NULL
  );
  
  CREATE TABLE "cms"."pictures_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."publications" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"kind" "cms"."enum_publications_kind" NOT NULL,
  	"document_id" varchar NOT NULL,
  	"version" numeric NOT NULL,
  	"operation" "cms"."enum_publications_operation" NOT NULL,
  	"document" jsonb,
  	"state" "cms"."enum_publications_state" NOT NULL,
  	"due_at" timestamp(3) with time zone NOT NULL,
  	"administrator_id" uuid NOT NULL,
  	"attempts" numeric DEFAULT 0 NOT NULL,
  	"next_attempt_at" timestamp(3) with time zone NOT NULL,
  	"reasons" jsonb,
  	"current_version" numeric,
  	"answered_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."publications_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."administrators_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" uuid NOT NULL,
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"_uuid" varchar NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"refresh_count" numeric,
  	"refreshed_at" timestamp(3) with time zone,
  	"label" varchar,
  	"type" varchar,
  	"metadata" jsonb
  );
  
  CREATE TABLE "cms"."administrators" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"name" varchar NOT NULL,
  	"state" "cms"."enum_administrators_state" DEFAULT 'invited' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "cms"."administrators_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"roles_id" uuid,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."roles_permissions" (
  	"order" integer NOT NULL,
  	"parent_id" uuid NOT NULL,
  	"value" "cms"."enum_roles_permissions",
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL
  );
  
  CREATE TABLE "cms"."roles" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"name" varchar NOT NULL,
  	"protected" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."roles_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."audit_entries" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"at" timestamp(3) with time zone NOT NULL,
  	"administrator_id" uuid,
  	"name" varchar NOT NULL,
  	"action" "cms"."enum_audit_entries_action" NOT NULL,
  	"target_type" varchar NOT NULL,
  	"target_id" varchar NOT NULL,
  	"result" varchar NOT NULL,
  	"details" jsonb NOT NULL
  );
  
  CREATE TABLE "cms"."audit_entries_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."payload_kv" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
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
  
  CREATE TABLE "cms"."payload_preferences" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "cms"."payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" uuid NOT NULL,
  	"path" varchar NOT NULL,
  	"administrators_id" uuid
  );
  
  CREATE TABLE "cms"."payload_migrations" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "cms"."settings" ADD CONSTRAINT "settings_share_picture_id_pictures_id_fk" FOREIGN KEY ("share_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."settings" ADD CONSTRAINT "settings_saved_by_id_administrators_id_fk" FOREIGN KEY ("saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."settings_locales" ADD CONSTRAINT "settings_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."settings_rels" ADD CONSTRAINT "settings_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."settings_rels" ADD CONSTRAINT "settings_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v" ADD CONSTRAINT "_settings_v_parent_id_settings_id_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."settings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v" ADD CONSTRAINT "_settings_v_version_share_picture_id_pictures_id_fk" FOREIGN KEY ("version_share_picture_id") REFERENCES "cms"."pictures"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v" ADD CONSTRAINT "_settings_v_version_saved_by_id_administrators_id_fk" FOREIGN KEY ("version_saved_by_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v_locales" ADD CONSTRAINT "_settings_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v_rels" ADD CONSTRAINT "_settings_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."_settings_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."_settings_v_rels" ADD CONSTRAINT "_settings_v_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pictures_locales" ADD CONSTRAINT "pictures_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."pictures"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pictures_rels" ADD CONSTRAINT "pictures_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."pictures"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."pictures_rels" ADD CONSTRAINT "pictures_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."publications" ADD CONSTRAINT "publications_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."publications_rels" ADD CONSTRAINT "publications_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."publications_rels" ADD CONSTRAINT "publications_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."administrators_sessions" ADD CONSTRAINT "administrators_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."administrators_rels" ADD CONSTRAINT "administrators_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."administrators_rels" ADD CONSTRAINT "administrators_rels_roles_fk" FOREIGN KEY ("roles_id") REFERENCES "cms"."roles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."administrators_rels" ADD CONSTRAINT "administrators_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."roles_permissions" ADD CONSTRAINT "roles_permissions_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."roles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."roles_rels" ADD CONSTRAINT "roles_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."roles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."roles_rels" ADD CONSTRAINT "roles_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."audit_entries" ADD CONSTRAINT "audit_entries_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "cms"."administrators"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "cms"."audit_entries_rels" ADD CONSTRAINT "audit_entries_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."audit_entries"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."audit_entries_rels" ADD CONSTRAINT "audit_entries_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pictures_fk" FOREIGN KEY ("pictures_id") REFERENCES "cms"."pictures"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "cms"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_roles_fk" FOREIGN KEY ("roles_id") REFERENCES "cms"."roles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_audit_entries_fk" FOREIGN KEY ("audit_entries_id") REFERENCES "cms"."audit_entries"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "cms"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "cms"."payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_administrators_fk" FOREIGN KEY ("administrators_id") REFERENCES "cms"."administrators"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "settings_share_picture_idx" ON "cms"."settings" USING btree ("share_picture_id");
  CREATE INDEX "settings_saved_by_idx" ON "cms"."settings" USING btree ("saved_by_id");
  CREATE INDEX "settings_updated_at_idx" ON "cms"."settings" USING btree ("updated_at");
  CREATE INDEX "settings_created_at_idx" ON "cms"."settings" USING btree ("created_at");
  CREATE UNIQUE INDEX "settings_locales_parent_id_locale_unique" ON "cms"."settings_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "settings_rels_order_idx" ON "cms"."settings_rels" USING btree ("order");
  CREATE INDEX "settings_rels_parent_idx" ON "cms"."settings_rels" USING btree ("parent_id");
  CREATE INDEX "settings_rels_path_idx" ON "cms"."settings_rels" USING btree ("path");
  CREATE INDEX "settings_rels_administrators_id_idx" ON "cms"."settings_rels" USING btree ("administrators_id");
  CREATE INDEX "_settings_v_parent_idx" ON "cms"."_settings_v" USING btree ("parent_id");
  CREATE INDEX "_settings_v_version_version_share_picture_idx" ON "cms"."_settings_v" USING btree ("version_share_picture_id");
  CREATE INDEX "_settings_v_version_version_saved_by_idx" ON "cms"."_settings_v" USING btree ("version_saved_by_id");
  CREATE INDEX "_settings_v_version_version_updated_at_idx" ON "cms"."_settings_v" USING btree ("version_updated_at");
  CREATE INDEX "_settings_v_version_version_created_at_idx" ON "cms"."_settings_v" USING btree ("version_created_at");
  CREATE INDEX "_settings_v_created_at_idx" ON "cms"."_settings_v" USING btree ("created_at");
  CREATE INDEX "_settings_v_updated_at_idx" ON "cms"."_settings_v" USING btree ("updated_at");
  CREATE UNIQUE INDEX "_settings_v_locales_parent_id_locale_unique" ON "cms"."_settings_v_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "_settings_v_rels_order_idx" ON "cms"."_settings_v_rels" USING btree ("order");
  CREATE INDEX "_settings_v_rels_parent_idx" ON "cms"."_settings_v_rels" USING btree ("parent_id");
  CREATE INDEX "_settings_v_rels_path_idx" ON "cms"."_settings_v_rels" USING btree ("path");
  CREATE INDEX "_settings_v_rels_administrators_id_idx" ON "cms"."_settings_v_rels" USING btree ("administrators_id");
  CREATE INDEX "pictures_updated_at_idx" ON "cms"."pictures" USING btree ("updated_at");
  CREATE INDEX "pictures_created_at_idx" ON "cms"."pictures" USING btree ("created_at");
  CREATE UNIQUE INDEX "pictures_filename_idx" ON "cms"."pictures" USING btree ("filename");
  CREATE INDEX "pictures_original_original_filename_idx" ON "cms"."pictures" USING btree ("original_filename");
  CREATE UNIQUE INDEX "pictures_locales_parent_id_locale_unique" ON "cms"."pictures_locales" USING btree ("_parent_id","_locale");
  CREATE INDEX "pictures_rels_order_idx" ON "cms"."pictures_rels" USING btree ("order");
  CREATE INDEX "pictures_rels_parent_idx" ON "cms"."pictures_rels" USING btree ("parent_id");
  CREATE INDEX "pictures_rels_path_idx" ON "cms"."pictures_rels" USING btree ("path");
  CREATE INDEX "pictures_rels_administrators_id_idx" ON "cms"."pictures_rels" USING btree ("administrators_id");
  CREATE INDEX "publications_administrator_idx" ON "cms"."publications" USING btree ("administrator_id");
  CREATE INDEX "publications_updated_at_idx" ON "cms"."publications" USING btree ("updated_at");
  CREATE INDEX "publications_created_at_idx" ON "cms"."publications" USING btree ("created_at");
  CREATE INDEX "state_nextAttemptAt_idx" ON "cms"."publications" USING btree ("state","next_attempt_at");
  CREATE INDEX "kind_documentId_version_idx" ON "cms"."publications" USING btree ("kind","document_id","version");
  CREATE UNIQUE INDEX "publications_sending_idx" ON "cms"."publications" USING btree ("kind","document_id") WHERE "cms"."publications"."state" = 'sending';
  CREATE INDEX "publications_rels_order_idx" ON "cms"."publications_rels" USING btree ("order");
  CREATE INDEX "publications_rels_parent_idx" ON "cms"."publications_rels" USING btree ("parent_id");
  CREATE INDEX "publications_rels_path_idx" ON "cms"."publications_rels" USING btree ("path");
  CREATE INDEX "publications_rels_administrators_id_idx" ON "cms"."publications_rels" USING btree ("administrators_id");
  CREATE INDEX "administrators_sessions_order_idx" ON "cms"."administrators_sessions" USING btree ("_order");
  CREATE INDEX "administrators_sessions_parent_id_idx" ON "cms"."administrators_sessions" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "administrators_sessions_parent_uuid_idx" ON "cms"."administrators_sessions" USING btree ("_parent_id","_uuid");
  CREATE INDEX "administrators_updated_at_idx" ON "cms"."administrators" USING btree ("updated_at");
  CREATE INDEX "administrators_created_at_idx" ON "cms"."administrators" USING btree ("created_at");
  CREATE UNIQUE INDEX "administrators_email_idx" ON "cms"."administrators" USING btree ("email");
  CREATE INDEX "administrators_rels_order_idx" ON "cms"."administrators_rels" USING btree ("order");
  CREATE INDEX "administrators_rels_parent_idx" ON "cms"."administrators_rels" USING btree ("parent_id");
  CREATE INDEX "administrators_rels_path_idx" ON "cms"."administrators_rels" USING btree ("path");
  CREATE INDEX "administrators_rels_roles_id_idx" ON "cms"."administrators_rels" USING btree ("roles_id");
  CREATE INDEX "administrators_rels_administrators_id_idx" ON "cms"."administrators_rels" USING btree ("administrators_id");
  CREATE INDEX "roles_permissions_order_idx" ON "cms"."roles_permissions" USING btree ("order");
  CREATE INDEX "roles_permissions_parent_idx" ON "cms"."roles_permissions" USING btree ("parent_id");
  CREATE UNIQUE INDEX "roles_name_idx" ON "cms"."roles" USING btree ("name");
  CREATE INDEX "roles_updated_at_idx" ON "cms"."roles" USING btree ("updated_at");
  CREATE INDEX "roles_created_at_idx" ON "cms"."roles" USING btree ("created_at");
  CREATE INDEX "roles_rels_order_idx" ON "cms"."roles_rels" USING btree ("order");
  CREATE INDEX "roles_rels_parent_idx" ON "cms"."roles_rels" USING btree ("parent_id");
  CREATE INDEX "roles_rels_path_idx" ON "cms"."roles_rels" USING btree ("path");
  CREATE INDEX "roles_rels_administrators_id_idx" ON "cms"."roles_rels" USING btree ("administrators_id");
  CREATE INDEX "audit_entries_at_idx" ON "cms"."audit_entries" USING btree ("at");
  CREATE INDEX "audit_entries_administrator_idx" ON "cms"."audit_entries" USING btree ("administrator_id");
  CREATE INDEX "audit_entries_target_id_idx" ON "cms"."audit_entries" USING btree ("target_id");
  CREATE INDEX "audit_entries_rels_order_idx" ON "cms"."audit_entries_rels" USING btree ("order");
  CREATE INDEX "audit_entries_rels_parent_idx" ON "cms"."audit_entries_rels" USING btree ("parent_id");
  CREATE INDEX "audit_entries_rels_path_idx" ON "cms"."audit_entries_rels" USING btree ("path");
  CREATE INDEX "audit_entries_rels_administrators_id_idx" ON "cms"."audit_entries_rels" USING btree ("administrators_id");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "cms"."payload_kv" USING btree ("key");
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
  CREATE INDEX "payload_preferences_key_idx" ON "cms"."payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "cms"."payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "cms"."payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "cms"."payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "cms"."payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "cms"."payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_administrators_id_idx" ON "cms"."payload_preferences_rels" USING btree ("administrators_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "cms"."payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "cms"."payload_migrations" USING btree ("created_at");`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "cms"."settings" CASCADE;
  DROP TABLE "cms"."settings_locales" CASCADE;
  DROP TABLE "cms"."settings_rels" CASCADE;
  DROP TABLE "cms"."_settings_v" CASCADE;
  DROP TABLE "cms"."_settings_v_locales" CASCADE;
  DROP TABLE "cms"."_settings_v_rels" CASCADE;
  DROP TABLE "cms"."pictures" CASCADE;
  DROP TABLE "cms"."pictures_locales" CASCADE;
  DROP TABLE "cms"."pictures_rels" CASCADE;
  DROP TABLE "cms"."publications" CASCADE;
  DROP TABLE "cms"."publications_rels" CASCADE;
  DROP TABLE "cms"."administrators_sessions" CASCADE;
  DROP TABLE "cms"."administrators" CASCADE;
  DROP TABLE "cms"."administrators_rels" CASCADE;
  DROP TABLE "cms"."roles_permissions" CASCADE;
  DROP TABLE "cms"."roles" CASCADE;
  DROP TABLE "cms"."roles_rels" CASCADE;
  DROP TABLE "cms"."audit_entries" CASCADE;
  DROP TABLE "cms"."audit_entries_rels" CASCADE;
  DROP TABLE "cms"."payload_kv" CASCADE;
  DROP TABLE "cms"."payload_locked_documents" CASCADE;
  DROP TABLE "cms"."payload_locked_documents_rels" CASCADE;
  DROP TABLE "cms"."payload_preferences" CASCADE;
  DROP TABLE "cms"."payload_preferences_rels" CASCADE;
  DROP TABLE "cms"."payload_migrations" CASCADE;
  DROP TYPE "cms"."_locales";
  DROP TYPE "cms"."enum_publications_kind";
  DROP TYPE "cms"."enum_publications_operation";
  DROP TYPE "cms"."enum_publications_state";
  DROP TYPE "cms"."enum_administrators_state";
  DROP TYPE "cms"."enum_roles_permissions";
  DROP TYPE "cms"."enum_audit_entries_action";`);
}
