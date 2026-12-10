import type { Metadata } from "next";
import Link from "next/link";

import { FollowUpButton } from "@/components/admin/follow-up-button";
import { requireAdmin } from "@/lib/auth/guard";
import { getFollowUpItems } from "@/lib/db/queries/followups";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDateTime } from "@/lib/domain/time";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "File de suivi", robots: { index: false } };

const REASON_KEY: Record<string, string> = {
  nudge: "nudge",
  expiry: "expiry",
  birthday: "birthday",
  care: "care",
  referral: "referral",
};

export default async function FollowUpsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const items = await getFollowUpItems();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {dict.admin.followups.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{dict.admin.followups.subtitle}</p>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          {dict.admin.followups.empty}
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const reasonKey = REASON_KEY[item.kind] ?? "nudge";
            const reason = (dict.admin.followups.reasons as Record<string, string>)[reasonKey] ?? item.kind;
            return (
              <div key={item.notificationId} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/${locale}/admin/customers/${item.customerId}`}
                        className="text-sm font-bold text-foreground hover:underline"
                      >
                        {item.name}
                      </Link>
                      <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">
                        {reason}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.body}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {dict.admin.followups.reason}: {reason} · {formatDateTime(item.createdAt, locale, { dateStyle: "short" })}
                      {item.lastOutreachAt ? ` · ${dict.admin.followups.lastOutreach}: ${formatDateTime(item.lastOutreachAt, locale, { dateStyle: "short" })}` : ""}
                    </p>
                  </div>
                  <FollowUpButton
                    locale={locale}
                    customerId={item.customerId}
                    notificationId={item.notificationId}
                    message={item.body}
                    href={whatsappHref(item.phone, item.body)}
                    label={dict.admin.followups.sendWhatsapp}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
