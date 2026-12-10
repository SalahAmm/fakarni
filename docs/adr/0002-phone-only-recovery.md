# ADR 0002 — Phone-only card recovery without OTP

- Status: Accepted
- Date: 2026-12-10

## Context

A walk-in loyalty card must be recoverable in seconds on a new device. SMS OTP costs money and adds carrier latency; WhatsApp verification would require an inbound webhook or a bot, both rejected in ADR 0001. The card holds a low-value gift, points, and a referral code; it does not hold payment credentials.

## Decision

Recovery uses the normalized phone number only. If the phone exists, the customer is signed into the existing card. Recovery is rate-limited by hashed IP, errors are generic, the card page is `noindex`/`no-store`, and staff verifies name and masked phone before redeeming a gift. Staff can rotate a compromised card token.

## Consequences

- A person who knows a customer's phone number could open that card. The exposure is limited to name, masked phone, points, active gift and referral code.
- Gifts are single-use and require an in-store purchase/verification, so the direct abuse value is low.
- There is no account lockout or second factor; this is an explicit $0 trade-off.
- If the shop later needs stronger recovery, add an owner-managed verification or an email OTP provider in a new ADR.
