"use client";

import { useTransition } from "react";
import { MessageCircle } from "lucide-react";

import { logOutreachAction } from "@/lib/actions/outreach";

export function FollowUpButton({
  locale,
  customerId,
  notificationId,
  message,
  href,
  label,
}: {
  locale: "ar" | "fr";
  customerId: string;
  notificationId: string;
  message: string;
  href: string;
  label: string;
}) {
  const [pending, startTransition] = useTransition();

  const onClick = () => {
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    const data = new FormData();
    data.set("locale", locale);
    data.set("customerId", customerId);
    data.set("notificationId", notificationId);
    data.set("message", message);
    startTransition(async () => {
      await logOutreachAction(data);
    });
    if (!opened) window.location.href = href;
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-60"
    >
      <MessageCircle className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}
