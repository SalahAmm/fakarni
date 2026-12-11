import "server-only";

import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

import { getSessionSecret, isProduction } from "@/lib/env";

export const ADMIN_COOKIE = "fakarni_admin";
export const CUSTOMER_COOKIE = "fakarni_customer";

const ISSUER = "fakarni";
const ADMIN_AUDIENCE = "fakarni-admin";
const CUSTOMER_AUDIENCE = "fakarni-customer";
const ADMIN_SHORT_MAX_AGE = 60 * 60 * 12;
const ADMIN_REMEMBER_MAX_AGE = 60 * 60 * 24 * 7;
const CUSTOMER_MAX_AGE = 60 * 60 * 24 * 180;

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getSessionSecret());
}

export type AdminSession = {
  pinVersion: number;
  sessionVersion: number;
};

export type CustomerSession = {
  customerId: string;
  cardToken: string;
};

export async function createAdminSession(
  pinVersion: number,
  sessionVersion: number,
  remember = false,
): Promise<void> {
  const maxAge = remember ? ADMIN_REMEMBER_MAX_AGE : ADMIN_SHORT_MAX_AGE;
  const token = await new SignJWT({
    role: "admin",
    pv: pinVersion,
    sv: sessionVersion,
    remember,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(ADMIN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .sign(secretKey());

  const store = await cookies();
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function readAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer: ISSUER,
      audience: ADMIN_AUDIENCE,
    });
    if (payload.role !== "admin") return null;
    return {
      pinVersion: Number(payload.pv ?? 0),
      sessionVersion: Number(payload.sv ?? 0),
    };
  } catch {
    return null;
  }
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function createCustomerSession(
  customerId: string,
  cardToken: string,
): Promise<void> {
  const token = await new SignJWT({
    role: "customer",
    cid: customerId,
    ct: cardToken,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(CUSTOMER_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${CUSTOMER_MAX_AGE}s`)
    .sign(secretKey());

  const store = await cookies();
  store.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: CUSTOMER_MAX_AGE,
  });
}

export async function readCustomerSession(): Promise<CustomerSession | null> {
  const store = await cookies();
  const token = store.get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      issuer: ISSUER,
      audience: CUSTOMER_AUDIENCE,
    });
    if (payload.role !== "customer") return null;
    const customerId = typeof payload.cid === "string" ? payload.cid : null;
    const cardToken = typeof payload.ct === "string" ? payload.ct : null;
    return customerId && cardToken ? { customerId, cardToken } : null;
  } catch {
    return null;
  }
}

export async function clearCustomerSession(): Promise<void> {
  const store = await cookies();
  store.delete(CUSTOMER_COOKIE);
}
