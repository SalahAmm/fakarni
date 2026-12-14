CREATE TABLE "automation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"automation_id" uuid NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"trigger_source" text DEFAULT 'schedule' NOT NULL,
	"is_test" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"total" integer DEFAULT 0 NOT NULL,
	"sent" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"skipped" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "automation_runs_status" CHECK ("automation_runs"."status" IN ('running','completed','failed','skipped','cancelled')),
	CONSTRAINT "automation_runs_trigger" CHECK ("automation_runs"."trigger_source" IN ('schedule','event','manual','test')),
	CONSTRAINT "automation_runs_counts" CHECK ("automation_runs"."total" >= 0 AND "automation_runs"."sent" >= 0 AND "automation_runs"."failed" >= 0 AND "automation_runs"."skipped" >= 0)
);
--> statement-breakpoint
CREATE TABLE "automations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'paused' NOT NULL,
	"consent_scope" text DEFAULT 'marketing' NOT NULL,
	"channel" text DEFAULT 'whatsapp_manual' NOT NULL,
	"template_id" uuid,
	"delay_minutes" integer DEFAULT 0 NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_run_at" timestamp with time zone,
	"next_run_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "automations_kind" CHECK ("automations"."kind" IN ('post_visit_care','win_back','news','custom')),
	CONSTRAINT "automations_status" CHECK ("automations"."status" IN ('active','paused','archived')),
	CONSTRAINT "automations_consent_scope" CHECK ("automations"."consent_scope" IN ('transactional','marketing')),
	CONSTRAINT "automations_channel" CHECK ("automations"."channel" IN ('push','whatsapp_manual','whatsapp_cloud')),
	CONSTRAINT "automations_delay" CHECK ("automations"."delay_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "customer_tag_links" (
	"customer_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_tag_links_pk" PRIMARY KEY("customer_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "customer_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"color" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feature_flags" (
	"key" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"description" text,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "message_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid,
	"automation_run_id" uuid,
	"customer_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"subscription_id" uuid,
	"phone" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"provider_message_id" text,
	"provider_status" text,
	"provider_status_at" timestamp with time zone,
	"error" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"scheduled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_deliveries_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "message_deliveries_channel" CHECK ("message_deliveries"."channel" IN ('push','whatsapp_manual','whatsapp_cloud')),
	CONSTRAINT "message_deliveries_status" CHECK ("message_deliveries"."status" IN ('queued','claimed','sent','delivered','read','failed','skipped')),
	CONSTRAINT "message_deliveries_source" CHECK ("message_deliveries"."campaign_id" IS NOT NULL OR "message_deliveries"."automation_run_id" IS NOT NULL),
	CONSTRAINT "message_deliveries_attempts" CHECK ("message_deliveries"."attempts" >= 0),
	CONSTRAINT "message_deliveries_phone" CHECK ("message_deliveries"."phone" IS NULL OR "message_deliveries"."phone" LIKE '+%')
);
--> statement-breakpoint
CREATE TABLE "saved_segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"filter" jsonb NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT 'counter' NOT NULL,
	"pin_hash" text NOT NULL,
	"pin_salt" text NOT NULL,
	"pin_version" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"locale" text DEFAULT 'ar' NOT NULL,
	"last_login_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_role" CHECK ("staff"."role" IN ('owner','manager','counter')),
	CONSTRAINT "staff_locale" CHECK ("staff"."locale" IN ('ar','fr')),
	CONSTRAINT "staff_pin_version" CHECK ("staff"."pin_version" >= 1),
	CONSTRAINT "staff_session_version" CHECK ("staff"."session_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "staff_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"user_agent" text,
	"last_seen_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code_hash" text NOT NULL,
	"role" text DEFAULT 'counter' NOT NULL,
	"created_by_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_invites_role" CHECK ("staff_invites"."role" IN ('owner','manager','counter')),
	CONSTRAINT "staff_invites_expiry" CHECK ("staff_invites"."expires_at" > "staff_invites"."created_at")
);
--> statement-breakpoint
CREATE TABLE "staff_push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"user_agent" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_success_at" timestamp with time zone,
	"last_failure_at" timestamp with time zone,
	"failure_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "staff_push_subscriptions_endpoint_unique" UNIQUE("endpoint"),
	CONSTRAINT "staff_push_subscriptions_failures" CHECK ("staff_push_subscriptions"."failure_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "system_errors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"path" text NOT NULL,
	"digest" text,
	"message" text NOT NULL,
	"stack" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"channel" text DEFAULT 'push' NOT NULL,
	"category" text DEFAULT 'marketing' NOT NULL,
	"locale" text DEFAULT 'ar' NOT NULL,
	"body_ar" text DEFAULT '' NOT NULL,
	"body_fr" text DEFAULT '' NOT NULL,
	"variables" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"provider_name" text,
	"provider_status" text DEFAULT 'draft' NOT NULL,
	"rejection_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "templates_channel" CHECK ("templates"."channel" IN ('push','whatsapp_manual','whatsapp_cloud')),
	CONSTRAINT "templates_category" CHECK ("templates"."category" IN ('utility','marketing')),
	CONSTRAINT "templates_locale" CHECK ("templates"."locale" IN ('ar','fr')),
	CONSTRAINT "templates_provider_status" CHECK ("templates"."provider_status" IN ('draft','pending','approved','rejected','disabled'))
);
--> statement-breakpoint
ALTER TABLE "campaigns" DROP CONSTRAINT "campaigns_status";--> statement-breakpoint
-- Production-safety: the v1 check allowed the terminal status 'sent', the v2.1
-- vocabulary calls it 'completed'. Map legacy rows before the new check is added
-- so the migration cannot fail on a database that used the old campaigns table.
UPDATE "campaigns" SET "status" = 'completed' WHERE "status" = 'sent';--> statement-breakpoint
ALTER TABLE "customers" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "actor_staff_id" uuid;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "channel" text DEFAULT 'push' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "type" text DEFAULT 'campaign' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "audience" jsonb;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "template_id" uuid;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "scheduled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "timezone" text DEFAULT 'Africa/Algiers' NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "created_by_id" uuid;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "approved_by_id" uuid;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "cost_estimate" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "spend_cap" integer;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "marketing_whatsapp_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "marketing_push_opt_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "marketing_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "marketing_consent_source" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "last_contacted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "last_outcome_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "last_outcome_kind" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "last_outcome_source" text;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "staff_id" uuid;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "campaign_id" uuid;--> statement-breakpoint
ALTER TABLE "outcomes" ADD COLUMN "automation_id" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "messaging_kill_switch" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_automation_id_automations_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_tag_links" ADD CONSTRAINT "customer_tag_links_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_tag_links" ADD CONSTRAINT "customer_tag_links_tag_id_customer_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."customer_tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_tag_links" ADD CONSTRAINT "customer_tag_links_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_tags" ADD CONSTRAINT "customer_tags_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_flags" ADD CONSTRAINT "feature_flags_updated_by_id_staff_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_automation_run_id_automation_runs_id_fk" FOREIGN KEY ("automation_run_id") REFERENCES "public"."automation_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_subscription_id_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_segments" ADD CONSTRAINT "saved_segments_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_devices" ADD CONSTRAINT "staff_devices_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_invites" ADD CONSTRAINT "staff_invites_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_push_subscriptions" ADD CONSTRAINT "staff_push_subscriptions_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "automation_runs_automation_idx" ON "automation_runs" USING btree ("automation_id","created_at");--> statement-breakpoint
CREATE INDEX "automation_runs_status_idx" ON "automation_runs" USING btree ("status","started_at");--> statement-breakpoint
CREATE INDEX "automations_status_idx" ON "automations" USING btree ("status","next_run_at");--> statement-breakpoint
CREATE INDEX "customer_tag_links_tag_idx" ON "customer_tag_links" USING btree ("tag_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_tags_name_unique" ON "customer_tags" USING btree ("name");--> statement-breakpoint
CREATE INDEX "message_deliveries_campaign_idx" ON "message_deliveries" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX "message_deliveries_customer_idx" ON "message_deliveries" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "message_deliveries_queue_idx" ON "message_deliveries" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "message_deliveries_automation_idx" ON "message_deliveries" USING btree ("automation_run_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "message_deliveries_provider_message_unique" ON "message_deliveries" USING btree ("provider_message_id") WHERE "message_deliveries"."provider_message_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_segments_name_unique" ON "saved_segments" USING btree ("name");--> statement-breakpoint
CREATE INDEX "saved_segments_created_by_idx" ON "saved_segments" USING btree ("created_by_id");--> statement-breakpoint
CREATE INDEX "staff_role_idx" ON "staff" USING btree ("role");--> statement-breakpoint
CREATE INDEX "staff_active_idx" ON "staff" USING btree ("active","deleted_at");--> statement-breakpoint
CREATE INDEX "staff_devices_staff_idx" ON "staff_devices" USING btree ("staff_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "staff_devices_revoked_idx" ON "staff_devices" USING btree ("revoked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_invites_code_hash_unique" ON "staff_invites" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "staff_invites_expiry_idx" ON "staff_invites" USING btree ("expires_at","used_at");--> statement-breakpoint
CREATE INDEX "staff_push_subscriptions_staff_idx" ON "staff_push_subscriptions" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "system_errors_created_idx" ON "system_errors" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "system_errors_digest_idx" ON "system_errors" USING btree ("digest","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "templates_channel_name_locale_unique" ON "templates" USING btree ("channel","name","locale");--> statement-breakpoint
CREATE INDEX "templates_list_idx" ON "templates" USING btree ("channel","category");--> statement-breakpoint
CREATE INDEX "templates_provider_status_idx" ON "templates" USING btree ("provider_status","created_at");--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_staff_id_staff_id_fk" FOREIGN KEY ("actor_staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_id_staff_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_approved_by_id_staff_id_fk" FOREIGN KEY ("approved_by_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outcomes" ADD CONSTRAINT "outcomes_automation_id_automations_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_staff_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_entity_idx" ON "audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "campaigns_schedule_idx" ON "campaigns" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "customers_last_outcome_idx" ON "customers" USING btree ("last_outcome_kind","last_outcome_at");--> statement-breakpoint
CREATE INDEX "customers_last_contacted_idx" ON "customers" USING btree ("last_contacted_at");--> statement-breakpoint
CREATE INDEX "customers_last_purchase_idx" ON "customers" USING btree ("last_purchase_at");--> statement-breakpoint
CREATE INDEX "outcomes_staff_idx" ON "outcomes" USING btree ("staff_id","created_at");--> statement-breakpoint
CREATE INDEX "outcomes_campaign_idx" ON "outcomes" USING btree ("campaign_id","kind");--> statement-breakpoint
CREATE INDEX "outcomes_automation_idx" ON "outcomes" USING btree ("automation_id","kind");--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_channel" CHECK ("campaigns"."channel" IN ('push','whatsapp_manual','whatsapp_cloud'));--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_type" CHECK ("campaigns"."type" IN ('campaign','automation'));--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_schedule" CHECK ("campaigns"."status" <> 'scheduled' OR "campaigns"."scheduled_at" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_cost" CHECK ("campaigns"."cost_estimate" >= 0);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_spend_cap" CHECK ("campaigns"."spend_cap" IS NULL OR "campaigns"."spend_cap" >= 0);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_status" CHECK ("campaigns"."status" IN ('draft','scheduled','sending','paused','completed','cancelled','failed'));--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_last_outcome_kind" CHECK ("customers"."last_outcome_kind" IS NULL OR "customers"."last_outcome_kind" IN ('contacted','returned','bought','lost','gift_used'));--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_last_outcome_source" CHECK ("customers"."last_outcome_source" IS NULL OR "customers"."last_outcome_source" IN ('manual','campaign','automation','reminder'));