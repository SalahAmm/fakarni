import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";

import { SettingsSecurityForm } from "@/components/owner/settings-security";
import { lockAdminAction } from "@/lib/actions/auth";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-t border-separator/60 py-1.5 first:border-t-0">
      <span className="text-footnote text-muted-foreground">{label}</span>
      {value ? (
        <span className="text-end text-footnote font-medium text-foreground">{value}</span>
      ) : null}
    </div>
  );
}

/**
 * Team & security section (D2 §7): own PIN, auto-lock, recovery code and team
 * devices. The team/device management screens are E3's slice; this page states
 * their rules without linking to a route that does not exist yet.
 *
 * Owner-only: `requireStaff("owner")` replaces the legacy guard when E3 lands.
 */
export default async function SettingsSecurityPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("owner");

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.security}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.hub.securityHint}
      </p>

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="text-headline font-semibold text-foreground">
          {copy.settings.security.ownerPin}
        </h2>
        <p className="mt-0.5 mb-3 text-caption text-muted-foreground">
          {copy.settings.security.ownerPinHint}
        </p>
        <SettingsSecurityForm locale={locale} />
      </section>

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="mb-1 text-headline font-semibold text-foreground">
          {copy.settings.security.autoLock}
        </h2>
        <InfoRow
          label={copy.settings.security.autoLock}
          value={copy.settings.security.autoLockValue}
        />
        <InfoRow label={copy.settings.security.recovery} value={copy.settings.security.recoveryHint} />
        <Link
          href="/shop/team"
          className="flex min-h-11 items-center justify-between gap-3 border-t border-separator/60 py-1.5 text-footnote font-semibold text-brand active:bg-overlay-press"
        >
          <span>{copy.shop.more.team}</span>
          <span className="text-end text-caption font-normal text-muted-foreground">
            {copy.shop.more.teamHint}
          </span>
        </Link>
        <p className="pt-2 text-caption text-muted-foreground">
          {copy.settings.security.roleNote}
        </p>
      </section>

      <form action={lockAdminAction}>
        <button
          type="submit"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
        >
          <Lock className="size-4" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.security.lock}
        </button>
      </form>
    </div>
  );
}
