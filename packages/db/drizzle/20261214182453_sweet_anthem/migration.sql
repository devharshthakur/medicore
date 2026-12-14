CREATE TYPE "lab_order_status" AS ENUM('ordered', 'sample_collected', 'in_progress', 'result_submitted', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "lab_order" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"record_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"ordered_by_id" text NOT NULL,
	"status" "lab_order_status" DEFAULT 'ordered'::"lab_order_status" NOT NULL,
	"received_by_id" text,
	"received_at" timestamp with time zone,
	"result_by_id" text,
	"result_at" timestamp with time zone,
	"approved_by_id" text,
	"approved_at" timestamp with time zone,
	"rejection_note" text,
	"report_object_key" text,
	"report_file_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lab_order_item" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"order_id" text NOT NULL,
	"test_id" text NOT NULL,
	"test_name" text NOT NULL,
	"unit" text NOT NULL,
	"reference_min_male" double precision,
	"reference_max_male" double precision,
	"reference_min_female" double precision,
	"reference_max_female" double precision,
	"result_value" double precision,
	"result_flag" text,
	"result_note" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lab_test" (
	"id" text PRIMARY KEY,
	"hospital_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"unit" text NOT NULL,
	"reference_min_male" double precision,
	"reference_max_male" double precision,
	"reference_min_female" double precision,
	"reference_max_female" double precision,
	"price_minor" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lab_test_price_non_negative" CHECK ("price_minor" >= 0),
	CONSTRAINT "lab_test_male_range_order" CHECK ("reference_min_male" is null or "reference_max_male" is null or "reference_min_male" <= "reference_max_male"),
	CONSTRAINT "lab_test_female_range_order" CHECK ("reference_min_female" is null or "reference_max_female" is null or "reference_min_female" <= "reference_max_female")
);
--> statement-breakpoint
CREATE INDEX "lab_order_hospital_id_idx" ON "lab_order" ("hospital_id");--> statement-breakpoint
CREATE INDEX "lab_order_record_id_idx" ON "lab_order" ("record_id");--> statement-breakpoint
CREATE INDEX "lab_order_status_idx" ON "lab_order" ("status");--> statement-breakpoint
CREATE INDEX "lab_order_item_order_id_idx" ON "lab_order_item" ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lab_order_item_position_unique" ON "lab_order_item" ("order_id","position");--> statement-breakpoint
CREATE INDEX "lab_test_hospital_id_idx" ON "lab_test" ("hospital_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lab_test_hospital_code_unique" ON "lab_test" ("hospital_id","code");--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_record_id_medical_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "medical_record"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_patient_id_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patient"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_doctor_id_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_ordered_by_id_user_id_fkey" FOREIGN KEY ("ordered_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_received_by_id_user_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_result_by_id_user_id_fkey" FOREIGN KEY ("result_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lab_order" ADD CONSTRAINT "lab_order_approved_by_id_user_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "user"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lab_order_item" ADD CONSTRAINT "lab_order_item_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_order_item" ADD CONSTRAINT "lab_order_item_order_id_lab_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "lab_order"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lab_order_item" ADD CONSTRAINT "lab_order_item_test_id_lab_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "lab_test"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "lab_test" ADD CONSTRAINT "lab_test_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;