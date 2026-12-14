import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { getPublicSettings } from "@/lib/db/queries/public";

export const dynamic = "force-dynamic";

export default async function StoreLayout({
  children,
}: {
  children: ReactNode;
}) {
  const settings = await getPublicSettings();
  // Setup lives in the shop app (ADR 0008): a customer route never renders it.
  if (!settings) redirect("/shop/setup");

  return <div className="min-h-dvh bg-background">{children}</div>;
}
