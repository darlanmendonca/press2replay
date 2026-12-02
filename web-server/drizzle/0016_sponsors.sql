CREATE TABLE "venue_sponsor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"venue_id" text NOT NULL,
	"position" integer NOT NULL,
	"blob_path" text NOT NULL,
	"content_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "replay" ADD COLUMN "branding_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "venue_sponsor" ADD CONSTRAINT "venue_sponsor_venue_id_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venue_sponsor_venue_idx" ON "venue_sponsor" USING btree ("venue_id","position");