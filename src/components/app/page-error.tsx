"use client";

import { Button } from "@/components/ui/button";

export function PageError({
  title,
  retry,
}: {
  title: string;
  retry: () => void;
}) {
  return (
    <div className="rounded-[10px] border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      <p className="mt-2 max-w-xl text-base text-secondary-text">
        The store data could not be loaded. Check that the database is running
        and the sample store is seeded, then try again.
      </p>
      <Button type="button" className="mt-4 h-11 min-h-11 px-4" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
