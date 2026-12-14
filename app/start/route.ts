import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Legacy entry point: the customer app owns `/start` (ADR 0008). */
export function GET(): never {
  redirect("/ar/start");
}
