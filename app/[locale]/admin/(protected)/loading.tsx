export default function Loading() {
  return (
    <div className="space-y-3" aria-label="Loading">
      <div className="h-6 w-32 animate-pulse rounded-none bg-muted" />
      <div className="h-24 animate-pulse rounded-[4px] bg-muted" />
      <div className="h-16 animate-pulse rounded-[4px] bg-muted" />
      <div className="h-16 animate-pulse rounded-[4px] bg-muted" />
    </div>
  );
}
