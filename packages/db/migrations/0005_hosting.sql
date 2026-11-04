CREATE TABLE "event_venues" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"detail" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "status" text DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "visibility" text DEFAULT 'unlisted' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "location_area" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "canceled_at" timestamp with time zone;--> statement-breakpoint
-- Events from before hosting (ADR-027) were invitation-only and already visible to their guests.
UPDATE "events" SET "status" = 'published', "visibility" = 'invite_only', "published_at" = "created_at";--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "source" text DEFAULT 'host' NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "email_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "emailed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_venues" ADD CONSTRAINT "event_venues_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_owner_id_auth_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."auth_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_owner" ON "events" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_status" CHECK ("events"."status" in ('draft', 'published', 'canceled'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_visibility" CHECK ("events"."visibility" in ('public', 'unlisted', 'invite_only'));--> statement-breakpoint
-- Titles had no length limit before; trim legacy rows so the constraint below can be added.
UPDATE "events" SET "title" = left(btrim("title"), 120) WHERE char_length("title") > 120 OR "title" <> btrim("title");--> statement-breakpoint
UPDATE "events" SET "title" = 'Untitled event' WHERE "title" = '';--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_title_length" CHECK (char_length("events"."title") between 1 and 120);--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_ends_after_start" CHECK ("events"."ends_at" is null or ("events"."starts_at" is not null and "events"."ends_at" > "events"."starts_at"));--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_source" CHECK ("invitations"."source" in ('host', 'link'));