CREATE TYPE "game"."campaign_role" AS ENUM('gm', 'player');--> statement-breakpoint
CREATE TABLE "game"."campaign" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"invite_code_hash" text,
	"invite_expires_at" timestamp with time zone,
	"version" integer DEFAULT 0 NOT NULL,
	"next_log_seq" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_invite_code_hash_unique" UNIQUE("invite_code_hash")
);
--> statement-breakpoint
CREATE TABLE "game"."campaign_member" (
	"campaign_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "game"."campaign_role" NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_member_campaign_id_user_id_pk" PRIMARY KEY("campaign_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "game"."campaign_member" ADD CONSTRAINT "campaign_member_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "game"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."campaign_member" ADD CONSTRAINT "campaign_member_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "game"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_member_one_gm_idx" ON "game"."campaign_member" USING btree ("campaign_id") WHERE role = 'gm';--> statement-breakpoint
CREATE INDEX "campaign_member_user_id_idx" ON "game"."campaign_member" USING btree ("user_id");