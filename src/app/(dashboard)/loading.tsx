export default function Loading() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading</span>
      <div className="h-7 w-32 animate-pulse rounded-md bg-muted" />
      {[4, 3].map((rows, i) => (
        <div key={i} className="surface flex flex-col gap-3 rounded-lg p-4">
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="h-9 animate-pulse rounded-md bg-muted" />
          ))}
        </div>
      ))}
    </div>
  );
}
