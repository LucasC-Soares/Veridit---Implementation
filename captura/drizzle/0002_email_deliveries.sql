CREATE TABLE "notification"."email_deliveries" (
	"id" serial PRIMARY KEY NOT NULL,
	"message_id" varchar(64) NOT NULL,
	"recipient" varchar(255) NOT NULL,
	"template" varchar(80) NOT NULL,
	"status" varchar(30) NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_deliveries_message_id_recipient_unique" UNIQUE("message_id","recipient")
);
