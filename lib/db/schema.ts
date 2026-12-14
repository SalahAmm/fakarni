import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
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
    // v2.1 messaging lane kill switch (ADR 0009). `true` blocks every campaign
    // and automation send — scheduled, claimed, retried — but never the proven
    // 48h reminder engine, which keeps its own settings.
    messagingKillSwitch: boolean("messaging_kill_switch").notNull().default(false),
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

/**
 * Staff identity (ADR 0010). The legacy single-owner PIN on `settings` is
 * lazily migrated into the founding Owner row; `settings.pin_*` stays as a
 * fallback until that cutover completes. Secrets never leave the server.
 */
export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    role: text("role").notNull().default("counter"),
    pinHash: text("pin_hash").notNull(),
    pinSalt: text("pin_salt").notNull(),
    pinVersion: integer("pin_version").notNull().default(1),
    active: boolean("active").notNull().default(true),
    sessionVersion: integer("session_version").notNull().default(1),
    // Owner application language preference: Arabic default, French optional.
    locale: text("locale").notNull().default("ar"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("staff_role_idx").on(table.role),
    index("staff_active_idx").on(table.active, table.deletedAt),
    check("staff_role", sql`${table.role} IN ('owner','manager','counter')`),
    check("staff_locale", sql`${table.locale} IN ('ar','fr')`),
    check("staff_pin_version", sql`${table.pinVersion} >= 1`),
    check("staff_session_version", sql`${table.sessionVersion} >= 1`),
  ],
);

/** Single-use, 24-hour staff invite (ADR 0010). Only the code hash is stored. */
export const staffInvites = pgTable(
  "staff_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeHash: text("code_hash").notNull(),
    role: text("role").notNull().default("counter"),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("staff_invites_code_hash_unique").on(table.codeHash),
    index("staff_invites_expiry_idx").on(table.expiresAt, table.usedAt),
    check(
      "staff_invites_role",
      sql`${table.role} IN ('owner','manager','counter')`,
    ),
    check("staff_invites_expiry", sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);

/** A shop device a staff member signed in on. Revoking it kills that session. */
export const staffDevices = pgTable(
  "staff_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    label: text("label").notNull().default(""),
    userAgent: text("user_agent"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("staff_devices_staff_idx").on(table.staffId, table.lastSeenAt),
    index("staff_devices_revoked_idx").on(table.revokedAt),
  ],
);

/** Owner/staff Web Push target, mirroring the customer push subscription row. */
export const staffPushSubscriptions = pgTable(
  "staff_push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    failureCount: integer("failure_count").notNull().default(0),
  },
  (table) => [
    index("staff_push_subscriptions_staff_idx").on(table.staffId),
    check(
      "staff_push_subscriptions_failures",
      sql`${table.failureCount} >= 0`,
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
    // v2.1 claim: the phone is required, the name is optional (ADR 0008/D1).
    name: text("name"),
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
    // v2.1 marketing consent is separate from transactional reminder consent
    // (ADR 0009). STOP/إيقاف clears the channel flag; the timestamp survives.
    marketingWhatsappOptIn: boolean("marketing_whatsapp_opt_in")
      .notNull()
      .default(false),
    marketingPushOptIn: boolean("marketing_push_opt_in")
      .notNull()
      .default(false),
    marketingConsentAt: timestamp("marketing_consent_at", {
      withTimezone: true,
    }),
    marketingConsentSource: text("marketing_consent_source"),
    // Materialized last-touch columns for People filters, Home next-up and the
    // campaign exclusions. `outcomes` stays the source of truth; a follow-up
    // backfill (not this additive migration) fills these for old rows.
    lastContactedAt: timestamp("last_contacted_at", { withTimezone: true }),
    lastOutcomeAt: timestamp("last_outcome_at", { withTimezone: true }),
    lastOutcomeKind: text("last_outcome_kind"),
    lastOutcomeSource: text("last_outcome_source"),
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
    index("customers_last_outcome_idx").on(
      table.lastOutcomeKind,
      table.lastOutcomeAt,
    ),
    index("customers_last_contacted_idx").on(table.lastContactedAt),
    index("customers_last_purchase_idx").on(table.lastPurchaseAt),
    check("customers_stage", sql`${table.stage} IN ('visitor','buyer')`),
    check("customers_points", sql`${table.points} >= 0`),
    check("customers_consent_version", sql`${table.consentVersion} >= 0`),
    check(
      "customers_last_outcome_kind",
      sql`${table.lastOutcomeKind} IS NULL OR ${table.lastOutcomeKind} IN ('contacted','returned','bought','lost','gift_used')`,
    ),
    check(
      "customers_last_outcome_source",
      sql`${table.lastOutcomeSource} IS NULL OR ${table.lastOutcomeSource} IN ('manual','campaign','automation','reminder')`,
    ),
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

/** Owner-defined People labels. Free text, one shop-wide namespace. */
export const customerTags = pgTable(
  "customer_tags",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    color: text("color"),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [uniqueIndex("customer_tags_name_unique").on(table.name)],
);

export const customerTagLinks = pgTable(
  "customer_tag_links",
  {
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => customerTags.id, { onDelete: "cascade" }),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.customerId, table.tagId],
      name: "customer_tag_links_pk",
    }),
    index("customer_tag_links_tag_idx").on(table.tagId, table.customerId),
  ],
);

/** A reusable People filter (E5 AST snapshot) saved by a staff member. */
export const savedSegments = pgTable(
  "saved_segments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    filter: jsonb("filter").$type<Record<string, unknown>>().notNull(),
    shared: boolean("shared").notNull().default(false),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("saved_segments_name_unique").on(table.name),
    index("saved_segments_created_by_idx").on(table.createdById),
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
    // v2.1 attribution: who recorded the outcome and which send prompted it.
    staffId: uuid("staff_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    automationId: uuid("automation_id").references(() => automations.id, {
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
    index("outcomes_staff_idx").on(table.staffId, table.createdAt),
    index("outcomes_campaign_idx").on(table.campaignId, table.kind),
    index("outcomes_automation_idx").on(table.automationId, table.kind),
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

/**
 * Owner-managed message template (ADR 0009). One row carries both AR/FR bodies;
 * `locale` is the provider-facing language variant, so the same name may exist
 * once per locale for WhatsApp Cloud approval. `provider_status` is only ever
 * set from a provider/webhook confirmation, never assumed.
 */
export const templates = pgTable(
  "templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    channel: text("channel").notNull().default("push"),
    category: text("category").notNull().default("marketing"),
    locale: text("locale").notNull().default("ar"),
    bodyAr: text("body_ar").notNull().default(""),
    bodyFr: text("body_fr").notNull().default(""),
    variables: jsonb("variables")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    providerName: text("provider_name"),
    providerStatus: text("provider_status").notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("templates_channel_name_locale_unique").on(
      table.channel,
      table.name,
      table.locale,
    ),
    index("templates_list_idx").on(table.channel, table.category),
    index("templates_provider_status_idx").on(
      table.providerStatus,
      table.createdAt,
    ),
    check(
      "templates_channel",
      sql`${table.channel} IN ('push','whatsapp_manual','whatsapp_cloud')`,
    ),
    check(
      "templates_category",
      sql`${table.category} IN ('utility','marketing')`,
    ),
    check("templates_locale", sql`${table.locale} IN ('ar','fr')`),
    check(
      "templates_provider_status",
      sql`${table.providerStatus} IN ('draft','pending','approved','rejected','disabled')`,
    ),
  ],
);

/**
 * A playbook (ADR 0009). Triggers, readiness and last result are derived from
 * `automation_runs`; no raw rule builder exists in v2.1. The 48h expiry engine
 * keeps its own tables and is deliberately not modelled here.
 */
export const automations = pgTable(
  "automations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("paused"),
    consentScope: text("consent_scope").notNull().default("marketing"),
    channel: text("channel").notNull().default("whatsapp_manual"),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    // Minutes after the trigger instant before a run may enqueue deliveries.
    delayMinutes: integer("delay_minutes").notNull().default(0),
    config: jsonb("config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    index("automations_status_idx").on(table.status, table.nextRunAt),
    check(
      "automations_kind",
      sql`${table.kind} IN ('post_visit_care','win_back','news','custom')`,
    ),
    check(
      "automations_status",
      sql`${table.status} IN ('active','paused','archived')`,
    ),
    check(
      "automations_consent_scope",
      sql`${table.consentScope} IN ('transactional','marketing')`,
    ),
    check(
      "automations_channel",
      sql`${table.channel} IN ('push','whatsapp_manual','whatsapp_cloud')`,
    ),
    check("automations_delay", sql`${table.delayMinutes} >= 0`),
  ],
);

/** One execution of a playbook; `is_test` runs stay out of metrics. */
export const automationRuns = pgTable(
  "automation_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    automationId: uuid("automation_id")
      .notNull()
      .references(() => automations.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("running"),
    triggerSource: text("trigger_source").notNull().default("schedule"),
    isTest: boolean("is_test").notNull().default(false),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    total: integer("total").notNull().default(0),
    sent: integer("sent").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    skipped: integer("skipped").notNull().default(0),
    error: text("error"),
    ...timestamps,
  },
  (table) => [
    index("automation_runs_automation_idx").on(
      table.automationId,
      table.createdAt,
    ),
    index("automation_runs_status_idx").on(table.status, table.startedAt),
    check(
      "automation_runs_status",
      sql`${table.status} IN ('running','completed','failed','skipped','cancelled')`,
    ),
    check(
      "automation_runs_trigger",
      sql`${table.triggerSource} IN ('schedule','event','manual','test')`,
    ),
    check(
      "automation_runs_counts",
      sql`${table.total} >= 0 AND ${table.sent} >= 0 AND ${table.failed} >= 0 AND ${table.skipped} >= 0`,
    ),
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
    // v2.1 messaging lane (ADR 0009). The v1 columns above stay untouched so a
    // rollback to the previous release keeps reading the same row.
    channel: text("channel").notNull().default("push"),
    type: text("type").notNull().default("campaign"),
    /** Frozen audience: filter AST + count + exclusions at send-plan time. */
    audience: jsonb("audience").$type<Record<string, unknown>>(),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    timezone: text("timezone").notNull().default("Africa/Algiers"),
    createdById: uuid("created_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    approvedById: uuid("approved_by_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    provider: text("provider"),
    costEstimate: integer("cost_estimate").notNull().default(0),
    spendCap: integer("spend_cap"),
  },
  (table) => [
    index("campaigns_status_idx").on(table.status, table.createdAt),
    index("campaigns_schedule_idx").on(table.status, table.scheduledAt),
    check(
      "campaigns_segment",
      sql`${table.segment} IN ('all','visitors','buyers')`,
    ),
    check(
      "campaigns_status",
      sql`${table.status} IN ('draft','scheduled','sending','paused','completed','cancelled','failed')`,
    ),
    check(
      "campaigns_channel",
      sql`${table.channel} IN ('push','whatsapp_manual','whatsapp_cloud')`,
    ),
    check("campaigns_type", sql`${table.type} IN ('campaign','automation')`),
    check(
      "campaigns_schedule",
      sql`${table.status} <> 'scheduled' OR ${table.scheduledAt} IS NOT NULL`,
    ),
    check("campaigns_cost", sql`${table.costEstimate} >= 0`),
    check(
      "campaigns_spend_cap",
      sql`${table.spendCap} IS NULL OR ${table.spendCap} >= 0`,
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

/**
 * v2.1 outbound queue (ADR 0009): one row per (campaign|automation run) ×
 * customer × channel. The unique idempotency key — `campaign:<id>:<customer>:
 * <channel>:v1` or `automation:<run>:<customer>:<channel>:v1` — is the fence
 * that makes a cron retry unable to send twice. `claimed` rows carry a lease;
 * an expired lease returns the row to `queued`. Delivery states are only ever
 * set from a provider/owner confirmation, never optimistically.
 *
 * `phone` is an E.164 snapshot at queue time so a later profile edit cannot
 * redirect a queued message. `campaign_deliveries` above remains the legacy
 * push-only ledger; new sends use this table.
 */
export const messageDeliveries = pgTable(
  "message_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "cascade",
    }),
    automationRunId: uuid("automation_run_id").references(
      () => automationRuns.id,
      { onDelete: "cascade" },
    ),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    subscriptionId: uuid("subscription_id").references(
      () => pushSubscriptions.id,
      { onDelete: "set null" },
    ),
    phone: text("phone"),
    status: text("status").notNull().default("queued"),
    providerMessageId: text("provider_message_id"),
    providerStatus: text("provider_status"),
    providerStatusAt: timestamp("provider_status_at", { withTimezone: true }),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (table) => [
    index("message_deliveries_campaign_idx").on(
      table.campaignId,
      table.status,
    ),
    index("message_deliveries_customer_idx").on(
      table.customerId,
      table.createdAt,
    ),
    index("message_deliveries_queue_idx").on(table.status, table.scheduledAt),
    index("message_deliveries_automation_idx").on(
      table.automationRunId,
      table.status,
    ),
    uniqueIndex("message_deliveries_provider_message_unique")
      .on(table.providerMessageId)
      .where(sql`${table.providerMessageId} IS NOT NULL`),
    check(
      "message_deliveries_channel",
      sql`${table.channel} IN ('push','whatsapp_manual','whatsapp_cloud')`,
    ),
    check(
      "message_deliveries_status",
      sql`${table.status} IN ('queued','claimed','sent','delivered','read','failed','skipped')`,
    ),
    check(
      "message_deliveries_source",
      sql`${table.campaignId} IS NOT NULL OR ${table.automationRunId} IS NOT NULL`,
    ),
    check("message_deliveries_attempts", sql`${table.attempts} >= 0`),
    check(
      "message_deliveries_phone",
      sql`${table.phone} IS NULL OR ${table.phone} LIKE '+%'`,
    ),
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
    // v2.1: every staff mutation carries the actor (ADR 0010). Legacy v1 rows
    // stay NULL and keep the old anonymous shape.
    actorStaffId: uuid("actor_staff_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_log_created_idx").on(table.createdAt),
    index("audit_log_actor_idx").on(table.actorStaffId, table.createdAt),
    index("audit_log_entity_idx").on(table.entity, table.entityId),
  ],
);

/**
 * Server-side error capture (ADR 0011). Never store request bodies, phones,
 * names or other PII here — `path` is the route pattern, `message` is scrubbed.
 */
export const systemErrors = pgTable(
  "system_errors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    path: text("path").notNull(),
    digest: text("digest"),
    message: text("message").notNull(),
    stack: text("stack"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("system_errors_created_idx").on(table.createdAt),
    index("system_errors_digest_idx").on(table.digest, table.createdAt),
  ],
);

/** Operator/feature rollout switches (ADR 0011). Absent key = disabled. */
export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  description: text("description"),
  updatedById: uuid("updated_by_id").references(() => staff.id, {
    onDelete: "set null",
  }),
  ...timestamps,
});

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
export type MessageDelivery = typeof messageDeliveries.$inferSelect;
export type MessageTemplate = typeof templates.$inferSelect;
export type AutomationRow = typeof automations.$inferSelect;
export type AutomationRun = typeof automationRuns.$inferSelect;
export type Staff = typeof staff.$inferSelect;
export type StaffInvite = typeof staffInvites.$inferSelect;
export type StaffDevice = typeof staffDevices.$inferSelect;
export type StaffPushSubscription = typeof staffPushSubscriptions.$inferSelect;
export type CustomerTag = typeof customerTags.$inferSelect;
export type CustomerTagLink = typeof customerTagLinks.$inferSelect;
export type SavedSegment = typeof savedSegments.$inferSelect;
export type SystemError = typeof systemErrors.$inferSelect;
export type FeatureFlag = typeof featureFlags.$inferSelect;
export type EventRow = typeof events.$inferSelect;
