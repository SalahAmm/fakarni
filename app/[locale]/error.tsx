"use client";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="container-page flex min-h-[60dvh] flex-col items-center justify-center py-16 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">MyLife VIP</p>
      <h1 className="mt-3 text-3xl font-bold text-foreground">وقع خطأ غير متوقع</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        Une erreur est survenue. عاود المحاولة.
        {error.digest ? <span className="mt-1 block text-xs">#{error.digest}</span> : null}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 inline-flex h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
      >
        عاود المحاولة / Réessayer
      </button>
    </div>
  );
}
