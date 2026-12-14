# Glossary

The project's own words. No implementation detail, no spec prose.

- **Visitor** — a person who has claimed a VIP card online and has not yet made their first purchase.
- **Buyer** — a customer who has made at least one logged purchase and is now a repeat-accessory target.
- **VIP card** — the customer's persistent digital identity: card token, QR, gift state, visit outcomes. (v1 points/referral fields remain in the schema but are not part of the v2 product.)
- **Card token** — the opaque 80-bit identifier in the customer's QR; it is not the phone number.
- **Claim** — the 10-second act of creating a customer card from name + phone, optionally with birthday and referral code.
- **Auto-recovery** — entering an existing phone number and returning to the same card instead of creating a duplicate.
- **Visitor voucher** — the one-time 48-hour gift reserved for a new visitor; it expires, it is not a discount.
- **VIP offer** — the owner-editable bundle behind the visitor voucher (gift + care guide + reservation), never a price cut.
- **Purchase** — a logged order with a total value and an optional advance; it is what makes a customer a Buyer and earns points.
- **Points** — integer loyalty units earned per 100 DA of logged order value; they are redeemed manually for a gift.
- **Redeem points** — staff deducting points for a gift; the balance must never go below zero.
- **Referral code** — a customer's short shareable code; it must be unique and cannot refer the same phone.
- **Referral reward** — points credited to the referrer once, after the referred customer's first logged purchase.
- **Nudge** — the 3–24 hour reminder to an undecided Visitor.
- **Expiry reminder** — the reminder sent within 24 hours of a voucher expiring.
- **Care reminder** — the ~180-day mattress care/accessory message after a purchase.
- **Birthday perk** — the annual birthday voucher and message issued on the customer's birth month/day.
- **Outreach** — a manual WhatsApp contact logged by the owner from the follow-up queue.
- **Follow-up queue** — the prioritized daily list of customers needing manual contact because push is unavailable or ignored.
- **Push subscription** — the browser/device endpoint that lets the shop send free Web Push notifications.
- **Quiet hours** — the local window (21:00–09:00 Africa/Algiers by default) in which automated sends are deferred.
- **Idempotency key** — the stable key that guarantees one purchase, notification, or campaign delivery is recorded or sent once.
- **Setup lock** — the irreversible server-side state after the owner creates the shop; external visitors cannot reconfigure or reset the PIN.
- **Owner PIN** — the 4–6 digit owner/staff secret, stored only as a scrypt hash.
- **Poster studio** — the owner-only print pages for shop A4/A5 posters and product QR tags.
- **Broadcast** — an owner-composed push campaign sent only to opted-in push subscribers, in a queue. **Not in v2.**
- **Counter pass** — the customer's v2 screen: the card, QR, gift state, absolute expiry, reminder and install rows.
- **Reminder plan** — one scheduled reminder moment for a voucher or promise (`voucher_expiry`, `voucher_final`, `promise`), with a versioned idempotency key.
- **Reminder delivery** — one channel attempt for a plan (push, manual WhatsApp, Cloud WhatsApp); its status is the honest record, never a guess.
- **WhatsApp outbox** — the owner-visible queue of prefilled WhatsApp tasks. Manual by default; Cloud only when the adapter and template are configured.
- **Owner queue** — the follow-up screen where the owner sends one WhatsApp task at a time and confirms it; the source of truth for manual outreach.
- **Owner Today** — the command screen: next-up card, at-stake counts, today's arrivals.
- **Sign plate** — the deep-brand header that carries the status bar and screen actions in the «نهار» design.
- **«نهار» (Nahar)** — the v2 design language: iOS grouped surfaces, ink sign plate, brand blue, Inter + Noto Sans Arabic, one moving number.
- **Attribution** — the link from an outcome to the reminder or promise that preceded it; an observation, not a causal claim.
- **Undo** — the owner's short window to mark an outcome as reverted; reverted outcomes are excluded from every read and the return rate.
- **Cloud WhatsApp** — the optional Meta Cloud API adapter, env-gated and off by default; automated WhatsApp is never claimed while it is off.
- **Manual WhatsApp** — the owner taps a prefilled `wa.me` message and confirms it was sent; the default channel.

## Cut in v2

- **Points**, **Referral code**, **Referral reward**, **Birthday perk**, **Care reminder**, **Broadcast**, catalog/product pages, purchase amounts: schema or actions may remain, but no v2 surface shows them and no copy promises them.
