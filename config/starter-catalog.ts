export type StarterVariant = {
  size: string;
  priceDa: number | null;
  labelAr?: string;
  labelFr?: string;
};

export type StarterProduct = {
  nameAr: string;
  nameFr: string;
  slug: string;
  family: "matelas" | "lit" | "accessoire";
  madeToOrder: boolean;
  featured?: boolean;
  shortAr: string;
  shortFr: string;
  descriptionAr: string;
  descriptionFr: string;
  variants: StarterVariant[];
};

export type StarterCategory = {
  slug: string;
  nameAr: string;
  nameFr: string;
  products: StarterProduct[];
};

const SIZES = ["90×190", "120×190", "140×190", "160×190", "180×200"] as const;

function sizes(prices: Array<number | null>): StarterVariant[] {
  return SIZES.map((size, index) => ({
    size,
    priceDa: prices[index] ?? null,
  }));
}

const mattressCopy = {
  shortAr: "مرتبة من مجموعة MyLifeMattress.",
  shortFr: "Matelas de la collection MyLifeMattress.",
  descriptionAr:
    "مرتبة متوفرة بعدة مقاسات. اسأل فريق المتجر عن الطبقات، الصلابة، والمدة قبل الطلب — نجاوبك على واتساب.",
  descriptionFr:
    "Matelas disponible en plusieurs tailles. Demandez à l’équipe les couches, le confort et le délai avant de commander — réponse sur WhatsApp.",
};

const bedCopy = {
  shortAr: "سرير يُصنع حسب الطلب.",
  shortFr: "Lit fabriqué sur commande.",
  descriptionAr:
    "سرير يُصنع حسب مقاس غرفتك. اختر المقاس المناسب أو راسلنا لمقاس خاص، ونجاوبك على التفاصيل والمدة.",
  descriptionFr:
    "Lit fabriqué à la mesure de votre chambre. Choisissez une taille ou demandez une dimension sur mesure : nous vous répondons sur WhatsApp.",
};

function mattress(
  nameFr: string,
  nameAr: string,
  slug: string,
  prices: Array<number | null>,
  featured = false,
): StarterProduct {
  return {
    nameAr,
    nameFr,
    slug,
    family: "matelas",
    madeToOrder: false,
    featured,
    ...mattressCopy,
    variants: sizes(prices),
  };
}

function bed(
  nameFr: string,
  nameAr: string,
  slug: string,
  prices: Array<number | null>,
  featured = false,
): StarterProduct {
  return {
    nameAr,
    nameFr,
    slug,
    family: "lit",
    madeToOrder: true,
    featured,
    ...bedCopy,
    variants: sizes(prices),
  };
}

function accessory(
  nameFr: string,
  nameAr: string,
  slug: string,
  featured = false,
): StarterProduct {
  return {
    nameAr,
    nameFr,
    slug,
    family: "accessoire",
    madeToOrder: false,
    featured,
    shortAr: "من مستلزمات النوم اليومية.",
    shortFr: "Un essentiel du sommeil au quotidien.",
    descriptionAr:
      "من مستلزمات النوم المتوفرة في المتجر. اسأل عن السعر والتوفر على واتساب.",
    descriptionFr:
      "Un essentiel du sommeil disponible en boutique. Demandez le prix et la disponibilité sur WhatsApp.",
    variants: [{ size: "", labelAr: "قطعة", labelFr: "Pièce", priceDa: null }],
  };
}

export const STARTER_CATALOG: StarterCategory[] = [
  {
    slug: "matelas",
    nameAr: "مراتب",
    nameFr: "Matelas",
    products: [
      mattress("Vitality", "فيتاليتي", "vitality", [14800, 25500, 32000, 42000, 48000]),
      mattress("Lombostat", "لومبوستات", "lombostat", [39000, 48000, 59000, 66000, 72000]),
      mattress("Dynamic", "ديناميك", "dynamic", [44000, 58000, 64000, 72000, 79000]),
      mattress("Ortho Best", "أورثو بست", "ortho-best", [48000, 68000, 73000, 82000, 88000]),
      mattress("Magister", "ماجيستر", "magister", [47000, 65000, 72000, 76000, 86000], true),
      mattress("Lombago Stop", "لومباغو ستوب", "lombago-stop", [46000, 65000, 69000, 73000, 79000]),
      mattress("Soft Wave", "سوفت ويف", "soft-wave", [29000, 35000, 45000, 49000, 58000]),
      mattress("Visco Life", "فيسكو لايف", "visco-life", [42000, 62000, 66000, 72000, 79000]),
      mattress("Magic Life", "ماجيك لايف", "magic-life", [47000, 68000, 72000, 78000, 88000]),
      mattress("Otho Spine", "أوثو سباين", "otho-spine", [52000, 76000, 79000, 88000, 98000]),
      mattress("El Fakhama", "الفخامة", "el-fakhama", [68000, 108000, 115000, 118000, 128000], true),
      mattress("El Assala", "الأصالة", "el-assala", [88000, 118000, 142000, 148000, 158000]),
    ],
  },
  {
    slug: "lits",
    nameAr: "أسرّة",
    nameFr: "Lits",
    products: [
      bed("Niva", "نيفا", "niva", [null, null, null, 87000, 97000]),
      bed("HK", "إتش كي", "hk", [54000, 64000, null, 102000, 108000]),
      bed("Plazma", "بلازما", "plazma", [null, null, null, 108000, 114000]),
      bed("2 Têtes", "دو تيت", "2-tetes", [54000, 64000, null, 87000, 97000]),
      bed("Vénus", "فينوس", "venus", [null, null, null, 108000, 114000]),
      bed("Piano +", "بيانو بلس", "piano-plus", [54000, 64000, null, 87000, 97000], true),
      bed("LUCA +", "لوكا بلس", "luca-plus", [null, null, null, 104000, 114000]),
      bed("Piano Lux", "بيانو لوكس", "piano-lux", [48000, 58000, null, 87000, 97000]),
      bed("NOVA", "نوفا", "nova", [null, null, null, 128000, 135000]),
      bed("LUCA", "لوكا", "luca", [null, null, null, 104000, 114000]),
      bed("Luxury", "لوكسوري", "luxury", [54000, 64000, null, 87000, 97000]),
      bed("Bonda", "بوندا", "bonda", [null, null, null, 108000, 114000]),
      bed("Piano Pro", "بيانو برو", "piano-pro", [54000, 64000, null, 87000, 97000]),
      bed("Flèche", "فلاش", "fleche", [54000, 64000, null, 87000, 97000]),
      bed("IMO", "إيمو", "imo", [54000, 64000, null, 87000, 97000]),
      bed("Piano", "بيانو", "piano", [54000, 64000, null, 87000, 97000]),
      bed("Prada", "برادا", "prada", [null, null, null, 118000, 135000]),
      bed("Adidas", "أديداس", "adidas", [null, null, null, 108000, 114000]),
    ],
  },
  {
    slug: "accessoires",
    nameAr: "مستلزمات النوم",
    nameFr: "Accessoires",
    products: [
      accessory("Oreiller confort", "وسادة مريحة", "oreiller-confort", true),
      accessory("Oreiller ergonomique", "وسادة مريحة للرقبة", "oreiller-ergonomique"),
      accessory("Protège-matelas", "حماية مرتبة", "protege-matelas"),
      accessory("Housse de matelas", "غطاء مرتبة", "housse-matelas"),
      accessory("Couette hiver", "لحاف شتوي", "couette-hiver", true),
      accessory("Parure de draps", "طقم شراشف", "parure-draps"),
      accessory("Plaid", "بطانية", "plaid"),
      accessory("Taie d’oreiller", "غطاء وسادة", "taie-oreiller"),
    ],
  },
];

export const STARTER_PRODUCT_COUNT = STARTER_CATALOG.reduce(
  (total, category) => total + category.products.length,
  0,
);
