CREATE TYPE "invoice_status" AS ENUM('draft', 'finalized');--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"status" "invoice_status" DEFAULT 'draft'::"invoice_status" NOT NULL,
	"total_minor" integer DEFAULT 0 NOT NULL,
	"finalized_at" timestamp with time zone,
	"finalized_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_total_minor_non_negative" CHECK ("total_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invoice_item" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"invoice_id" text NOT NULL,
	"description" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_minor" integer NOT NULL,
	"amount_minor" integer NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_item_quantity_positive" CHECK ("quantity" > 0),
	CONSTRAINT "invoice_item_unit_price_non_negative" CHECK ("unit_price_minor" >= 0),
	CONSTRAINT "invoice_item_amount_matches" CHECK ("amount_minor" = "quantity" * "unit_price_minor")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_appointment_unique" ON "invoice" ("appointment_id");--> statement-breakpoint
CREATE INDEX "invoice_hospital_id_idx" ON "invoice" ("hospital_id");--> statement-breakpoint
CREATE INDEX "invoice_patient_id_idx" ON "invoice" ("patient_id");--> statement-breakpoint
CREATE INDEX "invoice_status_idx" ON "invoice" ("status");--> statement-breakpoint
CREATE INDEX "invoice_item_hospital_id_idx" ON "invoice_item" ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_item_position_unique" ON "invoice_item" ("invoice_id","position");--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_appointment_id_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_finalized_by_id_user_id_fkey" FOREIGN KEY ("finalized_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invoice_item" ADD CONSTRAINT "invoice_item_invoice_id_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE RESTRICT;