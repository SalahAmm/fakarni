export default function Loading() {
  return (
    <div className="space-y-3" aria-label="Loading">
      <div className="h-6 w-40 animate-pulse rounded-none bg-muted" />
      <div className="h-14 animate-pulse rounded-[4px] bg-muted" />
      <div className="h-64 animate-pulse rounded-[4px] bg-muted" />
    </div>
  );
}
