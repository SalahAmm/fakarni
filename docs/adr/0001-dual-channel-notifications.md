# ADR 0001 — Dual-channel notifications without WhatsApp API or SMS

- Status: Accepted
- Date: 2026-12-10

## Context

The shop needs lifecycle reminders (undecided visitor, expiring gift, 6-month care, birthday, referral reward) at $0. The WhatsApp Business Cloud API costs money and imposes template/opt-in rules; unofficial automation risks a number ban. SMS/OTP costs money per message. Native push is free but unavailable for iOS Safari outside an installed Home Screen PWA.

## Decision

Use **Web Push (W3C/VAPID)** as the primary automated channel and **manual WhatsApp deep links** as the secondary channel. The owner sends manual WhatsApp messages from a prioritized follow-up queue; the app logs each outreach so the same person is not messaged twice. No automated WhatsApp, no Cloud API, no SMS/OTP.

When push is unavailable or permanently fails, the notification is recorded as `queued_whatsapp`, which makes it visible in the queue instead of disappearing.

## Consequences

- Every automated message has a manual fallback.
- The owner must do some manual WhatsApp work; this is acceptable and safer for a stolen-number risk profile.
- iOS customers must install the PWA before push works; the card includes the Share → Add to Home Screen guide.
- Push deliverability is best-effort; the queue is the source of truth for unresolved outreach.
