"use client";

import { useEffect } from "react";

/**
 * Registers one of the two service workers (ADR 0008).
 *
 * The customer app registers `/sw.js` at scope `/`; the shop root layout
 * registers `/shop/sw.js` at scope `/shop` (served with
 * `Service-Worker-Allowed: /shop`). The shop scope must not end in `/`:
 * a `/shop/` scope would not control `/shop` itself, which is the installed
 * start_url and therefore the offline Home snapshot. The scopes are disjoint
 * by design so the customer worker can never serve an owner screen.
 */
export function ServiceWorkerRegister({
  src = "/sw.js",
  scope = "/",
}: {
  src?: string;
  scope?: string;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    const register = () => {
      void navigator.serviceWorker
        .register(src, { scope, updateViaCache: "none" })
        .catch(() => undefined);
    };
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, [scope, src]);

  return null;
}
