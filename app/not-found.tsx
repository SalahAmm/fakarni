import Link from "next/link";

export default function NotFound() {
  return (
    <div className="app-shell flex min-h-dvh items-center justify-center bg-chalk px-4">
      <div className="w-full max-w-sm rounded-[4px] border border-border bg-card p-5 text-center">
        <p className="text-[11px] font-semibold leading-4 text-muted-foreground">404</p>
        <h1 className="mt-1 text-[22px] font-semibold leading-[30px] text-foreground">
          الصفحة ما كانتش
        </h1>
        <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
          Page introuvable. ارجع لبطاقتك أو سجّل زيارة جديدة.
        </p>
        <Link
          href="/ar/claim"
          className="mt-4 inline-flex h-12 items-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
        >
          بطاقة VIP
        </Link>
      </div>
    </div>
  );
}
