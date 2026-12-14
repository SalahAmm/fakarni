import { NextResponse, type NextRequest } from "next/server";

import { SHOP_PATH_HEADER } from "@/lib/auth/next";
import {
  AB_COOKIE,
  AB_COOKIE_MAX_AGE_SECONDS,
  ATTEMPT_COOKIE,
  ATTEMPT_MAX_AGE_SECONDS,
  CLAIM_EXPERIMENT,
  createAttemptId,
  funnelDisabled,
  parseAttemptId,
  parseVariantCookie,
} from "@/lib/funnel/experiment";

function isShopPath(pathname: string): boolean {
  return pathname === "/shop" || pathname.startsWith("/shop/");
}

/**
 * Request proxy (Next 16 `proxy.ts`).
 *
 * 1. `/shop/*` — stamp the requested path on a request header so the staff guard
 *    can send an unauthenticated deep link to `/shop/login?next=…` instead of the
 *    bare PIN wall (QA-RUN-2: `/shop/messages` dropped its target). The value is
 *    re-sanitized by `safeShopNext` in the guard, so it is not an open redirect.
 *
 * 2. Customer claim (ADR 0011 / D1 §10), only on `GET /{ar|fr}/claim`:
 *    two first-party cookies.
 *    - `fakarni_att` — 32 hex attempt id, HttpOnly, Lax, 30 min, path `/`. It lets
 *      the server `claim_view` and the client `claim_start`/`claim_submit` share
 *      one id for deduplication.
 *    - `fakarni_ab` — sticky `claim_v21.a|b` arm, 90 days, path `/`; assigned
 *      once and never rewritten, so a customer cannot flip arms mid-experiment.
 *
 *    Both are no-ops when `FUNNEL_DISABLED=1` (rollback = serve the frozen screen
 *    again and stop collecting attempts). No PII, no third party.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;

  if (isShopPath(pathname)) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(SHOP_PATH_HEADER, `${pathname}${search}`);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const response = NextResponse.next();
  if (funnelDisabled()) return response;
  if (request.method !== "GET") return response;

  if (!parseAttemptId(request.cookies.get(ATTEMPT_COOKIE)?.value)) {
    response.cookies.set(ATTEMPT_COOKIE, createAttemptId(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ATTEMPT_MAX_AGE_SECONDS,
    });
  }

  if (!parseVariantCookie(request.cookies.get(AB_COOKIE)?.value)) {
    const variant = Math.random() < 0.5 ? "a" : "b";
    response.cookies.set(AB_COOKIE, `${CLAIM_EXPERIMENT}.${variant}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: AB_COOKIE_MAX_AGE_SECONDS,
    });
  }

  return response;
}

export const config = {
  matcher: ["/(ar|fr)/claim", "/shop/:path*"],
};
