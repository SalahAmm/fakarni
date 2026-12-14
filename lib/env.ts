import "server-only";

import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

const timezone = "Africa/Algiers";

const optionalVapidSchema = z.object({
  publicKey: z.string().min(20),
  privateKey: z.string().min(20),
  subject: z.string().min(1),
});

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is not configured");
  }
  return value;
}

export function getSessionSecret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }
  return value;
}

/**
 * Shop tokens may use a dedicated secret (ADR 0010); it falls back to
 * `SESSION_SECRET` so existing deployments keep their sessions and the two apps
 * still share one signing key until `SHOP_SESSION_SECRET` is provisioned.
 */
export function getShopSessionSecret(): string {
  const dedicated = process.env.SHOP_SESSION_SECRET;
  if (dedicated && dedicated.length >= 32) return dedicated;
  return getSessionSecret();
}

export function getCronSecret(): string | null {
  const value = process.env.CRON_SECRET;
  return value && value.length >= 16 ? value : null;
}

export function getSetupKey(): string | null {
  const value = process.env.SETUP_KEY;
  return value && value.length >= 16 ? value : null;
}

export function canOpenSetup(provided: string | null): boolean {
  const expected = getSetupKey();
  if (!expected) {
    // Local development convenience. Production deployments always set SETUP_KEY.
    return !isProduction();
  }
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function safeEqual(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function getVapidConfig(): z.infer<typeof optionalVapidSchema> | null {
  const parsed = optionalVapidSchema.safeParse({
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: process.env.VAPID_PRIVATE_KEY,
    subject: process.env.VAPID_SUBJECT,
  });
  return parsed.success ? parsed.data : null;
}

export function getAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ??
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return `${getAppUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export function getShopTimezone(): string {
  return process.env.SHOP_TIMEZONE || timezone;
}
