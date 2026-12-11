"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { verifyPin, isValidPinFormat } from "@/lib/auth/pin";
import { safeAdminNext } from "@/lib/auth/next";
import { clearAdminSession, createAdminSession } from "@/lib/auth/session";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getWriteDb } from "@/lib/db/write";
import { settings } from "@/lib/db/schema";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import {
  checkRateLimit,
  clientIpFromHeaders,
} from "@/lib/security/rate-limit";

export type LoginState = { error?: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const current = await getSettingsRow();
  if (!current) redirect(`/${locale}/setup`);

  const requestHeaders = await headers();
  const rate = await checkRateLimit({
    action: "login",
    identity: clientIpFromHeaders(requestHeaders),
    limit: 5,
    windowSeconds: 15 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return { error: "rate_limited" };

  const globalRate = await checkRateLimit({
    action: "login-global",
    identity: "shop",
    limit: 30,
    windowSeconds: 15 * 60,
    blockSeconds: 15 * 60,
  });
  if (!globalRate.allowed) return { error: "rate_limited" };

  const pin = text(formData, "pin");
  if (!isValidPinFormat(pin)) return { error: "wrong_pin" };

  const valid = await verifyPin(pin, current.pinHash);
  if (!valid) return { error: "wrong_pin" };

  const remember = formData.get("remember") === "on";
  await createAdminSession(current.pinVersion, current.sessionVersion, remember);
  redirect(safeAdminNext(text(formData, "next") || null, locale));
}

export async function logoutAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await clearAdminSession();
  redirect(`/${locale}/admin/login`);
}

export async function lockAdminAction(): Promise<void> {
  const requestHeaders = await headers();
  const referer = requestHeaders.get("referer");
  let locale: Locale = defaultLocale;
  if (referer) {
    try {
      const segment = new URL(referer).pathname.split("/")[1] ?? "";
      if (isLocale(segment)) locale = segment;
    } catch {
      // keep default
    }
  }
  await clearAdminSession();
  redirect(`/${locale}/admin/login?locked=1`);
}

export async function changePinAction(
  _previousState: { error?: string; success?: boolean },
  formData: FormData,
): Promise<{ error?: string; success?: boolean }> {
  const localeValue = text(formData, "locale");
  const locale: Locale = isLocale(localeValue) ? localeValue : defaultLocale;
  const current = await getSettingsRow();
  if (!current) redirect(`/${locale}/setup`);

  const session = await headers();
  const rate = await checkRateLimit({
    action: "change-pin",
    identity: clientIpFromHeaders(session),
    limit: 5,
    windowSeconds: 15 * 60,
    blockSeconds: 15 * 60,
  });
  if (!rate.allowed) return { error: "rate_limited" };

  const currentPin = text(formData, "currentPin");
  const newPin = text(formData, "newPin");
  const confirmPin = text(formData, "confirmPin");
  if (!(await verifyPin(currentPin, current.pinHash))) return { error: "wrong_pin" };
  if (!/^\d{6}$/.test(newPin)) return { error: "pin_format" };
  if (newPin !== confirmPin) return { error: "pin_mismatch" };

  const { hashPin } = await import("@/lib/auth/pin");
  const pinHash = await hashPin(newPin);
  await getWriteDb()
    .update(settings)
    .set({
      pinHash,
      pinVersion: current.pinVersion + 1,
      sessionVersion: current.sessionVersion + 1,
      updatedAt: new Date(),
    })
    .where(eq(settings.id, 1));

  await clearAdminSession();
  redirect(`/${locale}/admin/login?changed=1`);
}
