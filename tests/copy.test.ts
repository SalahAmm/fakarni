import { describe, expect, it } from "vitest";

import { renderTemplate } from "@/lib/domain/templates";
import * as copyV2 from "@/lib/i18n/v2";
import { ar, fr, getCopy, getShopCopy, type Copy } from "@/lib/i18n/v2";
import {
  formatExpiry,
  formatHours,
  formatRemainingHours,
  formatVisitors,
} from "@/lib/i18n/v2/format";

type LeafMap = Record<string, string>;

/**
 * Flattens a copy object to `a.b.c` → string and fails loudly on anything that
 * is not a plain string leaf (arrays, numbers, null, nested functions).
 */
function collectLeaves(value: unknown, prefix = "", out: LeafMap = {}): LeafMap {
  if (typeof value === "string") {
    if (!prefix) throw new Error("Copy root must be an object, not a string");
    if (prefix in out) throw new Error(`Duplicate copy key ${prefix}`);
    out[prefix] = value;
    return out;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Copy leaf ${prefix || "<root>"} is not a string`);
  }
  for (const [key, child] of Object.entries(value)) {
    collectLeaves(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

function leavesOf(copy: Copy): LeafMap {
  return collectLeaves(copy);
}

const arCopy = leavesOf(ar);
const frCopy = leavesOf(fr);

const EXPECTED_ROOTS = [
  "aria",
  "claim",
  "common",
  "empty",
  "error",
  "gift",
  "install",
  "lock",
  "login",
  "new",
  "outcome",
  "pass",
  "poster",
  "privacy",
  "push",
  "queue",
  "recover",
  "reminder",
  "scan",
  "settings",
  "setup",
  "sheet",
  "success",
  "toast",
  "today",
  "visitors",
  "whatsapp",
] as const;

describe("dictionary shape", () => {
  it("ships exactly the approved namespaces", () => {
    expect(Object.keys(ar).sort()).toEqual([...EXPECTED_ROOTS]);
    expect(Object.keys(fr).sort()).toEqual([...EXPECTED_ROOTS]);
  });

  it("keeps the deck rows plus the shared aliases in both locales", () => {
    expect(Object.keys(arCopy).length).toBe(Object.keys(frCopy).length);
    expect(Object.keys(arCopy).length).toBeGreaterThanOrEqual(342);
  });

  it("has AR/FR deep-key parity", () => {
    const arKeys = new Set(Object.keys(arCopy));
    const frKeys = new Set(Object.keys(frCopy));
    expect([...arKeys].filter((key) => !frKeys.has(key))).toEqual([]);
    expect([...frKeys].filter((key) => !arKeys.has(key))).toEqual([]);
  });

  it("has only non-empty, trimmed string leaves", () => {
    for (const [locale, copy] of [
      ["ar", arCopy],
      ["fr", frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        expect(typeof value, `${locale}.${key}`).toBe("string");
        expect(value.length, `${locale}.${key}`).toBeGreaterThan(0);
        expect(value.trim(), `${locale}.${key}`).toBe(value);
      }
    }
  });

  it("resolves the dictionary by locale", () => {
    expect(getCopy("ar")).toBe(ar);
    expect(getCopy("fr")).toBe(fr);
  });

  it("re-exports the format helpers from the barrel", () => {
    expect(copyV2.formatHours).toBe(formatHours);
    expect(copyV2.formatRemainingHours).toBe(formatRemainingHours);
    expect(copyV2.formatVisitors).toBe(formatVisitors);
    expect(copyV2.formatExpiry).toBe(formatExpiry);
  });

  it("keeps the shared labels in sync with their canonical deck strings", () => {
    const aliases: Record<string, string> = {
      "common.save": "settings.save",
      "common.retry": "error.retry",
      "common.close": "aria.close",
      "common.back": "aria.back",
      "common.loading": "aria.loading",
      "common.error": "error.generic",
      "common.offline": "toast.offline",
    };
    for (const [alias, canonical] of Object.entries(aliases)) {
      expect(arCopy[alias], alias).toBe(arCopy[canonical]);
      expect(frCopy[alias], alias).toBe(frCopy[canonical]);
    }
  });
});

const PLACEHOLDER_RE = /\{([a-zA-Z][a-zA-Z0-9_]*)\}/g;
const ALLOWED_PLACEHOLDERS = new Set([
  "approved",
  "current",
  "day",
  "device",
  "expiry",
  "giftName",
  "giftUsed",
  "hours",
  "label",
  "minutes",
  "month",
  "n",
  "name",
  "pending",
  "rate",
  "reason",
  "remaining",
  "returned",
  "returnedToday",
  "role",
  "shop",
  "time",
  "total",
  "verb",
  "version",
  "weekday",
]);

function placeholders(value: string): string[] {
  return [...value.matchAll(PLACEHOLDER_RE)].map((match) => match[1] ?? "").sort();
}

describe("placeholders", () => {
  it("uses the same placeholder set in AR and FR for every key", () => {
    const mismatches: string[] = [];
    for (const key of Object.keys(arCopy)) {
      const arPlaceholders = placeholders(arCopy[key] ?? "").join(",");
      const frPlaceholders = placeholders(frCopy[key] ?? "").join(",");
      if (arPlaceholders !== frPlaceholders) {
        mismatches.push(`${key}: ar=[${arPlaceholders}] fr=[${frPlaceholders}]`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("only uses known placeholders and leaves no stray braces", () => {
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", arCopy],
      ["fr", frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        const found = placeholders(value);
        for (const name of found) {
          if (!ALLOWED_PLACEHOLDERS.has(name)) problems.push(`${locale}.${key}: unknown {${name}}`);
        }
        const opens = value.split("{").length - 1;
        const closes = value.split("}").length - 1;
        if (opens !== found.length || closes !== found.length) {
          problems.push(`${locale}.${key}: stray brace`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

// Banned terms from docs/COPY.md §6. Arabic is matched with a word boundary
// (optionally after the definite article) so «تذكير» does not trip «ذكي».
const BANNED_AR = [
  "ليلة هنية",
  "تجربة استثنائية",
  "تجربة لا تُنسى",
  "حصري",
  "مميز",
  "راقي",
  "عصري",
  "ذكي",
  "ثوري",
  "اكتشف",
  "استمتع",
  "عيش التجربة",
  "الحل المثالي",
  "الحل الأمثل",
  "بكل سهولة",
  "في لمحة",
  "فرصة لا تعوض",
  "عرض لا يقاوم",
  "لا يفوتك",
  "آخر فرصة",
  "بأفضل سعر",
  "رقم 1",
  "الأفضل في الجزائر",
  "ضمان",
  "شفاء",
  "علاج",
  "يخلصك من الألم",
  "مجاني",
  "عملاءنا الكرام",
  "بإمكانك",
  "يرجى",
  "قم بـ",
  "نحن نقدم",
  "نسعى دائماً",
  "رضاكم يهمنا",
  "متاع",
  "برشا",
  "دابا",
] as const;

const BANNED_FR = [
  "Nuit Sereine",
  "exclusif",
  "premium",
  "haut de gamme",
  "solution idéale",
  "découvrez",
  "vivez l'expérience",
  "ne ratez pas",
  "offre exceptionnelle",
  "dernière chance",
  "meilleur prix",
  "n°1",
  "garanti",
  "guérit",
  "soigne",
  "sans douleur",
  "gratuit",
  "sans engagement",
  "nous vous invitons à",
  "n'hésitez pas à",
] as const;

/**
 * Per-key exceptions for the banned-terms gate. Nothing shipped needs one
 * today; if a legitimate value ever must mention a banned term (for example an
 * honest «sans SMS» absence), list the exact term here with a comment.
 */
const BANNED_TERM_ALLOWLIST: Record<string, readonly string[]> = {};

const ARABIC_MARKS = /[\u0640\u064b-\u065f\u0670]/gu;
const ARABIC_LETTER = /[\u0600-\u06ff]/u;

/**
 * Matches a banned term as a whole word: an optional Arabic nominal prefix
 * («الضمان» still trips «ضمان») and inflectional endings are allowed, but the
 * term must start a word, so «تذكير» never trips «ذكي».
 */
function hasBannedTerm(text: string, term: string): boolean {
  const arabic = ARABIC_LETTER.test(term);
  const normalized = (arabic ? text.replace(ARABIC_MARKS, "") : text).toLowerCase();
  const phrase = (arabic ? term.replace(ARABIC_MARKS, "") : term)
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/ /g, "\\s+");
  const prefix = arabic ? "(?:وال|بال|فال|كال|لل|ال|و|ف|ب|ل|ك)?" : "";
  const endBoundary = /[\p{L}]$/u.test(phrase) ? "" : "(?![\\p{L}\\p{N}])";
  return new RegExp(`(?<![\\p{L}\\p{N}])${prefix}${phrase}${endBoundary}`, "iu").test(normalized);
}

describe("banned terms and claims", () => {
  it("catches planted banned terms in both languages (gate self-check)", () => {
    expect(hasBannedTerm("هدية مميزة للزبون", "مميز")).toBe(true);
    expect(hasBannedTerm("الضمان سنة كاملة", "ضمان")).toBe(true);
    expect(hasBannedTerm("عرض حصري", "حصري")).toBe(true);
    expect(hasBannedTerm("Le cadeau exclusif", "exclusif")).toBe(true);
    expect(hasBannedTerm("garantie de 2 ans", "garanti")).toBe(true);
    expect(hasBannedTerm("نبعثلك تذكير واحد", "ذكي")).toBe(false);
    expect(hasBannedTerm("Nous vous invitons à revenir", "nous vous invitons à")).toBe(true);
  });

  it("ships no banned term from deck §6 in Arabic or French", () => {
    const hits: string[] = [];
    for (const [locale, terms, copy] of [
      ["ar", BANNED_AR, arCopy],
      ["fr", BANNED_FR, frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        for (const term of terms) {
          if (!hasBannedTerm(value, term)) continue;
          const allowed = (BANNED_TERM_ALLOWLIST[key] ?? []).some(
            (candidate) => candidate.toLowerCase() === term.toLowerCase(),
          );
          if (!allowed) hits.push(`${locale}.${key}: ${term}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  /**
   * Capability claims the product cannot make (deck §5): Wallet, location,
   * geofencing, automatic WhatsApp, SMS. `recover.sub` and `recover.note` name
   * the absence of an SMS code («بلا كود SMS»); that is an honest absence, not
   * an SMS capability claim, so those two keys are the only explicit exception.
   */
  const CAPABILITY_CLAIMS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
    { label: "Wallet", pattern: /wallet/iu },
    { label: "geolocation", pattern: /g[ée]olocalisation/iu },
    { label: "geofence", pattern: /geofence/iu },
    { label: "automatic sending", pattern: /automatique|automatic|أوتوماتيك|اوتوماتيك/iu },
    { label: "SMS", pattern: /sms/iu },
  ];

  const CAPABILITY_CLAIM_ALLOWLIST: Record<string, readonly string[]> = {
    "recover.sub": ["SMS"],
    "recover.note": ["SMS"],
  };

  function capabilityClaimProblems(copy: LeafMap): string[] {
    const problems: string[] = [];
    for (const [key, value] of Object.entries(copy)) {
      for (const claim of CAPABILITY_CLAIMS) {
        if (!claim.pattern.test(value)) continue;
        const allowed = (CAPABILITY_CLAIM_ALLOWLIST[key] ?? []).includes(claim.label);
        if (!allowed) problems.push(`${key}: ${claim.label}`);
      }
    }
    return problems;
  }

  it("ships no capability claim the product cannot make", () => {
    expect(capabilityClaimProblems(arCopy)).toEqual([]);
    expect(capabilityClaimProblems(frCopy)).toEqual([]);
  });

  it("applies the SMS allowlist only to the honest absence on recover", () => {
    expect(capabilityClaimProblems({ "claim.h1": "Code SMS pour vérifier" })).toEqual([
      "claim.h1: SMS",
    ]);
    expect(capabilityClaimProblems({ "recover.note": "Pas de code SMS." })).toEqual([]);
  });

  it("ships no unconfirmed proof or guarantee language", () => {
    const problems: string[] = [];
    const proof = /(?<![\d])(?:\+[\s\u00a0\u202f]?)?5[\s\u00a0\u202f]?000(?![\d])/u;
    const rating = /(?<![\d.,])4[.,]9(?![\d])/u;
    const guarantee = /ضمان|garanti/iu;

    for (const [locale, copy] of [
      ["ar", arCopy],
      ["fr", frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        if (proof.test(value)) problems.push(`${locale}.${key}: unconfirmed customer proof`);
        if (rating.test(value)) problems.push(`${locale}.${key}: unconfirmed rating`);
        if (guarantee.test(value)) problems.push(`${locale}.${key}: guarantee language`);
      }
    }
    expect(problems).toEqual([]);
  });
});

const CTA_KEY = /(?:\.cta|\.primary|\.next)$/;

function codePointLength(value: string): number {
  return [...value].length;
}

describe("copy limits", () => {
  it("keeps push titles ≤45, push bodies ≤120, WhatsApp ≤320, CTAs ≤28", () => {
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", arCopy],
      ["fr", frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        const length = codePointLength(value);
        if (/^push\..+\.title$/.test(key) && length > 45) {
          problems.push(`${locale}.${key}: title ${length} > 45`);
        }
        if (/^push\..+\.body$/.test(key) && length > 120) {
          problems.push(`${locale}.${key}: body ${length} > 120`);
        }
        if (key.startsWith("whatsapp.") && length > 320) {
          problems.push(`${locale}.${key}: WhatsApp ${length} > 320`);
        }
        if (CTA_KEY.test(key) && length > 28) {
          problems.push(`${locale}.${key}: CTA ${length} > 28`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("ships the four push templates and four WhatsApp messages", () => {
    for (const key of [
      "push.expiry.title",
      "push.expiry.body",
      "push.promise.title",
      "push.promise.body",
    ]) {
      expect(arCopy[key], key).toBeTruthy();
      expect(frCopy[key], key).toBeTruthy();
    }
    for (const key of [
      "whatsapp.expiryToday",
      "whatsapp.expiryTomorrow",
      "whatsapp.promise",
      "whatsapp.followUp",
    ]) {
      expect(arCopy[key], key).toBeTruthy();
      expect(frCopy[key], key).toBeTruthy();
    }
  });
});

describe("punctuation", () => {
  it("ships no exclamation mark anywhere", () => {
    const offenders = [
      ...Object.entries(arCopy).filter(([, value]) => value.includes("!")),
      ...Object.entries(frCopy).filter(([, value]) => value.includes("!")),
    ].map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it("keeps em dashes out of headlines, CTAs, push, and WhatsApp", () => {
    const offenders: string[] = [];
    for (const [locale, copy] of [
      ["ar", arCopy],
      ["fr", frCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        const shortCopy =
          key === "claim.h1" ||
          key === "poster.h1" ||
          CTA_KEY.test(key) ||
          key.startsWith("push.") ||
          key.startsWith("whatsapp.");
        if (shortCopy && value.includes("—")) offenders.push(`${locale}.${key}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * One primary action per screen is a design concern. The copy gate only checks
 * that every screen that needs one ships its primary action key in both
 * locales (the button label itself is length-checked above where applicable).
 */
const PRIMARY_ACTION_BY_SCREEN: Record<string, string> = {
  claim: "claim.cta",
  pass: "pass.primary",
  gift: "gift.primary",
  reminder: "reminder.cta",
  install: "install.android",
  recover: "recover.cta",
  privacy: "privacy.clearCta",
  queue: "queue.next",
  scan: "scan.manual",
  sheet: "sheet.openCard",
  visitors: "visitors.loadMore",
  settings: "settings.save",
  lock: "lock.cta",
  login: "login.cta",
  setup: "setup.next",
  today: "today.emptyPrimary",
  poster: "poster.scan",
};

describe("primary actions", () => {
  it("ships each screen's primary action key in both locales", () => {
    for (const [screen, key] of Object.entries(PRIMARY_ACTION_BY_SCREEN)) {
      expect(arCopy[key], `${screen} (ar) ${key}`).toBeTruthy();
      expect(frCopy[key], `${screen} (fr) ${key}`).toBeTruthy();
    }
  });
});

describe("v2.1 claim and pass additions (D1 §9)", () => {
  const D1_KEYS = [
    "claim.stepOne",
    "claim.summaryTitle",
    "claim.summaryPrice",
    "claim.summaryValidityLabel",
    "claim.summaryValidity",
    "claim.nameOptional",
    "claim.trustLine",
    "claim.trustPrivacy",
    "claim.errPhoneEmpty",
    "claim.retryIn",
    "claim.recover",
    "claim.reissueNotice",
    "claim.giftUsedNote",
    "pass.expiresLabel",
    "pass.expiredCta",
    "success.installTitle",
    "success.installBody",
    "success.reminderTitle",
    "success.reminderBody",
    "common.unnamedVisitor",
  ] as const;

  it("ships every new v2.1 customer key in both locales", () => {
    for (const key of D1_KEYS) {
      expect(arCopy[key], `ar ${key}`).toBeTruthy();
      expect(frCopy[key], `fr ${key}`).toBeTruthy();
    }
  });

  it("retires the keys the decimal dropped", () => {
    for (const key of ["claim.errName", "claim.micro", "claim.errRate"]) {
      expect(arCopy[key], `ar ${key}`).toBeUndefined();
      expect(frCopy[key], `fr ${key}`).toBeUndefined();
    }
  });

  it("keeps the shop console out of customer copy (two-app boundary)", () => {
    // DESIGN-QA P1-1: the privacy page linked to `/shop` via
    // `privacy.ownerLink`. The staff console is reached from its own app only.
    expect(arCopy["privacy.ownerLink"]).toBeUndefined();
    expect(frCopy["privacy.ownerLink"]).toBeUndefined();
    for (const key of Object.keys(arCopy)) {
      expect(key, key).not.toMatch(/^privacy\.owner/);
    }
  });

  it("never says the gift is free (D1 risk decision 1)", () => {
    const freeTerms = [
      "مجاني",
      "مجانا",
      "مجاناً",
      "بلا مقابل",
      "gratuit",
      "gratuite",
      "offert",
      "offerte",
    ];
    for (const localeCopy of [arCopy, frCopy]) {
      const value = localeCopy["claim.summaryPrice"] ?? "";
      for (const term of freeTerms) {
        expect(value.toLowerCase().includes(term), `${value} / ${term}`).toBe(
          false,
        );
      }
    }
    expect(arCopy["claim.summaryPrice"]).toBe("بلا دفع اليوم");
    expect(frCopy["claim.summaryPrice"]).toBe("Sans paiement aujourd'hui");
  });

  it("ships no experiment label to customers", () => {
    const offenders = Object.keys(arCopy).filter(
      (key) => key.startsWith("flags.experiment.") || key === "flags.experiment",
    );
    expect(offenders).toEqual([]);
  });
});

describe("formatHours", () => {
  it("pluralizes Arabic hours at the deck's boundaries", () => {
    const cases: Array<[number, string]> = [
      [1, "ساعة"],
      [2, "ساعتين"],
      [3, "3 ساعات"],
      [10, "10 ساعات"],
      [11, "11 ساعة"],
    ];
    for (const [hours, expected] of cases) {
      expect(formatHours("ar", hours)).toBe(expected);
    }
  });

  it("keeps French hours as {n} h", () => {
    for (const hours of [1, 2, 3, 10, 11]) {
      expect(formatHours("fr", hours)).toBe(`${hours} h`);
    }
  });

  it("rounds a partially elapsed hour up", () => {
    expect(formatHours("ar", 2.2)).toBe("3 ساعات");
    expect(formatHours("fr", 0.5)).toBe("1 h");
  });

  it("composes into the deck's {hours} templates", () => {
    expect(renderTemplate(ar.push.expiry.title, { hours: formatHours("ar", 2) })).toBe(
      "باقي ساعتين على هديتك",
    );
    expect(renderTemplate(ar.sheet.giftRemaining, { hours: formatHours("ar", 6) })).toBe(
      "باقي 6 ساعات",
    );
    expect(renderTemplate(fr.sheet.giftRemaining, { hours: formatHours("fr", 6) })).toBe(
      "Encore 6 h",
    );
    expect(renderTemplate(ar.today.reason.expiring, { hours: formatHours("ar", 11) })).toBe(
      "هدية تنتهي بعد 11 ساعة",
    );
    expect(renderTemplate(fr.today.reason.expiring, { hours: formatHours("fr", 11) })).toBe(
      "Cadeau expire dans 11 h",
    );
  });
});

describe("formatRemainingHours", () => {
  it("builds the pass countdown label in Arabic", () => {
    const cases: Array<[number, string]> = [
      [1, "باقي ساعة"],
      [2, "باقي ساعتين"],
      [3, "باقي 3 ساعات"],
      [10, "باقي 10 ساعات"],
      [11, "باقي 11 ساعة"],
    ];
    for (const [hours, expected] of cases) {
      expect(formatRemainingHours("ar", hours)).toBe(expected);
    }
  });

  it("builds the pass countdown label in French", () => {
    for (const hours of [1, 2, 3, 10, 11]) {
      expect(formatRemainingHours("fr", hours)).toBe(`Encore ${hours} h`);
    }
  });

  it("matches the deck's pass.remaining template on the 11+ form", () => {
    expect(formatRemainingHours("ar", 11)).toBe(renderTemplate(ar.pass.remaining, { hours: "11" }));
  });
});

describe("formatVisitors", () => {
  it("counts Arabic visitors at the deck's boundaries", () => {
    const cases: Array<[number, string]> = [
      [1, "1 زائر"],
      [2, "2 زائرين"],
      [3, "3 زوار"],
      [10, "10 زوار"],
      [11, "11 زائر"],
    ];
    for (const [count, expected] of cases) {
      expect(formatVisitors("ar", count)).toBe(expected);
    }
  });

  it("counts French visitors", () => {
    expect(formatVisitors("fr", 1)).toBe("1 visiteur");
    for (const count of [2, 3, 10, 11]) {
      expect(formatVisitors("fr", count)).toBe(`${count} visiteurs`);
    }
  });
});

describe("formatExpiry", () => {
  // Tuesday 15 December 2026, 10:00 in Africa/Algiers.
  const now = new Date("2026-12-15T10:00:00+01:00");

  it("renders today, tomorrow, and the weekday in Arabic", () => {
    expect(formatExpiry("ar", "2026-12-15T14:30:00+01:00", now)).toBe("اليوم 14:30");
    expect(formatExpiry("ar", "2026-12-16T09:05:00+01:00", now)).toBe("غداً 09:05");
    expect(formatExpiry("ar", "2026-12-17T14:30:00+01:00", now)).toBe("الخميس 14:30");
  });

  it("renders today, tomorrow, and the weekday in French", () => {
    expect(formatExpiry("fr", "2026-12-15T14:30:00+01:00", now)).toBe("aujourd'hui 14 h 30");
    expect(formatExpiry("fr", "2026-12-16T09:05:00+01:00", now)).toBe("demain 9 h 05");
    expect(formatExpiry("fr", "2026-12-17T14:30:00+01:00", now)).toBe("jeudi 14 h 30");
  });

  it("compares Algiers calendar days, not the UTC day", () => {
    // 23:30 UTC is already 00:30 the next day in Algiers.
    const algiersNow = new Date("2026-12-14T23:30:00Z");
    expect(formatExpiry("ar", "2026-12-15T13:30:00Z", algiersNow)).toBe("اليوم 14:30");
    expect(formatExpiry("fr", "2026-12-15T13:30:00Z", algiersNow)).toBe("aujourd'hui 14 h 30");
  });
});

// ---------------------------------------------------------------------------
// v2.1 shop application copy — lib/i18n/v2/shop.ts + messages.ts
// ---------------------------------------------------------------------------
// The shop bundle is additive: it holds the v2.1 surfaces from
// docs/design/v2-1/09-copy.md minus the §9 claim/pass checkout rows, which are
// owned by E6 and live in customer.ts.
// ---------------------------------------------------------------------------

const shopArCopy = collectLeaves(getShopCopy("ar"));
const shopFrCopy = collectLeaves(getShopCopy("fr"));

const SHOP_EXPECTED_ROOTS = [
  "automation",
  "bulk",
  "consent",
  "empty",
  "error",
  "filters",
  "flags",
  "messages",
  "onboarding",
  "people",
  "person",
  "playbook",
  "push",
  "scan",
  "segments",
  "settings",
  "sheet",
  "shop",
  "staff",
  "tags",
  "templates",
  "today",
  "visitors",
] as const;

// Existing customer placeholders plus the v2.1 additions from the deck §12.
const SHOP_ALLOWED_PLACEHOLDERS = new Set([
  ...ALLOWED_PLACEHOLDERS,
  "accepted",
  "amount",
  "approved",
  "ar",
  "date",
  "days",
  "delivered",
  "device",
  "done",
  "failed",
  "fr",
  "gift",
  "label",
  "locale",
  "m",
  "pending",
  "phone",
  "queued",
  "reason",
  "result",
  "role",
  "scheduled",
  "skipped",
  "source",
  "staff",
  "status",
  "trigger",
  "verb",
]);

/**
 * Automatic-WhatsApp wording is only allowed as a named state or capability
 * label, never as a promise that a message sends itself. These are the only
 * approved keys; a new key that mentions automation fails the gate until the
 * copy deck adds it here with the enabled state.
 */
const SHOP_AUTOMATIC_ALLOWED_KEYS = new Set([
  "consent.noAutoReply",
  "consent.stopLineAdded",
  "flags.cloudOff",
  "flags.cloudOn",
  "messages.cloudOff",
  "messages.message.stopLine",
  "playbook.default.hint",
  "settings.messages.cloud",
  "settings.security.autoLock",
  "today.health.cloudOff",
  "today.health.cloudOn",
]);

describe("v2.1 shop copy shape", () => {
  it("ships the approved shop namespaces", () => {
    expect(Object.keys(getShopCopy("ar")).sort()).toEqual([...SHOP_EXPECTED_ROOTS]);
    expect(Object.keys(getShopCopy("fr")).sort()).toEqual([...SHOP_EXPECTED_ROOTS]);
  });

  it("ships 886 leaves per locale: 886 deck rows minus the 28 E6 claim/pass keys, plus the 24 settings labels Home/Settings need, plus 4 v2.1 additions (2 More logout labels, 2 Home arrivals labels)", () => {
    expect(Object.keys(shopArCopy)).toHaveLength(886);
    expect(Object.keys(shopFrCopy)).toHaveLength(886);
  });

  it("keeps the E6-owned checkout roots out of the shop bundle", () => {
    for (const root of ["claim", "pass", "success", "common"]) {
      expect(Object.keys(getShopCopy("ar"))).not.toContain(root);
    }
  });

  it("has AR/FR deep-key parity", () => {
    const arKeys = new Set(Object.keys(shopArCopy));
    const frKeys = new Set(Object.keys(shopFrCopy));
    expect([...arKeys].filter((key) => !frKeys.has(key))).toEqual([]);
    expect([...frKeys].filter((key) => !arKeys.has(key))).toEqual([]);
  });

  it("has only non-empty, trimmed string leaves", () => {
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        expect(typeof value, `${locale}.${key}`).toBe("string");
        expect(value.length, `${locale}.${key}`).toBeGreaterThan(0);
        expect(value.trim(), `${locale}.${key}`).toBe(value);
      }
    }
  });

  it("resolves the shop dictionary by locale", () => {
    expect(getShopCopy("ar")).toBe(getShopCopy("ar"));
    expect(getShopCopy("fr")).toBe(getShopCopy("fr"));
  });
});

describe("v2.1 shop placeholders", () => {
  it("uses the same placeholder set in AR and FR for every key", () => {
    const mismatches: string[] = [];
    for (const key of Object.keys(shopArCopy)) {
      const arPlaceholders = placeholders(shopArCopy[key] ?? "").join(",");
      const frPlaceholders = placeholders(shopFrCopy[key] ?? "").join(",");
      if (arPlaceholders !== frPlaceholders) {
        mismatches.push(`${key}: ar=[${arPlaceholders}] fr=[${frPlaceholders}]`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("only uses known placeholders and leaves no stray braces", () => {
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        const found = placeholders(value);
        for (const name of found) {
          if (!SHOP_ALLOWED_PLACEHOLDERS.has(name)) {
            problems.push(`${locale}.${key}: unknown {${name}}`);
          }
        }
        const opens = value.split("{").length - 1;
        const closes = value.split("}").length - 1;
        if (opens !== found.length || closes !== found.length) {
          problems.push(`${locale}.${key}: stray brace`);
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe("v2.1 shop banned terms and claims", () => {
  it("ships no banned term from deck §6 in Arabic or French", () => {
    const hits: string[] = [];
    for (const [locale, terms, copy] of [
      ["ar", BANNED_AR, shopArCopy],
      ["fr", BANNED_FR, shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        for (const term of terms) {
          if (hasBannedTerm(value, term)) hits.push(`${locale}.${key}: ${term}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("never promises a free gift or a discount", () => {
    const freeTerms = [/مجاني/u, /مجانا/u, /gratuit/iu, /offert/iu];
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        for (const term of freeTerms) {
          if (term.test(value)) problems.push(`${locale}.${key}: ${term}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("never frames sending as bulk or one tap", () => {
    const bulkTerms = [/one[-\s]?tap/iu, /بضغطة/u, /إرسال جماعي/u, /envoi group/iu];
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        for (const term of bulkTerms) {
          if (term.test(value)) problems.push(`${locale}.${key}: ${term}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("never guarantees delivery, a warranty, or a rating/customer count", () => {
    const guaranteeTerms = [
      /ضمان/u,
      /garanti/iu,
      /livraison garantie/iu,
      /توصيل مضمون/u,
      /(?<![\d.,])4[.,]9(?![\d])/u,
      /(?<![\d])(?:\+[\s\u00a0\u202f]?)?5[\s\u00a0\u202f]?000(?![\d])/u,
    ];
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        for (const term of guaranteeTerms) {
          if (term.test(value)) problems.push(`${locale}.${key}: ${term}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("only names automatic WhatsApp in the approved state or label keys", () => {
    const automatic = /تلقائي|automatique|automatiquement|automatic/iu;
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        if (automatic.test(value) && !SHOP_AUTOMATIC_ALLOWED_KEYS.has(key)) {
          problems.push(`${locale}.${key}: automatic wording`);
        }
      }
    }
    expect(problems).toEqual([]);
    // The Cloud state must read as disabled, not as an active promise.
    expect(shopArCopy["messages.cloudOff"]).toContain("ماشي مفعّل");
    expect(shopFrCopy["messages.cloudOff"]).toContain("désactivé");
  });

  it("ships a delivery vocabulary that never equates push with delivered", () => {
    for (const key of [
      "messages.status.queued",
      "messages.status.accepted",
      "messages.status.delivered",
      "messages.status.failed",
      "messages.status.skipped",
      "messages.status.unconfirmed",
      "messages.status.pushSent",
    ]) {
      expect(shopArCopy[key], key).toBeTruthy();
      expect(shopFrCopy[key], key).toBeTruthy();
    }
    expect(shopArCopy["messages.status.delivered"]).toBe("توصّل");
    expect(shopFrCopy["messages.status.delivered"]).toBe("Livré");
    expect(shopArCopy["messages.status.pushSent"]).not.toContain("توصّل");
    expect(shopFrCopy["messages.status.pushSent"]?.toLowerCase()).not.toContain("livr");
  });
});

describe("v2.1 shop limits and punctuation", () => {
  it("keeps CTAs ≤28, staff push ≤45/120, and message defaults ≤320", () => {
    const problems: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        const length = codePointLength(value);
        if (CTA_KEY.test(key) && length > 28) problems.push(`${locale}.${key}: CTA ${length}`);
        if (/^push\..+\.title$/.test(key) && length > 45) {
          problems.push(`${locale}.${key}: push title ${length}`);
        }
        if (/^push\..+\.body$/.test(key) && length > 120) {
          problems.push(`${locale}.${key}: push body ${length}`);
        }
        if (/^playbook\..+\.default$/.test(key) && length > 320) {
          problems.push(`${locale}.${key}: message ${length}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("ships no exclamation mark", () => {
    const offenders = [
      ...Object.entries(shopArCopy).filter(([, value]) => value.includes("!")),
      ...Object.entries(shopFrCopy).filter(([, value]) => value.includes("!")),
    ].map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it("keeps em dashes out of short copy except the ADR app name", () => {
    const offenders: string[] = [];
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      for (const [key, value] of Object.entries(copy)) {
        if (key === "shop.appName") continue;
        const shortCopy =
          CTA_KEY.test(key) || key.startsWith("push.") || key.startsWith("playbook.");
        if (shortCopy && value.includes("—")) offenders.push(`${locale}.${key}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * DESIGN-QA P1-7: the claim's legal sentence shipped as «ما تت بدلش بالنقود» —
 * a split «تت» plus a bare «بدلش». The banned-terms gate cannot catch Arabic
 * grammar, so this lint pins the two shapes that actually broke and the
 * readable condition the contract now ships (AR/FR meaning parity included).
 */
describe("Darja copy lint (DESIGN-QA P1-7)", () => {
  const arBundles: Record<string, LeafMap> = { customer: arCopy, shop: shopArCopy };

  it("never splits the negated form «تتبدّلش» and never ships a bare «بدلش»", () => {
    const problems: string[] = [];
    for (const [bundle, copy] of Object.entries(arBundles)) {
      for (const [key, value] of Object.entries(copy)) {
        // «تت» as a standalone word (the broken split), not the end of a
        // legitimate word such as «فاتت مدة».
        if (/(?<![\p{L}])تت\s/u.test(value)) problems.push(`${bundle}.${key}: split «تت»`);
        if (/(?<!تتبدّل)بدلش/u.test(value)) {
          problems.push(`${bundle}.${key}: bare «بدلش»`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("ships the offer's exchange condition in readable Darja, at FR parity", () => {
    for (const key of ["claim.conditions", "gift.conditions"]) {
      expect(arCopy[key], `ar ${key}`).toContain("ما تتبدّلش بالنقود");
      expect(arCopy[key], `ar ${key}`).not.toContain("ما تت بدلش");
    }
    expect(arCopy["claim.conditions"]).not.toContain("ما تت بدلش");
    // The French deck row is "Non échangeable contre de l'argent." — the fixed
    // Arabic says the same thing, so behavior and meaning stay in parity.
    expect(frCopy["claim.conditions"]).toContain("Non échangeable contre de l'argent");
    expect(frCopy["gift.conditions"]).toContain("Non échangeable contre de l'argent");
  });
});

/**
 * DESIGN-QA P1-8: Home read «اليوم: 5 زوار» next to «وصلو اليوم … ما كانش زوار
 * اليوم», i.e. the day's visitor count and the arrival/outcome list used the
 * same wording for two different metrics. The subtitle now carries its own
 * label and the outcome list has its own empty line.
 */
describe("Home counter wording (DESIGN-QA P1-8)", () => {
  it("labels the day's visitors with their own string, not the screen title", () => {
    expect(shopArCopy["today.todayLabel"]).toBe("اليوم");
    // FR used the screen name («Accueil: 5 visiteurs»), which is not a date.
    expect(shopFrCopy["today.todayLabel"]).toBe("Aujourd'hui");
  });

  it("never uses the visitors empty line for the outcome list", () => {
    for (const [locale, copy] of [
      ["ar", shopArCopy],
      ["fr", shopFrCopy],
    ] as const) {
      expect(copy["today.emptyResults"], locale).toBeTruthy();
      expect(copy["today.emptyResults"], locale).not.toBe(copy["today.empty"]);
    }
    expect(shopArCopy["today.emptyResults"]).not.toContain("زوار");
    expect(shopFrCopy["today.emptyResults"]).not.toContain("client");
  });
});
