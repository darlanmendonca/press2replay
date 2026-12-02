-- Codigos de acesso valem 4h: os existentes (sem quadra) sao descartados.
DELETE FROM "access_code";--> statement-breakpoint
ALTER TABLE "access_code" DROP CONSTRAINT "access_code_venue_code_unique";--> statement-breakpoint
ALTER TABLE "access_code" DROP CONSTRAINT "access_code_venue_id_venue_id_fk";
--> statement-breakpoint
ALTER TABLE "access_code" ADD COLUMN "court_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "access_code" ADD CONSTRAINT "access_code_court_fk" FOREIGN KEY ("venue_id","court_id") REFERENCES "public"."court"("venue_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_code" ADD CONSTRAINT "access_code_court_code_unique" UNIQUE("venue_id","court_id","code");