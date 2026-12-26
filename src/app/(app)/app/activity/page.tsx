import { Suspense } from "react";
import { ActivityUndo } from "@/components/app/activity-undo";
import { EmptyState } from "@/components/app/empty-state";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { formatInTimeZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";
import { listActivityForStore } from "@/server/proposals/store";
import type { ProposalItem } from "@/server/proposals/types";
import { canUndoProposal } from "@/server/proposals/undo";

function asItems(value: unknown): ProposalItem[] {
  return Array.isArray(value) ? (value as ProposalItem[]) : [];
}

function ItemValues({
  items,
  currency,
  side,
}: {
  items: ProposalItem[];
  currency: string;
  side: "before" | "after";
}) {
  if (items.length === 0) {
    return <p className="text-sm text-secondary-text">No values recorded.</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {items.slice(0, 8).map((item, index) => {
        const sale =
          side === "before" ? item.oldSalePriceMinor : item.newSalePriceMinor;
        const price = side === "before" ? item.oldPriceMinor : item.newPriceMinor;
        const stock = side === "before" ? item.oldStock : item.newStock;
        const status = side === "before" ? item.oldStatus : item.newStatus;
        return (
          <li key={`${item.productId}-${item.variantId ?? index}`}>
            {item.productName}
            {item.variantTitle ? ` · ${item.variantTitle}` : ""}
            {sale !== undefined
              ? ` · ${formatMoney(sale, currency)}`
              : price !== undefined
                ? ` · ${formatMoney(price, currency)}`
                : ""}
            {stock !== undefined ? ` · stock ${stock}` : ""}
            {status ? ` · ${status}` : ""}
          </li>
        );
      })}
    </ul>
  );
}

async function ActivityContent() {
  const store = await getCurrentStore();
  const db = getDb();
  const rows = await listActivityForStore(db, store.id);
  const undoFlags = await Promise.all(
    rows.map(async (row) =>
      row.proposalId ? canUndoProposal(db, store.id, row.proposalId) : false,
    ),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity</h1>
        <p className="mt-1 text-base text-secondary-text">
          Approved changes, with the values before and after. Undo prepares a
          reverse change, and it still needs your approval.
        </p>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No approved changes yet"
          body="When you approve a change, it will appear here with the old and new values."
          actionHref="/app"
          actionLabel="Open the assistant"
        />
      ) : (
        <ol className="space-y-4">
          {rows.map((row, index) => (
            <li
              key={row.id}
              className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)]"
            >
              <p className="text-sm text-secondary-text">
                {formatInTimeZone(row.createdAt, store.timezone)} {store.timezone}
              </p>
              <h2 className="mt-1 text-base font-semibold">{row.summary}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium">Before</p>
                  <ItemValues
                    items={asItems(row.before)}
                    currency={store.currency}
                    side="before"
                  />
                </div>
                <div>
                  <p className="text-sm font-medium">After</p>
                  <ItemValues
                    items={asItems(row.after)}
                    currency={store.currency}
                    side="after"
                  />
                </div>
              </div>
              {row.proposalId ? (
                <div className="mt-3">
                  <ActivityUndo
                    proposalId={row.proposalId}
                    allowed={undoFlags[index] ?? false}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading activity…" />}>
      <ActivityContent />
    </Suspense>
  );
}
