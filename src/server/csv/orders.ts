import { and, eq } from "drizzle-orm";
import { majorToMinor, minorToMajor } from "@/lib/money";
import type { Database } from "@/server/db/client";
import { orderItems, orders, products, variants } from "@/server/db/schema";
import { assertCsvLimits, CsvError, parseCsv, toCsv } from "./parse";
import type { CsvPreview } from "./products";

export const ORDER_CSV_HEADERS = [
  "number",
  "customer_name",
  "status",
  "placed_at",
  "sku",
  "quantity",
  "unit_price",
] as const;

export type OrderCsvRow = {
  rowNumber: number;
  number: string;
  customerName: string;
  status: "paid" | "fulfilled" | "cancelled" | "refunded";
  placedAt: Date;
  sku: string;
  quantity: number;
  unitPriceMinor: number;
};

function headerIndex(headers: string[], name: string): number {
  return headers.findIndex((header) => header.trim().toLowerCase() === name);
}

export function previewOrderCsv(
  text: string,
  bytes: number,
  currency: string,
): CsvPreview<OrderCsvRow> {
  const table = parseCsv(text);
  if (table.length === 0) {
    throw new CsvError("The CSV file is empty.");
  }
  const headers = table[0] ?? [];
  const indexes = Object.fromEntries(
    ORDER_CSV_HEADERS.map((header) => [header, headerIndex(headers, header)]),
  ) as Record<(typeof ORDER_CSV_HEADERS)[number], number>;

  for (const header of ORDER_CSV_HEADERS) {
    if (indexes[header] < 0) {
      throw new CsvError(`The orders CSV needs a ${header} column.`);
    }
  }

  const dataRows = table.slice(1);
  assertCsvLimits(bytes, dataRows.length);

  const rows: OrderCsvRow[] = [];
  const errors: Array<{ rowNumber: number; message: string }> = [];

  dataRows.forEach((cells, index) => {
    const rowNumber = index + 2;
    const number = (cells[indexes.number] ?? "").trim();
    const customerName = (cells[indexes.customer_name] ?? "").trim();
    const status = (cells[indexes.status] ?? "").trim().toLowerCase();
    const placedRaw = (cells[indexes.placed_at] ?? "").trim();
    const sku = (cells[indexes.sku] ?? "").trim();
    const quantity = Number((cells[indexes.quantity] ?? "").trim());
    const unitPrice = Number((cells[indexes.unit_price] ?? "").trim());
    const placedAt = new Date(placedRaw);

    if (!number || !customerName || !sku) {
      errors.push({
        rowNumber,
        message: "Order number, customer name and SKU are required.",
      });
      return;
    }
    if (
      status !== "paid" &&
      status !== "fulfilled" &&
      status !== "cancelled" &&
      status !== "refunded"
    ) {
      errors.push({
        rowNumber,
        message: "Status must be paid, fulfilled, cancelled or refunded.",
      });
      return;
    }
    if (Number.isNaN(placedAt.getTime())) {
      errors.push({ rowNumber, message: "placed_at must be a valid date." });
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.push({ rowNumber, message: "Quantity must be a whole number of at least 1." });
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      errors.push({ rowNumber, message: "Unit price must be zero or more." });
      return;
    }

    rows.push({
      rowNumber,
      number,
      customerName,
      status,
      placedAt,
      sku,
      quantity,
      unitPriceMinor: majorToMinor(unitPrice, currency),
    });
  });

  return { rows, errors };
}

export async function importOrderCsv(
  db: Database,
  storeId: string,
  preview: CsvPreview<OrderCsvRow>,
): Promise<{ imported: number }> {
  if (preview.errors.length > 0) {
    throw new CsvError("Fix every row error before saving. Nothing was imported.");
  }
  if (preview.rows.length === 0) {
    throw new CsvError("There are no order rows to import.");
  }

  await db.transaction(async (tx) => {
    const grouped = new Map<string, OrderCsvRow[]>();
    for (const row of preview.rows) {
      const list = grouped.get(row.number) ?? [];
      list.push(row);
      grouped.set(row.number, list);
    }

    for (const [number, items] of grouped) {
      const first = items[0];
      if (!first) {
        continue;
      }
      const [existing] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.storeId, storeId), eq(orders.number, number)))
        .limit(1);
      if (existing) {
        throw new CsvError(`Order ${number} already exists. Nothing was imported.`);
      }

      const resolved: Array<{
        variantId: string;
        productName: string;
        quantity: number;
        unitPriceMinor: number;
      }> = [];

      for (const item of items) {
        const [variant] = await tx
          .select()
          .from(variants)
          .where(and(eq(variants.storeId, storeId), eq(variants.sku, item.sku)))
          .limit(1);
        if (!variant) {
          throw new CsvError(
            `Row ${item.rowNumber}: SKU ${item.sku} is not in this store. Nothing was imported.`,
          );
        }
        const [product] = await tx
          .select({ name: products.name })
          .from(products)
          .where(and(eq(products.storeId, storeId), eq(products.id, variant.productId)))
          .limit(1);
        resolved.push({
          variantId: variant.id,
          productName: product?.name ?? item.sku,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
        });
      }

      const totalMinor = resolved.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceMinor,
        0,
      );
      const [order] = await tx
        .insert(orders)
        .values({
          storeId,
          number,
          customerName: first.customerName,
          status: first.status,
          totalMinor,
          placedAt: first.placedAt,
        })
        .returning({ id: orders.id });
      if (!order) {
        throw new CsvError(`Order ${number} could not be saved.`);
      }
      await tx.insert(orderItems).values(
        resolved.map((item) => ({
          storeId,
          orderId: order.id,
          variantId: item.variantId,
          productName: item.productName,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
        })),
      );
    }
  });

  return { imported: preview.rows.length };
}

export async function exportOrderCsv(
  db: Database,
  storeId: string,
  currency: string,
): Promise<string> {
  const orderRows = await db.select().from(orders).where(eq(orders.storeId, storeId));
  const itemRows = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.storeId, storeId));
  const variantRows = await db
    .select()
    .from(variants)
    .where(eq(variants.storeId, storeId));

  const rows: string[][] = [[...ORDER_CSV_HEADERS]];
  for (const order of orderRows) {
    for (const item of itemRows.filter((row) => row.orderId === order.id)) {
      const variant = variantRows.find((row) => row.id === item.variantId);
      rows.push([
        order.number,
        order.customerName,
        order.status,
        order.placedAt.toISOString(),
        variant?.sku ?? "",
        String(item.quantity),
        String(minorToMajor(item.unitPriceMinor, currency)),
      ]);
    }
  }
  return toCsv(rows);
}

export function orderTemplateCsv(): string {
  return toCsv([
    [...ORDER_CSV_HEADERS],
    [
      "1001",
      "Alex Rivera",
      "paid",
      "2026-12-20T15:00:00.000Z",
      "LINEN-WHT-M",
      "2",
      "68.00",
    ],
  ]);
}
