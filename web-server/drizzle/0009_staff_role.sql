ALTER TABLE "venue_staff" ADD COLUMN "role" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "venue_staff" ADD CONSTRAINT "venue_staff_role_check" CHECK ("venue_staff"."role" in ('admin', 'staff'));--> statement-breakpoint
-- Quem era admin (booleano is_admin) passa ao papel admin; o resto fica staff.
UPDATE "venue_staff" SET "role" = 'admin' WHERE "is_admin" = true;
