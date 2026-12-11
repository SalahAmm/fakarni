# PROD-UI — error and edge states

## Route boundaries

- `app/[locale]/admin/(protected)/error.tsx` — inside the owner shell; keeps the app bar and bottom tabs. Arabic-first, French, retry via `retry()`/`reset()`, links to claim and Today. No digest or stack is shown.
- `app/[locale]/(store)/error.tsx` — inside the customer shell; keeps the top bar. Retry and a link to claim.
- `app/[locale]/error.tsx` — locale-level fallback for layout-level failures; no digest.
- `app/error.tsx` — root fallback.
- `app/global-not-found.tsx` — unmatched routes; sets `<html lang="ar" dir="rtl">`, title, theme and global styles.
- `app/[locale]/not-found.tsx` — explicit `notFound()` inside a locale; localized, no removed-catalogue copy.

## Verified

- Unknown card token now returns **HTTP 404** (removed the store `loading.tsx` streaming boundary that flushed a 200 shell before `notFound()`).
- `/ar/nope`, `/fr/nope` return 404 with `lang`, `dir`, title and styles.
- Offline fallback uses `public/offline.html`, a self-contained static document; the service worker checks both card and static caches, so uncached card URLs show the offline page instead of `ERR_FAILED`/`ChunkLoadError`.
- `/api/health` returns `200 {ok:true,db:true,schema:true}` only when the DB and `outcomes` table are ready; otherwise 503.

## Remaining

- Login still accepts 4–6 digits for compatibility with an existing PIN; new PINs are 6 digits.
- Camera/WhatsApp/real-device checks remain manual.
- Vercel Hobby is not a commercial SLA.
