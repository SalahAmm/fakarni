// Canonical system copy for the v2 «نهار» surfaces.
// Source: docs/COPY.md §10 (toast, empty, aria) and §11 (shared labels).
// docs/COPY.md is canonical: change the deck first, then this file.
//
// The shared labels are the same strings as their canonical deck keys so a
// screen can import one label instead of reaching into another screen's
// namespace: save ← settings.save, retry ← error.retry, close ← aria.close,
// back ← aria.back, loading ← aria.loading, error ← error.generic,
// offline ← toast.offline. tests/copy.test.ts keeps the pairs in sync.
//
// The deck ships no cancel label. Screens dismiss with «من بعد» / « Plus tard »
// or close, so there is no common.cancel value to invent. [NEED: cancel copy]

export const commonAr = {
  save: "حفظ",
  cancel: "إلغاء",
  retry: "عاود",
  close: "سدّ",
  back: "رجوع",
  loading: "جاري التحميل…",
  error: "ما قدرناش. عاود جرّب.",
  offline: "بلا شبكة. عاود كي ترجع.",
  unnamedVisitor: "زائر",
};

export type CommonCopy = typeof commonAr;

export const commonFr: CommonCopy = {
  save: "Enregistrer",
  cancel: "Annuler",
  retry: "Réessayer",
  close: "Fermer",
  back: "Retour",
  loading: "Chargement…",
  error: "Ça n'a pas marché. Réessayez.",
  offline: "Hors ligne. Réessayez au retour du réseau.",
  unnamedVisitor: "Client",
};

export const toastAr = {
  saved: "تسجّل.",
  undone: "تراجع.",
  error: "ما تسجلش.",
  offline: "بلا شبكة. عاود كي ترجع.",
};

export type ToastCopy = typeof toastAr;

export const toastFr: ToastCopy = {
  saved: "Enregistré.",
  undone: "Annulé.",
  error: "Non enregistré.",
  offline: "Hors ligne. Réessayez au retour du réseau.",
};

export const emptyAr = {
  search: "ما لقيناش.",
  filter: "ما كانش في هذا الفلتر.",
  reset: "امسح الفلتر",
};

export type EmptyCopy = typeof emptyAr;

export const emptyFr: EmptyCopy = {
  search: "Rien trouvé.",
  filter: "Rien dans ce filtre.",
  reset: "Effacer le filtre",
};

export const ariaAr = {
  loading: "جاري التحميل…",
  close: "سدّ",
  back: "رجوع",
  lock: "اقفل",
  settings: "الإعدادات",
  next: "التالي",
  previous: "السابق",
  scan: "مسح البطاقة",
  whatsapp: "واتساب",
};

export type AriaCopy = typeof ariaAr;

export const ariaFr: AriaCopy = {
  loading: "Chargement…",
  close: "Fermer",
  back: "Retour",
  lock: "Verrouiller",
  settings: "Réglages",
  next: "Suivant",
  previous: "Précédent",
  scan: "Scanner la carte",
  whatsapp: "WhatsApp",
};
