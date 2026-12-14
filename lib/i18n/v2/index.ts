import type { Locale } from "@/lib/domain/locales";

import { ariaAr, ariaFr, commonAr, commonFr, emptyAr, emptyFr, toastAr, toastFr } from "./common";
import { customerAr, customerFr } from "./customer";
import { ownerAr, ownerFr } from "./owner";

export {
  formatExpiry,
  formatHours,
  formatMinutes,
  formatRemainingHours,
  formatVisitors,
} from "./format";

/**
 * Canonical v2 copy, keyed by locale.
 *
 * `ar` is defined first and `Copy` is derived from it; `fr` is typed as `Copy`,
 * so a missing key, an extra key, or a changed leaf type is a compile error in
 * both directions. Values are the approved strings in `docs/COPY.md`.
 */
export const ar = {
  // `common` is the namespaced form screens use (`copy.common.aria.*`), and the
  // same objects are also exposed at the root (`copy.aria.*`) for the shared
  // label aliases the copy deck documents.
  common: { ...commonAr, toast: toastAr, empty: emptyAr, aria: ariaAr },
  toast: toastAr,
  empty: emptyAr,
  aria: ariaAr,
  ...customerAr,
  ...ownerAr,
};

export type Copy = typeof ar;

export const fr: Copy = {
  common: { ...commonFr, toast: toastFr, empty: emptyFr, aria: ariaFr },
  toast: toastFr,
  empty: emptyFr,
  aria: ariaFr,
  ...customerFr,
  ...ownerFr,
};

const dictionaries: Record<Locale, Copy> = { ar, fr };

export function getCopy(locale: Locale): Copy {
  return dictionaries[locale];
}
