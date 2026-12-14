CREATE TABLE "reminder_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"notification_id" uuid,
	"channel" text NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"provider_message_id" text,
	"provider_status" text,
	"provider_status_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"confirmed_by" text,
	"last_error" text,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_deliveries_channel" CHECK ("reminder_deliveries"."channel" IN ('push','whatsapp_manual','whatsapp_cloud')),
	CONSTRAINT "reminder_deliveries_status" CHECK ("reminder_deliveries"."status" IN ('scheduled','queued','sending','sent','delivered','failed','skipped','expired'))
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
	"mode" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"template_name" text,
	"template_lang" text DEFAULT 'ar' NOT NULL,
	"template_params" jsonb,
	"body_text" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"consent_version" integer DEFAULT 0 NOT NULL,
	"claimed_at" timestamp with time zone,
	"claim_expires_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"provider_message_id" text,
	"provider_status" text,
	"provider_status_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_outbox_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "whatsapp_outbox_mode" CHECK ("whatsapp_outbox"."mode" IN ('manual','cloud')),
	CONSTRAINT "whatsapp_outbox_status" CHECK ("whatsapp_outbox"."status" IN ('queued','claimed','sending','sent','delivered','read','failed','cancelled','expired')),
	CONSTRAINT "whatsapp_outbox_template_lang" CHECK ("whatsapp_outbox"."template_lang" IN ('ar','fr'))
);
--> statement-breakpoint
ALTER TABLE "cron_lock" ADD COLUMN "owner" uuid;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "push_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "push_opt_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "whatsapp_opt_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "whatsapp_opt_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "whatsapp_last_inbound_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "consent_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "consent_source" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "installed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "install_platform" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "voucher_id" uuid;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "reminder_plan_id" uuid;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "attribution" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "reverted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "reminder_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "reminder_lead_hours" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "final_nudge_hours" integer DEFAULT 6 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "push_channel_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "whatsapp_manual_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "whatsapp_cloud_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "reminder_daily_cap" integer DEFAULT 200 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "reminder_max_attempts" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "whatsapp_template_final_name" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "whatsapp_template_final_lang" text DEFAULT 'ar' NOT NULL;--> statement-breakpoint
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
CREATE INDEX "reminder_deliveries_provider_idx" ON "reminder_deliveries" USING btree ("provider_message_id");--> statement-breakpoint
CREATE INDEX "reminder_plans_due_idx" ON "reminder_plans" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "reminder_plans_customer_idx" ON "reminder_plans" USING btree ("customer_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "reminder_plans_voucher_idx" ON "reminder_plans" USING btree ("voucher_id");--> statement-breakpoint
CREATE INDEX "whatsapp_outbox_status_idx" ON "whatsapp_outbox" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "whatsapp_outbox_customer_idx" ON "whatsapp_outbox" USING btree ("customer_id","created_at");--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."vouchers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_reminder_plan_id_reminder_plans_id_fk" FOREIGN KEY ("reminder_plan_id") REFERENCES "public"."reminder_plans"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_test_idx" ON "customers" USING btree ("is_test");--> statement-breakpoint
CREATE INDEX "events_type_customer_idx" ON "events" USING btree ("type","customer_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_channel_status_idx" ON "notifications" USING btree ("channel","status");--> statement-breakpoint
CREATE INDEX "notifications_customer_kind_idx" ON "notifications" USING btree ("customer_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "outcomes_voucher_idx" ON "outcomes" USING btree ("voucher_id","kind");--> statement-breakpoint
CREATE INDEX "outcomes_reverted_idx" ON "outcomes" USING btree ("reverted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "outcomes_cycle_terminal_unique" ON "outcomes" USING btree ("voucher_id") WHERE "outcomes"."voucher_id" IS NOT NULL AND "outcomes"."kind" IN ('returned','bought','lost') AND "outcomes"."reverted_at" IS NULL;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_idempotency_key_unique" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_consent_version" CHECK ("customers"."consent_version" >= 0);--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_install_platform" CHECK ("customers"."install_platform" IS NULL OR "customers"."install_platform" IN ('ios','android','desktop','in-app'));--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_attribution" CHECK ("outcomes"."attribution" IN ('none','promise','reminder_push','reminder_whatsapp_manual','reminder_whatsapp_cloud','owner_outreach'));--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_reminder_lead" CHECK ("settings"."reminder_lead_hours" >= 1 AND "settings"."reminder_lead_hours" <= 72);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_final_nudge" CHECK ("settings"."final_nudge_hours" >= 1 AND "settings"."final_nudge_hours" <= 24);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_reminder_cap" CHECK ("settings"."reminder_daily_cap" >= 0);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_reminder_attempts" CHECK ("settings"."reminder_max_attempts" >= 1 AND "settings"."reminder_max_attempts" <= 6);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_whatsapp_template_lang" CHECK ("settings"."whatsapp_template_final_lang" IN ('ar','fr'));--> statement-breakpoint
UPDATE "settings" SET "voucher_hours" = 48 WHERE "voucher_hours" <> 48;--> statement-breakpoint
UPDATE "customers" SET "whatsapp_opt_in_at" = "consent_at" WHERE "whatsapp_opt_in" = true AND "whatsapp_opt_in_at" IS NULL;--> statement-breakpoint
UPDATE "customers" SET "consent_version" = 1, "consent_source" = 'claim' WHERE "consent_at" IS NOT NULL AND "consent_version" = 0;