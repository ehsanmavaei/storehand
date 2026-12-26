import Link from "next/link";
import type { ReactNode } from "react";

export function EmptyState({
  title,
  body,
  actionHref,
  actionLabel,
  actions,
}: {
  title: string;
  body: string;
  actionHref?: string;
  actionLabel?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="rounded-[10px] border border-border bg-surface p-6 shadow-[var(--shadow-soft)]">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-2 max-w-xl text-base text-secondary-text">{body}</p>
      {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="mt-4 inline-flex h-11 min-h-11 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}
