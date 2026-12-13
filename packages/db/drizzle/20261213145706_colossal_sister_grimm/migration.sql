ALTER TYPE "invoice_status" ADD VALUE 'paid';--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "paid_by_id" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "receipt_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_paid_by_id_user_id_fkey" FOREIGN KEY ("paid_by_id") REFERENCES "user"("id") ON DELETE RESTRICT;