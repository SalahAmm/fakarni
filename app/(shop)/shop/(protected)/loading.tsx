export default function Loading() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-32 animate-pulse rounded-[10px] bg-fill" />
      <div className="h-24 animate-pulse rounded-[20px] bg-card" />
      <div className="h-16 animate-pulse rounded-[20px] bg-card" />
      <div className="h-16 animate-pulse rounded-[20px] bg-card" />
      <div className="h-14 animate-pulse rounded-[20px] bg-card" />
    </div>
  );
}
