import type { Metadata } from "next";

import { GiftSettingsForm } from "@/components/owner/gift-settings-form";
import { requireStaffPage } from "@/lib/auth/guard";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

/** Gift & claim section (D2 §7): AR/FR copy, live claim preview, public-change confirm. */
export default async function SettingsGiftPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const settings = await requireStaffPage("owner").then((context) => context.settings);

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.gift}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.hub.giftHint}
      </p>
      <section className="rounded-[20px] bg-card px-4 py-4">
        <GiftSettingsForm
          locale={locale}
          values={{
            giftNameAr: settings.giftNameAr,
            giftNameFr: settings.giftNameFr,
            offerTitleAr: settings.offerTitleAr,
            offerTitleFr: settings.offerTitleFr,
            offerSubtitleAr: settings.offerSubtitleAr,
            offerSubtitleFr: settings.offerSubtitleFr,
            offerTermsAr: settings.offerTermsAr,
            offerTermsFr: settings.offerTermsFr,
          }}
        />
      </section>
    </div>
  );
}
