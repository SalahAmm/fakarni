# v2.1 staff, roles, sessions and recovery — technical contract

- Related: ADR 0010; ADR 0008 (two apps); D5 `05-separation-onboarding.md`; E2 schema.
- Status: implementation contract for E3.

## Model

`staff` (additive; backfill from `settings` on first use):
- `id uuid pk`, `name text not null`, `role text not null check owner|manager|counter`, `pin_hash text not null`, `pin_version integer not null default 1`, `session_version integer not null default 1`, `active boolean not null default true`, `created_at`, `updated_at`, `last_login_at`, `deleted_at`.
- `staff_invites`: `id`, `code_hash`, `role`, `created_by -> staff`, `expires_at`, `used_at`, `used_by`, `created_at`.
- `staff_devices`: `id`, `staff_id`, `label`, `created_at`, `last_seen_at`, `revoked_at`. JWT `jti`/`sid` ties a session to a device row.
- `staff_push_subscriptions`: owner/manager notification devices (not customer push).
- `audit_log.actor_staff_id -> staff` nullable for legacy/system.
- `outcomes.staff_id -> staff` nullable.

## Permission matrix

| Capability | Counter | Manager | Owner |
|---|---|---|---|
| Home/today, scan, outcomes, customer view | yes | yes | yes |
| Manual WhatsApp/queue confirm | yes | yes | yes |
| Add visitor, promise | yes | yes | yes |
| Filters/segments/bulk messaging | no | yes | yes |
| Campaigns/automations/templates | no | yes | yes |
| Poster/new/export | no | yes | yes |
| Shop/gift/messages settings | no | no | yes |
| Team/invites/devices/reset | no | no | yes |
| Data delete/CSV export | no | no | yes |
| Cloud/spend cap/kill switch | no | no | yes |

`requireStaff(role)` is `owner >= manager >= counter`; every action calls it and logs actor + entity. UI hides unauthorized actions, but the server guard is authoritative. A missing guard is a P1 bug.

## Sessions and cookies

- `fakarni_shop` JWT: `{ sub: staffId, role, pv, sv, sid }`, issuer `fakarni`, audience `fakarni-shop`, issued/expiry. Cookie path `/shop`, HttpOnly, Secure in production, SameSite=Strict, 12 h or 7 d “remember”.
- Read: verify signature, audience, staff exists/active, `pin_version`/`session_version` match; `sid` not revoked. Logout revokes device row and clears cookie. Bumping `session_version` logs out all devices; changing PIN bumps `pin_version` and `session_version`.
- Legacy: `fakarni_admin` is read for one release and upgraded to a staff session on first `/shop/login`; clear it at cutover. Never trust the legacy token for role checks after migration.
- Customer cookie `fakarni_customer` remains separate; a shop session can never open a customer pass with owner privileges and vice versa.

## Login / invite / recovery flows

1. `/shop` without session -> `/shop/login`. Login shows active staff cards (name + role) and a 6-cell PIN; “أنا المالك” fallback for legacy owner until migrated. Wrong PIN: 5 attempts/15 min per staff+IP, clear digits, countdown; no hints/OTP.
2. First run: `/shop/setup` with `SETUP_KEY` creates the founding Owner (name + 6-digit PIN) and prints/saves a one-time recovery code (hashed). Setup is locked after settings exist; second attempt fails.
3. Owner invites: Team -> choose role -> 24 h single-use code/WhatsApp link -> staff opens `/shop/join?code=...`, sets name + own PIN; invite hash consumed atomically; owner sees the new device.
4. Owner resets staff: owner-only, sets a temporary PIN or re-invite; bumps versions; audit. Staff cannot reset self.
5. Owner recovery: printed code (one-time, rotates all sessions) or `SHOP_RECOVERY_KEY` operator flow documented in the runbook; never a UI “forgot PIN” reset. Support copy says “اتصل بصاحب المحل” for staff; no shop’s own WhatsApp.
6. Auto-lock: 5 min hidden / 15 min idle (unless a WhatsApp handoff is pending), “قفل للعميل” one tap; PIN wall on return. No screen shows customer names on a locked push.

## Migration

- Additive tables; create the founding Owner from `settings.pin_hash`/`pin_version` lazily at first `/shop/login` (or a migration backfill when settings exist). Keep legacy fallback until the owner has logged in once; then bump `session_version` and clear `fakarni_admin`.
- No production reset; backfill is idempotent (`ON CONFLICT` on a `legacy_owner` marker). Staff PIN hashes use the existing scrypt helper.
- Session/audit changes are additive; existing outcomes remain valid with null staff.

## Edge cases

- Lost staff phone -> revoke device, no PIN leak; lost owner phone -> another owner device or recovery code.
- Invite expiry/used/replayed; staff deactivated mid-session; role changed mid-session (reload guard).
- Two devices, same staff; two staff on same counter phone; handoff lock; browser back after logout.
- PIN 000000/123456 rejected for new PINs; legacy 4–6 verify only for the migrated owner.
- Clock skew/expired JWT; cookie path `/shop` not sent to customer routes; old `fakarni_admin` cookie.
- Open redirect: `next` only accepts `/shop...`; no cross-origin referer.
- Audit write failure must not silently allow a mutation? Log and surface a retry; do not lose the action.
- Test customer/staff rows must not pollute metrics or queues.

## Tests

Unit: PIN hash/verify, version checks, role comparison, next-path sanitizer, invite consume, cookie claims. Integration: each role hits each action (403) and guard writes audit. E2E: owner setup -> invite counter -> counter cannot see Messages/Settings -> owner reset/revoke -> recovery code. Migration: legacy owner login. Never use real WhatsApp/push.
