"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ListChecks } from "lucide-react";

import { ReminderTask } from "@/components/owner/reminder-task";
import { WhatsappConfirm } from "@/components/owner/whatsapp-confirm";
import { EmptyState } from "@/components/system/empty-state";
import type { Locale } from "@/lib/domain/locales";
import { getCopy } from "@/lib/i18n/v2";

export type QueueFocusItem = {
  key: string;
  customerId: string;
  name: string;
  phone: string;
  kind: "expiring" | "notContacted" | "promise" | "reminder";
  reason: string;
  deadline: string | null;
  lastContact: string;
  gift: string | null;
  promise: string | null;
  note: string | null;
  message: string;
  variantLabel: string;
  whatsappOptIn: boolean;
  reminderBody: string | null;
  outboxId: string | null;
};

/**
 * Focus mode: one card at a time, «التالي» to skip, and moving on by itself
 * once the owner confirms a message. A handled card is tracked by key rather
 * than by index, so the server refresh that removes it from the segment can
 * never make the next customer be skipped.
 */
export function QueueFocus({
  locale,
  items,
}: {
  locale: Locale;
  items: QueueFocusItem[];
}) {
  const copy = getCopy(locale);
  const router = useRouter();
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const [, startTransition] = useTransition();
  const remaining = items.filter((item) => !handled.has(item.key));
  const current = remaining[0];

  const advance = () => {
    if (!current) return;
    setHandled((previous) => {
      const next = new Set(previous);
      next.add(current.key);
      return next;
    });
  };

  if (!current) {
    return (
      <div className="rounded-[20px] bg-card">
        <EmptyState
          icon={<ListChecks aria-hidden="true" />}
          title={copy.queue.done}
          primary={
            <button
              type="button"
              onClick={() => startTransition(() => router.refresh())}
              className="inline-flex h-14 w-full items-center justify-center rounded-[14px] bg-primary text-body font-semibold text-primary-foreground active:bg-primary-pressed"
            >
              {copy.common.retry}
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <section className="rounded-[20px] bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-caption font-medium text-muted-foreground">
              {copy.queue.why}
            </p>
            <p className="mt-0.5 text-callout font-semibold text-brand">
              {current.reason}
            </p>
            {current.deadline ? (
              <p className="mt-0.5 text-footnote text-muted-foreground">
                {current.deadline}
              </p>
            ) : null}
          </div>
          <span className="num shrink-0 text-footnote font-medium text-muted-foreground">
            <bdi>
              {items.length - remaining.length + 1} / {items.length}
            </bdi>
          </span>
        </div>

        <h2 className="mt-2 truncate text-title-2 font-semibold text-foreground">
          {current.name}
        </h2>
        <p className="mt-0.5 text-footnote text-muted-foreground" dir="ltr">
          {current.phone}
        </p>

        <dl className="mt-3 space-y-1.5 border-t border-separator/70 pt-3">
          {current.gift ? (
            <Row label={copy.queue.gift} value={current.gift} />
          ) : null}
          {current.promise ? (
            <Row label={copy.queue.promise} value={current.promise} />
          ) : null}
          {current.lastContact !== copy.queue.noContact ? (
            <Row label={copy.queue.lastContact} value={current.lastContact} />
          ) : null}
          {current.note ? (
            <Row label={copy.queue.note} value={current.note} truncate />
          ) : null}
        </dl>

        <div className="mt-3">
          {current.kind === "reminder" && current.outboxId ? (
            <ReminderTask
              key={current.key}
              locale={locale}
              outboxId={current.outboxId}
              name={current.name}
              phone={current.phone}
              bodyText={current.reminderBody}
              onConfirmed={advance}
            />
          ) : (
            <WhatsappConfirm
              key={current.key}
              locale={locale}
              customerId={current.customerId}
              name={current.name}
              phone={current.phone}
              whatsappOptIn={current.whatsappOptIn}
              message={current.message}
              variantLabel={current.variantLabel}
              onRecorded={advance}
            />
          )}
        </div>

        <button
          type="button"
          onClick={advance}
          className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-[12px] text-footnote font-semibold text-muted-foreground active:bg-overlay-press"
        >
          {copy.queue.next}
        </button>
      </section>
    </div>
  );
}

function Row({
  label,
  value,
  truncate = false,
}: {
  label: string;
  value: string;
  truncate?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-footnote text-muted-foreground">{label}</dt>
      <dd
        className={`min-w-0 text-end text-footnote font-medium text-foreground ${
          truncate ? "truncate" : ""
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
