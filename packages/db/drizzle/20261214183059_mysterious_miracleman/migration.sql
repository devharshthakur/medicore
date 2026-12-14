CREATE TYPE "insurance_claim_status" AS ENUM('submitted', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "insurance_claim" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"invoice_id" text NOT NULL,
	"insurer_name" text NOT NULL,
	"policy_number" text NOT NULL,
	"claim_reference" text,
	"claimed_amount_minor" integer NOT NULL,
	"approved_amount_minor" integer,
	"status" "insurance_claim_status" DEFAULT 'submitted'::"insurance_claim_status" NOT NULL,
	"notes" text,
	"submitted_by_id" text NOT NULL,
	"decided_by_id" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "insurance_claim_amounts_non_negative" CHECK ("claimed_amount_minor" >= 0 and ("approved_amount_minor" is null or "approved_amount_minor" >= 0))
);
--> statement-breakpoint
ALTER TABLE "invoice_item" ADD COLUMN "source_type" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "lab_order_item" ADD COLUMN "price_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "insurance_claim_hospital_id_idx" ON "insurance_claim" ("hospital_id");--> statement-breakpoint
CREATE INDEX "insurance_claim_invoice_id_idx" ON "insurance_claim" ("invoice_id");--> statement-breakpoint
CREATE INDEX "insurance_claim_status_idx" ON "insurance_claim" ("status");--> statement-breakpoint
ALTER TABLE "insurance_claim" ADD CONSTRAINT "insurance_claim_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "insurance_claim" ADD CONSTRAINT "insurance_claim_invoice_id_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "insurance_claim" ADD CONSTRAINT "insurance_claim_submitted_by_id_user_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "insurance_claim" ADD CONSTRAINT "insurance_claim_decided_by_id_user_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "user"("id") ON DELETE SET NULL;