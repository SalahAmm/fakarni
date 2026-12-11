import type { Locale } from "@/lib/domain/locales";
import { formatTime } from "@/lib/domain/time";
import { createPromiseAction, type getPromiseOptions } from "@/lib/actions/promises";
import { getOwnerCopy } from "@/lib/i18n/owner";

type PromiseState = Awaited<ReturnType<typeof getPromiseOptions>>;

const optionOrder = ["today", "tomorrow", "flexible"] as const;

export function PromisePanel({
  locale,
  token,
  state,
  result,
}: {
  locale: Locale;
  token: string;
  state: PromiseState;
  result?: string;
}) {
  const copy = getOwnerCopy(locale);
  const promise = copy.promise;

  if (state.activePromise) {
    const active = state.activePromise;
    const flexible = active.slotAt === null;
    return (
      <section className="rounded-[4px] border border-tape/30 bg-card p-4">
        <div className="h-[3px] w-full bg-tape" />
        <p className="mt-3 text-[11px] font-semibold leading-4 text-muted-foreground">
          {promise.yourPromise}
        </p>
        {flexible ? (
          <p className="mt-1 text-[15px] font-semibold leading-6 text-foreground">
            {promise.flexibleConfirmed}
          </p>
        ) : (
          <>
            <p className="mt-1 text-[22px] font-semibold leading-7 tabular text-foreground">
              {promise.todayAt} {active.slotAt ? formatTime(active.slotAt, locale) : ""}
            </p>
            <p className="mt-1 text-[13px] leading-5 text-foreground/75">
              {promise.holdUntil} {formatTime(active.holdUntil, locale)}
            </p>
          </>
        )}
        <p className="mt-2 text-[12px] leading-5 text-muted-foreground">
          {promise.ownerWillCall}
        </p>
      </section>
    );
  }

  if (!state.enabled || state.options.length === 0) return null;

  const resultMessage = result
    ? promise.resultMessages[result] ?? null
    : null;

  return (
    <section className="rounded-[4px] border border-border bg-card p-4">
      <p className="text-[11px] font-semibold leading-4 text-muted-foreground">
        {promise.question}
      </p>
      <h2 className="mt-1 text-[20px] font-semibold leading-[30px] text-foreground">
        {promise.ask}
      </h2>
      {resultMessage ? (
        <p className="mt-2 border-s-2 border-stamp bg-stamp/5 px-2 py-1.5 text-[12px] leading-5 text-stamp" role="alert">
          {resultMessage}
        </p>
      ) : null}
      <form action={createPromiseAction} className="mt-3 space-y-2">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="token" value={token} />
        {optionOrder.map((kind) => {
          const option = state.options.find((item) => item.kind === kind);
          if (!option) return null;
          const label =
            kind === "today"
              ? promise.today
              : kind === "tomorrow"
                ? promise.tomorrow
                : promise.flexible;
          return (
            <button
              key={kind}
              type="submit"
              name="option"
              value={kind}
              className="flex min-h-14 w-full items-center justify-between gap-3 rounded-none border border-foreground/20 bg-background px-4 text-start text-[14px] font-semibold text-foreground active:bg-muted"
            >
              <span>{label}</span>
              {option.slotAt ? (
                <bdi className="text-[12px] font-medium text-muted-foreground">
                  {formatTime(option.slotAt, locale)}
                </bdi>
              ) : null}
            </button>
          );
        })}
      </form>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        {promise.oneTap}
      </p>
    </section>
  );
}
