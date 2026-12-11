import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Printer } from "lucide-react";

import { TodayActions } from "@/components/admin/today-actions";
import { requireAdmin } from "@/lib/auth/guard";
import { getTodayData } from "@/lib/db/queries/today";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate, remainingHoursLabel } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = { title: "Aujourd’hui", robots: { index: false } };

export default async function TodayPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  await requireAdmin(locale);
  const data = await getTodayData();
  const today = formatDate(new Date(), locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    numberingSystem: "latn",
  });

  const counters = [
    { value: data.capturedToday, label: locale === "ar" ? "زوار جدد" : "Nouveaux" },
    { value: data.expiringSoon, label: locale === "ar" ? "ينتهي اليوم" : "Expirent" },
    { value: data.openVisitors, label: locale === "ar" ? "بلا متابعة" : "À suivre" },
  ];

  return (
    <div className="space-y-0">
      <div className="flex items-start justify-between gap-3 pb-3">
        <div>
          <h1 className="text-[20px] font-semibold leading-[30px] text-foreground">{copy.today.title}</h1>
          <p className="text-[12px] leading-5 text-muted-foreground">{today}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href={`/${locale}/admin/poster`}
            aria-label={copy.today.print}
            className="inline-flex size-11 items-center justify-center text-foreground/70 active:bg-muted"
          >
            <Printer className="size-5" aria-hidden="true" strokeWidth={1.7} />
          </Link>
          <Link
            href={`/${locale}/admin/new`}
            className="inline-flex h-11 items-center gap-1.5 rounded-none bg-tape px-3 text-[13px] font-semibold text-primary-foreground active:bg-tape/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            {locale === "ar" ? "زائر جديد" : "Visiteur"}
          </Link>
        </div>
      </div>

      <section className="grid grid-cols-3 border-y border-foreground/15 bg-card">
        {counters.map((counter, index) => (
          <div
            key={counter.label}
            className={`px-3 py-3 text-center ${index > 0 ? "border-s border-foreground/15" : ""}`}
          >
            <p className="text-[28px] font-semibold leading-8 tabular text-foreground">
              <bdi>{counter.value}</bdi>
            </p>
            <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{counter.label}</p>
          </div>
        ))}
      </section>

      <div className="h-px w-full bg-rail/50" />

      <section>
        {data.rows.length === 0 ? (
          <div className="py-10 text-center">
            <p className="mx-auto max-w-xs text-[13px] leading-5 text-muted-foreground">
              {copy.today.empty}
            </p>
            <Link href={`/${locale}/admin/new`} className="mt-3 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground">
              {locale === "ar" ? "سجّل أول زائر" : "Enregistrer un visiteur"}
            </Link>
          </div>
        ) : (
          <div>
            {data.rows.map((row) => {
              const voucherTitle = locale === "ar" ? row.voucherTitleAr : row.voucherTitleFr;
              const expiresLabel = row.expiresAt ? remainingHoursLabel(row.expiresAt, locale) : null;
              const urgent = row.urgent;
              const stripe = row.usedAt ? "bg-muted-foreground/30" : urgent ? "bg-stamp" : "bg-night";
              return (
                <article key={row.customerId} className="border-b border-foreground/15">
                  <div className="flex gap-2.5 py-3">
                    <span className={`w-1 shrink-0 self-stretch ${stripe}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[16px] font-semibold leading-6 text-foreground">{row.name}</p>
                          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground" dir="ltr">{formatAlgerianPhoneLocal(row.phone)}</p>
                          <p className="mt-1 text-[12px] leading-5 text-foreground/75">
                            {voucherTitle ?? copy.today.noVoucher}
                            {expiresLabel ? ` · ${copy.card.expires} ${expiresLabel}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] leading-4 text-muted-foreground">
                          {row.usedAt ? copy.today.giftUsed : copy.today.open}
                        </span>
                      </div>
                      <TodayActions
                        locale={locale}
                        customerId={row.customerId}
                        name={row.name}
                        phone={row.phone}
                        customerLocale={row.locale}
                        consent={row.whatsappOptIn}
                        gift={voucherTitle}
                        expiresLabel={expiresLabel}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="border-t border-rail/40 pt-4">
        <p className="text-[13px] leading-5 text-muted-foreground">
          {data.completed30 < 10 ? (
            locale === "ar" ? (
              <>نجمعو — باقي <bdi>{10 - data.completed30}</bdi> زائر</>
            ) : (
              <>En collecte — encore <bdi>{10 - data.completed30}</bdi> visiteurs</>
            )
          ) : (
            locale === "ar" ? (
              <>آخر 30 زائر مكملين: <bdi>{data.returned30}</bdi> رجعو (<bdi>{data.returnRate}%</bdi>)</>
            ) : (
              <>30 derniers visiteurs (48 h écoulées) : <bdi>{data.returned30}</bdi> retours (<bdi>{data.returnRate} %</bdi>)</>
            )
          )}
        </p>
        <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground/80">
          {locale === "ar"
            ? `منهم ${data.giftUsed30} خذاو الهدية · ${data.returnedToday} رجعو اليوم`
            : `dont ${data.giftUsed30} cadeaux utilisés · ${data.returnedToday} retours aujourd’hui`}
        </p>
      </footer>
    </div>
  );
}
