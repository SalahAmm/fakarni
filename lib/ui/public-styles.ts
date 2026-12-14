/**
 * Pocket («الجيب») surface primitives — the only classes customer/owner forms
 * should compose. Filled rounded inputs, pill CTAs, grouped cards.
 * Heights: 56px fields, 56/64px primary actions (native touch floor).
 */
export const publicInputClass =
  "h-14 w-full rounded-[14px] border border-input/40 bg-muted px-4 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/25 disabled:opacity-60";

export const publicLabelClass = "mb-1.5 block text-[13px] font-semibold leading-5 text-foreground";

export const publicHelpClass = "mt-1.5 text-[12px] leading-5 text-muted-foreground";

export const publicPrimaryButtonClass =
  "pressable inline-flex h-14 w-full items-center justify-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:bg-primary/80 disabled:pointer-events-none disabled:opacity-60";

export const publicSecondaryButtonClass =
  "pressable inline-flex h-12 items-center justify-center rounded-full border border-border bg-card px-5 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted active:bg-muted disabled:pointer-events-none disabled:opacity-60";

export const publicErrorClass =
  "rounded-[14px] border border-stamp/30 bg-stamp/5 px-3.5 py-2.5 text-[13px] leading-5 text-stamp";

export const publicCardClass = "rounded-[20px] border border-border bg-card p-5 sheet-shadow";
