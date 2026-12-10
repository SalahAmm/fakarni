"use client";

import { useEffect } from "react";

export function EventTracker({
  type,
  productId,
}: {
  type: "product_view" | "card_view";
  productId?: string;
}) {
  useEffect(() => {
    const payload = JSON.stringify({ type, productId });
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: "application/json" });
        navigator.sendBeacon("/api/events", blob);
        return;
      }
      void fetch("/api/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
        keepalive: true,
      });
    } catch {
      // Analytics must never block the customer.
    }
  }, [productId, type]);

  return null;
}
