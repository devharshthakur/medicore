CREATE TABLE "medical_record" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"appointment_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medical_record_entry" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"record_id" text NOT NULL,
	"author_id" text NOT NULL,
	"content_ciphertext" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "medical_record_appointment_unique" ON "medical_record" ("appointment_id");--> statement-breakpoint
CREATE INDEX "medical_record_hospital_id_idx" ON "medical_record" ("hospital_id");--> statement-breakpoint
CREATE INDEX "medical_record_patient_id_idx" ON "medical_record" ("patient_id");--> statement-breakpoint
CREATE INDEX "medical_record_doctor_id_idx" ON "medical_record" ("doctor_id");--> statement-breakpoint
CREATE INDEX "medical_record_entry_hospital_id_idx" ON "medical_record_entry" ("hospital_id");--> statement-breakpoint
CREATE INDEX "medical_record_entry_record_id_idx" ON "medical_record_entry" ("record_id");--> statement-breakpoint
CREATE INDEX "medical_record_entry_author_id_idx" ON "medical_record_entry" ("author_id");--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_appointment_id_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointment"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record" ADD CONSTRAINT "medical_record_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record_entry" ADD CONSTRAINT "medical_record_entry_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record_entry" ADD CONSTRAINT "medical_record_entry_record_id_medical_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "medical_record"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "medical_record_entry" ADD CONSTRAINT "medical_record_entry_author_id_user_id_fkey" FOREIGN KEY ("author_id") REFERENCES "user"("id") ON DELETE RESTRICT;