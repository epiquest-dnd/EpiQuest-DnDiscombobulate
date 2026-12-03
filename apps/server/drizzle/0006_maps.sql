CREATE TYPE "game"."grid_type" AS ENUM('square', 'hex');--> statement-breakpoint
CREATE TYPE "game"."layer_kind" AS ENUM('background', 'decor', 'tokens', 'gm');--> statement-breakpoint
CREATE TABLE "game"."asset" (
	"id" uuid PRIMARY KEY NOT NULL,
	"campaign_id" uuid NOT NULL,
	"uploaded_by" uuid,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"credit" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game"."map" (
	"id" uuid PRIMARY KEY NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"grid_type" "game"."grid_type" NOT NULL,
	"width_cells" integer NOT NULL,
	"height_cells" integer NOT NULL,
	"cell_px" integer NOT NULL,
	"cell_ft" integer DEFAULT 5 NOT NULL,
	"fog_enabled" boolean DEFAULT false NOT NULL,
	"background_asset_id" uuid,
	"background_offset" jsonb DEFAULT '{"x":0,"y":0}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game"."map_layer" (
	"id" uuid PRIMARY KEY NOT NULL,
	"map_id" uuid NOT NULL,
	"kind" "game"."layer_kind" NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game"."map_object" (
	"id" uuid PRIMARY KEY NOT NULL,
	"layer_id" uuid NOT NULL,
	"asset_id" uuid,
	"shape" jsonb NOT NULL,
	"label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "game"."asset" ADD CONSTRAINT "asset_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "game"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."asset" ADD CONSTRAINT "asset_uploaded_by_app_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "game"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."map" ADD CONSTRAINT "map_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "game"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."map" ADD CONSTRAINT "map_background_asset_id_asset_id_fk" FOREIGN KEY ("background_asset_id") REFERENCES "game"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."map_layer" ADD CONSTRAINT "map_layer_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "game"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."map_object" ADD CONSTRAINT "map_object_layer_id_map_layer_id_fk" FOREIGN KEY ("layer_id") REFERENCES "game"."map_layer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game"."map_object" ADD CONSTRAINT "map_object_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "game"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asset_campaign_id_sha256_idx" ON "game"."asset" USING btree ("campaign_id","sha256");--> statement-breakpoint
CREATE INDEX "map_campaign_id_idx" ON "game"."map" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "map_layer_map_id_kind_idx" ON "game"."map_layer" USING btree ("map_id","kind");--> statement-breakpoint
CREATE INDEX "map_object_layer_id_idx" ON "game"."map_object" USING btree ("layer_id");