CREATE TABLE "outcomes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outcomes_kind" CHECK ("outcomes"."kind" IN ('contacted','returned','bought','lost','gift_used'))
);
--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outcomes_customer_idx" ON "outcomes" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "outcomes_kind_idx" ON "outcomes" USING btree ("kind","created_at");