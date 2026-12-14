"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { requireStaff } from "@/lib/auth/guard";
import {
  SHOP_LOCALE_COOKIE,
  SHOP_LOCALE_MAX_AGE,
  SHOP_LOCALE_PATH,
} from "@/lib/shop/locale";

/**
 * Shop language preference (D2 §2: language is a per-device staff preference,
 * never a URL segment). Every role may change only their own device language;
 * this writes the same path-scoped cookie the shop document already reads.
 */
export async function setShopLanguageAction(formData: FormData): Promise<void> {
  await requireStaff("counter");
  const parsed = z
    .object({ locale: z.enum(["ar", "fr"]) })
    .safeParse({ locale: formData.get("locale") });
  if (!parsed.success) return;
  const store = await cookies();
  store.set(SHOP_LOCALE_COOKIE, parsed.data.locale, {
    path: SHOP_LOCALE_PATH,
    maxAge: SHOP_LOCALE_MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
  });
  refresh();
}
