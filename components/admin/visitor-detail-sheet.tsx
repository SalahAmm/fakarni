import Link from "next/link";
import { ExternalLink, Gift, HandCoins, X } from "lucide-react";

import { SheetFocusGuard } from "@/components/admin/sheet-focus-guard";
import { TodayActions } from "@/components/admin/today-actions";
import { deleteCustomerAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate, formatDateTime, remainingHoursLabel } from "@/lib/domain/time";
import { getOwnerCopy } from "@/lib/i18n/owner";

export type VisitorSheetVoucher = {
  code: string;
  title: string;
  expiresAt: string;
  usedAt: string | null;
};

export type VisitorSheetData = {
  id: string;
  publicToken: string;
  name: string;
  phone: string;
  customerLocale: "ar" | "fr";
  stage: "visitor" | "buyer";
  createdAt: string;
  points: number;
  whatsappOptIn: boolean;
  vouchers: VisitorSheetVoucher[];
  outcomes: Array<{ kind: string; createdAt: string }>;
};

/**
 * Server-rendered visitor detail sheet (`?visitor=<id>`).
 *
 * It is a bottom sheet on mobile and a centered dialog from `sm` up. There is
 * deliberately no client JS: open/close is the URL, outcomes and deletion are
 * Server Action forms, so the sheet survives a hard refresh and is shareable
 * between the two counter phones.
 */
export function VisitorDetailSheet({
  locale,
  data,
  promise,
  closeHref,
  cardHref,
}: {
  locale: Locale;
  data: VisitorSheetData;
  promise: { label: string; slotAtLabel: string } | null;
  closeHref: string;
  cardHref: string;
}) {
  const copy = getOwnerCopy(locale);
  const t =
    locale === "ar"
      ? {
          dialog: "بطاقة الزائر",
          close: "إغلاق",
          registered: "مسجل",
          points: "نقطة",
          gift: "الهدية",
          noGift: "ما عندو هدية",
          active: "نشطة",
          used: "مستعملة",
          expired: "منتهية",
          promise: "الوعد",
          noPromise: "ما عندو وعد مبرمج",
          promiseSlot: "الساعة",
          outcomes: "السجل",
          noOutcomes: "ما كانش سجل بعد.",
          openCard: "افتح البطاقة",
          delete: "حذف الزائر",
          deleteWarning: "الحذف يخفي الزائر وبياناته من التطبيق. ما كانش رجوع.",
          deleteConfirm: "أكّد الحذف",
          deleteCta: "احذف نهائياً",
          since: "من",
        }
      : {
          dialog: "Fiche visiteur",
          close: "Fermer",
          registered: "Inscrit",
          points: "points",
          gift: "Cadeau",
          noGift: "Aucun cadeau",
          active: "Actif",
          used: "Utilisé",
          expired: "Expiré",
          promise: "Promesse",
          noPromise: "Aucune promesse prévue",
          promiseSlot: "à",
          outcomes: "Historique",
          noOutcomes: "Aucun historique.",
          openCard: "Ouvrir la carte",
          delete: "Supprimer le visiteur",
          deleteWarning: "La suppression retire ce visiteur et ses données de l’app. Sans retour.",
          deleteConfirm: "Confirmer la suppression",
          deleteCta: "Supprimer définitivement",
          since: "depuis",
        };

  const now = new Date();
  const activeVoucher =
    data.vouchers.find(
      (voucher) => !voucher.usedAt && new Date(voucher.expiresAt).getTime() > now.getTime(),
    ) ?? null;
  const displayVoucher = activeVoucher ?? data.vouchers[0] ?? null;
  const voucherState = displayVoucher
    ? displayVoucher.usedAt
      ? t.used
      : new Date(displayVoucher.expiresAt).getTime() <= now.getTime()
        ? t.expired
        : t.active
    : null;
  const expiresLabel = activeVoucher
    ? remainingHoursLabel(activeVoucher.expiresAt, locale)
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <Link
        href={closeHref}
        aria-label={t.close}
        className="absolute inset-0 bg-night/45"
        tabIndex={-1}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="owner-visitor-sheet-title"
        className="sheet-shadow relative z-10 flex max-h-[90dvh] w-full max-w-[480px] flex-col rounded-t-[26px] border border-border bg-card pt-3 text-foreground sm:max-h-[85dvh] sm:rounded-[26px]"
      >
        <SheetFocusGuard closeHref={closeHref} />
        <div
          className="grabber absolute start-1/2 top-1.5 -translate-x-1/2 rtl:translate-x-1/2 sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start gap-2 border-b border-foreground/15 px-4 pb-3 pt-1.5">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t.dialog}
            </p>
            <h2
              id="owner-visitor-sheet-title"
              className="mt-0.5 truncate text-[20px] font-semibold leading-7"
            >
              {data.name}
            </h2>
            <p className="text-[12px] leading-5 text-muted-foreground" dir="ltr">
              {formatAlgerianPhoneLocal(data.phone)}
            </p>
          </div>
          <Link
            href={closeHref}
            data-sheet-close=""
            aria-label={t.close}
            className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-foreground/70"
          >
            <X className="size-5" aria-hidden="true" strokeWidth={1.8} />
          </Link>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex h-7 items-center border border-foreground/20 bg-muted/60 px-2 text-[11px] font-semibold text-foreground/80">
              {data.stage === "buyer" ? copy.card.buyer : copy.card.visitor}
            </span>
            <span className="inline-flex h-7 items-center px-1 text-[11px] text-muted-foreground">
              {t.registered} {formatDate(data.createdAt, locale, { day: "numeric", month: "short" })}
            </span>
            {data.points > 0 ? (
              <span className="inline-flex h-7 items-center px-1 text-[11px] tabular text-muted-foreground">
                <bdi>{data.points}</bdi>&nbsp;{t.points}
              </span>
            ) : null}
          </div>

          <section className="border border-foreground/15 bg-background/40 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
              <HandCoins className="size-4 text-tape" aria-hidden="true" strokeWidth={1.8} />
              {t.promise}
            </p>
            {promise ? (
              <p className="mt-1.5 flex items-center justify-between gap-2 text-[13px] leading-5">
                <span className="font-semibold text-foreground">{promise.label}</span>
                <span className="tabular text-[12px] text-muted-foreground" dir="ltr">
                  {t.promiseSlot} {promise.slotAtLabel}
                </span>
              </p>
            ) : (
              <p className="mt-1.5 text-[12px] leading-5 text-muted-foreground">{t.noPromise}</p>
            )}
          </section>

          <section className="border border-foreground/15 bg-background/40 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
              <Gift className="size-4 text-brand" aria-hidden="true" strokeWidth={1.8} />
              {t.gift}
            </p>
            {displayVoucher ? (
              <>
                <div className="mt-1.5 flex items-start justify-between gap-2">
                  <p className="text-[14px] font-semibold leading-5 text-foreground">
                    {displayVoucher.title}
                  </p>
                  <span className="shrink-0 border border-foreground/20 px-1.5 py-0.5 text-[10px] font-semibold text-foreground/70">
                    {voucherState}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground" dir="ltr">
                  {displayVoucher.code}
                </p>
                {expiresLabel ? (
                  <p className="mt-1 text-[12px] leading-5 text-foreground/75">
                    {copy.card.expires} <bdi>{expiresLabel}</bdi>
                  </p>
                ) : null}
              </>
            ) : (
              <p className="mt-1.5 text-[12px] leading-5 text-muted-foreground">{t.noGift}</p>
            )}
          </section>

          <div>
            <TodayActions
              locale={locale}
              customerId={data.id}
              name={data.name}
              phone={data.phone}
              customerLocale={data.customerLocale}
              consent={data.whatsappOptIn}
              gift={displayVoucher?.title ?? null}
              expiresLabel={expiresLabel}
            />
            <a
              href={`${cardHref}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex h-11 items-center gap-1.5 border border-foreground/20 bg-card px-3 text-[12px] font-semibold text-foreground active:bg-muted"
            >
              <ExternalLink className="size-3.5" aria-hidden="true" strokeWidth={1.8} />
              {t.openCard}
            </a>
          </div>

          <section className="border-t border-foreground/15 pt-3">
            <h3 className="text-[12px] font-semibold text-foreground">{t.outcomes}</h3>
            {data.outcomes.length === 0 ? (
              <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t.noOutcomes}</p>
            ) : (
              <ul className="mt-1 divide-y divide-foreground/10">
                {data.outcomes.map((outcome, index) => (
                  <li
                    key={`${outcome.kind}-${outcome.createdAt}-${index}`}
                    className="flex items-center justify-between gap-2 py-1.5 text-[12px] leading-5"
                  >
                    <span className="font-medium text-foreground">
                      {outcomeLabel(outcome.kind, copy)}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatDateTime(outcome.createdAt, locale, {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hourCycle: "h23",
                        numberingSystem: "latn",
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <details className="border-t border-foreground/15 pt-2">
            <summary className="inline-flex h-11 cursor-pointer list-none items-center text-[12px] font-medium text-stamp">
              {t.delete}
            </summary>
            <div className="pb-1">
              <p className="text-[12px] leading-5 text-muted-foreground">{t.deleteWarning}</p>
              <form action={deleteCustomerAction} className="mt-2">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="customerId" value={data.id} />
                <button
                  type="submit"
                  className="inline-flex h-12 w-full items-center justify-center border border-stamp bg-stamp/5 px-3 text-[13px] font-semibold text-stamp active:bg-stamp/10"
                >
                  {t.deleteCta}
                </button>
              </form>
              <p className="mt-1 text-center text-[11px] text-muted-foreground">
                {t.deleteConfirm}
              </p>
            </div>
          </details>
        </div>
      </section>
    </div>
  );
}

function outcomeLabel(
  kind: string,
  copy: ReturnType<typeof getOwnerCopy>,
): string {
  const labels: Record<string, string> = {
    contacted: copy.scan.contacted,
    returned: copy.scan.returned,
    bought: copy.scan.bought,
    lost: copy.scan.lost,
    gift_used: copy.scan.useGift,
  };
  return labels[kind] ?? kind;
}
