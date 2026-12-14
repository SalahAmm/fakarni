import type { Metadata } from "next";

import { SettingsSectionForm } from "@/components/owner/settings-form";
import { saveShopSettingsAction } from "@/lib/actions/settings";
import { requireStaffPage } from "@/lib/auth/guard";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const metadata: Metadata = { robots: { index: false } };

/** Shop section (D2 §7): name, address, phone, WhatsApp, map; one save. */
export default async function SettingsShopPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const settings = await requireStaffPage("owner").then((context) => context.settings);

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{copy.settings.hub.shop}</h1>
      <p className="px-1 pt-1 text-footnote text-muted-foreground">
        {copy.settings.shop.hint}
      </p>
      <section className="rounded-[20px] bg-card px-4 py-4">
        <SettingsSectionForm
          locale={locale}
          idPrefix="settings-shop"
          action={saveShopSettingsAction}
          fields={[
            {
              name: "shopNameAr",
              label: copy.settings.shop.name,
              value: settings.shopNameAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "shopNameFr",
              label: copy.settings.shop.name,
              value: settings.shopNameFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "addressAr",
              label: copy.settings.shop.address,
              value: settings.addressAr,
              dir: "rtl",
              lang: "AR",
            },
            {
              name: "addressFr",
              label: copy.settings.shop.address,
              value: settings.addressFr,
              dir: "ltr",
              lang: "FR",
            },
            {
              name: "phone",
              label: copy.settings.shop.phone,
              value: formatAlgerianPhoneLocal(settings.phoneE164),
              type: "tel",
              dir: "ltr",
              inputMode: "tel",
            },
            {
              name: "whatsapp",
              label: copy.settings.shop.whatsapp,
              value: formatAlgerianPhoneLocal(settings.whatsappE164),
              type: "tel",
              dir: "ltr",
              inputMode: "tel",
            },
            {
              name: "mapUrl",
              label: copy.settings.shop.map,
              value: settings.mapUrl ?? "",
              dir: "ltr",
              inputMode: "url",
            },
          ]}
        />
      </section>
    </div>
  );
}
