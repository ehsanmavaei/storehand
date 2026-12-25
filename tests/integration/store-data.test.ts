/**
 * @vitest-environment node
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lastNDaysRange } from "@/lib/dates";
import { discounts, orderItems, orders, products, stores, variants } from "@/server/db/schema";
import { getOrder, getSalesSummary, searchOrders } from "@/server/services/orders";
import { getProduct, listProducts, searchProducts } from "@/server/services/products";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

const now = new Date("2026-12-25T16:00:00.000Z");

async function insertStore(
  db: Awaited<ReturnType<typeof getTestDb>>,
  name: string,
) {
  const [store] = await db
    .insert(stores)
    .values({
      name,
      currency: "USD",
      timezone: "America/New_York",
      lowStockLimit: 5,
    })
    .returning();

  if (!store) {
    throw new Error("Could not insert a test store.");
  }

  return store;
}

describe("store data services", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
  });

  afterAll(async () => {
    await closeTestDb();
  });

  it("computes sale prices, order totals and date-range sales", async () => {
    const db = await getTestDb();
    const store = await insertStore(db, "Northline Test");

    const [jacket] = await db
      .insert(products)
      .values({
        storeId: store.id,
        name: "Harbour Wool Jacket",
        description: "Warm jacket",
        category: "Jackets",
        status: "active",
      })
      .returning();

    if (!jacket) {
      throw new Error("Could not insert a product.");
    }

    const [variant] = await db
      .insert(variants)
      .values({
        storeId: store.id,
        productId: jacket.id,
        sku: "HARBOUR-NAV-M",
        title: "Navy / M",
        priceMinor: 10000,
        stock: 4,
      })
      .returning();

    if (!variant) {
      throw new Error("Could not insert a variant.");
    }

    await db.insert(discounts).values({
      storeId: store.id,
      productId: jacket.id,
      percent: 20,
      startsAt: new Date("2026-12-20T05:00:00.000Z"),
      endsAt: new Date("2026-12-30T05:00:00.000Z"),
    });

    const [inRange] = await db
      .insert(orders)
      .values({
        storeId: store.id,
        number: "NL-0001",
        customerName: "Amelia Hart",
        status: "paid",
        totalMinor: 16000,
        placedAt: new Date("2026-12-10T16:00:00.000Z"),
      })
      .returning();

    const [outOfRange] = await db
      .insert(orders)
      .values({
        storeId: store.id,
        number: "NL-0002",
        customerName: "Noah Calder",
        status: "fulfilled",
        totalMinor: 8000,
        placedAt: new Date("2026-10-01T16:00:00.000Z"),
      })
      .returning();

    const [cancelled] = await db
      .insert(orders)
      .values({
        storeId: store.id,
        number: "NL-0003",
        customerName: "Priya Sen",
        status: "cancelled",
        totalMinor: 8000,
        placedAt: new Date("2026-12-12T16:00:00.000Z"),
      })
      .returning();

    if (!inRange || !outOfRange || !cancelled) {
      throw new Error("Could not insert test orders.");
    }

    await db.insert(orderItems).values([
      {
        storeId: store.id,
        orderId: inRange.id,
        variantId: variant.id,
        productName: jacket.name,
        quantity: 2,
        unitPriceMinor: 8000,
      },
      {
        storeId: store.id,
        orderId: outOfRange.id,
        variantId: variant.id,
        productName: jacket.name,
        quantity: 1,
        unitPriceMinor: 8000,
      },
      {
        storeId: store.id,
        orderId: cancelled.id,
        variantId: variant.id,
        productName: jacket.name,
        quantity: 1,
        unitPriceMinor: 8000,
      },
    ]);

    const product = await getProduct(db, store.id, jacket.id, now);
    expect(product?.variants[0]?.priceMinor).toBe(10000);
    expect(product?.variants[0]?.salePriceMinor).toBe(8000);

    const range = lastNDaysRange(30, now, "America/New_York");
    const summary = await getSalesSummary(db, store.id, range);
    expect(summary.orderCount).toBe(1);
    expect(summary.revenueMinor).toBe(16000);
    expect(summary.averageOrderMinor).toBe(16000);

    const listed = await searchOrders(db, store.id, {
      start: range.start,
      end: range.end,
    });
    expect(listed.map((order) => order.number).sort()).toEqual([
      "NL-0001",
      "NL-0003",
    ]);
    expect(listed.find((order) => order.number === "NL-0001")?.totalMinor).toBe(
      16000,
    );
  });

  it("does not let one store read another store's products or orders", async () => {
    const db = await getTestDb();
    const storeA = await insertStore(db, "Store A");
    const storeB = await insertStore(db, "Store B");

    const [productB] = await db
      .insert(products)
      .values({
        storeId: storeB.id,
        name: "Secret Coat",
        description: "Only store B should see this",
        category: "Jackets",
        status: "active",
      })
      .returning();

    if (!productB) {
      throw new Error("Could not insert store B product.");
    }

    const [variantB] = await db
      .insert(variants)
      .values({
        storeId: storeB.id,
        productId: productB.id,
        sku: "SECRET-BLK-M",
        title: "Black / M",
        priceMinor: 12000,
        stock: 3,
      })
      .returning();

    if (!variantB) {
      throw new Error("Could not insert store B variant.");
    }

    const [orderB] = await db
      .insert(orders)
      .values({
        storeId: storeB.id,
        number: "B-0001",
        customerName: "Clara Nguyen",
        status: "paid",
        totalMinor: 12000,
        placedAt: now,
      })
      .returning();

    if (!orderB) {
      throw new Error("Could not insert store B order.");
    }

    await db.insert(orderItems).values({
      storeId: storeB.id,
      orderId: orderB.id,
      variantId: variantB.id,
      productName: productB.name,
      quantity: 1,
      unitPriceMinor: 12000,
    });

    expect(await getProduct(db, storeA.id, productB.id, now)).toBeNull();
    expect(await searchProducts(db, storeA.id, { query: "Secret" }, now)).toEqual(
      [],
    );
    expect(await getOrder(db, storeA.id, orderB.id)).toBeNull();
    expect(await searchOrders(db, storeA.id, { query: "B-0001" })).toEqual([]);
    expect(
      (await getSalesSummary(db, storeA.id, lastNDaysRange(30, now, "UTC")))
        .orderCount,
    ).toBe(0);

    const visible = await getProduct(db, storeB.id, productB.id, now);
    expect(visible?.name).toBe("Secret Coat");

    const listed = await listProducts(db, storeA.id, { page: 1, pageSize: 12 });
    expect(listed.total).toBe(0);
  });

  it("rejects overlapping active discounts and negative stock in the database", async () => {
    const db = await getTestDb();
    const store = await insertStore(db, "Constraint Store");
    const [product] = await db
      .insert(products)
      .values({
        storeId: store.id,
        name: "Constraint Jacket",
        description: "Used to test constraints",
        category: "Jackets",
        status: "active",
      })
      .returning();

    if (!product) {
      throw new Error("Could not insert a product.");
    }

    await expect(
      db.insert(variants).values({
        storeId: store.id,
        productId: product.id,
        sku: "BAD-STOCK",
        title: "Bad",
        priceMinor: 1000,
        stock: -1,
      }),
    ).rejects.toThrow();

    await db.insert(discounts).values({
      storeId: store.id,
      productId: product.id,
      percent: 10,
      startsAt: new Date("2026-12-01T00:00:00.000Z"),
      endsAt: new Date("2026-12-20T00:00:00.000Z"),
    });

    await expect(
      db.insert(discounts).values({
        storeId: store.id,
        productId: product.id,
        percent: 15,
        startsAt: new Date("2026-12-10T00:00:00.000Z"),
        endsAt: new Date("2026-12-25T00:00:00.000Z"),
      }),
    ).rejects.toThrow();
  });
});
