import { and, asc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import {
  discounts,
  orderItems,
  orders,
  products,
  stores,
  variants,
} from "@/server/db/schema";
import { salePriceMinor } from "./pricing";

const productStatusSchema = z.enum(["draft", "active", "archived"]);

export const searchProductsInputSchema = z.object({
  query: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  status: productStatusSchema.optional(),
  minPriceMinor: z.number().int().nonnegative().optional(),
  maxPriceMinor: z.number().int().nonnegative().optional(),
  maxStock: z.number().int().nonnegative().optional(),
  limit: z.number().int().min(1).max(50).default(50),
});

export type SearchProductsInput = z.input<typeof searchProductsInputSchema>;

export type ProductVariantView = {
  id: string;
  sku: string;
  title: string;
  priceMinor: number;
  salePriceMinor: number;
  stock: number;
  version: number;
};

export type ProductView = {
  id: string;
  name: string;
  description: string;
  category: string;
  status: "draft" | "active" | "archived";
  imageUrl: string | null;
  version: number;
  variants: ProductVariantView[];
};

async function loadActiveDiscounts(
  db: Database,
  storeId: string,
  productIds: string[],
  now: Date,
) {
  if (productIds.length === 0) {
    return [];
  }

  return db
    .select()
    .from(discounts)
    .where(
      and(
        eq(discounts.storeId, storeId),
        inArray(discounts.productId, productIds),
        sql`${discounts.cancelledAt} IS NULL`,
        lte(discounts.startsAt, now),
        sql`${discounts.endsAt} > ${now}`,
      ),
    );
}

function toProductView(
  product: typeof products.$inferSelect,
  productVariants: Array<typeof variants.$inferSelect>,
  productDiscounts: Array<typeof discounts.$inferSelect>,
  now: Date,
): ProductView {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    status: product.status,
    imageUrl: product.imageUrl,
    version: product.version,
    variants: productVariants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      title: variant.title,
      priceMinor: variant.priceMinor,
      salePriceMinor: salePriceMinor(variant.priceMinor, productDiscounts, now),
      stock: variant.stock,
      version: variant.version,
    })),
  };
}

export async function getProduct(
  db: Database,
  storeId: string,
  productId: string,
  now = new Date(),
): Promise<ProductView | null> {
  const parsedId = z.uuid().safeParse(productId);
  if (!parsedId.success) {
    return null;
  }
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.id, parsedId.data)))
    .limit(1);

  if (!product) {
    return null;
  }

  const productVariants = await db
    .select()
    .from(variants)
    .where(
      and(eq(variants.storeId, storeId), eq(variants.productId, product.id)),
    )
    .orderBy(asc(variants.sku));

  const productDiscounts = await loadActiveDiscounts(
    db,
    storeId,
    [product.id],
    now,
  );

  return toProductView(product, productVariants, productDiscounts, now);
}

export async function searchProducts(
  db: Database,
  storeId: string,
  rawInput: SearchProductsInput = {},
  now = new Date(),
): Promise<ProductView[]> {
  const input = searchProductsInputSchema.parse(rawInput);
  const filters = [eq(products.storeId, storeId)];

  if (input.query) {
    const pattern = `%${input.query}%`;
    const textFilter = or(
      ilike(products.name, pattern),
      ilike(products.description, pattern),
    );
    if (textFilter) {
      filters.push(textFilter);
    }
  }
  if (input.category) {
    filters.push(eq(products.category, input.category));
  }
  if (input.status) {
    filters.push(eq(products.status, input.status));
  }

  const matchedProducts = await db
    .select()
    .from(products)
    .where(and(...filters))
    .orderBy(asc(products.name))
    .limit(input.limit);

  if (matchedProducts.length === 0) {
    return [];
  }

  const productIds = matchedProducts.map((product) => product.id);
  const matchedVariants = await db
    .select()
    .from(variants)
    .where(
      and(eq(variants.storeId, storeId), inArray(variants.productId, productIds)),
    )
    .orderBy(asc(variants.sku));

  const productDiscounts = await loadActiveDiscounts(
    db,
    storeId,
    productIds,
    now,
  );

  const hasVariantFilter =
    input.minPriceMinor !== undefined ||
    input.maxPriceMinor !== undefined ||
    input.maxStock !== undefined;

  return matchedProducts
    .map((product) => {
      const productVariants = matchedVariants.filter(
        (variant) => variant.productId === product.id,
      );
      const filteredVariants = productVariants.filter((variant) => {
        if (
          input.minPriceMinor !== undefined &&
          variant.priceMinor < input.minPriceMinor
        ) {
          return false;
        }
        if (
          input.maxPriceMinor !== undefined &&
          variant.priceMinor > input.maxPriceMinor
        ) {
          return false;
        }
        if (input.maxStock !== undefined && variant.stock > input.maxStock) {
          return false;
        }
        return true;
      });

      if (hasVariantFilter && filteredVariants.length === 0) {
        return null;
      }

      return toProductView(
        product,
        hasVariantFilter ? filteredVariants : productVariants,
        productDiscounts.filter((discount) => discount.productId === product.id),
        now,
      );
    })
    .filter((product): product is ProductView => product !== null);
}

export async function getLowStock(
  db: Database,
  storeId: string,
  limit?: number,
): Promise<
  Array<{
    productId: string;
    productName: string;
    variantId: string;
    sku: string;
    title: string;
    stock: number;
  }>
> {
  const [store] = await db
    .select({ lowStockLimit: stores.lowStockLimit })
    .from(stores)
    .where(eq(stores.id, storeId))
    .limit(1);

  if (!store) {
    return [];
  }

  const threshold = limit ?? store.lowStockLimit;
  z.number().int().nonnegative().parse(threshold);

  return db
    .select({
      productId: products.id,
      productName: products.name,
      variantId: variants.id,
      sku: variants.sku,
      title: variants.title,
      stock: variants.stock,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(variants.storeId, storeId),
        eq(products.storeId, storeId),
        eq(products.status, "active"),
        lte(variants.stock, threshold),
      ),
    )
    .orderBy(asc(variants.stock), asc(products.name))
    .limit(50);
}

export const listProductsInputSchema = z.object({
  query: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  status: productStatusSchema.optional(),
  sort: z.enum(["name", "price", "stock", "status"]).default("name"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(12),
});

export type ListProductsInput = z.input<typeof listProductsInputSchema>;

export type ProductListItem = {
  id: string;
  name: string;
  category: string;
  status: "draft" | "active" | "archived";
  imageUrl: string | null;
  priceMinor: number;
  salePriceMinor: number;
  totalStock: number;
  lowStock: boolean;
};

export type ProductListResult = {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export async function listProductCategories(
  db: Database,
  storeId: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ category: products.category })
    .from(products)
    .where(eq(products.storeId, storeId))
    .orderBy(asc(products.category));

  return rows.map((row) => row.category);
}

export async function listProducts(
  db: Database,
  storeId: string,
  rawInput: ListProductsInput = {},
  lowStockLimit = 5,
  now = new Date(),
): Promise<ProductListResult> {
  const input = listProductsInputSchema.parse(rawInput);
  const matched = await searchProducts(
    db,
    storeId,
    {
      query: input.query,
      category: input.category,
      status: input.status,
      limit: 50,
    },
    now,
  );

  const items = matched
    .map((product) => {
      const prices = product.variants.map((variant) => variant.priceMinor);
      const salePrices = product.variants.map((variant) => variant.salePriceMinor);
      const totalStock = product.variants.reduce(
        (sum, variant) => sum + variant.stock,
        0,
      );
      const priceMinor = prices.length > 0 ? Math.min(...prices) : 0;
      const salePrice = salePrices.length > 0 ? Math.min(...salePrices) : 0;

      return {
        id: product.id,
        name: product.name,
        category: product.category,
        status: product.status,
        imageUrl: product.imageUrl,
        priceMinor,
        salePriceMinor: salePrice,
        totalStock,
        lowStock: product.variants.some(
          (variant) => variant.stock <= lowStockLimit,
        ),
      };
    })
    .sort((left, right) => {
      if (input.sort === "price") {
        return left.salePriceMinor - right.salePriceMinor || left.name.localeCompare(right.name);
      }
      if (input.sort === "stock") {
        return left.totalStock - right.totalStock || left.name.localeCompare(right.name);
      }
      if (input.sort === "status") {
        return left.status.localeCompare(right.status) || left.name.localeCompare(right.name);
      }
      return left.name.localeCompare(right.name);
    });

  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize));
  const page = Math.min(input.page, pageCount);
  const start = (page - 1) * input.pageSize;

  return {
    items: items.slice(start, start + input.pageSize),
    total,
    page,
    pageSize: input.pageSize,
    pageCount,
  };
}

export async function getProductRecentSales(
  db: Database,
  storeId: string,
  productId: string,
  start: Date,
  end: Date,
): Promise<{ units: number; revenueMinor: number }> {
  const parsedId = z.uuid().parse(productId);
  const [row] = await db
    .select({
      units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      revenueMinor: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPriceMinor}), 0)`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(variants, eq(variants.id, orderItems.variantId))
    .where(
      and(
        eq(orderItems.storeId, storeId),
        eq(orders.storeId, storeId),
        eq(variants.storeId, storeId),
        eq(variants.productId, parsedId),
        gte(orders.placedAt, start),
        sql`${orders.placedAt} < ${end}`,
        inArray(orders.status, ["paid", "fulfilled"]),
      ),
    );

  return {
    units: Number(row?.units ?? 0),
    revenueMinor: Number(row?.revenueMinor ?? 0),
  };
}
