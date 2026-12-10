import Link from "next/link";

export default function LocaleNotFound() {
  return (
    <div className="container-page flex min-h-[60dvh] flex-col items-center justify-center py-16 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
        MyLife VIP
      </p>
      <h1 className="mt-3 text-3xl font-bold text-foreground">الصفحة ما لقيناهاش</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        Page introuvable. ارجع للرئيسية أو شوف التشكيلة.
      </p>
      <div className="mt-6 flex gap-2">
        <Link
          href="/ar"
          className="inline-flex h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground"
        >
          الرئيسية
        </Link>
        <Link
          href="/fr"
          className="inline-flex h-11 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground"
        >
          Accueil
        </Link>
      </div>
    </div>
  );
}
