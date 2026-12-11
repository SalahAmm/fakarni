CREATE TABLE "promises" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"voucher_id" uuid NOT NULL,
	"slot_at" timestamp with time zone,
	"hold_until" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"source" text DEFAULT 'card' NOT NULL,
	"notified_at" timestamp with time zone,
	"outcome_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promises_status" CHECK ("promises"."status" IN ('scheduled','arrived','no_show','cancelled','expired')),
	CONSTRAINT "promises_source" CHECK ("promises"."source" IN ('card','staff')),
	CONSTRAINT "promises_hold" CHECK ("promises"."hold_until" > "promises"."created_at"),
	CONSTRAINT "promises_slot" CHECK ("promises"."slot_at" IS NULL OR "promises"."slot_at" <= "promises"."hold_until")
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "promise_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "open_time" time(0) DEFAULT '09:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "close_time" time(0) DEFAULT '19:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "promise_slot_hour" integer DEFAULT 17 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "promise_reminder_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "promise_kill_switch" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "promises" ADD CONSTRAINT "promises_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promises" ADD CONSTRAINT "promises_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "promises_active_voucher_unique" ON "promises" USING btree ("voucher_id") WHERE "promises"."status" = 'scheduled';--> statement-breakpoint
CREATE INDEX "promises_customer_idx" ON "promises" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "promises_slot_idx" ON "promises" USING btree ("slot_at");--> statement-breakpoint
CREATE INDEX "promises_status_slot_idx" ON "promises" USING btree ("status","slot_at");--> statement-breakpoint
CREATE INDEX "promises_reminder_idx" ON "promises" USING btree ("status","notified_at");--> statement-breakpoint
CREATE INDEX "promises_outcome_idx" ON "promises" USING btree ("outcome_at");--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_promise_slot_hour" CHECK ("settings"."promise_slot_hour" >= 0 AND "settings"."promise_slot_hour" <= 23);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_promise_reminder" CHECK ("settings"."promise_reminder_minutes" >= 5 AND "settings"."promise_reminder_minutes" <= 1440);