export function ShopLogo({ className = "" }: { className?: string }) {
  return (
    <span
      className={`relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary text-primary-foreground shadow-xs ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="size-6" fill="none">
        <path
          d="M5 19.5V13a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v6.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M5 19.5h22M8 19.5v3.2M24 19.5v3.2M11 14.5v3.2M16 14.5v3.2M21 14.5v3.2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute bottom-0 start-0 h-1 w-full bg-gold/80" />
    </span>
  );
}
