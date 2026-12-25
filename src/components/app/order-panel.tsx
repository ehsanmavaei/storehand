import Link from "next/link";
import { formatInTimeZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { OrderView } from "@/server/services/orders";
import { StatusBadge } from "./status-badge";

export function OrderPanel({
  order,
  currency,
  timeZone,
  closeHref,
}: {
  order: OrderView;
  currency: string;
  timeZone: string;
  closeHref: string;
}) {
  return (
    <aside
      aria-labelledby="order-panel-title"
      className="fixed inset-0 z-30 overflow-y-auto bg-background p-4 pb-8 lg:static lg:z-0 lg:w-[360px] lg:shrink-0 lg:overflow-visible lg:rounded-[10px] lg:border lg:border-border lg:bg-surface lg:p-5 lg:shadow-[var(--shadow-soft)]"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-secondary-text">{order.customerName}</p>
          <h2 id="order-panel-title" className="text-xl font-semibold">
            {order.number}
          </h2>
        </div>
        <Link
          href={closeHref}
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-3 text-sm font-medium"
        >
          Close
        </Link>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <StatusBadge status={order.status} />
        <p className="text-sm text-secondary-text">
          {formatInTimeZone(order.placedAt, timeZone)}
        </p>
      </div>
      <p className="text-lg font-semibold">
        {formatMoney(order.totalMinor, currency)}
      </p>
      <h3 className="mt-5 text-base font-semibold">Items</h3>
      <ul className="mt-3 space-y-3">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="flex items-start justify-between gap-3 rounded-[10px] border border-border p-3"
          >
            <div>
              <p className="font-medium">{item.productName}</p>
              <p className="text-sm text-secondary-text">
                Quantity {item.quantity}
              </p>
            </div>
            <p className="font-medium">
              {formatMoney(item.unitPriceMinor, currency)}
            </p>
          </li>
        ))}
      </ul>
    </aside>
  );
}
