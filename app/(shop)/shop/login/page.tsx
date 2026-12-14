import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DirectionProvider } from "@base-ui/react/direction-provider";

import { PinPad, type LockReason } from "@/components/owner/pin-pad";
import { safeAdminNext } from "@/lib/auth/next";
import { getValidAdminSettings } from "@/lib/auth/guard";
import { getSettingsRow } from "@/lib/db/queries/public";
import { defaultLocale, dirFor, isLocale, type Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).lock.title,
    robots: { index: false, follow: false },
  };
}

const REASONS = new Set<LockReason>(["cold", "background", "idle", "manual", "changed"]);

function parseReason(value: string | undefined, changed: boolean): LockReason {
  if (changed || value === "changed") return "changed";
  return value && REASONS.has(value as LockReason) ? (value as LockReason) : "cold";
}

export default async function AdminLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; reason?: string; locked?: string; changed?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getSettingsRow();
  if (!settings) redirect(`/${locale}/setup`);

  const { next: nextParam, reason: rawReason, changed } = await searchParams;
  const requestHeaders = await headers();
  const referer = requestHeaders.get("referer");
  let refererPath: string | null = null;
  if (referer) {
    try {
      refererPath = new URL(referer).pathname;
    } catch {
      refererPath = null;
    }
  }
  const next = safeAdminNext(nextParam ?? refererPath, locale);

  const valid = await getValidAdminSettings();
  if (valid) redirect(next);

  const reason = parseReason(rawReason, changed === "1");
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
  const copy = getCopy(locale);
  const mode = reason === "cold" ? "login" : "lock";

  return (
    <DirectionProvider direction={dirFor(locale)}>
      <div className="flex min-h-dvh flex-col bg-background">
      <header className="chrome-solid pt-[var(--safe-t)] print:hidden">
        <div className="mx-auto flex h-[52px] w-full max-w-[440px] items-center gap-2 px-4">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-primary"
          />
          <p className="min-w-0 flex-1 truncate text-headline font-semibold text-chrome-fg">
            {shopName}
          </p>
          <p className="text-caption font-medium text-chrome-fg/60">
            {mode === "login" ? copy.login.title : copy.lock.title}
          </p>
        </div>
      </header>
      <main className="flex flex-1 flex-col justify-center">
        <PinPad
          locale={locale}
          next={next}
          reason={reason}
          supportPhone={settings.whatsappE164}
          mode={mode}
        />
      </main>
      </div>
    </DirectionProvider>
  );
}
