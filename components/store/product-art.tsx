export function ProductArt({
  family,
  name,
  className = "",
}: {
  family: string;
  name: string;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.slice(0, 1))
    .join("");
  const isBed = family === "lit";
  const isAccessory = family === "accessoire";
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_20%_15%,#f6e7d8,transparent_55%),linear-gradient(135deg,#efe2d2,#e5d4c2)] ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 180"
        className="absolute inset-0 size-full opacity-70"
        preserveAspectRatio="xMidYMid slice"
      >
        {isAccessory ? (
          <>
            <ellipse cx="120" cy="96" rx="68" ry="36" fill="#fffdf9" opacity=".72" />
            <path d="M58 96c8-28 28-44 62-44s54 16 62 44" fill="#d7bda4" opacity=".55" />
            <path d="M72 110h96" stroke="#a9502b" strokeWidth="2" opacity=".35" />
          </>
        ) : isBed ? (
          <>
            <rect x="36" y="92" width="168" height="26" rx="10" fill="#fffdf9" opacity=".75" />
            <rect x="52" y="78" width="136" height="24" rx="9" fill="#d7bda4" opacity=".6" />
            <rect x="28" y="70" width="20" height="62" rx="8" fill="#2f4036" opacity=".88" />
            <rect x="192" y="70" width="20" height="62" rx="8" fill="#2f4036" opacity=".88" />
            <path d="M52 120v28M188 120v28" stroke="#2f4036" strokeWidth="5" strokeLinecap="round" opacity=".7" />
          </>
        ) : (
          <>
            <rect x="34" y="82" width="172" height="48" rx="14" fill="#fffdf9" opacity=".78" />
            <path d="M34 94h172" stroke="#a9502b" strokeWidth="2" opacity=".25" />
            <path d="M48 106h144M48 116h144" stroke="#a9502b" strokeWidth="1.5" opacity=".16" />
            <rect x="52" y="70" width="136" height="20" rx="10" fill="#d7bda4" opacity=".65" />
          </>
        )}
      </svg>
      <div className="relative flex flex-col items-center gap-1 text-center">
        <span className="rounded-full bg-background/70 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/60">
          {isAccessory ? "Accessoire" : isBed ? "Lit" : "Matelas"}
        </span>
        <span className="text-2xl font-bold text-primary/80">{initials}</span>
      </div>
    </div>
  );
}
