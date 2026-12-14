"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, CameraOff, ExternalLink, Flashlight, Search } from "lucide-react";

import {
  lookupCustomerAction,
  type OwnerCustomer,
} from "@/app/[locale]/admin/(protected)/actions";
import { buildWhatsappMessage } from "@/components/owner/messages";
import { OutcomeGrid } from "@/components/owner/outcome-grid";
import { WhatsappConfirm } from "@/components/owner/whatsapp-confirm";
import { Sheet } from "@/components/system/sheet";
import { isWellFormedCardToken } from "@/lib/domain/codes";
import type { Locale } from "@/lib/domain/locales";
import { formatAlgerianPhoneLocal } from "@/lib/domain/phone";
import { formatTime, hoursBetween } from "@/lib/domain/time";
import { formatHours, getCopy } from "@/lib/i18n/v2";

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

/**
 * Counter scanner.
 *
 * Camera (BarcodeDetector with a jsQR fallback) plus a phone search, both
 * resolving through `lookupCustomerAction` into one in-place customer sheet:
 * no navigation per customer, so the counter never loses the camera tab.
 */
export function ScanConsole({
  locale,
  shopName,
  initialCustomer,
  initialError,
}: {
  locale: Locale;
  shopName: string;
  initialCustomer: OwnerCustomer | null;
  initialError: string | null;
}) {
  const copy = getCopy(locale);
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const [active, setActive] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [customer, setCustomer] = useState<OwnerCustomer | null>(initialCustomer);
  const [pending, startTransition] = useTransition();

  const stop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setTorchOn(false);
    setTorchAvailable(false);
  };

  useEffect(() => stop, []);

  const lookup = (input: { token?: string; phone?: string }) => {
    if (busyRef.current) return;
    busyRef.current = true;
    startTransition(async () => {
      try {
        const result = await lookupCustomerAction({ locale, ...input });
        if (result.ok) {
          setCustomer(result.customer);
          setError(null);
        } else {
          setError(
            result.error === "not_found"
              ? input.token
                ? copy.scan.notFound
                : copy.scan.searchEmpty
              : result.error === "invalid_phone"
                ? copy.claim.errPhone
                : copy.scan.invalid,
          );
        }
      } catch {
        setError(copy.scan.error);
      } finally {
        busyRef.current = false;
      }
    });
  };

  const handleValue = (value: string) => {
    const token = extractToken(value);
    if (!token) {
      setError(copy.scan.invalid);
      return;
    }
    stop();
    lookup({ token });
  };

  const start = async () => {
    setError(null);
    setCameraError(null);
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

      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.() as
        | (MediaTrackCapabilities & { torch?: boolean })
        | undefined;
      setTorchAvailable(Boolean(capabilities?.torch));

      const Detector = (
        window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }
      ).BarcodeDetector;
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
          // One failed frame must never stop the scanner.
        }
      }, 280);
    } catch {
      setCameraError(copy.scan.permission);
      stop();
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }],
      } as unknown as MediaTrackConstraints);
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
      setTorchOn(false);
    }
  };

  const closeCustomer = () => {
    setCustomer(null);
    if (initialCustomer) router.replace(`/${locale}/admin/scan`);
  };

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const phone = String(data.get("phone") ?? "").trim();
    if (!phone) return;
    lookup({ phone });
  };

  const now = new Date();
  const gift = customer?.gift ?? null;
  const giftActive = Boolean(
    gift && !gift.usedAt && hoursBetween(now, gift.expiresAt) > 0,
  );
  const giftLine = gift
    ? gift.usedAt
      ? copy.sheet.giftUsed
      : hoursBetween(now, gift.expiresAt) <= 0
        ? copy.sheet.giftExpired
        : copy.sheet.giftRemaining.replace(
            "{hours}",
            formatHours(locale, Math.max(1, hoursBetween(now, gift.expiresAt))),
          )
    : null;

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[20px] bg-foreground">
        <video
          ref={videoRef}
          className="size-full object-cover"
          muted
          playsInline
          aria-label={copy.scan.title}
        />
        {!active ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <Camera
              className="size-8 text-background/70"
              aria-hidden="true"
              strokeWidth={1.5}
            />
            <p className="text-callout text-background/80">{copy.scan.aim}</p>
            <button
              type="button"
              onClick={start}
              className="inline-flex h-12 items-center justify-center rounded-[14px] bg-card px-4 text-callout font-semibold text-foreground active:bg-overlay-press"
            >
              {copy.scan.title}
            </button>
          </div>
        ) : (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-16 inset-y-10 rounded-[16px] border-2 border-background/70"
            />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-3">
              {torchAvailable ? (
                <button
                  type="button"
                  onClick={toggleTorch}
                  aria-pressed={torchOn}
                  className={`inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold backdrop-blur ${
                    torchOn
                      ? "bg-background text-foreground"
                      : "bg-foreground/60 text-background"
                  }`}
                >
                  <Flashlight className="size-4" aria-hidden="true" strokeWidth={1.8} />
                  {copy.scan.torch}
                </button>
              ) : null}
              <button
                type="button"
                onClick={stop}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-foreground/60 px-3 text-footnote font-semibold text-background backdrop-blur"
              >
                <CameraOff className="size-4" aria-hidden="true" strokeWidth={1.8} />
                {copy.scan.close}
              </button>
            </div>
          </>
        )}
      </div>

      {cameraError ? (
        <p className="text-footnote text-destructive" role="alert">
          {cameraError}
        </p>
      ) : null}
      {error ? (
        <p className="text-footnote font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      <form
        onSubmit={search}
        className="rounded-[20px] bg-card p-3"
        aria-label={copy.scan.searchTitle}
      >
        <p className="text-footnote font-semibold text-foreground">
          {copy.scan.searchTitle}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{copy.scan.searchTitle}</span>
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              dir="ltr"
              enterKeyHint="search"
              autoComplete="off"
              placeholder={copy.scan.searchPlaceholder}
              className="h-11 w-full rounded-[12px] border border-separator bg-background px-3 text-start text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-brand"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            aria-label={copy.scan.manual}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary text-primary-foreground active:bg-primary-pressed disabled:opacity-60"
          >
            <Search className="size-4.5" aria-hidden="true" strokeWidth={2} />
          </button>
        </div>
      </form>

      <Sheet
        open={Boolean(customer)}
        onOpenChange={(open) => {
          if (!open) closeCustomer();
        }}
        title={customer?.name ?? copy.scan.title}
        description={
          customer ? (
            <>
              <span dir="ltr">{formatAlgerianPhoneLocal(customer.phone)}</span>
              {giftLine ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{giftLine}</span>
                </>
              ) : null}
            </>
          ) : undefined
        }
        footer={
          <button
            type="button"
            onClick={closeCustomer}
            className="inline-flex h-12 w-full items-center justify-center rounded-[14px] bg-fill text-callout font-semibold text-foreground active:bg-overlay-press"
          >
            {copy.scan.close}
          </button>
        }
      >
        {customer ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex h-6 items-center rounded-full bg-brand-soft px-2 text-caption font-semibold text-brand-soft-foreground">
                {customer.stage === "buyer"
                  ? copy.today.reason.buyer
                  : copy.today.title}
              </span>
              {customer.promise?.status === "scheduled" ? (
                <span className="inline-flex h-6 items-center rounded-full bg-gift-soft px-2 text-caption font-semibold text-gift">
                  {customer.promise.slotAt
                    ? copy.today.reason.promise.replace(
                        "{time}",
                        formatTime(customer.promise.slotAt, locale, {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        }),
                      )
                    : copy.queue.promise}
                </span>
              ) : null}
            </div>

            {customer.gift ? (
              <section
                aria-label={copy.sheet.gift}
                className="rounded-[14px] bg-fill px-3 py-2.5"
              >
                <p className="text-caption font-semibold text-muted-foreground">
                  {copy.sheet.gift}
                </p>
                <p className="mt-0.5 text-body font-semibold text-foreground">
                  {customer.gift.title}
                </p>
                {giftLine ? (
                  <p className="mt-0.5 text-footnote text-muted-foreground">
                    {giftLine}
                  </p>
                ) : null}
              </section>
            ) : null}

            <WhatsappConfirm
              locale={locale}
              customerId={customer.id}
              name={customer.name}
              phone={customer.phone}
              whatsappOptIn={customer.whatsappOptIn}
              message={buildWhatsappMessage({
                locale,
                variant: "followUp",
                name: customer.name,
                shopName,
                expiresAt: customer.gift?.expiresAt ?? null,
                now,
              })}
              variantLabel={copy.queue.variant.followUp}
            />

            <section aria-label={copy.outcome.saved}>
              <OutcomeGrid
                locale={locale}
                customerId={customer.id}
                name={customer.name}
                giftActive={giftActive}
              />
            </section>

            <a
              href={`/${locale}/card/${customer.publicToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-separator bg-card text-callout font-semibold text-foreground active:bg-overlay-press"
            >
              <ExternalLink className="size-4" aria-hidden="true" strokeWidth={1.8} />
              {copy.sheet.openCard}
            </a>
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
