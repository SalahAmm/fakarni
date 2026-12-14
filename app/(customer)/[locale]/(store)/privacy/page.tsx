import type { Metadata } from "next";
import Link from "next/link";
import { Shield } from "lucide-react";
import type { ReactNode } from "react";

import { NavBar } from "@/components/system/nav-bar";
import { logoutCustomerAction } from "@/lib/actions/claim";
import { readCustomerSession } from "@/lib/auth/session";
import { getPublicSettings } from "@/lib/db/queries/public";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { getCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).privacy.title,
    robots: { index: false, follow: false },
  };
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-[20px] bg-card p-4">
      <h2 className="text-headline font-semibold text-foreground">{title}</h2>
      <div className="mt-1 text-callout leading-6 text-muted-foreground">{children}</div>
    </section>
  );
}

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  const session = await readCustomerSession();
  const copy = getCopy(locale);
  const backHref = session
    ? `/${locale}/card/${session.cardToken}`
    : `/${locale}/claim`;
  const deleteHref = settings
    ? whatsappHref(settings.whatsappE164, copy.privacy.deleteMessage)
    : null;

  return (
    <div className="min-h-dvh bg-background">
      <NavBar
        title={copy.privacy.title}
        backHref={backHref}
        backLabel={copy.privacy.back}
      />
      <main className="screen space-y-3">
        <div className="flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
          <Shield className="size-6" aria-hidden="true" />
        </div>
        <p className="text-body text-foreground text-pretty">{copy.privacy.intro}</p>
        <p className="text-callout font-medium text-foreground">
          {copy.privacy.notTracking}
        </p>

        <Section title={copy.privacy.whyTitle}>
          <p>{copy.privacy.why}</p>
        </Section>
        <Section title={copy.privacy.whoTitle}>
          <p>{copy.privacy.who}</p>
        </Section>
        <Section title={copy.privacy.rightsTitle}>
          <p>{copy.privacy.rights}</p>
          {deleteHref ? (
            <a
              href={deleteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex text-body font-semibold text-brand"
            >
              {copy.privacy.deleteCta}
            </a>
          ) : null}
        </Section>

        {session ? (
          <Section title={copy.privacy.clearTitle}>
            <p>{copy.privacy.clearBody}</p>
            <form action={logoutCustomerAction} className="mt-3">
              <input type="hidden" name="locale" value={locale} />
              <button
                type="submit"
                className="inline-flex h-11 items-center justify-center rounded-[14px] bg-destructive/10 px-4 text-callout font-semibold text-destructive active:bg-destructive/20"
              >
                {copy.privacy.clearCta}
              </button>
            </form>
          </Section>
        ) : null}

        <p className="pt-2 text-center text-footnote text-muted-foreground">
          <Link href="/shop" className="font-medium text-muted-foreground underline underline-offset-2">
            {copy.privacy.ownerLink}
          </Link>
        </p>
      </main>
    </div>
  );
}
