import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { RecoverForm } from "@/components/store/recover-form";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getOwnerCopy } from "@/lib/i18n/owner";

export const metadata: Metadata = {
  title: "Carte VIP",
  robots: { index: false, follow: false },
};

export default async function RecoverPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const copy = getOwnerCopy(locale);
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  const session = await readCustomerSession();
  if (session) redirect(`/${locale}/card/${session.cardToken}`);

  return (
    <div className="space-y-4">
      <div className="rounded-[1.5rem] border border-border bg-card p-5 shadow-sm">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {settings.shopName[locale]}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-foreground">{copy.claim.recover}</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {locale === "ar"
            ? "اكتب رقم الهاتف اللي سجلت بيه ونرجعوك لبطاقتك."
            : "Saisissez le numéro utilisé pour retrouver votre carte."}
        </p>
        <div className="mt-5">
          <RecoverForm
            locale={locale}
            copy={{
              phone: copy.claim.phone,
              phonePlaceholder: "05 55 12 34 56",
              submit: copy.claim.recover,
              submitting: copy.common.loading,
              noCard: copy.errors.card_not_found,
              newCard: copy.claim.submit,
              claimHref: `/${locale}/claim`,
              errors: copy.errors as Record<string, string>,
            }}
          />
        </div>
        <p className="mt-4 text-center text-sm">
          <Link href={`/${locale}/claim`} className="font-semibold text-primary hover:underline">
            {copy.claim.submit}
          </Link>
        </p>
      </div>
    </div>
  );
}
