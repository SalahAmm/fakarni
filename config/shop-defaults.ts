import { DEFAULT_TEMPLATES, type TemplateSet } from "@/lib/domain/templates";

export const SHOP_DEFAULTS = {
  shopNameAr: "ماي لايف ماتريس",
  shopNameFr: "MyLifeMattress",
  addressAr: "الشريعة، الجزائر العاصمة",
  addressFr: "Chéraga, Alger",
  wilaya: "الجزائر",
  phoneE164: "+213550668793",
  whatsappE164: "+213550668793",
  mapUrl:
    "https://www.google.com/maps/place/My+life+mattress+ch%C3%A9raga/@36.7581805,2.9558051,17z",
  proofRating: "4.9",
  proofCustomers: 5000,
  proofConfirmed: false,
  deliveryNoteAr: "توصيل مجاني لبعض الولايات — اسأل عن ولايتك.",
  deliveryNoteFr: "Livraison offerte dans certaines wilayas — demandez la vôtre.",
  depositNoteAr: "ادفع 30–50% في المتجر، والباقي عند الاستلام بعد المعاينة.",
  depositNoteFr:
    "Réglez 30–50 % en boutique, le solde à la livraison après vérification.",
  offerTitleAr: "هدية الوسادة",
  offerTitleFr: "L’oreiller offert",
  offerSubtitleAr:
    "وسادة نوم ودليل عناية مع أول مرتبة أو سرير. الهدية محجوزة باسمك 48 ساعة.",
  offerSubtitleFr:
    "Un oreiller de nuit et un guide d’entretien avec votre premier matelas ou lit. Le cadeau reste réservé 48 h.",
  offerTermsAr:
    "الهدية مع أول مرتبة أو سرير، واحدة لكل زبون، حسب التوفر. ما تت بدلش بالنقود. الحجز صالح 48 ساعة.",
  offerTermsFr:
    "Cadeau avec le premier matelas ou lit, une fois par client, selon disponibilité. Non échangeable contre de l’argent. Réservation valable 48 h.",
  offerBullets: [
    {
      ar: "وسادة نوم مع أول مرتبة أو سرير.",
      fr: "Un oreiller de nuit avec votre premier matelas ou lit.",
    },
    {
      ar: "دليل عناية بالمرتبة.",
      fr: "Un guide d’entretien du matelas.",
    },
    {
      ar: "استشارة وتجربة في المعرض.",
      fr: "Conseil et essai en showroom.",
    },
  ],
  giftNameAr: "وسادة نوم",
  giftNameFr: "Oreiller de nuit",
  giftValueDa: null,
  voucherHours: 48,
  pointsPer100Da: 1,
  referralPoints: 500,
  birthdayOfferAr: "هدية عيد ميلاد صغيرة من اختيار المتجر.",
  birthdayOfferFr: "Un petit cadeau d’anniversaire choisi par la boutique.",
  birthdayVoucherDays: 14,
  quietStart: 21,
  quietEnd: 9,
  templates: DEFAULT_TEMPLATES,
} satisfies {
  shopNameAr: string;
  shopNameFr: string;
  addressAr: string;
  addressFr: string;
  wilaya: string;
  phoneE164: string;
  whatsappE164: string;
  mapUrl: string;
  proofRating: string;
  proofCustomers: number;
  proofConfirmed: boolean;
  deliveryNoteAr: string;
  deliveryNoteFr: string;
  depositNoteAr: string;
  depositNoteFr: string;
  offerTitleAr: string;
  offerTitleFr: string;
  offerSubtitleAr: string;
  offerSubtitleFr: string;
  offerTermsAr: string;
  offerTermsFr: string;
  offerBullets: Array<{ ar: string; fr: string }>;
  giftNameAr: string;
  giftNameFr: string;
  giftValueDa: number | null;
  voucherHours: number;
  pointsPer100Da: number;
  referralPoints: number;
  birthdayOfferAr: string;
  birthdayOfferFr: string;
  birthdayVoucherDays: number;
  quietStart: number;
  quietEnd: number;
  templates: TemplateSet;
};

export type ShopDefaults = typeof SHOP_DEFAULTS;
