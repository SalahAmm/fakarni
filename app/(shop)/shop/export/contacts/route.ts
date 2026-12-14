import "server-only";

/**
 * Browser entry point for the owner visitor CSV export (QA-RUN-2 follow-up, P1).
 *
 * `fakarni_shop` is issued with `path=/shop` (ADR 0010), so a browser never sends
 * the staff session to `/api/export/contacts` — that URL answered 401 even for a
 * live owner. The More menu links here, inside the cookie path; the handler is
 * the same audited, manager+ (`visitors.export`) implementation, so there is one
 * role check, one rate limit and one audit row. The `/api` route stays as the
 * path-agnostic alias used by tests/bookmarks.
 *
 * The shopping service worker treats `/shop/export/*` as a private surface: a
 * PII CSV must never be snapshotted into the offline page cache.
 */
export const dynamic = "force-dynamic";

export { GET } from "@/app/api/export/contacts/route";
