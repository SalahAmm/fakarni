"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

type ScannerState = "idle" | "starting" | "scanning";

/**
 * QR scanner with single-flight lifecycle: the start button disables while
 * the camera warms up, detection ticks serialize (no overlapping frames),
 * and the first valid token stops the camera before navigating — repeated
 * frames can never double-navigate.
 */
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
  const detectingRef = useRef(false);
  const foundRef = useRef(false);
  const [state, setState] = useState<ScannerState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState(false);

  const startingLabel = locale === "ar" ? "جاري فتح الكاميرا…" : "Ouverture de la caméra…";
  const scanningLabel = locale === "ar" ? "وجّهها لبطاقة الزبون" : "Visez la carte du visiteur";

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    detectingRef.current = false;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const handleValue = useCallback(
    (value: string) => {
      if (foundRef.current) return;
      const token = extractToken(value);
      if (!token) {
        setError(copy.invalidQr);
        return;
      }
      foundRef.current = true;
      setFound(true);
      setError(null);
      stop();
      router.push(`/${locale}/admin/scan?token=${token}`);
    },
    [copy.invalidQr, locale, router, stop],
  );

  const start = async () => {
    if (state !== "idle") return;
    foundRef.current = false;
    setFound(false);
    setError(null);
    setState("starting");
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
      setState("scanning");

      const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;
      const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });

      timerRef.current = window.setInterval(async () => {
        if (detectingRef.current || foundRef.current) return;
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        detectingRef.current = true;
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
        } finally {
          detectingRef.current = false;
        }
      }, 280);
    } catch {
      setError(copy.cameraDenied);
      stop();
    }
  };

  const busy = state === "starting";

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-border bg-card p-4 sheet-shadow">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <Camera className="size-4 text-stamp" aria-hidden="true" />
              {copy.cameraTitle}
            </h2>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{copy.cameraHint}</p>
          </div>
          <button
            type="button"
            onClick={state === "scanning" ? stop : start}
            disabled={busy}
            aria-live="polite"
            className="pressable inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[13px] font-semibold text-foreground disabled:opacity-60"
          >
            {state === "scanning" ? (
              <CameraOff className="size-4" aria-hidden="true" />
            ) : (
              <Camera className="size-4" aria-hidden="true" />
            )}
            {state === "scanning" ? copy.stopCamera : state === "starting" ? startingLabel : copy.startCamera}
          </button>
        </div>
        <div className="relative mt-3 aspect-[4/3] overflow-hidden rounded-[16px] bg-scanner">
          <video
            ref={videoRef}
            className="size-full object-cover"
            muted
            playsInline
            aria-label={copy.cameraTitle}
          />
          {state === "idle" ? (
            <div className="absolute inset-0 flex items-center justify-center bg-muted text-[12px] text-muted-foreground">
              {copy.startCamera}
            </div>
          ) : null}
          {state === "scanning" ? (
            <div className="absolute inset-x-0 bottom-0 bg-night/70 px-3 py-2 text-center text-[12px] font-medium leading-5 text-white">
              {scanningLabel}
            </div>
          ) : null}
        </div>
        {found ? (
          <p className="mt-2 text-[12px] font-medium leading-5 text-success-foreground" role="status">
            {locale === "ar" ? "لقينا البطاقة…" : "Carte trouvée…"}
          </p>
        ) : null}
        {error ? (
          <p className="mt-2 text-[12px] leading-5 text-stamp" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <form method="get" className="rounded-[20px] border border-border bg-card p-4 sheet-shadow">
        <h2 className="text-[15px] font-semibold text-foreground">{copy.manualTitle}</h2>
        <div className="mt-3 flex gap-2">
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            dir="ltr"
            placeholder={copy.manualPlaceholder}
            className="h-14 min-w-0 flex-1 rounded-[14px] border border-input/40 bg-muted px-4 text-base text-left text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:bg-card focus:ring-2 focus:ring-ring/25"
          />
          <button
            type="submit"
            className="pressable inline-flex h-14 shrink-0 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-primary-foreground"
          >
            {copy.search}
          </button>
        </div>
      </form>
    </div>
  );
}
