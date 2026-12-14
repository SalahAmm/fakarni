import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export function GET(): never {
  redirect("/ar/start");
}
