"use client";

import { useActionState, useState } from "react";

import {
  createInviteAction,
  resetStaffPinAction,
  revokeAllStaffDevicesAction,
  revokeInviteAction,
  revokeStaffDeviceAction,
  setStaffActiveAction,
  setStaffRoleAction,
  type InviteActionState,
  type StaffActionState,
} from "@/lib/actions/staff";
import { getShopCopy } from "@/lib/i18n/v2";

/**
 * Team page islands (ADR 0010). Every mutation is a Server Action that calls
 * `requireStaff("owner")` and writes its audit row; these components only carry
 * the owner's intent and show errors. Copy comes from `getShopCopy().staff.*`.
 */

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="text-footnote font-medium text-destructive" role="alert">
      {text}
    </p>
  );
}

function successOrError(
  state: StaffActionState,
  copy: ReturnType<typeof getShopCopy>,
  successText: string,
): { error: string | null; success: string | null } {
  if (state.error) {
    return {
      error:
        state.error === "forbidden"
          ? copy.shop.error.forbidden
          : copy.staff.team.error,
      success: null,
    };
  }
  if (state.success) return { error: null, success: successText };
  return { error: null, success: null };
}

export function InviteForm({ locale }: { locale: "ar" | "fr" }) {
  const copy = getShopCopy(locale);
  const staffCopy = copy.staff;
  const [role, setRole] = useState<"counter" | "manager">("counter");
  const [state, action, pending] = useActionState<InviteActionState, FormData>(
    createInviteAction,
    {},
  );

  return (
    <div className="space-y-3">
      <form action={action} className="space-y-2">
        <label
          htmlFor="invite-role"
          className="block text-footnote font-semibold text-foreground"
        >
          {staffCopy.invite.role}
        </label>
        <select
          id="invite-role"
          name="role"
          value={role}
          onChange={(event) => setRole(event.target.value === "manager" ? "manager" : "counter")}
          className="h-12 w-full rounded-[12px] border border-separator bg-background px-3 text-body text-foreground outline-none focus-visible:border-brand"
        >
          <option value="counter">{copy.shop.role.counter}</option>
          <option value="manager">{copy.shop.role.manager}</option>
        </select>
        <p className="text-footnote text-muted-foreground">
          {role === "manager"
            ? staffCopy.invite.roleManagerHint
            : staffCopy.invite.roleCounterHint}
        </p>
        <ErrorLine
          text={
            state.error
              ? state.error === "forbidden"
                ? copy.shop.error.forbidden
                : staffCopy.invite.error
              : null
          }
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-primary text-callout font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          {staffCopy.invite.cta}
        </button>
      </form>

      {state.invite ? (
        <div className="rounded-[14px] border border-separator bg-fill/40 p-3">
          <p className="text-footnote font-semibold text-muted-foreground">
            {staffCopy.invite.code}
          </p>
          <p className="num text-title-2 font-semibold tracking-[0.2em] text-foreground">
            {state.invite.code}
          </p>
          <p className="mt-1 text-footnote text-muted-foreground">
            {staffCopy.invite.expires.replace("{time}", state.invite.expiresLabel)}
          </p>
          <CopyJoinLink path={state.invite.joinPath} locale={locale} />
        </div>
      ) : null}
    </div>
  );
}

function CopyJoinLink({ path, locale }: { path: string; locale: "ar" | "fr" }) {
  const copy = getShopCopy(locale).staff;
  const [copied, setCopied] = useState(false);
  const buildUrl = () => {
    if (typeof window === "undefined") return path;
    return `${window.location.origin}${path}`;
  };

  return (
    <div className="mt-2 flex flex-col gap-2">
      <p className="break-all text-caption text-muted-foreground" dir="ltr">
        {path}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(buildUrl());
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
          className="inline-flex h-11 flex-1 items-center justify-center rounded-[12px] bg-fill text-footnote font-semibold text-foreground active:bg-overlay-press"
        >
          {copied ? copy.invite.copied : copy.invite.copy}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(buildUrl())}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 flex-1 items-center justify-center rounded-[12px] bg-fill text-footnote font-semibold text-foreground active:bg-overlay-press"
        >
          {copy.invite.share}
        </a>
      </div>
    </div>
  );
}

export function StaffRoleForm({
  staffId,
  currentRole,
  locale,
}: {
  staffId: string;
  currentRole: "counter" | "manager";
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [role, setRole] = useState(currentRole);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    setStaffRoleAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="staffId" value={staffId} />
      <label className="sr-only" htmlFor={`role-${staffId}`}>
        {copy.staff.team.changeRole}
      </label>
      <select
        id={`role-${staffId}`}
        name="role"
        value={role}
        onChange={(event) => setRole(event.target.value === "manager" ? "manager" : "counter")}
        className="h-11 min-w-0 flex-1 rounded-[12px] border border-separator bg-background px-3 text-footnote text-foreground outline-none focus-visible:border-brand"
      >
        <option value="counter">{copy.shop.role.counter}</option>
        <option value="manager">{copy.shop.role.manager}</option>
      </select>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center rounded-[12px] bg-fill px-3 text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
      >
        {copy.staff.team.changeRole}
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback.error ?? feedback.success ?? ""}
      </span>
    </form>
  );
}

export function StaffResetPinForm({
  staffId,
  locale,
}: {
  staffId: string;
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    resetStaffPinAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <details className="rounded-[12px] border border-separator/70 px-3 py-2">
      <summary className="flex min-h-9 cursor-pointer items-center text-footnote font-semibold text-foreground">
        {copy.staff.team.resetPin}
      </summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="staffId" value={staffId} />
        <label
          htmlFor={`pin-${staffId}`}
          className="block text-footnote text-muted-foreground"
        >
          {copy.staff.team.tempPin}
        </label>
        <input
          id={`pin-${staffId}`}
          name="pin"
          required
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          minLength={6}
          maxLength={6}
          autoComplete="new-password"
          dir="ltr"
          className="h-11 w-full rounded-[12px] border border-separator bg-background px-3 text-center tracking-[0.4em] text-foreground outline-none focus-visible:border-brand"
        />
        <p className="text-caption text-muted-foreground">
          {copy.staff.team.tempPinHint}
        </p>
        <ErrorLine text={feedback.error} />
        {feedback.success ? (
          <p className="text-footnote font-medium text-success" role="status">
            {feedback.success}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 w-full items-center justify-center rounded-[12px] bg-primary text-footnote font-semibold text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
        >
          {copy.staff.team.resetPin}
        </button>
      </form>
    </details>
  );
}

export function StaffActiveButton({
  staffId,
  active,
  name,
  locale,
}: {
  staffId: string;
  active: boolean;
  name: string;
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    setStaffActiveAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          active &&
          !window.confirm(
            copy.staff.team.deactivateConfirm.replace("{name}", name),
          )
        ) {
          event.preventDefault();
        }
      }}
      className="space-y-2"
    >
      <input type="hidden" name="staffId" value={staffId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 w-full items-center justify-center rounded-[12px] bg-fill text-footnote font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
      >
        {active ? copy.staff.team.deactivate : copy.staff.team.activate}
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback.error ?? feedback.success ?? ""}
      </span>
    </form>
  );
}

export function RevokeDeviceButton({
  deviceId,
  deviceLabel,
  locale,
}: {
  deviceId: string;
  deviceLabel: string;
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    revokeStaffDeviceAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          !window.confirm(
            copy.staff.team.deviceRevokeConfirm.replace("{device}", deviceLabel),
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="deviceId" value={deviceId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-9 items-center rounded-[10px] px-2 text-caption font-semibold text-destructive active:bg-overlay-press disabled:opacity-60"
      >
        {copy.staff.team.deviceRevoke}
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback.error ?? feedback.success ?? ""}
      </span>
    </form>
  );
}

export function RevokeAllDevicesButton({
  staffId,
  locale,
}: {
  staffId: string;
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    revokeAllStaffDevicesAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <form action={action} className="mt-2">
      <input type="hidden" name="staffId" value={staffId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-9 items-center rounded-[10px] bg-fill px-3 text-caption font-semibold text-foreground active:bg-overlay-press disabled:opacity-60"
      >
        {copy.staff.team.deviceRevokeAll}
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback.error ?? feedback.success ?? ""}
      </span>
    </form>
  );
}

export function RevokeInviteButton({
  inviteId,
  locale,
}: {
  inviteId: string;
  locale: "ar" | "fr";
}) {
  const copy = getShopCopy(locale);
  const [state, action, pending] = useActionState<StaffActionState, FormData>(
    revokeInviteAction,
    {},
  );
  const feedback = successOrError(state, copy, copy.staff.team.saved);

  return (
    <form action={action}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-9 items-center rounded-[10px] px-2 text-caption font-semibold text-destructive active:bg-overlay-press disabled:opacity-60"
      >
        {copy.staff.invite.revoke}
      </button>
      <span className="sr-only" aria-live="polite">
        {feedback.error ?? feedback.success ?? ""}
      </span>
    </form>
  );
}
