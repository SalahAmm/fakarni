import "server-only";

import { redirect } from "next/navigation";

import { getSettingsRow } from "@/lib/db/queries/public";
import { readAdminSession } from "@/lib/auth/session";
import type { Settings } from "@/lib/db/schema";
import type { Locale } from "@/lib/domain/locales";

export async function requireAdmin(locale: Locale): Promise<Settings> {
  const settings = await getSettingsRow();
  if (!settings) {
    redirect(`/${locale}/setup`);
  }
  const session = await readAdminSession();
  if (
    !session ||
    session.pinVersion !== settings.pinVersion ||
    session.sessionVersion !== settings.sessionVersion
  ) {
    redirect(`/${locale}/admin/login`);
  }
  return settings;
}

export async function getValidAdminSettings(): Promise<Settings | null> {
  const settings = await getSettingsRow();
  if (!settings) return null;
  const session = await readAdminSession();
  if (
    !session ||
    session.pinVersion !== settings.pinVersion ||
    session.sessionVersion !== settings.sessionVersion
  ) {
    return null;
  }
  return settings;
}

export async function requireSetupAccess(
  locale: Locale,
  setupKey: string | null,
): Promise<void> {
  const settings = await getSettingsRow();
  if (settings) {
    redirect(`/${locale}/admin`);
  }
}
