import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { StaffJoinForm } from "@/components/owner/staff-join-form";
import { normalizeInviteCode } from "@/lib/auth/invites";
import { getInviteByCode } from "@/lib/auth/staff";
import { getSettingsRow } from "@/lib/db/queries/public";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rejoindre la boutique",
  robots: { index: false, follow: false },
};

/**
 * Invite claim (ADR 0010): the owner sends `/shop/join?code=…`; the invitee sees
 * the shop name and their role, then sets their own name and 6-digit PIN. No
 * email/OTP/SMS is involved. Expired, used and unknown codes all render a
 * "ask the owner for a new one" card — the invite is not enumerable beyond the
 * rate-limited join action.
 */
export default async function ShopJoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const settings = await getSettingsRow();
  if (!settings) redirect("/shop/setup");

  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const staffCopy = copy.staff;
  const shopName = locale === "ar" ? settings.shopNameAr : settings.shopNameFr;
  const { code: rawCode } = await searchParams;
  const code = normalizeInviteCode(rawCode);

  if (!code) {
    return <JoinErrorCard locale={locale} reason="expired" />;
  }

  const invite = await getInviteByCode(code);
  if (!invite.ok) {
    return (
      <JoinErrorCard
        locale={locale}
        reason={invite.reason === "used" ? "used" : "expired"}
      />
    );
  }

  return (
    <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4 py-6">
      <div className="w-full max-w-[420px] rounded-[4px] border border-border bg-card p-5">
        <p className="text-[11px] font-semibold leading-4 text-muted-foreground">
          {shopName}
        </p>
        <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">
          {staffCopy.join.title}
        </h1>
        <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
          {staffCopy.join.sub.replace("{shop}", shopName)}
        </p>
        <p className="mt-1 text-[13px] font-semibold leading-5 text-brand">
          {staffCopy.join.role.replace("{role}", copy.shop.role[invite.role])}
        </p>
        <div className="mt-5">
          <StaffJoinForm locale={locale} code={code} />
        </div>
      </div>
    </div>
  );
}

function JoinErrorCard({
  locale,
  reason,
}: {
  locale: "ar" | "fr";
  reason: "expired" | "used";
}) {
  const staffCopy = getShopCopy(locale).staff;
  return (
    <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4">
      <div className="w-full max-w-[420px] rounded-[4px] border border-border bg-card p-5">
        <h1 className="text-[20px] font-semibold leading-[28px] text-foreground">
          {staffCopy.join.title}
        </h1>
        <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
          {staffCopy.join[reason]}
        </p>
        <Link
          href="/shop/login"
          className="mt-5 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
        >
          {staffCopy.join.cta}
        </Link>
      </div>
    </div>
  );
}
