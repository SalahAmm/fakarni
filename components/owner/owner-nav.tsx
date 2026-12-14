"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Lock, Settings } from "lucide-react";

import { NavBar, navActionClass } from "@/components/system/nav-bar";
import { lockAdminAction } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

const LOCK_REASON_KEY = "fakarni_lock_reason";

/**
 * Owner sign plate. On a tab root it carries the shop name (the owner knows the
 * app, the plate is the sign over the counter); on a pushed screen it becomes a
 * back bar with the section title. The settings and lock affordances never move.
 */
export function OwnerNav({ locale, shopName }: { locale: Locale; shopName: string }) {
  const copy = getCopy(locale);
  const pathname = usePathname() || "";
  const base = `/${locale}/admin`;
  const settingsBase = `${base}/settings`;
  const sectionTitles: Record<string, string> = {
    shop: copy.settings.sections.shop,
    gift: copy.settings.sections.gift,
    security: copy.settings.sections.security,
    data: copy.settings.sections.data,
    poster: copy.settings.sections.poster,
    about: copy.settings.sections.about,
  };

  let title = shopName;
  let backHref: string | undefined;
  let backLabel: string | undefined;

  if (pathname === settingsBase) {
    title = copy.settings.title;
    backHref = base;
    backLabel = copy.common.back;
  } else if (pathname.startsWith(`${settingsBase}/`)) {
    const segment = pathname.slice(settingsBase.length + 1).split("/")[0] ?? "";
    title = sectionTitles[segment] ?? copy.settings.title;
    backHref = settingsBase;
    backLabel = copy.common.back;
  } else if (pathname === `${base}/poster`) {
    title = copy.settings.sections.poster;
    backHref = base;
    backLabel = copy.common.back;
  } else if (pathname === `${base}/new`) {
    title = copy.today.emptyPrimary;
    backHref = `${base}/scan`;
    backLabel = copy.common.aria.back;
  }

  const onSettings = pathname.startsWith(settingsBase);

  const rememberManual = () => {
    try {
      window.sessionStorage.setItem(LOCK_REASON_KEY, "manual");
    } catch {
      // sessionStorage can be unavailable; the server lock still runs.
    }
  };

  return (
    <NavBar
      title={title}
      backHref={backHref}
      backLabel={backLabel}
      actions={
        <>
          {onSettings ? null : (
            <Link
              href={settingsBase}
              aria-label={copy.common.aria.settings}
              className={navActionClass}
            >
              <Settings className="size-5" aria-hidden="true" strokeWidth={1.8} />
            </Link>
          )}
          <form action={lockAdminAction} onSubmit={rememberManual}>
            <button
              type="submit"
              aria-label={copy.common.aria.lock}
              className={navActionClass}
            >
              <Lock className="size-5" aria-hidden="true" strokeWidth={1.8} />
            </button>
          </form>
        </>
      }
    />
  );
}
