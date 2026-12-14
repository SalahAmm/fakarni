/**
 * Channel consent rules (v2).
 *
 * Pure helpers shared by the claim/staff-claim actions, the push subscription
 * routes, the reminder preferences action and the WhatsApp webhook. No
 * database, no clock: every instant is passed in, every patch is a plain object
 * the caller merges into a Drizzle update.
 *
 * The stored model is evidence-based:
 * - `whatsappOptIn` / `pushOptIn` are the current flags.
 * - `whatsappOptInAt` / `pushOptInAt` record when the customer consented.
 * - `whatsappOptOutAt` records withdrawal; consent is live only when the
 *   latest opt-in is after the latest opt-out (`hasWhatsappConsent`).
 * - `consentVersion` increments on every change and `consentSource` names the
 *   surface that captured it.
 */

export const CONSENT_SOURCES = ["claim", "card", "counter", "webhook"] as const;
export type ConsentSource = (typeof CONSENT_SOURCES)[number];

/** Monotonic consent version: never negative, never reused. */
export function nextConsentVersion(current: number): number {
  const value = Number.isFinite(current) ? Math.trunc(current) : 0;
  return Math.max(0, value) + 1;
}

export type PushConsentPatch = {
  pushOptIn: boolean;
  pushOptInAt?: Date;
  consentSource: ConsentSource;
};

/** Push opt-in (captured on the reminder sheet tap) / opt-out (sheet toggle). */
export function pushConsentPatch(
  optIn: boolean,
  at: Date,
  source: ConsentSource = "card",
): PushConsentPatch {
  return optIn
    ? { pushOptIn: true, pushOptInAt: at, consentSource: source }
    : { pushOptIn: false, consentSource: source };
}

export type WhatsappConsentPatch = {
  whatsappOptIn: boolean;
  whatsappOptInAt?: Date;
  whatsappOptOutAt?: Date | null;
  /** Legacy claim column, kept in step with WhatsApp consent. */
  consentAt?: Date | null;
  consentSource: ConsentSource;
};

/**
 * WhatsApp opt-in / opt-out.
 *
 * Re-opting in clears the withdrawal instant so the flags tell one story; the
 * old `consentAt` legacy column mirrors the transactional consent the v1 claim
 * form wrote.
 */
export function whatsappConsentPatch(
  optIn: boolean,
  at: Date,
  source: ConsentSource = "card",
): WhatsappConsentPatch {
  return optIn
    ? {
        whatsappOptIn: true,
        whatsappOptInAt: at,
        whatsappOptOutAt: null,
        consentAt: at,
        consentSource: source,
      }
    : {
        whatsappOptIn: false,
        whatsappOptOutAt: at,
        consentAt: null,
        consentSource: source,
      };
}

/**
 * Words that withdraw WhatsApp consent when a customer sends them to the shop
 * number. Matching is accent/punctuation-insensitive and requires the message
 * to be the stop word alone: «STOP» quoted inside a sentence is not an opt-out.
 */
export const WHATSAPP_STOP_WORDS = [
  "stop",
  "unsubscribe",
  "إيقاف",
  "ايقاف",
  "توقف",
  "لا ترسل",
  "arreter",
  "désabonner",
  "desabonner",
] as const;

function normalizeWords(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when an inbound WhatsApp message is an opt-out request. */
export function isWhatsappStopText(text: string): boolean {
  const normalized = normalizeWords(text ?? "");
  if (!normalized) return false;
  return WHATSAPP_STOP_WORDS.some((word) => normalized === normalizeWords(word));
}
