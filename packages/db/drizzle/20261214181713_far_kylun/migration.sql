CREATE TABLE "medical_record_attachment" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"record_id" text NOT NULL,
	"uploaded_by_id" text NOT NULL,
	"object_key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medical_record_attachment_size_positive" CHECK ("size_bytes" > 0)
);
--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "chief_complaint" text;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "systolic_bp" integer;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "diastolic_bp" integer;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "pulse" integer;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "temperature_c" double precision;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "spo2" integer;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "weight_kg" double precision;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "bmi" double precision;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "diagnosis_code" text;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "clinical_ciphertext" text;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "clinical_updated_by_id" text;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "clinical_updated_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "medical_record_attachment_hospital_id_idx" ON "medical_record_attachment" ("hospital_id");--> statement-breakpoint
CREATE INDEX "medical_record_attachment_record_id_idx" ON "medical_record_attachment" ("record_id");--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_clinical_updated_by_id_user_id_fkey" FOREIGN KEY ("clinical_updated_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "medical_record_attachment" ADD CONSTRAINT "medical_record_attachment_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record_attachment" ADD CONSTRAINT "medical_record_attachment_record_id_medical_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "medical_record"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record_attachment" ADD CONSTRAINT "medical_record_attachment_uploaded_by_id_user_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_bp_order" CHECK ("systolic_bp" is null or "diastolic_bp" is null or "systolic_bp" > "diastolic_bp");--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_spo2_range" CHECK ("spo2" is null or ("spo2" >= 0 and "spo2" <= 100));