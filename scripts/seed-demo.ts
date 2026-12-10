import "dotenv/config";

import crypto from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { scrypt as scryptCallback } from "node:crypto";

import { SHOP_DEFAULTS } from "../config/shop-defaults";
import { insertStarterCatalog, type SeedTx } from "../lib/db/seed";
import {
  customers,
  pointsLedger,
  purchases,
  referrals,
  settings,
  vouchers,
} from "../lib/db/schema";

function derivePin(pin: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      pin,
      salt,
      keyLength,
      { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey as Buffer);
      },
    );
  });
}

async function hashPin(pin: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await derivePin(pin, salt, 32);
  return `scrypt$32768$8$1$${salt.toString("base64")}$${derived.toString("base64")}`;
}

function code(length = 6): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let index = 0; index < length; index += 1) {
    result += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return result;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const pool = new Pool({ connectionString, max: 1 });
  const db = drizzle(pool);
  const now = new Date();
  const pinHash = await hashPin("123456");

  await db.execute(
    `TRUNCATE TABLE notifications, outreach, campaign_deliveries, campaigns, points_ledger, referrals, vouchers, purchases, push_subscriptions, events, audit_log, rate_limits, cron_runs, cron_lock, customers, product_images, product_variants, products, categories, settings CASCADE`,
  );

  await db.insert(settings).values({
    id: 1,
    shopNameAr: SHOP_DEFAULTS.shopNameAr,
    shopNameFr: SHOP_DEFAULTS.shopNameFr,
    addressAr: SHOP_DEFAULTS.addressAr,
    addressFr: SHOP_DEFAULTS.addressFr,
    wilaya: SHOP_DEFAULTS.wilaya,
    phoneE164: SHOP_DEFAULTS.phoneE164,
    whatsappE164: SHOP_DEFAULTS.whatsappE164,
    mapUrl: SHOP_DEFAULTS.mapUrl,
    proofRating: SHOP_DEFAULTS.proofRating,
    proofCustomers: SHOP_DEFAULTS.proofCustomers,
    proofConfirmed: true,
    deliveryNoteAr: SHOP_DEFAULTS.deliveryNoteAr,
    deliveryNoteFr: SHOP_DEFAULTS.deliveryNoteFr,
    depositNoteAr: SHOP_DEFAULTS.depositNoteAr,
    depositNoteFr: SHOP_DEFAULTS.depositNoteFr,
    offerTitleAr: SHOP_DEFAULTS.offerTitleAr,
    offerTitleFr: SHOP_DEFAULTS.offerTitleFr,
    offerSubtitleAr: SHOP_DEFAULTS.offerSubtitleAr,
    offerSubtitleFr: SHOP_DEFAULTS.offerSubtitleFr,
    offerTermsAr: SHOP_DEFAULTS.offerTermsAr,
    offerTermsFr: SHOP_DEFAULTS.offerTermsFr,
    offerBullets: SHOP_DEFAULTS.offerBullets,
    giftNameAr: SHOP_DEFAULTS.giftNameAr,
    giftNameFr: SHOP_DEFAULTS.giftNameFr,
    giftValueDa: null,
    voucherHours: SHOP_DEFAULTS.voucherHours,
    pointsPer100Da: SHOP_DEFAULTS.pointsPer100Da,
    referralPoints: SHOP_DEFAULTS.referralPoints,
    birthdayOfferAr: SHOP_DEFAULTS.birthdayOfferAr,
    birthdayOfferFr: SHOP_DEFAULTS.birthdayOfferFr,
    birthdayVoucherDays: SHOP_DEFAULTS.birthdayVoucherDays,
    quietStart: SHOP_DEFAULTS.quietStart,
    quietEnd: SHOP_DEFAULTS.quietEnd,
    templates: SHOP_DEFAULTS.templates,
    pinHash,
  });

  await db.transaction(async (tx) => {
    await insertStarterCatalog(tx as unknown as SeedTx);
  });

  const visitorId = crypto.randomUUID();
  const buyerId = crypto.randomUUID();
  const visitorToken = "VISITORCARD00001";
  const buyerToken = "BUYERCARD000002";

  await db.insert(customers).values([
    {
      id: visitorId,
      publicToken: visitorToken,
      name: "أمينة بن علي",
      phone: "+213555123456",
      locale: "ar",
      birthMonth: 4,
      birthDay: 12,
      referralCode: "AMINA7",
      stage: "visitor",
      whatsappOptIn: true,
      consentAt: now,
    },
    {
      id: buyerId,
      publicToken: buyerToken,
      name: "ياسين مرابط",
      phone: "+213661234567",
      locale: "fr",
      birthMonth: 9,
      birthDay: 3,
      referralCode: "YACINE",
      stage: "buyer",
      points: 1250,
      whatsappOptIn: true,
      consentAt: now,
      firstPurchaseAt: new Date(now.getTime() - 20 * 86_400_000),
      lastPurchaseAt: new Date(now.getTime() - 20 * 86_400_000),
    },
  ]);

  await db.insert(vouchers).values([
    {
      code: `VIP-${code()}`,
      customerId: visitorId,
      kind: "visitor",
      titleAr: SHOP_DEFAULTS.offerTitleAr,
      titleFr: SHOP_DEFAULTS.offerTitleFr,
      descriptionAr: `${SHOP_DEFAULTS.giftNameAr} — ${SHOP_DEFAULTS.offerTermsAr}`,
      descriptionFr: `${SHOP_DEFAULTS.giftNameFr} — ${SHOP_DEFAULTS.offerTermsFr}`,
      issuedAt: now,
      expiresAt: new Date(now.getTime() + 40 * 60 * 60 * 1000),
    },
    {
      code: `VIP-${code()}`,
      customerId: buyerId,
      kind: "birthday",
      titleAr: SHOP_DEFAULTS.birthdayOfferAr,
      titleFr: SHOP_DEFAULTS.birthdayOfferFr,
      descriptionAr: SHOP_DEFAULTS.birthdayOfferAr,
      descriptionFr: SHOP_DEFAULTS.birthdayOfferFr,
      issuedAt: now,
      expiresAt: new Date(now.getTime() + 10 * 86_400_000),
    },
  ]);

  const purchaseId = crypto.randomUUID();
  await db.insert(purchases).values({
    id: purchaseId,
    customerId: buyerId,
    totalDa: 66000,
    paidDa: 33000,
    note: "Matelas Magister 160×190",
    idempotencyKey: crypto.randomUUID(),
    createdAt: new Date(now.getTime() - 20 * 86_400_000),
  });
  await db.insert(pointsLedger).values([
    {
      customerId: buyerId,
      delta: 660,
      reason: "purchase",
      refType: "purchase",
      refId: purchaseId,
    },
    {
      customerId: buyerId,
      delta: 590,
      reason: "adjust",
      note: "solde initial",
    },
  ]);
  await db.insert(referrals).values({
    referrerId: buyerId,
    referredId: visitorId,
    code: "YACINE",
    status: "pending",
    rewardPoints: 500,
  });

  const catalog = await db.execute("SELECT count(*)::int AS total FROM products");
  await pool.end();
  console.log(
    JSON.stringify(
      {
        seeded: true,
        products: catalog.rows[0],
        pin: "123456",
        demoCards: [
          { name: "أمينة", token: visitorToken },
          { name: "ياسين", token: buyerToken },
        ],
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
