"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Trash2 } from "lucide-react";

import {
  deleteProductImageAction,
  uploadProductImageAction,
} from "@/lib/actions/catalog";

async function fileToDataUrl(file: File, maxSize: number): Promise<{
  dataUrl: string;
  mime: string;
  width: number;
  height: number;
}> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, width, height);
  let dataUrl = canvas.toDataURL("image/webp", 0.78);
  let mime = "image/webp";
  if (!dataUrl.startsWith("data:image/webp")) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    mime = "image/jpeg";
  }
  return { dataUrl, mime, width, height };
}

export function ProductImageUploader({
  productId,
  image,
  locale,
  labels,
}: {
  productId: string;
  image: { id: string; updatedAt: string } | null;
  locale: "ar" | "fr";
  labels: {
    title: string;
    hint: string;
    choose: string;
    remove: string;
    uploading: string;
    error: string;
  };
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const [thumb, full] = await Promise.all([
        fileToDataUrl(file, 480),
        fileToDataUrl(file, 1280),
      ]);
      const formData = new FormData();
      formData.set("locale", locale);
      formData.set("productId", productId);
      formData.set("thumb", thumb.dataUrl.split(",")[1] ?? "");
      formData.set("full", full.dataUrl.split(",")[1] ?? "");
      formData.set("mime", full.mime);
      formData.set("width", String(full.width));
      formData.set("height", String(full.height));
      formData.set("bytes", String(Math.round((full.dataUrl.length * 3) / 4)));
      startTransition(async () => {
        await uploadProductImageAction(formData);
      });
    } catch {
      setError(labels.error);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <ImagePlus className="size-4 text-brand" aria-hidden="true" />
            {labels.title}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{labels.hint}</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => void onChange(event.target.files?.[0])}
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-60"
        >
          {pending ? labels.uploading : labels.choose}
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-destructive-foreground">{error}</p> : null}
      {image ? (
        <div className="mt-3 flex items-center gap-3">
          <img
            src={`/api/images/${image.id}/thumb.webp?v=${encodeURIComponent(image.updatedAt)}`}
            alt=""
            className="size-20 rounded-xl border border-border object-cover"
            width={80}
            height={80}
          />
          <form action={deleteProductImageAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="productId" value={productId} />
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/10"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {labels.remove}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
