const CARD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const VOUCHER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomFromAlphabet(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    // Node's test/runtime fallback. Never used in the browser path.
    for (let index = 0; index < length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  let result = "";
  for (const byte of bytes) {
    const index = byte % alphabet.length;
    result += alphabet[index] ?? "A";
  }
  return result;
}

export function createCardToken(): string {
  return randomFromAlphabet(16, CARD_ALPHABET);
}

export function createReferralCode(): string {
  return randomFromAlphabet(6, REFERRAL_ALPHABET);
}

export function createVoucherCode(): string {
  return `VIP-${randomFromAlphabet(6, VOUCHER_ALPHABET)}`;
}

export function createProductPublicId(): string {
  return randomFromAlphabet(8, CARD_ALPHABET);
}

export function normalizeReferralCode(input: string | null | undefined): string | null {
  if (!input) return null;
  const value = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return value.length >= 4 && value.length <= 12 ? value : null;
}

export function isWellFormedCardToken(token: string): boolean {
  return /^[A-Z0-9]{16}$/.test(token);
}
