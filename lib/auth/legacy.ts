/**
 * The legacy single-owner migration — pure planning helpers.
 *
 * ADR 0010: the first successful shop login lazily creates the founding Owner
 * from `settings.pin_hash`/`pin_version`/`session_version`, then bumps the
 * settings session version and clears `fakarni_admin`. The database transaction
 * lives in `lib/auth/staff.ts`; the values it must write are built here so the
 * mapping can be unit-tested.
 *
 * E2 schema gaps observed (reported, not edited): `staff` has no
 * `legacy_owner` marker column and `settings` has no `recovery_code_hash`, so
 * idempotency uses a transaction-scoped advisory lock plus a staff-row recheck,
 * and the printed recovery code remains a follow-up schema addition.
 */

/** No owner name exists on `settings`; the migration uses the glossary term. */
export const FOUNDING_OWNER_NAME = "المالك";

export type SettingsPinFields = {
  pinHash: string;
  pinVersion: number;
  sessionVersion: number;
};

export type FoundingOwnerValues = {
  name: string;
  role: "owner";
  pinHash: string;
  pinSalt: string;
  pinVersion: number;
  sessionVersion: number;
  active: true;
  locale: "ar";
};

function pinSaltSegment(pinHash: string): string {
  const parts = pinHash.split("$");
  return parts.length === 6 ? (parts[4] ?? "") : "";
}

/**
 * The founding Owner inherits the owner's existing PIN hash and versions so the
 * PIN they already know keeps working on the first staff login.
 */
export function foundingOwnerValues(settings: SettingsPinFields): FoundingOwnerValues {
  if (!settings.pinHash) throw new Error("settings.pinHash is required for migration");
  return {
    name: FOUNDING_OWNER_NAME,
    role: "owner",
    pinHash: settings.pinHash,
    pinSalt: pinSaltSegment(settings.pinHash),
    pinVersion: Math.max(1, settings.pinVersion),
    sessionVersion: Math.max(1, settings.sessionVersion),
    active: true,
    locale: "ar",
  };
}

/**
 * After the owner proves the legacy PIN, bump the settings session version (the
 * one-time cutover logout that invalidates every `fakarni_admin` token) and give
 * the new Owner row the bumped version so the just-issued staff session is valid.
 */
export function legacyMigrationVersions(settings: SettingsPinFields): {
  settingsSessionVersion: number;
  ownerSessionVersion: number;
} {
  const next = Math.max(1, settings.sessionVersion) + 1;
  return { settingsSessionVersion: next, ownerSessionVersion: next };
}
