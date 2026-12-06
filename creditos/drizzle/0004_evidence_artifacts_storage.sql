ALTER TABLE "media"."evidence_artifacts" ADD COLUMN "source_url" varchar(2048);--> statement-breakpoint
ALTER TABLE "media"."evidence_artifacts" ADD COLUMN "content_type" varchar(100) NOT NULL;--> statement-breakpoint
ALTER TABLE "media"."evidence_artifacts" ADD COLUMN "file_name" varchar(255) NOT NULL;