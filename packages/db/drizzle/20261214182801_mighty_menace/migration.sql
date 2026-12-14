CREATE TYPE "bed_status" AS ENUM('available', 'occupied', 'cleaning', 'maintenance');--> statement-breakpoint
CREATE TABLE "bed_assignment" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"bed_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"admitted_by_id" text NOT NULL,
	"admitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"discharged_by_id" text,
	"discharged_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hospital_bed" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"room_id" text NOT NULL,
	"label" text NOT NULL,
	"status" "bed_status" DEFAULT 'available'::"bed_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hospital_room" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"department_id" text,
	"name" text NOT NULL,
	"room_type" text DEFAULT 'general' NOT NULL,
	"daily_rate_minor" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospital_room_daily_rate_non_negative" CHECK ("daily_rate_minor" >= 0)
);
--> statement-breakpoint
CREATE INDEX "bed_assignment_hospital_id_idx" ON "bed_assignment" ("hospital_id");--> statement-breakpoint
CREATE INDEX "bed_assignment_patient_id_idx" ON "bed_assignment" ("patient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bed_assignment_active_bed_unique" ON "bed_assignment" ("bed_id") WHERE "discharged_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "bed_assignment_active_patient_unique" ON "bed_assignment" ("patient_id") WHERE "discharged_at" is null;--> statement-breakpoint
CREATE INDEX "hospital_bed_hospital_id_idx" ON "hospital_bed" ("hospital_id");--> statement-breakpoint
CREATE INDEX "hospital_bed_room_id_idx" ON "hospital_bed" ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_bed_room_label_unique" ON "hospital_bed" ("room_id","label");--> statement-breakpoint
CREATE INDEX "hospital_room_hospital_id_idx" ON "hospital_room" ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hospital_room_hospital_name_unique" ON "hospital_room" ("hospital_id","name");--> statement-breakpoint
ALTER TABLE "bed_assignment" ADD CONSTRAINT "bed_assignment_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "bed_assignment" ADD CONSTRAINT "bed_assignment_bed_id_hospital_bed_id_fkey" FOREIGN KEY ("bed_id") REFERENCES "hospital_bed"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "bed_assignment" ADD CONSTRAINT "bed_assignment_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "bed_assignment" ADD CONSTRAINT "bed_assignment_admitted_by_id_user_id_fkey" FOREIGN KEY ("admitted_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "bed_assignment" ADD CONSTRAINT "bed_assignment_discharged_by_id_user_id_fkey" FOREIGN KEY ("discharged_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "hospital_bed" ADD CONSTRAINT "hospital_bed_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hospital_bed" ADD CONSTRAINT "hospital_bed_room_id_hospital_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "hospital_room"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hospital_room" ADD CONSTRAINT "hospital_room_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "hospital_room" ADD CONSTRAINT "hospital_room_department_id_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "department"("id") ON DELETE SET NULL;