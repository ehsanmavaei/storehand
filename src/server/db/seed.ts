import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { addZonedDays, startOfZonedDay } from "@/lib/dates";
import type { Database } from "./client";
import {
  CUSTOMER_NAMES,
  NORTHLINE_CATALOG,
  SAMPLE_IMAGE_SOURCE,
} from "./catalog";
import { createRng, pick, randomInt } from "./rng";
import {
  discounts,
  orderItems,
  orders,
  products,
  stores,
  variants,
} from "./schema";

export const SAMPLE_STORE_NAME = "Northline";
export const SAMPLE_SEED = 20261225;

const STORE_TIMEZONE = "America/New_York";

function skuFor(productName: string, colour: string, size: string): string {
  const prefix = productName
    .replace(/[^A-Za-z0-9]+/g, "")
    .slice(0, 8)
    .toUpperCase();
  return `${prefix}-${colour.slice(0, 3).toUpperCase()}-${size}`;
}

function imageFor(category: string): string {
  return `/sample/${category.toLowerCase()}.svg`;
}

export async function seedNorthlineStore(
  db: Database,
  now = new Date(),
): Promise<{ storeId: string; productCount: number; variantCount: number; orderCount: number }> {
  const rng = createRng(SAMPLE_SEED);

  const existing = await db
    .select({ id: stores.id })
    .from(stores)
    .where(
      and(
        eq(stores.name, SAMPLE_STORE_NAME),
        eq(stores.isDemo, false),
        isNull(stores.ownerId),
      ),
    );

  for (const store of existing) {
    await db.delete(stores).where(eq(stores.id, store.id));
  }

  const [store] = await db
    .insert(stores)
    .values({
      name: SAMPLE_STORE_NAME,
      currency: "USD",
      timezone: STORE_TIMEZONE,
      lowStockLimit: 5,
      isDemo: false,
    })
    .returning();

  if (!store) {
    throw new Error("Could not create the sample store.");
  }

  const sellable: Array<{
    productId: string;
    productName: string;
    variantId: string;
    priceMinor: number;
    salesWeight: number;
  }> = [];

  const productRows = NORTHLINE_CATALOG.map((item) => ({
    id: randomUUID(),
    storeId: store.id,
    name: item.name,
    description: item.description,
    category: item.category,
    status: item.status,
    imageUrl: imageFor(item.category),
    imageSource: SAMPLE_IMAGE_SOURCE,
  }));

  await db.insert(products).values(productRows);

  const variantRows: Array<{
    id: string;
    storeId: string;
    productId: string;
    sku: string;
    title: string;
    priceMinor: number;
    stock: number;
  }> = [];

  for (const [index, item] of NORTHLINE_CATALOG.entries()) {
    const product = productRows[index];
    if (!product) {
      throw new Error(`Could not create product ${item.name}.`);
    }

    for (const colour of item.colours) {
      for (const size of item.sizes) {
        const stock = item.lowStock
          ? randomInt(rng, 0, 3)
          : randomInt(rng, 8, 40);
        const variant = {
          id: randomUUID(),
          storeId: store.id,
          productId: product.id,
          sku: skuFor(item.name, colour, size),
          title: `${colour} / ${size}`,
          priceMinor: item.basePriceMinor,
          stock,
        };
        variantRows.push(variant);

        if (item.status === "active" && item.salesWeight > 0) {
          sellable.push({
            productId: product.id,
            productName: product.name,
            variantId: variant.id,
            priceMinor: variant.priceMinor,
            salesWeight: item.salesWeight,
          });
        }
      }
    }
  }

  if (variantRows.length > 0) {
    await db.insert(variants).values(variantRows);
  }

  const variantCount = variantRows.length;

  const jacket = await db
    .select()
    .from(products)
    .where(eq(products.storeId, store.id));
  const harbour = jacket.find((product) => product.name === "Harbour Wool Jacket");
  if (harbour) {
    const start = addZonedDays(startOfZonedDay(now, STORE_TIMEZONE), -2, STORE_TIMEZONE);
    const end = addZonedDays(startOfZonedDay(now, STORE_TIMEZONE), 12, STORE_TIMEZONE);
    await db.insert(discounts).values({
      storeId: store.id,
      productId: harbour.id,
      percent: 20,
      startsAt: start,
      endsAt: end,
    });
  }

  const weighted = sellable.flatMap((entry) =>
    Array.from({ length: entry.salesWeight }, () => entry),
  );

  const orderCount = 150;
  const orderRows: Array<{
    id: string;
    storeId: string;
    number: string;
    customerName: string;
    status: "paid" | "fulfilled" | "cancelled" | "refunded";
    totalMinor: number;
    placedAt: Date;
  }> = [];
  const orderItemRows: Array<{
    storeId: string;
    orderId: string;
    variantId: string;
    productName: string;
    quantity: number;
    unitPriceMinor: number;
  }> = [];

  for (let index = 0; index < orderCount; index += 1) {
    const daysAgo = randomInt(rng, 0, 89);
    const placedAt = addZonedDays(
      startOfZonedDay(now, STORE_TIMEZONE),
      -daysAgo,
      STORE_TIMEZONE,
    );
    placedAt.setUTCHours(placedAt.getUTCHours() + randomInt(rng, 13, 22));

    const lineCount = randomInt(rng, 1, 3);
    const lines: Array<{
      variantId: string;
      productName: string;
      quantity: number;
      unitPriceMinor: number;
    }> = [];

    for (let line = 0; line < lineCount; line += 1) {
      const chosen = pick(rng, weighted);
      lines.push({
        variantId: chosen.variantId,
        productName: chosen.productName,
        quantity: randomInt(rng, 1, 2),
        unitPriceMinor: chosen.priceMinor,
      });
    }

    const totalMinor = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPriceMinor,
      0,
    );
    const statusRoll = rng();
    const status =
      statusRoll < 0.08
        ? "cancelled"
        : statusRoll < 0.12
          ? "refunded"
          : statusRoll < 0.55
            ? "fulfilled"
            : "paid";

    const orderId = randomUUID();
    orderRows.push({
      id: orderId,
      storeId: store.id,
      number: `NL-${String(index + 1).padStart(4, "0")}`,
      customerName: pick(rng, CUSTOMER_NAMES),
      status,
      totalMinor,
      placedAt,
    });

    orderItemRows.push(
      ...lines.map((line) => ({
        storeId: store.id,
        orderId,
        variantId: line.variantId,
        productName: line.productName,
        quantity: line.quantity,
        unitPriceMinor: line.unitPriceMinor,
      })),
    );
  }

  await db.insert(orders).values(orderRows);
  await db.insert(orderItems).values(orderItemRows);

  return {
    storeId: store.id,
    productCount: NORTHLINE_CATALOG.length,
    variantCount,
    orderCount,
  };
}
