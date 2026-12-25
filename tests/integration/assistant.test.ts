/**
 * @vitest-environment node
 */
import { generateText, isStepCount } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { lastNDaysRange } from "@/lib/dates";
import { createReadTools } from "@/server/ai/tools";
import { consumeDemoAiUsage, demoVisitorScope } from "@/server/ai/usage";
import {
  getOrCreateConversation,
  loadConversationMessages,
  saveConversationMessages,
} from "@/server/ai/conversations";
import { resolveAssistantAccess } from "@/server/ai/provider";
import { seedNorthlineStore } from "@/server/db/seed";
import { aiUsage, orders, products, stores, variants } from "@/server/db/schema";
import { getLowStock } from "@/server/services/products";
import {
  getSalesSummary,
  getSlowProducts,
  getTopProducts,
  searchOrders,
} from "@/server/services/orders";
import { closeTestDb, getTestDb, resetTestDatabase } from "./helpers";

const now = new Date("2026-12-25T16:00:00.000Z");

const usage = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: {
    total: 8,
    text: 8,
    reasoning: undefined,
  },
};

function mockToolThenText(toolName: string, input: unknown) {
  return new MockLanguageModelV4({
    doGenerate: [
      {
        content: [
          {
            type: "tool-call",
            toolCallId: "call-1",
            toolName,
            input: JSON.stringify(input),
          },
        ],
        finishReason: { unified: "tool-calls", raw: undefined },
        usage,
        warnings: [],
      },
      {
        content: [{ type: "text", text: "Here is the store result." }],
        finishReason: { unified: "stop", raw: undefined },
        usage,
        warnings: [],
      },
    ],
  });
}

async function askWithMock(
  db: Awaited<ReturnType<typeof getTestDb>>,
  store: typeof stores.$inferSelect,
  toolName: string,
  input: unknown,
  prompt: string,
) {
  const tools = createReadTools({ db, store, now });
  const result = await generateText({
    model: mockToolThenText(toolName, input),
    tools,
    prompt,
    stopWhen: isStepCount(6),
  });
  return result.toolResults[0];
}

describe("assistant read tools", () => {
  beforeEach(async () => {
    const db = await getTestDb();
    await resetTestDatabase(db);
    await seedNorthlineStore(db, now);
  }, 120000);

  afterAll(async () => {
    await closeTestDb();
  });

  it("returns low stock, best sellers, slow products, sales and one order matching the database", async () => {
    const db = await getTestDb();
    const [store] = await db.select().from(stores).limit(1);
    if (!store) {
      throw new Error("Sample store missing.");
    }

    const range30 = lastNDaysRange(30, now, store.timezone);
    const range7 = lastNDaysRange(7, now, store.timezone);

    const lowStockResult = await askWithMock(
      db,
      store,
      "getLowStock",
      {},
      "Which products are almost sold out?",
    );
    const expectedLowStock = await getLowStock(db, store.id);
    expect(lowStockResult?.output).toMatchObject({
      kind: "lowStock",
      rows: expectedLowStock,
    });

    const topResult = await askWithMock(
      db,
      store,
      "getTopProducts",
      { days: 30 },
      "What sold best in the last 30 days?",
    );
    const expectedTop = await getTopProducts(db, store.id, range30, "units", 10);
    expect(topResult?.output).toMatchObject({
      kind: "topProducts",
      rows: expectedTop,
    });

    const slowResult = await askWithMock(
      db,
      store,
      "getSlowProducts",
      { days: 30 },
      "Which products have few or no sales?",
    );
    const expectedSlow = await getSlowProducts(db, store.id, range30, 0, 20);
    expect(slowResult?.output).toMatchObject({
      kind: "slowProducts",
      rows: expectedSlow,
    });

    const salesResult = await askWithMock(
      db,
      store,
      "getSalesSummary",
      { days: 7 },
      "What were sales in the last 7 days?",
    );
    const expectedSales = await getSalesSummary(db, store.id, range7);
    expect(salesResult?.output).toMatchObject({
      kind: "salesSummary",
      ...expectedSales,
    });

    const [sampleOrder] = await db
      .select({ number: orders.number })
      .from(orders)
      .where(eq(orders.storeId, store.id))
      .limit(1);
    if (!sampleOrder) {
      throw new Error("Sample order missing.");
    }

    const orderResult = await askWithMock(
      db,
      store,
      "searchOrders",
      { query: sampleOrder.number },
      `Show order ${sampleOrder.number}`,
    );
    const expectedOrders = await searchOrders(db, store.id, {
      query: sampleOrder.number,
      limit: 50,
    });
    expect(orderResult?.output).toMatchObject({
      kind: "orders",
      rows: expectedOrders.map((order) => ({
        ...order,
        placedAt: order.placedAt.toISOString(),
      })),
    });
  });

  it("keeps tool results inside the current store", async () => {
    const db = await getTestDb();
    const [storeA] = await db.select().from(stores).limit(1);
    if (!storeA) {
      throw new Error("Sample store missing.");
    }

    const [storeB] = await db
      .insert(stores)
      .values({
        name: "Other store",
        currency: "USD",
        timezone: "America/New_York",
        lowStockLimit: 5,
      })
      .returning();
    if (!storeB) {
      throw new Error("Could not insert the other store.");
    }

    const [productB] = await db
      .insert(products)
      .values({
        storeId: storeB.id,
        name: "Secret Coat",
        description: "Only store B",
        category: "Jackets",
        status: "active",
      })
      .returning();
    if (!productB) {
      throw new Error("Could not insert the other product.");
    }

    await db.insert(variants).values({
      storeId: storeB.id,
      productId: productB.id,
      sku: "SECRET-BLK-M",
      title: "Black / M",
      priceMinor: 12000,
      stock: 1,
    });

    const [orderB] = await db
      .insert(orders)
      .values({
        storeId: storeB.id,
        number: "B-9999",
        customerName: "Hidden Buyer",
        status: "paid",
        totalMinor: 12000,
        placedAt: now,
      })
      .returning();
    if (!orderB) {
      throw new Error("Could not insert the other order.");
    }

    const productResult = await askWithMock(
      db,
      storeA,
      "getProduct",
      { productId: productB.id },
      "Show the secret coat",
    );
    expect(productResult?.output).toEqual({ kind: "product", found: false });

    const orderResult = await askWithMock(
      db,
      storeA,
      "searchOrders",
      { query: "B-9999" },
      "Show order B-9999",
    );
    expect(orderResult?.output).toMatchObject({ kind: "orders", rows: [] });

    const conversationA = await getOrCreateConversation(db, storeA.id);
    await saveConversationMessages(db, storeA.id, conversationA.id, [
      {
        id: "msg-a",
        role: "user",
        parts: [{ type: "text", text: "Only store A should see this" }],
      },
    ]);
    const leaked = await loadConversationMessages(db, storeB.id, conversationA.id);
    expect(leaked).toEqual([]);
  });

  it("counts demo usage atomically and never gives a real store the demo model", async () => {
    const db = await getTestDb();
    const visitorScope = demoVisitorScope("visitor-hash");

    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        consumeDemoAiUsage(db, {
          visitorScope,
          visitorLimit: 10,
          totalLimit: 80,
          now,
        }),
      ),
    );

    expect(results.filter(Boolean)).toHaveLength(10);
    expect(results.filter((value) => !value)).toHaveLength(5);

    const [visitorRow] = await db
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.scope, visitorScope));
    expect(visitorRow?.requests).toBe(10);

    const [totalRow] = await db
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.scope, "demo-total"));
    expect(totalRow?.requests).toBe(10);

    const [realStore] = await db
      .insert(stores)
      .values({
        name: "Owner store",
        currency: "USD",
        timezone: "America/New_York",
        isDemo: false,
      })
      .returning();
    if (!realStore) {
      throw new Error("Could not insert a real store.");
    }

    const access = await resolveAssistantAccess(db, realStore);
    expect(access.kind).toBe("needs-key");
  });
});
