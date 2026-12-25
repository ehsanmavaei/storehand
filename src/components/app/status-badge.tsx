const labels: Record<string, string> = {
  draft: "Draft",
  active: "Active",
  archived: "Archived",
  paid: "Paid",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export function StatusBadge({ status }: { status: string }) {
  const label = labels[status] ?? status;
  const tone =
    status === "active" || status === "fulfilled" || status === "paid"
      ? "text-primary"
      : status === "draft" || status === "cancelled" || status === "refunded"
        ? "text-warning"
        : "text-secondary-text";

  return (
    <span
      className={`inline-flex items-center rounded-full border border-border bg-surface px-2 py-0.5 text-sm font-medium ${tone}`}
    >
      {label}
    </span>
  );
}
