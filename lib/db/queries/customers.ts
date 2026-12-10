import "server-only";

import { and, asc, desc, eq, ilike, isNull, or } from "drizzle-orm";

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
  name: string;
  phone: string;
  locale: Locale;
  stage: "visitor" | "buyer";
  points: number;
  referralCode: string;
  createdAt: string;
  vouchers: CardVoucher[];
};

export type CustomerRecord = Customer & {
  vouchers: Voucher[];
};

function toCardVoucher(row: Voucher): CardVoucher {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    title: { ar: row.titleAr, fr: row.titleFr },
    description: { ar: row.descriptionAr, fr: row.descriptionFr },
    expiresAt: row.expiresAt.toISOString(),
    usedAt: row.usedAt?.toISOString() ?? null,
    state: voucherState(row),
  };
}

export async function getCustomerByToken(token: string): Promise<CardCustomer | null> {
  const db = getReadDb();
  const rows = await db
    .select()
    .from(customers)
    .where(and(eq(customers.publicToken, token), isNull(customers.deletedAt)))
    .limit(1);
  const customer = rows[0];
  if (!customer) return null;

  const voucherRows = await db
    .select()
    .from(vouchers)
    .where(eq(vouchers.customerId, customer.id))
    .orderBy(desc(vouchers.issuedAt))
    .limit(6);

  return {
    id: customer.id,
    publicToken: customer.publicToken,
    name: customer.name,
    phone: customer.phone,
    locale: customer.locale === "fr" ? "fr" : "ar",
    stage: customer.stage === "buyer" ? "buyer" : "visitor",
    points: customer.points,
    referralCode: customer.referralCode,
    createdAt: customer.createdAt.toISOString(),
    vouchers: voucherRows.map(toCardVoucher),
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

