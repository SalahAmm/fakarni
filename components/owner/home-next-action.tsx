"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { MessageCircle, PenLine } from "lucide-react";

import { OutcomeGrid } from "@/components/owner/outcome-grid";
import { Num } from "@/components/system/num";
import { Sheet } from "@/components/system/sheet";
import { buttonVariants } from "@/components/system/button";
import { markOutcomeAction } from "@/lib/actions/outcomes";
import type { Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getShopCopy } from "@/lib/i18n/v2";

export type HomeActionCard = {
  customerId: string;
  /** Display label; already falls back to «زائر» for a nameless claim. */
  name: string;
  phoneE164: string;
  phoneLocal: string;
  whatsappOptIn: boolean;
  reason: string;
  message: string;
  giftLine: string | null;
  giftActive: boolean;
};

const SNOOZE_KEY = "fakarni_home_snoozed_v1";
/** «التالي» hides one person for two hours, per D2 §3. */
const SNOOZE_MS = 2 * 60 * 60 * 1000;

type SnoozeMap = Record<string, number>;

/*
 * A tiny sessionStorage-backed external store.
 *
 * Reading it through `useSyncExternalStore` keeps the first render identical to
 * the server HTML (nothing is snoozed there) and makes the 2 h snooze survive a
 * reload without a state-syncing effect.
 */
const EMPTY_SNOOZES: SnoozeMap = {};
const listeners = new Set<() => void>();
let cachedSnoozes: SnoozeMap | null = null;

function readSnoozes(): SnoozeMap {
  if (cachedSnoozes) return cachedSnoozes;
  if (typeof window === "undefined") return EMPTY_SNOOZES;
  let live: SnoozeMap = {};
  try {
    const raw = window.sessionStorage.getItem(SNOOZE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SnoozeMap;
      const now = Date.now();
      for (const [customerId, until] of Object.entries(parsed)) {
        if (typeof until === "number" && until > now) live[customerId] = until;
      }
    }
  } catch {
    live = {};
  }
  cachedSnoozes = live;
  return live;
}

function subscribeSnoozes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function serverSnoozes(): SnoozeMap {
  return EMPTY_SNOOZES;
}

function snoozeCustomer(customerId: string): void {
  const next = { ...readSnoozes(), [customerId]: Date.now() + SNOOZE_MS };
  cachedSnoozes = next;
  try {
    window.sessionStorage.setItem(SNOOZE_KEY, JSON.stringify(next));
  } catch {
    // sessionStorage can be unavailable (private mode); the store still works.
  }
  for (const listener of listeners) listener();
}

/**
 * The single next action (D2 §3).
 *
 * The server already ranked the candidates; this island only handles the 2-hour
 * snooze (sessionStorage, no server write), the WhatsApp handoff with its honest
 * confirmation, and the record sheet. An outcome triggers a server refresh, so
 * the next ranked customer appears without a page reload.
 */
export function HomeNextAction({
  locale,
  cards,
}: {
  locale: Locale;
  cards: HomeActionCard[];
}) {
  const copy = getShopCopy(locale);
  const snoozes = useSyncExternalStore(subscribeSnoozes, readSnoozes, serverSnoozes);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [handoff, setHandoff] = useState<{ customerId: string; url: string } | null>(null);
  const [recordFor, setRecordFor] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const active =
    cards.find(
      (card) => !snoozes[card.customerId] && !dismissed.includes(card.customerId),
    ) ?? null;

  const advance = (customerId: string) => {
    setDismissed((current) =>
      current.includes(customerId) ? current : [...current, customerId],
    );
  };

  if (!active) {
    return (
      <section role="status" className="rounded-[20px] bg-card px-4 py-6 text-center">
        <p className="text-headline font-semibold text-foreground">{copy.today.allDone}</p>
        <p className="mt-1 text-callout text-muted-foreground">{copy.today.allDoneHint}</p>
        <Link
          href="/shop/visitors"
          className={`${buttonVariants({ variant: "secondary" })} mt-4`}
        >
          {copy.today.emptyPeople}
        </Link>
      </section>
    );
  }

  const handoffOpen = handoff?.customerId === active.customerId;
  const recordOpen = recordFor === active.customerId;

  const openWhatsapp = () => {
    const url = whatsappHref(active.phoneE164, active.message);
    setHandoff({ customerId: active.customerId, url });
    // The in-app confirmation stays visible even if the popup was blocked, so
    // leaving the app never loses the handoff.
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const confirmSent = () => {
    const customerId = active.customerId;
    startTransition(async () => {
      const data = new FormData();
      data.set("locale", locale);
      data.set("customerId", customerId);
      data.set("kind", "contacted");
      await markOutcomeAction(data);
      advance(customerId);
      setHandoff(null);
      setStatus(copy.messages.manual.done);
    });
  };

  const snooze = () => {
    snoozeCustomer(active.customerId);
    setHandoff(null);
    setStatus(copy.today.snoozed);
  };

  const ariaLabel = copy.today.next.aria
    .replace("{name}", active.name)
    .replace("{reason}", active.reason)
    .replace(
      "{verb}",
      active.whatsappOptIn ? copy.today.verb.whatsapp : copy.today.verb.record,
    );

  return (
    <>
      <section
        aria-label={ariaLabel}
        className="rounded-[20px] bg-card p-4 shadow-[0_1px_0_var(--separator)]"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-semibold tracking-wide text-muted-foreground uppercase">
            {copy.today.nextLabel}
          </p>
          {/*
            One name, not two: the customer name is the heading below, so the
            chip carries only the reason sentence. The full `{name}: {reason}`
            sentence stays in the card's accessible name (`ariaLabel`).
          */}
          <span className="inline-flex max-w-[65%] items-center truncate rounded-full bg-brand-soft px-2.5 py-1 text-caption font-semibold text-brand-soft-foreground">
            {active.reason}
          </span>
        </div>
        <h2 className="mt-2 line-clamp-2 text-title-2 font-semibold text-foreground">
          {active.name}
        </h2>
        <p className="mt-0.5 text-footnote text-muted-foreground">
          <Num>{active.phoneLocal}</Num>
        </p>
        {active.giftLine ? (
          <p className="mt-1 line-clamp-2 text-callout text-muted-foreground">
            {active.giftLine}
          </p>
        ) : null}

        {handoffOpen ? (
          <div className="mt-3 rounded-[14px] bg-fill p-3">
            <p className="text-callout font-medium text-foreground">
              {copy.messages.manual.confirmQuestion.replace("{name}", active.name)}
            </p>
            <p className="mt-0.5 text-caption text-muted-foreground">
              {copy.messages.manual.confirmHint}
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={confirmSent}
                disabled={pending}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
              >
                {copy.messages.manual.confirmYes}
              </button>
              <button
                type="button"
                onClick={() => setHandoff(null)}
                disabled={pending}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-[10px] bg-card text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
              >
                {copy.messages.manual.confirmNo}
              </button>
            </div>
            <a
              href={handoff.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center text-footnote font-semibold text-brand"
            >
              {copy.messages.manual.open}
            </a>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-stretch gap-2">
            {active.whatsappOptIn ? (
              <button
                type="button"
                onClick={openWhatsapp}
                className="inline-flex h-14 min-w-0 grow shrink basis-40 items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
              >
                <MessageCircle className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.9} />
                <span className="text-balance">{copy.today.verb.whatsapp}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRecordFor(active.customerId)}
                className="inline-flex h-14 min-w-0 grow shrink basis-40 items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
              >
                <PenLine className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.8} />
                <span className="text-balance">{copy.today.verb.record}</span>
              </button>
            )}
            {active.whatsappOptIn ? (
              <button
                type="button"
                onClick={() => setRecordFor(active.customerId)}
                className="inline-flex h-14 shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-separator bg-card px-3 text-footnote font-semibold text-foreground active:bg-overlay-press"
              >
                <PenLine className="size-4" aria-hidden="true" strokeWidth={1.8} />
                {copy.today.verb.record}
              </button>
            ) : null}
          </div>
        )}

        <button
          type="button"
          onClick={snooze}
          aria-label={copy.today.action.snoozeAria}
          className="mt-2 inline-flex min-h-11 items-center text-footnote font-semibold text-muted-foreground active:bg-overlay-press"
        >
          {copy.today.action.snooze}
        </button>
      </section>

      {status ? (
        <p role="status" className="px-1 text-footnote text-muted-foreground">
          {status}
        </p>
      ) : null}

      <Sheet
        open={recordOpen}
        onOpenChange={(open) => setRecordFor(open ? active.customerId : null)}
        title={active.name}
        description={active.phoneLocal}
        footer={
          <button
            type="button"
            onClick={() => setRecordFor(null)}
            className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
          >
            {copy.shop.scan.close}
          </button>
        }
      >
        <OutcomeGrid
          locale={locale}
          customerId={active.customerId}
          name={active.name}
          giftActive={active.giftActive}
          onRecorded={() => {
            advance(active.customerId);
            setRecordFor(null);
            setStatus(copy.messages.manual.done);
          }}
        />
      </Sheet>
    </>
  );
}
