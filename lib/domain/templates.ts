import type { Locale } from "@/lib/domain/locales";

export type TemplateKey =
  | "welcome"
  | "nudge"
  | "expiry"
  | "care"
  | "birthday"
  | "referral"
  | "reward"
  | "broadcast_winter"
  | "broadcast_wedding"
  | "broadcast_ramadan";

export type TemplateText = { ar: string; fr: string };
export type TemplateSet = Record<TemplateKey, TemplateText>;

export const DEFAULT_TEMPLATES: TemplateSet = {
  welcome: {
    ar: "مرحبا {name}! بطاقتك VIP جاهزة، وهديتك محجوزة 48 ساعة. امسح البطاقة في المحل باش تستعملها.",
    fr: "Bienvenue {name} ! Votre carte VIP est prête et votre cadeau est réservé 48 h. Montrez-la en boutique pour en profiter.",
  },
  nudge: {
    ar: "سلام {name}، {shop} هنا. شفت {product}؟ نحب نعاونك تختار المقاس والصلابة المناسبين. هديتك محجوزة حتى {expiry}. واش عندك سؤال؟",
    fr: "Bonjour {name}, {shop} ici. Vous avez vu {product} ? Nous pouvons vous aider à choisir la taille et le confort. Votre cadeau est réservé jusqu’au {expiry}. Une question ?",
  },
  expiry: {
    ar: "هديتك VIP باقي لها أقل من 24 ساعة. نحب نلقاك في المحل قبل ما تنتهي — {shop}.",
    fr: "Votre cadeau VIP expire dans moins de 24 h. Passez en boutique avant la fin — {shop}.",
  },
  care: {
    ar: "مرتبتك كملت 6 أشهر. قلبها ودوّرها، وهذا دليل سريع للعناية. تحب نعاونك في حماية أو وسادة؟",
    fr: "Votre matelas a 6 mois. Retournez-le et consultez notre guide d’entretien. Besoin d’un protège-matelas ou d’un oreiller ?",
  },
  birthday: {
    ar: "عيد ميلاد سعيد {name}! هديتك في بطاقتك، صالحة {days} يوم.",
    fr: "Bon anniversaire {name} ! Votre cadeau est dans votre carte, valable {days} jours.",
  },
  referral: {
    ar: "جربت {shop}؟ شارك كودك {code} مع صاحبك. إذا شرا أول مرة، تربح {points} نقطة.",
    fr: "Vous connaissez {shop} ? Partagez votre code {code}. À son premier achat, vous gagnez {points} points.",
  },
  reward: {
    ar: "شكراً {name}! صاحبك شرا أول مرة، وربحت {points} نقطة في بطاقتك.",
    fr: "Merci {name} ! Votre filleul a fait son premier achat : {points} points ont été ajoutés à votre carte.",
  },
  broadcast_winter: {
    ar: "الشتاء جا. أغطية وبطانيات دافئة ومريحة متوفرة في {shop}. اسأل على واتساب.",
    fr: "L’hiver arrive. Couvertures et plaids confortables disponibles chez {shop}. Demandez sur WhatsApp.",
  },
  broadcast_wedding: {
    ar: "موسم الأعراس والبيوت الجديدة! جهّز غرفة نومك بمرتبة على مقاسك. {shop} في خدمتك.",
    fr: "Saison des mariages et des nouveaux foyers ! Préparez votre chambre avec un matelas à votre mesure. {shop} à votre service.",
  },
  broadcast_ramadan: {
    ar: "رمضان كريم! عروض على المستلزمات الأساسية للنوم. اسأل {shop} على واتساب.",
    fr: "Ramadan Mubarak ! Des essentiels du sommeil à découvrir chez {shop}. Écrivez-nous sur WhatsApp.",
  },
};

export function getTemplate(
  templates: Partial<Record<TemplateKey, TemplateText>> | null | undefined,
  key: TemplateKey,
): TemplateText {
  return templates?.[key] ?? DEFAULT_TEMPLATES[key];
}

export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{([a-z_]+)\}/g, (match, key: string) => {
    const value = vars[key];
    return value === undefined ? match : String(value);
  });
}

export function templateFor(
  templates: Partial<Record<TemplateKey, TemplateText>> | null | undefined,
  key: TemplateKey,
  locale: Locale,
): string {
  return getTemplate(templates, key)[locale];
}

export const TEMPLATE_KEYS = Object.keys(DEFAULT_TEMPLATES) as TemplateKey[];
