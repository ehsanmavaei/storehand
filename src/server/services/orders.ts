import { and, desc, eq, gte, ilike, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { DateRange } from "@/lib/dates";
import type { Database } from "@/server/db/client";
import { orderItems, orders, products, variants } from "@/server/db/schema";

const orderStatusSchema = z.enum(["paid", "fulfilled", "cancelled", "refunded"]);
const countableStatuses = ["paid", "fulfilled"] as const;

export const searchOrdersInputSchema = z.object({
  query: z.string().trim().max(80).optional(),
  status: orderStatusSchema.optional(),
  start: z.date().optional(),
  end: z.date().optional(),
  limit: z.number().int().min(1).max(50).default(50),
});

export type SearchOrdersInput = z.input<typeof searchOrdersInputSchema>;

export type OrderItemView = {
  id: string;
  variantId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
};

export type OrderView = {
  id: string;
  number: string;
  customerName: string;
  status: "paid" | "fulfilled" | "cancelled" | "refunded";
  totalMinor: number;
  placedAt: Date;
  items: OrderItemView[];
};

export type SalesSummary = {
  orderCount: number;
  revenueMinor: number;
  averageOrderMinor: number;
};

export type RankedProduct = {
  productId: string;
  productName: string;
  units: number;
  revenueMinor: number;
};

function rangeFilters(storeId: string, range?: DateRange) {
  const filters = [eq(orders.storeId, storeId)];
  if (range) {
    filters.push(gte(orders.placedAt, range.start));
    filters.push(sql`${orders.placedAt} < ${range.end}`);
  }
  return filters;
}

export async function getSalesSummary(
  db: Database,
  storeId: string,
  range: DateRange,
): Promise<SalesSummary> {
  const [row] = await db
    .select({
      orderCount: sql<number>`count(*)`,
      revenueMinor: sql<number>`coalesce(sum(${orders.totalMinor}), 0)`,
    })
    .from(orders)
    .where(
      and(
        ...rangeFilters(storeId, range),
        inArray(orders.status, [...countableStatuses]),
      ),
    );

  const orderCount = Number(row?.orderCount ?? 0);
  const revenueMinor = Number(row?.revenueMinor ?? 0);

  return {
    orderCount,
    revenueMinor,
    averageOrderMinor:
      orderCount === 0 ? 0 : Math.round(revenueMinor / orderCount),
  };
}

export async function getTopProducts(
  db: Database,
  storeId: string,
  range: DateRange,
  sortBy: "units" | "revenue" = "units",
  limit = 10,
): Promise<RankedProduct[]> {
  z.number().int().min(1).max(50).parse(limit);

  const rows = await db
    .select({
      productId: products.id,
      productName: products.name,
      units: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      revenueMinor: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPriceMinor}), 0)`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(variants, eq(variants.id, orderItems.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(orderItems.storeId, storeId),
        eq(orders.storeId, storeId),
        eq(variants.storeId, storeId),
        eq(products.storeId, storeId),
        gte(orders.placedAt, range.start),
        sql`${orders.placedAt} < ${range.end}`,
        inArray(orders.status, [...countableStatuses]),
      ),
    )
    .groupBy(products.id, products.name)
    .orderBy(
      sortBy === "revenue"
        ? desc(sql`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPriceMinor}), 0)`)
        : desc(sql`coalesce(sum(${orderItems.quantity}), 0)`),
    )
    .limit(limit);

  return rows.map((row) => ({
    productId: row.productId,
    productName: row.productName,
    units: Number(row.units),
    revenueMinor: Number(row.revenueMinor),
  }));
}

export async function getSlowProducts(
  db: Database,
  storeId: string,
  range: DateRange,
  maxUnits = 0,
  limit = 20,
): Promise<RankedProduct[]> {
  z.number().int().nonnegative().parse(maxUnits);
  z.number().int().min(1).max(50).parse(limit);

  const sold = await db
    .select({
      productId: variants.productId,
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
        gte(orders.placedAt, range.start),
        sql`${orders.placedAt} < ${range.end}`,
        inArray(orders.status, [...countableStatuses]),
      ),
    )
    .groupBy(variants.productId);

  const soldByProduct = new Map(
    sold.map((row) => [
      row.productId,
      { units: Number(row.units), revenueMinor: Number(row.revenueMinor) },
    ]),
  );

  const activeProducts = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.status, "active")));

  return activeProducts
    .map((product) => {
      const sales = soldByProduct.get(product.id);
      return {
        productId: product.id,
        productName: product.name,
        units: sales?.units ?? 0,
        revenueMinor: sales?.revenueMinor ?? 0,
      };
    })
    .filter((product) => product.units <= maxUnits)
    .sort((left, right) => left.units - right.units || left.productName.localeCompare(right.productName))
    .slice(0, limit);
}

export async function searchOrders(
  db: Database,
  storeId: string,
  rawInput: SearchOrdersInput = {},
): Promise<OrderView[]> {
  const input = searchOrdersInputSchema.parse(rawInput);
  const filters = [eq(orders.storeId, storeId)];

  if (input.query) {
    const pattern = `%${input.query}%`;
    const textFilter = sql`(${ilike(orders.number, pattern)} OR ${ilike(orders.customerName, pattern)})`;
    filters.push(textFilter);
  }
  if (input.status) {
    filters.push(eq(orders.status, input.status));
  }
  if (input.start) {
    filters.push(gte(orders.placedAt, input.start));
  }
  if (input.end) {
    filters.push(sql`${orders.placedAt} < ${input.end}`);
  }

  const matchedOrders = await db
    .select()
    .from(orders)
    .where(and(...filters))
    .orderBy(desc(orders.placedAt))
    .limit(input.limit);

  if (matchedOrders.length === 0) {
    return [];
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(
      and(
        eq(orderItems.storeId, storeId),
        inArray(
          orderItems.orderId,
          matchedOrders.map((order) => order.id),
        ),
      ),
    );

  return matchedOrders.map((order) => ({
    id: order.id,
    number: order.number,
    customerName: order.customerName,
    status: order.status,
    totalMinor: order.totalMinor,
    placedAt: order.placedAt,
    items: items
      .filter((item) => item.orderId === order.id)
      .map((item) => ({
        id: item.id,
        variantId: item.variantId,
        productName: item.productName,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
      })),
  }));
}

export const listOrdersInputSchema = searchOrdersInputSchema.extend({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(12),
});

export type ListOrdersInput = z.input<typeof listOrdersInputSchema>;

export type OrderListResult = {
  items: OrderView[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export async function listOrders(
  db: Database,
  storeId: string,
  rawInput: ListOrdersInput = {},
): Promise<OrderListResult> {
  const input = listOrdersInputSchema.parse(rawInput);
  const filters = [eq(orders.storeId, storeId)];

  if (input.query) {
    const pattern = `%${input.query}%`;
    filters.push(
      sql`(${ilike(orders.number, pattern)} OR ${ilike(orders.customerName, pattern)})`,
    );
  }
  if (input.status) {
    filters.push(eq(orders.status, input.status));
  }
  if (input.start) {
    filters.push(gte(orders.placedAt, input.start));
  }
  if (input.end) {
    filters.push(sql`${orders.placedAt} < ${input.end}`);
  }

  const where = and(...filters);
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(orders)
    .where(where);

  const total = Number(countRow?.total ?? 0);
  const pageCount = Math.max(1, Math.ceil(total / input.pageSize));
  const page = Math.min(input.page, pageCount);
  const offset = (page - 1) * input.pageSize;

  const matchedOrders = await db
    .select()
    .from(orders)
    .where(where)
    .orderBy(desc(orders.placedAt))
    .limit(input.pageSize)
    .offset(offset);

  if (matchedOrders.length === 0) {
    return {
      items: [],
      total,
      page,
      pageSize: input.pageSize,
      pageCount,
    };
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(
      and(
        eq(orderItems.storeId, storeId),
        inArray(
          orderItems.orderId,
          matchedOrders.map((order) => order.id),
        ),
      ),
    );

  return {
    items: matchedOrders.map((order) => ({
      id: order.id,
      number: order.number,
      customerName: order.customerName,
      status: order.status,
      totalMinor: order.totalMinor,
      placedAt: order.placedAt,
      items: items
        .filter((item) => item.orderId === order.id)
        .map((item) => ({
          id: item.id,
          variantId: item.variantId,
          productName: item.productName,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
        })),
    })),
    total,
    page,
    pageSize: input.pageSize,
    pageCount,
  };
}

export async function getOrder(
  db: Database,
  storeId: string,
  orderId: string,
): Promise<OrderView | null> {
  const parsedId = z.uuid().safeParse(orderId);
  if (!parsedId.success) {
    return null;
  }
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.storeId, storeId), eq(orders.id, parsedId.data)))
    .limit(1);

  if (!order) {
    return null;
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.storeId, storeId), eq(orderItems.orderId, order.id)));

  return {
    id: order.id,
    number: order.number,
    customerName: order.customerName,
    status: order.status,
    totalMinor: order.totalMinor,
    placedAt: order.placedAt,
    items: items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      productName: item.productName,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
    })),
  };
}
