ALTER TABLE "game"."asset" ADD COLUMN "width_px" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "game"."asset" ADD COLUMN "height_px" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "game"."map_object" ADD COLUMN "style" jsonb;--> statement-breakpoint
ALTER TABLE "game"."map_object" ADD COLUMN "z_index" integer DEFAULT 0 NOT NULL;