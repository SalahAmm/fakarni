"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CameraOff } from "lucide-react";

import { isWellFormedCardToken } from "@/lib/domain/codes";
import type { Locale } from "@/lib/domain/locales";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
};
type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

function extractToken(value: string): string | null {
  const trimmed = value.trim();
  if (isWellFormedCardToken(trimmed)) return trimmed;
  const match = /\/card\/([A-Z0-9]{16})/i.exec(trimmed);
  if (match?.[1]) return match[1].toUpperCase();
  return null;
}

export function CardScanner({
  locale,
  copy,
}: {
  locale: Locale;
  copy: {
    cameraTitle: string;
    cameraHint: string;
    startCamera: string;
    stopCamera: string;
    cameraDenied: string;
    invalidQr: string;
    manualTitle: string;
    manualPlaceholder: string;
    search: string;
    searching: string;
  };
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  };

  useEffect(() => stop, []);

  const handleValue = (value: string) => {
    const token = extractToken(value);
    if (!token) {
      setError(copy.invalidQr);
      return;
    }
    stop();
    router.push(`/${locale}/admin/scan?token=${token}`);
  };

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);

      const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;
      const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });

      timerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          if (detector) {
            const codes = await detector.detect(video);
            const value = codes[0]?.rawValue;
            if (value) handleValue(value);
            return;
          }
          if (!context) return;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const { default: jsQR } = await import("jsqr");
          const result = jsQR(image.data, image.width, image.height, {
            inversionAttempts: "dontInvert",
          });
          if (result?.data) handleValue(result.data);
        } catch {
          // A single failed frame should not stop the scanner.
        }
      }, 280);
    } catch {
      setError(copy.cameraDenied);
      stop();
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[4px] border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Camera className="size-4 text-stamp" aria-hidden="true" />
              {copy.cameraTitle}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{copy.cameraHint}</p>
          </div>
          <button
            type="button"
            onClick={active ? stop : start}
            className="inline-flex h-10 items-center gap-1.5 rounded-none border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent"
          >
            {active ? <CameraOff className="size-4" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}
            {active ? copy.stopCamera : copy.startCamera}
          </button>
        </div>
        <div className="relative mt-3 aspect-[4/3] overflow-hidden rounded-none bg-scanner">
          <video
            ref={videoRef}
            className="size-full object-cover"
            muted
            playsInline
            aria-label={copy.cameraTitle}
          />
          {!active ? (
            <div className="absolute inset-0 flex items-center justify-center bg-muted text-xs text-muted-foreground">
              {copy.startCamera}
            </div>
          ) : null}
        </div>
        {error ? <p className="mt-2 text-xs text-destructive-foreground">{error}</p> : null}
      </div>

      <form method="get" className="rounded-[4px] border border-border bg-card p-4">
        <h2 className="text-sm font-semibold text-foreground">{copy.manualTitle}</h2>
        <div className="mt-3 flex gap-2">
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            placeholder={copy.manualPlaceholder}
            className="h-11 flex-1 rounded-none border border-border bg-background px-3 text-base text-left text-foreground outline-none focus:border-tape focus:ring-2 focus:ring-tape/20"
          />
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-none bg-tape px-4 text-sm font-semibold text-primary-foreground"
          >
            {copy.search}
          </button>
        </div>
      </form>
    </div>
  );
}
