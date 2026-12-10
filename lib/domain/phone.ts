const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EASTERN_ARABIC = "۰۱۲۳۴۵۶۷۸۹";

export function toLatinDigits(input: string): string {
  let result = "";
  for (const char of input) {
    const arabicIndex = ARABIC_INDIC.indexOf(char);
    if (arabicIndex >= 0) {
      result += String(arabicIndex);
      continue;
    }
    const easternIndex = EASTERN_ARABIC.indexOf(char);
    if (easternIndex >= 0) {
      result += String(easternIndex);
      continue;
    }
    result += char;
  }
  return result;
}

/**
 * Returns an E.164 Algerian mobile number (+2135XXXXXXXX, +2136..., +2137...)
 * or null when the value cannot be a mobile number used for WhatsApp.
 */
export function normalizeAlgerianPhone(input: string): string | null {
  if (typeof input !== "string") return null;

  let value = toLatinDigits(input).trim();
  if (!value) return null;

  value = value
    .replace(/[\s\u00a0\u2007\u202f\-()./]/g, "")
    .replace(/^(00|\+)/, "")
    .replace(/^213/, "");

  if (value.length === 10 && value.startsWith("0")) {
    value = value.slice(1);
  }

  if (!/^[567]\d{8}$/.test(value)) {
    return null;
  }

  return `+213${value}`;
}

export function isValidAlgerianMobile(input: string): boolean {
  return normalizeAlgerianPhone(input) !== null;
}

export function formatAlgerianPhoneLocal(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  const local = digits.startsWith("213") ? digits.slice(3) : digits;
  const national = local.startsWith("0") ? local : `0${local}`;
  return national.replace(/(\d{2})(?=\d)/g, "$1 ").trim();
}

export function phoneDigits(phoneE164: string): string {
  return phoneE164.replace(/\D/g, "");
}

export function maskPhone(phoneE164: string): string {
  const local = formatAlgerianPhoneLocal(phoneE164);
  const digits = local.replace(/\D/g, "");
  if (digits.length < 6) return local;
  return `${digits.slice(0, 2)} •••• ${digits.slice(-2)}`;
}

export function phoneSearchDigits(phone: string): string | null {
  const normalized = normalizeAlgerianPhone(phone);
  if (!normalized) return null;
  return phoneDigits(normalized).slice(-9);
}
