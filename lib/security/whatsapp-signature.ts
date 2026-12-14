import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * WhatsApp Cloud webhook verification (Meta Graph API).
 *
 * Two independent checks guard the endpoint:
 * - the GET handshake compares `hub.verify_token` with the configured token;
 * - every POST carries `X-Hub-Signature-256`, an HMAC-SHA256 of the raw request
 *   body keyed with the app secret. The body must be verified before it is
 *   parsed, so a forged payload can never reach the database.
 *
 * Kept free of `server-only` so the pure comparison is unit-testable; callers
 * are route handlers only.
 */

function safeEqualText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** `hub.verify_token` check for the GET subscription handshake. */
export function verifyWebhookToken(provided: string | null, expected: string | null): boolean {
  if (!provided || !expected) return false;
  return safeEqualText(provided, expected);
}

/**
 * `X-Hub-Signature-256: sha256=<hex>` check over the exact raw body bytes.
 * Missing signature, missing secret, malformed header or wrong digest all
 * return false — never throw.
 */
export function verifyWhatsAppSignature(input: {
  rawBody: string;
  signature: string | null;
  appSecret: string | null;
  /** Defaults to sha256; Meta currently uses sha256 only. */
  algorithm?: "sha256";
}): boolean {
  const { rawBody, signature, appSecret } = input;
  if (!signature || !appSecret) return false;
  const prefix = `${input.algorithm ?? "sha256"}=`;
  if (!signature.startsWith(prefix)) return false;
  const provided = signature.slice(prefix.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = createHmac(input.algorithm ?? "sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  return safeEqualText(provided, expected);
}
