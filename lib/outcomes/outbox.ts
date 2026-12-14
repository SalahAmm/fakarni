import type { Locale } from "@/lib/domain/locales";

/**
 * Client-side offline outbox for outcome taps. Items carry idempotency keys
 * and replay to POST /api/outcomes/offline on reconnect; the server treats
 * a replayed key as a no-op, so a lost response can never double-record.
 */
export const OUTBOX_KEY = "fakarni:outbox:outcomes";

export type OutboxItem = {
  idempotencyKey: string;
  customerId: string;
  kind: string;
  note: string;
  locale: Locale;
};

export function readOutbox(): OutboxItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(OUTBOX_KEY) ?? "[]") as OutboxItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOutcome(item: OutboxItem): void {
  try {
    const queue = [...readOutbox(), item].slice(-50);
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
  } catch {
    // Storage unavailable: the tap is lost rather than crashing the sheet.
  }
}

let flushing = false;

export async function flushOutbox(): Promise<void> {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    let queue = readOutbox();
    while (queue.length > 0) {
      const item = queue[0]!;
      try {
        const response = await fetch("/api/outcomes/offline", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(item),
        });
        if (!response.ok) break;
      } catch {
        break;
      }
      queue = queue.slice(1);
      try {
        window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
      } catch {
        break;
      }
    }
  } finally {
    flushing = false;
  }
}
