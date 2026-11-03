CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"purpose" text NOT NULL,
	"state" text NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"error_code" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "media_assets_id_owner" UNIQUE("id","owner_user_id"),
	CONSTRAINT "media_assets_purpose" CHECK ("media_assets"."purpose" in ('avatar')),
	CONSTRAINT "media_assets_state" CHECK ("media_assets"."state" in ('quarantined', 'ready', 'rejected', 'deleted')),
	CONSTRAINT "media_assets_byte_size" CHECK ("media_assets"."byte_size" between 1 and 15728640),
	CONSTRAINT "media_assets_ready_dimensions" CHECK ("media_assets"."state" <> 'ready' or (coalesce("media_assets"."width", 0) > 0 and coalesce("media_assets"."height", 0) > 0))
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "avatar_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_auth_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_assets_owner_time" ON "media_assets" USING btree ("owner_user_id","created_at");--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_avatar_owned" FOREIGN KEY ("avatar_asset_id","user_id") REFERENCES "public"."media_assets"("id","owner_user_id") ON DELETE no action ON UPDATE no action;