/**
 * @vitest-environment node
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { activity, products, stores, variants } from "@/server/db/schema";
import { getProduct, listProducts } from "@/server/services/products";
import { createProductApi } from "@/server/services/create-product";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

const validInput = {
  name: "Linen Camp Shirt",
  category: "Shirts",
  status: "active" as const,
  description: "A breathable linen shirt.",
  sku: "LINEN-WHT-M",
  variantTitle: "White / M",
  price: 68,
  stock: 12,
};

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

describe("create product", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
  });

  afterAll(async () => {
    await closeTestDb();
  });

  it("saves a valid product in minor units and records activity", async () => {
    const db = await getTestDb();
    const store = await insertStore(db, "Create Store");
    const result = await createProductApi(db, store, validInput);

    expect(result.status).toBe(201);
    const productId = (result.body as { productId: string }).productId;
    const product = await getProduct(db, store.id, productId);
    expect(product?.name).toBe("Linen Camp Shirt");
    expect(product?.variants[0]?.priceMinor).toBe(6800);
    expect(product?.variants[0]?.stock).toBe(12);
    expect(product?.variants[0]?.sku).toBe("LINEN-WHT-M");

    const rows = await db
      .select()
      .from(activity)
      .where(eq(activity.storeId, store.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.summary).toBe("Added Linen Camp Shirt");
    expect(rows[0]?.proposalId).toBeNull();
  });

  it("rejects a duplicate SKU in the same store", async () => {
    const db = await getTestDb();
    const store = await insertStore(db, "SKU Store");
    expect((await createProductApi(db, store, validInput)).status).toBe(201);

    const duplicate = await createProductApi(db, store, {
      ...validInput,
      name: "Another shirt",
    });
    expect(duplicate.status).toBe(400);
    expect((duplicate.body as { error: string }).error).toContain("already used");

    const saved = await db
      .select()
      .from(products)
      .where(eq(products.storeId, store.id));
    expect(saved).toHaveLength(1);
  });

  it("rejects a negative price or stock and writes nothing", async () => {
    const db = await getTestDb();
    const store = await insertStore(db, "Invalid Store");

    const negativePrice = await createProductApi(db, store, {
      ...validInput,
      price: -5,
    });
    const negativeStock = await createProductApi(db, store, {
      ...validInput,
      sku: "LINEN-WHT-L",
      stock: -1,
    });

    expect(negativePrice.status).toBe(400);
    expect(negativeStock.status).toBe(400);

    const savedProducts = await db
      .select()
      .from(products)
      .where(eq(products.storeId, store.id));
    const savedVariants = await db
      .select()
      .from(variants)
      .where(eq(variants.storeId, store.id));
    expect(savedProducts).toEqual([]);
    expect(savedVariants).toEqual([]);
  });

  it("keeps creation inside the current store and returns 404 with no store", async () => {
    const db = await getTestDb();
    const storeA = await insertStore(db, "Store A");
    const storeB = await insertStore(db, "Store B");

    const missing = await createProductApi(db, null, {
      ...validInput,
      storeId: storeA.id,
    });
    expect(missing.status).toBe(404);

    const created = await createProductApi(db, storeA, {
      ...validInput,
      storeId: storeB.id,
    });
    expect(created.status).toBe(201);
    const productId = (created.body as { productId: string }).productId;

    expect(await getProduct(db, storeB.id, productId)).toBeNull();
    const storeBList = await listProducts(
      db,
      storeB.id,
      { sort: "name", page: 1 },
      storeB.lowStockLimit,
    );
    expect(storeBList.total).toBe(0);

    const sameSkuOtherStore = await createProductApi(db, storeB, validInput);
    expect(sameSkuOtherStore.status).toBe(201);
  });
});
