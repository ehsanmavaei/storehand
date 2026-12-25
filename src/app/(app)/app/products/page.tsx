import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { PageSkeleton } from "@/components/app/page-skeleton";
import { Pagination } from "@/components/app/pagination";
import { ProductPanel } from "@/components/app/product-panel";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { buildQuery, parseProductListParams } from "@/lib/list-params";
import { formatMoney } from "@/lib/money";
import { getDb } from "@/server/db/client";
import { getCurrentStore } from "@/server/db/current-store";
import {
  getProduct,
  listProductCategories,
  listProducts,
} from "@/server/services/products";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function productsHref(
  params: ReturnType<typeof parseProductListParams>,
  overrides: Record<string, string | number | undefined> = {},
) {
  return `/app/products${buildQuery({
    q: params.q,
    category: params.category,
    status: params.status,
    sort: params.sort === "name" ? undefined : params.sort,
    page: params.page === 1 ? undefined : params.page,
    product: params.product,
    ...overrides,
  })}`;
}

async function ProductsContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const rawParams = await searchParams;
  let params: ReturnType<typeof parseProductListParams>;

  try {
    params = parseProductListParams(rawParams);
  } catch {
    return (
      <EmptyState
        title="Those filters are not valid"
        body="Clear the filters and try again with a product name, category or status from the lists."
        actionHref="/app/products"
        actionLabel="Clear filters"
      />
    );
  }

  const db = getDb();
  const store = await getCurrentStore(db);
  const [categories, result] = await Promise.all([
    listProductCategories(db, store.id),
    listProducts(
      db,
      store.id,
      {
        query: params.q,
        category: params.category,
        status: params.status,
        sort: params.sort,
        page: params.page,
      },
      store.lowStockLimit,
    ),
  ]);

  const selectedProduct = params.product
    ? await getProduct(db, store.id, params.product)
    : null;

  const hasFilters = Boolean(params.q || params.category || params.status);

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
          <p className="mt-1 text-base text-secondary-text">
            Search, filter and open a product to see its variants, prices and
            stock.
          </p>
        </div>

        <form
          method="get"
          className="grid gap-3 rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-soft)] md:grid-cols-2 xl:grid-cols-4"
        >
          <label className="grid gap-1 text-sm font-medium">
            Search
            <Input
              name="q"
              defaultValue={params.q ?? ""}
              placeholder="Product name"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Category
            <Select name="category" defaultValue={params.category ?? ""}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Status
            <Select name="status" defaultValue={params.status ?? ""}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Sort
            <Select name="sort" defaultValue={params.sort}>
              <option value="name">Name</option>
              <option value="price">Sale price</option>
              <option value="stock">Stock</option>
              <option value="status">Status</option>
            </Select>
          </label>
          <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-4">
            <Button type="submit" className="h-11 min-h-11 px-4">
              Apply filters
            </Button>
            {hasFilters || params.sort !== "name" ? (
              <Link
                href="/app/products"
                className="inline-flex h-11 min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-medium"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        </form>

        {result.total === 0 ? (
          <EmptyState
            title={hasFilters ? "No products match these filters" : "No products yet"}
            body={
              hasFilters
                ? "Try a different search, or clear the filters to see every product in this store."
                : "This store has no products. Seed the sample store, then refresh the page."
            }
            actionHref={hasFilters ? "/app/products" : undefined}
            actionLabel={hasFilters ? "Clear filters" : undefined}
          />
        ) : (
          <>
            <p className="text-sm text-secondary-text">
              {result.total} product{result.total === 1 ? "" : "s"}
            </p>
            <ul className="space-y-2">
              {result.items.map((product) => (
                <li key={product.id}>
                  <Link
                    href={productsHref(params, {
                      product: product.id,
                      page: result.page === 1 ? undefined : result.page,
                    })}
                    className="flex items-start gap-3 rounded-[10px] border border-border bg-surface p-3 shadow-[var(--shadow-soft)] transition-colors duration-150 hover:bg-muted sm:items-center"
                  >
                    {product.imageUrl ? (
                      // Sample images are local SVG placeholders.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="h-12 w-16 shrink-0 rounded-[8px] border border-border object-cover"
                      />
                    ) : null}
                    <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{product.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <StatusBadge status={product.status} />
                          <p className="text-sm text-secondary-text">
                            {product.category}
                            {product.lowStock ? " · Low stock" : ""}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        {product.salePriceMinor < product.priceMinor ? (
                          <>
                            <p className="text-sm text-secondary-text line-through">
                              {formatMoney(product.priceMinor, store.currency)}
                            </p>
                            <p className="font-medium">
                              {formatMoney(product.salePriceMinor, store.currency)}
                            </p>
                          </>
                        ) : (
                          <p className="font-medium">
                            {formatMoney(product.priceMinor, store.currency)}
                          </p>
                        )}
                        <p className="text-sm text-secondary-text">
                          Stock {product.totalStock}
                        </p>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination
              page={result.page}
              pageCount={result.pageCount}
              hrefForPage={(page) =>
                productsHref(params, {
                  page: page === 1 ? undefined : page,
                  product: undefined,
                })
              }
            />
          </>
        )}
      </div>

      {params.product && !selectedProduct ? (
        <EmptyState
          title="That product is not in this store"
          body="It may have been removed, or the link is incomplete. Close this message and choose a product from the list."
          actionHref={productsHref(params, { product: undefined })}
          actionLabel="Back to products"
        />
      ) : null}

      {selectedProduct ? (
        <ProductPanel
          product={selectedProduct}
          currency={store.currency}
          closeHref={productsHref(params, { product: undefined })}
        />
      ) : null}
    </div>
  );
}

export default function ProductsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading products…" />}>
      <ProductsContent searchParams={searchParams} />
    </Suspense>
  );
}
