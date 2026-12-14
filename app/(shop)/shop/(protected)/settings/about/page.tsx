import type { Metadata } from "next";
import Link from "next/link";
import { HeartPulse, LifeBuoy, Palette } from "lucide-react";

import { Num } from "@/components/system/num";
import { ThemeToggle } from "@/components/system/theme-toggle";
import { requireStaffPage } from "@/lib/auth/guard";
import { getOwnerOpsOverview } from "@/lib/db/queries/owner/settings";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

/**
 * About section (D2 §7): support WhatsApp, an honest health line from the last
 * automated run + error rows, and the appearance toggle.
 *
 * The product version row is intentionally absent: `package.json` is still
 * `0.1.0` and D2 §7 bans that developer residue on the owner screen. Show it when
 * the release version is a real source of truth.
 */
export default async function SettingsAboutPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const settings = await requireStaffPage("owner").then((context) => context.settings);
  const ops = await getOwnerOpsOverview();

  const supportPhone = settings.whatsappE164.replace(/^\+/, "");
  const health =
    ops.lastCronOk === false || ops.errors24h > 0
      ? { label: copy.settings.about.healthWarn, ok: false }
      : ops.lastCronAt
        ? { label: copy.settings.about.healthOk, ok: true }
        : null;

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.about}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.hub.aboutHint}
      </p>

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
          <LifeBuoy className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.about.support}
        </h2>
        <p className="mt-1 text-footnote text-muted-foreground">
          {copy.settings.about.supportHint}
        </p>
        <a
          href={`https://wa.me/${supportPhone}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-11 items-center text-footnote font-semibold text-brand"
        >
          <Num>{formatAlgerianPhoneLocal(settings.whatsappE164)}</Num>
        </a>
      </section>

      {health ? (
        <section className="rounded-[20px] bg-card px-4 py-4">
          <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
            <HeartPulse
              className="size-4 text-muted-foreground"
              aria-hidden="true"
              strokeWidth={1.8}
            />
            {copy.settings.about.health}
          </h2>
          <p
            className={
              health.ok
                ? "mt-1 text-callout font-medium text-success-foreground"
                : "mt-1 text-callout font-medium text-destructive"
            }
          >
            {health.label}
          </p>
        </section>
      ) : null}

      <section className="rounded-[20px] bg-card px-4 py-4">
        <h2 className="flex items-center gap-2 text-headline font-semibold text-foreground">
          <Palette className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          {copy.settings.appearance.label}
        </h2>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-callout text-foreground">{copy.settings.appearance.label}</span>
          <ThemeToggle
            labels={{
              label: copy.settings.appearance.label,
              system: copy.settings.appearance.system,
              light: copy.settings.appearance.light,
              dark: copy.settings.appearance.dark,
            }}
          />
        </div>
      </section>

      <Link
        href={`/${locale}/privacy`}
        className="inline-flex min-h-11 items-center px-1 text-footnote font-semibold text-brand active:bg-overlay-press"
      >
        {copy.settings.data.privacy}
      </Link>
    </div>
  );
}
