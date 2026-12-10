CREATE TYPE "blood_group" AS ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-');--> statement-breakpoint
CREATE TYPE "patient_gender" AS ENUM('male', 'female', 'other', 'prefer_not_to_say');--> statement-breakpoint
CREATE TABLE "address" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"line1" text NOT NULL,
	"line2" text,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"postal_code" text NOT NULL,
	"country" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "department" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doctor" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"hospital_id" text NOT NULL,
	"specialisation" text NOT NULL,
	"license_number" text NOT NULL,
	"qualification" text,
	"experience_years" integer,
	"consultation_fee_cents" integer DEFAULT 0 NOT NULL,
	"phone" text,
	"bio" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_consultation_fee_non_negative" CHECK ("consultation_fee_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "doctor_availability" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"department_id" text NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"slot_duration_minutes" integer DEFAULT 30 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_availability_day_range" CHECK ("day_of_week" >= 0 and "day_of_week" <= 6),
	CONSTRAINT "doctor_availability_slot_duration_range" CHECK ("slot_duration_minutes" >= 10 and "slot_duration_minutes" <= 120),
	CONSTRAINT "doctor_availability_time_order" CHECK ("start_time" < "end_time")
);
--> statement-breakpoint
CREATE TABLE "doctor_department" (
	"doctor_id" text,
	"department_id" text,
	"hospital_id" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "doctor_department_pk" PRIMARY KEY("doctor_id","department_id")
);
--> statement-breakpoint
CREATE TABLE "patient" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL UNIQUE,
	"hospital_id" text NOT NULL,
	"mrn" text NOT NULL,
	"date_of_birth" text NOT NULL,
	"gender" "patient_gender" NOT NULL,
	"blood_group" "blood_group",
	"phone" text,
	"emergency_contact_name" text,
	"emergency_contact_phone" text,
	"emergency_contact_relation" text,
	"address_id" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hospital" ADD COLUMN "address_id" text;--> statement-breakpoint
CREATE INDEX "address_hospital_id_idx" ON "address" ("hospital_id");--> statement-breakpoint
CREATE INDEX "department_hospital_id_idx" ON "department" ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "department_hospital_name_unique" ON "department" ("hospital_id","name");--> statement-breakpoint
CREATE INDEX "doctor_hospital_id_idx" ON "doctor" ("hospital_id");--> statement-breakpoint
CREATE INDEX "doctor_specialisation_idx" ON "doctor" ("specialisation");--> statement-breakpoint
CREATE INDEX "doctor_deleted_at_idx" ON "doctor" ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "doctor_hospital_license_unique" ON "doctor" ("hospital_id","license_number") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE INDEX "doctor_availability_hospital_id_idx" ON "doctor_availability" ("hospital_id");--> statement-breakpoint
CREATE INDEX "doctor_availability_doctor_day_idx" ON "doctor_availability" ("doctor_id","day_of_week");--> statement-breakpoint
CREATE INDEX "doctor_availability_department_id_idx" ON "doctor_availability" ("department_id");--> statement-breakpoint
CREATE INDEX "doctor_department_hospital_id_idx" ON "doctor_department" ("hospital_id");--> statement-breakpoint
CREATE INDEX "doctor_department_department_id_idx" ON "doctor_department" ("department_id");--> statement-breakpoint
CREATE INDEX "patient_hospital_id_idx" ON "patient" ("hospital_id");--> statement-breakpoint
CREATE INDEX "patient_address_id_idx" ON "patient" ("address_id");--> statement-breakpoint
CREATE INDEX "patient_deleted_at_idx" ON "patient" ("deleted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "patient_hospital_mrn_unique" ON "patient" ("hospital_id","mrn");--> statement-breakpoint
CREATE INDEX "hospital_address_id_idx" ON "hospital" ("address_id");--> statement-breakpoint
ALTER TABLE "address" ADD CONSTRAINT "address_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "department" ADD CONSTRAINT "department_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor" ADD CONSTRAINT "doctor_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor" ADD CONSTRAINT "doctor_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_availability" ADD CONSTRAINT "doctor_availability_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_availability" ADD CONSTRAINT "doctor_availability_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_availability" ADD CONSTRAINT "doctor_availability_department_id_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_department" ADD CONSTRAINT "doctor_department_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_department" ADD CONSTRAINT "doctor_department_department_id_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "doctor_department" ADD CONSTRAINT "doctor_department_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "patient" ADD CONSTRAINT "patient_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "patient" ADD CONSTRAINT "patient_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "patient" ADD CONSTRAINT "patient_address_id_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "address"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "hospital" ADD CONSTRAINT "hospital_address_id_address_id_fkey" FOREIGN KEY ("address_id") REFERENCES "address"("id") ON DELETE SET NULL;