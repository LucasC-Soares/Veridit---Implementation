ALTER TABLE "capture"."content_records" ADD COLUMN "responsible_name" varchar(160);--> statement-breakpoint
ALTER TABLE "capture"."content_records" ADD COLUMN "browser_version" varchar(60);--> statement-breakpoint
ALTER TABLE "capture"."content_records" ADD COLUMN "user_agent" varchar(512);--> statement-breakpoint
ALTER TABLE "capture"."content_records" ADD COLUMN "viewport" varchar(20);--> statement-breakpoint
ALTER TABLE "capture"."content_records" ADD COLUMN "failure_reason" varchar(500);--> statement-breakpoint
ALTER TABLE "capture"."content_records" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "credits"."credit_ledger" ADD COLUMN "record_id" integer;--> statement-breakpoint
ALTER TABLE "credits"."credit_ledger" ADD CONSTRAINT "credit_ledger_record_id_content_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "capture"."content_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "content_records_user_id_created_at_idx" ON "capture"."content_records" USING btree ("user_id","created_at");