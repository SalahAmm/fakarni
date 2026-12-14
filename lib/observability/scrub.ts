import { createHash } from "node:crypto";

/**
 * PII scrubbing and stable fingerprinting for server-side error capture
 * (ADR 0011, task-19). Pure functions only: no I/O and no `server-only`
 * import, so the rules can be unit tested. The only writer to
 * `system_errors` is `lib/observability/errors.ts`, which is server-only and
 * never throws.
 *
 * Redaction markers are deliberately greppable in the table:
 * `[email]`, `[phone]`, `[token]`, `[id]`, `[redacted]`, `[name]`,
 * `[credentials]`.
 *
 * SLO note: captured errors are an internal signal, not a customer SLA. The
 * operating targets (99.5% monthly `/api/health` readiness, writer must never
 * take the request path down) live in docs/audit/V2-1/OBSERVABILITY.md.
 */

/** Longest stored `message`; the column is `text`, but rows stay small. */
export const MAX_MESSAGE_LENGTH = 1000;
/** Longest stored `stack`. Stacks are secondary evidence, never the primary. */
export const MAX_STACK_LENGTH = 4000;
/** Longest stored `path`; normalized route patterns are short. */
export const MAX_PATH_LENGTH = 200;
/** Metadata is a diagnostic hint, not a payload. */
export const MAX_METADATA_ENTRIES = 10;
export const MAX_METADATA_VALUE_LENGTH = 120;
const MAX_METADATA_SUFFIX_LENGTH = 300;
const MAX_PATH_SEGMENT_LENGTH = 80;

// Order matters: structured values are redacted before the generic token and
// digit rules, so a token in `token=...` reads `[redacted]` instead of `[token]`.
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const URL_CREDENTIALS_RE = /\/\/[^/\s:@]+:[^/\s@]+@/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g;
const BEARER_RE = /\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const SECRET_ASSIGNMENT_RE =
  /\b(api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|token|secret|password|passwd|pwd|pin|authorization|cookie|set-cookie|session[_-]?id|session|otp)\b\s*[:=]\s*["']?[^\s"',;}{\]]{3,}/gi;
const NAME_ASSIGNMENT_RE =
  /\b(full[_-]?name|first[_-]?name|last[_-]?name|name|nom|pr[ée]nom)\b\s*[:=]\s*["']?[^\s"',;|}\n]{1,80}/gi;
const NAME_ASSIGNMENT_AR_RE = /(?:الاسم|اسم)\s*[:=]\s*[^\s"',;|}\n]{1,80}/gu;
const E164_RE = /\+\d[\d\s().-]{6,}\d/g;
const LOCAL_PHONE_RE = /(?<!\d)0[5-7](?:[\s.-]?\d){8}(?!\d)/g;
const ARABIC_DIGITS_RE = /[\u0660-\u0669\u06f0-\u06f9]{6,}/g;
const LONG_TOKEN_RE = /\b[A-Za-z0-9_-]{24,}\b/g;
const LONG_DIGITS_RE = /\b\d{9,}\b/g;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST_UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const DIGEST_NUMBER_RE = /\d{4,}/g;
const NUMERIC_SEGMENT_RE = /^\d+$/;
const DYNAMIC_TOKEN_SEGMENT_RE = /^[A-Za-z0-9_-]{20,}$/;

/** Metadata keys a caller may attach. Unknown keys are dropped, never stored. */
const ALLOWED_METADATA_KEYS: ReadonlySet<string> = new Set([
  "attempt",
  "code",
  "durationMs",
  "job",
  "method",
  "nextDigest",
  "provider",
  "release",
  "renderSource",
  "requestId",
  "routePattern",
  "routeType",
  "routerKind",
  "runtime",
  "stage",
  "status",
  "table",
]);

export type SafeMetadata = Record<string, string | number | boolean | null | undefined>;

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  if (maxLength <= 1) return value.slice(0, Math.max(0, maxLength));
  return `${value.slice(0, maxLength - 1)}…`;
}

function redact(input: string): string {
  return input
    .replace(CONTROL_CHARS_RE, "")
    .replace(URL_CREDENTIALS_RE, "//[credentials]@")
    .replace(EMAIL_RE, "[email]")
    .replace(JWT_RE, "[token]")
    .replace(BEARER_RE, "Bearer [token]")
    .replace(SECRET_ASSIGNMENT_RE, "$1=[redacted]")
    .replace(NAME_ASSIGNMENT_RE, "[name]=[redacted]")
    .replace(NAME_ASSIGNMENT_AR_RE, "[name]=[redacted]")
    .replace(E164_RE, "[phone]")
    .replace(LOCAL_PHONE_RE, "[phone]")
    .replace(ARABIC_DIGITS_RE, "[id]")
    .replace(LONG_TOKEN_RE, "[token]")
    .replace(LONG_DIGITS_RE, "[id]");
}

/** One-line, length-bounded, PII-scrubbed text (error messages, metadata). */
export function scrubText(input: string, maxLength: number = MAX_MESSAGE_LENGTH): string {
  if (typeof input !== "string" || input.length === 0) return "";
  const scrubbed = redact(input).replace(/\s+/g, " ").trim();
  return truncate(scrubbed, maxLength);
}

/** Multi-line stack: keeps newlines for readability, applies the same rules. */
export function scrubStack(
  stack: string | null | undefined,
  maxLength: number = MAX_STACK_LENGTH,
): string | null {
  if (typeof stack !== "string") return null;
  const scrubbed = redact(stack)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  if (!scrubbed) return null;
  return truncate(scrubbed, maxLength);
}

function normalizePathSegment(segment: string): string {
  if (!segment) return "";
  if (UUID_RE.test(segment)) return ":id";
  if (NUMERIC_SEGMENT_RE.test(segment)) return ":id";
  if (DYNAMIC_TOKEN_SEGMENT_RE.test(segment)) return ":token";
  return scrubText(segment, MAX_PATH_SEGMENT_LENGTH).replace(/\s+/g, "-");
}

/**
 * Normalizes a request path or route pattern for the `path` column: strips
 * origin/query/hash, replaces ids and card-like tokens with `:id`/`:token`,
 * validates a leading slash and bounds the length. Query strings are dropped
 * entirely so a `?phone=`/`?token=` value can never reach the table.
 */
export function normalizeErrorPath(rawPath: string | null | undefined): string {
  if (typeof rawPath !== "string") return "/unknown";
  let value = rawPath.trim();
  if (!value) return "/unknown";

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      // Keep the raw value; the scrubbers below still apply.
    }
  }

  const queryIndex = value.indexOf("?");
  if (queryIndex >= 0) value = value.slice(0, queryIndex);
  const hashIndex = value.indexOf("#");
  if (hashIndex >= 0) value = value.slice(0, hashIndex);

  if (!value.startsWith("/")) value = `/${value}`;

  const segments = value.split("/").map(normalizePathSegment);
  value = segments.join("/").replace(/\/{2,}/g, "/");
  if (value.length > 1) value = value.replace(/\/+$/, "");

  return truncate(scrubText(value, MAX_PATH_LENGTH), MAX_PATH_LENGTH);
}

/**
 * Stable grouping key (32 hex chars of SHA-256). Volatile ids, UUIDs and long
 * numbers are canonicalized first, so the same failure on different customers
 * keeps the same digest. Next's per-render `error.digest` is *not* stable, so
 * it is stored as `nextDigest` metadata for correlation instead.
 */
export function stableDigest(parts: readonly string[]): string {
  const canonical = parts
    .map((part) => part.replace(DIGEST_UUID_RE, ":id").replace(DIGEST_NUMBER_RE, "#"))
    .join("\u0000");
  return createHash("sha256").update(canonical, "utf8").digest("hex").slice(0, 32);
}

function metadataValue(raw: string | number | boolean | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  let value: string;
  if (typeof raw === "string") value = raw;
  else if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return null;
    value = String(raw);
  } else if (typeof raw === "boolean") value = raw ? "true" : "false";
  else return null;

  const scrubbed = scrubText(value, MAX_METADATA_VALUE_LENGTH).replace(/\s+/g, "_");
  return scrubbed.length > 0 ? scrubbed : null;
}

/**
 * Allowlisted, scrubbed, deterministically ordered metadata. Callers pass
 * structural facts only (`method`, `status`, `routeType`, `nextDigest`, …);
 * customer fields such as `name`, `phone`, `email` are not on the allowlist
 * and are silently dropped even if a future caller tries.
 */
export function sanitizeMetadata(
  metadata: SafeMetadata | null | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!metadata) return result;

  let entries = 0;
  for (const [key, raw] of Object.entries(metadata)) {
    if (entries >= MAX_METADATA_ENTRIES) break;
    if (!ALLOWED_METADATA_KEYS.has(key)) continue;
    const value = metadataValue(raw);
    if (value === null) continue;
    result[key] = value;
    entries += 1;
  }

  return Object.fromEntries(
    Object.entries(result).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
  );
}

/** `""` or `" | meta: key=value key=value"` for the composed message. */
export function formatMetadata(metadata: Record<string, string>): string {
  const keys = Object.keys(metadata);
  if (keys.length === 0) return "";

  const pairs: string[] = [];
  let length = 0;
  for (const [key, value] of Object.entries(metadata)) {
    const pair = `${key}=${value}`;
    if (length + pair.length + 1 > MAX_METADATA_SUFFIX_LENGTH) break;
    pairs.push(pair);
    length += pair.length + 1;
  }
  if (pairs.length === 0) return "";
  return ` | meta: ${pairs.join(" ")}`;
}
