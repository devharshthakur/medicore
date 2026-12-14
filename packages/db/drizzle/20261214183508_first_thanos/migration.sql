CREATE TABLE "notification" (
	"id" text PRIMARY KEY,
	"hospital_id" text,
	"recipient_id" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"entity_type" text,
	"entity_id" text,
	"email_sent_at" timestamp with time zone,
	"email_error" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "notification_recipient_id_idx" ON "notification" ("recipient_id");--> statement-breakpoint
CREATE INDEX "notification_created_at_idx" ON "notification" ("created_at");--> statement-breakpoint
CREATE INDEX "notification_hospital_id_idx" ON "notification" ("hospital_id");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_hospital_id_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_id_user_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "user"("id") ON DELETE CASCADE;