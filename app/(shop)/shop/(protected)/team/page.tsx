import type { Metadata } from "next";
import { UserRound } from "lucide-react";

import {
  InviteForm,
  RevokeAllDevicesButton,
  RevokeDeviceButton,
  RevokeInviteButton,
  StaffActiveButton,
  StaffResetPinForm,
  StaffRoleForm,
} from "@/components/owner/staff-team";
import { requireStaffPage } from "@/lib/auth/guard";
import { getTeamSnapshot } from "@/lib/auth/staff";
import { getShopLocale } from "@/lib/shop/locale";
import { formatExpiry, getShopCopy } from "@/lib/i18n/v2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Équipe", robots: { index: false } };

/**
 * First *letter* of a staff name, safe for a one-glyph avatar.
 *
 * `name.slice(0, 1)` can land on a leading bidi/format mark, a digit or a
 * surrogate pair, and a name that starts with punctuation prints as a bare
 * «!» in the circle. Walk the name, keep the first letter/number, and let the
 * caller fall back to the person silhouette when there is none.
 */
function staffInitial(name: string): string | null {
  for (const char of name.normalize("NFC").trim()) {
    if (/[\p{L}\p{N}]/u.test(char)) return char;
  }
  return null;
}

/**
 * Team (ADR 0010): members, roles, invites, devices and PIN resets. Owner-only —
 * `requireStaffPage("owner")` redirects a counter/manager to Home and the server
 * actions repeat the owner guard. The page reads one snapshot; each mutation is
 * a Server Action that refreshes it and writes its audit row.
 */
export default async function TeamPage() {
  const locale = await getShopLocale();
  const copy = getShopCopy(locale);
  const team = copy.staff.team;
  const context = await requireStaffPage("owner");
  const snapshot = await getTeamSnapshot();
  const currentDeviceId =
    context.session.kind === "staff" ? context.session.deviceId : null;
  const currentStaffId = context.staff.id;

  const pendingInvites = snapshot.invites.filter((invite) => invite.status === "usable");

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3 pt-1 pb-1">
        <h1 className="text-title-1 font-semibold text-foreground">{team.title}</h1>
        <p className="text-footnote text-muted-foreground">
          {team.count.replace("{n}", String(snapshot.members.length))}
        </p>
      </div>

      <section className="rounded-[20px] bg-card p-4">
        <h2 className="text-headline font-semibold text-foreground">{copy.staff.invite.title}</h2>
        <p className="mt-1 text-footnote text-muted-foreground">{copy.staff.invite.sub}</p>
        <div className="mt-3">
          <InviteForm locale={locale} />
        </div>

        {pendingInvites.length > 0 ? (
          <ul className="mt-4 space-y-2 border-t border-separator/60 pt-3">
            {pendingInvites.map((invite) => (
              <li
                key={invite.id}
                className="flex min-h-11 items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-footnote font-semibold text-foreground">
                    {copy.shop.role[invite.role]} · {copy.staff.invite.pending}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {copy.staff.invite.expires.replace(
                      "{time}",
                      formatExpiry(locale, invite.expiresAt),
                    )}
                  </p>
                </div>
                <RevokeInviteButton inviteId={invite.id} locale={locale} />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {snapshot.members.length === 0 ? (
        <p className="rounded-[20px] bg-card p-4 text-footnote text-muted-foreground">
          {team.empty}
        </p>
      ) : (
        snapshot.members.map((member) => {
          const isSelf = member.id === currentStaffId;
          const ownerRow = member.role === "owner";
          const protectedRow = isSelf || ownerRow;
          const initial = staffInitial(member.name);
          return (
            <section key={member.id} className="rounded-[20px] bg-card p-4">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="bg-brand-soft text-brand-soft-foreground text-callout flex size-11 shrink-0 items-center justify-center rounded-full font-semibold"
                >
                  {initial ?? <UserRound className="size-5" strokeWidth={1.8} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-headline font-semibold text-foreground">
                    <span className="truncate">{member.name}</span>
                    {isSelf ? (
                      <span className="rounded-full bg-fill px-2 py-0.5 text-caption font-medium text-muted-foreground">
                        {team.you}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-footnote text-muted-foreground">
                    {copy.shop.role[member.role]} ·{" "}
                    {member.active ? team.active : team.inactive}
                  </p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {member.lastLoginAt
                      ? team.lastActive.replace(
                          "{time}",
                          formatExpiry(locale, member.lastLoginAt),
                        )
                      : team.lastActive.replace("{time}", "—")}
                  </p>
                </div>
              </div>

              {protectedRow ? (
                <p className="mt-2 text-caption text-muted-foreground">{team.onlyOwner}</p>
              ) : (
                <div className="mt-3 space-y-2 border-t border-separator/60 pt-3">
                  <StaffRoleForm
                    staffId={member.id}
                    currentRole={member.role === "manager" ? "manager" : "counter"}
                    locale={locale}
                  />
                  <StaffResetPinForm staffId={member.id} locale={locale} />
                  <StaffActiveButton
                    staffId={member.id}
                    active={member.active}
                    name={member.name}
                    locale={locale}
                  />
                </div>
              )}

              <div className="mt-3 border-t border-separator/60 pt-3">
                <p className="flex items-center justify-between text-footnote font-semibold text-muted-foreground">
                  <span>{team.deviceTitle}</span>
                  <span>{team.devices.replace("{n}", String(member.devices.length))}</span>
                </p>
                <p className="mt-1 text-caption text-muted-foreground">{team.deviceSub}</p>
                {member.devices.length === 0 ? (
                  <p className="mt-2 text-footnote text-muted-foreground">{team.deviceEmpty}</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {member.devices.map((device) => {
                      const thisDevice = device.id === currentDeviceId;
                      return (
                        <li
                          key={device.id}
                          className="flex min-h-11 items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-footnote font-medium text-foreground">
                              {device.label}
                              {thisDevice ? (
                                <span className="ms-1.5 text-caption text-muted-foreground">
                                  {team.deviceThis}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-caption text-muted-foreground">
                              {device.lastSeenAt
                                ? team.deviceLastSeen.replace(
                                    "{time}",
                                    formatExpiry(locale, device.lastSeenAt),
                                  )
                                : "—"}
                            </p>
                          </div>
                          <RevokeDeviceButton
                            deviceId={device.id}
                            deviceLabel={device.label}
                            locale={locale}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
                {member.devices.length > 0 ? (
                  <RevokeAllDevicesButton staffId={member.id} locale={locale} />
                ) : null}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
