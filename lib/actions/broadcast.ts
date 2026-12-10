"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/guard";
import { getBroadcastRecipients, type BroadcastSegment } from "@/lib/db/queries/broadcast";
import { getWriteDb } from "@/lib/db/write";
import { campaigns, campaignDeliveries } from "@/lib/db/schema";
import { defaultLocale, isLocale } from "@/lib/domain/locales";
import { processCampaign } from "@/lib/automation/campaign";

const schema = z.object({
  locale: z.enum(["ar", "fr"]),
  titleAr: z.string().trim().min(2).max(80),
  titleFr: z.string().trim().min(2).max(80),
  bodyAr: z.string().trim().min(2).max(300),
  bodyFr: z.string().trim().min(2).max(300),
  url: z.string().trim().max(300).optional().or(z.literal("")),
  segment: z.enum(["all", "visitors", "buyers"]),
});

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function createCampaignAction(formData: FormData): Promise<void> {
  const localeValue = text(formData, "locale");
  const locale = isLocale(localeValue) ? localeValue : defaultLocale;
  await requireAdmin(locale);

  const parsed = schema.safeParse({
    locale,
    titleAr: text(formData, "titleAr"),
    titleFr: text(formData, "titleFr"),
    bodyAr: text(formData, "bodyAr"),
    bodyFr: text(formData, "bodyFr"),
    url: text(formData, "url"),
    segment: text(formData, "segment"),
  });
  if (!parsed.success) {
    redirect(`/${locale}/admin/broadcast?error=invalid`);
  }
  const data = parsed.data;
  const recipients = await getBroadcastRecipients(data.segment as BroadcastSegment);
  if (recipients.length === 0) {
    redirect(`/${locale}/admin/broadcast?error=no_recipients`);
  }

  const db = getWriteDb();
  const inserted = await db
    .insert(campaigns)
    .values({
      titleAr: data.titleAr,
      titleFr: data.titleFr,
      bodyAr: data.bodyAr,
      bodyFr: data.bodyFr,
      url: data.url || null,
      segment: data.segment,
      status: "sending",
      total: recipients.length,
      startedAt: new Date(),
    })
    .returning({ id: campaigns.id });
  const campaignId = inserted[0]?.id;
  if (!campaignId) redirect(`/${locale}/admin/broadcast?error=failed`);

  await db
    .insert(campaignDeliveries)
    .values(
      recipients.map((recipient) => ({
        campaignId,
        subscriptionId: recipient.subscriptionId,
        status: "pending",
      })),
    )
    .onConflictDoNothing();

  after(async () => {
    await processCampaign(campaignId);
  });

  redirect(`/${locale}/admin/broadcast?created=1`);
}
