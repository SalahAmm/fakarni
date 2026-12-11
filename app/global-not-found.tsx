import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: "404 — MyLife VIP",
  robots: { index: false, follow: false },
};

export default function GlobalNotFound() {
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-chalk text-foreground">
        <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 text-center">
          <p className="text-[11px] font-semibold leading-4 text-muted-foreground">MyLife VIP</p>
          <h1 className="mt-1 text-[22px] font-semibold leading-[30px]">
            الصفحة ما كانتش
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
            Page introuvable. ارجع لبطاقتك أو سجّل زيارة جديدة.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Link
              href="/ar/claim"
              className="inline-flex h-12 items-center justify-center rounded-none bg-tape px-4 text-[13px] font-semibold text-primary-foreground"
            >
              بطاقة VIP
            </Link>
            <Link
              href="/fr/claim"
              className="inline-flex h-11 items-center justify-center text-[12px] font-semibold text-tape"
            >
              Carte VIP (français)
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
