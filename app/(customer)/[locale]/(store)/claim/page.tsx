import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { ClaimForm, type ClaimFormError } from "@/components/customer/claim-form";
import { ClaimFormLegacy } from "@/components/customer/claim-form-legacy";
import { NavBar } from "@/components/system/nav-bar";
import { getCustomerByToken } from "@/lib/db/queries/customers";
import { getPublicSettings } from "@/lib/db/queries/public";
import { readCustomerSession } from "@/lib/auth/session";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { whatsappHref } from "@/lib/domain/whatsapp";
import { readAttemptId, readClaimVariant } from "@/lib/funnel/context";
import { writeFunnelEvent } from "@/lib/funnel/track";
import { formatMinutes, getCopy } from "@/lib/i18n/v2";

import { ClaimSummary } from "./claim-summary";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return {
    title: getCopy(locale).claim.title,
    robots: { index: false, follow: false },
  };
}

type ClaimPageSearchParams = {
  src?: string;
  error?: string;
  phone?: string;
  retry?: string;
  reissue?: string;
};

function initialError(
  locale: Locale,
  search: ClaimPageSearchParams,
): ClaimFormError {
  const retryAfterSeconds = Number(search.retry);
  const fieldPhone = search.phone === "empty" ? "empty" : undefined;
  switch (search.error) {
    case "invalid_phone":
      return { error: "invalid_phone", phoneError: fieldPhone ?? "format" };
    case "rate_limited":
      return {
        error: "rate_limited",
        retryAfterSeconds:
          Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? retryAfterSeconds
            : 900,
      };
    case "gift_used":
      return { error: "gift_used" };
    case "claim_failed":
    case "invalid_claim":
      return { error: "claim_failed" };
    default:
      return {};
  }
}

/** Server-rendered banner text for variant A (no island to map the codes). */
function legacyBanner(
  locale: Locale,
  search: ClaimPageSearchParams,
): string | null {
  const copy = getCopy(locale).claim;
  switch (search.error) {
    case "invalid_phone":
      return search.phone === "empty" ? copy.errPhoneEmpty : copy.errPhone;
    case "rate_limited": {
      const seconds = Number(search.retry);
      const minutes = Math.max(
        1,
        Math.ceil((Number.isFinite(seconds) && seconds > 0 ? seconds : 900) / 60),
      );
      return copy.retryIn.replace("{minutes}", formatMinutes(locale, minutes));
    }
    case "gift_used":
      return copy.giftUsedNote;
    case "claim_failed":
    case "invalid_claim":
      return copy.errFailed;
    default:
      return null;
  }
}

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ClaimPageSearchParams>;
}) {
  const { locale: rawLocale } = await params;
  const search = await searchParams;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const settings = await getPublicSettings();
  if (!settings) redirect("/shop/setup");

  // Session redirect only when the pass can actually be opened. An expired or
  // used card must stay on /claim, otherwise the expired CTA loops (D1 §8).
  const session = await readCustomerSession();
  if (session) {
    const customer = await getCustomerByToken(session.cardToken);
    const active = customer?.vouchers.some((voucher) => voucher.state === "active");
    if (active) redirect(`/${locale}/card/${session.cardToken}`);
  }

  const copy = getCopy(locale);
  const shopName = settings.shopName[locale];
  const giftName = settings.giftName[locale];
  const source =
    search.src === "poster" || search.src === "counter" ? search.src : "qr";
  const [attemptId, variant] = await Promise.all([
    readAttemptId(),
    readClaimVariant(),
  ]);

  after(async () => {
    await writeFunnelEvent({
      type: "claim_view",
      props: { attemptId, locale, source, variant },
    });
  });

  const whatsappLink = whatsappHref(
    settings.whatsappE164,
    copy.pass.whatsappText.replace("{shop}", shopName),
  );
  const labels = {
    phone: copy.claim.phone,
    phonePlaceholder: copy.claim.phonePlaceholder,
    phoneHelp: copy.claim.phoneHelp,
    name: copy.claim.name,
    nameOptional: copy.claim.nameOptional,
    consent: copy.claim.consent,
    cta: copy.claim.cta,
    pending: copy.claim.pending,
    errPhoneEmpty: copy.claim.errPhoneEmpty,
    errPhoneFormat: copy.claim.errPhone,
    errFailed: copy.claim.errFailed,
    errOffline: copy.claim.errOffline,
    retryIn: copy.claim.retryIn,
    giftUsedNote: copy.claim.giftUsedNote,
    trustLine: copy.claim.trustLine,
    trustPrivacy: copy.claim.trustPrivacy,
    recover: copy.claim.recover,
    whatsappCta: copy.reminder.whatsappCta,
  };

  const header = (
    <>
      <p className="flex items-center justify-between gap-2 text-footnote font-semibold text-muted-foreground">
        <span className="min-w-0 truncate">{settings.address[locale]}</span>
        <span className="shrink-0 text-caption font-medium text-muted-foreground">
          {copy.claim.stepOne}
        </span>
      </p>
      <h1 className="mt-1 text-title-1 font-semibold text-foreground text-balance line-clamp-2">
        {copy.claim.h1}
      </h1>
      <p className="mt-1 text-footnote leading-5 text-muted-foreground text-pretty line-clamp-2">
        {copy.claim.sub}
      </p>
    </>
  );

  const details = (
    <details className="mt-3 rounded-[20px] bg-card px-4 py-3">
      <summary className="cursor-pointer text-footnote font-semibold text-foreground">
        {copy.claim.whatYouGet}
      </summary>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-footnote leading-5 text-muted-foreground">
        <li>{copy.claim.bullet1}</li>
        <li>{copy.claim.bullet2}</li>
        <li>{copy.claim.bullet3}</li>
      </ul>
      <p className="mt-2 text-caption leading-5 text-muted-foreground">
        {copy.claim.conditions}
      </p>
    </details>
  );

  const legalFooter = (
    <footer className="px-4 pb-8 pt-4">
      <p className="text-center text-caption text-muted-foreground">
        <Link href="#terms" prefetch={false} className="underline underline-offset-2">
          {copy.claim.termsLink}
        </Link>
        <span aria-hidden="true"> · </span>
        <Link
          href={`/${locale}/privacy`}
          prefetch={false}
          className="underline underline-offset-2"
        >
          {copy.claim.privacyLink}
        </Link>
      </p>
      <section
        id="terms"
        className="scroll-mt-20 text-caption leading-5 text-muted-foreground"
      >
        <p className="mb-1 text-footnote font-semibold text-foreground">
          {copy.claim.termsLink}
        </p>
        {copy.claim.conditions}
      </section>
    </footer>
  );

  const reissueNotice =
    search.reissue === "1" ? (
      <p className="mt-3 rounded-[14px] bg-warning-soft px-3.5 py-2.5 text-footnote font-medium text-warning">
        {copy.claim.reissueNotice}
      </p>
    ) : null;

  if (variant === "a") {
    // Variant A: the frozen v2 screen. Same copy and CTA, no island; values are
    // lost on error and the action redirects back here with `?error=`.
    return (
      <div className="min-h-dvh bg-background">
        <NavBar title={shopName} />
        <main className="screen">
          {header}
          {reissueNotice}
          <ClaimFormLegacy
            locale={locale}
            source={source}
            labels={{
              name: copy.claim.name,
              phone: copy.claim.phone,
              phonePlaceholder: copy.claim.phonePlaceholder,
              phoneHelp: copy.claim.phoneHelp,
              consent: copy.claim.consent,
              cta: copy.claim.cta,
              pending: copy.claim.pending,
              errPhone: copy.claim.errPhone,
              errPhoneEmpty: copy.claim.errPhoneEmpty,
            }}
            banner={legacyBanner(locale, search)}
          />
          <p className="mt-4 px-1 text-footnote text-muted-foreground">
            {copy.claim.trustLine}
          </p>
          <p className="px-1 text-footnote text-muted-foreground">
            {copy.claim.trustPrivacy}
          </p>
          <p className="mt-1 px-1 text-footnote">
            <Link
              href={`/${locale}/recover`}
              prefetch={false}
              className="font-semibold text-brand"
            >
              {copy.claim.recover}
            </Link>
          </p>
          {details}
          {legalFooter}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <NavBar title={shopName} />
      <main
        className="screen flex min-h-dvh flex-col"
        style={{ paddingBottom: 0 }}
      >
        {header}
        {reissueNotice}
        <ClaimSummary
          labels={{
            title: copy.claim.summaryTitle,
            price: copy.claim.summaryPrice,
            validityLabel: copy.claim.summaryValidityLabel,
            validity: copy.claim.summaryValidity,
          }}
          giftName={giftName}
          qrMessage={copy.pass.qrCaption}
        />
        <ClaimForm
          locale={locale}
          source={source === "poster" || source === "counter" ? source : "qr"}
          attemptId={attemptId}
          variant={variant}
          labels={labels}
          initialError={initialError(locale, search)}
          recoverHref={`/${locale}/recover`}
          whatsappHref={whatsappLink}
        >
          {details}
        </ClaimForm>
      </main>
      {legalFooter}
    </div>
  );
}
