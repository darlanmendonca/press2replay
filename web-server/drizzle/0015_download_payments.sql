-- Idempotente: bancos de dev que ja tinham a tabela/coluna (migrations antigas da branch payments) nao falham.
CREATE TABLE IF NOT EXISTS "purchase" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stripe_session_id" text NOT NULL,
	"plan" text NOT NULL,
	"venue_id" text NOT NULL,
	"court_id" text NOT NULL,
	"replay_id" uuid,
	"amount_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"email" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "purchase_stripe_session_id_unique" UNIQUE("stripe_session_id")
);
--> statement-breakpoint
ALTER TABLE "venue" ADD COLUMN IF NOT EXISTS "require_download_payment" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "purchase_email_idx" ON "purchase" USING btree ("email");