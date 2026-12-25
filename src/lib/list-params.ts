import { z } from "zod";

const firstValue = (value: string | string[] | undefined): string | undefined => {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
};

export const productListParamsSchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  sort: z.enum(["name", "price", "stock", "status"]).default("name"),
  page: z.coerce.number().int().min(1).default(1),
  product: z.uuid().optional(),
});

export const orderListParamsSchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(["paid", "fulfilled", "cancelled", "refunded"]).optional(),
  period: z.enum(["all", "7", "30", "90"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  order: z.uuid().optional(),
});

export function parseProductListParams(
  searchParams: Record<string, string | string[] | undefined>,
) {
  return productListParamsSchema.parse({
    q: firstValue(searchParams.q) || undefined,
    category: firstValue(searchParams.category) || undefined,
    status: firstValue(searchParams.status) || undefined,
    sort: firstValue(searchParams.sort) || undefined,
    page: firstValue(searchParams.page) || undefined,
    product: firstValue(searchParams.product) || undefined,
  });
}

export function parseOrderListParams(
  searchParams: Record<string, string | string[] | undefined>,
) {
  return orderListParamsSchema.parse({
    q: firstValue(searchParams.q) || undefined,
    status: firstValue(searchParams.status) || undefined,
    period: firstValue(searchParams.period) || undefined,
    page: firstValue(searchParams.page) || undefined,
    order: firstValue(searchParams.order) || undefined,
  });
}

export function buildQuery(
  values: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === "") {
      continue;
    }
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
