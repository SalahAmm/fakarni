import { qrSvg } from "@/lib/qr";
import { cn } from "@/lib/utils";

export async function QrCard({
  value,
  size = 208,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const svg = await qrSvg(value, size, "#000000", "#ffffff");

  return (
    <div
      className={cn(
        "mx-auto w-fit rounded-[12px] bg-white p-2.5 ring-1 ring-black/5",
        className,
      )}
    >
      <div
        style={{ width: size, height: size }}
        className="[&_svg]:size-full"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
