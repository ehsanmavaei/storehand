import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { ProductView } from "@/server/services/products";
import { StatusBadge } from "./status-badge";

export function ProductPanel({
  product,
  currency,
  closeHref,
}: {
  product: ProductView;
  currency: string;
  closeHref: string;
}) {
  return (
    <aside
      aria-labelledby="product-panel-title"
      className="fixed inset-0 z-30 overflow-y-auto bg-background p-4 pb-8 lg:static lg:z-0 lg:w-[360px] lg:shrink-0 lg:overflow-visible lg:rounded-[10px] lg:border lg:border-border lg:bg-surface lg:p-5 lg:shadow-[var(--shadow-soft)]"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-secondary-text">{product.category}</p>
          <h2 id="product-panel-title" className="text-xl font-semibold">
            {product.name}
          </h2>
        </div>
        <Link
          href={closeHref}
          className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-3 text-sm font-medium"
        >
          Close
        </Link>
      </div>
      {product.imageUrl ? (
        // Sample images are local SVG placeholders.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.imageUrl}
          alt=""
          className="mb-4 h-40 w-full rounded-[10px] border border-border object-cover"
        />
      ) : null}
      <div className="mb-4">
        <StatusBadge status={product.status} />
      </div>
      <p className="text-base text-secondary-text">{product.description}</p>
      <h3 className="mt-5 text-base font-semibold">Variants</h3>
      <ul className="mt-3 space-y-3">
        {product.variants.map((variant) => (
          <li
            key={variant.id}
            className="rounded-[10px] border border-border p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{variant.title}</p>
                <p className="text-sm text-secondary-text">{variant.sku}</p>
              </div>
              <div className="text-right">
                {variant.salePriceMinor < variant.priceMinor ? (
                  <>
                    <p className="text-sm text-secondary-text line-through">
                      {formatMoney(variant.priceMinor, currency)}
                    </p>
                    <p className="font-medium">
                      {formatMoney(variant.salePriceMinor, currency)}
                    </p>
                  </>
                ) : (
                  <p className="font-medium">
                    {formatMoney(variant.priceMinor, currency)}
                  </p>
                )}
                <p className="text-sm text-secondary-text">
                  Stock {variant.stock}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
