# Glossary

The project's own words. No implementation detail, no spec prose.

- **Visitor** — a person who has claimed a VIP card online and has not yet made their first purchase.
- **Buyer** — a customer who has made at least one logged purchase and is now a repeat-accessory target.
- **VIP card** — the customer's persistent digital identity: QR/card token, points, gifts, referral code.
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
- **Broadcast** — an owner-composed push campaign sent only to opted-in push subscribers, in a queue.
