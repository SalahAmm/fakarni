# ADR 0005 — Bonus-led VIP offer instead of discounts

- Status: Accepted
- Date: 2026-12-10

## Context

The shop sells high-ticket, made-to-order mattresses and beds where price is a margin and trust signal. A discount trains customers to negotiate and makes the offer comparable to every competitor. Alex Hormozi's offer framework favours stacking named bonuses, real urgency, and risk reversal over cutting the price; his own material explicitly warns that bonus claims and deadlines must be real.

## Decision

The 48-hour VIP offer is a **bonus-led reservation**, not a discount:

- A real comfort pillow gift with the first mattress/bed purchase, subject to stock.
- A care guide we actually produce.
- A real 48-hour reservation window shown with a live expiry.
- The shop's existing deposit/balance-on-delivery terms as the risk reversal.
- No fake "value" anchors, no fabricated reviews, no medical cure claims, no invented warranty, no resetting countdown.

The owner can edit the title, bullets, terms, and gift name in settings. The app does not contain a discount engine.

## Consequences

- The offer cannot be compared apples-to-apples on price.
- Some customers will still ask for a discount; the answer is the bonus, not a price cut.
- The gift has an inventory cost; the owner must confirm stock in setup.
- Marketing language is constrained by the claims register in `docs/COPY.md`.
