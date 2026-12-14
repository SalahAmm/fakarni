import type { Locale } from "@/lib/domain/locales";

/**
 * TEMPORARY v2.1 Insights copy (D2 §7).
 *
 * There is no approved `insights.*` row in `docs/design/v2-1/09-copy.md` yet, and
 * the shop copy gate asserts an exact leaf count, so these strings stay in their
 * own module until the deck approves them. Shape-identical AR/FR: the French
 * object is typed as the Arabic one. Once approved, move the block into
 * `lib/i18n/v2/shop.ts`, delete this file, and import `getShopCopy` everywhere.
 *
 * Rules kept from the deck: label-first counts («النتائج: {n}»), no revenue or
 * causal claim for campaigns, no "automatique" wording for WhatsApp.
 */
export const insightsAr = {
  title: "الأرقام",
  sub: "نسبة الرجوع والمتابعة.",
  note: "من بيانات المحل. ما كانش تقدير.",
  links: {
    visitors: "شوف الزوار",
    settings: "الإعدادات",
    home: "اليوم",
  },
  return: {
    title: "الرجوع في 48 ساعة",
    line: "{returned} رجعو من {total} ({rate}%)",
    hint: "من آخر 30 زائر مكملين. الزوار التجربة ماشي محسوبين.",
    giftLine: "منهم {giftUsed} خذاو الهدية.",
    collecting: "نجمعو. باقي {remaining} زائر",
  },
  funnel: {
    title: "من الفتح للبطاقة",
    window: "آخر 7 أيام.",
    views: "فتحو الاستمارة: {n}",
    starts: "بداو: {n}",
    submits: "بعثو: {n}",
    successes: "كمّلو: {n}",
    rate: "نسبة الإكمال: {rate}%",
    collecting: "نجمعو. الأرقام تجي كي يبدا الزوار.",
  },
  campaigns: {
    title: "الرسائل والنتائج",
    window: "آخر 30 يوم.",
    empty: "ما كانش رسائل في آخر 30 يوم.",
    sent: "مقبول: {n}",
    delivered: "توصّل: {n}",
    failed: "فشل: {n}",
    acted: "نتائج بعد الرسالة: {n}",
    observation: "هذي متابعة، ماشي دليل بلي الرسالة هي السبب.",
    status: {
      draft: "مسودة",
      scheduled: "مبرمجة",
      sending: "جارية",
      paused: "موقوفة",
      completed: "كملت",
      cancelled: "تلغت",
      failed: "فشلت",
    },
  },
  staff: {
    title: "الفريق",
    window: "آخر 7 أيام.",
    empty: "ما كانش فريق.",
    outcomes: "النتائج: {n}",
    contacts: "التواصل: {n}",
    lastActive: "آخر نشاط: {time}",
    never: "ما زال ما خدمش.",
    role: {
      owner: "المالك",
      manager: "مسؤول",
      counter: "كاشير",
    },
  },
  gift: {
    title: "الهدية",
    issued: "طلعو: {n}",
    used: "استعملو: {n}",
    useRate: "الاستعمال: {rate}%",
  },
  empty: "ما زال ما كانش أرقام.",
  emptyHint: "الأرقام تبان كي يبدا الزوار.",
};

export type InsightsCopy = typeof insightsAr;

export const insightsFr: InsightsCopy = {
  title: "Chiffres",
  sub: "Taux de retour et suivi.",
  note: "Données de la boutique. Aucune estimation.",
  links: {
    visitors: "Voir les clients",
    settings: "Réglages",
    home: "Accueil",
  },
  return: {
    title: "Retours en 48 h",
    line: "{returned} retours sur {total} ({rate} %)",
    hint: "30 derniers clients complets. Les comptes test sont exclus.",
    giftLine: "Dont {giftUsed} cadeaux utilisés.",
    collecting: "En collecte. Encore {remaining} clients",
  },
  funnel: {
    title: "De l'ouverture à la carte",
    window: "7 derniers jours.",
    views: "Formulaire ouvert : {n}",
    starts: "Commencé : {n}",
    submits: "Envoyé : {n}",
    successes: "Terminé : {n}",
    rate: "Complétés : {rate} %",
    collecting: "En collecte. Les chiffres arrivent avec les clients.",
  },
  campaigns: {
    title: "Messages et résultats",
    window: "30 derniers jours.",
    empty: "Aucun message ces 30 derniers jours.",
    sent: "Acceptés : {n}",
    delivered: "Livrés : {n}",
    failed: "Échecs : {n}",
    acted: "Résultats après message : {n}",
    observation: "Observation, pas une preuve que le message a causé la visite.",
    status: {
      draft: "Brouillon",
      scheduled: "Programmé",
      sending: "En cours",
      paused: "En pause",
      completed: "Terminé",
      cancelled: "Annulé",
      failed: "Échoué",
    },
  },
  staff: {
    title: "Équipe",
    window: "7 derniers jours.",
    empty: "Aucun membre.",
    outcomes: "Résultats : {n}",
    contacts: "Contacts : {n}",
    lastActive: "Dernière activité : {time}",
    never: "Pas encore d'activité.",
    role: {
      owner: "Propriétaire",
      manager: "Responsable",
      counter: "Vendeur",
    },
  },
  gift: {
    title: "Le cadeau",
    issued: "Émis : {n}",
    used: "Utilisés : {n}",
    useRate: "Utilisation : {rate} %",
  },
  empty: "Pas encore de chiffres.",
  emptyHint: "Les chiffres arrivent avec les clients.",
};

const insightsDictionaries: Record<Locale, InsightsCopy> = {
  ar: insightsAr,
  fr: insightsFr,
};

export function getInsightsCopy(locale: Locale): InsightsCopy {
  return insightsDictionaries[locale];
}
