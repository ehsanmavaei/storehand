import { tool } from "ai";
import { z } from "zod";
import { lastNDaysRange } from "@/lib/dates";
import type { Database } from "@/server/db/client";
import { getRecentChanges } from "@/server/services/activity";
import {
  getSalesSummary,
  getSlowProducts,
  getTopProducts,
  searchOrders,
} from "@/server/services/orders";
import {
  getLowStock,
  getProduct,
  getProductRecentSales,
  searchProducts,
} from "@/server/services/products";
import { dateRangeInputSchema, resolveDateRange } from "./dates";
import { ASSISTANT_LIMITS } from "./limits";

const productStatusSchema = z.enum(["draft", "active", "archived"]);
const orderStatusSchema = z.enum(["paid", "fulfilled", "cancelled", "refunded"]);

export type AssistantStore = {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  lowStockLimit: number;
};

function moneyFields(currency: string) {
  return { currency };
}

export function createReadTools(options: {
  db: Database;
  store: AssistantStore;
  now?: Date;
}) {
  const { db, store } = options;
  const now = options.now ?? new Date();
  const storeId = store.id;

  return {
    searchProducts: tool({
      description:
        "Search products in this store by text, category, status, price or stock. Returns at most 50 rows.",
      inputSchema: z.object({
        query: z.string().trim().max(120).optional(),
        category: z.string().trim().max(80).optional(),
        status: productStatusSchema.optional(),
        minPriceMinor: z.number().int().nonnegative().optional(),
        maxPriceMinor: z.number().int().nonnegative().optional(),
        maxStock: z.number().int().nonnegative().optional(),
      }),
      execute: async (input) => {
        const products = await searchProducts(
          db,
          storeId,
          { ...input, limit: ASSISTANT_LIMITS.maxToolRows },
          now,
        );
        const shortened = products.length >= ASSISTANT_LIMITS.maxToolRows;
        return {
          kind: "products" as const,
          ...moneyFields(store.currency),
          rows: products,
          shortened,
          note: shortened
            ? `Showing the first ${ASSISTANT_LIMITS.maxToolRows} rows. The full list may be longer.`
            : undefined,
        };
      },
    }),
    getProduct: tool({
      description:
        "Get one product with variants, prices, stock and recent sales for the last 30 days.",
      inputSchema: z.object({
        productId: z.string().uuid(),
      }),
      execute: async ({ productId }) => {
        const product = await getProduct(db, storeId, productId, now);
        if (!product) {
          return { kind: "product" as const, found: false as const };
        }
        const range = lastNDaysRange(30, now, store.timezone);
        const recentSales = await getProductRecentSales(
          db,
          storeId,
          product.id,
          range.start,
          range.end,
        );
        return {
          kind: "product" as const,
          found: true as const,
          ...moneyFields(store.currency),
          product,
          recentSales,
        };
      },
    }),
    getLowStock: tool({
      description:
        "List active variants at or below the store low-stock limit, or a limit the owner names. Returns at most 50 rows.",
      inputSchema: z.object({
        limit: z.number().int().nonnegative().optional(),
      }),
      execute: async ({ limit }) => {
        const rows = await getLowStock(db, storeId, limit);
        const shortened = rows.length >= ASSISTANT_LIMITS.maxToolRows;
        return {
          kind: "lowStock" as const,
          threshold: limit ?? store.lowStockLimit,
          rows,
          shortened,
          note: shortened
            ? `Showing the first ${ASSISTANT_LIMITS.maxToolRows} rows. The full list may be longer.`
            : undefined,
        };
      },
    }),
    getSalesSummary: tool({
      description:
        "Get revenue, order count and average order for a date range in the store timezone.",
      inputSchema: dateRangeInputSchema,
      execute: async (input) => {
        const range = resolveDateRange(input, now, store.timezone);
        const summary = await getSalesSummary(db, storeId, range);
        return {
          kind: "salesSummary" as const,
          ...moneyFields(store.currency),
          timezone: store.timezone,
          start: range.start.toISOString(),
          end: range.end.toISOString(),
          ...summary,
        };
      },
    }),
    getTopProducts: tool({
      description:
        "List best-selling products by units or revenue for a date range. Returns at most 50 rows.",
      inputSchema: dateRangeInputSchema.extend({
        sortBy: z.enum(["units", "revenue"]).optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (input) => {
        const range = resolveDateRange(input, now, store.timezone);
        const rows = await getTopProducts(
          db,
          storeId,
          range,
          input.sortBy ?? "units",
          input.limit ?? 10,
        );
        return {
          kind: "topProducts" as const,
          ...moneyFields(store.currency),
          timezone: store.timezone,
          start: range.start.toISOString(),
          end: range.end.toISOString(),
          sortBy: input.sortBy ?? "units",
          rows,
          shortened: false,
        };
      },
    }),
    getSlowProducts: tool({
      description:
        "List active products with few or no sales in a date range. Returns at most 50 rows.",
      inputSchema: dateRangeInputSchema.extend({
        maxUnits: z.number().int().nonnegative().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (input) => {
        const range = resolveDateRange(input, now, store.timezone);
        const rows = await getSlowProducts(
          db,
          storeId,
          range,
          input.maxUnits ?? 0,
          input.limit ?? 20,
        );
        return {
          kind: "slowProducts" as const,
          ...moneyFields(store.currency),
          timezone: store.timezone,
          start: range.start.toISOString(),
          end: range.end.toISOString(),
          rows,
          shortened: false,
        };
      },
    }),
    searchOrders: tool({
      description:
        "Search orders by number, customer name, status or date. Returns at most 50 rows.",
      inputSchema: dateRangeInputSchema.extend({
        query: z.string().trim().max(80).optional(),
        status: orderStatusSchema.optional(),
      }),
      execute: async (input) => {
        const hasRange = Boolean(input.days || input.startDate || input.endDate);
        const range = hasRange
          ? resolveDateRange(input, now, store.timezone)
          : undefined;
        const orders = await searchOrders(db, storeId, {
          query: input.query,
          status: input.status,
          start: range?.start,
          end: range?.end,
          limit: ASSISTANT_LIMITS.maxToolRows,
        });
        const shortened = orders.length >= ASSISTANT_LIMITS.maxToolRows;
        return {
          kind: "orders" as const,
          ...moneyFields(store.currency),
          timezone: store.timezone,
          rows: orders.map((order) => ({
            ...order,
            placedAt: order.placedAt.toISOString(),
          })),
          shortened,
          note: shortened
            ? `Showing the first ${ASSISTANT_LIMITS.maxToolRows} rows. The full list may be longer.`
            : undefined,
        };
      },
    }),
    getRecentChanges: tool({
      description:
        "List recent approved changes for this store. Returns at most 50 rows.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async ({ limit }) => {
        const rows = await getRecentChanges(db, storeId, limit ?? 20);
        return {
          kind: "recentChanges" as const,
          timezone: store.timezone,
          rows: rows.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
          })),
          shortened: false,
        };
      },
    }),
  };
}

export type ReadTools = ReturnType<typeof createReadTools>;
