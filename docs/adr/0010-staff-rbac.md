# ADR 0010 — Staff accounts, roles and recovery

- Status: Accepted
- Date: 2026-12-14
- Supersedes: the single-owner PIN/session model in ADR 0004 and `AGENTS.md`.

## Context

The v2 app has one PIN stored on `settings`, one admin JWT with no actor identity, and no way for a second person to use the counter without sharing the owner PIN. The owner wants a non-technical brother/team to use the console safely and wants an audit trail; bulk sends and exports must not be available to every counter user.

## Decision

Introduce a `staff` identity with roles:

- **Owner** — all settings, team, security, channels/Cloud, data export/delete, campaigns.
- **Manager** — Home, People, Messages, Scan, queue/bulk, New, Poster, export; not shop settings, team, secrecy, or data deletion.
- **Counter** — Home, Scan, People outcomes, manual WhatsApp; no campaigns/bulk/export/settings.

- Per-user 6-digit PIN (scrypt hash, salt, per-user pin/session versions), single-use 24-hour invite, staff sets their own PIN; owner can reset staff PIN, deactivate, and revoke devices.
- Cookies: `fakarni_shop` path `/shop`, HttpOnly/Secure/SameSite=Strict, 12 h/7 d; audience `fakarni-shop`; optional separate `SHOP_SESSION_SECRET`. Customer cookie remains separate.
- Every action checks `requireStaff(role)` and writes `audit_log.actor_staff_id`; outcomes also store staff id.
- Legacy migration: at first shop login, lazily create the founding Owner from `settings.pin_hash`/version; keep a legacy fallback until migrated; one forced logout at cutover.
- Recovery: printable one-time recovery code at setup (hashed, rotates all sessions) plus operator `SHOP_RECOVERY_KEY` in the runbook. No UI PIN-reset backdoor for the owner; staff recovery is “ask the owner”.
- Auto-lock and “قفل للعميل” remain; a pending WhatsApp handoff suspends auto-lock and resumes on return/confirm.

## Consequences

- New authorization surface: every Server Action must be audited; a missing guard can expose export/delete. Tests must cover each role.
- Staff identity adds devices/sessions and audit tables; no email/OTP dependency, DZ-friendly.
- The owner can run the shop with staff without sharing a PIN; losing a staff device is revocable.
- Recovery depends on a printed code/operator key; losing both is an operator-assisted recovery, not a UI reset.
