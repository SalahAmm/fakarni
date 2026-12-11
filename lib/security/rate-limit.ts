import "server-only";

import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

import { getWriteDb } from "@/lib/db/write";
import { getSessionSecret } from "@/lib/env";

export type RateLimitOptions = {
  action: string;
  identity: string;
  limit: number;
  windowSeconds: number;
  blockSeconds?: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function hashedIdentity(identity: string): string {
  return createHash("sha256")
    .update(`${getSessionSecret()}:${identity}`)
    .digest("hex");
}

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? "unknown";
}

export async function checkRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const { action, identity, limit, windowSeconds, blockSeconds = windowSeconds } = options;
  const key = `${action}:${hashedIdentity(identity)}`;
  const db = getWriteDb();
  const now = new Date();
  const blockUntil = new Date(now.getTime() + blockSeconds * 1000);
  const windowStart = new Date(now.getTime() - windowSeconds * 1000);

  const result = await db
    .execute(sql`
    INSERT INTO rate_limits (key, count, window_start, blocked_until)
    VALUES (${key}, 1, now(), NULL)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.blocked_until IS NOT NULL AND rate_limits.blocked_until > now() THEN rate_limits.count
        WHEN rate_limits.window_start < ${windowStart} THEN 1
        ELSE rate_limits.count + 1
      END,
      window_start = CASE
        WHEN rate_limits.blocked_until IS NOT NULL AND rate_limits.blocked_until > now() THEN rate_limits.window_start
        WHEN rate_limits.window_start < ${windowStart} THEN now()
        ELSE rate_limits.window_start
      END,
      blocked_until = CASE
        WHEN rate_limits.blocked_until IS NOT NULL AND rate_limits.blocked_until > now() THEN rate_limits.blocked_until
        WHEN rate_limits.window_start < ${windowStart} THEN NULL
        WHEN rate_limits.count + 1 > ${limit} THEN ${blockUntil}
        ELSE NULL
      END
    RETURNING count, blocked_until
  `)
    .catch((error: unknown) => {
      // A database hiccup must not block the claim or the owner login. The
      // customer-facing action still has validation and dedupe guards.
      console.error("rate_limit_unavailable", error);
      return { rows: [] as Array<Record<string, unknown>> };
    });

  const row = result.rows[0] as
    | { count: number | string; blocked_until: string | Date | null }
    | undefined;
  const count = Number(row?.count ?? 1);
  const blockedUntil = row?.blocked_until ? new Date(row.blocked_until) : null;
  const retryAfterSeconds = blockedUntil
    ? Math.max(1, Math.ceil((blockedUntil.getTime() - now.getTime()) / 1000))
    : 0;

  return {
    allowed: !blockedUntil,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds,
  };
}

export async function cleanupRateLimits(): Promise<void> {
  const db = getWriteDb();
  await db.execute(sql`
    DELETE FROM rate_limits
    WHERE (blocked_until IS NULL OR blocked_until < now() - interval '1 hour')
      AND window_start < now() - interval '1 day'
  `);
}
