CREATE TYPE "rules"."ability" AS ENUM('STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA');--> statement-breakpoint
CREATE TYPE "rules"."feat_category" AS ENUM('origin', 'general', 'fightingStyle', 'epicBoon');--> statement-breakpoint
CREATE TYPE "rules"."import_status" AS ENUM('running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "rules"."item_category" AS ENUM('weapon', 'armor', 'gear', 'tool', 'mount', 'vehicle', 'magicItem');--> statement-breakpoint
CREATE TYPE "rules"."review_status" AS ENUM('auto', 'checked');--> statement-breakpoint
CREATE TYPE "rules"."rule_kind" AS ENUM('species', 'class', 'subclass', 'background', 'feat', 'spell', 'item', 'monster', 'condition');--> statement-breakpoint
CREATE TABLE "rules"."background" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('background'::rules.rule_kind) STORED NOT NULL,
	"feat_id" text,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."class_spell" (
	"class_id" text NOT NULL,
	"spell_id" text NOT NULL,
	CONSTRAINT "class_spell_class_id_spell_id_pk" PRIMARY KEY("class_id","spell_id")
);
--> statement-breakpoint
CREATE TABLE "rules"."condition" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('condition'::rules.rule_kind) STORED NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."feat" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('feat'::rules.rule_kind) STORED NOT NULL,
	"category" "rules"."feat_category" NOT NULL,
	"prerequisite" jsonb,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."import_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"document_key" text NOT NULL,
	"cache_hash" text NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"status" "rules"."import_status" NOT NULL,
	"counts" jsonb
);
--> statement-breakpoint
CREATE TABLE "rules"."item" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('item'::rules.rule_kind) STORED NOT NULL,
	"category" "rules"."item_category" NOT NULL,
	"rarity" text,
	"weight_lb" numeric,
	"cost_cp" integer,
	"requires_attunement" boolean NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."monster" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('monster'::rules.rule_kind) STORED NOT NULL,
	"creature_type" text NOT NULL,
	"size" text NOT NULL,
	"challenge_rating" numeric NOT NULL,
	"xp" integer NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."class" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('class'::rules.rule_kind) STORED NOT NULL,
	"hit_die" integer NOT NULL,
	"spellcasting_ability" "rules"."ability",
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."rule_entry" (
	"kind" "rules"."rule_kind" NOT NULL,
	"id" text NOT NULL,
	"import_id" uuid NOT NULL,
	"review" "rules"."review_status" DEFAULT 'auto' NOT NULL,
	"source_hash" text NOT NULL,
	CONSTRAINT "rule_entry_kind_id_pk" PRIMARY KEY("kind","id")
);
--> statement-breakpoint
CREATE TABLE "rules"."rule_text" (
	"kind" "rules"."rule_kind" NOT NULL,
	"entry_id" text NOT NULL,
	"lang" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"extra" jsonb,
	CONSTRAINT "rule_text_kind_entry_id_lang_pk" PRIMARY KEY("kind","entry_id","lang")
);
--> statement-breakpoint
CREATE TABLE "rules"."species" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('species'::rules.rule_kind) STORED NOT NULL,
	"size" text,
	"speed_ft" integer,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."spell" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('spell'::rules.rule_kind) STORED NOT NULL,
	"level" integer NOT NULL,
	"school" text NOT NULL,
	"ritual" boolean NOT NULL,
	"concentration" boolean NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rules"."subclass" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "rules"."rule_kind" GENERATED ALWAYS AS ('subclass'::rules.rule_kind) STORED NOT NULL,
	"class_id" text NOT NULL,
	"level" integer NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rules"."background" ADD CONSTRAINT "background_feat_id_feat_id_fk" FOREIGN KEY ("feat_id") REFERENCES "rules"."feat"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."background" ADD CONSTRAINT "background_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."class_spell" ADD CONSTRAINT "class_spell_class_id_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "rules"."class"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."class_spell" ADD CONSTRAINT "class_spell_spell_id_spell_id_fk" FOREIGN KEY ("spell_id") REFERENCES "rules"."spell"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."condition" ADD CONSTRAINT "condition_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."feat" ADD CONSTRAINT "feat_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."item" ADD CONSTRAINT "item_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."monster" ADD CONSTRAINT "monster_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."class" ADD CONSTRAINT "class_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."rule_entry" ADD CONSTRAINT "rule_entry_import_id_import_version_id_fk" FOREIGN KEY ("import_id") REFERENCES "rules"."import_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."rule_text" ADD CONSTRAINT "rule_text_kind_entry_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","entry_id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."species" ADD CONSTRAINT "species_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."spell" ADD CONSTRAINT "spell_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."subclass" ADD CONSTRAINT "subclass_class_id_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "rules"."class"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules"."subclass" ADD CONSTRAINT "subclass_kind_id_rule_entry_kind_id_fk" FOREIGN KEY ("kind","id") REFERENCES "rules"."rule_entry"("kind","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "class_spell_spell_id_idx" ON "rules"."class_spell" USING btree ("spell_id");--> statement-breakpoint
CREATE INDEX "item_category_idx" ON "rules"."item" USING btree ("category");--> statement-breakpoint
CREATE INDEX "monster_search_idx" ON "rules"."monster" USING btree ("creature_type","challenge_rating","size");--> statement-breakpoint
CREATE INDEX "rule_text_name_trgm_idx" ON "rules"."rule_text" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "rule_text_lang_idx" ON "rules"."rule_text" USING btree ("lang");--> statement-breakpoint
CREATE INDEX "spell_level_idx" ON "rules"."spell" USING btree ("level");--> statement-breakpoint
CREATE INDEX "subclass_class_id_idx" ON "rules"."subclass" USING btree ("class_id");