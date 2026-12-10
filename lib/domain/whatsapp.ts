import { phoneDigits } from "@/lib/domain/phone";
import type { Locale } from "@/lib/domain/locales";

export function whatsappHref(phoneE164: string, text: string): string {
  return `https://wa.me/${phoneDigits(phoneE164)}?text=${encodeURIComponent(text)}`;
}

export function whatsappShareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function productInquiryText(input: {
  locale: Locale;
  shopName: string;
  productName: string;
  variantLabel?: string | null;
  priceLabel?: string | null;
  cardCode?: string | null;
}): string {
  const { locale, shopName, productName, variantLabel, priceLabel, cardCode } = input;
  if (locale === "ar") {
    const parts = [`السلام عليكم ${shopName} 👋`, `نحب نعرف أكثر على ${productName}.`];
    if (variantLabel) parts.push(`المقاس: ${variantLabel}`);
    if (priceLabel) parts.push(`السعر المعروض: ${priceLabel}`);
    if (cardCode) parts.push(`عندي بطاقة VIP: ${cardCode}`);
    parts.push("واش متوفر؟ وشحال مدة التحضير؟ شكراً.");
    return parts.join("\n");
  }
  const parts = [`Bonjour ${shopName} 👋`, `Je souhaite avoir plus d’informations sur ${productName}.`];
  if (variantLabel) parts.push(`Taille : ${variantLabel}`);
  if (priceLabel) parts.push(`Prix affiché : ${priceLabel}`);
  if (cardCode) parts.push(`Ma carte VIP : ${cardCode}`);
  parts.push("Est-il disponible ? Quel est le délai ? Merci.");
  return parts.join("\n");
}

export function referralShareText(input: {
  locale: Locale;
  shopName: string;
  code: string;
  url: string;
}): string {
  const { locale, shopName, code, url } = input;
  if (locale === "ar") {
    return `جربت ${shopName} وحبيت نشاركك التجربة. إذا حبيت مرتبة أو سرير على مقاسك، استعمل كودي ${code} وشوف العرض:\n${url}`;
  }
  return `J’ai testé ${shopName} et je partage l’adresse. Si vous cherchez un matelas ou un lit sur mesure, utilisez mon code ${code} :\n${url}`;
}
