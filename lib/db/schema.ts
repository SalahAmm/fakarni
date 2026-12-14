import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export type Bilingual = { ar: string; fr: string };
export type SettingsTemplates = Record<string, Bilingual>;

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

export const settings = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    shopNameAr: text("shop_name_ar").notNull(),
    shopNameFr: text("shop_name_fr").notNull(),
    addressAr: text("address_ar").notNull(),
    addressFr: text("address_fr").notNull(),
    wilaya: text("wilaya").notNull(),
    phoneE164: text("phone_e164").notNull(),
    whatsappE164: text("whatsapp_e164").notNull(),
    mapUrl: text("map_url"),
    proofRating: text("proof_rating"),
    proofCustomers: integer("proof_customers"),
    proofConfirmed: boolean("proof_confirmed").notNull().default(false),
    deliveryNoteAr: text("delivery_note_ar"),
    deliveryNoteFr: text("delivery_note_fr"),
    depositNoteAr: text("deposit_note_ar"),
    depositNoteFr: text("deposit_note_fr"),
    offerTitleAr: text("offer_title_ar").notNull(),
    offerTitleFr: text("offer_title_fr").notNull(),
    offerSubtitleAr: text("offer_subtitle_ar").notNull(),
    offerSubtitleFr: text("offer_subtitle_fr").notNull(),
    offerTermsAr: text("offer_terms_ar").notNull(),
    offerTermsFr: text("offer_terms_fr").notNull(),
    offerBullets: jsonb("offer_bullets").$type<Bilingual[]>().notNull(),
    giftNameAr: text("gift_name_ar").notNull(),
    giftNameFr: text("gift_name_fr").notNull(),
    giftValueDa: integer("gift_value_da"),
    voucherHours: integer("voucher_hours").notNull().default(48),
    pointsPer100Da: integer("points_per_100_da").notNull().default(1),
    referralPoints: integer("referral_points").notNull().default(500),
    birthdayOfferAr: text("birthday_offer_ar").notNull(),
    birthdayOfferFr: text("birthday_offer_fr").notNull(),
    birthdayVoucherDays: integer("birthday_voucher_days")
      .notNull()
      .default(14),
    quietStart: integer("quiet_start").notNull().default(21),
    quietEnd: integer("quiet_end").notNull().default(9),
    // «الوعد» (the Promise): a customer-chosen return slot for the active gift.
    // Additive columns with defaults so existing shops keep working untouched.
    promiseEnabled: boolean("promise_enabled").notNull().default(true),
    openTime: time("open_time", { precision: 0 }).notNull().default("09:00"),
    closeTime: time("close_time", { precision: 0 }).notNull().default("19:00"),
    promiseSlotHour: integer("promise_slot_hour").notNull().default(17),
    promiseReminderMinutes: integer("promise_reminder_minutes")
      .notNull()
      .default(60),
    // Operator emergency guard: false hard-disables promises and reminders
    // regardless of `promiseEnabled`. Defaults to on, like the feature itself.
    promiseKillSwitch: boolean("promise_kill_switch").notNull().default(true),
    // v2 reminder policy. Push is automatic only when a subscription exists;
    // WhatsApp is manual by default and Cloud only when env + flag are on.
    reminderEnabled: boolean("reminder_enabled").notNull().default(true),
    reminderLeadHours: integer("reminder_lead_hours").notNull().default(12),
    finalNudgeHours: integer("final_nudge_hours").notNull().default(6),
    pushChannelEnabled: boolean("push_channel_enabled").notNull().default(true),
    whatsappManualEnabled: boolean("whatsapp_manual_enabled").notNull().default(true),
    whatsappCloudEnabled: boolean("whatsapp_cloud_enabled").notNull().default(false),
    reminderDailyCap: integer("reminder_daily_cap").notNull().default(200),
    reminderMaxAttempts: integer("reminder_max_attempts").notNull().default(3),
    whatsappTemplateFinalName: text("whatsapp_template_final_name"),
    whatsappTemplateFinalLang: text("whatsapp_template_final_lang").notNull().default("ar"),
    templates: jsonb("templates").$type<SettingsTemplates>().notNull(),
    pinHash: text("pin_hash").notNull(),
    pinVersion: integer("pin_version").notNull().default(1),
    sessionVersion: integer("session_version").notNull().default(1),
    setupCompleteAt: timestamp("setup_complete_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...timestamps,
  },
  (table) => [
    check("settings_singleton", sql`${table.id} = 1`),
    check("settings_voucher_hours", sql`${table.voucherHours} > 0`),
    check("settings_points_rate", sql`${table.pointsPer100Da} >= 0`),
    check(
      "settings_quiet_hours",
      sql`${table.quietStart} >= 0 AND ${table.quietStart} <= 23 AND ${table.quietEnd} >= 0 AND ${table.quietEnd} <= 23`,
    ),
    check(
      "settings_promise_slot_hour",
      sql`${table.promiseSlotHour} >= 0 AND ${table.promiseSlotHour} <= 23`,
    ),
    check(
      "settings_promise_reminder",
      sql`${table.promiseReminderMinutes} >= 5 AND ${table.promiseReminderMinutes} <= 1440`,
    ),
    check(
      "settings_reminder_lead",
      sql`${table.reminderLeadHours} >= 1 AND ${table.reminderLeadHours} <= 72`,
    ),
    check(
      "settings_final_nudge",
      sql`${table.finalNudgeHours} >= 1 AND ${table.finalNudgeHours} <= 24`,
    ),
    check("settings_reminder_cap", sql`${table.reminderDailyCap} >= 0`),
    check(
      "settings_reminder_attempts",
      sql`${table.reminderMaxAttempts} >= 1 AND ${table.reminderMaxAttempts} <= 6`,
    ),
    check(
      "settings_whatsapp_template_lang",
      sql`${table.whatsappTemplateFinalLang} IN ('ar','fr')`,
    ),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    nameAr: text("name_ar").notNull(),
    nameFr: text("name_fr").notNull(),
    sort: integer("sort").notNull().default(0),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (table) => [index("categories_sort_idx").on(table.sort)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicId: text("public_id").notNull().unique(),
    slug: text("slug").notNull().unique(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    nameAr: text("name_ar").notNull(),
    nameFr: text("name_fr").notNull(),
    shortAr: text("short_ar").notNull().default(""),
    shortFr: text("short_fr").notNull().default(""),
    descriptionAr: text("description_ar").notNull().default(""),
    descriptionFr: text("description_fr").notNull().default(""),
    family: text("family").notNull().default("matelas"),
    madeToOrder: boolean("made_to_order").notNull().default(false),
    active: boolean("active").notNull().default(true),
    featured: boolean("featured").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("products_category_idx").on(table.categoryId),
    index("products_active_sort_idx").on(table.active, table.sort),
    check(
      "products_family",
      sql`${table.family} IN ('matelas','lit','accessoire')`,
    ),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    labelAr: text("label_ar").notNull().default(""),
    labelFr: text("label_fr").notNull().default(""),
    size: text("size").notNull().default(""),
    priceDa: integer("price_da"),
    available: boolean("available").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("product_variants_product_idx").on(table.productId, table.sort),
    check(
      "product_variants_price",
      sql`${table.priceDa} IS NULL OR ${table.priceDa} >= 0`,
    ),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" })
      .unique(),
    thumbData: text("thumb_data").notNull(),
    fullData: text("full_data").notNull(),
    mime: text("mime").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    publicToken: text("public_token").notNull().unique(),
    name: text("name").notNull(),
    phone: text("phone").notNull().unique(),
    locale: text("locale").notNull().default("ar"),
    birthMonth: integer("birth_month"),
    birthDay: integer("birth_day"),
    referralCode: text("referral_code").notNull().unique(),
    referredById: uuid("referred_by_id").references(
      (): AnyPgColumn => customers.id,
      { onDelete: "set null" },
    ),
    stage: text("stage").notNull().default("visitor"),
    points: integer("points").notNull().default(0),
    firstPurchaseAt: timestamp("first_purchase_at", { withTimezone: true }),
    lastPurchaseAt: timestamp("last_purchase_at", { withTimezone: true }),
    whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
    consentAt: timestamp("consent_at", { withTimezone: true }),
    // v2 channel consent. `whatsappOptIn` stays the transactional flag the old
    // claim writes; these columns make withdrawal and push consent explicit.
    pushOptIn: boolean("push_opt_in").notNull().default(false),
    pushOptInAt: timestamp("push_opt_in_at", { withTimezone: true }),
    whatsappOptInAt: timestamp("whatsapp_opt_in_at", { withTimezone: true }),
    whatsappOptOutAt: timestamp("whatsapp_opt_out_at", { withTimezone: true }),
    whatsappLastInboundAt: timestamp("whatsapp_last_inbound_at", { withTimezone: true }),
    consentVersion: integer("consent_version").notNull().default(0),
    consentSource: text("consent_source"),
    installedAt: timestamp("installed_at", { withTimezone: true }),
    installPlatform: text("install_platform"),
    isTest: boolean("is_test").notNull().default(false),
    notes: text("notes"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("customers_stage_idx").on(table.stage),
    index("customers_created_idx").on(table.createdAt),
    index("customers_name_idx").on(table.name),
    index("customers_test_idx").on(table.isTest),
    check("customers_stage", sql`${table.stage} IN ('visitor','buyer')`),
    check("customers_points", sql`${table.points} >= 0`),
    check("customers_consent_version", sql`${table.consentVersion} >= 0`),
    check(
      "customers_install_platform",
      sql`${table.installPlatform} IS NULL OR ${table.installPlatform} IN ('ios','android','desktop','in-app')`,
    ),
    check(
      "customers_birth",
      sql`(${table.birthMonth} IS NULL AND ${table.birthDay} IS NULL) OR (${table.birthMonth} BETWEEN 1 AND 12 AND ${table.birthDay} BETWEEN 1 AND 31)`,
    ),
  ],
);

export const vouchers = pgTable(
  "vouchers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("visitor"),
    sourceProductId: uuid("source_product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    titleAr: text("title_ar").notNull(),
    titleFr: text("title_fr").notNull(),
    descriptionAr: text("description_ar").notNull(),
    descriptionFr: text("description_fr").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedNote: text("used_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("vouchers_customer_idx").on(table.customerId, table.expiresAt),
    index("vouchers_expiry_idx").on(table.expiresAt, table.usedAt),
    check(
      "vouchers_kind",
      sql`${table.kind} IN ('visitor','birthday','manual')`,
    ),
    check("vouchers_expiry", sql`${table.expiresAt} > ${table.issuedAt}`),
  ],
);

/**
 * «الوعد» — the Promise.
 *
 * One active (scheduled) promise per voucher: the unique partial index below
 * only covers `status = 'scheduled'`, so cancelled / no-show / expired
 * promises never block a new booking on the same gift.
 *
 * `slot_at` is the appointment the customer chose (17:00 Algiers by default).
 * It is NULL for the flexible option ("I will come, no fixed time").
 * `hold_until` is the instant up to which the shop holds the gift:
 * shop close time or voucher expiry, whichever comes first.
 */
export const promises = pgTable(
  "promises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    voucherId: uuid("voucher_id")
      .notNull()
      .references(() => vouchers.id, { onDelete: "cascade" }),
    slotAt: timestamp("slot_at", { withTimezone: true }),
    holdUntil: timestamp("hold_until", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("scheduled"),
    source: text("source").notNull().default("card"),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    outcomeAt: timestamp("outcome_at", { withTimezone: true }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("promises_active_voucher_unique")
      .on(table.voucherId)
      .where(sql`${table.status} = 'scheduled'`),
    index("promises_customer_idx").on(table.customerId, table.createdAt),
    index("promises_slot_idx").on(table.slotAt),
    index("promises_status_slot_idx").on(table.status, table.slotAt),
    index("promises_reminder_idx").on(table.status, table.notifiedAt),
    index("promises_outcome_idx").on(table.outcomeAt),
    check(
      "promises_status",
      sql`${table.status} IN ('scheduled','arrived','no_show','cancelled','expired')`,
    ),
    check("promises_source", sql`${table.source} IN ('card','staff')`),
    check("promises_hold", sql`${table.holdUntil} > ${table.createdAt}`),
    check(
      "promises_slot",
      sql`${table.slotAt} IS NULL OR ${table.slotAt} <= ${table.holdUntil}`,
    ),
  ],
);

export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    totalDa: integer("total_da").notNull(),
    paidDa: integer("paid_da").notNull(),
    note: text("note"),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("purchases_customer_idx").on(table.customerId, table.createdAt),
    check("purchases_total", sql`${table.totalDa} > 0`),
    check(
      "purchases_paid",
      sql`${table.paidDa} >= 0 AND ${table.paidDa} <= ${table.totalDa}`,
    ),
  ],
);

export const pointsLedger = pgTable(
  "points_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    refType: text("ref_type"),
    refId: text("ref_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("points_ledger_customer_idx").on(table.customerId, table.createdAt),
    check(
      "points_ledger_reason",
      sql`${table.reason} IN ('purchase','referral','redeem','adjust')`,
    ),
  ],
);

export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerId: uuid("referrer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    referredId: uuid("referred_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" })
      .unique(),
    code: text("code").notNull(),
    status: text("status").notNull().default("pending"),
    rewardPoints: integer("reward_points").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    rewardedAt: timestamp("rewarded_at", { withTimezone: true }),
  },
  (table) => [
    index("referrals_referrer_idx").on(table.referrerId),
    check(
      "referrals_status",
      sql`${table.status} IN ('pending','rewarded')`,
    ),
    check("referrals_self", sql`${table.referrerId} <> ${table.referredId}`),
  ],
);

/**
 * Reminder plan — one row per scheduled reminder moment.
 *
 * `subject_key` is the idempotency fence: 'voucher:<id>:expiry:v1' or
 * 'voucher:<id>:final:v1' or 'promise:<id>:reminder:v1'. Re-running the cron
 * can never create or send the same reminder twice.
 *
 * `due_at` is the planned instant; `expires_at` is when the plan becomes moot
 * (voucher expiry minus a small grace). Quiet-hours and shop-hours clamping
 * happens in the engine, not in the stored instant.
 */
export const reminderPlans = pgTable(
  "reminder_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    voucherId: uuid("voucher_id").references(() => vouchers.id, {
      onDelete: "cascade",
    }),
    promiseId: uuid("promise_id").references(() => promises.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    subjectKey: text("subject_key").notNull().unique(),
    status: text("status").notNull().default("scheduled"),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    priority: integer("priority").notNull().default(100),
    vars: jsonb("vars").$type<Record<string, string>>(),
    cancelledReason: text("cancelled_reason"),
    ...timestamps,
  },
  (table) => [
    index("reminder_plans_due_idx").on(table.status, table.dueAt),
    index("reminder_plans_customer_idx").on(
      table.customerId,
      table.kind,
      table.createdAt,
    ),
    index("reminder_plans_voucher_idx").on(table.voucherId),
    check(
      "reminder_plans_kind",
      sql`${table.kind} IN ('voucher_expiry','voucher_final','promise')`,
    ),
    check(
      "reminder_plans_status",
      sql`${table.status} IN ('scheduled','due','sending','sent','failed','skipped','cancelled')`,
    ),
    check("reminder_plans_window", sql`${table.dueAt} <= ${table.expiresAt}`),
  ],
);

export const outcomes = pgTable(
  "outcomes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    note: text("note"),
    // v2: cycle identity, attribution, undo and duplicate-scan protection.
    voucherId: uuid("voucher_id").references(() => vouchers.id, {
      onDelete: "set null",
    }),
    reminderPlanId: uuid("reminder_plan_id").references(() => reminderPlans.id, {
      onDelete: "set null",
    }),
    attribution: text("attribution").notNull().default("none"),
    revertedAt: timestamp("reverted_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("outcomes_customer_idx").on(table.customerId, table.createdAt),
    index("outcomes_kind_idx").on(table.kind, table.createdAt),
    index("outcomes_voucher_idx").on(table.voucherId, table.kind),
    index("outcomes_reverted_idx").on(table.revertedAt),
    uniqueIndex("outcomes_cycle_terminal_unique")
      .on(table.voucherId)
      .where(
        sql`${table.voucherId} IS NOT NULL AND ${table.kind} IN ('returned','bought','lost') AND ${table.revertedAt} IS NULL`,
      ),
    check(
      "outcomes_kind",
      sql`${table.kind} IN ('contacted','returned','bought','lost','gift_used')`,
    ),
    check(
      "outcomes_attribution",
      sql`${table.attribution} IN ('none','promise','reminder_push','reminder_whatsapp_manual','reminder_whatsapp_cloud','owner_outreach')`,
    ),
  ],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    failureCount: integer("failure_count").notNull().default(0),
  },
  (table) => [index("push_subscriptions_customer_idx").on(table.customerId)],
);

export const notifications = pgTable(  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    subjectKey: text("subject_key").notNull().unique(),
    channel: text("channel").notNull().default("push"),
    status: text("status").notNull().default("pending"),
    titleAr: text("title_ar").notNull(),
    titleFr: text("title_fr").notNull(),
    bodyAr: text("body_ar").notNull(),
    bodyFr: text("body_fr").notNull(),
    url: text("url"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("notifications_status_idx").on(table.status, table.kind),
    index("notifications_customer_idx").on(table.customerId, table.createdAt),
    index("notifications_channel_status_idx").on(table.channel, table.status),
    index("notifications_customer_kind_idx").on(
      table.customerId,
      table.kind,
      table.createdAt,
    ),
    check(
      "notifications_channel",
      sql`${table.channel} IN ('push','whatsapp')`,
    ),
    check(
      "notifications_status",
      sql`${table.status} IN ('pending','sent','failed','queued_whatsapp','handled','skipped')`,
    ),
  ],
);

/**
 * Per-channel delivery state for a reminder plan. Push, manual WhatsApp and
 * Cloud WhatsApp each get one row per plan; the engine never reports "sent"
 * without a terminal state from the channel.
 */
export const reminderDeliveries = pgTable(
  "reminder_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => reminderPlans.id, { onDelete: "cascade" }),
    notificationId: uuid("notification_id").references(() => notifications.id, {
      onDelete: "set null",
    }),
    channel: text("channel").notNull(),
    status: text("status").notNull().default("scheduled"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    providerStatusAt: timestamp("provider_status_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    confirmedBy: text("confirmed_by"),
    lastError: text("last_error"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("reminder_deliveries_plan_channel_unique").on(
      table.planId,
      table.channel,
    ),
    index("reminder_deliveries_status_idx").on(
      table.status,
      table.nextAttemptAt,
    ),
    index("reminder_deliveries_provider_idx").on(table.providerMessageId),
    check(
      "reminder_deliveries_channel",
      sql`${table.channel} IN ('push','whatsapp_manual','whatsapp_cloud')`,
    ),
    check(
      "reminder_deliveries_status",
      sql`${table.status} IN ('scheduled','queued','sending','sent','delivered','failed','skipped','expired')`,
    ),
  ],
);

/**
 * The owner-visible WhatsApp queue. `manual` rows are a prefilled deep link
 * the owner must confirm; `cloud` rows are sent by the Graph API only when the
 * env flag is on. The body is stored for audit and for the message the owner
 * copies, never for a claim of delivery.
 */
export const whatsappOutbox = pgTable(
  "whatsapp_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    planId: uuid("plan_id").references(() => reminderPlans.id, {
      onDelete: "cascade",
    }),
    deliveryId: uuid("delivery_id").references(() => reminderDeliveries.id, {
      onDelete: "set null",
    }),
    mode: text("mode").notNull(),
    status: text("status").notNull().default("queued"),
    templateName: text("template_name"),
    templateLang: text("template_lang").notNull().default("ar"),
    templateParams: jsonb("template_params").$type<string[]>(),
    bodyText: text("body_text").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    consentVersion: integer("consent_version").notNull().default(0),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    claimExpiresAt: timestamp("claim_expires_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    providerStatusAt: timestamp("provider_status_at", { withTimezone: true }),
    lastError: text("last_error"),
    ...timestamps,
  },
  (table) => [
    index("whatsapp_outbox_status_idx").on(table.status, table.createdAt),
    index("whatsapp_outbox_customer_idx").on(table.customerId, table.createdAt),
    check("whatsapp_outbox_mode", sql`${table.mode} IN ('manual','cloud')`),
    check(
      "whatsapp_outbox_status",
      sql`${table.status} IN ('queued','claimed','sending','sent','delivered','read','failed','cancelled','expired')`,
    ),
    check(
      "whatsapp_outbox_template_lang",
      sql`${table.templateLang} IN ('ar','fr')`,
    ),
  ],
);

export const outreach = pgTable(
  "outreach",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    notificationId: uuid("notification_id").references(() => notifications.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull().default("whatsapp"),
    message: text("message"),
    sentAt: timestamp("sent_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    note: text("note"),
  },
  (table) => [
    index("outreach_customer_idx").on(table.customerId, table.sentAt),
  ],
);

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titleAr: text("title_ar").notNull(),
    titleFr: text("title_fr").notNull(),
    bodyAr: text("body_ar").notNull(),
    bodyFr: text("body_fr").notNull(),
    url: text("url"),
    segment: text("segment").notNull().default("all"),
    status: text("status").notNull().default("draft"),
    total: integer("total").notNull().default(0),
    sent: integer("sent").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("campaigns_status_idx").on(table.status, table.createdAt),
    check(
      "campaigns_segment",
      sql`${table.segment} IN ('all','visitors','buyers')`,
    ),
    check(
      "campaigns_status",
      sql`${table.status} IN ('draft','sending','sent','failed')`,
    ),
  ],
);

export const campaignDeliveries = pgTable(
  "campaign_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("campaign_deliveries_unique").on(
      table.campaignId,
      table.subscriptionId,
    ),
    index("campaign_deliveries_status_idx").on(table.campaignId, table.status),
  ],
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(),
    productId: uuid("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("events_created_idx").on(table.createdAt),
    index("events_type_idx").on(table.type, table.createdAt),
    index("events_product_idx").on(table.productId, table.createdAt),
    index("events_type_customer_idx").on(
      table.type,
      table.customerId,
      table.createdAt,
    ),
  ],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
  blockedUntil: timestamp("blocked_until", { withTimezone: true }),
});

export const cronRuns = pgTable("cron_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: text("status").notNull().default("running"),
  stats: jsonb("stats").$type<Record<string, unknown>>(),
  error: text("error"),
});

export const cronLock = pgTable("cron_lock", {
  id: integer("id").primaryKey().default(1),
  owner: uuid("owner"),
  lockedUntil: timestamp("locked_until", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("audit_log_created_idx").on(table.createdAt)],
);

export type Settings = typeof settings.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ProductVariant = typeof productVariants.$inferSelect;
export type ProductImage = typeof productImages.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Voucher = typeof vouchers.$inferSelect;
export type PromiseRow = typeof promises.$inferSelect;
export type Purchase = typeof purchases.$inferSelect;
export type PointEntry = typeof pointsLedger.$inferSelect;
export type Referral = typeof referrals.$inferSelect;
export type Outcome = typeof outcomes.$inferSelect;
export type ReminderPlan = typeof reminderPlans.$inferSelect;
export type ReminderDelivery = typeof reminderDeliveries.$inferSelect;
export type WhatsAppOutboxRow = typeof whatsappOutbox.$inferSelect;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Outreach = typeof outreach.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type CampaignDelivery = typeof campaignDeliveries.$inferSelect;
export type EventRow = typeof events.$inferSelect;
