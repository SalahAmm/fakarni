import { getShopCopy } from "@/lib/i18n/v2";
import { getShopLocale } from "@/lib/shop/locale";

/**
 * People loading skeleton: slow 3G shows skeletons, not an empty state
 * (D2 §15). Copy comes from the approved deck.
 */
export default async function PeopleLoading() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <p className="sr-only">{copy.people.loading}</p>
      <div className="h-8 w-32 animate-pulse rounded-[10px] bg-fill" />
      <div className="h-11 w-full animate-pulse rounded-[12px] bg-fill" />
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-9 w-24 shrink-0 animate-pulse rounded-full bg-fill" />
        ))}
      </div>
      <div className="overflow-hidden rounded-[20px] bg-card">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="flex min-h-16 items-center gap-3 border-b border-separator/70 px-4 py-2.5">
            <div className="size-10 shrink-0 animate-pulse rounded-full bg-fill" />
            <div className="flex-1 space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded bg-fill" />
              <div className="h-3 w-24 animate-pulse rounded bg-fill" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
