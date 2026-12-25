import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { OrderPanel } from "@/components/app/order-panel";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { Pagination } from "@/components/app/pagination";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { lastNDaysRange, formatInTimeZone } from "@/lib/dates";
import { buildQuery, parseOrderListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";
import { getOrder, listOrders } from "@/server/services/orders";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function ordersHref(
  params: ReturnType<typeof parseOrderListParams>,
  overrides: Record<string, string | number | undefined> = {},
) {
  return `/app/orders${buildQuery({
    q: params.q,
    status: params.status,
    period: params.period === "all" ? undefined : params.period,
    page: params.page === 1 ? undefined : params.page,
    order: params.order,
    ...overrides,
  })}`;
}

async function OrdersContent({ searchParams }: { searchParams: SearchParams }) {
  const rawParams = await searchParams;
  let params: ReturnType<typeof parseOrderListParams>;

  try {
    params = parseOrderListParams(rawParams);
  } catch {
    return (
      <EmptyState
        title="Those filters are not valid"
        body="Clear the filters and try again with an order number, customer name or status from the lists."
        actionHref="/app/orders"
        actionLabel="Clear filters"
      />
    );
  }

  const db = getDb();
  const store = await getCurrentStore(db);
  const range =
    params.period === "all"
      ? undefined
      : lastNDaysRange(Number(params.period), new Date(), store.timezone);

  const result = await listOrders(db, store.id, {
    query: params.q,
    status: params.status,
    start: range?.start,
    end: range?.end,
    page: params.page,
  });

  const selectedOrder = params.order
    ? await getOrder(db, store.id, params.order)
    : null;

  const hasFilters = Boolean(
    params.q || params.status || params.period !== "all",
  );

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
          <p className="mt-1 text-base text-secondary-text">
            Search by order number or customer, then open an order to see its
            items.
          </p>
        </div>

        <form
          method="get"
          className="grid gap-3 rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)] xl:grid-cols-3"
        >
          <label className="grid gap-1 text-sm font-medium">
            Search
            <Input
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Order number or customer"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Status
            <Select name="status" defaultValue={params.status ?? ""}>
              <option value="">All statuses</option>
              <option value="paid">Paid</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Period
            <Select name="period" defaultValue={params.period}>
              <option value="all">All dates</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
          </label>
          <div className="flex flex-wrap gap-2 xl:col-span-3">
            <Button type="submit" className="h-11 min-h-11 px-4">
              Apply filters
            </Button>
            {hasFilters ? (
              <Link
                href="/app/orders"
                className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        </form>

        {result.total === 0 ? (
          <EmptyState
            title={hasFilters ? "No orders match these filters" : "No orders yet"}
            body={
              hasFilters
                ? "Try a different search, or clear the filters to see every order in this store."
                : "This store has no orders. Seed the sample store, then refresh the page."
            }
            actionHref={hasFilters ? "/app/orders" : undefined}
            actionLabel={hasFilters ? "Clear filters" : undefined}
          />
        ) : (
          <>
            <p className="text-sm text-secondary-text">
              {result.total} order{result.total === 1 ? "" : "s"}
            </p>
            <ul className="space-y-2">
              {result.items.map((order) => (
                <li key={order.id}>
                  <Link
                    href={ordersHref(params, {
                      order: order.id,
                      page: result.page === 1 ? undefined : result.page,
                    })}
                    className="flex items-start justify-between gap-3 rounded-[10px] border border-border bg-surface p-3 shadow-[var(--shadow-soft)] transition-colors duration-150 hover:bg-muted"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{order.number}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusBadge status={order.status} />
                        <p className="text-sm text-secondary-text">
                          {order.customerName} ·{" "}
                          {formatInTimeZone(order.placedAt, store.timezone)}
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 font-medium">
                      {formatMoney(order.totalMinor, store.currency)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={result.page}
              pageCount={result.pageCount}
              hrefForPage={(page) =>
                ordersHref(params, {
                  page: page === 1 ? undefined : page,
                  order: undefined,
                })
              }
            />
          </>
        )}
      </div>

      {params.order && !selectedOrder ? (
        <EmptyState
          title="That order is not in this store"
          body="It may have been removed, or the link is incomplete. Close this message and choose an order from the list."
          actionHref={ordersHref(params, { order: undefined })}
          actionLabel="Back to orders"
        />
      ) : null}

      {selectedOrder ? (
        <OrderPanel
          order={selectedOrder}
          currency={store.currency}
          timeZone={store.timezone}
          closeHref={ordersHref(params, { order: undefined })}
        />
      ) : null}
    </div>
  );
}

export default function OrdersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading orders…" />}>
      <OrdersContent searchParams={searchParams} />
    </Suspense>
  );
}
