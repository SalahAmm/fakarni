import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { RecoverForm } from "@/components/store/recover-form";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { getDictionary } from "@/lib/i18n";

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
  const dict = getDictionary(locale);
  const settings = await getPublicSettings();
  if (!settings) redirect(`/${locale}/setup`);

  const session = await readCustomerSession();
  if (session) {
    redirect(`/${locale}/card/${session.cardToken}`);
  }

  return (
    <div className="container-page py-10 sm:py-16">
      <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
          {dict.brand.name}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground">
          {dict.recover.title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{dict.recover.subtitle}</p>
        <div className="mt-6">
          <RecoverForm
            locale={locale}
            copy={{
              phone: dict.claim.phone,
              phonePlaceholder: dict.claim.phonePlaceholder,
              submit: dict.recover.submit,
              submitting: dict.recover.submitting,
              noCard: dict.recover.noCard,
              newCard: dict.recover.newCard,
              claimHref: `/${locale}/claim`,
              errors: dict.errors,
            }}
          />
        </div>
        <p className="mt-5 text-center text-sm text-muted-foreground">
          <Link href={`/${locale}/claim`} className="font-semibold text-brand hover:underline">
            {dict.claim.submit}
          </Link>
        </p>
      </div>
    </div>
  );
}
