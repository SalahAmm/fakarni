# Owner runbook — MyLife VIP

## Go live (one time)

1. Open the setup link you received: `https://fakarni-gray.vercel.app/ar/setup?key=<SETUP_KEY>`.
2. Review the prefilled shop identity. Correct the name, address, phone, WhatsApp, map link.
3. Tick the confirmation box only if the rating/customer count, deposit terms, and delivery note are accurate. Otherwise edit or leave them hidden.
4. Review the VIP offer and gift. Replace the pillow with another accessory if needed.
5. Set a **6-digit PIN** and confirm it. Store it safely; there is no in-app reset.
6. Keep “Import starter catalog” checked (38 products) or uncheck and add products later.
7. Finish. You are logged in; open **Posters** and print:
   - the A4 shop poster for the entrance/counter,
   - the product tag sheet for the mattresses,
   - A5 versions for smaller displays.
8. Install the app on your phone from the browser menu (Add to Home Screen). On iPhone use Safari → Share → Add to Home Screen.

Print from the browser. Use the exact production URL; printed QR codes cannot be changed after printing.

## Daily

- Open **Scan**; scan the customer's card QR or type their phone.
- Log a sale with total value and the amount actually paid. Tick the active 48h gift if they are using it.
- Points are added automatically; the referral reward fires on the first purchase and sends a push to the referrer when possible.
- Use **Follow-ups** to message today's list on WhatsApp. The app opens the message and marks the outreach.
- Use **Overview** to watch active visitors, conversions, referral orders, push vs no-push, and order value.

## Weekly / seasonal

- **Broadcast** to all/visitors/buyers: winter duvets, wedding season, Ramadan/Eid. Only opted-in push subscribers receive it.
- **Export** `.vcf` to import contacts for WhatsApp Status/Broadcast Lists; `.csv` for a spreadsheet. Download a JSON backup monthly.
- Update **Settings** when the offer, points rate, quiet hours, templates, or shop details change.

## Automation

- GitHub Actions runs hourly; a Vercel cron runs daily as a backup.
- Jobs: 3–24h visitor nudge, expiry reminder, 180-day care, birthday voucher, referral safety net, campaign queue.
- Quiet hours default 21:00–09:00 Africa/Algiers. Nothing automated is sent then.
- The dashboard shows the last automation run. If it says “never” or is stale for more than 2 hours:
  1. Check the GitHub repo → Actions → `cron` workflow.
  2. Check that repo secret `CRON_SECRET` and variable `APP_URL` are present.
  3. Hit manually: `curl -H "Authorization: Bearer <CRON_SECRET>" https://fakarni-gray.vercel.app/api/cron/run`.
- A manual “run now” is intentionally not exposed without the secret.

## Push notifications

- Customers must opt in on their card. On iPhone they must first Add to Home Screen (iOS 16.4+).
- If a customer declines push, their reminder appears in the follow-up queue for manual WhatsApp.
- If push stops working after changing VAPID keys, all old subscriptions are invalid; customers must opt in again. Do not rotate VAPID keys casually.
- Broadcast delivery is queued. Reload the page to see progress.

## PIN and security

- Change the PIN in Settings → Security. This invalidates all existing admin sessions.
- Lost PIN: there is no reset. An operator must reset the database (and therefore all data) or restore a backup. Keep the PIN in a safe place.
- Shared counter phone: use **Lock** when leaving. The admin session lasts 7 days.
- Do not share the setup key; it is useless after setup but still sensitive before.

## Data and privacy

- Export before deleting a customer. Deleting a customer removes their card, vouchers, points, and purchases.
- The app stores only name, phone, optional birth month/day, consent, points, vouchers, and logged purchases.
- No third-party analytics or tracking cookies.
- If a card is compromised, open the customer in Scan and **Renew QR**; the old QR stops working.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `/ar` redirects to setup | Shop is not configured, or production setup failed. Open the setup link. |
| Setup says invalid key | Use the exact URL with `SETUP_KEY`; ask the operator if lost. |
| Scanner camera does not open | Use HTTPS (Vercel URL), allow camera permission, or type the phone number. |
| Push button missing on iPhone | Add to Home Screen first; iOS 16.4+. |
| WhatsApp button does nothing | Allow pop-ups or open the link manually; the number is in Settings. |
| Broadcast stuck “sending” | The hourly worker will continue; check Actions. Reducing the audience is fine. |
| Images missing | Upload a JPG/PNG/WebP under the product; it is compressed automatically. |
| Factory reset needed | Operator only: clear the database and run migrations again; this deletes all shop data. |

## Free-tier notes

- Vercel Hobby is not intended for commercial production. Move to a cheap VPS/Render when the shop depends on it daily; the app is a standard Next.js/Node deployment.
- Neon Free: 1 GB storage / 100 CU-hours (verify current plan). Images are compressed and kept in Postgres; delete unused product photos.
- GitHub Actions private repo: hourly runs use well under the 2,000 free minutes/month.
- Web Push is free; WhatsApp messages are manual.
- Optional alternative scheduler: cron-job.org can call the same cron URL every hour with an `Authorization: Bearer` header if GitHub Actions is unavailable.
