CREATE TYPE "public"."workspace_role" AS ENUM('owner', 'admin', 'member');--> statement-breakpoint
CREATE TABLE "workspace_invitations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "workspace_role" DEFAULT 'member' NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_invitations_token_hash_unique" UNIQUE("token_hash")
);--> statement-breakpoint
CREATE TABLE "workspace_memberships" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "workspace_role" DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug")
);--> statement-breakpoint
ALTER TABLE "entity_tags" DROP CONSTRAINT "entity_tags_tag_id_tags_id_fk";--> statement-breakpoint
ALTER TABLE "inbox_items" DROP CONSTRAINT "inbox_items_attachment_id_attachments_id_fk";--> statement-breakpoint
ALTER TABLE "notes" DROP CONSTRAINT "notes_parent_note_id_notes_id_fk";--> statement-breakpoint
ALTER TABLE "notes" DROP CONSTRAINT "notes_project_id_projects_id_fk";--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_area_id_areas_id_fk";--> statement-breakpoint
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_project_id_projects_id_fk";--> statement-breakpoint
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_parent_task_id_tasks_id_fk";--> statement-breakpoint
DROP INDEX "areas_user_slug_uq";--> statement-breakpoint
DROP INDEX "attachments_user_idx";--> statement-breakpoint
DROP INDEX "daily_logs_user_date_uq";--> statement-breakpoint
DROP INDEX "inbox_untriaged_idx";--> statement-breakpoint
DROP INDEX "notes_user_pinned_idx";--> statement-breakpoint
DROP INDEX "projects_user_active_idx";--> statement-breakpoint
DROP INDEX "tags_user_name_uq";--> statement-breakpoint
DROP INDEX "tasks_status_scheduled_idx";--> statement-breakpoint
DROP INDEX "tasks_due_date_idx";--> statement-breakpoint
DROP INDEX "entity_links_edge_uq";--> statement-breakpoint
DROP INDEX "entity_links_target_idx";--> statement-breakpoint
ALTER TABLE "areas" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "daily_logs" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "entity_links" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "entity_tags" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "inbox_items" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "tags" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
-- Backfill: every existing account gets one "Personal" workspace it owns, holding all of its rows.
INSERT INTO "workspaces" ("id", "name", "slug", "created_by")
SELECT gen_random_uuid(), 'Personal',
	CASE WHEN row_number() OVER (ORDER BY "created_at", "id") = 1 THEN 'personal'
		ELSE 'personal-' || right(replace("id"::text, '-', ''), 12) END,
	"id"
FROM "user";--> statement-breakpoint
INSERT INTO "workspace_memberships" ("id", "workspace_id", "user_id", "role")
SELECT gen_random_uuid(), "id", "created_by", 'owner' FROM "workspaces";--> statement-breakpoint
UPDATE "areas" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "areas"."user_id";--> statement-breakpoint
UPDATE "attachments" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "attachments"."user_id";--> statement-breakpoint
UPDATE "daily_logs" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "daily_logs"."user_id";--> statement-breakpoint
UPDATE "entity_links" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "entity_links"."user_id";--> statement-breakpoint
UPDATE "inbox_items" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "inbox_items"."user_id";--> statement-breakpoint
UPDATE "notes" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "notes"."user_id";--> statement-breakpoint
UPDATE "projects" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "projects"."user_id";--> statement-breakpoint
UPDATE "tags" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "tags"."user_id";--> statement-breakpoint
UPDATE "tasks" SET "workspace_id" = w."id" FROM "workspaces" w WHERE w."created_by" = "tasks"."user_id";--> statement-breakpoint
UPDATE "entity_tags" SET "workspace_id" = t."workspace_id" FROM "tags" t WHERE t."id" = "entity_tags"."tag_id";--> statement-breakpoint
ALTER TABLE "areas" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "attachments" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_logs" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "entity_links" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "entity_tags" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "inbox_items" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_workspace_id_uq" UNIQUE("workspace_id","id");--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_accepted_by_user_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_memberships" ADD CONSTRAINT "workspace_memberships_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_invitations_pending_uq" ON "workspace_invitations" USING btree ("workspace_id","email") WHERE "workspace_invitations"."accepted_at" IS NULL AND "workspace_invitations"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "workspace_invitations_email_idx" ON "workspace_invitations" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_memberships_workspace_user_uq" ON "workspace_memberships" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "workspace_memberships_user_idx" ON "workspace_memberships" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_memberships_one_owner_uq" ON "workspace_memberships" USING btree ("workspace_id") WHERE "workspace_memberships"."role" = 'owner';--> statement-breakpoint
ALTER TABLE "areas" ADD CONSTRAINT "areas_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_logs" ADD CONSTRAINT "daily_logs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_links" ADD CONSTRAINT "entity_links_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_tags" ADD CONSTRAINT "entity_tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_tags" ADD CONSTRAINT "entity_tags_tag_fk" FOREIGN KEY ("workspace_id","tag_id") REFERENCES "public"."tags"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox_items" ADD CONSTRAINT "inbox_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inbox_items" ADD CONSTRAINT "inbox_items_attachment_fk" FOREIGN KEY ("workspace_id","attachment_id") REFERENCES "public"."attachments"("workspace_id","id") ON DELETE set null ("attachment_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_parent_fk" FOREIGN KEY ("workspace_id","parent_note_id") REFERENCES "public"."notes"("workspace_id","id") ON DELETE set null ("parent_note_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE set null ("project_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_area_fk" FOREIGN KEY ("workspace_id","area_id") REFERENCES "public"."areas"("workspace_id","id") ON DELETE set null ("area_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE set null ("project_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_parent_fk" FOREIGN KEY ("workspace_id","parent_task_id") REFERENCES "public"."tasks"("workspace_id","id") ON DELETE set null ("parent_task_id") ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "areas_workspace_slug_uq" ON "areas" USING btree ("workspace_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_logs_workspace_user_date_uq" ON "daily_logs" USING btree ("workspace_id","user_id","log_date");--> statement-breakpoint
CREATE INDEX "inbox_workspace_untriaged_idx" ON "inbox_items" USING btree ("workspace_id","user_id","created_at") WHERE "inbox_items"."triaged_at" IS NULL AND "inbox_items"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "notes_workspace_pinned_idx" ON "notes" USING btree ("workspace_id","is_pinned","updated_at") WHERE "notes"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "projects_workspace_active_idx" ON "projects" USING btree ("workspace_id","status","sort_key") WHERE "projects"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "tags_workspace_name_uq" ON "tags" USING btree ("workspace_id","name");--> statement-breakpoint
CREATE INDEX "tasks_workspace_status_scheduled_idx" ON "tasks" USING btree ("workspace_id","status","scheduled_date") WHERE "tasks"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "tasks_workspace_due_date_idx" ON "tasks" USING btree ("workspace_id","due_date") WHERE "tasks"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "entity_links_edge_uq" ON "entity_links" USING btree ("workspace_id","source_type","source_id","target_type","target_id","relation");--> statement-breakpoint
CREATE INDEX "entity_links_target_idx" ON "entity_links" USING btree ("workspace_id","target_type","target_id");
