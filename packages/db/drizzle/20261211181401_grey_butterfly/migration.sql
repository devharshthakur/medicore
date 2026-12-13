CREATE TYPE "appointment_status" AS ENUM('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show');--> statement-breakpoint
CREATE TABLE "appointment" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"department_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" "appointment_status" DEFAULT 'pending'::"appointment_status" NOT NULL,
	"is_emergency" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointment_time_order" CHECK ("starts_at" < "ends_at")
);
--> statement-breakpoint
ALTER TABLE "hospital" ADD COLUMN "time_zone" text DEFAULT 'Asia/Kolkata' NOT NULL;--> statement-breakpoint
ALTER TABLE "hospital" ALTER COLUMN "time_zone" DROP DEFAULT;--> statement-breakpoint
CREATE INDEX "appointment_hospital_id_idx" ON "appointment" ("hospital_id");--> statement-breakpoint
CREATE INDEX "appointment_patient_start_idx" ON "appointment" ("patient_id","starts_at");--> statement-breakpoint
CREATE INDEX "appointment_doctor_start_idx" ON "appointment" ("doctor_id","starts_at");--> statement-breakpoint
CREATE INDEX "appointment_department_id_idx" ON "appointment" ("department_id");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_department_id_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id");
