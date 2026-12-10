import type { Metadata } from "next";
import Link from "next/link";

import { createCampaignAction } from "@/lib/actions/broadcast";
import { requireAdmin } from "@/lib/auth/guard";
import { getRecentCampaigns } from "@/lib/db/queries/admin";
import { getBroadcastCounts } from "@/lib/db/queries/broadcast";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDateTime } from "@/lib/domain/time";
import { DEFAULT_TEMPLATES } from "@/lib/domain/templates";
import { getDictionary } from "@/lib/i18n";
import { publicInputClass, publicLabelClass } from "@/lib/ui/public-styles";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default async function BroadcastPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ created?: string; error?: string; template?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const dict = getDictionary(locale);
  await requireAdmin(locale);
  const [{ created, error, template }, campaigns, counts] = await Promise.all([
    searchParams,
    getRecentCampaigns(8),
    getBroadcastCounts(),
  ]);
  const selectedTemplate =
    template === "winter" || template === "wedding" || template === "ramadan"
      ? template
      : "winter";
  const templateKey = `broadcast_${selectedTemplate}` as
    | "broadcast_winter"
    | "broadcast_wedding"
    | "broadcast_ramadan";
  const tpl = DEFAULT_TEMPLATES[templateKey];
  const title = locale === "ar" ? tpl.ar.split("—")[0]?.slice(0, 70) : tpl.fr.split("—")[0]?.slice(0, 70);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {dict.admin.broadcast.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{dict.admin.broadcast.subtitle}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          {counts.customers} {dict.admin.broadcast.subscribers} · {counts.subscriptions} devices
        </p>
      </div>

      {created ? (
        <p className="rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success-foreground">
          {dict.admin.broadcast.queued}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive-foreground">
          {error === "no_recipients" ? "No push subscribers in this segment." : dict.errors.save_failed}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-1">
        {[
          { key: "winter", label: dict.admin.broadcast.templates.winter },
          { key: "wedding", label: dict.admin.broadcast.templates.wedding },
          { key: "ramadan", label: dict.admin.broadcast.templates.ramadan },
        ].map((item) => (
          <Link
            key={item.key}
            href={`/${locale}/admin/broadcast?template=${item.key}`}
            className={`inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold ${
              selectedTemplate === item.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      <form action={createCampaignAction} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <input type="hidden" name="locale" value={locale} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={publicLabelClass} htmlFor="bc-title-ar">العنوان — AR</label>
            <input id="bc-title-ar" name="titleAr" defaultValue={title ?? ""} required maxLength={80} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="bc-title-fr">Titre — FR</label>
            <input id="bc-title-fr" name="titleFr" defaultValue={tpl.fr.split("—")[0]?.slice(0, 70) ?? ""} required maxLength={80} className={publicInputClass} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="bc-body-ar">النص — AR</label>
            <textarea id="bc-body-ar" name="bodyAr" defaultValue={tpl.ar} required rows={3} maxLength={300} className={`${publicInputClass} h-auto py-2`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="bc-body-fr">Message — FR</label>
            <textarea id="bc-body-fr" name="bodyFr" defaultValue={tpl.fr} required rows={3} maxLength={300} className={`${publicInputClass} h-auto py-2`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="bc-url">{dict.admin.broadcast.urlField}</label>
            <input id="bc-url" name="url" dir="ltr" placeholder={`/${locale}`} className={`${publicInputClass} text-left`} />
          </div>
          <div>
            <label className={publicLabelClass} htmlFor="bc-segment">{dict.admin.broadcast.segment}</label>
            <select id="bc-segment" name="segment" className={publicInputClass} defaultValue="all">
              <option value="all">{dict.admin.broadcast.all}</option>
              <option value="visitors">{dict.admin.broadcast.visitors}</option>
              <option value="buyers">{dict.admin.broadcast.buyers}</option>
            </select>
          </div>
        </div>
        <button type="submit" className="inline-flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground">
          {dict.admin.broadcast.send}
        </button>
      </form>

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-sm font-bold text-foreground">{dict.admin.broadcast.history}</h2>
        {campaigns.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">{dict.admin.broadcast.empty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <p className="font-semibold text-foreground">{locale === "ar" ? campaign.titleAr : campaign.titleFr}</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {formatDateTime(campaign.createdAt, locale)} · {campaign.segment}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span>{campaign.status}</span>
                  <span className="tabular">{campaign.sent}/{campaign.total} · {campaign.failed} {dict.admin.broadcast.failed}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
