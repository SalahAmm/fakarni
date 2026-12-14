import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  BarChart3,
  ChevronLeft,
  Download,
  Globe2,
  HelpCircle,
  Lock,
  Plus,
  Printer,
  Settings,
  Smartphone,
  Users,
} from "lucide-react";

import packageJson from "@/package.json";
import { lockAdminAction } from "@/lib/actions/auth";
import { requireStaffPage } from "@/lib/auth/guard";
import { isStaffRole } from "@/lib/auth/roles";
import { getShopLocale } from "@/lib/shop/locale";
import { getShopCopy } from "@/lib/i18n/v2";

import { setShopLanguageAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "المزيد", robots: { index: false } };

function Row({
  icon,
  label,
  hint,
  href,
  disabled,
  last = false,
}: {
  icon: ReactNode;
  label: string;
  hint: string;
  href?: string;
  disabled?: string;
  last?: boolean;
}) {
  const inner = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-fill text-foreground/70">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-callout font-medium text-foreground">{label}</span>
        <span className="block text-caption text-muted-foreground">
          {disabled ?? hint}
        </span>
      </span>
      {href && !disabled ? (
        <ChevronLeft
          className="size-4 shrink-0 text-muted-foreground/70 rotate-180 rtl:rotate-0"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  if (href && !disabled) {
    return (
      <li>
        <Link
          href={href}
          className={`flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-overlay-press ${
            last ? "" : "border-b border-separator/70"
          }`}
        >
          {inner}
        </Link>
      </li>
    );
  }
  return (
    <li
      aria-disabled="true"
      className={`flex min-h-14 items-center gap-3 px-4 py-2.5 ${
        last ? "" : "border-b border-separator/70"
      } ${disabled ? "opacity-70" : ""}`}
    >
      {inner}
    </li>
  );
}

/**
 * More — the role-filtered secondary menu (D2 §7).
 *
 * Counter sees language, lock and install; manager adds Poster/New/Help;
 * owner adds Insights, Settings, Team and the CSV export. Disabled rows name the
 * reason (a missing Insights route included) instead of linking into a 404.
 */
export default async function MorePage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const context = await requireStaffPage("counter");
  const role = isStaffRole(context.staff.role) ? context.staff.role : "counter";
  const isOwner = role === "owner";
  const isManager = role === "manager" || isOwner;

  return (
    <div className="space-y-3">
      <header className="space-y-1 px-1 pt-1 pb-2">
        <h1 className="text-title-1 font-semibold text-foreground">{copy.shop.more.title}</h1>
        <p className="text-footnote text-muted-foreground">
          {context.staff.name} · {copy.shop.role[role]}
        </p>
      </header>

      <section className="overflow-hidden rounded-[20px] bg-card">
        <ul>
          {/* `/shop/insights` is E7's read-only numbers screen (owner/manager). */}
          <Row
            icon={<BarChart3 className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.insights}
            hint={copy.shop.more.insightsHint}
            href={isManager ? "/shop/insights" : undefined}
            disabled={isManager ? undefined : copy.flags.managerOnly}
          />
          <Row
            icon={<Settings className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.settings}
            hint={copy.shop.more.settingsHint}
            href={isOwner ? "/shop/settings" : undefined}
            disabled={isOwner ? undefined : copy.flags.ownerOnly}
          />
          <Row
            icon={<Users className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.team}
            hint={copy.shop.more.teamHint}
            href={isOwner ? "/shop/team" : undefined}
            disabled={isOwner ? undefined : copy.flags.ownerOnly}
          />
          <Row
            icon={<Printer className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.poster}
            hint={copy.shop.more.posterHint}
            href={isManager ? "/shop/poster" : undefined}
            disabled={isManager ? undefined : copy.flags.managerOnly}
          />
          <Row
            icon={<Plus className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.newVisitor}
            hint={copy.shop.more.newVisitorHint}
            href={isManager ? "/shop/new" : undefined}
            disabled={isManager ? undefined : copy.flags.managerOnly}
          />
          {isOwner ? (
            <Row
              icon={<Download className="size-5" aria-hidden="true" strokeWidth={1.8} />}
              label={copy.shop.more.export}
              hint={copy.shop.more.exportHint}
              href="/api/export/contacts"
            />
          ) : null}
          <Row
            icon={<HelpCircle className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.help}
            hint={copy.shop.more.helpHint}
            href={isManager ? "/shop" : undefined}
            disabled={isManager ? undefined : copy.flags.managerOnly}
          />
          <Row
            icon={<Smartphone className="size-5" aria-hidden="true" strokeWidth={1.8} />}
            label={copy.shop.more.install}
            hint={copy.shop.install.steps}
            last
          />
        </ul>
      </section>

      <section className="rounded-[20px] bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Globe2 className="size-4 text-muted-foreground" aria-hidden="true" strokeWidth={1.8} />
          <p className="text-callout font-semibold text-foreground">
            {copy.shop.header.language}
          </p>
        </div>
        <form action={setShopLanguageAction} className="mt-2 flex gap-2">
          {(["ar", "fr"] as const).map((option) => (
            <button
              key={option}
              type="submit"
              name="locale"
              value={option}
              aria-pressed={locale === option}
              className={`inline-flex h-11 items-center gap-1.5 rounded-[12px] px-4 text-footnote font-semibold ${
                locale === option
                  ? "bg-primary text-primary-foreground"
                  : "bg-fill text-foreground active:bg-overlay-press"
              }`}
            >
              {option === "ar" ? copy.filters.locale.arabic : copy.filters.locale.french}
              <span className="text-caption opacity-70">{option.toUpperCase()}</span>
            </button>
          ))}
        </form>
      </section>

      <section className="overflow-hidden rounded-[20px] bg-card">
        <ul>
          <li>
            <form action={lockAdminAction}>
              <button
                type="submit"
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-start active:bg-overlay-press"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-fill text-foreground/70">
                  <Lock className="size-5" aria-hidden="true" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-callout font-medium text-foreground">
                    {copy.shop.lockNow}
                  </span>
                  <span className="block text-caption text-muted-foreground">
                    {copy.shop.more.lockHint}
                  </span>
                </span>
              </button>
            </form>
          </li>
        </ul>
      </section>

      <section className="rounded-[20px] bg-card px-4 py-3">
        <p className="text-callout font-semibold text-foreground">{copy.shop.install.title}</p>
        <p className="mt-0.5 text-footnote text-muted-foreground">{copy.shop.install.body}</p>
        <p className="mt-1 text-caption text-muted-foreground">{copy.shop.install.steps}</p>
        <p className="mt-2 text-caption text-muted-foreground">
          {copy.settings.about.version.replace("{version}", packageJson.version)} ·{" "}
          {copy.shop.appName}
        </p>
      </section>
    </div>
  );
}
