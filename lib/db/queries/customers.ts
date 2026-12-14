import "server-only";

import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import {
  customers,
  pointsLedger,
  purchases,
  vouchers,
  type Customer,
  type Voucher,
} from "@/lib/db/schema";
import type { LocalizedText } from "@/lib/db/queries/public";
import type { Locale } from "@/lib/domain/locales";
import { voucherState, type VoucherState } from "@/lib/domain/vouchers";

export type CardVoucher = {
  id: string;
  code: string;
  kind: string;
  title: LocalizedText;
  description: LocalizedText;
  expiresAt: string;
  usedAt: string | null;
  state: VoucherState;
};

export type CardCustomer = {
  id: string;
  publicToken: string;
  /** Nullable since v2.1: the claim only requires a phone (D1 §4). */
  name: string | null;
  phone: string;
  locale: Locale;
  stage: "visitor" | "buyer";
  points: number;
  referralCode: string;
  isTest: boolean;
  /** Transactional WhatsApp consent already captured at claim time. */
  whatsappOptIn: boolean;
  createdAt: string;
  vouchers: CardVoucher[];
};

export type CustomerRecord = Customer & {
  vouchers: Voucher[];
};

export async function getCustomerByToken(token: string): Promise<CardCustomer | null> {
  const db = getReadDb();
  const result = await db.execute(sql`
    SELECT
      c.id, c.public_token, c.name, c.phone, c.locale, c.stage,
      c.points, c.referral_code, c.is_test, c.whatsapp_opt_in, c.created_at,
      COALESCE(
        json_agg(
          json_build_object(
            'id', v.id,
            'code', v.code,
            'kind', v.kind,
            'title_ar', v.title_ar,
            'title_fr', v.title_fr,
            'description_ar', v.description_ar,
            'description_fr', v.description_fr,
            'expires_at', v.expires_at,
            'used_at', v.used_at
          )
        ) FILTER (WHERE v.id IS NOT NULL),
        '[]'::json
      ) AS vouchers
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT * FROM vouchers
      WHERE customer_id = c.id AND kind = 'visitor'
      ORDER BY issued_at DESC
      LIMIT 6
    ) v ON true
    WHERE c.public_token = ${token} AND c.deleted_at IS NULL
    GROUP BY c.id
    LIMIT 1
  `);
  const row = (result.rows[0] ?? null) as Record<string, unknown> | null;
  if (!row) return null;

  const vouchers = (row.vouchers as Array<Record<string, unknown>>).map((voucher) => ({
    id: String(voucher.id),
    code: String(voucher.code),
    kind: String(voucher.kind),
    title: { ar: String(voucher.title_ar), fr: String(voucher.title_fr) },
    description: {
      ar: String(voucher.description_ar),
      fr: String(voucher.description_fr),
    },
    expiresAt: new Date(voucher.expires_at as string).toISOString(),
    usedAt: voucher.used_at ? new Date(voucher.used_at as string).toISOString() : null,
    state: voucherState({
      issuedAt: new Date(voucher.expires_at as string),
      expiresAt: new Date(voucher.expires_at as string),
      usedAt: voucher.used_at ? new Date(voucher.used_at as string) : null,
    }),
  })) satisfies CardVoucher[];

  return {
    id: String(row.id),
    publicToken: String(row.public_token),
    name: row.name == null ? null : String(row.name),
    phone: String(row.phone),
    locale: row.locale === "fr" ? "fr" : "ar",
    stage: row.stage === "buyer" ? "buyer" : "visitor",
    points: Number(row.points ?? 0),
    referralCode: String(row.referral_code),
    isTest: Boolean(row.is_test),
    whatsappOptIn: Boolean(row.whatsapp_opt_in),
    createdAt: new Date(row.created_at as string).toISOString(),
    vouchers,
  };
}

export async function getCustomerById(id: string): Promise<CustomerRecord | null> {
  const db = getReadDb();
  const rows = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return null;
  const voucherRows = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.customerId, customer.id))
    .orderBy(desc(vouchers.issuedAt));
  return { ...customer, vouchers: voucherRows };
}

export async function getCustomerByPhone(phone: string): Promise<CustomerRecord | null> {
  const db = getReadDb();
  const rows = await db
    .select()
    .from(customers)
    .where(and(eq(customers.phone, phone), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return null;
  const voucherRows = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.customerId, customer.id))
    .orderBy(desc(vouchers.issuedAt));
  return { ...customer, vouchers: voucherRows };
}

export async function getCustomerPurchases(customerId: string) {
  const db = getReadDb();
  return db
    .select()
    .from(purchases)
    .where(eq(purchases.customerId, customerId))
    .orderBy(desc(purchases.createdAt))
    .limit(20);
}

export async function getCustomerLedger(customerId: string) {
  const db = getReadDb();
  return db
    .select()
    .from(pointsLedger)
    .where(eq(pointsLedger.customerId, customerId))
    .orderBy(desc(pointsLedger.createdAt))
    .limit(20);
}

export async function getActiveVoucher(customerId: string) {
  const db = getReadDb();
  const rows = await db
    .select()
    .from(vouchers)
    .where(and(eq(vouchers.customerId, customerId), isNull(vouchers.usedAt)))
    .orderBy(asc(vouchers.expiresAt))
    .limit(10);
  const now = new Date();
  return rows.find((voucher) => voucher.expiresAt.getTime() > now.getTime()) ?? null;
}

export async function searchCustomers(
  query: string,
  stage: "all" | "visitor" | "buyer" = "all",
  limit = 50,
) {
  const db = getReadDb();
  const trimmed = query.trim();
  const digits = trimmed.replace(/\D/g, "");
  const filters = [isNull(customers.deletedAt)];
  if (stage !== "all") filters.push(eq(customers.stage, stage));
  if (trimmed) {
    const search = digits.length >= 2
      ? or(
          ilike(customers.phone, `%${digits.slice(-9)}%`),
          ilike(customers.name, `%${trimmed}%`),
        )
      : ilike(customers.name, `%${trimmed}%`);
    if (search) filters.push(search);
  }
  return db
    .select()
    .from(customers)
    .where(and(...filters))
    .orderBy(desc(customers.createdAt))
    .limit(limit);
}

