import { CUSTOMER_MANIFEST } from "@/lib/pwa/manifests";

export const dynamic = "force-static";

export function GET(): Response {
  return new Response(JSON.stringify(CUSTOMER_MANIFEST), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
