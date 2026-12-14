import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { PinPad, type LockReason } from "@/components/owner/pin-pad";
import { StaffLogin } from "@/components/owner/staff-login";
import { safeShopNext } from "@/lib/auth/next";
import { getShopContext } from "@/lib/auth/guard";
import { listActiveStaff } from "@/lib/auth/staff";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getShopLocale } from "@/lib/shop/locale";
import { getCopy, getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getShopLocale();
  return {
    title: getCopy(locale).lock.title,
    robots: { index: false, follow: false },
  };
}

const REASONS = new Set<LockReason>(["cold", "background", "idle", "manual", "changed"]);

function parseReason(
  value: string | undefined,
  changed: boolean,
  locked: boolean,
): LockReason {
  if (changed || value === "changed") return "changed";
  if (value && REASONS.has(value as LockReason)) return value as LockReason;
  return locked ? "manual" : "cold";
}

/**
 * The shop gate (ADR 0008 + ADR 0010): the first screen of `المحل — ماي لايف`.
 *
 * - With staff rows: the staff picker + per-user PIN (the auto-lock reuses the
 *   same screen, preselecting the last member on this tab).
 * - Before migration (no staff rows): the legacy single-owner PIN pad, which
 *   upgrades the owner to a staff session on a successful login.
 *
 * It lives outside the `(protected)` group so it renders without console chrome;
 * old owner URLs (`/{locale}/admin/login`, `/admin`) land here via the 307s. A
 * valid session skips the gate and goes straight to `next` (shop-scoped only).
 */
export default async function ShopLoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    reason?: string;
    locked?: string;
    changed?: string;
  }>;
}) {
  const locale = await getShopLocale();
  const settings = await getSettingsRow();
  if (!settings) redirect("/shop/setup");

  const { next: nextParam, reason: rawReason, changed, locked } = await searchParams;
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
  const next = safeShopNext(nextParam ?? refererPath);

  const context = await getShopContext();
  if (context) redirect(next);

  const staff = await listActiveStaff();
  const reason = parseReason(rawReason, changed === "1", locked === "1");
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
  const copy = getCopy(locale);
  const shopCopy = getShopCopy(locale);
  const headerLabel =
    staff.length > 0
      ? shopCopy.shop.login.title
      : reason === "cold"
        ? copy.login.title
        : copy.lock.title;
  const mode = reason === "cold" ? "login" : "lock";

  return (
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
            {headerLabel}
          </p>
        </div>
      </header>
      <main className="flex flex-1 flex-col justify-center">
        {staff.length > 0 ? (
          <StaffLogin
            locale={locale}
            staff={staff.map((member) => ({
              id: member.id,
              name: member.name,
              role: member.role,
            }))}
            next={next}
            reason={reason}
            mode={mode}
            backspaceLabel={copy.common.aria.previous}
          />
        ) : (
          <PinPad
            locale={locale}
            next={next}
            reason={reason}
            supportPhone={settings.whatsappE164}
            mode={mode}
          />
        )}
      </main>
    </div>
  );
}
