CREATE TABLE "account_deletions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"state" text DEFAULT 'processing' NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "account_deletions_state" CHECK ("account_deletions"."state" in ('processing', 'completed'))
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"blocker_user_id" text NOT NULL,
	"blocked_email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocks_blocker_user_id_blocked_email_pk" PRIMARY KEY("blocker_user_id","blocked_email"),
	CONSTRAINT "blocks_email_lowercase" CHECK ("blocks"."blocked_email" = lower("blocks"."blocked_email"))
);
--> statement-breakpoint
CREATE TABLE "display_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"motion" text DEFAULT 'system' NOT NULL,
	"contrast" text DEFAULT 'system' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "display_preferences_theme" CHECK ("display_preferences"."theme" in ('system', 'light', 'dark')),
	CONSTRAINT "display_preferences_motion" CHECK ("display_preferences"."motion" in ('system', 'reduce', 'allow')),
	CONSTRAINT "display_preferences_contrast" CHECK ("display_preferences"."contrast" in ('system', 'standard', 'more'))
);
--> statement-breakpoint
CREATE TABLE "export_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"state" text DEFAULT 'queued' NOT NULL,
	"byte_size" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	CONSTRAINT "export_jobs_state" CHECK ("export_jobs"."state" in ('queued', 'ready', 'failed', 'expired'))
);
--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_user_id_auth_users_id_fk" FOREIGN KEY ("blocker_user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "display_preferences" ADD CONSTRAINT "display_preferences_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_deletions_one_open" ON "account_deletions" USING btree ("user_id") WHERE "account_deletions"."state" = 'processing';--> statement-breakpoint
CREATE INDEX "blocks_blocked" ON "blocks" USING btree ("blocked_email");--> statement-breakpoint
CREATE INDEX "export_jobs_user_time" ON "export_jobs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "export_jobs_one_queued" ON "export_jobs" USING btree ("user_id") WHERE "export_jobs"."state" = 'queued';