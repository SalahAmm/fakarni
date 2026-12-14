import Link from "next/link";

/**
 * Shop-app 404. Rendered inside the shop root layout, so it keeps the shop
 * document/theme but offers only shop destinations — never a customer link.
 */
export default function ShopNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <p className="text-title-1 font-semibold text-foreground">ما لقيناش الصفحة</p>
      <p className="mt-1 max-w-[30ch] text-callout text-muted-foreground text-pretty">
        يمكن الرابط قديم ولا تبدل. ارجع لليوم.
      </p>
      <Link
        href="/shop"
        className="mt-5 inline-flex h-14 min-w-44 items-center justify-center rounded-[14px] bg-primary px-5 text-body font-semibold text-primary-foreground active:bg-primary-pressed"
      >
        اليوم
      </Link>
    </main>
  );
}
