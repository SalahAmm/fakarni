"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Lock, Settings } from "lucide-react";

import { NavBar, navActionClass } from "@/components/system/nav-bar";
import { lockAdminAction } from "@/lib/actions/auth";
import type { Locale } from "@/lib/domain/locales";
import { getCopy, getShopCopy } from "@/lib/i18n/v2";

const LOCK_REASON_KEY = "fakarni_lock_reason";

type StaffRole = "owner" | "manager" | "counter";

/**
 * Owner sign plate. On a tab root it carries the shop name (the owner knows the
 * app, the plate is the sign over the counter); on a pushed screen it becomes a
 * back bar with the section title. Settings is owner-only; the lock affordance
 * never moves and every role keeps it.
 *
 * The tab bar only renders on the tab roots (`components/system/tab-bar`), so
 * every pushed screen below must return a way back here: either a named section
 * title or a back arrow on the shop plate when the page already prints its own
 * big title (onboarding, team, insights, the legacy queue). `/shop/visitors`
 * is the People alias and keeps the bar, so it needs no back bar.
 */
export function OwnerNav({
  locale,
  shopName,
  role,
}: {
  locale: Locale;
  shopName: string;
  role: StaffRole;
}) {
  const copy = getCopy(locale);
  const shop = getShopCopy(locale);
  const pathname = usePathname() || "";
  const base = "/shop";
  const settingsBase = `${base}/settings`;
  const messagesBase = `${base}/messages`;
  const templatesBase = `${messagesBase}/templates`;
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

  const pushed = (
    nextTitle: string,
    nextBack: string,
    nextBackLabel = copy.common.back,
  ) => {
    title = nextTitle;
    backHref = nextBack;
    backLabel = nextBackLabel;
  };

  /** Back bar over the shop plate; the page itself prints the title. */
  const pushedBack = (nextBack: string, nextBackLabel = copy.common.back) => {
    backHref = nextBack;
    backLabel = nextBackLabel;
  };

  if (pathname === settingsBase) {
    pushed(copy.settings.title, base);
  } else if (pathname.startsWith(`${settingsBase}/`)) {
    const segment = pathname.slice(settingsBase.length + 1).split("/")[0] ?? "";
    pushed(sectionTitles[segment] ?? copy.settings.title, settingsBase);
  } else if (pathname === `${base}/poster`) {
    pushed(copy.settings.sections.poster, base);
  } else if (pathname === `${base}/new`) {
    pushed(copy.today.emptyPrimary, `${base}/scan`, copy.common.aria.back);
  } else if (pathname === `${base}/onboarding`) {
    pushedBack(base);
  } else if (pathname === `${base}/team`) {
    pushedBack(`${base}/more`);
  } else if (pathname === `${base}/insights`) {
    pushedBack(`${base}/more`);
  } else if (pathname === `${base}/queue`) {
    pushedBack(base);
  } else if (pathname === `${messagesBase}/new`) {
    pushed(shop.messages.home.start, messagesBase);
  } else if (pathname === `${messagesBase}/manual`) {
    pushed(shop.messages.manual.title, messagesBase);
  } else if (pathname === `${messagesBase}/history`) {
    pushed(shop.messages.home.history, messagesBase);
  } else if (pathname === templatesBase) {
    pushed(shop.templates.title, messagesBase);
  } else if (pathname.startsWith(`${templatesBase}/`)) {
    pushed(shop.templates.detailTitle, templatesBase);
  } else if (pathname.startsWith(`${messagesBase}/`)) {
    pushed(shop.messages.live.title, messagesBase);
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
          {role === "owner" && !onSettings ? (
            <Link
              href={settingsBase}
              aria-label={copy.common.aria.settings}
              className={navActionClass}
            >
              <Settings className="size-5" aria-hidden="true" strokeWidth={1.8} />
            </Link>
          ) : null}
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
