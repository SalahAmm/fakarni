import { and, desc, eq, isNull, inArray } from "drizzle-orm";

import { getValidAdminSettings } from "@/lib/auth/guard";
import { getReadDb } from "@/lib/db/read";
import { customers, pushSubscriptions } from "@/lib/db/schema";
import { buildCsv, buildVCard } from "@/lib/domain/exports";
import { defaultLocale, isLocale, type Locale } from "@/lib/domain/locales";
import { formatDateTime } from "@/lib/domain/time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Filter = "all" | "visitors" | "buyers" | "push" | "no_push";

export async function GET(request: Request) {
  const settings = await getValidAdminSettings();
  if (!settings) return new Response("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const filter = (url.searchParams.get("filter") ?? "all") as Filter;
  const localeParam = url.searchParams.get("locale");
  const locale: Locale = localeParam && isLocale(localeParam) ? localeParam : defaultLocale;
  const extension = url.searchParams.get("format") === "vcf" ? "vcf" : "csv";

  const db = getReadDb();
  const filters = [isNull(customers.deletedAt)];
  if (filter === "visitors") filters.push(eq(customers.stage, "visitor"));
  if (filter === "buyers") filters.push(eq(customers.stage, "buyer"));
  let rows = await db
    .select()
    .from(customers)
    .where(and(...filters))
    .orderBy(desc(customers.createdAt))
    .limit(5000);

  if (filter === "push" || filter === "no_push") {
    const subscriptions = await db
      .select({ customerId: pushSubscriptions.customerId })
      .from(pushSubscriptions);
    const ids = new Set(subscriptions.map((subscription) => subscription.customerId));
    rows = rows.filter((customer) =>
      filter === "push" ? ids.has(customer.id) : !ids.has(customer.id),
    );
  }

  const visible = rows.filter((customer) => !customer.deletedAt);
  const filename = `fakarni-contacts-${filter}-${new Date().toISOString().slice(0, 10)}.${extension}`;

  if (extension === "vcf") {
    const content = buildVCard(
      visible.map((customer) => ({
        name: customer.name,
        phone: customer.phone,
        organization: locale === "ar" ? settings.shopNameAr : settings.shopNameFr,
        note: [
          customer.stage === "buyer" ? "Buyer" : "Visitor",
          `${customer.points} points`,
          `VIP: ${customer.referralCode}`,
          `Since: ${formatDateTime(customer.createdAt, locale, { dateStyle: "short" })}`,
        ].join(" · "),
      })),
    );
    return new Response(content, {
      headers: {
        "Content-Type": "text/vcard; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const headers =
    locale === "ar"
      ? ["الاسم", "الهاتف", "الحالة", "النقاط", "كود الإحالة", "تاريخ التسجيل"]
      : ["Nom", "Téléphone", "Statut", "Points", "Code parrainage", "Inscription"];
  const csv = buildCsv(
    headers,
    visible.map((customer) => [
      customer.name,
      customer.phone,
      customer.stage === "buyer" ? (locale === "ar" ? "عميل" : "Client") : locale === "ar" ? "زائر" : "Visiteur",
      customer.points,
      customer.referralCode,
      formatDateTime(customer.createdAt, locale, { dateStyle: "short" }),
    ]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
