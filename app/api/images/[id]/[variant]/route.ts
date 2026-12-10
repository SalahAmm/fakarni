import { eq } from "drizzle-orm";

import { getReadDb } from "@/lib/db/read";
import { productImages } from "@/lib/db/schema";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; variant: string }> },
) {
  const { id, variant } = await context.params;
  if (variant !== "thumb.webp" && variant !== "full.webp") {
    return new Response("Not found", { status: 404 });
  }
  const rows = await getReadDb()
    .select()
    .from(productImages)
    .where(eq(productImages.id, id))
    .limit(1);
  const image = rows[0];
  if (!image) return new Response("Not found", { status: 404 });
  const base64 = variant === "thumb.webp" ? image.thumbData : image.fullData;
  const bytes = Buffer.from(base64, "base64");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": image.mime,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
