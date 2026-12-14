CREATE TYPE "prescription_status" AS ENUM('issued', 'verified', 'dispensed', 'cancelled');--> statement-breakpoint
CREATE TABLE "dispensing_allocation" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"prescription_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispensing_allocation_quantity_positive" CHECK ("quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "medicine" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"name" text NOT NULL,
	"generic_name" text,
	"form" text NOT NULL,
	"unit" text DEFAULT 'piece' NOT NULL,
	"reorder_level" integer DEFAULT 10 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicine_reorder_level_non_negative" CHECK ("reorder_level" >= 0)
);
--> statement-breakpoint
CREATE TABLE "medicine_batch" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"medicine_id" text NOT NULL,
	"batch_number" text NOT NULL,
	"manufacture_date" date NOT NULL,
	"expiry_date" date NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"unit_cost_minor" integer DEFAULT 0 NOT NULL,
	"mrp_minor" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicine_batch_quantity_non_negative" CHECK ("quantity" >= 0),
	CONSTRAINT "medicine_batch_expiry_after_manufacture" CHECK ("expiry_date" > "manufacture_date")
);
--> statement-breakpoint
CREATE TABLE "prescription" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"record_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"issued_by_id" text NOT NULL,
	"status" "prescription_status" DEFAULT 'issued'::"prescription_status" NOT NULL,
	"verified_by_id" text,
	"verified_at" timestamp with time zone,
	"dispensed_by_id" text,
	"dispensed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prescription_item" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"prescription_id" text NOT NULL,
	"medicine_id" text NOT NULL,
	"medicine_name" text NOT NULL,
	"form" text NOT NULL,
	"dosage" text NOT NULL,
	"frequency" text NOT NULL,
	"duration_days" integer NOT NULL,
	"instructions" text,
	"quantity" integer NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prescription_item_quantity_positive" CHECK ("quantity" > 0),
	CONSTRAINT "prescription_item_duration_positive" CHECK ("duration_days" > 0)
);
--> statement-breakpoint
ALTER TABLE "doctor" ADD COLUMN "signature_object_key" text;--> statement-breakpoint
CREATE INDEX "dispensing_allocation_prescription_idx" ON "dispensing_allocation" ("prescription_id");--> statement-breakpoint
CREATE INDEX "medicine_hospital_id_idx" ON "medicine" ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "medicine_hospital_name_unique" ON "medicine" ("hospital_id","name");--> statement-breakpoint
CREATE INDEX "medicine_batch_hospital_id_idx" ON "medicine_batch" ("hospital_id");--> statement-breakpoint
CREATE INDEX "medicine_batch_medicine_expiry_idx" ON "medicine_batch" ("medicine_id","expiry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "medicine_batch_medicine_number_unique" ON "medicine_batch" ("medicine_id","batch_number");--> statement-breakpoint
CREATE INDEX "prescription_hospital_id_idx" ON "prescription" ("hospital_id");--> statement-breakpoint
CREATE INDEX "prescription_record_id_idx" ON "prescription" ("record_id");--> statement-breakpoint
CREATE INDEX "prescription_status_idx" ON "prescription" ("status");--> statement-breakpoint
CREATE INDEX "prescription_item_prescription_id_idx" ON "prescription_item" ("prescription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "prescription_item_position_unique" ON "prescription_item" ("prescription_id","position");--> statement-breakpoint
ALTER TABLE "dispensing_allocation" ADD CONSTRAINT "dispensing_allocation_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "dispensing_allocation" ADD CONSTRAINT "dispensing_allocation_prescription_id_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescription"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "dispensing_allocation" ADD CONSTRAINT "dispensing_allocation_batch_id_medicine_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "medicine_batch"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medicine" ADD CONSTRAINT "medicine_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "medicine_batch" ADD CONSTRAINT "medicine_batch_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "medicine_batch" ADD CONSTRAINT "medicine_batch_medicine_id_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicine"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_record_id_medical_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "medical_record"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_issued_by_id_user_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_verified_by_id_user_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "prescription" ADD CONSTRAINT "prescription_dispensed_by_id_user_id_fkey" FOREIGN KEY ("dispensed_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "prescription_item" ADD CONSTRAINT "prescription_item_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "prescription_item" ADD CONSTRAINT "prescription_item_prescription_id_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescription"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "prescription_item" ADD CONSTRAINT "prescription_item_medicine_id_medicine_id_fkey" FOREIGN KEY ("medicine_id") REFERENCES "medicine"("id") ON DELETE RESTRICT;