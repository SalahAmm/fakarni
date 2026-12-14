import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks } from "lucide-react";

import { buildWhatsappMessage, messageVariantLabel } from "@/components/owner/messages";
import { QueueFocus, type QueueFocusItem } from "@/components/owner/queue-focus";
import { buttonVariants } from "@/components/system/button";
import { EmptyState } from "@/components/system/empty-state";
import { PageTitle } from "@/components/system/stat-tile";
import { requireAdmin } from "@/lib/auth/guard";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatDate, formatTime, hoursBetween } from "@/lib/domain/time";
import { formatExpiry, formatHours, getCopy } from "@/lib/i18n/v2";

import {
  QUEUE_SEGMENTS,
  getQueueData,
  type QueueCard,
  type QueueSegment,
} from "./queue-data";

export const metadata: Metadata = { title: "Relances", robots: { index: false } };

function parseSegment(
  raw: string | undefined,
  counts: Record<QueueSegment, number>,
): QueueSegment {
  const explicit = QUEUE_SEGMENTS.find((segment) => segment === raw);
  if (explicit) return explicit;
  return QUEUE_SEGMENTS.find((segment) => counts[segment] > 0) ?? "expiring";
}

export default async function QueuePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ segment?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getCopy(locale);
  const settings = await requireAdmin(locale);
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;

  const { segment: rawSegment } = await searchParams;
  const data = await getQueueData(locale);
  const segment = parseSegment(rawSegment, data.counts);
  const cards: QueueCard[] = data.cards[segment];
  const now = new Date();

  const clock = (value: string) =>
    formatTime(value, locale, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  const shortDate = (value: string) =>
    formatDate(value, locale, { day: "numeric", month: "short" });

  const giftLine = (card: QueueCard): string | null => {
    const status = card.usedAt
      ? copy.sheet.giftUsed
      : card.expiresAt && hoursBetween(now, card.expiresAt) <= 0
        ? copy.sheet.giftExpired
        : card.expiresAt
          ? copy.sheet.giftRemaining.replace(
              "{hours}",
              formatHours(locale, Math.max(1, hoursBetween(now, card.expiresAt))),
            )
          : null;
    return [settings.giftNameAr && settings.giftNameFr
      ? locale === "ar"
        ? settings.giftNameAr
        : settings.giftNameFr
      : null, status].filter(Boolean).join(" · ") || null;
  };

  const reasonLine = (card: QueueCard): string => {
    if (card.kind === "expiring" && card.expiresAt) {
      return copy.today.reason.expiring.replace(
        "{hours}",
        formatHours(locale, Math.max(1, hoursBetween(now, card.expiresAt))),
      );
    }
    if (card.kind === "promise") {
      return card.promise?.slotAt
        ? copy.today.reason.promise.replace("{time}", clock(card.promise.slotAt))
        : copy.queue.promise;
    }
    if (card.kind === "reminder") {
      return card.expiresAt
        ? copy.today.reason.expiring.replace(
            "{hours}",
            formatHours(locale, Math.max(1, hoursBetween(now, card.expiresAt))),
          )
        : copy.queue.segment.reminders;
    }
    return copy.today.reason.notContacted;
  };

  const deadlineLine = (card: QueueCard): string | null => {
    const value =
      card.kind === "promise" ? card.promise?.slotAt : card.expiresAt;
    return value ? formatExpiry(locale, value, now) : null;
  };

  const items: QueueFocusItem[] = cards.map((card) => {
    const variant =
      card.kind === "expiring"
        ? ("reminder" as const)
        : card.kind === "promise"
          ? ("promise" as const)
          : ("followUp" as const);
    const message =
      card.kind === "reminder" && card.reminderBody
        ? card.reminderBody
        : buildWhatsappMessage({
            locale,
            variant,
            name: card.name,
            shopName,
            expiresAt: card.expiresAt,
            slotAt: card.promise?.slotAt ?? null,
            now,
          });

    return {
      key: card.outboxId ?? card.customerId,
      customerId: card.customerId,
      name: card.name,
      phone: formatAlgerianPhoneLocal(card.phone),
      kind: card.kind,
      reason: reasonLine(card),
      deadline: deadlineLine(card),
      lastContact: card.lastContactedAt
        ? `${shortDate(card.lastContactedAt)} · ${clock(card.lastContactedAt)}`
        : copy.queue.noContact,
      gift: giftLine(card),
      promise:
        card.promise?.slotAt && card.kind !== "promise"
          ? clock(card.promise.slotAt)
          : null,
      note: card.note,
      message,
      variantLabel: messageVariantLabel(locale, variant),
      whatsappOptIn: card.whatsappOptIn,
      reminderBody: card.reminderBody,
      outboxId: card.outboxId ?? null,
    };
  });

  const segmentCount = data.counts[segment];
  const everythingEmpty = QUEUE_SEGMENTS.every(
    (key) => data.counts[key] === 0,
  );

  const hrefFor = (key: QueueSegment) =>
    `/${locale}/admin/queue?segment=${key}`;

  return (
    <div className="space-y-3">
      <PageTitle
        title={copy.queue.title}
        subtitle={
          <>
            <span className="block">
              {copy.queue.count.replace("{n}", String(segmentCount))}
            </span>
            <span className="block text-caption text-muted-foreground">
              {copy.queue.hint}
            </span>
          </>
        }
      />

      <nav
        aria-label={copy.queue.title}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5"
      >
        {QUEUE_SEGMENTS.map((key) => {
          const active = key === segment;
          return (
            <Link
              key={key}
              href={hrefFor(key)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-footnote font-semibold ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-foreground/70 active:bg-overlay-press"
              }`}
            >
              {copy.queue.segment[key]}
              <span
                className={`num text-caption ${
                  active ? "text-primary-foreground/80" : "text-muted-foreground"
                }`}
              >
                {data.counts[key]}
              </span>
            </Link>
          );
        })}
      </nav>

      {items.length === 0 ? (
        <div className="rounded-[20px] bg-card">
          <EmptyState
            icon={<ListChecks aria-hidden="true" />}
            title={everythingEmpty ? copy.queue.done : copy.queue.empty}
            primary={
              <Link
                href={`/${locale}/admin`}
                className={buttonVariants({ variant: "secondary", size: "lg" })}
              >
                {copy.today.title}
              </Link>
            }
          />
        </div>
      ) : (
        <QueueFocus locale={locale} items={items} />
      )}
    </div>
  );
}
