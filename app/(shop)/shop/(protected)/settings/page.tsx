import type { Metadata } from "next";
import Link from "next/link";
import { Database, Gift, Info, MessageSquare, ShieldCheck, Store, Users } from "lucide-react";

import { PageTitle } from "@/components/system/stat-tile";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Settings hub (D2 §7). One row per section; each section is its own page, its
 * own form and its own Server Action, so the v2 mega-page with two saves is gone.
 * Owner-only: the legacy guard authenticates the single owner today; E3's
 * `requireStaff("owner")` keeps the same rule for staff roles.
 */
export default async function SettingsHubPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  await requireStaffPage("owner");

  const sections = [
    {
      href: "/shop/settings/shop",
      label: copy.settings.hub.shop,
      hint: copy.settings.hub.shopHint,
      icon: Store,
    },
    {
      href: "/shop/settings/gift",
      label: copy.settings.hub.gift,
      hint: copy.settings.hub.giftHint,
      icon: Gift,
    },
    {
      href: "/shop/settings/messages",
      label: copy.settings.hub.messages,
      hint: copy.settings.hub.messagesHint,
      icon: MessageSquare,
    },
    {
      href: "/shop/settings/security",
      label: copy.settings.hub.security,
      hint: copy.settings.hub.securityHint,
      icon: ShieldCheck,
    },
    {
      href: "/shop/team",
      label: copy.shop.more.team,
      hint: copy.shop.more.teamHint,
      icon: Users,
    },
    {
      href: "/shop/settings/data",
      label: copy.settings.hub.data,
      hint: copy.settings.hub.dataHint,
      icon: Database,
    },
    {
      href: "/shop/settings/about",
      label: copy.settings.hub.about,
      hint: copy.settings.hub.aboutHint,
      icon: Info,
    },
  ];

  return (
    <div className="space-y-3">
      <PageTitle title={copy.shop.more.settings} subtitle={copy.settings.hub.sub} />
      <ul className="space-y-2">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <li key={section.href}>
              <Link
                href={section.href}
                className="flex min-h-16 items-center gap-3 rounded-[16px] bg-card px-4 py-3 active:bg-overlay-press"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
                  <Icon className="size-5" aria-hidden="true" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold text-foreground">
                    {section.label}
                  </span>
                  <span className="block text-footnote text-muted-foreground">
                    {section.hint}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
