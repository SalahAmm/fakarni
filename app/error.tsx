"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4">
      <div className="w-full max-w-sm rounded-[4px] border border-border bg-card p-5 text-center">
        <h1 className="text-[20px] font-semibold leading-[30px] text-foreground">
          وقع خطأ
        </h1>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          Une erreur est survenue. عاود المحاولة.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
        >
          عاود
        </button>
      </div>
    </div>
  );
}
