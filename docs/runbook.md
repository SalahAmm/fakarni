# Runbook — MyLife VIP

## Daily (owner)

1. Open the installed app or `/{ar|fr}/admin`. If the session is locked, enter the 6-digit PIN.
2. **Today** shows three counters and the open visitors. Tap **واتساب** to open a prefilled chat in the customer’s language; tap **سجّل النتيجة** to record `gift used`, `returned`, `bought`, or `lost`.
3. Use **زائر جديد** at the counter to create a pass for a walk-in: name, phone, consent. Then send the card link from the customer sheet.
4. **Scan** reads the customer’s card QR; the phone lookup is the fallback.
5. Read the bottom line once a week, not every hour: **آخر 30 زائر مكملين**. Do not use the percentage before 10 completed cards.

## Setup

- Fresh install only: `/{locale}/setup?key=<SETUP_KEY>`.
- Two steps: shop + 6-digit PIN, then the gift. There is no catalog step.
- Setup locks permanently. There is no PIN reset; keep the PIN safe.

## Owner access

- Header key icon on claim/card; `/admin` short URL; PWA long-press shortcut “لوحة المتجر”.
- “Remember this device 30 days” is checked by default; use the lock button on a shared counter phone.
- Changing the PIN signs out every device.

## Data

- Settings → **تحميل CSV** exports the visitor list (admin only).
- Scan a customer → **حذف الزائر** soft-deletes them and removes them from Today.
- Production data must never be reset or seeded by an agent.

## PWA

- Install from the browser. On iPhone: Safari → Share → Add to Home Screen.
- Push is optional and only for an expiry reminder; WhatsApp is the primary follow-up.
- The card works offline after one online load. Clear it from the card page on a shared phone.

## Cron / infrastructure

- `GET /api/cron/run` with `Authorization: Bearer CRON_SECRET`; GitHub Actions hourly.
- The app is on Vercel Hobby + Neon Free; no SLA. If the shop depends on it daily, move to a small VPS/Render.
- Neon is in `us-east-1`; Vercel functions in `cdg1`. This is the main latency trade-off. Moving the Neon project to an EU region is the next performance step.

## Failure modes

- App down: capture on paper, enter within 24h; the Today metric will undercount that day.
- WhatsApp not installed on the counter phone: use the customer’s phone or copy the card link.
- Camera denied: type the phone number in Scan.
- Gift out of stock: do not promise it; update the offer before capturing.
