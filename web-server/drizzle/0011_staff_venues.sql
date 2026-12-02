CREATE TABLE "venue_staff_venue" (
	"staff_id" uuid NOT NULL,
	"venue_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venue_staff_venue_staff_id_venue_id_pk" PRIMARY KEY("staff_id","venue_id")
);
--> statement-breakpoint
ALTER TABLE "venue_staff_venue" ADD CONSTRAINT "venue_staff_venue_staff_id_venue_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."venue_staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "venue_staff_venue" ADD CONSTRAINT "venue_staff_venue_venue_id_venue_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."venue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venue_staff_venue_venue_idx" ON "venue_staff_venue" USING btree ("venue_id");