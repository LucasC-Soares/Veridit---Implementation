ALTER TABLE "credits"."credit_purchases" ADD COLUMN "payment_method" varchar(30);--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "pix_copy_paste" varchar(512);--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "pix_qr_code_base64" text;--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "checkout_url" varchar(2048);--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "credits"."credit_purchases" ADD CONSTRAINT "credit_purchases_provider_payment_id_unique" UNIQUE("provider_payment_id");