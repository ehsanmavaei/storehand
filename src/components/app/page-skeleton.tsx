export function PageSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-4" aria-live="polite" aria-busy="true">
      <p className="text-base text-secondary-text">{label}</p>
      <div className="h-11 rounded-[10px] border border-border bg-surface" />
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-16 rounded-[10px] border border-border bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
