CREATE TABLE "reminder_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"notification_id" uuid,
	"channel" text NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_deliveries_channel" CHECK ("reminder_deliveries"."channel" IN ('push','whatsapp_manual')),
	CONSTRAINT "reminder_deliveries_status" CHECK ("reminder_deliveries"."status" IN ('scheduled','queued','sending','sent','failed','skipped','expired'))
);
--> statement-breakpoint
CREATE TABLE "reminder_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"voucher_id" uuid,
	"promise_id" uuid,
	"kind" text NOT NULL,
	"subject_key" text NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"priority" integer DEFAULT 100 NOT NULL,
	"vars" jsonb,
	"cancelled_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_plans_subject_key_unique" UNIQUE("subject_key"),
	CONSTRAINT "reminder_plans_kind" CHECK ("reminder_plans"."kind" IN ('voucher_expiry','voucher_final','promise')),
	CONSTRAINT "reminder_plans_status" CHECK ("reminder_plans"."status" IN ('scheduled','due','sending','sent','failed','skipped','cancelled')),
	CONSTRAINT "reminder_plans_window" CHECK ("reminder_plans"."due_at" <= "reminder_plans"."expires_at")
);
--> statement-breakpoint
CREATE TABLE "whatsapp_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"plan_id" uuid,
	"delivery_id" uuid,
	"status" text DEFAULT 'queued' NOT NULL,
	"body_text" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"claimed_at" timestamp with time zone,
	"claim_expires_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_outbox_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "whatsapp_outbox_status" CHECK ("whatsapp_outbox"."status" IN ('queued','claimed','sent','failed','cancelled','expired'))
);
--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "push_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "push_opt_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "whatsapp_opt_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "whatsapp_opt_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "voucher_id" uuid;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "attribution" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "reverted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "gift_stock" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_deliveries" ADD CONSTRAINT "reminder_deliveries_plan_id_reminder_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."reminder_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_deliveries" ADD CONSTRAINT "reminder_deliveries_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_promise_id_promises_id_fk" FOREIGN KEY ("promise_id") REFERENCES "public"."promises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_outbox" ADD CONSTRAINT "whatsapp_outbox_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_outbox" ADD CONSTRAINT "whatsapp_outbox_plan_id_reminder_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."reminder_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_outbox" ADD CONSTRAINT "whatsapp_outbox_delivery_id_reminder_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."reminder_deliveries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reminder_deliveries_plan_channel_unique" ON "reminder_deliveries" USING btree ("plan_id","channel");--> statement-breakpoint
CREATE INDEX "reminder_deliveries_status_idx" ON "reminder_deliveries" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "reminder_plans_due_idx" ON "reminder_plans" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "reminder_plans_customer_idx" ON "reminder_plans" USING btree ("customer_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "reminder_plans_voucher_idx" ON "reminder_plans" USING btree ("voucher_id");--> statement-breakpoint
CREATE INDEX "whatsapp_outbox_status_idx" ON "whatsapp_outbox" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "whatsapp_outbox_customer_idx" ON "whatsapp_outbox" USING btree ("customer_id","created_at");--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "outcomes_voucher_idx" ON "outcomes" USING btree ("voucher_id","kind");--> statement-breakpoint
CREATE INDEX "outcomes_reverted_idx" ON "outcomes" USING btree ("reverted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "outcomes_cycle_terminal_unique" ON "outcomes" USING btree ("voucher_id") WHERE "outcomes"."voucher_id" IS NOT NULL AND "outcomes"."kind" IN ('returned','bought','lost') AND "outcomes"."reverted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_idempotency_key_unique" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_attribution" CHECK ("outcomes"."attribution" IN ('none','promise','reminder_push','whatsapp_manual','owner_outreach'));--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_gift_stock" CHECK ("settings"."gift_stock" >= 0);